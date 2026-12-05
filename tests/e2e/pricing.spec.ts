// Testes de ponta a ponta da calculadora: 100 g = R$ 55,00, proporcionalidade, histórico, configuração, concorrência e CSRF.
import { expect, test, type Page } from "@playwright/test";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const uuid = () => crypto.randomUUID();
const TAG = `E2E-${Date.now()}`;

async function setPrice(page: Page, price: string) {
  const r = await page.request.patch("/api/settings/pricing", { data: { referencePrice: price } });
  expect(r.status()).toBe(200);
}
async function cleanup(page: Page) {
  const list = await (await page.request.get(`/api/pricing/history?q=${TAG}&pageSize=50`)).json();
  for (const i of list.items) await page.request.delete(`/api/pricing/history/${i.id}`);
}

test.beforeEach(async ({ page }) => { await login(page); await setPrice(page, "55.00"); });
test.afterEach(async ({ page }) => { await cleanup(page); await setPrice(page, "55.00"); });

test("APIs de precificacao exigem autenticacao", async ({ request }) => {
  for (const [m, u] of [["get", "/api/settings/pricing"], ["patch", "/api/settings/pricing"], ["post", "/api/pricing/calculate"], ["get", "/api/pricing/history"], ["post", "/api/pricing/history"], ["get", `/api/pricing/history/${uuid()}`], ["delete", `/api/pricing/history/${uuid()}`]] as const) {
    expect((await request[m](u)).status(), `${m} ${u}`).toBe(401);
  }
});

test("calculadora: 100 g = R$ 55,00 e proporcionalidade", async ({ page }) => {
  await page.goto("/admin/calculadora");
  const w = page.getByLabel(/Peso utilizado/);
  const price = page.getByTestId("suggested-price");
  for (const [g, p] of [["100", "R$ 55,00"], ["25", "R$ 13,75"], ["1000", "R$ 550,00"], ["0,5", "R$ 0,28"]]) {
    await w.fill(g);
    await expect(price).toContainText(p.replace(" ", " "), { timeout: 8000 });
  }
  await w.fill("0");
  await expect(page.getByText(/maior que zero/)).toBeVisible();
  await expect(price).toHaveCount(0);
  await w.fill("1,2345");
  await expect(w).toHaveValue("1,234");
  await page.getByRole("button", { name: "Limpar" }).click();
  await expect(w).toHaveValue("");
});

test("salvar exige nome, nao duplica por cliques multiplos e aparece no historico", async ({ page }) => {
  await page.goto("/admin/calculadora");
  await page.getByLabel(/Peso utilizado/).fill("50");
  await expect(page.getByTestId("suggested-price")).toContainText("27,50");
  const save = page.getByRole("button", { name: "Salvar cálculo" });
  await expect(save).toBeDisabled();
  await page.getByLabel("Nome da peça").fill(`${TAG} Vaso`);
  await expect(save).toBeEnabled();
  await save.dblclick();
  await expect(page.getByText("Cálculo salvo no histórico.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Salvo" })).toBeDisabled();

  const list = await (await page.request.get(`/api/pricing/history?q=${TAG}`)).json();
  expect(list.total).toBe(1);
  expect(list.items[0]).toMatchObject({ weightGrams: "50.000", referencePrice: "55.00", pricePerGram: "0.550000", percentage: "50.000000", suggestedPrice: "27.50" });
});

test("simulacao nao salva automaticamente", async ({ page }) => {
  await page.goto("/admin/calculadora");
  await page.getByLabel("Nome da peça").fill(`${TAG} Simulado`);
  await page.getByLabel(/Peso utilizado/).fill("80");
  await expect(page.getByTestId("suggested-price")).toBeVisible();
  const list = await (await page.request.get(`/api/pricing/history?q=${TAG}`)).json();
  expect(list.total).toBe(0);
});

test("API: idempotencia, conflito de id, servidor ignora valores do navegador e valida peso", async ({ page }) => {
  const id = uuid();
  const body = { id, productName: `${TAG} A`, weightGrams: "50", expectedReferencePrice: "55.00", suggestedPrice: "0.01", percentage: "999" };
  const a = await page.request.post("/api/pricing/history", { data: body });
  expect(a.status()).toBe(201);
  expect((await a.json()).suggestedPrice).toBe("27.50");
  const b = await page.request.post("/api/pricing/history", { data: body });
  expect(b.status()).toBe(200);
  expect((await page.request.post("/api/pricing/history", { data: { ...body, weightGrams: "60" } })).status()).toBe(409);
  for (const w of ["0", "-1", "abc", "1.2345", 5, ""]) {
    const r = await page.request.post("/api/pricing/history", { data: { ...body, id: uuid(), weightGrams: w } });
    expect(r.status(), `peso ${w}`).toBe(400);
  }
  expect((await page.request.post("/api/pricing/history", { data: { ...body, id: uuid(), productName: "  " } })).status()).toBe(400);
  expect((await page.request.post("/api/pricing/calculate", { data: { weightGrams: "0" } })).status()).toBe(400);
  expect((await page.request.post("/api/pricing/history", { data: "isto nao e json", headers: { "content-type": "application/json" } })).status()).toBe(400);
});

