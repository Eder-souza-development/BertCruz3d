// Testes de ponta a ponta do SEO: metadados, robots, sitemap, dados estruturados, área privada fora do Google,
// painel "SEO e Marketing" e Google Analytics com consentimento. O ambiente de teste é localhost, então o robots bloqueia tudo
// e a Home sai "noindex" (o comportamento de produção está nos testes unitários e foi conferido com NEXT_PUBLIC_APP_URL=https).
import { expect, test, type Page } from "@playwright/test";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });

const meta = (page: Page, sel: string) => page.locator(sel).first().getAttribute("content");
const EMPTY = { companyName: "", siteTitle: "", siteDescription: "", whatsapp: "", email: "", instagram: "", facebookUrl: "", city: "", state: "", serviceRegion: "", businessHours: "", googleBusinessUrl: "", googleSiteVerification: "", ga4MeasurementId: "" };

test("robots.txt e sitemap.xml: fora de producao bloqueiam tudo e nunca listam localhost", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("User-Agent: *");
  expect(robots).toContain("Disallow: /");
  expect(robots).not.toContain("Sitemap:");
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).toContain("<urlset");
  expect(xml).not.toContain("<loc>"); // vazio fora de producao
  expect(xml).not.toContain("localhost");
});

test("Home: titulo, descricao, canonica, Open Graph, Twitter, idioma, H1 unico e HTML semantico", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("BertCruz3D | Impressão 3D personalizada");
  expect(await meta(page, 'meta[name="description"]')).toContain("impressão 3D personalizada");
  expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toMatch(/^https?:\/\/[^/]+\/?$/);
  expect(await meta(page, 'meta[property="og:title"]')).toBe("BertCruz3D | Impressão 3D personalizada");
  expect(await meta(page, 'meta[property="og:type"]')).toBe("website");
  expect(await meta(page, 'meta[property="og:locale"]')).toBe("pt_BR");
  expect(await meta(page, 'meta[property="og:image"]')).toMatch(/\/logo\.png$/);
  expect(await meta(page, 'meta[name="twitter:card"]')).toBe("summary");
  expect(await meta(page, 'meta[name="robots"]')).toBe("noindex, nofollow"); // localhost: nunca indexar
  await expect(page.locator('meta[name="keywords"]')).toHaveCount(0); // sem meta keywords
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator("main")).toHaveCount(1);
  await expect(page.locator("h2")).toHaveCount(3);
  const img = page.getByRole("img", { name: /Logotipo BertCruz3D/ });
  await expect(img).toHaveAttribute("width", "512");
  await expect(img).toHaveAttribute("height", "512");
});

test("Home: dados estruturados validos, sem contato inventado e sem Analytics por padrao", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/");
  const raw = await page.locator('script[type="application/ld+json"]').first().textContent();
  const ld = JSON.parse(raw!) as { "@type": string }[];
  expect(ld.map((x) => x["@type"])).toEqual(["Organization", "WebSite"]);
  expect(raw).not.toMatch(/aggregateRating|review|offers|telephone|streetAddress/);
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
  expect(requests.filter((u) => /googletagmanager|google-analytics/.test(u))).toHaveLength(0);
});

test("imagens: otimizador entrega AVIF/WebP bem menor que o PNG original", async ({ request }) => {
  const r = await request.get("/_next/image?url=%2Flogo.png&w=640&q=75", { headers: { Accept: "image/avif,image/webp,*/*" } });
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toMatch(/image\/(avif|webp)/);
  expect((await r.body()).length).toBeLessThan(60_000);
  const logo = await request.get("/logo.png");
  expect(logo.headers()["cache-control"]).toContain("max-age=86400");
});

test("area privada fora do Google: login, painel e APIs mandam noindex e exigem autenticacao", async ({ page, request }) => {
  await page.goto("/admin/login");
  expect(await meta(page, 'meta[name="robots"]')).toBe("noindex, nofollow");
  for (const u of ["/admin/login", "/admin/dashboard", "/api/me", "/api/settings/site"]) {
    const r = await request.get(u, { maxRedirects: 0 });
    expect(r.headers()["x-robots-tag"], u).toContain("noindex");
  }
  expect((await request.get("/api/settings/site")).status()).toBe(401);
  expect((await request.patch("/api/settings/site", { data: { city: "X" } })).status()).toBe(401);
  expect((await request.get("/admin/seo", { maxRedirects: 0 })).status()).toBe(307); // sem sessao: manda para o login
});

