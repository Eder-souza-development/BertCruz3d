// Utilitarios de data civil no fuso administrativo America/Sao_Paulo.
export const ADMIN_TZ = "America/Sao_Paulo";

/** Valida YYYY-MM-DD como data real (rejeita 2026-02-30). */
export function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function wallClockAsUtc(instant: Date): number {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: ADMIN_TZ, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
    .formatToParts(instant).reduce<Record<string, number>>((a, x) => { if (x.type !== "literal") a[x.type] = Number(x.value); return a; }, {});
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

/** Instante UTC correspondente a 00:00:00 do dia civil informado em America/Sao_Paulo. */
export function startOfDaySP(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0, 0);
  let t = guess - (wallClockAsUtc(new Date(guess)) - guess);
  t = guess - (wallClockAsUtc(new Date(t)) - t); // segunda passada (mudancas de horario)
  return new Date(t);
}

/** Primeiro instante do dia seguinte (limite superior exclusivo do dia informado). */
export function startOfNextDaySP(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return startOfDaySP(next);
}
