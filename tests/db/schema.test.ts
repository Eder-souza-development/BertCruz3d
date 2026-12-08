// Testes contra o PostgreSQL real: tabelas, CHECKs, triggers, imagem principal, limite de 5, privilégios e RLS.
import "dotenv/config";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it } from "vitest";

// Cada teste roda dentro de uma transacao que sofre ROLLBACK: nada persiste.
let c: pg.Client;
let profile: string;
const rejects = async (sql: string, params: unknown[] = []) => {
  await c.query("SAVEPOINT s");
  try { await c.query(sql, params); } catch (e) { await c.query("ROLLBACK TO s"); return (e as Error).message; }
  await c.query("RELEASE s");
  return null;
};
const newOrder = async (status = "PENDING") => {
  const id = randomUUID();
  const extra = status === "COMPLETED" ? ", completed_at" : status === "CANCELLED" ? ", cancelled_at" : "";
  const val = extra ? ", now()" : "";
  await c.query(`insert into app.orders (id, product_name, buyer_name, sale_price, status, sale_date, created_by${extra}) values ($1,'Vaso','Ana',10.50,$2,'2026-12-05',$3${val})`, [id, status, profile]);
  return id;
};
const img = (order: string, primary: boolean, path: string = randomUUID()) =>
  c.query(`insert into app.order_images (order_id, storage_path, original_filename, mime_type, size_bytes, width, height, is_primary, created_by) values ($1,$2,'a.png','image/png',1000,10,10,$3,$4)`, [order, path, primary, profile]);

beforeAll(async () => { c = new pg.Client({ connectionString: process.env.DIRECT_URL }); await c.connect(); });
afterAll(async () => { await c.end(); });
beforeEach(async () => {
  await c.query("begin");
  const u = randomUUID(); profile = randomUUID();
  await c.query("insert into app.\"user\" (id, name, email) values ($1, 'Admin Teste', $2)", [u, `t${u}@test.local`]);
  await c.query("insert into app.profiles (id, auth_user_id, full_name) values ($1,$2,'Admin Teste')", [profile, u]);
});
afterEach(async () => { await c.query("rollback"); });

describe("estrutura", () => {
  it("tem as cinco tabelas de negocio e as quatro do Better Auth", async () => {
    const r = await c.query("select table_name from information_schema.tables where table_schema='app' order by 1");
    expect(r.rows.map((x) => x.table_name)).toEqual(["account", "order_images", "orders", "price_calculations", "pricing_settings", "profiles", "session", "site_settings", "user", "verification"]);
  });
  it("nao existem tabelas proibidas em nenhum schema", async () => {
    const r = await c.query("select table_name from information_schema.tables where table_schema in ('app','public') and table_name in ('customers','payments','order_items','audit_logs','order_status_history','dashboard')");
    expect(r.rowCount).toBe(0);
  });
});

describe("orders", () => {
  it("status inicial PENDING e valor decimal exato", async () => {
    const id = await newOrder();
    const r = await c.query("select status, sale_price::text p from app.orders where id=$1", [id]);
    expect(r.rows[0]).toEqual({ status: "PENDING", p: "10.50" });
  });
  it("rejeita preco nao positivo e nomes vazios", async () => {
    const id = await newOrder();
    expect(await rejects("update app.orders set sale_price=0 where id=$1", [id])).toMatch(/orders_sale_price_positive/);
    expect(await rejects("update app.orders set product_name='   ' where id=$1", [id])).toMatch(/orders_product_name_not_blank/);
    expect(await rejects("update app.orders set buyer_name='' where id=$1", [id])).toMatch(/orders_buyer_name_not_blank/);
  });
  it("link do MakerWorld: so https em makerworld.com (CHECK no banco), nulo permitido", async () => {
    const id = await newOrder();
    expect(await rejects("update app.orders set makerworld_url=null where id=$1", [id])).toBeNull();
    for (const ok of ["https://makerworld.com/pt/models/123-vaso", "https://www.makerworld.com/en/models/9?x=1#y", "https://makerworld.com.cn/zh/models/1", "https://makerworld.com"]) {
      expect(await rejects("update app.orders set makerworld_url=$2 where id=$1", [id, ok]), ok).toBeNull();
    }
    for (const bad of ["http://makerworld.com/x", "https://example.com/x", "https://evilmakerworld.com/x", "https://makerworld.com.evil.com/x", "javascript:alert(1)", "makerworld.com/x"]) {
      expect(await rejects("update app.orders set makerworld_url=$2 where id=$1", [id, bad]), bad).toMatch(/orders_makerworld_url_valid/);
    }
  });
  it("CHECK de status x datas", async () => {
    const id = await newOrder();
    expect(await rejects("update app.orders set status='COMPLETED' where id=$1", [id])).toMatch(/orders_status_dates/);
    expect(await rejects("update app.orders set completed_at=now() where id=$1", [id])).toMatch(/orders_status_dates/);
    expect(await rejects("update app.orders set status='CANCELLED', cancelled_at=now() where id=$1", [id])).toBeNull();
  });
  it("bloqueia COMPLETED -> CANCELLED direto", async () => {
    const id = await newOrder("COMPLETED");
    expect(await rejects("update app.orders set status='CANCELLED', completed_at=null, cancelled_at=now() where id=$1", [id])).toMatch(/COMPLETED -> CANCELLED/);
  });
  it("cancelada so permite restauracao para PENDING", async () => {
    const id = await newOrder("CANCELLED");
    expect(await rejects("update app.orders set product_name='X' where id=$1", [id])).toMatch(/cancelada/);
    expect(await rejects("update app.orders set status='PENDING', cancelled_at=null, cancellation_reason=null where id=$1", [id])).toBeNull();
  });
  it("FK com RESTRICT impede apagar perfil com vendas", async () => {
    await newOrder();
    expect(await rejects("delete from app.profiles where id=$1", [profile])).toMatch(/foreign key|violates/i);
  });
});

