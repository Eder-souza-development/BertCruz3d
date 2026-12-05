// Utilitarios compartilhados do backup-worker. Somente modulos nativos do Node. Nenhum segredo e registrado em log.
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const CONTROL = process.env.CONTROL_DIR || "/control";
export const BACKUPS = process.env.BACKUP_DIR || "/backups";
export const WORK = process.env.WORK_DIR || "/work";
export const CATEGORIES = ["daily", "weekly", "monthly", "manual"];
export const FORMAT_VERSION = 1;
export const APP_VERSION = process.env.APP_VERSION || "0.1.0";
export const BUCKET = "order-images";
export const NAME_RE = /^bertcruz3d_backup_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_(daily|weekly|monthly|manual)_[a-f0-9]{8}\.tar\.gz$/;

export const DEFAULT_CONFIG = Object.freeze({ enabled: true, frequency: "daily", time: "03:00", weekday: 0, timezone: "America/Sao_Paulo", retention: { daily: 7, weekly: 4, monthly: 3 } });
const RETENTION_MAX = { daily: 60, weekly: 52, monthly: 36 };

export function validateConfig(c) {
  const errors = {};
  if (!c || typeof c !== "object" || Array.isArray(c)) return { ok: false, errors: { _: "Configuração inválida." } };
  const allowed = ["enabled", "frequency", "time", "weekday", "timezone", "retention"];
  for (const k of Object.keys(c)) if (!allowed.includes(k)) errors[k] = "Campo desconhecido.";
  if (typeof c.enabled !== "boolean") errors.enabled = "Informe verdadeiro ou falso.";
  if (!["daily", "twice_daily", "weekly"].includes(c.frequency)) errors.frequency = "Frequência inválida.";
  if (typeof c.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)) errors.time = "Horário inválido (HH:MM).";
  if (!Number.isInteger(c.weekday) || c.weekday < 0 || c.weekday > 6) errors.weekday = "Dia da semana inválido.";
  try { if (typeof c.timezone !== "string") throw 0; new Intl.DateTimeFormat("en-US", { timeZone: c.timezone }); } catch { errors.timezone = "Fuso horário inválido."; }
  const r = c.retention;
  if (!r || typeof r !== "object") errors.retention = "Retenção inválida.";
  else for (const k of Object.keys(RETENTION_MAX)) if (!Number.isInteger(r[k]) || r[k] < 1 || r[k] > RETENTION_MAX[k]) errors[`retention.${k}`] = `Informe de 1 a ${RETENTION_MAX[k]}.`;
  if (r && typeof r === "object") for (const k of Object.keys(r)) if (!(k in RETENTION_MAX)) errors[`retention.${k}`] = "Campo desconhecido.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { enabled: c.enabled, frequency: c.frequency, time: c.time, weekday: c.weekday, timezone: c.timezone, retention: { daily: r.daily, weekly: r.weekly, monthly: r.monthly } } };
}

export const log = (...a) => console.log(new Date().toISOString(), ...a);

export function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
/** Escrita atomica: arquivo temporario no mesmo diretorio + rename. */
export function writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function loadConfig() {
  const raw = readJson(path.join(CONTROL, "config.json"), null);
  if (raw === null) return { config: structuredClone(DEFAULT_CONFIG), error: null };
  const v = validateConfig(raw);
  return v.ok ? { config: v.value, error: null } : { config: structuredClone(DEFAULT_CONFIG), error: "Configuração salva é inválida; usando os padrões aprovados." };
}

// ---------- fuso horario ----------
function wallAsUtc(ms, tz) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date(ms))) if (x.type !== "literal") p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
export function zonedToUtc(y, m, d, h, mi, tz) {
  const guess = Date.UTC(y, m - 1, d, h, mi, 0);
  let t = guess - (wallAsUtc(guess, tz) - guess);
  t = guess - (wallAsUtc(t, tz) - t);
  return t;
}
export function localDate(ms, tz) { const w = new Date(wallAsUtc(ms, tz)); return { y: w.getUTCFullYear(), m: w.getUTCMonth() + 1, d: w.getUTCDate(), weekday: w.getUTCDay() }; }
export function stamp(ms, tz) {
  const w = new Date(wallAsUtc(ms, tz)).toISOString();
  return `${w.slice(0, 10)}_${w.slice(11, 19).replace(/:/g, "-")}`;
}
function slotsOfDay(cfg, y, m, d) {
  const [hh, mm] = cfg.time.split(":").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (cfg.frequency === "weekly" && dow !== cfg.weekday) return [];
  const times = cfg.frequency === "twice_daily" ? [[hh, mm], [(hh + 12) % 24, mm]] : [[hh, mm]];
  return times.map(([h, mi]) => zonedToUtc(y, m, d, h, mi, cfg.timezone));
}
function dayShift(ld, n) { const dt = new Date(Date.UTC(ld.y, ld.m - 1, ld.d + n)); return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() }; }
/** Ultimo horario programado <= agora (ou null). */
export function lastSlot(cfg, nowMs) {
  const today = localDate(nowMs, cfg.timezone);
  let best = null;
  for (let n = 0; n <= 9; n++) { const dd = dayShift(today, -n); for (const s of slotsOfDay(cfg, dd.y, dd.m, dd.d)) if (s <= nowMs && (best === null || s > best)) best = s; }
  return best;
}
/** Proximo horario programado > agora (ou null). */
export function nextSlot(cfg, nowMs) {
  const today = localDate(nowMs, cfg.timezone);
  let best = null;
  for (let n = 0; n <= 9; n++) { const dd = dayShift(today, n); for (const s of slotsOfDay(cfg, dd.y, dd.m, dd.d)) if (s > nowMs && (best === null || s < best)) best = s; }
  return best;
}

