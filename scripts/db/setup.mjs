// Prepara papel da aplicacao (senha) e bucket privado. Idempotente. Uso: node scripts/db/setup.mjs
import "dotenv/config";
import pg from "pg";

const { DIRECT_URL, APP_DB_PASSWORD, SUPABASE_INTERNAL_URL, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!DIRECT_URL || !APP_DB_PASSWORD || APP_DB_PASSWORD === "CHANGE_ME") {
  console.error("Defina DIRECT_URL e APP_DB_PASSWORD (diferente de CHANGE_ME) no .env");
  process.exit(1);
}

const c = new pg.Client({ connectionString: DIRECT_URL });
await c.connect();
const { rows } = await c.query("select format('%L', $1::text) as lit", [APP_DB_PASSWORD]);
await c.query(`ALTER ROLE bertcruz_app WITH LOGIN PASSWORD ${rows[0].lit}`);
await c.end();
console.log("[OK] Papel bertcruz_app com login habilitado.");

const base = NEXT_PUBLIC_SUPABASE_URL ?? SUPABASE_INTERNAL_URL;
const h = { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, apikey: SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json" };
const body = { id: "order-images", name: "order-images", public: false, file_size_limit: 5000000, allowed_mime_types: ["image/jpeg", "image/png", "image/webp"] };
let r = await fetch(`${base}/storage/v1/bucket`, { method: "POST", headers: h, body: JSON.stringify(body) });
if (r.ok) console.log("[OK] Bucket privado order-images criado.");
else {
  const t = await r.text();
  if (/already exists|Duplicate/i.test(t)) {
    r = await fetch(`${base}/storage/v1/bucket/order-images`, { method: "PUT", headers: h, body: JSON.stringify(body) });
    console.log(r.ok ? "[OK] Bucket order-images ja existia (configuracao confirmada)." : `[ERRO] ${await r.text()}`);
  } else { console.error("[ERRO] Bucket:", t); process.exit(1); }
}
