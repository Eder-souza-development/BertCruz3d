// Garante que nada fora do escopo existe: auditoria, clientes, pagamentos, histórico de status e itens.
import { expect, test } from "@playwright/test";
import { EMAIL, login, PASSWORD } from "./helpers";

test.skip(!EMAIL || !PASSWORD, "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_PASSWORD");

test.beforeEach(async ({ page }) => { await login(page); });

test("fora do escopo: sem auditoria, clientes, pagamentos, historico de status ou itens", async ({ page }) => {
  const id = crypto.randomUUID();
  for (const u of ["/api/audit", "/api/audit-logs", "/api/customers", "/api/payments", "/api/order-items", `/api/orders/${id}/history`, `/api/orders/${id}/timeline`, `/api/orders/${id}/payments`])
    expect((await page.request.get(u)).status(), u).toBe(404);
  for (const p of ["/admin/clientes", "/admin/pagamentos", "/admin/auditoria", "/admin/relatorios"]) {
    const r = await page.goto(p);
    expect(r?.status() === 404 || (await page.getByText(/não encontrad/i).count()) > 0, p).toBe(true);
  }
});

test("telas de venda e dashboard nao exibem pagamento, cliente nem auditoria", async ({ page }) => {
  for (const p of ["/admin/dashboard", "/admin/vendas/nova", "/admin/vendas/a-fazer", "/admin/configuracoes"]) {
    await page.goto(p);
    await page.waitForLoadState("networkidle");
    const text = (await page.locator("main").innerText()).toLowerCase();
    for (const w of ["pagamento", "cliente cadastrado", "auditoria", "linha do tempo", "histórico de status"]) {
      // "Nao e um pagamento" aparece na nota do formulario; so bloqueia rotulos de funcionalidade
      if (w === "pagamento") expect(text.replace(/não um pagamento|não é um pagamento|nem um pagamento/g, "")).not.toMatch(/status de pagamento|forma de pagamento|pago em|pagar|pago\b/);
      else expect(text, `${p}: ${w}`).not.toContain(w);
    }
  }
  const order = await (await page.request.post("/api/orders", { data: { id: crypto.randomUUID(), productName: "Escopo", buyerName: "T", salePrice: "1.00", saleDate: "2026-12-05" } })).json();
  expect(Object.keys(order).sort()).toEqual(["buyerName", "cancelledAt", "cancellationReason", "completedAt", "createdAt", "createdByName", "description", "id", "makerworldUrl", "notes", "productName", "saleDate", "salePrice", "status", "updatedAt"].sort());
});
