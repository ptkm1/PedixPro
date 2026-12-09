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
  /** Oculta o acompanhamento quando ele já aparece no topo (mapa/cabeçalho). */
  showStage?: boolean;
};

/**
 * Detalhe visual de uma venda.
 *
 * Hierarquia inspirada em telas de detalhe de pedido de Shopify/Amazon/iFood:
 * resumo (total + ações), cliente, itens, dados operacionais e observações.
 * O acompanhamento é renderizado no topo da tela (mapa ou antes do resumo).
 */
export function SaleDetailPanel({
  order,
  actions,
  onOpenCustomer,
  showStage = true,
}: SaleDetailPanelProps) {
  return (
    <View style={styles.root}>
      <SaleDetailHero order={order} actions={actions} />
      {showStage ? <SaleStageCard order={order} /> : null}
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
