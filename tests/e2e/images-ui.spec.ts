// Testes da interface de imagens: fila de envio, escolha da principal, lightbox, falha com 'tentar novamente' e gerenciamento.
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const TAG = `U${Date.now()}`;
const png = (color: string) => sharp({ create: { width: 80, height: 60, channels: 3, background: color } }).png().toBuffer();
const file = async (name: string, color: string) => ({ name, mimeType: "image/png", buffer: await png(color) });

async function fill(page: Page, name: string) {
  await page.goto("/admin/vendas/nova");
  await page.getByLabel(/Nome do produto/).fill(`${TAG} ${name}`);
  await page.getByLabel(/Nome do comprador/).fill("Comprador UI");
  await page.getByLabel(/Valor da venda/).fill("99,90");
  await page.getByLabel(/Data da venda/).fill("2026-12-05");
}
async function submit(page: Page) {
  await page.getByRole("button", { name: "Revisar e registrar" }).click();
  await page.getByRole("button", { name: "Confirmar e registrar" }).click();
}

test.beforeEach(async ({ page }) => { await login(page); });

test("cria venda com 3 imagens, escolhe a principal e abre o lightbox", async ({ page }) => {
  await fill(page, "Com imagens");
  await page.locator('input[type="file"]').first().setInputFiles([await file("a.png", "#c85014"), await file("b.png", "#1450c8"), await file("c.png", "#14c850")]);
  await expect(page.getByTestId("queue-item")).toHaveCount(3);
  await expect(page.getByTestId("image-counter")).toContainText("3 de 5");
  await page.getByRole("button", { name: /Definir b\.png como principal/ }).click();
  await submit(page);
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/, { timeout: 30000 });
  await expect(page.getByTestId("gallery-thumb")).toHaveCount(3);
  await page.screenshot({ path: "test-results/img-detalhes.png", fullPage: true });
  await page.getByRole("button", { name: "Ampliar imagem principal" }).click();
  await expect(page.getByTestId("lightbox-image")).toBeVisible();
  const first = await page.getByTestId("lightbox-image").getAttribute("alt");
  await page.getByRole("button", { name: "Próxima imagem" }).click();
  await expect(page.getByTestId("lightbox-image")).not.toHaveAttribute("alt", first!);
  await page.screenshot({ path: "test-results/img-lightbox.png" });
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("lightbox-image")).toHaveCount(0);
});

test("falha de upload: tentar novamente nao cria segunda venda", async ({ page }) => {
  await fill(page, "Falha");
  await page.locator('input[type="file"]').first().setInputFiles([await file("ok.png", "#c85014"), await file("falha.png", "#1450c8")]);
  let blocked = true;
  let created = 0;
  await page.route("**/api/orders", async (route) => { if (route.request().method() === "POST") created++; await route.continue(); });
  await page.route("**/api/orders/*/images", async (route) => {
    if (route.request().method() === "POST" && blocked && (route.request().postData() ?? "").includes("falha.png")) return route.fulfill({ status: 500, json: { error: "Falha simulada" } });
    await route.continue();
  });
  await submit(page);
  await expect(page.getByRole("button", { name: /Tentar novamente/ })).toBeVisible({ timeout: 30000 });
  await page.screenshot({ path: "test-results/img-falha.png", fullPage: true });
  blocked = false;
  await page.getByRole("button", { name: /Tentar novamente/ }).click();
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/, { timeout: 30000 });
  expect(created).toBe(1);
  await expect(page.getByTestId("gallery-thumb")).toHaveCount(2);
});

test("falha permanente: concluir sem os arquivos com falha", async ({ page }) => {
  await fill(page, "Concluir sem");
  await page.locator('input[type="file"]').first().setInputFiles([await file("ok.png", "#c85014"), await file("falha.png", "#1450c8")]);
  await page.route("**/api/orders/*/images", async (route) => {
    if (route.request().method() === "POST" && (route.request().postData() ?? "").includes("falha.png")) return route.fulfill({ status: 500, json: { error: "Falha simulada" } });
    await route.continue();
  });
  await submit(page);
  await page.getByRole("button", { name: "Concluir sem os arquivos com falha" }).click();
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/, { timeout: 30000 });
  await expect(page.getByTestId("gallery-thumb")).toHaveCount(1);
});

test("gerenciar na pagina de detalhes: adicionar, substituir, principal e remover", async ({ page }) => {
  await fill(page, "Gerenciar");
  await page.locator('input[type="file"]').first().setInputFiles([await file("um.png", "#c85014")]);
  await submit(page);
  await expect(page).toHaveURL(/\/admin\/vendas\/[0-9a-f-]{36}$/, { timeout: 30000 });
  const url = page.url();
  await page.goto(`${url}/editar`);
  await page.waitForLoadState("networkidle"); // aguarda a hidratacao antes de anexar arquivos
  await expect(page.getByTestId("image-counter")).toContainText("1 de 5");
  await page.locator('input[type="file"]:not([aria-label])').first().setInputFiles([await file("dois.png", "#1450c8")]);
  await expect(page.getByTestId("image-counter")).toContainText("2 de 5", { timeout: 20000 });
  await page.getByRole("button", { name: /Definir dois\.png como principal/ }).click();
  await expect(page.getByRole("button", { name: /Definir um\.png como principal/ })).toBeVisible({ timeout: 20000 });
  await page.getByLabel("Arquivo para substituir imagem").setInputFiles(await file("tres.png", "#14c850"));
  await expect(page.getByRole("button", { name: "Remover tres.png" }).or(page.getByRole("button", { name: "Remover um.png" })).first()).toBeVisible({ timeout: 20000 });
  await page.screenshot({ path: "test-results/img-gerenciar.png", fullPage: true });
  await page.getByRole("button", { name: "Remover dois.png" }).click();
  await page.getByRole("button", { name: "Remover", exact: true }).click();
  await expect(page.getByTestId("image-counter")).toContainText("1 de 5", { timeout: 20000 });
});

test("venda cancelada fica somente leitura para imagens", async ({ page }) => {
  await fill(page, "Cancelada");
  await page.locator('input[type="file"]').first().setInputFiles([await file("x.png", "#c85014")]);
  await submit(page);
  await expect(page).toHaveURL(/\/admin\/vendas\/([0-9a-f-]{36})$/, { timeout: 30000 });
  const id = page.url().split("/").pop()!;
  const r = await page.request.patch(`/api/orders/${id}/status`, { data: { to: "CANCELLED", reason: "teste" } });
  expect(r.status()).toBe(200);
  await page.goto(`/admin/vendas/${id}`);
  await expect(page.getByTestId("gallery-thumb")).toHaveCount(1);
  expect((await page.request.post(`/api/orders/${id}/images`, { multipart: { file: await file("y.png", "#000000") } })).status()).toBeGreaterThanOrEqual(400);
});
