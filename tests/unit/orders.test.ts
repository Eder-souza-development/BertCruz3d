// Testes unitários das regras de vendas: transições de status e validações.
import { describe, expect, it } from "vitest";
import { canEdit, canTransition, type OrderStatus } from "@/modules/orders/transitions";
import { createOrderSchema, ordersQuerySchema, statusChangeSchema, updateOrderSchema } from "@/modules/orders/schemas";

const base = { id: crypto.randomUUID(), productName: " Vaso ", buyerName: " João da Silva ", salePrice: "150.50", saleDate: "2026-12-05" };

describe("transicoes de status", () => {
  const all: OrderStatus[] = ["PENDING", "COMPLETED", "CANCELLED"];
  const allowed = new Set(["PENDING>COMPLETED", "PENDING>CANCELLED", "COMPLETED>PENDING", "CANCELLED>PENDING"]);
  it.each(all.flatMap((f) => all.map((t) => [f, t] as const)))("%s -> %s", (f, t) => {
    expect(canTransition(f, t)).toBe(allowed.has(`${f}>${t}`));
  });
  it("cancelada nao e editavel", () => { expect(canEdit("CANCELLED")).toBe(false); expect(canEdit("PENDING")).toBe(true); expect(canEdit("COMPLETED")).toBe(true); });
});

describe("cadastro de venda", () => {
  it("aceita dados validos, apara espacos e aceita acentos", () => {
    const r = createOrderSchema.parse({ ...base, description: "  ", notes: " obs " });
    expect(r).toMatchObject({ productName: "Vaso", buyerName: "João da Silva", description: null, notes: "obs" });
  });
  it("obrigatorios", () => {
    for (const k of ["productName", "buyerName", "salePrice", "saleDate", "id"]) expect(createOrderSchema.safeParse({ ...base, [k]: undefined }).success, k).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, productName: "   " }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, buyerName: "" }).success).toBe(false);
  });
  it("limites de caracteres", () => {
    expect(createOrderSchema.safeParse({ ...base, productName: "a".repeat(150) }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, productName: "a".repeat(151) }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, description: "a".repeat(2000) }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...base, notes: "a".repeat(2001) }).success).toBe(false);
  });
  it("valor decimal positivo com 2 casas (sem ponto flutuante)", () => {
    for (const v of ["0.01", "10", "1234.56", "9999999999.99"]) expect(createOrderSchema.safeParse({ ...base, salePrice: v }).success, v).toBe(true);
    for (const v of ["0", "-1", "10.999", "abc", "", "1e3", "10000000000", 10.5]) expect(createOrderSchema.safeParse({ ...base, salePrice: v }).success, String(v)).toBe(false);
  });
  it("data real no formato YYYY-MM-DD", () => {
    for (const v of ["2026-02-30", "05/12/2026", "2026-13-01", "", "2026-12-5"]) expect(createOrderSchema.safeParse({ ...base, saleDate: v }).success, v).toBe(false);
    expect(createOrderSchema.safeParse({ ...base, saleDate: "2024-02-29" }).success).toBe(true);
  });
  it("campos administrativos enviados pelo navegador sao rejeitados", () => {
    for (const extra of [{ status: "COMPLETED" }, { createdBy: crypto.randomUUID() }, { completedAt: "2026-01-01T00:00:00Z" }, { customerId: "x" }, { paymentStatus: "PAID" }]) {
      expect(createOrderSchema.safeParse({ ...base, ...extra }).success, JSON.stringify(extra)).toBe(false);
    }
  });
});

