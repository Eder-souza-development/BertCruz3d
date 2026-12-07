// Testes de ponta a ponta das vendas: criação, validações, transições de status, edição, listas, concorrência e telas.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const TAG = `V${Date.now()}`;
const uuid = () => crypto.randomUUID();
const body = (over: Record<string, unknown> = {}) => ({ id: uuid(), productName: `${TAG} Vaso`, buyerName: "Maria Souza", salePrice: "150.50", saleDate: "2026-12-05", ...over });

async function create(api: APIRequestContext, over: Record<string, unknown> = {}) {
  const r = await api.post("/api/orders", { data: body(over) });
  expect(r.status()).toBe(201);
  return r.json();
}
const setStatus = (api: APIRequestContext, id: string, to: string, reason?: string) => api.patch(`/api/orders/${id}/status`, { data: { to, ...(reason ? { reason } : {}) } });
const list = async (api: APIRequestContext, status: string, extra = "") => (await api.get(`/api/orders?status=${status}&q=${TAG}&pageSize=50${extra}`)).json();

test.beforeEach(async ({ page }) => { await login(page); });

test("APIs de vendas exigem autenticacao e nao existe DELETE", async ({ request, page }) => {
  const id = uuid();
  for (const [m, u] of [["get", "/api/orders"], ["post", "/api/orders"], ["get", `/api/orders/${id}`], ["patch", `/api/orders/${id}`], ["patch", `/api/orders/${id}/status`]] as const) {
    expect((await request[m](u)).status(), `${m} ${u}`).toBe(401);
  }
  const o = await create(page.request);
  expect((await page.request.delete(`/api/orders/${o.id}`)).status()).toBe(405);
  expect((await page.request.get(`/api/orders/${o.id}`)).status()).toBe(200);
});

test("criacao: status PENDING definido pelo servidor, validacoes e campos proibidos", async ({ page }) => {
  const o = await create(page.request, { productName: `  ${TAG} Ação  `, buyerName: "  José d'Ávila  ", description: "  ", notes: "obs" });
  expect(o).toMatchObject({ status: "PENDING", productName: `${TAG} Ação`, buyerName: "José d'Ávila", salePrice: "150.50", saleDate: "2026-12-05", description: null, notes: "obs", completedAt: null, cancelledAt: null, cancellationReason: null });
  expect(o.createdByName).toBeTruthy();

  const bad: [string, Record<string, unknown>][] = [
    ["produto vazio", { productName: "  " }], ["comprador vazio", { buyerName: "" }], ["valor zero", { salePrice: "0" }], ["valor negativo", { salePrice: "-1" }],
    ["valor 3 casas", { salePrice: "1.234" }], ["valor numerico JSON", { salePrice: 10.5 }], ["data invalida", { saleDate: "2026-02-30" }], ["data BR", { saleDate: "05/12/2026" }],
    ["produto longo", { productName: "a".repeat(151) }], ["descricao longa", { description: "a".repeat(2001) }],
    ["status enviado", { status: "COMPLETED" }], ["createdBy enviado", { createdBy: uuid() }], ["completedAt enviado", { completedAt: "2026-01-01T00:00:00Z" }],
    ["campo de pagamento", { paymentStatus: "PAID" }], ["cliente", { customerId: uuid() }], ["id invalido", { id: "abc" }],
  ];
  for (const [name, over] of bad) expect((await page.request.post("/api/orders", { data: body(over) })).status(), name).toBe(400);
});

test("nomes repetidos sao permitidos e idempotencia nao duplica", async ({ page }) => {
  await create(page.request, { buyerName: "Repetido" });
  await create(page.request, { buyerName: "Repetido" });
  const data = body({ productName: `${TAG} Idem` });
  const a = await page.request.post("/api/orders", { data });
  const b = await page.request.post("/api/orders", { data });
  expect([a.status(), b.status()]).toEqual([201, 200]);
  expect((await b.json()).id).toBe(data.id);
  expect((await page.request.post("/api/orders", { data: { ...data, salePrice: "1.00" } })).status()).toBe(409);
  expect((await list(page.request, "PENDING", `&q=${encodeURIComponent(TAG + " Idem")}`)).total).toBe(1);
});