describe("imagens", () => {
  it("limita a 5 imagens", async () => {
    const o = await newOrder();
    for (let i = 0; i < 5; i++) await img(o, i === 0);
    expect(await rejects("insert into app.order_images (order_id, storage_path, original_filename, mime_type, size_bytes, width, height, created_by) values ($1,'p6','a.png','image/png',1,1,1,$2)", [o, profile])).toMatch(/Limite de 5/);
  });
  it("no maximo uma principal (indice parcial)", async () => {
    const o = await newOrder();
    await img(o, true);
    expect(await rejects("insert into app.order_images (order_id, storage_path, original_filename, mime_type, size_bytes, width, height, is_primary, created_by) values ($1,'x2','a.png','image/png',1,1,1,true,$2)", [o, profile])).toMatch(/one_primary/);
  });
  it("exige exatamente uma principal no commit", async () => {
    const o = await newOrder();
    await img(o, false);
    expect(await rejects("set constraints all immediate")).toMatch(/exatamente uma imagem principal/);
  });
  it("rejeita mime, tamanho e storage_path duplicado", async () => {
    const o = await newOrder();
    await img(o, true, "dup");
    expect(await rejects("update app.order_images set mime_type='image/gif' where storage_path='dup'")).toMatch(/mime_valid/);
    expect(await rejects("update app.order_images set size_bytes=5000001 where storage_path='dup'")).toMatch(/size_valid/);
    expect(await rejects("insert into app.order_images (order_id, storage_path, original_filename, mime_type, size_bytes, width, height, created_by) values ($1,'dup','a.png','image/png',1,1,1,$2)", [o, profile])).toMatch(/storage_path/);
  });
  it("bloqueia imagens em venda cancelada", async () => {
    const o = await newOrder("CANCELLED");
    expect(await rejects("insert into app.order_images (order_id, storage_path, original_filename, mime_type, size_bytes, width, height, is_primary, created_by) values ($1,'c1','a.png','image/png',1,1,1,true,$2)", [o, profile])).toMatch(/cancelada/);
  });
});

describe("pricing", () => {
  const ins = (w: number, p: number) => c.query("insert into app.pricing_settings (reference_weight, reference_price, updated_by) values ($1,$2,$3)", [w, p, profile]);
  it("singleton, peso fixo, preco positivo, sem exclusao", async () => {
    const existing = Number((await c.query("select count(*)::int n from app.pricing_settings")).rows[0].n);
    if (existing === 0) await ins(100, 55);
    expect(await rejects("insert into app.pricing_settings (reference_weight, reference_price, updated_by) values (100,60,$1)", [profile])).toMatch(/singleton/);
    expect(await rejects("update app.pricing_settings set reference_weight=50")).toMatch(/weight_fixed/);
    expect(await rejects("update app.pricing_settings set reference_price=0")).toMatch(/price_positive/);
    expect(await rejects("delete from app.pricing_settings")).toMatch(/nao e permitido/);
  });
  it("calculos sao snapshots imutaveis, mas podem ser excluidos", async () => {
    const id = randomUUID();
    await c.query("insert into app.price_calculations (id, product_name, weight_grams, reference_weight, reference_price, price_per_gram, percentage, suggested_price, created_by) values ($1,'Peca',50,100,55,0.55,50,27.50,$2)", [id, profile]);
    expect(await rejects("update app.price_calculations set suggested_price=1 where id=$1", [id])).toMatch(/nao e permitido/);
    expect(await rejects("delete from app.price_calculations where id=$1", [id])).toBeNull();
  });
});

