// Cálculo do preço mínimo sugerido: preço = peso × (preço de referência ÷ peso de referência), com Decimal e
// arredondamento SEMPRE PARA CIMA ao centavo. É a única fonte do cálculo (o navegador nunca envia valores calculados).
import Decimal from "decimal.js";

// Aritmetica decimal isolada (nao altera a configuracao global). Sem ponto flutuante.
// "D" é uma cópia isolada do Decimal: mudar suas opções não afeta o resto do sistema.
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
  // Entradas já foram validadas antes; esta checagem protege contra uso incorreto da função.
  if (!w.gt(0) || !rw.gt(0) || !rp.gt(0)) throw new RangeError("Valores devem ser positivos");
  return {
    weightGrams: w.toFixed(3),
    referenceWeight: rw.toFixed(3),
    referencePrice: rp.toFixed(2),
    // Percentual e preço por grama são só informativos (6 casas). O preço final NÃO usa esses valores arredondados.
    percentage: w.div(rw).mul(100).toDecimalPlaces(6, D.ROUND_HALF_UP).toFixed(6),
    pricePerGram: rp.div(rw).toDecimalPlaces(6, D.ROUND_HALF_UP).toFixed(6),
    // ROUND_CEIL: nunca cobra menos que o necessário (ex.: 0,001 sobe para 0,01).
    suggestedPrice: rp.mul(w).div(rw).toDecimalPlaces(2, D.ROUND_CEIL).toFixed(2),
  };
}