describe("edicao e status", () => {
  it("PATCH exige ao menos um campo e nunca aceita status", () => {
    expect(updateOrderSchema.safeParse({}).success).toBe(false);
    expect(updateOrderSchema.safeParse({ productName: "Novo" }).success).toBe(true);
    expect(updateOrderSchema.safeParse({ status: "COMPLETED" }).success).toBe(false);
    expect(updateOrderSchema.safeParse({ productName: "  " }).success).toBe(false);
    expect(updateOrderSchema.safeParse({ description: null }).success).toBe(true);
  });
  it("mudanca de status valida destino", () => {
    expect(statusChangeSchema.safeParse({ to: "COMPLETED" }).success).toBe(true);
    expect(statusChangeSchema.safeParse({ to: "CANCELLED", reason: "x" }).success).toBe(true);
    expect(statusChangeSchema.safeParse({ to: "PAID" }).success).toBe(false);
    expect(statusChangeSchema.safeParse({ to: "PENDING", completedAt: "x" }).success).toBe(false);
  });
  it("filtros de listagem", () => {
    expect(ordersQuerySchema.parse({}).pageSize).toBe(12);
    expect(ordersQuerySchema.safeParse({ status: "PAID" }).success).toBe(false);
    expect(ordersQuerySchema.safeParse({ from: "2026-02-30" }).success).toBe(false);
    expect(ordersQuerySchema.safeParse({ sort: "createdBy" }).success).toBe(false);
  });
});

describe("link do modelo no MakerWorld", () => {
  const ok = (v: string) => createOrderSchema.safeParse({ ...base, makerworldUrl: v });
  it("e opcional: vazio, espacos ou ausente viram null/ausente", () => {
    expect(createOrderSchema.parse(base).makerworldUrl).toBeUndefined();
    expect(createOrderSchema.parse({ ...base, makerworldUrl: "" }).makerworldUrl).toBeNull();
    expect(createOrderSchema.parse({ ...base, makerworldUrl: "   " }).makerworldUrl).toBeNull();
    expect(createOrderSchema.parse({ ...base, makerworldUrl: null }).makerworldUrl).toBeNull();
  });
  it("aceita links do makerworld e guarda normalizado em https", () => {
    expect(createOrderSchema.parse({ ...base, makerworldUrl: " https://makerworld.com/pt/models/123-vaso " }).makerworldUrl).toBe("https://makerworld.com/pt/models/123-vaso");
    expect(createOrderSchema.parse({ ...base, makerworldUrl: "http://www.makerworld.com/en/models/9?from=search#profileId-1" }).makerworldUrl).toBe("https://www.makerworld.com/en/models/9?from=search#profileId-1");
    expect(createOrderSchema.parse({ ...base, makerworldUrl: "makerworld.com/pt/models/55" }).makerworldUrl).toBe("https://makerworld.com/pt/models/55"); // sem esquema
    expect(ok("https://makerworld.com.cn/zh/models/1").success).toBe(true);
    expect(ok("https://MAKERWORLD.com/pt/models/1").success).toBe(true); // host em maiusculas
  });
  it("recusa outros sites, dominios parecidos, esquemas perigosos e credenciais", () => {
    for (const v of [
      "https://example.com/models/1", "https://evilmakerworld.com/x", "https://makerworld.com.evil.com/x", "https://makerworld.evil.com/",
      "https://notmakerworld.com", "javascript:alert(1)", "data:text/html,<script>1</script>", "ftp://makerworld.com/x",
      "https://user:pass@makerworld.com/x", "https://makerworld.com:8443/x", "https://makerworld.com@evil.com/", "https://evil.com/?u=makerworld.com", "texto qualquer", "makerworld",
    ]) expect(ok(v).success, v).toBe(false);
  });
  it("limite de 500 caracteres", () => {
    expect(ok(`https://makerworld.com/${"a".repeat(470)}`).success).toBe(true);
    expect(ok(`https://makerworld.com/${"a".repeat(500)}`).success).toBe(false);
  });
  it("PATCH aceita limpar o link (null) e rejeita link invalido", () => {
    expect(updateOrderSchema.safeParse({ makerworldUrl: null }).success).toBe(true);
    expect(updateOrderSchema.safeParse({ makerworldUrl: "" }).success).toBe(true);
    expect(updateOrderSchema.safeParse({ makerworldUrl: "https://example.com" }).success).toBe(false);
  });
});