describe("site_settings (SEO e Marketing)", () => {
  it("singleton e regras de formato no proprio banco", async () => {
    const existing = Number((await c.query("select count(*)::int n from app.site_settings")).rows[0].n);
    if (existing === 0) await c.query("insert into app.site_settings (company_name) values ('BertCruz3D')");
    expect(await rejects("insert into app.site_settings (company_name) values ('Outra')")).toMatch(/singleton/);
    const upd = (col: string, v: string | null) => rejects(`update app.site_settings set ${col}=$1`, [v]);
    expect(await upd("whatsapp", "5511999999999")).toBeNull();
    expect(await upd("whatsapp", "(11) 99999")).toMatch(/whatsapp_digits/);
    expect(await upd("instagram", "bertcruz3d")).toBeNull();
    expect(await upd("instagram", "com espaco")).toMatch(/instagram_handle/);
    expect(await upd("state", "SP")).toBeNull();
    expect(await upd("state", "sp")).toMatch(/state_uf/);
    expect(await upd("ga4_measurement_id", "G-ABC123XYZ9")).toBeNull();
    expect(await upd("ga4_measurement_id", "UA-123456-1")).toMatch(/ga4_id/);
    expect(await upd("google_site_verification", "abcdefghijklmnopqrstuvwxyz0123456789-_")).toBeNull();
    expect(await upd("google_site_verification", "curto")).toMatch(/gsc_token/);
    expect(await upd("facebook_url", "http://facebook.com/x")).toMatch(/facebook_https/);
    expect(await upd("google_business_url", "javascript:alert(1)")).toMatch(/business_https/);
    expect(await upd("whatsapp", null)).toBeNull(); // tudo é opcional
  });
  it("papel da aplicacao le, grava e atualiza, mas nao apaga", async () => {
    const q = async (p: string) => (await c.query("select has_table_privilege('bertcruz_app', 'app.site_settings', $1) ok", [p])).rows[0].ok;
    expect(await q("SELECT")).toBe(true);
    expect(await q("INSERT")).toBe(true);
    expect(await q("UPDATE")).toBe(true);
    expect(await q("DELETE")).toBe(false);
  });
});

describe("privilegios do papel da aplicacao", () => {
  it("sem DELETE em orders/pricing_settings/profiles; com DELETE em imagens e calculos", async () => {
    const q = async (t: string, p: string) => (await c.query("select has_table_privilege('bertcruz_app', $1, $2) ok", [t, p])).rows[0].ok;
    expect(await q("app.orders", "DELETE")).toBe(false);
    expect(await q("app.pricing_settings", "DELETE")).toBe(false);
    expect(await q("app.profiles", "DELETE")).toBe(false);
    expect(await q("app.order_images", "DELETE")).toBe(true);
    expect(await q("app.price_calculations", "DELETE")).toBe(true);
    expect(await q("app.price_calculations", "UPDATE")).toBe(false);
  });
  it("autenticacao: sem DELETE em usuarios; com DELETE em sessoes; perfil exige usuario existente", async () => {
    const q = async (t: string, p: string) => (await c.query("select has_table_privilege('bertcruz_app', $1, $2) ok", [t, p])).rows[0].ok;
    expect(await q("app.user", "DELETE")).toBe(false);
    expect(await q("app.user", "UPDATE")).toBe(true);
    expect(await q("app.session", "DELETE")).toBe(true);
    expect(await q("app.account", "INSERT")).toBe(true);
    expect(await rejects("insert into app.profiles (auth_user_id, full_name) values ($1, 'Sem usuario')", ["usuario-inexistente"])).toMatch(/foreign key|profiles_auth_user_id_fkey/);
  });
  it("PUBLIC nao acessa o schema app nem as tabelas de autenticacao", async () => {
    expect((await c.query("select has_schema_privilege('public','app','USAGE') ok")).rows[0].ok).toBe(false);
    expect((await c.query("select has_table_privilege('public','app.account','SELECT') ok")).rows[0].ok).toBe(false);
  });
});
