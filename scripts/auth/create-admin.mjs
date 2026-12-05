// Cria o administrador inicial (usuario do Better Auth + conta com hash da senha + perfil ADMIN) e executa o seed de precificacao. Idempotente.
// Uso: node scripts/auth/create-admin.mjs --email a@b.com --name "Nome Completo" [--no-seed]
// A senha e pedida no terminal (sem eco). Para automacao use a variavel ADMIN_PASSWORD (nao grave em arquivos).
import "dotenv/config";
import pg from "pg";
import { spawnSync } from "node:child_process";
import { askPassword, hashPassword, randomUUID } from "./_password.mjs";

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const email = arg("email")?.trim().toLowerCase();
const name = arg("name")?.trim();
if (!email || !name) { console.error('Uso: node scripts/auth/create-admin.mjs --email a@b.com --name "Nome Completo"'); process.exit(1); }

const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
await db.connect();
try {
  const existing = await db.query('select p.id from app.profiles p join app."user" u on u.id = p.auth_user_id where lower(u.email) = $1', [email]);
  if (existing.rowCount) {
    console.log("[OK] Administrador ja existe; nada alterado. (Para trocar a senha: npm run admin:reset-password)");
  } else {
    const password = await askPassword();
    if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres.");
    const hash = await hashPassword(password);
    const userId = randomUUID();
    await db.query("begin");
    await db.query('insert into app."user" (id, name, email, email_verified) values ($1, $2, $3, true)', [userId, name, email]);
    // Conta "credential": e onde o Better Auth guarda o hash da senha (accountId = id do usuario).
    await db.query('insert into app.account (id, account_id, provider_id, user_id, password, updated_at) values ($1, $2, \'credential\', $2, $3, now())', [randomUUID(), userId, hash]);
    await db.query("insert into app.profiles (auth_user_id, full_name, role) values ($1, $2, 'ADMIN')", [userId, name]);
    await db.query("commit");
    console.log("[OK] Administrador e perfil criados.");
  }
} catch (e) { await db.query("rollback").catch(() => {}); throw e; }
finally { await db.end(); }

if (!process.argv.includes("--no-seed")) {
  const r = spawnSync(process.execPath, ["scripts/db/seed.mjs"], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
