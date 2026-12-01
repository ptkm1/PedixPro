import { decToNum } from "./money.js";

/**
 * Custo unitário da linha para lucro/margem.
 * Prefere o snapshot gravado na venda; pedidos antigos caem no cadastro atual.
 */
export function resolveOrderItemUnitCost(item: {
  unitCost?: unknown | null;
  product?: { costPrice?: unknown | null } | null;
}): number | null {
  if (item.unitCost != null) {
    const n = decToNum(item.unitCost);
    return Number.isFinite(n) ? n : null;
  }
  if (item.product?.costPrice != null) {
    const n = decToNum(item.product.costPrice);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
