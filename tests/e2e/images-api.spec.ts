// Testes da API de imagens: limite de 5, idempotência, arquivos inválidos, imagem principal, substituição, concorrência e privacidade.
import { expect, test, type APIRequestContext } from "@playwright/test";
import sharp from "sharp";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const TAG = `I${Date.now()}`;
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const uuid = () => crypto.randomUUID();

const png = (color = "#c85014", w = 64, h = 48) => sharp({ create: { width: w, height: h, channels: 3, background: color } }).png().toBuffer();
const part = (buffer: Buffer, name = "foto.png", mimeType = "image/png") => ({ name, mimeType, buffer });

async function newOrder(api: APIRequestContext, name = "Pedido") {
  const r = await api.post("/api/orders", { data: { id: uuid(), productName: `${TAG} ${name}`, buyerName: "Teste", salePrice: "10.00", saleDate: "2026-12-05" } });
  return (await r.json()).id as string;
}
const up = (api: APIRequestContext, orderId: string, buf: Buffer, over: { name?: string; type?: string; id?: string } = {}) =>
  api.post(`/api/orders/${orderId}/images`, { multipart: { file: part(buf, over.name, over.type), ...(over.id ? { id: over.id } : {}) } });
const images = async (api: APIRequestContext, orderId: string) => (await api.get(`/api/orders/${orderId}/images`)).json() as Promise<{ id: string; isPrimary: boolean; url: string; width: number; height: number; sizeBytes: number; mimeType: string }[]>;
const objects = async (api: APIRequestContext, orderId: string) => {
  const r = await api.post(`${SB}/storage/v1/object/list/order-images`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, data: { prefix: `orders/${orderId}`, limit: 100 } });
  return ((await r.json()) as { name: string }[]).map((o) => o.name);
};
const status = (api: APIRequestContext, id: string, to: string) => api.patch(`/api/orders/${id}/status`, { data: { to } });

test.beforeEach(async ({ page }) => { await login(page); });

test("APIs de imagens exigem autenticacao", async ({ request, page }) => {
  const o = await newOrder(page.request), i = uuid();
  for (const [m, u] of [["get", `/api/orders/${o}/images`], ["post", `/api/orders/${o}/images`], ["put", `/api/orders/${o}/images/${i}`], ["delete", `/api/orders/${o}/images/${i}`], ["patch", `/api/orders/${o}/images/${i}/primary`]] as const) {
    expect((await request[m](u)).status(), `${m} ${u}`).toBe(401);
  }
});

test("zero, uma e cinco imagens; sexta bloqueada; primeira e principal; storage consistente", async ({ page }) => {
  const api = page.request, o = await newOrder(api, "Cinco");
  expect(await images(api, o)).toEqual([]);
  const first = await up(api, o, await png("#ff0000"));
  expect(first.status()).toBe(201);
  expect(await first.json()).toMatchObject({ isPrimary: true, mimeType: "image/png", width: 64, height: 48 });
  for (let i = 1; i < 5; i++) expect((await up(api, o, await png(`#00${i}000`))).status()).toBe(201);
  const sixth = await up(api, o, await png("#0000ff"));
  expect(sixth.status()).toBe(409);
  expect((await sixth.json()).code).toBe("IMAGE_LIMIT");
  const list = await images(api, o);
  expect(list).toHaveLength(5);
  expect(list.filter((i) => i.isPrimary)).toHaveLength(1);
  expect(list[0].isPrimary).toBe(true);
  expect(await objects(api, o)).toHaveLength(5); // sem orfaos: a sexta nao deixou arquivo
  const card = (await (await api.get(`/api/orders?q=${TAG} Cinco`)).json()).items[0];
  expect(card.imageCount).toBe(5);
  expect(card.primaryImageUrl).toContain("/storage/v1/object/sign/order-images/");
});

test("idempotencia: mesmo id nao duplica", async ({ page }) => {
  const api = page.request, o = await newOrder(api, "Idem"), id = uuid(), buf = await png();
  expect((await up(api, o, buf, { id })).status()).toBe(201);
  expect((await up(api, o, buf, { id })).status()).toBe(200);
  expect(await images(api, o)).toHaveLength(1);
  expect(await objects(api, o)).toHaveLength(1);
  const other = await newOrder(api, "Idem2");
  expect((await up(api, other, buf, { id })).status()).toBe(409); // id de outra venda
});