test("concorrencia: 10 criacoes simultaneas do mesmo id geram uma venda", async ({ page }) => {
  const data = body({ productName: `${TAG} Conc` });
  const res = await Promise.all(Array.from({ length: 10 }, () => page.request.post("/api/orders", { data })));
  const codes = res.map((r) => r.status());
  expect(codes.filter((c) => c === 201)).toHaveLength(1);
  expect(codes.every((c) => c === 200 || c === 201)).toBe(true);
  expect((await (await page.request.get(`/api/orders?q=${TAG} Conc`)).json()).total).toBe(1);
});

test("ciclo de vida completo: quatro transicoes, datas automaticas e listas exclusivas", async ({ page }) => {
  const api = page.request;
  const o = await create(api, { productName: `${TAG} Ciclo` });
  const inList = async (status: string) => (await list(api, status, `&q=${encodeURIComponent(TAG + " Ciclo")}`)).items.some((i: { id: string }) => i.id === o.id);

  expect([await inList("PENDING"), await inList("COMPLETED"), await inList("CANCELLED")]).toEqual([true, false, false]);

  let r = await setStatus(api, o.id, "COMPLETED");
  expect(r.status()).toBe(200);
  let j = await r.json();
  expect(j.status).toBe("COMPLETED"); expect(j.completedAt).toBeTruthy(); expect(j.cancelledAt).toBeNull();
  expect([await inList("PENDING"), await inList("COMPLETED"), await inList("CANCELLED")]).toEqual([false, true, false]);

  expect((await setStatus(api, o.id, "CANCELLED")).status()).toBe(409); // COMPLETED -> CANCELLED proibido
  expect((await setStatus(api, o.id, "COMPLETED")).status()).toBe(409); // ja concluida

  j = await (await setStatus(api, o.id, "PENDING")).json(); // reabrir
  expect(j).toMatchObject({ status: "PENDING", completedAt: null, productName: `${TAG} Ciclo`, salePrice: "150.50" });

  r = await setStatus(api, o.id, "CANCELLED", "  cliente desistiu  ");
  j = await r.json();
  expect(j).toMatchObject({ status: "CANCELLED", cancellationReason: "cliente desistiu", completedAt: null });
  expect(j.cancelledAt).toBeTruthy();
  expect([await inList("PENDING"), await inList("COMPLETED"), await inList("CANCELLED")]).toEqual([false, false, true]);

  expect((await setStatus(api, o.id, "COMPLETED")).status()).toBe(409); // CANCELLED -> COMPLETED proibido
  const edit = await api.patch(`/api/orders/${o.id}`, { data: { productName: "Tentativa" } });
  expect(edit.status()).toBe(409);
  expect((await edit.json()).code).toBe("ORDER_CANCELLED");
  expect((await (await api.get(`/api/orders/${o.id}`)).json()).productName).toBe(`${TAG} Ciclo`);

  j = await (await setStatus(api, o.id, "PENDING")).json(); // restaurar
  expect(j).toMatchObject({ status: "PENDING", cancelledAt: null, cancellationReason: null });
  expect((await api.patch(`/api/orders/${o.id}`, { data: { productName: `${TAG} Ciclo editado` } })).status()).toBe(200);

  const c2 = await (await setStatus(api, o.id, "CANCELLED")).json(); // sem motivo
  expect(c2.cancellationReason).toBeNull();
  expect((await setStatus(api, o.id, "INVALIDO")).status()).toBe(400);
});

test("edicao: PATCH nao altera status e valida campos", async ({ page }) => {
  const o = await create(page.request, { productName: `${TAG} Edit` });
  for (const data of [{ status: "COMPLETED" }, {}, { productName: "  " }, { salePrice: "0" }, { saleDate: "x" }, { createdBy: uuid() }]) {
    expect((await page.request.patch(`/api/orders/${o.id}`, { data })).status(), JSON.stringify(data)).toBe(400);
  }
  const r = await (await page.request.patch(`/api/orders/${o.id}`, { data: { salePrice: "99.90", description: "nova", notes: null, saleDate: "2026-11-30" } })).json();
  expect(r).toMatchObject({ salePrice: "99.90", description: "nova", notes: null, saleDate: "2026-11-30", status: "PENDING" });
  expect((await page.request.patch(`/api/orders/${uuid()}`, { data: { productName: "x" } })).status()).toBe(404);
  expect((await page.request.get("/api/orders/nao-uuid")).status()).toBe(404);
});

