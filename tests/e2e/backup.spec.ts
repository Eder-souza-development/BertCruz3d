// Testes de backup: API, configuração, download seguro, backup manual com bloqueio de gravações, restauração de teste e arquivos maliciosos.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");
test.describe.configure({ mode: "serial" });
test.setTimeout(180_000);

const uuid = () => crypto.randomUUID();
type Overview = { service: { online: boolean }; config: Record<string, unknown> & { retention: Record<string, number> }; active: { id: string } | null; lastValid: { name: string } | null; files: { name: string; category: string; valid: boolean; size: number }[]; alerts: string[] };

test.beforeEach(async ({ page }) => { await login(page); });

test("APIs de backup exigem autenticacao", async ({ request }) => {
  const n = "bertcruz3d_backup_2026-12-05_03-00-00_daily_ab12cd34.tar.gz";
  for (const [m, u] of [["get", "/api/backup"], ["post", "/api/backup"], ["put", "/api/backup"], ["get", `/api/backup/runs/${uuid()}`], ["get", `/api/backup/files/${n}/download`]] as const)
    expect((await request[m](u)).status(), `${m} ${u}`).toBe(401);
});

test("estado: servico ativo, ultimo backup valido e configuracao padrao", async ({ page }) => {
  const o = (await (await page.request.get("/api/backup")).json()) as Overview;
  expect(o.service.online).toBe(true);
  expect(o.lastValid).not.toBeNull();
  expect(o.config).toMatchObject({ enabled: true, frequency: "daily", time: "03:00", timezone: "America/Sao_Paulo", retention: { daily: 7, weekly: 4, monthly: 3 } });
  expect(o.files.every((f) => /^bertcruz3d_backup_.+\.tar\.gz$/.test(f.name) && !f.name.endsWith(".partial"))).toBe(true);
});

test("configuracao: validacao no servidor, persistencia e restauracao do padrao", async ({ page }) => {
  const base = (await (await page.request.get("/api/backup")).json() as Overview).config;
  for (const bad of [{ frequency: "hourly" }, { time: "25:00" }, { timezone: "Marte/Olimpo" }, { retention: { daily: 0, weekly: 4, monthly: 3 } }, { retention: { daily: 7, weekly: 4, monthly: 99 } }, { comando: "x" }])
    expect((await page.request.put("/api/backup", { data: { ...base, ...bad } })).status(), JSON.stringify(bad)).toBe(400);
  const ok = await page.request.put("/api/backup", { data: { ...base, retention: { daily: 8, weekly: 4, monthly: 3 }, time: "04:30" } });
  expect(ok.status()).toBe(200);
  const again = (await (await page.request.get("/api/backup")).json()) as Overview;
  expect(again.config).toMatchObject({ time: "04:30", retention: { daily: 8 } });
  expect((await page.request.put("/api/backup", { data: base })).status()).toBe(200); // volta ao padrao
  expect(((await (await page.request.get("/api/backup")).json()) as Overview).config).toMatchObject({ time: "03:00", retention: { daily: 7 } });
});

test("download: so nomes validos e validados; sem path traversal", async ({ page }) => {
  const o = (await (await page.request.get("/api/backup")).json()) as Overview;
  const good = o.files.find((f) => f.valid)!;
  const r = await page.request.get(`/api/backup/files/${good.name}/download`);
  expect(r.status()).toBe(200);
  expect(r.headers()["content-type"]).toBe("application/gzip");
  expect(r.headers()["cache-control"]).toContain("no-store");
  const buf = await r.body();
  expect(buf.length).toBe(good.size);
  expect([buf[0], buf[1]]).toEqual([0x1f, 0x8b]); // gzip
  for (const bad of ["..%2F..%2Fetc%2Fpasswd", "backup.tar.gz", `${good.name}.meta.json`, `${good.name}.partial`, "bertcruz3d_backup_2026-01-01_00-00-00_daily_00000000.tar.gz", "%2e%2e%2f%2e%2e%2fwindows"])
    expect((await page.request.get(`/api/backup/files/${bad}/download`)).status(), bad).toBe(404);
});