test("arquivos invalidos sao rejeitados e nao deixam rastros", async ({ page }) => {
  const api = page.request, o = await newOrder(api, "Invalidos"), good = await png("#123456", 200, 200);
  const jpg = await sharp({ create: { width: 20, height: 20, channels: 3, background: "red" } }).jpeg().toBuffer();
  const cases: [string, Buffer, { name?: string; type?: string }, number][] = [
    ["png com MIME jpeg", good, { type: "image/jpeg", name: "a.jpg" }, 400],
    ["jpeg com extensao png", jpg, { name: "a.png" }, 400],
    ["gif", await sharp({ create: { width: 4, height: 4, channels: 3, background: "red" } }).gif().toBuffer(), { name: "a.gif", type: "image/gif" }, 400],
    ["texto como png", Buffer.from("isto nao e imagem"), {}, 400],
    ["svg como png", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>1</script></svg>"), {}, 400],
    ["truncado", good.subarray(0, 60), {}, 400],
    ["vazio", Buffer.alloc(0), {}, 400],
    ["acima de 5MB", Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(5_000_100)]), {}, 413],
  ];
  for (const [name, buf, over, code] of cases) {
    const r = await up(api, o, buf, over);
    expect(r.status(), name).toBe(code);
  }
  expect((await api.post(`/api/orders/${o}/images`, { multipart: { outro: "x" } })).status()).toBe(400); // sem arquivo
  expect((await api.post(`/api/orders/${o}/images`, { data: { a: 1 } })).status()).toBe(400); // nao e multipart
  expect(await images(api, o)).toEqual([]);
  expect(await objects(api, o)).toEqual([]);
});

test("imagem principal: alterar, remover a principal promove outra, sem imagens nao ha principal", async ({ page }) => {
  const api = page.request, o = await newOrder(api, "Primaria");
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.push((await (await up(api, o, await png(`#${i}${i}${i}fff`))).json()).id);
  expect((await images(api, o)).find((i) => i.isPrimary)!.id).toBe(ids[0]);

  const r = await api.patch(`/api/orders/${o}/images/${ids[2]}/primary`);
  expect(r.status()).toBe(200);
  let list = await images(api, o);
  expect(list.filter((i) => i.isPrimary).map((i) => i.id)).toEqual([ids[2]]);

  expect((await api.delete(`/api/orders/${o}/images/${ids[2]}`)).status()).toBe(204); // remove a principal
  list = await images(api, o);
  expect(list).toHaveLength(2);
  expect(list.filter((i) => i.isPrimary)).toHaveLength(1);
  expect(await objects(api, o)).toHaveLength(2);

  for (const i of list) expect((await api.delete(`/api/orders/${o}/images/${i.id}`)).status()).toBe(204);
  expect(await images(api, o)).toEqual([]);
  expect(await objects(api, o)).toEqual([]);
  expect((await api.delete(`/api/orders/${o}/images/${ids[0]}`)).status()).toBe(404);

  const other = await newOrder(api, "Outra");
  const img = (await (await up(api, other, await png())).json()).id;
  expect((await api.delete(`/api/orders/${o}/images/${img}`)).status()).toBe(404); // associacao errada
  expect((await api.patch(`/api/orders/${o}/images/${img}/primary`)).status()).toBe(404);
  expect((await api.delete(`/api/orders/${o}/images/nao-uuid`)).status()).toBe(404);
});

test("substituicao: preserva a principal, troca o arquivo e mantem a anterior se a nova for invalida", async ({ page, request }) => {
  const api = page.request, o = await newOrder(api, "Troca");
  const a = await (await up(api, o, await png("#ff0000", 40, 40))).json();
  await up(api, o, await png("#00ff00"));
  const oldUrl = (await images(api, o)).find((i) => i.id === a.id)!.url;
  expect((await request.get(oldUrl)).status()).toBe(200);

  const bad = await api.put(`/api/orders/${o}/images/${a.id}`, { multipart: { file: part(Buffer.from("lixo"), "x.png") } });
  expect(bad.status()).toBe(400);
  expect((await images(api, o)).some((i) => i.id === a.id)).toBe(true); // anterior intacta
  expect((await request.get(oldUrl)).status()).toBe(200);
  expect(await objects(api, o)).toHaveLength(2);

  const ok = await api.put(`/api/orders/${o}/images/${a.id}`, { multipart: { file: part(await png("#0000ff", 90, 30), "nova.png") } });
  expect(ok.status()).toBe(200);
  const n = await ok.json();
  expect(n).toMatchObject({ isPrimary: true, width: 90, height: 30 });
  expect(n.id).not.toBe(a.id);
  const list = await images(api, o);
  expect(list).toHaveLength(2);
  expect(list.filter((i) => i.isPrimary).map((i) => i.id)).toEqual([n.id]);
  expect(await objects(api, o)).toHaveLength(2); // arquivo antigo removido
  expect([400, 404]).toContain((await request.get(oldUrl)).status());
  expect((await api.put(`/api/orders/${o}/images/${uuid()}`, { multipart: { file: part(await png()) } })).status()).toBe(404);
});

