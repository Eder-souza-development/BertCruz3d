// Ponte entre a aplicação e o backup-worker. A aplicação NÃO executa backups: só grava JSON no diretório de controle
// (pedidos e configuração) e lê o estado que o worker publica (heartbeat, execuções, lista de arquivos).
import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail } from "@/lib/api";
import { backupConfigSchema, BACKUP_NAME_RE, DEFAULT_BACKUP_CONFIG, type BackupConfig } from "./schemas";

// A aplicacao NAO executa backups nem comandos: apenas grava JSON validado no diretorio de controle e le o estado publicado pelo worker.
const CONTROL = () => process.env.CONTROL_DIR || "/control";
const BACKUPS = () => process.env.BACKUP_DIR || "/backups";
const CATEGORIES = ["daily", "weekly", "monthly", "manual"] as const;

export type RunStep = { key: string; label: string; state: "pending" | "running" | "done" | "failed"; at?: string };
export type RunState = "waiting" | "running" | "validating" | "completed" | "failed";
export type BackupRun = { id: string; kind: string; trigger: string; state: RunState; steps: RunStep[]; startedAt: string | null; finishedAt: string | null; error: string | null; file: string | null; size: number | null; requestedAt?: string };
export type BackupFile = { name: string; category: string; type: string; trigger: string | null; finishedAt: string | null; size: number; valid: boolean; counts: { orders: number; images: number } | null };
export type Maintenance = { mode: "backup" | "restore"; since: string; expiresAt: string | null } | null;

function readJson<T>(file: string): T | null { try { return JSON.parse(fs.readFileSync(file, "utf8")) as T; } catch { return null; } }
function writeJsonAtomic(file: string, obj: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function getMaintenance(): Maintenance {
  const m = readJson<{ mode: string; since: string; expiresAt: string | null }>(path.join(CONTROL(), "maintenance.json"));
  if (!m || (m.mode !== "backup" && m.mode !== "restore")) return null;
  if (m.expiresAt && Date.parse(m.expiresAt) < Date.now()) return null; // trava de backup expirada (worker caiu)
  return { mode: m.mode, since: m.since, expiresAt: m.expiresAt };
}

export function readConfig(): { config: BackupConfig; error: string | null } {
  const raw = readJson<unknown>(path.join(CONTROL(), "config.json"));
  if (raw === null) return { config: DEFAULT_BACKUP_CONFIG, error: null };
  const p = backupConfigSchema.safeParse(raw);
  return p.success ? { config: p.data, error: null } : { config: DEFAULT_BACKUP_CONFIG, error: "A configuração salva é inválida; os padrões aprovados estão em uso." };
}
export function saveConfig(input: unknown): BackupConfig {
  const config = backupConfigSchema.parse(input);
  writeJsonAtomic(path.join(CONTROL(), "config.json"), config);
  return config;
}

function listRuns(): BackupRun[] {
  const dir = path.join(CONTROL(), "runs");
  let files: string[] = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")); } catch { return []; }
  const runs = files.map((f) => readJson<BackupRun>(path.join(dir, f))).filter((r): r is BackupRun => !!r && typeof r.id === "string");
  return runs.sort((a, b) => (b.startedAt ?? b.requestedAt ?? "").localeCompare(a.startedAt ?? a.requestedAt ?? ""));
}
const isActive = (r: BackupRun) => r.state === "waiting" || r.state === "running" || r.state === "validating";

export function listBackupFiles(): BackupFile[] {
  const out: BackupFile[] = [];
  for (const cat of CATEGORIES) {
    const dir = path.join(BACKUPS(), cat);
    let names: string[] = [];
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const n of names) {
      if (!BACKUP_NAME_RE.test(n)) continue; // .partial e outros nunca aparecem como disponiveis
      const meta = readJson<{ type: string; trigger: string; finishedAt: string; validation?: { result?: string }; counts?: { orders: number; images: number } }>(path.join(dir, `${n}.meta.json`));
      let size = 0; try { size = fs.statSync(path.join(dir, n)).size; } catch { continue; }
      out.push({ name: n, category: cat, type: meta?.type ?? "unknown", trigger: meta?.trigger ?? null, finishedAt: meta?.finishedAt ?? null, size, valid: meta?.validation?.result === "ok", counts: meta?.counts ? { orders: meta.counts.orders, images: meta.counts.images } : null });
    }
  }
  return out.sort((a, b) => (b.finishedAt ?? "").localeCompare(a.finishedAt ?? "") || b.name.localeCompare(a.name));
}

