// backup-worker: processo de longa duracao. Executa SOMENTE operacoes predefinidas (backup manual/automatico).
// Nao aceita comandos nem scripts: os pedidos sao JSON validado em /control/requests.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRunRecord, runBackup, runFile } from "./backup.mjs";
import { APP_VERSION, BACKUPS, CATEGORIES, CONTROL, MAINT_FILE, clearMaintenance, fsFree, lastSlot, listBackups, loadConfig, log, nextSlot, readJson, servicesAvailable, WORK, writeJsonAtomic } from "./lib.mjs";

const startedAt = new Date().toISOString();
const STATE_FILE = path.join(CONTROL, "state.json");
const REQ_DIR = path.join(CONTROL, "requests");
const RUN_DIR = path.join(CONTROL, "runs");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let busy = null; // id da execucao em andamento
let lastServices = { ok: false, reason: "Verificando..." };
let state = readJson(STATE_FILE, {}) ?? {};
const saveState = () => writeJsonAtomic(STATE_FILE, state);

for (const d of [REQ_DIR, RUN_DIR, WORK]) fs.mkdirSync(d, { recursive: true });
for (const c of CATEGORIES) fs.mkdirSync(path.join(BACKUPS, c), { recursive: true });

// Limpeza na inicializacao: execucoes interrompidas, travas de manutencao de backup e temporarios.
function recover() {
  for (const f of fs.readdirSync(RUN_DIR)) {
    const r = readJson(path.join(RUN_DIR, f));
    if (r && ["waiting", "running", "validating"].includes(r.state)) { r.state = "failed"; r.error = "Interrompido por reinicialização do serviço."; r.finishedAt = new Date().toISOString(); writeJsonAtomic(path.join(RUN_DIR, f), r); }
  }
  const m = readJson(MAINT_FILE); if (m && m.mode === "backup") clearMaintenance();
  for (const c of CATEGORIES) for (const f of fs.readdirSync(path.join(BACKUPS, c))) if (f.endsWith(".partial")) fs.rmSync(path.join(BACKUPS, c, f), { force: true });
  for (const f of fs.readdirSync(WORK)) fs.rmSync(path.join(WORK, f), { recursive: true, force: true });
  // execucoes antigas (mantem as 50 mais recentes)
  const runs = fs.readdirSync(RUN_DIR).filter((f) => f.endsWith(".json")).map((f) => ({ f, t: fs.statSync(path.join(RUN_DIR, f)).mtimeMs })).sort((a, b) => b.t - a.t);
  for (const r of runs.slice(50)) fs.rmSync(path.join(RUN_DIR, r.f), { force: true });
}
recover();

function lastAutoSuccessMs() {
  const fromFiles = listBackups().filter((b) => b.meta?.type === "automatic" && b.meta?.validation?.result === "ok").map((b) => Date.parse(b.meta.finishedAt));
  return Math.max(state.lastAutoSuccessAt ?? 0, ...fromFiles, 0);
}

function heartbeat(cfg, cfgError) {
  const free = fsFree(BACKUPS);
  const valid = listBackups().find((b) => b.meta?.validation?.result === "ok");
  writeJsonAtomic(path.join(CONTROL, "worker.json"), {
    updatedAt: new Date().toISOString(), startedAt, appVersion: APP_VERSION, busy, services: lastServices,
    configError: cfgError, nextRunAt: cfg.enabled ? (() => { const n = nextSlot(cfg, Date.now()); return n ? new Date(n).toISOString() : null; })() : null,
    lastAutoAttemptAt: state.lastAutoAttemptAt ? new Date(state.lastAutoAttemptAt).toISOString() : null,
    lastAutoSuccessAt: lastAutoSuccessMs() ? new Date(lastAutoSuccessMs()).toISOString() : null,
    lastValidBackupAt: valid?.meta?.finishedAt ?? null, disk: free,
  });
}

async function execute(job) {
  busy = job.id;
  try {
    const { config } = loadConfig();
    const res = await runBackup({ ...job, cfg: config });
    if (job.kind !== "manual") { state.lastAutoAttemptAt = Date.now(); if (res.ok) state.lastAutoSuccessAt = Date.now(); saveState(); }
  } finally { busy = null; }
}

function nextRequest() {
  let files = [];
  try { files = fs.readdirSync(REQ_DIR).filter((f) => f.endsWith(".json")); } catch { return null; }
  const reqs = [];
  for (const f of files) {
    const p = path.join(REQ_DIR, f);
    const r = readJson(p, null);
    fs.rmSync(p, { force: true }); // consome sempre: pedido invalido nunca fica preso
    if (!r || r.type !== "manual" || typeof r.id !== "string" || !UUID_RE.test(r.id) || Object.keys(r).some((k) => !["id", "type", "requestedAt"].includes(k))) { log("pedido ignorado: formato inválido"); continue; }
    reqs.push(r);
  }
  return reqs.sort((a, b) => String(a.requestedAt).localeCompare(String(b.requestedAt)));
}

const pending = [];
async function tick() {
  const { config, error } = loadConfig();
  if (!busy) lastServices = await servicesAvailable();
  heartbeat(config, error);
  const newReqs = nextRequest();
  if (newReqs) for (const r of newReqs) { createRunRecord(r.id, "manual", "manual"); pending.push(r.id); }
  if (busy) return;
  if (pending.length) { const id = pending.shift(); void execute({ id, kind: "manual", trigger: "manual" }); return; }
  if (!config.enabled) return;
  const slot = lastSlot(config, Date.now());
  if (slot === null) return;
  const needs = lastAutoSuccessMs() < slot;
  const cooled = Date.now() - (state.lastAutoAttemptAt ?? 0) > 30 * 60_000; // nao insiste em falhas a cada ciclo
  if (!needs || !cooled) return;
  if (!lastServices.ok) { log(`backup programado adiado: ${lastServices.reason}`); return; }
  const id = crypto.randomUUID();
  createRunRecord(id, "automatic", "scheduled");
  const trigger = Date.now() - slot > 15 * 60_000 ? "recovered" : "scheduled"; // horario perdido (PC desligado/suspenso)
  state.lastAutoAttemptAt = Date.now(); saveState();
  void execute({ id, kind: trigger === "recovered" ? "recovery" : "automatic", trigger });
}

log(`backup-worker iniciado (v${APP_VERSION})`);
let ticking = false;
setInterval(async () => { if (ticking) return; ticking = true; try { await tick(); } catch (e) { log("erro no ciclo:", String(e.message).slice(0, 200)); } finally { ticking = false; } }, 5000);
void runFile;
process.on("SIGTERM", () => { log("encerrando"); process.exit(0); });