test("concorrencia: concluir e cancelar ao mesmo tempo, apenas uma operacao vence", async ({ page }) => {
  for (let i = 0; i < 5; i++) {
    const o = await create(page.request, { productName: `${TAG} Race${i}` });
    const [a, b] = await Promise.all([setStatus(page.request, o.id, "COMPLETED"), setStatus(page.request, o.id, "CANCELLED", "x")]);
    expect([a.status(), b.status()].sort()).toEqual([200, 409]);
    const fin = await (await page.request.get(`/api/orders/${o.id}`)).json();
    expect(fin.status === "COMPLETED" ? [fin.completedAt !== null, fin.cancelledAt === null] : [fin.cancelledAt !== null, fin.completedAt === null]).toEqual([true, true]);
  }
});

test("soma dos concluidos acompanha edicao e reabertura; filtros e paginacao", async ({ page }) => {
  const api = page.request;
  const q = `&q=${encodeURIComponent(TAG + " Soma")}`;
  const a = await create(api, { productName: `${TAG} Soma A`, salePrice: "100.10", saleDate: "2026-01-10" });
  const b = await create(api, { productName: `${TAG} Soma B`, buyerName: "Ana Lima", salePrice: "200.20", saleDate: "2026-02-10" });
  const p = await create(api, { productName: `${TAG} Soma C`, salePrice: "999.99" }); // pendente nao entra
  await setStatus(api, a.id, "COMPLETED"); await setStatus(api, b.id, "COMPLETED");
  expect((await list(api, "COMPLETED", q)).sumSalePrice).toBe("300.30");
  await api.patch(`/api/orders/${a.id}`, { data: { salePrice: "50.05" } });
  expect((await list(api, "COMPLETED", q)).sumSalePrice).toBe("250.25");
  await setStatus(api, b.id, "PENDING");
  expect((await list(api, "COMPLETED", q)).sumSalePrice).toBe("50.05");
  expect((await list(api, "PENDING", q)).sumSalePrice).toBe("1200.19");
  void p;

  const byBuyer = await (await api.get(`/api/orders?q=ana lima&status=PENDING`)).json(); // busca por comprador, sem distincao de caixa
  expect(byBuyer.items.some((i: { id: string }) => i.id === b.id)).toBe(true);
  expect((await list(api, "PENDING", `${q}&from=2026-02-01&to=2026-02-28`)).items.map((i: { id: string }) => i.id)).toEqual([b.id]);
  expect((await api.get("/api/orders?from=2026-02-30")).status()).toBe(400);
  expect((await api.get("/api/orders?status=PAID")).status()).toBe(400);
  const pg = await (await api.get(`/api/orders?q=${TAG}&pageSize=2&page=2`)).json();
  expect(pg.page).toBe(2); expect(pg.items.length).toBeLessThanOrEqual(2); expect(pg.totalPages).toBeGreaterThan(1);
});

async function fillForm(page: Page, v: { product: string; buyer: string; price: string; date?: string; desc?: string }) {
  await page.getByLabel(/Nome do produto/).fill(v.product);
  await page.getByLabel(/Nome do comprador/).fill(v.buyer);
  await page.getByLabel(/Valor da venda/).fill(v.price);
  if (v.date) await page.getByLabel(/Data da venda/).fill(v.date);
  if (v.desc) await page.getByLabel(/Descrição/).fill(v.desc);
}

