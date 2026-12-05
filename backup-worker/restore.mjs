// Restauracao controlada (somente por acao explicita do administrador, via script local).
//   node restore.mjs verify  <arquivo>            restaura em banco TEMPORARIO isolado e confere tudo (nao altera o sistema)
//   node restore.mjs restore <arquivo> [--yes] [--skip-safety]   substitui os dados atuais (pede confirmacao)
//   node restore.mjs release                       libera o modo de manutencao apos uma restauracao interrompida
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { runBackup, validateArchive } from "./backup.mjs";
import { BACKUPS, BUCKET, CATEGORIES, MAINT_FILE, NAME_RE, SAFE_OBJECT_PATH, WORK, clearMaintenance, fsFree, listObjectPaths, loadConfig, pgEnv, psql, readJson, removeObjectsApi, run, servicesAvailable, setMaintenance, uploadObject, CONTROL } from "./lib.mjs";

const out = (m) => console.log(m);
const [, , cmd, fileArg, ...flags] = process.argv;

function resolveBackup(arg) {
  if (!arg) throw new Error("Informe o nome do arquivo de backup (veja a lista em Configurações ou a pasta de backups).");
  const name = path.basename(arg);
  if (!NAME_RE.test(name)) throw new Error("Nome de arquivo inválido. Use um arquivo gerado pelo sistema (bertcruz3d_backup_*.tar.gz).");
  for (const c of CATEGORIES) { const p = path.join(BACKUPS, c, name); if (fs.existsSync(p)) return p; }
  throw new Error("Arquivo não encontrado nas pastas de backup autorizadas.");
}
const major = (v) => String(v).split(".")[0];

async function checks(manifest, extractDir, { live }) {
  const errs = [];
  const eq = async (label, sql, expected) => { const got = Number(await psql(sql)); if (got !== expected) errs.push(`${label}: esperado ${expected}, obtido ${got}`); };
  const c = manifest.counts;
  await eq("vendas", "select count(*) from app.orders", c.orders);
  await eq("imagens (metadados)", "select count(*) from app.order_images", c.images);
  await eq("histórico da calculadora", "select count(*) from app.price_calculations", c.calculations);
  await eq("perfis", "select count(*) from app.profiles", c.profiles);
  await eq("usuários de autenticação", "select count(*) from auth.users", c.authUsers);
  await eq("configuração de preço (singleton)", "select count(*) from app.pricing_settings", c.pricingSettings);
  await eq("perfis sem usuário de autenticação", "select count(*) from app.profiles p left join auth.users u on u.id=p.auth_user_id where u.id is null", 0);
  if (Number(await psql("select count(*) from app.profiles where role='ADMIN'")) < 1) errs.push("nenhum administrador após a restauração");
  await eq("vendas com mais de uma imagem principal", "select count(*) from (select order_id from app.order_images where is_primary group by order_id having count(*)>1) t", 0);
  await eq("vendas com imagens e sem principal", "select count(*) from (select order_id from app.order_images group by order_id having count(*) filter (where is_primary)=0) t", 0);
  const byStatus = Number(await psql("select count(*) from app.orders where status in ('PENDING','COMPLETED','CANCELLED')"));
  if (byStatus !== c.orders) errs.push("dashboard: soma por status difere do total de vendas");
  const refs = (await psql("select storage_path from app.order_images")).split("\n").filter(Boolean);
  for (const r of refs) if (!fs.existsSync(path.join(extractDir, "storage", BUCKET, r))) errs.push(`imagem ausente no pacote: ${r}`);
  if (live) {
    const present = new Set(await listObjectPaths());
    for (const r of refs) if (!present.has(r)) errs.push(`imagem ausente no Storage: ${r}`);
  }
  return errs;
}

