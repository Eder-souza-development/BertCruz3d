// Redefine a senha de um administrador (substitui a recuperacao por e-mail). Roda no computador/servidor do sistema.
// Uso: node scripts/auth/reset-password.mjs --email a@b.com    (a senha nova e pedida no terminal, sem eco)
// Encerra todas as sessoes abertas desse usuario.
import "dotenv/config";
import pg from "pg";
import { askPassword, hashPassword } from "./_password.mjs";

const i = process.argv.indexOf("--email");
const email = i > -1 ? process.argv[i + 1]?.trim().toLowerCase() : undefined;
if (!email) { console.error("Uso: node scripts/auth/reset-password.mjs --email a@b.com"); process.exit(1); }

const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
await db.connect();
try {
  const u = await db.query('select u.id from app."user" u join app.profiles p on p.auth_user_id = u.id where lower(u.email) = $1 and p.role = \'ADMIN\'', [email]);
  if (!u.rowCount) throw new Error("Nenhum administrador com esse e-mail.");
  const password = await askPassword("Nova senha (minimo 8 caracteres): ");
  if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres.");
  const hash = await hashPassword(password);
  await db.query("begin");
  const r = await db.query("update app.account set password = $1, updated_at = now() where user_id = $2 and provider_id = 'credential'", [hash, u.rows[0].id]);
  if (r.rowCount !== 1) throw new Error("Conta de senha nao encontrada para este usuario.");
  await db.query("delete from app.session where user_id = $1", [u.rows[0].id]);
  await db.query("commit");
  console.log("[OK] Senha redefinida e sessoes anteriores encerradas.");
} catch (e) { await db.query("rollback").catch(() => {}); console.error(`ERRO: ${e.message}`); process.exitCode = 1; }
finally { await db.end(); }