test("venda cancelada: so leitura (API); restaurar libera de novo", async ({ page, request }) => {
  const api = page.request, o = await newOrder(api, "Cancelada");
  const a = await (await up(api, o, await png())).json();
  await up(api, o, await png("#222222"));
  expect((await status(api, o, "CANCELLED")).status()).toBe(200);

  const blocked = await up(api, o, await png("#333333"));
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).code).toBe("ORDER_CANCELLED");
  expect((await api.put(`/api/orders/${o}/images/${a.id}`, { multipart: { file: part(await png()) } })).status()).toBe(409);
  expect((await api.delete(`/api/orders/${o}/images/${a.id}`)).status()).toBe(409);
  const second = (await images(api, o)).find((i) => !i.isPrimary)!;
  expect((await api.patch(`/api/orders/${o}/images/${second.id}/primary`)).status()).toBe(409);

  const list = await images(api, o); // leitura segue funcionando
  expect(list).toHaveLength(2);
  expect((await request.get(list[0].url)).status()).toBe(200);
  expect(await objects(api, o)).toHaveLength(2);

  expect((await status(api, o, "PENDING")).status()).toBe(200); // restaurar
  expect((await up(api, o, await png("#444444"))).status()).toBe(201);
  expect((await api.patch(`/api/orders/${o}/images/${second.id}/primary`)).status()).toBe(200);
  expect((await api.delete(`/api/orders/${o}/images/${a.id}`)).status()).toBe(204);
  await status(api, o, "COMPLETED"); // concluida tambem edita
  expect((await up(api, o, await png("#555555"))).status()).toBe(201);
});

test("concorrencia: 6 uploads simultaneos -> 5 imagens, uma principal, sem orfaos", async ({ page }) => {
  const api = page.request, o = await newOrder(api, "Conc");
  const bufs = await Promise.all(Array.from({ length: 6 }, (_, i) => png(`#${i}0${i}0${i}0`, 50 + i, 50)));
  const res = await Promise.all(bufs.map((b) => up(api, o, b)));
  const codes = res.map((r) => r.status()).sort();
  expect(codes.filter((c) => c === 201)).toHaveLength(5);
  expect(codes.filter((c) => c === 409)).toHaveLength(1);
  const list = await images(api, o);
  expect(list).toHaveLength(5);
  expect(list.filter((i) => i.isPrimary)).toHaveLength(1);
  expect(await objects(api, o)).toHaveLength(5);
});

test("concorrencia: cancelar enquanto envia imagens nao deixa imagens inconsistentes", async ({ page }) => {
  const api = page.request, o = await newOrder(api, "ConcStatus");
  const bufs = await Promise.all(Array.from({ length: 4 }, (_, i) => png(`#${i}${i}0000`, 30 + i, 30)));
  const [, ...res] = await Promise.all([status(api, o, "CANCELLED"), ...bufs.map((b) => up(api, o, b))]);
  const ok = res.filter((r) => r.status() === 201).length;
  const list = await images(api, o);
  expect(list).toHaveLength(ok);
  if (ok) expect(list.filter((i) => i.isPrimary)).toHaveLength(1);
  expect(await objects(api, o)).toHaveLength(ok); // quem foi bloqueado removeu seu arquivo
});

test("privacidade: bucket privado, URL assinada valida, adulterada ou expirada falha; EXIF removido", async ({ page, request }) => {
  const api = page.request, o = await newOrder(api, "Privacidade");
  const jpg = await sharp({ create: { width: 64, height: 64, channels: 3, background: "green" } }).withExif({ IFD0: { Copyright: "SEGREDO-EXIF-XYZ" } }).jpeg().toBuffer();
  expect((await up(api, o, jpg, { name: "gps.jpg", type: "image/jpeg" })).status()).toBe(201);
  const [img] = await images(api, o);
  expect(img.url).toMatch(/^http:\/\/127\.0\.0\.1:54321\/storage\/v1\/object\/sign\/order-images\/orders\//); // endereco do navegador, nao o interno
  expect(img.url).not.toContain("host.docker.internal");

  const ok = await request.get(img.url);
  expect(ok.status()).toBe(200);
  expect(ok.headers()["content-type"]).toContain("image/jpeg");
  expect((await ok.body()).includes(Buffer.from("SEGREDO-EXIF-XYZ"))).toBe(false);

  const path = new URL(img.url).pathname.replace("/storage/v1/object/sign/", "");
  expect([400, 404]).toContain((await request.get(`${SB}/storage/v1/object/public/${path}`)).status()); // nao e publico
  expect([400, 401, 403, 404]).toContain((await request.get(`${SB}/storage/v1/object/${path}`)).status()); // sem token
  expect((await request.get(img.url.replace(/token=[^&]+/, "token=adulterado"))).status()).not.toBe(200);
  expect((await request.get(img.url.replace(/token=([^&]{10})/, "token=XXXXXXXXXX"))).status()).not.toBe(200);

  const [bucket, ...rest] = path.split("/");
  const short = await request.post(`${SB}/storage/v1/object/sign/${bucket}/${rest.join("/")}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` }, data: { expiresIn: 2 } });
  const shortUrl = SB + "/storage/v1" + (await short.json()).signedURL;
  expect((await request.get(shortUrl)).status()).toBe(200);
  await page.waitForTimeout(3500);
  expect((await request.get(shortUrl)).status()).not.toBe(200); // expirou

  const home = await (await request.get("/")).text();
  expect(home).not.toContain("order-images");
  expect(home).not.toContain("storage/v1");
});