// ---------- processos ----------
export function pgEnv() {
  const u = new URL(process.env.BACKUP_DB_URL || "");
  const host = ["127.0.0.1", "localhost"].includes(u.hostname) ? "host.docker.internal" : u.hostname; // de dentro do container, loopback nao e o host
  return { PGHOST: host, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password), PGDATABASE: decodeURIComponent(u.pathname.slice(1)) || "postgres", PGCONNECT_TIMEOUT: "10" };
}
export function run(cmd, args, { env = {}, timeoutMs = 30 * 60_000, input } = {}) {
  return new Promise((resolve, reject) => {
    const p = execFile(cmd, args, { env: { PATH: process.env.PATH, ...env }, timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, encoding: "utf8" }, (err, stdout, stderr) => {
      if (err) {
        const msg = String(stderr || err.message || "").replace(/postgres(ql)?:\/\/[^\s]+/gi, "postgres://***").trim().split("\n").slice(-3).join(" ").slice(0, 400);
        return reject(new Error(`${cmd} falhou: ${msg}`));
      }
      resolve(stdout);
    });
    if (input !== undefined) p.stdin.end(input);
  });
}
export const psql = (sql, extra = []) => run("psql", ["-X", "-At", "-v", "ON_ERROR_STOP=1", ...extra, "-c", sql], { env: pgEnv(), timeoutMs: 60_000 }).then((s) => s.trim());

export function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(file).on("data", (d) => h.update(d)).on("error", reject).on("end", () => resolve(h.digest("hex")));
  });
}