test("UI: formulario valida, revisa, preserva dados e nao duplica", async ({ page }) => {
  await page.goto("/admin/vendas/nova");
  await expect(page.getByLabel(/Data da venda/)).toHaveValue(new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }));
  await page.getByRole("button", { name: "Revisar e registrar" }).click();
  await expect(page.getByText("Informe o nome do produto.")).toBeVisible();
  await expect(page.getByText("Informe o nome do comprador.")).toBeVisible();
  await expect(page.getByText("Informe o valor.")).toBeVisible();

  await fillForm(page, { product: `${TAG} UI Peça`, buyer: "Cliente Único", price: "15050", date: "2026-12-05", desc: "Detalhes" });
  await expect(page.getByLabel(/Valor da venda/)).toHaveValue("150,50");
  await page.getByRole("button", { name: "Revisar e registrar" }).click();
  const dlg = page.getByRole("alertdialog");
  await expect(dlg).toContainText("R$ 150,50");
  await expect(dlg).toContainText("05/12/2026");
  await expect(dlg).toContainText("Cliente Único");
  await dlg.getByRole("button", { name: "Voltar e editar" }).click();
  await expect(page.getByLabel(/Nome do produto/)).toHaveValue(`${TAG} UI Peça`); // dados preservados

  await page.getByRole("button", { name: "Revisar e registrar" }).click();
  await page.getByRole("button", { name: "Confirmar e registrar" }).dblclick();
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/);
  await expect(page.getByText("A fazer").first()).toBeVisible();
  await expect(page.getByText("R$ 150,50").first()).toBeVisible();
  expect((await list(page.request, "PENDING", `&q=${encodeURIComponent(TAG + " UI Peça")}`)).total).toBe(1); // um unico registro

  await page.goto("/admin/vendas/nova");
  await fillForm(page, { product: "x", buyer: "y", price: "100" });
  await page.getByRole("button", { name: "Limpar" }).click();
  await expect(page.getByLabel(/Nome do produto/)).toHaveValue("");
  await expect(page.getByLabel(/Valor da venda/)).toHaveValue("");
  await page.getByLabel(/Nome do produto/).fill("alterado");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Descartar alterações?");
  await page.getByRole("button", { name: "Continuar editando" }).click();
  await expect(page).toHaveURL(/vendas\/nova/);
});

