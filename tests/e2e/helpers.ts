// Ajudantes dos testes e2e: credenciais do administrador de TESTE (variáveis de ambiente) e função de login.
import { expect, type Page } from "@playwright/test";

export const EMAIL = process.env.E2E_ADMIN_EMAIL!;
export const PASSWORD = process.env.E2E_ADMIN_PASSWORD!;

export async function login(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel(/E-mail/).fill(EMAIL);
  await page.getByLabel(/^Senha/).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard/);
}
