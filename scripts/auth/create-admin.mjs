// Cria o administrador inicial (Supabase Auth + perfil) e executa o seed de precificacao. Idempotente.
// Uso: node scripts/auth/create-admin.mjs --email a@b.com --name "Nome Completo" [--no-seed]
// A senha e pedida no terminal (sem eco). Para automacao use a variavel ADMIN_PASSWORD (nao grave em arquivos).
import "dotenv/config";
import pg from "pg";
import { spawnSync } from "node:child_process";

const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : undefined; };
const email = arg("email")?.trim().toLowerCase();
const name = arg("name")?.trim();
if (!email || !name) { console.error('Uso: node scripts/auth/create-admin.mjs --email a@b.com --name "Nome Completo"'); process.exit(1); }

async function askPassword() {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  process.stdout.write("Senha (minimo 8 caracteres): ");
  return new Promise((resolve) => {
    let s = "";
    process.stdin.setRawMode?.(true); process.stdin.resume(); process.stdin.setEncoding("utf8");
    process.stdin.on("data", function onData(ch) {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { process.stdin.setRawMode?.(false); process.stdin.pause(); process.stdin.off("data", onData); process.stdout.write("\n"); return resolve(s); }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f" || c === "\b") s = s.slice(0, -1); else s += c;
      }
    });
  });
}

const db = new pg.Client({ connectionString: process.env.DIRECT_URL });
await db.connect();
const { SUPABASE_SERVICE_ROLE_KEY: key, NEXT_PUBLIC_SUPABASE_URL: url } = process.env;
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

try {
  const existing = await db.query("select p.id from app.profiles p join auth.users u on u.id = p.auth_user_id where lower(u.email) = $1", [email]);
  if (existing.rowCount) {
    console.log("[OK] Administrador ja existe; nada alterado.");
  } else {
    const password = await askPassword();
    if (password.length < 8) throw new Error("A senha deve ter ao menos 8 caracteres.");
    let authId = (await db.query("select id from auth.users where lower(email) = $1", [email])).rows[0]?.id;
    if (!authId) {
      const r = await fetch(`${url}/auth/v1/admin/users`, { method: "POST", headers, body: JSON.stringify({ email, password, email_confirm: true }) });
      const j = await r.json();
      if (!r.ok) throw new Error(`Falha ao criar usuario no Auth: ${j.msg ?? j.message ?? r.status}`);
      authId = j.id;
    }
    await db.query("insert into app.profiles (auth_user_id, full_name, role) values ($1, $2, 'ADMIN')", [authId, name]);
    console.log("[OK] Administrador e perfil criados.");
  }
} finally { await db.end(); }

if (!process.argv.includes("--no-seed")) {
  const r = spawnSync(process.execPath, ["scripts/db/seed.mjs"], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
