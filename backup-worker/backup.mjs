// Execucao de um backup completo: manutencao -> pg_dump -> Storage -> verificacao -> pacote -> validacao -> publicacao -> retencao.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { APP_VERSION, NAME_RE, BACKUPS, BUCKET, CATEGORIES, CONTROL, FORMAT_VERSION, SAFE_OBJECT_PATH, WORK, clearMaintenance, downloadObject, fsFree, listBackups, log, pgEnv, psql, readJson, renewMaintenance, run, setMaintenance, servicesAvailable, sha256File, stamp, storageBucketInfo, localDate, writeJsonAtomic } from "./lib.mjs";

const STEPS = [["preflight", "Verificando serviços e espaço em disco"], ["maintenance", "Bloqueando alterações administrativas"], ["database", "Exportando o banco de dados"], ["storage", "Exportando as imagens do Storage"], ["consistency", "Verificando consistência entre banco e imagens"], ["package", "Compactando o backup"], ["validate", "Validando o arquivo gerado"], ["publish", "Publicando e aplicando retenção"]];
const MAINT_TTL = 10 * 60_000;

export const runFile = (id) => path.join(CONTROL, "runs", `${id}.json`);

class RunStatus {
  constructor(id, kind, trigger) {
    this.d = { id, kind, trigger, state: "running", steps: STEPS.map(([key, label]) => ({ key, label, state: "pending" })), startedAt: new Date().toISOString(), finishedAt: null, error: null, file: null, size: null };
    this.save();
  }
  save() { writeJsonAtomic(runFile(this.d.id), this.d); }
  step(key, state = "running") {
    const s = this.d.steps.find((x) => x.key === key); s.state = state; s.at = new Date().toISOString();
    if (key === "validate" && state === "running") this.d.state = "validating";
    this.save();
  }
  finish(state, extra = {}) { Object.assign(this.d, { state, finishedAt: new Date().toISOString() }, extra); this.save(); }
}

const friendly = (e) => {
  const m = String(e?.message ?? e);
  return m.length > 300 ? m.slice(0, 300) : m;
};

async function estimateBytes() {
  const [db, img] = await Promise.all([psql("select coalesce(sum(pg_total_relation_size(c.oid)),0) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('app','auth') and c.relkind='r'"), psql("select coalesce(sum(size_bytes),0) from app.order_images")]);
  return Number(db) + Number(img);
}

/** Cria o registro inicial (estado "aguardando") para que a interface veja o pedido antes da execucao. */
export function createRunRecord(id, kind, trigger) {
  const d = { id, kind, trigger, state: "waiting", steps: STEPS.map(([key, label]) => ({ key, label, state: "pending" })), startedAt: null, finishedAt: null, error: null, file: null, size: null, requestedAt: new Date().toISOString() };
  writeJsonAtomic(runFile(id), d);
}