test("UI: listas, concluir, cancelar com motivo, restaurar, reabrir e bloqueio de edicao", async ({ page }) => {
  const o = await create(page.request, { productName: `${TAG} Fluxo UI`, buyerName: "Comprador UI", salePrice: "80.00" });
  const search = async (path: string) => { await page.goto(path); await page.getByLabel("Buscar por produto ou comprador").fill(`${TAG} Fluxo UI`); };

  await search("/admin/vendas/a-fazer");
  const card = page.getByTestId("order-card").filter({ hasText: `${TAG} Fluxo UI` });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("R$ 80,00");
  await expect(card).toContainText("Comprador UI");
  await expect(card.getByRole("link", { name: /Editar/ })).toBeVisible();

  await card.getByRole("button", { name: /^Concluir venda/ }).click();
  await expect(page.getByRole("alertdialog")).toContainText("Concluir não significa pagamento");
  await page.getByRole("button", { name: "Concluir", exact: true }).click();
  await expect(page.getByText("Venda concluída.")).toBeVisible();
  await expect(card).toHaveCount(0);

  await search("/admin/vendas/concluidas");
  await expect(page.getByTestId("sum-completed")).toContainText("R$ 80,00");
  await expect(page.getByTestId("sum-completed")).toContainText("Não representa dinheiro recebido");
  const done = page.getByTestId("order-card").filter({ hasText: `${TAG} Fluxo UI` });
  await expect(done).toContainText("Concluída em");
  await done.getByRole("button", { name: /^Reabrir venda/ }).click();
  await page.getByRole("button", { name: "Reabrir", exact: true }).click();
  await expect(page.getByText("Venda reaberta.")).toBeVisible();

  await search("/admin/vendas/a-fazer");
  await page.getByTestId("order-card").filter({ hasText: `${TAG} Fluxo UI` }).getByRole("button", { name: /^Cancelar venda/ }).click();
  await page.getByLabel("Motivo (opcional)").fill("Desistência do cliente");
  await page.getByRole("button", { name: "Cancelar venda", exact: true }).click();
  await expect(page.getByText("Venda cancelada.")).toBeVisible();

  await search("/admin/vendas/canceladas");
  const canc = page.getByTestId("order-card").filter({ hasText: `${TAG} Fluxo UI` });
  await expect(canc).toContainText("Desistência do cliente");
  await expect(canc.getByRole("link", { name: /Editar/ })).toHaveCount(0); // sem edicao
  await page.goto(`/admin/vendas/${o.id}/editar`);
  await expect(page.getByText("Vendas canceladas não podem ser editadas")).toBeVisible();
  await expect(page.getByLabel(/Nome do produto/)).toHaveCount(0);

  await search("/admin/vendas/canceladas");
  await page.getByTestId("order-card").filter({ hasText: `${TAG} Fluxo UI` }).getByRole("button", { name: /^Restaurar venda/ }).click();
  await page.getByRole("button", { name: "Restaurar", exact: true }).click();
  await expect(page.getByText("Venda restaurada.")).toBeVisible();

  await page.goto(`/admin/vendas/${o.id}/editar`);
  await page.getByLabel(/Nome do produto/).fill(`${TAG} Fluxo UI editado`);
  await page.getByRole("button", { name: "Revisar e salvar" }).click();
  await page.getByRole("button", { name: "Confirmar e salvar" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/vendas/${o.id}$`));
  await expect(page.getByRole("heading", { name: `${TAG} Fluxo UI editado` })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Detalhes da venda" })).toBeVisible();
});

test("UI: detalhes de venda inexistente retorna 404 e capturas de tela", async ({ page }) => {
  await page.goto(`/admin/vendas/${uuid()}`);
  await expect(page.getByText("Registro não encontrado")).toBeVisible();
  await page.goto("/admin/vendas/nao-uuid");
  await expect(page.getByText("Registro não encontrado")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
  const o = await create(page.request, { productName: `${TAG} Captura`, description: "Peça decorativa em PLA", notes: "Entrega combinada" });
  await page.goto("/admin/vendas/nova");
  await fillForm(page, { product: "Suporte de celular", buyer: "Carlos Mendes", price: "4590", desc: "PLA preto" });
  await page.screenshot({ path: "test-results/shots/venda-nova.png" });
  await page.goto("/admin/vendas/a-fazer");
  await page.getByLabel("Buscar por produto ou comprador").fill(TAG);
  await expect(page.getByTestId("order-card").first()).toBeVisible();
  await page.screenshot({ path: "test-results/shots/vendas-a-fazer.png" });
  await page.goto(`/admin/vendas/${o.id}`);
  await expect(page.getByText("Entrega combinada")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/venda-detalhes.png" });
});

test("link do MakerWorld: API valida, normaliza, edita e limpa; detalhes mostram o link", async ({ page }) => {
  const o = await create(page.request, { makerworldUrl: "makerworld.com/pt/models/777-teste" });
  expect(o.makerworldUrl).toBe("https://makerworld.com/pt/models/777-teste");
  expect((await create(page.request)).makerworldUrl).toBeNull(); // opcional
  const bad = await page.request.post("/api/orders", { data: body({ makerworldUrl: "https://example.com/x" }) });
  expect(bad.status()).toBe(400);
  expect((await bad.json()).fieldErrors.makerworldUrl).toContain("MakerWorld");
  expect((await page.request.post("/api/orders", { data: body({ makerworldUrl: "javascript:alert(1)" }) })).status()).toBe(400);

  await page.goto(`/admin/vendas/${o.id}`);
  const link = page.getByTestId("makerworld-link");
  await expect(link).toHaveAttribute("href", "https://makerworld.com/pt/models/777-teste");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);

  const edited = await page.request.patch(`/api/orders/${o.id}`, { data: { makerworldUrl: "https://makerworld.com/en/models/888" } });
  expect((await edited.json()).makerworldUrl).toBe("https://makerworld.com/en/models/888");
  const cleared = await page.request.patch(`/api/orders/${o.id}`, { data: { makerworldUrl: "" } });
  expect((await cleared.json()).makerworldUrl).toBeNull();
  await page.goto(`/admin/vendas/${o.id}`);
  await expect(page.getByTestId("makerworld-link")).toHaveCount(0); // sem link, a linha some
});

test("UI: formulario cadastra venda com link do MakerWorld, mostra erro para outro site e edita", async ({ page }) => {
  await page.goto("/admin/vendas/nova");
  await fillForm(page, { product: `${TAG} Com link`, buyer: "Cliente Link", price: "9000", date: "2026-12-05" });
  await page.getByLabel("Link do modelo no MakerWorld").fill("https://example.com/modelo");
  await page.getByRole("button", { name: "Revisar e registrar" }).click();
  await expect(page.getByText("Informe um link do MakerWorld (makerworld.com).")).toBeVisible();

  await page.getByLabel("Link do modelo no MakerWorld").fill("https://makerworld.com/pt/models/4242-suporte");
  await page.getByRole("button", { name: "Revisar e registrar" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("https://makerworld.com/pt/models/4242-suporte");
  await page.getByRole("button", { name: "Confirmar e registrar" }).click();
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/);
  await expect(page.getByTestId("makerworld-link")).toHaveAttribute("href", "https://makerworld.com/pt/models/4242-suporte");

  await page.getByRole("link", { name: /Editar/ }).first().click(); // edicao carrega o link atual no campo
  await expect(page.getByLabel("Link do modelo no MakerWorld")).toHaveValue("https://makerworld.com/pt/models/4242-suporte");
});