async function verify(file) {
  const id = crypto.randomBytes(4).toString("hex");
  const extract = path.join(WORK, `verify-${id}`);
  const db = `bertcruz_restore_test_${id}`;
  let created = false;
  const base = pgEnv();
  try {
    out("1/4 Validando arquivo, manifesto e checksums...");
    const manifest = await validateArchive(file, { keepDir: extract });
    out(`    OK: backup ${manifest.id} (${manifest.startedAt}), ${manifest.files.count} imagem(ns), PostgreSQL ${manifest.postgresVersion}.`);
    out(`2/4 Criando banco temporário isolado (${db})...`);
    await psql(`create database "${db}"`); created = true;
    out("3/4 Restaurando no banco temporário (o sistema em uso NÃO é alterado)...");
    for (const sc of ["app", "auth"]) await run("psql", ["-X", "-v", "ON_ERROR_STOP=1", "-d", db, "-c", `create schema ${sc}`], { env: base, timeoutMs: 30_000 });
    try { await run("pg_restore", ["--no-owner", "--no-acl", "-n", "app", "-n", "auth", "-d", db, path.join(extract, "database.dump")], { env: base, timeoutMs: 20 * 60_000 }); }
    catch (e) { out(`    aviso do pg_restore (verificado a seguir): ${e.message.slice(0, 200)}`); }
    out("4/4 Conferindo contagens, relacionamentos, imagens e indicadores...");
    process.env.BACKUP_DB_URL = process.env.BACKUP_DB_URL.replace(/\/[^/?]*(\?.*)?$/, `/${db}`);
    const errs = await checks(manifest, extract, { live: false });
    if (errs.length) { out("\nFALHOU:"); errs.forEach((e) => out(`  - ${e}`)); return 1; }
    out(`\nOK: restauração de teste concluída com sucesso.\n    vendas=${manifest.counts.orders} imagens=${manifest.counts.images} cálculos=${manifest.counts.calculations} usuários=${manifest.counts.authUsers}`);
    return 0;
  } finally {
    process.env.BACKUP_DB_URL = process.env.BACKUP_DB_URL_ORIG;
    if (created) { try { await psql(`drop database if exists "${db}" with (force)`); } catch { out(`Aviso: remova manualmente o banco temporário ${db}.`); } }
    fs.rmSync(extract, { recursive: true, force: true });
  }
}