// ---------- Storage (API suportada) ----------
const supaUrl = () => (process.env.SUPABASE_INTERNAL_URL || "").replace(/\/$/, "");
const authHeaders = () => ({ apikey: process.env.SUPABASE_SERVICE_ROLE_KEY || "", Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY || ""}` });
const encPath = (p) => p.split("/").map(encodeURIComponent).join("/");
export const SAFE_OBJECT_PATH = /^(?!.*\.\.)[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

export async function storageBucketInfo() {
  const r = await fetch(`${supaUrl()}/storage/v1/bucket/${BUCKET}`, { headers: authHeaders(), signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Storage indisponível (HTTP ${r.status}).`);
  const b = await r.json();
  return { name: b.name, public: !!b.public, fileSizeLimit: b.file_size_limit ?? null, allowedMimeTypes: b.allowed_mime_types ?? null };
}
export async function downloadObject(objectPath, destFile) {
  const r = await fetch(`${supaUrl()}/storage/v1/object/authenticated/${BUCKET}/${encPath(objectPath)}`, { headers: authHeaders(), signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`Objeto ausente ou ilegível no Storage (HTTP ${r.status}).`);
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  fs.writeFileSync(destFile, Buffer.from(await r.arrayBuffer()), { mode: 0o600 });
}
export async function uploadObject(objectPath, file, contentType) {
  const r = await fetch(`${supaUrl()}/storage/v1/object/${BUCKET}/${encPath(objectPath)}`, { method: "POST", headers: { ...authHeaders(), "Content-Type": contentType, "x-upsert": "true", "cache-control": "private, max-age=0" }, body: fs.readFileSync(file), signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`Falha ao enviar objeto ao Storage (HTTP ${r.status}).`);
}
export async function listObjectPaths() {
  const out = [];
  const walk = async (prefix) => {
    for (let offset = 0; ; offset += 100) {
      const r = await fetch(`${supaUrl()}/storage/v1/object/list/${BUCKET}`, { method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ prefix, limit: 100, offset }), signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`Falha ao listar o Storage (HTTP ${r.status}).`);
      const items = await r.json();
      for (const it of items) { const p = prefix ? `${prefix}/${it.name}` : it.name; if (it.id === null) await walk(p); else out.push(p); }
      if (items.length < 100) break;
    }
  };
  await walk("");
  return out;
}
export async function removeObjectsApi(paths) {
  for (let i = 0; i < paths.length; i += 100) {
    const r = await fetch(`${supaUrl()}/storage/v1/object/${BUCKET}`, { method: "DELETE", headers: { ...authHeaders(), "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: paths.slice(i, i + 100) }), signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`Falha ao remover objetos do Storage (HTTP ${r.status}).`);
  }
}
export async function servicesAvailable() {
  try { await psql("select 1"); } catch { return { ok: false, reason: "Banco de dados indisponível." }; }
  try { await storageBucketInfo(); } catch (e) { return { ok: false, reason: e.message }; }
  return { ok: true };
}

// ---------- manutencao ----------
export const MAINT_FILE = path.join(CONTROL, "maintenance.json");
export function setMaintenance(mode, runId, ttlMs) {
  writeJsonAtomic(MAINT_FILE, { mode, runId, since: new Date().toISOString(), expiresAt: ttlMs ? new Date(Date.now() + ttlMs).toISOString() : null });
}
export function renewMaintenance(ttlMs) { const m = readJson(MAINT_FILE); if (m && m.mode === "backup") writeJsonAtomic(MAINT_FILE, { ...m, expiresAt: new Date(Date.now() + ttlMs).toISOString() }); }
export function clearMaintenance() { try { fs.rmSync(MAINT_FILE, { force: true }); } catch { /* nada */ } }

// ---------- listagem de backups ----------
export function listBackups() {
  const out = [];
  for (const cat of CATEGORIES) {
    const dir = path.join(BACKUPS, cat);
    let names = [];
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const n of names) {
      if (!NAME_RE.test(n)) continue; // ignora .partial, .meta.json e qualquer outro arquivo
      const meta = readJson(path.join(dir, `${n}.meta.json`), null);
      let size = 0; try { size = fs.statSync(path.join(dir, n)).size; } catch { continue; }
      out.push({ name: n, category: cat, size, meta });
    }
  }
  return out.sort((a, b) => (b.meta?.finishedAt ?? "").localeCompare(a.meta?.finishedAt ?? "") || b.name.localeCompare(a.name));
}
export const fsFree = (dir) => { try { const s = fs.statfsSync(dir); return { freeBytes: Number(s.bavail) * Number(s.bsize), totalBytes: Number(s.blocks) * Number(s.bsize) }; } catch { return null; } };

// ---------- regras puras (testadas em tests/unit) ----------
/** Decide se o worker deve iniciar um backup programado agora. Nunca dispara com o automatico desativado (inclui recuperacao). */
export function scheduleDecision({ cfg, now, lastSuccessMs, lastAttemptMs, servicesOk }) {
  if (!cfg.enabled) return { run: false, reason: "disabled" };
  const slot = lastSlot(cfg, now);
  if (slot === null) return { run: false, reason: "no-slot" };
  if (lastSuccessMs >= slot) return { run: false, reason: "up-to-date" };
  if (now - lastAttemptMs <= 30 * 60_000) return { run: false, reason: "cooldown" };
  if (!servicesOk) return { run: false, reason: "services-unavailable" };
  return { run: true, trigger: now - slot > 15 * 60_000 ? "recovered" : "scheduled", slot };
}
/** Mensagem de erro (ou null) se o espaco livre nao comporta a operacao. */
export function spaceError(freeBytes, needBytes) {
  if (freeBytes === null || freeBytes === undefined) return null; // nao mensuravel
  return freeBytes < needBytes ? `Espaço em disco insuficiente: disponível ${(freeBytes / 1e6).toFixed(0)} MB, necessário cerca de ${(needBytes / 1e6).toFixed(0)} MB.` : null;
}
/** Mensagem de erro (ou null) se o backup nao puder ser restaurado neste ambiente sem migracao validada. */
export function compatibilityError(manifest, serverVersion, currentMigrations) {
  if (manifest.formatVersion !== FORMAT_VERSION) return "Versão do formato de backup incompatível.";
  if (String(serverVersion).split(".")[0] !== String(manifest.postgresVersion).split(".")[0]) return `PostgreSQL incompatível (backup ${manifest.postgresVersion}, atual ${serverVersion}).`;
  if (JSON.stringify(currentMigrations) !== JSON.stringify(manifest.migrations)) return "As migrations do backup diferem das do sistema atual. Não há procedimento de migração validado para restaurar este backup.";
  return null;
}