type Heartbeat = { updatedAt: string; busy: string | null; services: { ok: boolean; reason?: string }; configError: string | null; nextRunAt: string | null; lastAutoAttemptAt: string | null; lastAutoSuccessAt: string | null; lastValidBackupAt: string | null; disk: { freeBytes: number; totalBytes: number } | null };

export function getOverview() {
  const hb = readJson<Heartbeat>(path.join(CONTROL(), "worker.json"));
  const online = !!hb && Date.now() - Date.parse(hb.updatedAt) < 45_000;
  const runs = listRuns();
  const files = listBackupFiles();
  const { config, error: cfgError } = readConfig();
  const lastValid = files.find((f) => f.valid) ?? null;
  const lastRun = runs.find((r) => !isActive(r)) ?? null;
  const alerts: string[] = [];
  if (!online) alerts.push("O serviço de backup (backup-worker) não está respondendo. Nenhum backup automático será executado até que ele volte.");
  else if (hb && !hb.services.ok) alerts.push(`O serviço de backup está ativo, mas ${hb.services.reason ?? "um serviço necessário está indisponível"}.`);
  if (lastRun?.state === "failed" && (!lastValid || (lastRun.finishedAt ?? "") > (lastValid.finishedAt ?? ""))) alerts.push(`A última tentativa de backup falhou: ${lastRun.error ?? "erro desconhecido"}`);
  if (config.enabled && (!lastValid || Date.now() - Date.parse(lastValid.finishedAt ?? "") > 36 * 3600_000)) alerts.push("Não há backup válido nas últimas 36 horas.");
  if (cfgError ?? hb?.configError) alerts.push((cfgError ?? hb?.configError) as string);
  return {
    service: { online, services: hb?.services ?? null, lastHeartbeatAt: hb?.updatedAt ?? null },
    config, nextRunAt: online ? hb?.nextRunAt ?? null : null,
    active: runs.find(isActive) ?? null, lastRun, lastValid, disk: hb?.disk ?? null, alerts,
    files: files.slice(0, 100), generatedAt: new Date().toISOString(),
  };
}

export function getRun(id: string): BackupRun | null {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  return readJson<BackupRun>(path.join(CONTROL(), "runs", `${id}.json`));
}

let requesting = false; // evita duas solicitacoes simultaneas nesta instancia
export function requestManualBackup(): BackupRun {
  if (requesting) fail(409, "Já existe uma solicitação em andamento.", "BACKUP_BUSY");
  requesting = true;
  try {
    const hb = readJson<Heartbeat>(path.join(CONTROL(), "worker.json"));
    if (!hb || Date.now() - Date.parse(hb.updatedAt) > 45_000) fail(503, "O serviço de backup não está disponível. Verifique se o backup-worker está em execução.", "WORKER_OFFLINE");
    if (getMaintenance()?.mode === "restore") fail(503, "O sistema está em manutenção por uma restauração.", "MAINTENANCE");
    const active = listRuns().find(isActive);
    if (active) fail(409, "Já existe um backup em andamento.", "BACKUP_BUSY", { runId: active.id, state: active.state });
    const id = crypto.randomUUID();
    const requestedAt = new Date().toISOString();
    const rec: BackupRun = { id, kind: "manual", trigger: "manual", state: "waiting", steps: [], startedAt: null, finishedAt: null, error: null, file: null, size: null, requestedAt };
    writeJsonAtomic(path.join(CONTROL(), "runs", `${id}.json`), rec);
    writeJsonAtomic(path.join(CONTROL(), "requests", `${id}.json`), { id, type: "manual", requestedAt });
    return rec;
  } finally { requesting = false; }
}

/** Resolve um arquivo SOMENTE a partir do nome validado, dentro das pastas autorizadas e apenas se validado pelo worker. */
export function resolveDownload(name: string): { file: string; size: number } | null {
  if (!BACKUP_NAME_RE.test(name)) return null;
  for (const cat of CATEGORIES) {
    const dir = path.join(BACKUPS(), cat);
    const file = path.join(dir, name);
    if (path.dirname(file) !== dir) continue;
    const meta = readJson<{ validation?: { result?: string } }>(`${file}.meta.json`);
    try { const st = fs.statSync(file); if (st.isFile() && meta?.validation?.result === "ok") return { file, size: st.size }; } catch { /* proxima */ }
  }
  return null;
}
