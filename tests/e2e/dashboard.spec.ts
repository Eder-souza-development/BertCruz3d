// Testes do dashboard: valores exatos dos indicadores, distribuição, gráfico mensal, filtros, erro e celular.
import { expect, test } from "@playwright/test";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const TAG = `D${Date.now()}`;
// Dia exclusivo desta execucao (anos 2040-2089): isola os totais das demais vendas do banco.
const n = Date.now();
const DAY = `${2040 + (n % 50)}-${String(1 + (Math.floor(n / 50) % 12)).padStart(2, "0")}-${String(1 + (Math.floor(n / 600) % 28)).padStart(2, "0")}`;
const EMPTY_DAY = "2099-12-31";
const uuid = () => crypto.randomUUID();
const Q = (d: string) => `period=custom&startDate=${d}&endDate=${d}`;

test.beforeEach(async ({ page }) => { await login(page); });

test("API exige autenticacao e valida filtros", async ({ request, page }) => {
  expect((await request.get("/api/dashboard")).status()).toBe(401);
  for (const q of ["period=ontem", "period=custom", "period=custom&startDate=2026-02-30&endDate=2026-03-01", "period=custom&startDate=2026-03-02&endDate=2026-03-01"])
    expect((await page.request.get(`/api/dashboard?${q}`)).status(), q).toBe(400);
  expect((await page.request.get("/api/dashboard")).status()).toBe(200);
});

test("periodo sem vendas: zeros reais, media indisponivel e meses preenchidos", async ({ page }) => {
  const d = await (await page.request.get(`/api/dashboard?${Q(EMPTY_DAY)}`)).json();
  expect(d.totals).toMatchObject({ total: 0, pending: 0, completed: 0, cancelled: 0, pendingAmount: "0.00", completedAmount: "0.00", averageCompleted: null });
  expect(d.distribution.map((x: { percent: string }) => x.percent)).toEqual(["0.0", "0.0", "0.0"]);
  expect(d.recent).toEqual([]);
  expect(d.monthly.length).toBeGreaterThanOrEqual(6);
  expect(d.monthly.every((m: { amount: string; count: number }) => m.amount === "0.00" && m.count === 0)).toBe(true);
  await page.goto(`/admin/dashboard?${Q(EMPTY_DAY)}`);
  await expect(page.getByTestId("stat-average-value")).toHaveText("—");
  await expect(page.getByText("Nenhuma venda no período.").first()).toBeVisible();
});

test("indicadores, distribuicao, grafico mensal e recentes batem com as vendas", async ({ page }) => {
  const mk = async (name: string, price: string) => (await (await page.request.post("/api/orders", { data: { id: uuid(), productName: `${TAG} ${name}`, buyerName: "Dash", salePrice: price, saleDate: DAY } })).json()).id as string;
  const a = await mk("A", "100.10");
  const b = await mk("B", "50.20");
  await mk("C", "30.00");
  const dd = await mk("D", "20.00");
  for (const id of [a, b]) expect((await page.request.patch(`/api/orders/${id}/status`, { data: { to: "COMPLETED" } })).status()).toBe(200);
  expect((await page.request.patch(`/api/orders/${dd}/status`, { data: { to: "CANCELLED" } })).status()).toBe(200);

  const d = await (await page.request.get(`/api/dashboard?${Q(DAY)}`)).json();
  expect(d.totals).toMatchObject({ total: 4, pending: 1, completed: 2, cancelled: 1, pendingAmount: "30.00", completedAmount: "150.30", averageCompleted: "75.15" });
  expect(d.distribution).toEqual([
    { status: "PENDING", count: 1, percent: "25.0", amount: "30.00" },
    { status: "COMPLETED", count: 2, percent: "50.0", amount: "150.30" },
    { status: "CANCELLED", count: 1, percent: "25.0", amount: "20.00" },
  ]);
  const cur = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
  expect(d.monthly.at(-1)).toEqual({ month: cur, amount: "150.30", count: 2 });
  expect(d.monthly.map((m: { month: string }) => m.month)).toEqual([...d.monthly.map((m: { month: string }) => m.month)].sort());
  expect(d.recent.length).toBe(4);
  expect(d.recent[0].productName).toBe(`${TAG} D`); // ultimo criado primeiro
  expect(JSON.stringify(d)).not.toMatch(/pagamento|payment|customer/i);

  await page.goto(`/admin/dashboard?${Q(DAY)}`);
  await expect(page.getByTestId("stat-total-value")).toHaveText("4");
  await expect(page.getByTestId("stat-pending-value")).toHaveText("1");
  await expect(page.getByTestId("stat-completed-value")).toHaveText("2");
  await expect(page.getByTestId("stat-cancelled-value")).toHaveText("1");
  await expect(page.getByTestId("stat-pending-amount-value")).toHaveText(/R\$\s*30,00/);
  await expect(page.getByTestId("stat-completed-amount-value")).toHaveText(/R\$\s*150,30/);
  await expect(page.getByTestId("stat-average-value")).toHaveText(/R\$\s*75,15/);
  await expect(page.getByTestId("dist-COMPLETED")).toContainText("50,0%");
  await expect(page.getByTestId("month-bar").last()).toHaveAttribute("data-amount", "150.30");
  await expect(page.getByTestId("recent-item")).toHaveCount(4);
  await page.screenshot({ path: "test-results/dashboard.png", fullPage: true });
  await page.getByTestId("recent-item").first().click();
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/);

  // atualiza apos reabertura: reabrir A tira 100,10 do concluido
  expect((await page.request.patch(`/api/orders/${a}/status`, { data: { to: "PENDING" } })).status()).toBe(200);
  const d2 = await (await page.request.get(`/api/dashboard?${Q(DAY)}`)).json();
  expect(d2.totals).toMatchObject({ pending: 2, completed: 1, completedAmount: "50.20", averageCompleted: "50.20" });
  expect(d2.monthly.at(-1).amount).toBe("50.20");
});

test("filtros pela interface e atalhos", async ({ page }) => {
  await page.goto("/admin/dashboard");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Período").selectOption("30d");
  await expect(page).toHaveURL(/period=30d/);
  await expect(page.getByTestId("period-info")).toContainText("Últimos 30 dias");
  await page.getByLabel("Período").selectOption("custom");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("Informe a data inicial e a final");
  await page.getByLabel("De", { exact: true }).fill("2026-03-02");
  await page.getByLabel("Até", { exact: true }).fill("2026-03-01");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.locator("p[role=alert]")).toContainText("posterior");
  await page.getByLabel("Até", { exact: true }).fill("2026-03-31");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page).toHaveURL(/period=custom&startDate=2026-03-02&endDate=2026-03-31/);
  await page.goto("/admin/dashboard?period=custom&startDate=2026-02-30&endDate=2026-03-01");
  await expect(page.getByText("Filtro inválido")).toBeVisible();
  await page.getByRole("link", { name: "Limpar filtro" }).click();
  await expect(page.getByTestId("summary")).toBeVisible();
  await page.getByTestId("quick-actions").getByText("Nova venda").click();
  await expect(page).toHaveURL(/\/admin\/vendas\/nova/);
});

test("dashboard em celular nao tem rolagem horizontal", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/admin/dashboard");
  await expect(page.getByTestId("summary")).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(over).toBe(false);
  await page.screenshot({ path: "test-results/dashboard-mobile.png", fullPage: true });
});
