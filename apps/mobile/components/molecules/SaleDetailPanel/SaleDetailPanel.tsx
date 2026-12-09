import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { SaleCustomerCard } from "./SaleCustomerCard";
import { SaleDetailHero } from "./SaleDetailHero";
import { SaleInfoCard } from "./SaleInfoCard";
import { SaleItemsCard } from "./SaleItemsCard";
import { SaleNotesCard } from "./SaleNotesCard";
import { SaleStageCard } from "./SaleStageCard";

export type SaleDetailPanelProps = {
  order: SellerOrderDetail;
  /** Ações principais (repetir venda, PDF) dentro do card de resumo. */
  actions?: ReactNode;
  onOpenCustomer?: () => void;
};

/**
 * Detalhe visual de uma venda.
 *
 * Hierarquia inspirada em telas de detalhe de pedido de Shopify/Amazon/iFood:
 * 1. resumo (etapa + total + ações), 2. acompanhamento/alertas, 3. cliente,
 * 4. itens, 5. dados operacionais e observações.
 */
export function SaleDetailPanel({
  order,
  actions,
  onOpenCustomer,
}: SaleDetailPanelProps) {
  return (
    <View style={styles.root}>
      <SaleDetailHero order={order} actions={actions} />
      <SaleStageCard order={order} />
      <SaleCustomerCard order={order} onOpenCustomer={onOpenCustomer} />
      <SaleItemsCard order={order} />
      <SaleInfoCard order={order} />
      {order.notes?.trim() ? (
        <SaleNotesCard notes={order.notes.trim()} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 12,
    paddingBottom: 8,
  },
});