test("configuracao: altera para R$ 65,00, preserva snapshot antigo e restaura o padrao", async ({ page }) => {
  const old = await page.request.post("/api/pricing/history", { data: { id: uuid(), productName: `${TAG} Antigo`, weightGrams: "100", expectedReferencePrice: "55.00" } });
  expect(old.status()).toBe(201);

  await page.goto("/admin/configuracoes");
  await expect(page.getByTestId("price-per-gram")).toContainText("0,55");
  await page.getByLabel(/Preço de referência/).fill("6500");
  await expect(page.getByTestId("price-per-gram")).toContainText("0,65");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Configuração salva.")).toBeVisible();

  for (const [w, p] of [["50", "32.50"], ["100", "65.00"], ["150", "97.50"], ["200", "130.00"]]) {
    const r = await (await page.request.post("/api/pricing/calculate", { data: { weightGrams: w } })).json();
    expect(r.suggestedPrice).toBe(p);
  }
  const hist = await (await page.request.get(`/api/pricing/history?q=${TAG} Antigo`)).json();
  expect(hist.items[0]).toMatchObject({ referencePrice: "55.00", suggestedPrice: "55.00" }); // snapshot preservado

  await page.getByRole("button", { name: /Restaurar padrão/ }).click();
  await page.getByRole("button", { name: "Restaurar", exact: true }).click();
  await expect(page.getByText("Preço padrão restaurado.")).toBeVisible();
  expect((await (await page.request.get("/api/settings/pricing")).json()).referencePrice).toBe("55.00");
});

test("configuracao: validacoes e peso fixo", async ({ page }) => {
  for (const data of [{ referencePrice: "0" }, { referencePrice: "-5" }, { referencePrice: "abc" }, { referencePrice: "10.999" }, { referencePrice: "10", referenceWeight: "50" }, { referenceWeight: "50" }, {}]) {
    expect((await page.request.patch("/api/settings/pricing", { data })).status(), JSON.stringify(data)).toBe(400);
  }
  const s = await (await page.request.get("/api/settings/pricing")).json();
  expect(s).toMatchObject({ referenceWeight: "100", referencePrice: "55.00", pricePerGram: "0.550000" });
  expect(s.updatedByName).toBeTruthy();
});

test("referencia alterada entre simulacao e salvamento exige confirmacao (API e UI)", async ({ page }) => {
  const stale = { id: uuid(), productName: `${TAG} Stale`, weightGrams: "100", expectedReferencePrice: "55.00" };
  await setPrice(page, "65.00");
  const r = await page.request.post("/api/pricing/history", { data: stale });
  expect(r.status()).toBe(409);
  const j = await r.json();
  expect(j.code).toBe("SETTINGS_CHANGED");
  expect(j.current).toMatchObject({ referencePrice: "65.00", suggestedPrice: "65.00" });
  expect((await (await page.request.get(`/api/pricing/history?q=${TAG} Stale`)).json()).total).toBe(0);

  // UI: simula com 55, altera para 65 por fora, salva -> dialogo com novo valor
  await setPrice(page, "55.00");
  await page.goto("/admin/calculadora");
  await page.getByLabel("Nome da peça").fill(`${TAG} UI`);
  await page.getByLabel(/Peso utilizado/).fill("100");
  await expect(page.getByTestId("suggested-price")).toContainText("55,00");
  await setPrice(page, "65.00");
  await page.getByRole("button", { name: "Salvar cálculo" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("R$ 65,00");
  await dialog.getByRole("button", { name: "Salvar com o novo valor" }).click();
  await expect(page.getByText("Cálculo salvo no histórico.")).toBeVisible();
  const saved = (await (await page.request.get(`/api/pricing/history?q=${TAG} UI`)).json()).items;
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ referencePrice: "65.00", suggestedPrice: "65.00" });
});