async function restore(file) {
  const worker = readJson(path.join(CONTROL, "worker.json"));
  if (worker?.busy) throw new Error("Há um backup em andamento. Aguarde terminar e tente novamente.");
  const svc = await servicesAvailable(); if (!svc.ok) throw new Error(svc.reason);
  const extract = path.join(WORK, `restore-${crypto.randomBytes(4).toString("hex")}`);
  try {
    out("1/8 Validando arquivo, manifesto e checksums...");
    const manifest = await validateArchive(file, { keepDir: extract });
    out("2/8 Verificando compatibilidade...");
    const serverVer = await psql("show server_version");
    if (major(serverVer) !== major(manifest.postgresVersion)) throw new Error(`PostgreSQL incompatível (backup ${manifest.postgresVersion}, atual ${serverVer}).`);
    let current = []; try { current = (await psql("select migration_name from public._prisma_migrations order by migration_name")).split("\n").filter(Boolean); } catch { /* ausente */ }
    if (JSON.stringify(current) !== JSON.stringify(manifest.migrations)) throw new Error("As migrations do backup diferem das do sistema atual. Não há procedimento de migração validado para restaurar este backup.");
    const free = fsFree(BACKUPS); const need = manifest.files.bytes + manifest.database.bytes;
    if (free && free.freeBytes < need * 2) throw new Error("Espaço em disco insuficiente para restaurar.");
    out(`    Backup de ${manifest.startedAt}: ${manifest.counts.orders} venda(s), ${manifest.counts.images} imagem(ns).`);
    out("\nATENÇÃO: os dados ATUAIS (vendas, imagens, cálculos, configurações e usuários) serão SUBSTITUÍDOS pelos do backup.");
    out("Alterações feitas depois dessa data serão perdidas. Um backup de segurança do estado atual será criado antes.");
    if (!flags.includes("--yes")) {
      if (!process.stdin.isTTY) throw new Error("Confirmação necessária: execute em terminal interativo ou use --yes.");
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      const a = (await rl.question("Digite RESTAURAR para continuar: ")).trim(); rl.close();
      if (a !== "RESTAURAR") throw new Error("Restauração cancelada. Nada foi alterado.");
    }
    out("3/8 Suspendendo gravações (modo de manutenção)...");
    setMaintenance("restore", "restore", null);
    await new Promise((r) => setTimeout(r, 4000));
    out("4/8 Criando backup de segurança do estado atual...");
    if (flags.includes("--skip-safety")) out("    PULADO por --skip-safety.");
    else {
      const sid = crypto.randomUUID();
      const r = await runBackup({ id: sid, kind: "manual", trigger: "pre-restore", cfg: loadConfig().config, safetyBackup: true, externalLock: true });
      if (!r.ok) { clearMaintenance(); throw new Error(`Não foi possível criar o backup de segurança (${r.error}). Nada foi alterado. Use --skip-safety apenas se aceitar o risco.`); }
      out(`    Backup de segurança: ${r.name}`);
    }
    try {
      out("5/8 Restaurando autenticação...");
      await psql("truncate table auth.users cascade");
      const toc = (await run("pg_restore", ["-l", path.join(extract, "database.dump")])).split("\n");
      for (const table of ["users", "identities"]) { // users antes de identities (chave estrangeira)
        const list = toc.filter((l) => new RegExp(`TABLE DATA auth ${table} `).test(l));
        if (list.length !== 1) throw new Error(`Dados de auth.${table} não encontrados no backup.`);
        fs.writeFileSync(path.join(extract, `auth-${table}.list`), list[0] + "\n");
        await run("pg_restore", ["-n", "auth", "--data-only", "-L", path.join(extract, `auth-${table}.list`), "-d", pgEnv().PGDATABASE, path.join(extract, "database.dump")], { env: pgEnv(), timeoutMs: 20 * 60_000 });
      }
      out("6/8 Restaurando banco de dados...");
      await run("pg_restore", ["-n", "app", "--clean", "--if-exists", "--no-owner", "--exit-on-error", "-d", pgEnv().PGDATABASE, path.join(extract, "database.dump")], { env: pgEnv(), timeoutMs: 30 * 60_000 });
      out("7/8 Restaurando imagens do Storage...");
      const keep = new Set();
      for (const it of manifest.files.items) { if (!SAFE_OBJECT_PATH.test(it.objectPath)) throw new Error("Caminho inseguro no manifesto."); await uploadObject(it.objectPath, path.join(extract, it.path), it.contentType); keep.add(it.objectPath); }
      const extra = (await listObjectPaths()).filter((p) => !keep.has(p));
      if (extra.length) await removeObjectsApi(extra);
      out("8/8 Validando o resultado...");
      const errs = await checks(manifest, extract, { live: true });
      if (errs.length) throw new Error(`Validação pós-restauração falhou: ${errs.slice(0, 5).join("; ")}`);
    } catch (e) {
      out(`\nFALHA NA RESTAURAÇÃO: ${e.message}`);
      out("O sistema permanece em MANUTENÇÃO (não foi liberado em estado parcial).");
      out("Corrija o problema e execute a restauração novamente (ou restaure o backup de segurança). Para liberar manualmente: restore.ps1 -Liberar");
      return 1;
    }
    clearMaintenance();
    out("\nOK: restauração concluída e validada. Sistema liberado. Usuários precisarão entrar novamente.");
    return 0;
  } finally { fs.rmSync(extract, { recursive: true, force: true }); }
}

process.env.BACKUP_DB_URL_ORIG = process.env.BACKUP_DB_URL;
try {
  let code = 0;
  if (cmd === "verify") code = await verify(resolveBackup(fileArg));
  else if (cmd === "restore") code = await restore(resolveBackup(fileArg));
  else if (cmd === "release") { clearMaintenance(); out("Modo de manutenção liberado."); }
  else { out("Uso: restore.mjs verify|restore <arquivo> | release"); code = 2; }
  void MAINT_FILE;
  process.exit(code);
} catch (e) { console.error(`ERRO: ${e.message}`); process.exit(1); }
