// Converte o período escolhido em datas civis (fuso America/Sao_Paulo) e gera a lista de meses do gráfico.
import { ADMIN_TZ, isValidIsoDate } from "@/lib/dates";

export const PERIODS = ["all", "today", "7d", "30d", "month", "year", "custom"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABEL: Record<Period, string> = { all: "Todo o período", today: "Hoje", "7d": "Últimos 7 dias", "30d": "Últimos 30 dias", month: "Este mês", year: "Este ano", custom: "Personalizado" };

/** Data civil de hoje em America/Sao_Paulo (YYYY-MM-DD). */
export const todayIso = (now: Date = new Date()) => now.toLocaleDateString("sv-SE", { timeZone: ADMIN_TZ });

const addDays = (iso: string, n: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Intervalo [from, to] (datas civis inclusivas) aplicado a sale_date. null = sem limite. */
export function resolvePeriod(period: Period, today: string, startDate?: string, endDate?: string): { from: string | null; to: string | null } {
  const [y, m] = today.split("-").map(Number);
  const mm = String(m).padStart(2, "0");
  switch (period) {
    case "all": return { from: null, to: null };
    case "today": return { from: today, to: today };
    case "7d": return { from: addDays(today, -6), to: today };
    case "30d": return { from: addDays(today, -29), to: today };
    case "month": return { from: `${y}-${mm}-01`, to: `${y}-${mm}-${String(lastDayOfMonth(y, m)).padStart(2, "0")}` };
    case "year": return { from: `${y}-01-01`, to: `${y}-12-31` };
    case "custom": return { from: startDate ?? null, to: endDate ?? null };
  }
}

/** Lista cronologica de meses (YYYY-MM) de `start` a `end`, inclusive. */
export function monthRange(start: string, end: string): string[] {
  const out: string[] = [];
  let [y, m] = start.split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m++; if (m > 12) { m = 1; y++; }
    if (out.length > 600) break;
  }
  return out;
}

export const monthMinus = (ym: string, n: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

export const isIso = isValidIsoDate;
