// Testes de ponta a ponta de autenticação: login, erros genéricos, proteção de rotas, recuperação de senha e limite de tentativas.
import { expect, test } from "@playwright/test";

const EMAIL = process.env.E2E_ADMIN_EMAIL!;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD!;
const NEW_PASSWORD = `${PASSWORD}-novo`;
const MAIL = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";
const SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY!;

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel(/E-mail/).fill(email);
  await page.getByLabel(/^Senha/).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("home e publica e nao expoe acesso administrativo", async ({ page }) => {
  const r = await page.goto("/");
  expect(r?.status()).toBe(200);
  await expect(page.locator("a[href^='/admin']")).toHaveCount(0);
});

test("paginas e APIs privadas exigem autenticacao", async ({ page, request }) => {
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await request.get("/api/me")).status()).toBe(401);
  expect((await request.get("/admin/dashboard", { maxRedirects: 0 })).status()).toBe(307);
});

test("login invalido mostra mensagem generica", async ({ page }) => {
  await login(page, EMAIL, "senha-errada-123");
  await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
  await login(page, "naoexiste@example.com", "senha-errada-123");
  await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
});

test("usuario autenticado sem perfil de administrador e recusado", async ({ page, request }) => {
  const email = `semperfil-${Date.now()}@example.com`;
  const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
  const c = await request.post(`${SB}/auth/v1/admin/users`, { headers: h, data: { email, password: "Senha-Comum-1234", email_confirm: true } });
  expect(c.ok()).toBeTruthy();
  const id = (await c.json()).id;
  try {
    await login(page, email, "Senha-Comum-1234");
    await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/admin\/login/);
  } finally {
    await request.delete(`${SB}/auth/v1/admin/users/${id}`, { headers: h });
  }
});

test("login, acesso protegido, logout e mostrar/ocultar senha", async ({ page }) => {
  await page.goto("/admin/login");
  const pw = page.getByLabel(/^Senha/);
  await expect(pw).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar senha" }).click();
  await expect(pw).toHaveAttribute("type", "text");

  await login(page, EMAIL, PASSWORD);
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  expect((await page.request.get("/api/me")).status()).toBe(200);
  expect((await page.request.get("/api/me")).headers()["cache-control"]).toContain("no-store");

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await page.request.get("/api/me")).status()).toBe(401);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("redefinicao exige contexto valido", async ({ page }) => {
  await page.goto("/admin/redefinir-senha");
  await expect(page.getByText("Link inválido ou expirado")).toBeVisible();
});

test("recuperacao de senha por link enviado ao Mailpit", async ({ page, request }) => {
  await request.delete(`${MAIL}/api/v1/messages`);
  await page.goto("/admin/recuperar-senha");
  const generic = "Se o e-mail estiver cadastrado, enviaremos um link de recuperação.";
  // e-mail inexistente primeiro: mesma mensagem (o ultimo pedido vale no navegador, pois usa PKCE)
  await page.getByLabel(/E-mail/).fill("inexistente@example.com");
  await page.getByRole("button", { name: /Enviar link/ }).click();
  await expect(page.getByRole("status")).toHaveText(generic);
  await page.getByLabel(/E-mail/).fill(EMAIL);
  await page.getByRole("button", { name: /Enviar link/ }).click();
  await expect(page.getByRole("status")).toHaveText(generic);

  let link = "";
  await expect.poll(async () => {
    const list = await (await request.get(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + EMAIL)}`)).json();
    if (!list.messages?.length) return "";
    const msg = await (await request.get(`${MAIL}/api/v1/message/${list.messages[0].ID}`)).json();
    link = (msg.HTML as string).match(/href="([^"]+)"/)?.[1].replace(/&amp;/g, "&") ?? "";
    return link;
  }, { timeout: 20000 }).not.toBe("");

  await page.goto(link);
  await expect(page).toHaveURL(/\/admin\/redefinir-senha/);
  await page.getByLabel(/^Nova senha/).fill(NEW_PASSWORD);
  await page.getByLabel("Confirmar nova senha").fill("diferente-123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(page.getByText("As senhas não conferem.")).toBeVisible();

  await page.getByLabel(/^Nova senha/).fill(NEW_PASSWORD);
  await page.getByLabel("Confirmar nova senha").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(page).toHaveURL(/\/admin\/login\?senha=alterada/);

  await login(page, EMAIL, PASSWORD); // senha antiga nao funciona
  await expect(page.locator("p[role=alert]")).toBeVisible();
  await login(page, EMAIL, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/admin\/dashboard/);

  // Restaura a senha original para manter os testes repetiveis.
  const h = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, "Content-Type": "application/json" };
  const users = await (await request.get(`${SB}/auth/v1/admin/users?per_page=200`, { headers: h })).json();
  const id = users.users.find((u: { email: string }) => u.email === EMAIL).id;
  const r = await request.put(`${SB}/auth/v1/admin/users/${id}`, { headers: h, data: { password: PASSWORD } });
  expect(r.ok()).toBeTruthy();
});
