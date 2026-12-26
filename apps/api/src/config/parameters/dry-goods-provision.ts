export const DRY_GOODS_PROVISION = "dre.prov_perda_secos";
export const INVALID_DRY_GOODS_PROVISION =
  "Confira o percentual de provisão de perdas de Secos (dre.prov_perda_secos). Use ponto ou vírgula decimal, sem separador de milhares ou símbolo de porcentagem.";

// Valide a expressão completa antes de converter. A gravação mantém o texto
// original e o Resultado Diário usa a taxa (percentual dividido por 100).
export function dryGoodsProvisionRate(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(",", ".");
  const match = /^[+-]?(\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.exec(text);
  if (!match) return null;

  const rate = Number(text) / 100;
  if (!Number.isFinite(rate)) return null;
  // Um percentual não nulo pode virar zero na conversão ou na divisão.
  if (rate === 0 && /[1-9]/.test(match[1])) return null;
  return rate;
}