export async function runBackup({ id, kind, trigger, cfg, safetyBackup = false, externalLock = false }) {
  const rs = new RunStatus(id, kind, trigger);
  const tz = cfg.timezone;
  const startedMs = Date.now();
  const work = path.join(WORK, id);
  const keepAlive = setInterval(() => { if (!externalLock) renewMaintenance(MAINT_TTL); }, 15_000);
  let lockSet = false;
  let partial = null;
  try {
    // 1. pre-requisitos
    rs.step("preflight");
    const svc = await servicesAvailable();
    if (!svc.ok) throw new Error(svc.reason);
    for (const c of CATEGORIES) fs.mkdirSync(path.join(BACKUPS, c), { recursive: true, mode: 0o700 });
    const need = (await estimateBytes()) * 3 + 200 * 1024 * 1024; // dump + imagens + pacote + margem
    const free = fsFree(BACKUPS);
    if (free && free.freeBytes < need) throw new Error(`Espaço em disco insuficiente: disponível ${(free.freeBytes / 1e6).toFixed(0)} MB, necessário cerca de ${(need / 1e6).toFixed(0)} MB.`);
    fs.rmSync(work, { recursive: true, force: true });
    fs.mkdirSync(path.join(work, "storage", BUCKET), { recursive: true });
    rs.step("preflight", "done");

    // 2. janela de manutencao: bloqueia gravacoes administrativas e aguarda as em andamento
    rs.step("maintenance");
    if (!externalLock) { setMaintenance("backup", id, MAINT_TTL); lockSet = true; }
    await new Promise((r) => setTimeout(r, 3000));
    for (let i = 0; i < 30; i++) {
      const active = Number(await psql("select count(*) from pg_stat_activity where usename='bertcruz_app' and state<>'idle' and pid<>pg_backend_pid()"));
      if (active === 0) break;
      if (i === 29) throw new Error("Operações administrativas em andamento não terminaram a tempo.");
      await new Promise((r) => setTimeout(r, 1000));
    }
    rs.step("maintenance", "done");

    // 3. banco (app + dados de autenticacao). pg_dump usa um unico snapshot consistente.
    rs.step("database");
    const dump = path.join(work, "database.dump");
    await run("pg_dump", ["-Fc", "-Z", "6", "-n", "app", "-n", "auth", "--no-owner", "-f", dump], { env: pgEnv() });
    await run("pg_restore", ["-l", dump], { timeoutMs: 120_000 }); // o dump precisa ser legivel
    const counts = {
      orders: Number(await psql("select count(*) from app.orders")), images: Number(await psql("select count(*) from app.order_images")),
      calculations: Number(await psql("select count(*) from app.price_calculations")), profiles: Number(await psql("select count(*) from app.profiles")),
      authUsers: Number(await psql("select count(*) from auth.users")), pricingSettings: Number(await psql("select count(*) from app.pricing_settings")),
    };
    const pgVersion = (await psql("show server_version")).split(" ")[0];
    let migrations = [];
    try { migrations = (await psql("select migration_name from public._prisma_migrations order by migration_name")).split("\n").filter(Boolean); } catch { /* tabela ausente */ }
    const refs = (await psql("select storage_path || '|' || mime_type || '|' || size_bytes from app.order_images order by storage_path")).split("\n").filter(Boolean).map((l) => { const [p, m, s] = l.split("|"); return { path: p, contentType: m, bytes: Number(s) }; });
    rs.step("database", "done");

    // 4. Storage pela API suportada
    rs.step("storage");
    const bucket = await storageBucketInfo();
    const files = [];
    for (const r of refs) {
      if (!SAFE_OBJECT_PATH.test(r.path)) throw new Error("Caminho de imagem inválido no banco; backup abortado.");
      const dest = path.join(work, "storage", BUCKET, r.path);
      await downloadObject(r.path, dest);
      const st = fs.statSync(dest);
      files.push({ path: `storage/${BUCKET}/${r.path}`, objectPath: r.path, contentType: r.contentType, bytes: st.size, sha256: await sha256File(dest) });
    }
    rs.step("storage", "done");

    // 5. consistencia: todas as referencias existem e nada mudou durante a captura
    rs.step("consistency");
    const after = Number(await psql("select count(*) from app.order_images"));
    const afterOrders = Number(await psql("select count(*) from app.orders"));
    if (after !== counts.images || afterOrders !== counts.orders) throw new Error("O banco foi alterado durante a captura; o backup foi descartado. Tente novamente.");
    if (files.length !== counts.images) throw new Error("Quantidade de imagens exportadas difere das referências do banco.");
    rs.step("consistency", "done");
    if (lockSet) { clearMaintenance(); lockSet = false; } // captura consistente concluida: libera as alteracoes

    // 6. manifesto, checksums e pacote .partial
    rs.step("package");
    const dumpSha = await sha256File(dump);
    const finishedForName = Date.now();
    const category = safetyBackup || kind === "manual" ? "manual" : "daily";
    const shortId = id.replace(/-/g, "").slice(0, 8);
    const name = `bertcruz3d_backup_${stamp(startedMs, tz)}_${category}_${shortId}.tar.gz`;
    const manifest = {
      id, formatVersion: FORMAT_VERSION, type: kind === "manual" ? "manual" : "automatic", category, trigger, safetyBackup,
      startedAt: new Date(startedMs).toISOString(), timezone: tz, appVersion: APP_VERSION, postgresVersion: pgVersion,
      supabaseEnvironment: { kind: "supabase-cli-local", projectId: process.env.SUPABASE_PROJECT_ID || "bertcruz3d" },
      migrations, schemas: ["app", "auth"], buckets: [bucket], counts,
      files: { count: files.length, bytes: files.reduce((n, f) => n + f.bytes, 0), items: files.map(({ path: p, objectPath, contentType, bytes, sha256 }) => ({ path: p, objectPath, contentType, bytes, sha256 })) },
      database: { file: "database.dump", sha256: dumpSha, bytes: fs.statSync(dump).size },
      checksumsFile: "checksums.sha256",
      preValidation: { databaseDumpReadable: true, storageReferencesAllPresent: true, countsStable: true },
    };
    fs.writeFileSync(path.join(work, "manifest.json"), JSON.stringify(manifest, null, 2), { mode: 0o600 });
    const lines = [`${dumpSha}  database.dump`, ...files.map((f) => `${f.sha256}  ${f.path}`), `${await sha256File(path.join(work, "manifest.json"))}  manifest.json`];
    fs.writeFileSync(path.join(work, "checksums.sha256"), lines.join("\n") + "\n", { mode: 0o600 });
    const targetDir = path.join(BACKUPS, category);
    partial = path.join(targetDir, `${name}.partial`);
    await run("tar", ["-czf", partial, "-C", work, "database.dump", "storage", "manifest.json", "checksums.sha256"], { timeoutMs: 20 * 60_000 });
    fs.chmodSync(partial, 0o600);
    rs.step("package", "done");

    // 7. validacao do arquivo final (reextrai e confere tudo) antes de publicar
    rs.step("validate");
    await validateArchive(partial, { expect: { id, files: files.length, orders: counts.orders } });
    rs.step("validate", "done");

    // 8. publicacao (rename atomico), metadados e retencao
    rs.step("publish");
    const finalPath = path.join(targetDir, name);
    fs.renameSync(partial, finalPath); partial = null;
    const size = fs.statSync(finalPath).size;
    const meta = { id, name, category, type: manifest.type, trigger, startedAt: manifest.startedAt, finishedAt: new Date().toISOString(), size, sha256: await sha256File(finalPath), timezone: tz, appVersion: APP_VERSION, postgresVersion: pgVersion, counts, validation: { result: "ok", checkedAt: new Date().toISOString() }, safetyBackup };
    writeJsonAtomic(`${finalPath}.meta.json`, meta);
    if (category === "daily") await promote(finalPath, meta, cfg);
    applyRetention(cfg, id);
    rs.step("publish", "done");
    rs.finish("completed", { file: name, size });
    log(`backup ${id} concluído: ${name}`);
    return { ok: true, name, finishedMs: finishedForName };
  } catch (e) {
    log(`backup ${id} falhou: ${friendly(e)}`);
    const cur = rs.d.steps.find((s) => s.state === "running"); if (cur) cur.state = "failed";
    rs.finish("failed", { error: friendly(e) });
    return { ok: false, error: friendly(e) };
  } finally {
    clearInterval(keepAlive);
    if (lockSet) clearMaintenance();
    if (partial) fs.rmSync(partial, { force: true });
    fs.rmSync(work, { recursive: true, force: true });
  }
}

