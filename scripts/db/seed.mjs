// Seed idempotente da configuracao de precificacao. Nunca sobrescreve valores existentes.
// Requer o perfil do administrador inicial (Etapa 3). Uso: node scripts/db/seed.mjs
import "dotenv/config";
import pg from "pg";

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const admin = await c.query("select id from app.profiles where role = 'ADMIN' order by created_at limit 1");
if (!admin.rowCount) { console.error("[ERRO] Nenhum perfil administrador. Crie o administrador antes do seed."); await c.end(); process.exit(1); }
const r = await c.query(
  `insert into app.pricing_settings (reference_weight, reference_price, updated_by)
   select 100, 55.00, $1 where not exists (select 1 from app.pricing_settings)`, [admin.rows[0].id]);
console.log(r.rowCount ? "[OK] Configuracao inicial criada (R$ 55,00 / 100 g)." : "[OK] Configuracao ja existente; nada alterado.");
await c.end();
