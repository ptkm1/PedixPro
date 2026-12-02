import { formatMoneyAmount } from "@pedidos/shared";

/** Formata valor monetário para exibição em pt-BR (milhar e duas casas). */
export function fmtMoney(n: number): string {
  return formatMoneyAmount(n);
}

/** Placeholder estável para não quebrar layout ao ocultar valores. */
export const MASKED_MONEY = "R$ ••••";

/** Exibe valor formatado ou máscara quando a preferência de privacidade está ativa. */
export function displayMoney(hidden: boolean, amount: number): string {
  return hidden ? MASKED_MONEY : `R$ ${fmtMoney(amount)}`;
}