/** Reextrai o pacote em area temporaria e confere formato, manifesto, checksums, dump e referencias. Lanca erro se algo falhar. */
export async function validateArchive(file, { expect = null, keepDir = null } = {}) {
  const dir = keepDir ?? path.join(WORK, `validate-${crypto.randomBytes(4).toString("hex")}`);
  try {
    fs.mkdirSync(dir, { recursive: true });
    await listArchiveSafely(file);
    await run("tar", ["-xzf", file, "-C", dir, "--no-same-owner", "--no-same-permissions"], { timeoutMs: 20 * 60_000 });
    for (const req of ["database.dump", "manifest.json", "checksums.sha256"]) if (!fs.existsSync(path.join(dir, req))) throw new Error(`Arquivo obrigatório ausente no backup: ${req}`);
    const manifest = readJson(path.join(dir, "manifest.json"), null);
    if (!manifest || manifest.formatVersion !== FORMAT_VERSION) throw new Error("Manifesto ausente ou com versão de formato incompatível.");
    if (expect && (manifest.id !== expect.id || manifest.files.count !== expect.files)) throw new Error("Manifesto não corresponde ao conteúdo esperado.");
    for (const line of fs.readFileSync(path.join(dir, "checksums.sha256"), "utf8").split("\n").filter(Boolean)) {
      const m = /^([a-f0-9]{64})  (.+)$/.exec(line);
      if (!m || m[2].includes("..") || path.isAbsolute(m[2])) throw new Error("Lista de checksums inválida.");
      const f = path.join(dir, m[2]);
      if (!fs.existsSync(f)) throw new Error(`Arquivo listado nos checksums não existe: ${m[2]}`);
      if ((await sha256File(f)) !== m[1]) throw new Error(`Checksum SHA-256 incorreto: ${m[2]}`);
    }
    for (const it of manifest.files.items) { if (!SAFE_OBJECT_PATH.test(it.objectPath) || it.path !== `storage/${BUCKET}/${it.objectPath}` || !fs.existsSync(path.join(dir, it.path))) throw new Error("Imagem referenciada pelo manifesto ausente no pacote."); }
    await run("pg_restore", ["-l", path.join(dir, "database.dump")], { timeoutMs: 120_000 });
    return manifest;
  } finally {
    if (!keepDir) fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Inspeciona as entradas antes de extrair: sem caminhos absolutos, "..", links, dispositivos ou expansao excessiva. */
export async function listArchiveSafely(file, { maxEntries = 200_000, maxBytes = 50 * 1024 ** 3 } = {}) {
  const out = await run("tar", ["-tvzf", file], { timeoutMs: 10 * 60_000 });
  let n = 0, total = 0;
  for (const line of out.split("\n").filter(Boolean)) {
    n++;
    const type = line[0];
    if (type !== "-" && type !== "d") throw new Error("O arquivo contém entradas não permitidas (links ou dispositivos).");
    const m = /^\S+\s+\S+\s+(\d+)\s+\S+\s+\S+\s+(.*)$/.exec(line);
    if (!m) throw new Error("Não foi possível interpretar o conteúdo do arquivo.");
    const p = m[2];
    if (p.startsWith("/") || p.split("/").includes("..") || /^[A-Za-z]:/.test(p)) throw new Error("O arquivo contém caminhos inseguros.");
    total += Number(m[1]);
    if (n > maxEntries || total > maxBytes) throw new Error("O arquivo excede os limites de segurança de extração.");
  }
  if (n === 0) throw new Error("O arquivo está vazio.");
  return { entries: n, bytes: total };
}

const isoWeekKey = (ms, tz) => { const { y, m, d } = localDate(ms, tz); const dt = new Date(Date.UTC(y, m - 1, d)); const dow = (dt.getUTCDay() + 6) % 7; dt.setUTCDate(dt.getUTCDate() - dow + 3); const first = new Date(Date.UTC(dt.getUTCFullYear(), 0, 4)); return `${dt.getUTCFullYear()}-W${String(1 + Math.round(((dt - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7)).padStart(2, "0")}`; };
const monthKey = (ms, tz) => { const { y, m } = localDate(ms, tz); return `${y}-${String(m).padStart(2, "0")}`; };

/** Promocao: a primeira copia automatica valida de cada semana (seg-dom) vira semanal; a primeira de cada mes vira mensal. Usa hardlink quando possivel. */
async function promote(srcPath, meta, cfg) {
  const tz = cfg.timezone;
  for (const [cat, keyFn] of [["weekly", isoWeekKey], ["monthly", monthKey]]) {
    const key = keyFn(Date.parse(meta.startedAt), tz);
    const has = listBackups().some((b) => b.category === cat && b.meta?.validation?.result === "ok" && b.meta?.type === "automatic" && keyFn(Date.parse(b.meta.startedAt), tz) === key);
    if (has) continue;
    const name = meta.name.replace("_daily_", `_${cat}_`);
    const dest = path.join(BACKUPS, cat, name);
    try { fs.linkSync(srcPath, dest); } catch { fs.copyFileSync(srcPath, dest); } // hardlink evita copia redundante; fallback para copia
    fs.chmodSync(dest, 0o600);
    writeJsonAtomic(`${dest}.meta.json`, { ...meta, name, category: cat });
  }
}

/** Retencao: apos criar/validar a nova copia; nunca toca manuais, nem a ultima copia valida, nem arquivos fora do padrao. */
export function applyRetention(cfg, currentRunId) {
  const all = listBackups();
  const lastValid = all.find((b) => b.meta?.validation?.result === "ok");
  for (const cat of ["daily", "weekly", "monthly"]) {
    const keep = cfg.retention[cat];
    const items = all.filter((b) => b.category === cat && b.meta?.validation?.result === "ok" && b.meta?.id !== currentRunId);
    const current = all.filter((b) => b.category === cat && b.meta?.id === currentRunId);
    const valid = [...current, ...items];
    for (const old of valid.slice(keep)) {
      if (lastValid && old.name === lastValid.name && old.category === lastValid.category) continue;
      const p = path.join(BACKUPS, cat, old.name);
      if (path.dirname(p) !== path.join(BACKUPS, cat) || !NAME_OK(old.name)) continue; // nunca fora do diretorio autorizado
      fs.rmSync(p, { force: true }); fs.rmSync(`${p}.meta.json`, { force: true });
      log(`retenção: removido ${old.name}`);
    }
  }
}
const NAME_OK = (n) => NAME_RE.test(n);