test("backup manual: assincrono, sem duplicar, bloqueia gravacoes durante a captura e fica valido", async ({ page }) => {
  const [a, b] = await Promise.all([page.request.post("/api/backup"), page.request.post("/api/backup")]);
  const codes = [a.status(), b.status()].sort();
  expect(codes).toEqual([202, 409]); // nunca dois backups concorrentes
  const accepted = (a.status() === 202 ? a : b);
  const run = await accepted.json();
  expect(run.state).toBe("waiting");

  // durante a janela de captura, gravacoes administrativas recebem 503 (manutencao) e leituras continuam funcionando
  let blocked = false;
  const deadline = Date.now() + 120_000;
  let state = "waiting";
  while (Date.now() < deadline && state !== "completed" && state !== "failed") {
    const w = await page.request.post("/api/orders", { data: { id: uuid(), productName: "Bloqueio backup", buyerName: "T", salePrice: "1.00", saleDate: "2026-12-05" } });
    if (w.status() === 503) { blocked = true; expect((await w.json()).code).toBe("MAINTENANCE"); expect((await page.request.get("/api/orders?pageSize=1")).status()).toBe(200); }
    state = (await (await page.request.get(`/api/backup/runs/${run.id}`)).json()).state;
    await page.waitForTimeout(250);
  }
  expect(state).toBe("completed");
  expect(blocked, "deveria ter observado o bloqueio de gravacao durante a captura").toBe(true);
  const o = (await (await page.request.get("/api/backup")).json()) as Overview;
  expect(o.active).toBeNull();
  const f = o.files.find((x) => x.category === "manual");
  expect(f?.valid).toBe(true);
  // liberado apos a captura: gravacao volta a funcionar
  expect((await page.request.post("/api/orders", { data: { id: uuid(), productName: "Pos backup", buyerName: "T", salePrice: "1.00", saleDate: "2026-12-05" } })).status()).toBe(201);
});

test("restauracao de teste em banco isolado valida o backup mais recente", async ({ page }) => {
  const o = (await (await page.request.get("/api/backup")).json()) as Overview;
  const name = o.files.find((f) => f.valid)!.name;
  const out = execFileSync("docker", ["compose", "run", "--rm", "--no-deps", "-T", "backup-worker", "node", "restore.mjs", "verify", name], { encoding: "utf8", timeout: 150_000 });
  expect(out).toContain("OK: restauração de teste concluída");
  // arquivo invalido e traversal sao recusados
  expect(() => execFileSync("docker", ["compose", "run", "--rm", "--no-deps", "-T", "backup-worker", "node", "restore.mjs", "verify", "../../etc/passwd"], { encoding: "utf8", stdio: "pipe", timeout: 60_000 })).toThrow();
});

const inWorker = (script: string) => { try { return { ok: true, out: execFileSync("docker", ["compose", "run", "--rm", "--no-deps", "-T", "backup-worker", "sh", "-c", script], { encoding: "utf8", stdio: "pipe", timeout: 120_000 }) }; } catch (e) { const x = e as { stdout?: string; stderr?: string }; return { ok: false, out: `${x.stdout ?? ""}${x.stderr ?? ""}` }; } };

