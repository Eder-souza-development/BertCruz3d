// Testes unitários dos períodos do dashboard (fuso de São Paulo) e do filtro.
import { describe, expect, it } from "vitest";
import { monthMinus, monthRange, resolvePeriod, todayIso } from "@/modules/dashboard/period";
import { dashboardQuerySchema } from "@/modules/dashboard/schemas";

describe("periodos do dashboard", () => {
  it("hoje usa o fuso de Sao Paulo (02:00 UTC ainda e o dia anterior)", () => {
    expect(todayIso(new Date("2026-12-05T02:00:00Z"))).toBe("2026-12-04");
    expect(todayIso(new Date("2026-12-05T12:00:00Z"))).toBe("2026-12-05");
  });
  it("resolve cada periodo", () => {
    expect(resolvePeriod("all", "2026-12-05")).toEqual({ from: null, to: null });
    expect(resolvePeriod("today", "2026-12-05")).toEqual({ from: "2026-12-05", to: "2026-12-05" });
    expect(resolvePeriod("7d", "2026-12-05")).toEqual({ from: "2026-11-29", to: "2026-12-05" });
    expect(resolvePeriod("30d", "2026-03-10")).toEqual({ from: "2026-02-09", to: "2026-03-10" });
    expect(resolvePeriod("month", "2028-02-10")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(resolvePeriod("year", "2026-12-05")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(resolvePeriod("custom", "2026-12-05", "2026-01-01", "2026-01-31")).toEqual({ from: "2026-01-01", to: "2026-01-31" });
  });
  it("meses em ordem cronologica, atravessando o ano", () => {
    expect(monthRange("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(monthMinus("2026-02", 5)).toBe("2025-09");
  });
});

describe("filtro do dashboard", () => {
  it("aceita padrao e rejeita entradas invalidas", () => {
    expect(dashboardQuerySchema.parse({}).period).toBe("all");
    for (const bad of [{ period: "ontem" }, { period: "custom" }, { period: "custom", startDate: "2026-02-30", endDate: "2026-03-01" }, { period: "custom", startDate: "2026-03-02", endDate: "2026-03-01" }, { startDate: "x" }])
      expect(dashboardQuerySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(dashboardQuerySchema.safeParse({ period: "custom", startDate: "2026-03-01", endDate: "2026-03-01" }).success).toBe(true);
  });
});
