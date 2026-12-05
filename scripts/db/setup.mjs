// Prepara o papel da aplicação no banco (habilita o login de 'bertcruz_app' com a senha do .env). Idempotente.
// Roda DEPOIS das migrations (que criam o papel sem login). Uso: node scripts/db/setup.mjs
import "dotenv/config";
import pg from "pg";

const { DIRECT_URL, APP_DB_PASSWORD } = process.env;
if (!DIRECT_URL || !APP_DB_PASSWORD || /CHANGE_ME|TROQUE/.test(APP_DB_PASSWORD)) {
  console.error("Defina DIRECT_URL e APP_DB_PASSWORD (valor próprio, não o de exemplo) no .env");
  process.exit(1);
}

const c = new pg.Client({ connectionString: DIRECT_URL });
await c.connect();
// format('%L') escapa a senha como literal SQL (ALTER ROLE não aceita parâmetros).
const { rows } = await c.query("select format('%L', $1::text) as lit", [APP_DB_PASSWORD]);
await c.query(`ALTER ROLE bertcruz_app WITH LOGIN PASSWORD ${rows[0].lit}`);
await c.end();
console.log("[OK] Papel bertcruz_app com login habilitado.");