test("arquivo adulterado e arquivos maliciosos sao recusados na restauracao", async ({ page }) => {
  const o = (await (await page.request.get("/api/backup")).json()) as Overview;
  const src = o.files.find((f) => f.valid)!;
  const fake = "bertcruz3d_backup_2026-01-01_00-00-00_manual_deadbeef.tar.gz";
  // 1) conteudo adulterado com checksums originais
  const t = inWorker(`cd /work && rm -rf tam && mkdir tam && cd tam && tar -xzf /backups/${src.category}/${src.name} && echo corrompido >> database.dump && tar -czf /backups/manual/${fake} database.dump storage manifest.json checksums.sha256; cd /app; node restore.mjs verify ${fake}; code=$?; rm -rf /work/tam /backups/manual/${fake}; exit $code`);
  expect(t.ok).toBe(false);
  expect(t.out).toContain("Checksum SHA-256 incorreto: database.dump");
  // 2) links, caminhos absolutos e ".." nao sao aceitos
  const m = inWorker(`cd /work && rm -rf mal && mkdir mal && cd mal && echo x > a.txt && ln -s /etc/passwd link && tar -czf ../sym.tgz a.txt link && tar -czPf ../abs.tgz /app/lib.mjs && tar -czf ../trav.tgz --transform 's,^a.txt,../a.txt,' a.txt && cat > /work/chk.mjs <<'JS'
import { listArchiveSafely } from "/app/backup.mjs";
for (const n of ["sym", "abs", "trav"]) { try { await listArchiveSafely("/work/" + n + ".tgz"); console.log(n + ":ACEITO"); } catch { console.log(n + ":RECUSADO"); } }
JS
cd /app && node /work/chk.mjs; rm -rf /work/mal /work/*.tgz /work/chk.mjs`);
  expect(m.out).toContain("sym:RECUSADO");
  expect(m.out).toContain("abs:RECUSADO");
  expect(m.out).toContain("trav:RECUSADO");
  expect(m.out).not.toContain("ACEITO");
});

test("interface: secao de backup, gerar agora com confirmacao, lista e instrucoes", async ({ page }) => {
  await page.goto("/admin/configuracoes");
  await page.waitForLoadState("networkidle");
  const sec = page.getByTestId("backup-section");
  await expect(sec).toBeVisible();
  await expect(page.getByTestId("service-state")).toHaveText("Ativo");
  await expect(page.getByTestId("restore-help")).toContainText("não é feita por botão");
  await expect(page.getByTestId("backup-file").first()).toBeVisible();
  await page.getByTestId("backup-now").click();
  await expect(page.getByRole("alertdialog")).toContainText("temporariamente bloqueadas");
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByTestId("backup-run")).toHaveCount(0); // cancelar nao inicia

  await page.getByTestId("backup-now").click();
  await page.getByRole("button", { name: "Gerar backup", exact: true }).click();
  await expect(page.getByTestId("backup-run")).toBeVisible();
  await expect(page.getByTestId("run-state")).toHaveText("Concluído", { timeout: 90_000 });
  await page.screenshot({ path: "test-results/backup-ui.png", fullPage: true });
  await expect(page.getByTestId("backup-file").first()).toContainText("Válido");

  // salvar configuracao pela interface
  await page.getByLabel("Reter diários").fill("9");
  await page.getByTestId("backup-save").click();
  await expect(page.getByText("Configurações de backup salvas")).toBeVisible();
  expect(((await (await page.request.get("/api/backup")).json()) as Overview).config.retention.daily).toBe(9);
  await page.getByLabel("Reter diários").fill("7");
  await page.getByTestId("backup-save").click();
  await expect(page.getByText("Configurações de backup salvas")).toBeVisible();
});

test("modo de manutencao de restauracao bloqueia o sistema ate ser liberado", async ({ page }) => {
  const dir = process.env.BACKUP_CONTROL_DIR;
  test.skip(!dir, "BACKUP_CONTROL_DIR nao definido");
  const file = `${dir}/maintenance.json`;
  fs.writeFileSync(file, JSON.stringify({ mode: "restore", runId: "teste", since: new Date().toISOString(), expiresAt: null }));
  try {
    await page.goto("/admin/dashboard");
    await expect(page.getByTestId("maintenance")).toContainText("Sistema em manutenção");
    expect((await page.request.get("/api/orders")).status()).toBe(503);
    expect((await page.request.post("/api/backup")).status()).toBe(503);
  } finally { fs.rmSync(file, { force: true }); }
  await page.goto("/admin/dashboard");
  await expect(page.getByTestId("summary")).toBeVisible();
  expect((await page.request.get("/api/orders")).status()).toBe(200);
});
