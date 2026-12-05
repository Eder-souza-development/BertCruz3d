// Testes unitários do cálculo de preço (decimal, arredondamento para cima, limites) e das validações.
import { describe, expect, it } from "vitest";
import { calculatePrice } from "@/modules/pricing/calc";
import { calculateBodySchema, historyQuerySchema, moneySchema, saveCalculationSchema, settingsPatchSchema } from "@/modules/pricing/schemas";
import { isValidIsoDate, startOfDaySP, startOfNextDaySP } from "@/lib/dates";

const price = (w: string, ref = "55.00") => calculatePrice(w, "100", ref).suggestedPrice;

describe("calculadora - preco inicial R$ 55,00 / 100 g", () => {
  it.each([["10", "5.50"], ["25", "13.75"], ["50", "27.50"], ["75", "41.25"], ["100", "55.00"], ["150", "82.50"], ["200", "110.00"], ["500", "275.00"], ["1000", "550.00"]])("%s g = R$ %s", (w, p) => {
    expect(price(w)).toBe(p);
  });
  it("preco por gram e percentual", () => {
    const c = calculatePrice("50", "100", "55.00");
    expect(c.pricePerGram).toBe("0.550000");
    expect(c.percentage).toBe("50.000000");
  });
});

describe("calculadora - referencia R$ 65,00", () => {
  it.each([["50", "32.50"], ["100", "65.00"], ["150", "97.50"], ["200", "130.00"]])("%s g = R$ %s", (w, p) => expect(price(w, "65.00")).toBe(p));
});

describe("precisao e arredondamento (para cima ao centavo)", () => {
  it("fracao de centavo sobe", () => {
    expect(price("0.001")).toBe("0.01"); // 0,00055 -> 0,01
    expect(price("1.001")).toBe("0.56"); // 0,55055 -> 0,56
    expect(price("33.333")).toBe("18.34"); // 18,33315 -> 18,34
  });
  it("valor exato nao sobe", () => { expect(price("1.8")).toBe("0.99"); expect(price("20")).toBe("11.00"); });
  it("nao usa ponto flutuante (0,1+0,2 style)", () => { expect(price("0.2")).toBe("0.11"); expect(price("3")).toBe("1.65"); });
  it("peso muito grande", () => { expect(price("100000")).toBe("55000.00"); });
  it("rejeita valores nao positivos", () => {
    expect(() => calculatePrice("0", "100", "55")).toThrow();
    expect(() => calculatePrice("1", "100", "0")).toThrow();
  });
});

describe("validacao de peso", () => {
  const ok = (v: unknown) => calculateBodySchema.safeParse({ weightGrams: v }).success;
  it("aceita decimais positivos ate 3 casas", () => { for (const v of ["1", "0.001", "12.5", "99999.999", "100000"]) expect(ok(v)).toBe(true); });
  it("rejeita vazio, zero, negativo, invalido, 4 casas, acima do limite e numero JSON", () => {
    for (const v of ["", "0", "0.000", "-5", "abc", "1,5", "1.2345", "100000.001", "1e3", " ", 10, null, undefined]) expect(ok(v)).toBe(false);
  });
});

describe("validacao de salvamento e configuracao", () => {
  const base = { id: crypto.randomUUID(), productName: "  Vaso  ", weightGrams: "50", expectedReferencePrice: "55.00" };
  it("nome obrigatorio e aparado", () => {
    expect(saveCalculationSchema.parse(base).productName).toBe("Vaso");
    expect(saveCalculationSchema.safeParse({ ...base, productName: "   " }).success).toBe(false);
    expect(saveCalculationSchema.safeParse({ ...base, productName: "x".repeat(151) }).success).toBe(false);
  });
  it("ignora campos monetarios enviados pelo navegador", () => {
    const r = saveCalculationSchema.parse({ ...base, suggestedPrice: "0.01" });
    expect("suggestedPrice" in r).toBe(false);
  });
  it("preco de referencia positivo com 2 casas", () => {
    for (const v of ["65", "65.5", "0.01"]) expect(moneySchema.safeParse(v).success).toBe(true);
    for (const v of ["0", "-1", "65.555", "", "abc", "99999999999"]) expect(moneySchema.safeParse(v).success).toBe(false);
  });
  it("PATCH de configuracao: so referencePrice ou restoreDefault, nunca peso", () => {
    expect(settingsPatchSchema.safeParse({ referencePrice: "65.00" }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ restoreDefault: true }).success).toBe(true);
    expect(settingsPatchSchema.safeParse({ referencePrice: "65.00", referenceWeight: "50" }).success).toBe(false);
    expect(settingsPatchSchema.safeParse({ restoreDefault: false }).success).toBe(false);
  });
  it("filtros do historico", () => {
    expect(historyQuerySchema.safeParse({ from: "2026-02-30" }).success).toBe(false);
    expect(historyQuerySchema.safeParse({ from: "2026-12-10", to: "2026-12-01" }).success).toBe(false);
    expect(historyQuerySchema.parse({}).pageSize).toBe(12);
    expect(historyQuerySchema.safeParse({ sort: "createdBy" }).success).toBe(false);
    expect(historyQuerySchema.safeParse({ pageSize: "500" }).success).toBe(false);
  });
});

describe("datas em America/Sao_Paulo", () => {
  it("valida datas reais", () => { expect(isValidIsoDate("2026-12-05")).toBe(true); expect(isValidIsoDate("2026-02-29")).toBe(false); expect(isValidIsoDate("2024-02-29")).toBe(true); });
  it("meia-noite de SP = 03:00 UTC (sem horario de verao desde 2019)", () => {
    expect(startOfDaySP("2026-12-05").toISOString()).toBe("2026-12-05T03:00:00.000Z");
    expect(startOfNextDaySP("2026-12-31").toISOString()).toBe("2027-01-01T03:00:00.000Z");
  });
  it("respeita horario de verao historico", () => { expect(startOfDaySP("2018-12-05").toISOString()).toBe("2018-12-05T02:00:00.000Z"); });
});