test("painel SEO e Marketing: valida, salva, reflete na Home e nao exige preenchimento", async ({ page }) => {
  await login(page);
  const api = page.request;
  await api.patch("/api/settings/site", { data: EMPTY }); // começa limpo

  // Validação na API
  const bad = await api.patch("/api/settings/site", { data: { whatsapp: "123", ga4MeasurementId: "UA-1", facebookUrl: "https://evil.com" } });
  expect(bad.status()).toBe(400);
  const fe = (await bad.json()).fieldErrors;
  expect(Object.keys(fe).sort()).toEqual(["facebookUrl", "ga4MeasurementId", "whatsapp"]);
  expect((await api.patch("/api/settings/site", { data: { naoExiste: 1 } })).status()).toBe(400);

  // Tela
  await page.goto("/admin/seo");
  await expect(page.getByRole("heading", { name: "SEO e Marketing" })).toBeVisible();
  await expect(page.getByTestId("site-url")).toContainText("localhost");
  await expect(page.getByRole("link", { name: "SEO e Marketing" })).toBeVisible(); // item do menu
  await page.getByLabel("WhatsApp comercial").fill("123");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("WhatsApp inválido.")).toBeVisible();

  await page.getByLabel("WhatsApp comercial").fill("(11) 99999-9999");
  await page.getByLabel("E-mail comercial").fill("contato@bertcruz3d.com.br");
  await page.getByLabel("Instagram (usuário)").fill("@bertcruz3d");
  await page.getByLabel("Cidade").fill("Campinas");
  await page.getByLabel("Estado (UF)").fill("sp");
  await page.getByLabel("Horário de atendimento").fill("Segunda a sexta, 9h às 18h");
  await page.getByLabel("Código de verificação do Search Console").fill('<meta name="google-site-verification" content="abcdefghijklmnopqrstuvwxyz0123456789-_" />');
  await page.getByLabel(/ID de medição/).fill("g-abc123xyz9");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText(/Configurações salvas/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("WhatsApp comercial")).toHaveValue("5511999999999");
  await expect(page.getByLabel("Estado (UF)")).toHaveValue("SP");
  await expect(page.getByLabel(/ID de medição/)).toHaveValue("G-ABC123XYZ9");

  // Reflexo na Home (pública, sem login)
  const anon = await page.context().browser()!.newContext({ locale: "pt-BR" });
  const home = await anon.newPage();
  const requests: string[] = [];
  home.on("request", (r) => requests.push(r.url()));
  await home.route(/googletagmanager\.com/, (route) => route.fulfill({ status: 200, contentType: "application/javascript", body: "window.__gtagLoaded=true;" }));
  await home.goto("http://localhost:3000/");
  expect(await meta(home, 'meta[name="google-site-verification"]')).toBe("abcdefghijklmnopqrstuvwxyz0123456789-_");
  await expect(home.getByRole("link", { name: "(11) 99999-9999" })).toHaveAttribute("href", "https://wa.me/5511999999999");
  await expect(home.getByRole("link", { name: "contato@bertcruz3d.com.br" })).toHaveAttribute("href", "mailto:contato@bertcruz3d.com.br");
  await expect(home.getByRole("link", { name: "@bertcruz3d", exact: true })).toHaveAttribute("href", "https://www.instagram.com/bertcruz3d/");
  await expect(home.getByText("Campinas - SP")).toBeVisible();
  await expect(home.getByText("Segunda a sexta, 9h às 18h")).toBeVisible();
  const ld = JSON.parse((await home.locator('script[type="application/ld+json"]').first().textContent())!) as { "@type": string; telephone?: string }[];
  expect(ld.map((x) => x["@type"])).toEqual(["Organization", "WebSite", "LocalBusiness"]);
  expect(ld[2].telephone).toBe("+5511999999999");

  // Analytics com consentimento: nada carrega antes do "Aceitar"; "Recusar" nunca carrega
  await expect(home.getByTestId("cookie-banner")).toBeVisible();
  expect(requests.filter((u) => /googletagmanager/.test(u))).toHaveLength(0);
  await home.getByTestId("cookie-deny").click();
  await expect(home.getByTestId("cookie-banner")).toHaveCount(0);
  await home.reload();
  await expect(home.getByTestId("cookie-banner")).toHaveCount(0); // escolha lembrada
  expect(requests.filter((u) => /googletagmanager/.test(u))).toHaveLength(0);
  await home.getByRole("button", { name: "Preferências de cookies" }).click();
  await expect(home.getByTestId("cookie-banner")).toBeVisible();
  await home.getByTestId("cookie-accept").click();
  await expect.poll(() => requests.filter((u) => /googletagmanager\.com\/gtag\/js\?id=G-ABC123XYZ9/.test(u)).length).toBeGreaterThan(0);
  await anon.close();

  // Opcional: limpar tudo volta ao padrão sem erro e remove o Analytics
  expect((await api.patch("/api/settings/site", { data: EMPTY })).status()).toBe(200);
  await page.goto("/");
  await expect(page.getByTestId("cookie-banner")).toHaveCount(0);
  await expect(page.locator('meta[name="google-site-verification"]')).toHaveCount(0);
  await expect(page.getByText("Informações de contato em breve.")).toBeVisible();
});
