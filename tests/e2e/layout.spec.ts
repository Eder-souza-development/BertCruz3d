// Testes de ponta a ponta do layout: Home pública, menu lateral no desktop, gaveta no celular e capturas de tela.
import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_ADMIN_EMAIL!;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD!;
test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");

async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel(/E-mail/).fill(EMAIL);
  await page.getByLabel(/^Senha/).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
}

const ROUTES = ["/admin/dashboard", "/admin/calculadora", "/admin/calculadora/historico", "/admin/vendas/nova",
  "/admin/vendas/a-fazer", "/admin/vendas/concluidas", "/admin/vendas/canceladas", "/admin/configuracoes"];

test("Home publica tem secoes e sem links administrativos", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Sobre nós" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nossos trabalhos" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contato" })).toBeVisible();
  await expect(page.locator("a[href*='admin']")).toHaveCount(0);
});

test("desktop: sidebar com todos os itens e navegacao", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page);
  const nav = page.getByRole("navigation", { name: "Menu principal" });
  for (const l of ["Dashboard", "Calculadora", "Histórico de cálculos", "Nova venda", "Vendas a fazer", "Vendas concluídas", "Vendas canceladas", "Configurações"]) {
    await expect(nav.getByRole("link", { name: l })).toBeVisible();
  }
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
  for (const r of ROUTES) {
    await page.goto(r);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.screenshot({ path: "test-results/shots/admin-desktop.png" });
});

test("mobile: menu em gaveta", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await login(page);
  await expect(page.getByRole("navigation", { name: "Menu principal" })).toBeHidden();
  await page.getByRole("button", { name: "Abrir menu" }).click();
  const nav = page.getByRole("navigation", { name: "Menu principal" });
  await expect(nav).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "test-results/shots/admin-mobile-menu.png" });
  await nav.getByRole("link", { name: "Calculadora", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/calculadora$/);
  await expect(nav).toBeHidden();
});

test("capturas da Home e login", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  await page.screenshot({ path: "test-results/shots/home.png", fullPage: true });
  await page.goto("/admin/login");
  await page.screenshot({ path: "test-results/shots/login.png" });
});
