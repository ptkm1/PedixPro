import { moneyLabel } from "@/components/atoms/formatMoney";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { orderStatusBadgeLabel } from "@/lib/utils/order-status";
import { radiiPx } from "@pedidos/design-tokens";
import { CreditCard, Layers, Package } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import {
  saleIsCancelled,
  salePaymentName,
  saleStageTone,
  saleTotalUnits,
} from "./sale-detail-helpers";

function HeroChip({
  icon: Icon,
  label,
  accent,
}: {
  icon: typeof Package;
  label: string;
  accent?: boolean;
}) {
  const { colors } = useTheme();
  const color = accent ? colors.primary : colors.textSecondary;
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: accent
            ? colorWithAlpha(colors.primary, 0.1)
            : colors.surfaceMuted,
          borderColor: accent
            ? colorWithAlpha(colors.primary, 0.24)
            : colors.border,
        },
      ]}
    >
      <Icon size={12} color={color} strokeWidth={2.2} />
      <ThemedText
        variant="caption"
        numberOfLines={1}
        style={[styles.chipText, { color }]}
      >
        {label}
      </ThemedText>
    </View>
  );
}

export type SaleDetailHeroProps = {
  order: SellerOrderDetail;
  /** Ações principais (repetir, PDF) renderizadas dentro do card. */
  actions?: ReactNode;
};

/**
 * Resumo financeiro da venda: etapa, total, volumes e ações rápidas.
 * Padrão inspirado em detalhes de pedido de apps de referência (Shopify,
 * Amazon, iFood): status e valor primeiro, ações logo abaixo.
 */
export function SaleDetailHero({ order, actions }: SaleDetailHeroProps) {
  const { colors } = useTheme();
  const tone = saleStageTone(order, colors);
  const cancelled = saleIsCancelled(order);
  const total = Number(order.totalAmount) || 0;
  const units = saleTotalUnits(order);
  const itemCount = order.items.length;
  const paymentLabel = salePaymentName(order.paymentCondition);

  const totalColor = cancelled ? colors.textMuted : colors.text;

  return (
    <GlassSurface
      padded={false}
      radius={radiiPx["2xl"]}
      style={{ borderColor: tone.border }}
    >
      <View style={styles.row}>
        <View style={[styles.accent, { backgroundColor: tone.fg }]} />
        <View style={styles.body}>
          <View style={styles.topRow}>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: tone.bg, borderColor: tone.border },
              ]}
            >
              <View
                style={[styles.statusDot, { backgroundColor: tone.fg }]}
              />
              <ThemedText
                variant="caption"
                numberOfLines={1}
                style={[styles.statusText, { color: tone.fg }]}
              >
                {orderStatusBadgeLabel(order.status, order.situation)}
              </ThemedText>
            </View>

            {order.orderNumber != null ? (
              <View
                style={[
                  styles.orderPill,
                  {
                    backgroundColor: colorWithAlpha(colors.primary, 0.12),
                    borderColor: colorWithAlpha(colors.primary, 0.24),
                  },
                ]}
              >
                <ThemedText
                  variant="caption"
                  style={{
                    color: colors.primary,
                    fontWeight: "800",
                    fontSize: 11,
                  }}
                >
                  #{order.orderNumber}
                </ThemedText>
              </View>
            ) : null}
          </View>

          <View style={styles.totalBlock}>
            <ThemedText variant="caption" muted style={{ fontWeight: "600" }}>
              Total do pedido
            </ThemedText>
            <ThemedText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              style={[
                styles.total,
                {
                  color: totalColor,
                  textDecorationLine: cancelled ? "line-through" : undefined,
                },
              ]}
            >
              {moneyLabel(total)}
            </ThemedText>
          </View>

          <View style={styles.chips}>
            <HeroChip
              icon={Package}
              label={`${itemCount} ${itemCount === 1 ? "item" : "itens"}`}
            />
            <HeroChip
              icon={Layers}
              label={`${units} un.`}
            />
            {paymentLabel ? (
              <HeroChip icon={CreditCard} label={paymentLabel} accent />
            ) : null}
          </View>

          {actions ? (
            <View
              style={[
                styles.actionsWrap,
                { borderTopColor: colors.borderSubtle },
              ]}
            >
              {actions}
            </View>
          ) : null}
        </View>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  accent: {
    width: 4,
  },
  body: {
    flex: 1,
    minWidth: 0,
    padding: 16,
    gap: 12,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontWeight: "800",
    fontSize: 11,
    flexShrink: 1,
  },
  orderPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  totalBlock: {
    gap: 1,
  },
  total: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: "800",
    letterSpacing: -0.9,
    fontVariant: ["tabular-nums"],
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: "100%",
  },
  chipText: {
    fontWeight: "700",
    fontSize: 11,
    flexShrink: 1,
  },
  actionsWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    marginTop: 2,
  },
});
