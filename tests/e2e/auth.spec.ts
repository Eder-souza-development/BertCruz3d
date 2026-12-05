// Testes de ponta a ponta de autenticação (Better Auth): login, erros genéricos, proteção de rotas, usuário sem perfil,
// logout (sessão apagada no banco), troca de senha pelo script local e limite de tentativas.
import "dotenv/config";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "better-auth/crypto";
import pg from "pg";

const EMAIL = process.env.E2E_ADMIN_EMAIL!;
const PASSWORD = process.env.E2E_ADMIN_PASSWORD!;

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");

async function login(page: Page, email: string, password: string) {
  await page.goto("/admin/login");
  await page.getByLabel(/E-mail/).fill(email);
  await page.getByLabel(/^Senha/).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}
async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  try { return await fn(c); } finally { await c.end(); }
}
/** Remove um usuário de teste (e tudo ligado a ele) com a credencial administrativa do banco. */
const removeUser = (email: string) => withDb(async (c) => {
  await c.query('delete from app.profiles where auth_user_id in (select id from app."user" where email = $1)', [email]);
  await c.query('delete from app."user" where email = $1', [email]); // sessões e contas saem em cascata
});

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

test("nao existe endpoint publico do Better Auth (cadastro, login por API)", async ({ request }) => {
  for (const [m, u] of [["post", "/api/auth/sign-up/email"], ["post", "/api/auth/sign-in/email"], ["get", "/api/auth/get-session"]] as const) {
    expect([404, 401], `${m} ${u}`).toContain((await request[m](u, { data: { email: "x@example.com", password: "Senha-Qualquer-1", name: "X" } })).status());
  }
  const exists = await withDb(async (c) => (await c.query('select count(*)::int n from app."user" where email = $1', ["x@example.com"])).rows[0].n);
  expect(exists).toBe(0);
});

test("login invalido mostra mensagem generica", async ({ page }) => {
  await login(page, EMAIL, "senha-errada-123");
  await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
  await login(page, "naoexiste@example.com", "senha-errada-123");
  await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
});

test("usuario autenticavel sem perfil de administrador e recusado e nao recebe sessao", async ({ page }) => {
  const email = `semperfil-${Date.now()}@example.com`;
  const id = randomUUID();
  const hash = await hashPassword("Senha-Comum-1234");
  await withDb(async (c) => {
    await c.query('insert into app."user" (id, name, email, email_verified) values ($1, $2, $3, true)', [id, "Sem Perfil", email]);
    await c.query("insert into app.account (id, account_id, provider_id, user_id, password, updated_at) values ($1, $2, 'credential', $2, $3, now())", [randomUUID(), id, hash]);
  });
  try {
    await login(page, email, "Senha-Comum-1234");
    await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/admin\/login/);
    const sessions = await withDb(async (c) => (await c.query("select count(*)::int n from app.session where user_id = $1", [id])).rows[0].n);
    expect(sessions).toBe(0);
  } finally { await removeUser(email); }
});

test("login, acesso protegido, logout e mostrar/ocultar senha", async ({ page }) => {
  await page.goto("/admin/login");
  const pw = page.getByLabel(/^Senha/);
  await expect(pw).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar senha" }).click();
  await expect(pw).toHaveAttribute("type", "text");
  await expect(page.getByText("Esqueci minha senha")).toHaveCount(0); // sem recuperação por e-mail

  await login(page, EMAIL, PASSWORD);
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  expect((await page.request.get("/api/me")).status()).toBe(200);
  expect((await page.request.get("/api/me")).headers()["cache-control"]).toContain("no-store");
  const cookie = (await page.context().cookies()).find((c) => c.name.includes("session_token"));
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  expect((await page.request.get("/api/me")).status()).toBe(401);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("sessao apagada no banco deixa de valer imediatamente", async ({ page }) => {
  await login(page, EMAIL, PASSWORD);
  await expect(page).toHaveURL(/\/admin\/dashboard/);
  expect((await page.request.get("/api/me")).status()).toBe(200);
  await withDb((c) => c.query('delete from app.session where user_id = (select id from app."user" where email = $1)', [EMAIL]));
  expect((await page.request.get("/api/me")).status()).toBe(401);
});

test("scripts locais criam administrador e redefinem a senha (senha antiga e sessoes deixam de valer)", async ({ page }) => {
  const email = `temp-admin-${Date.now()}@example.com`;
  const run = (script: string, args: string[], password: string) =>
    execFileSync(process.execPath, [script, ...args], { env: { ...process.env, ADMIN_PASSWORD: password }, encoding: "utf8" });
  try {
    run("scripts/auth/create-admin.mjs", ["--email", email, "--name", "Admin Temporario", "--no-seed"], "Senha-Inicial-123");
    await login(page, email, "Senha-Inicial-123");
    await expect(page).toHaveURL(/\/admin\/dashboard/);
    expect((await page.request.get("/api/me")).status()).toBe(200);

    run("scripts/auth/reset-password.mjs", ["--email", email], "Senha-Nova-45678");
    expect((await page.request.get("/api/me")).status()).toBe(401); // sessoes anteriores encerradas

    await login(page, email, "Senha-Inicial-123");
    await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
    await login(page, email, "Senha-Nova-45678");
    await expect(page).toHaveURL(/\/admin\/dashboard/);
  } finally { await removeUser(email); }
});

test("limite de tentativas de login", async ({ page }) => {
  const email = `limite-${Date.now()}@example.com`;
  for (let i = 0; i < 5; i++) {
    await login(page, email, "errada-123456");
    await expect(page.locator("p[role=alert]")).toHaveText("E-mail ou senha inválidos.");
  }
  await login(page, email, "errada-123456");
  await expect(page.locator("p[role=alert]")).toContainText("Muitas tentativas");
});
