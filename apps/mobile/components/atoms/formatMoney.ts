import { formatMoneyAmount } from "@pedidos/shared";

/** Espaço inseparável: "R$" e o valor permanecem na mesma linha. */
const NBSP = "\u00A0";

/** Formata valor monetário para exibição em pt-BR (milhar e duas casas). */
export function fmtMoney(n: number): string {
  return formatMoneyAmount(n);
}

/** Placeholder estável para não quebrar layout ao ocultar valores. */
export const MASKED_MONEY = `R$${NBSP}••••`;

/** Label monetário com NBSP para manter "R$" + valor na mesma linha. */
export function moneyLabel(amount: number): string {
  return `R$${NBSP}${fmtMoney(amount)}`;
}

/**
 * Troca o espaço comum depois de "R$" por NBSP.
 * Cobre labels montados fora de `moneyLabel` (ex.: `R$ ${fmtMoney(n)}`).
 */
export function joinMoneyLabel(text: string): string {
  return text.replace(/R\$[ \t]+/g, `R$${NBSP}`);
}

/** Exibe valor formatado ou máscara quando a preferência de privacidade está ativa. */
export function displayMoney(hidden: boolean, amount: number): string {
  return hidden ? MASKED_MONEY : moneyLabel(amount);
}