test("historico: busca, ordenacao, paginacao, detalhes e exclusao com confirmacao", async ({ page }) => {
  for (let i = 1; i <= 13; i++) {
    const r = await page.request.post("/api/pricing/history", { data: { id: uuid(), productName: `${TAG} Peca ${String(i).padStart(2, "0")}`, weightGrams: String(i * 10), expectedReferencePrice: "55.00" } });
    expect(r.status()).toBe(201);
  }
  await page.goto("/admin/calculadora/historico");
  await page.waitForLoadState("networkidle"); // hidratar antes de digitar
  await page.getByLabel("Buscar pelo nome da peça").fill(TAG.toLowerCase()); // sem distincao de maiusculas
  await expect(page.getByText("13 cálculos")).toBeVisible();
  await expect(page.getByText("Página 1 de 2")).toBeVisible();
  await page.getByRole("button", { name: "Próxima página" }).click();
  await expect(page.getByText("Página 2 de 2")).toBeVisible();
  await expect(page.locator("li h3")).toHaveCount(1);
  await page.getByRole("button", { name: "Página anterior" }).click();

  await page.getByLabel("Ordenar por").selectOption("suggestedPrice:desc");
  await expect(page.locator("li h3").first()).toHaveText(`${TAG} Peca 13`);

  await page.getByLabel("Buscar pelo nome da peça").fill(`${TAG} Peca 05`);
  await expect(page.getByText("1 cálculo", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Detalhes" }).click();
  await expect(page.getByRole("dialog")).toContainText("R$ 27,50");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /Excluir cálculo/ }).click();
  await expect(page.getByRole("alertdialog")).toContainText("não pode ser desfeita");
  await page.getByRole("button", { name: "Cancelar" }).click();
  expect((await (await page.request.get(`/api/pricing/history?q=${TAG} Peca 05`)).json()).total).toBe(1); // cancelar nao exclui
  await page.getByRole("button", { name: /Excluir cálculo/ }).click();
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await expect(page.getByText("Cálculo excluído.")).toBeVisible();
  expect((await (await page.request.get(`/api/pricing/history?q=${TAG} Peca 05`)).json()).total).toBe(0);
});

test("historico: filtro de periodo, datas invalidas e delete inexistente", async ({ page }) => {
  await page.request.post("/api/pricing/history", { data: { id: uuid(), productName: `${TAG} Hoje`, weightGrams: "10", expectedReferencePrice: "55.00" } });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  expect((await (await page.request.get(`/api/pricing/history?q=${TAG}&from=${today}&to=${today}`)).json()).total).toBe(1);
  expect((await (await page.request.get(`/api/pricing/history?q=${TAG}&from=2000-01-01&to=2000-01-02`)).json()).total).toBe(0);
  expect((await page.request.get("/api/pricing/history?from=2026-02-30")).status()).toBe(400);
  expect((await page.request.get("/api/pricing/history?from=2026-12-10&to=2026-12-01")).status()).toBe(400);
  expect((await page.request.get("/api/pricing/history?sort=createdBy")).status()).toBe(400);
  expect((await page.request.delete(`/api/pricing/history/${uuid()}`)).status()).toBe(404);
  expect((await page.request.get("/api/pricing/history/nao-e-uuid")).status()).toBe(404);
});

test("protecao CSRF: origem estranha e recusada em operacoes de escrita", async ({ page }) => {
  const r = await page.request.patch("/api/settings/pricing", { data: { referencePrice: "99.00" }, headers: { origin: "https://evil.example" } });
  expect(r.status()).toBe(403);
  expect((await (await page.request.get("/api/settings/pricing")).json()).referencePrice).toBe("55.00");
});

test("concorrencia: 10 envios simultaneos do mesmo calculo geram um unico registro", async ({ page }) => {
  const data = { id: uuid(), productName: `${TAG} Concorrente`, weightGrams: "42", expectedReferencePrice: "55.00" };
  const res = await Promise.all(Array.from({ length: 10 }, () => page.request.post("/api/pricing/history", { data })));
  const codes = res.map((r) => r.status()).sort();
  expect(codes.filter((c) => c === 201)).toHaveLength(1);
  expect(codes.every((c) => c === 201 || c === 200)).toBe(true);
  expect((await (await page.request.get(`/api/pricing/history?q=${TAG} Concorrente`)).json()).total).toBe(1);
});

test("capturas das telas de precificacao", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.request.post("/api/pricing/history", { data: { id: uuid(), productName: `${TAG} Suporte de fone`, weightGrams: "73.5", expectedReferencePrice: "55.00" } });
  await page.goto("/admin/calculadora");
  await page.getByLabel("Nome da peça").fill("Suporte de fone");
  await page.getByLabel(/Peso utilizado/).fill("73,5");
  await expect(page.getByTestId("suggested-price")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/calculadora.png" });
  await page.goto("/admin/calculadora/historico");
  await expect(page.locator("li h3").first()).toBeVisible();
  await page.screenshot({ path: "test-results/shots/historico.png" });
  await page.goto("/admin/configuracoes");
  await expect(page.getByTestId("price-per-gram")).toBeVisible();
  await page.screenshot({ path: "test-results/shots/configuracoes.png" });
});
