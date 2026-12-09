import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import { formatBrazilPhoneDigits } from "@pedidos/shared";
import {
  Calendar,
  CreditCard,
  Info,
  Table2,
  UserRound,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import {
  formatSaleDateTime,
  salePaymentDetail,
  salePaymentName,
} from "./sale-detail-helpers";

function InfoRow({
  icon: Icon,
  label,
  value,
  subValue,
}: {
  icon: typeof UserRound;
  label: string;
  value: string;
  subValue?: string | null;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.rowIcon,
          { backgroundColor: colorWithAlpha(colors.primary, 0.11) },
        ]}
      >
        <Icon size={15} color={colors.primary} strokeWidth={2.3} />
      </View>
      <View style={styles.rowBody}>
        <ThemedText variant="caption" muted style={{ fontSize: 11 }}>
          {label}
        </ThemedText>
        <ThemedText
          variant="bodySm"
          numberOfLines={2}
          style={{ fontWeight: "700", marginTop: 1 }}
        >
          {value}
        </ThemedText>
        {subValue ? (
          <ThemedText variant="caption" muted numberOfLines={2}>
            {subValue}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

export type SaleInfoCardProps = {
  order: SellerOrderDetail;
};

/** Dados operacionais da venda: vendedor, pagamento, tabela e data. */
export function SaleInfoCard({ order }: SaleInfoCardProps) {
  const { colors } = useTheme();
  const sellerName = order.seller?.user?.name?.trim() || null;
  const sellerPhone = order.seller?.user?.phone?.trim() || null;
  const paymentName = salePaymentName(order.paymentCondition);
  const paymentDetail = salePaymentDetail(order.paymentCondition);

  return (
    <GlassSurface radius={radiiPx.xl} contentStyle={styles.card}>
      <View style={styles.head}>
        <View
          style={[
            styles.headIcon,
            { backgroundColor: colorWithAlpha(colors.primary, 0.13) },
          ]}
        >
          <Info size={16} color={colors.primary} strokeWidth={2.3} />
        </View>
        <ThemedText variant="bodySm" style={{ fontWeight: "800" }}>
          Detalhes da venda
        </ThemedText>
      </View>

      <View style={styles.rows}>
        {sellerName ? (
          <InfoRow
            icon={UserRound}
            label="Vendedor"
            value={sellerName}
            subValue={
              sellerPhone ? formatBrazilPhoneDigits(sellerPhone) : null
            }
          />
        ) : null}

        <InfoRow
          icon={CreditCard}
          label="Condição de pagamento"
          value={paymentName ?? "Não informada"}
          subValue={paymentDetail}
        />

        {order.priceTable?.name ? (
          <InfoRow
            icon={Table2}
            label="Tabela de preços"
            value={order.priceTable.name}
          />
        ) : null}

        <InfoRow
          icon={Calendar}
          label="Criado em"
          value={formatSaleDateTime(order.createdAt)}
        />
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 13,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  rows: {
    gap: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
});
