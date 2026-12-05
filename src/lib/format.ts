// Formatacao pt-BR. Dinheiro trafega como string decimal; aqui apenas exibicao.
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const formatBRL = (decimal: string | number) => brl.format(Number(decimal));
/** "2026-12-05" -> "05/12/2026" (sem converter fuso). */
export const formatDateBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
export const formatDateTimeBR = (d: Date | string) =>
  new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Mascara monetaria: digitos viram centavos. Retorna { text: "1.234,56", decimal: "1234.56" } */
export function maskMoney(raw: string): { text: string; decimal: string } {
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
  if (!digits) return { text: "", decimal: "" };
  const padded = digits.padStart(3, "0");
  const int = padded.slice(0, -2), cents = padded.slice(-2);
  return { text: `${Number(int).toLocaleString("pt-BR")},${cents}`, decimal: `${int.replace(/^0+(?=\d)/, "")}.${cents}` };
}

/** Preco por grama: 2 a 6 casas (ex.: 0,55 ou 0,333333). */
export const formatPerGram = (decimal: string) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 6 }).format(Number(decimal));
/** Peso: remove zeros a direita (50.000 -> 50). */
export const formatWeight = (decimal: string) => `${Number(decimal).toLocaleString("pt-BR", { maximumFractionDigits: 3 })} g`;
export const formatPercent = (decimal: string) => `${Number(decimal).toLocaleString("pt-BR", { maximumFractionDigits: 6 })}%`;
