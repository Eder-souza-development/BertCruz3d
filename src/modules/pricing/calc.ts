import Decimal from "decimal.js";

// Aritmetica decimal isolada (nao altera a configuracao global). Sem ponto flutuante.
const D = Decimal.clone({ precision: 60, rounding: Decimal.ROUND_HALF_UP });

export const MAX_WEIGHT_GRAMS = "100000"; // limite tecnico: 100 kg por calculo
export const DEFAULT_REFERENCE_PRICE = "55.00";
export const REFERENCE_WEIGHT = "100";

export type PriceCalculation = {
  weightGrams: string;
  referenceWeight: string;
  referencePrice: string;
  percentage: string; // 6 casas
  pricePerGram: string; // 6 casas
  suggestedPrice: string; // 2 casas, arredondado PARA CIMA ao centavo
};

/**
 * percentual = peso / pesoRef * 100
 * precoPorGrama = precoRef / pesoRef
 * precoMinimo = precoRef * peso / pesoRef  (sem arredondamento intermediario), depois CEIL ao centavo
 */
export function calculatePrice(weightGrams: string, referenceWeight: string, referencePrice: string): PriceCalculation {
  const w = new D(weightGrams), rw = new D(referenceWeight), rp = new D(referencePrice);
  if (!w.gt(0) || !rw.gt(0) || !rp.gt(0)) throw new RangeError("Valores devem ser positivos");
  return {
    weightGrams: w.toFixed(3),
    referenceWeight: rw.toFixed(3),
    referencePrice: rp.toFixed(2),
    percentage: w.div(rw).mul(100).toDecimalPlaces(6, D.ROUND_HALF_UP).toFixed(6),
    pricePerGram: rp.div(rw).toDecimalPlaces(6, D.ROUND_HALF_UP).toFixed(6),
    suggestedPrice: rp.mul(w).div(rw).toDecimalPlaces(2, D.ROUND_CEIL).toFixed(2),
  };
}
