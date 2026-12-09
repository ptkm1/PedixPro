import { moneyLabel } from "@/components/atoms/formatMoney";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import { Package } from "lucide-react-native";
import { Image, StyleSheet, View } from "react-native";
import { saleTotalUnits } from "./sale-detail-helpers";

export type SaleItemsCardProps = {
  order: SellerOrderDetail;
};

/**
 * Itens do pedido com miniatura, quantidade, preço unitário e subtotal.
 * Mantém o padrão que já funcionava na tela antiga, com hierarquia mais clara.
 */
export function SaleItemsCard({ order }: SaleItemsCardProps) {
  const { colors } = useTheme();
  const units = saleTotalUnits(order);
  const total = Number(order.totalAmount) || 0;

  return (
    <GlassSurface padded={false} radius={radiiPx.xl}>
      <View style={styles.card}>
        <View style={styles.head}>
          <View style={styles.headTitle}>
            <View
              style={[
                styles.headIcon,
                { backgroundColor: colorWithAlpha(colors.primary, 0.13) },
              ]}
            >
              <Package size={16} color={colors.primary} strokeWidth={2.3} />
            </View>
            <ThemedText variant="bodySm" style={{ fontWeight: "800" }}>
              Itens do pedido
            </ThemedText>
          </View>
          <View
            style={[
              styles.countPill,
              { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
            ]}
          >
            <ThemedText
              variant="caption"
              style={{
                color: colors.textSecondary,
                fontWeight: "700",
                fontSize: 10,
              }}
            >
              {order.items.length}{" "}
              {order.items.length === 1 ? "item" : "itens"} · {units} un.
            </ThemedText>
          </View>
        </View>

        {order.items.length === 0 ? (
          <View style={styles.empty}>
            <ThemedText variant="caption" muted>
              Nenhum item registrado neste pedido.
            </ThemedText>
          </View>
        ) : (
          <View>
            {order.items.map((item, index) => {
              const unit = Number(item.unitPrice) || 0;
              const subtotal = unit * item.quantity;
              const thumbUri = item.product?.imageUrl?.trim() || null;
              return (
                <View
                  key={item.id || `${item.productId}-${index}`}
                  style={[
                    styles.line,
                    index < order.items.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.thumbWrap}>
                    {thumbUri ? (
                      <Image
                        source={{ uri: thumbUri }}
                        style={styles.thumb}
                        resizeMode="cover"
                        accessibilityIgnoresInvertColors
                      />
                    ) : (
                      <View
                        style={[
                          styles.thumbPlaceholder,
                          {
                            backgroundColor: colorWithAlpha(
                              colors.primary,
                              0.1,
                            ),
                          },
                        ]}
                      >
                        <Package
                          size={20}
                          color={colors.primary}
                          strokeWidth={2}
                        />
                      </View>
                    )}
                    <View
                      style={[
                        styles.qtyBadge,
                        { backgroundColor: colors.primary },
                      ]}
                    >
                      <ThemedText
                        style={{
                          color: colors.primaryForeground,
                          fontSize: 10,
                          fontWeight: "800",
                        }}
                      >
                        {item.quantity}×
                      </ThemedText>
                    </View>
                  </View>

                  <View style={styles.lineBody}>
                    <ThemedText
                      variant="bodySm"
                      numberOfLines={2}
                      style={{ fontWeight: "700", lineHeight: 18 }}
                    >
                      {item.productName}
                    </ThemedText>
                    <ThemedText
                      variant="caption"
                      muted
                      numberOfLines={1}
                      style={{ marginTop: 1 }}
                    >
                      {moneyLabel(unit)} / un.
                      {item.priceOriginLabel
                        ? ` · ${item.priceOriginLabel}`
                        : ""}
                    </ThemedText>
                  </View>

                  <ThemedText
                    variant="bodySm"
                    numberOfLines={1}
                    style={styles.lineTotal}
                  >
                    {moneyLabel(subtotal)}
                  </ThemedText>
                </View>
              );
            })}
          </View>
        )}

        <View
          style={[
            styles.footer,
            {
              borderTopColor: colors.borderSubtle,
              backgroundColor: colors.surfaceMuted,
            },
          ]}
        >
          <ThemedText variant="bodySm" style={{ fontWeight: "700" }}>
            Total do pedido
          </ThemedText>
          <ThemedText
            numberOfLines={1}
            style={[styles.total, { color: colors.text }]}
          >
            {moneyLabel(total)}
          </ThemedText>
        </View>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingTop: 14,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  headTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  headIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  empty: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  thumbWrap: {
    width: 52,
    height: 52,
    borderRadius: 12,
    overflow: "hidden",
    position: "relative",
    flexShrink: 0,
  },
  thumb: {
    width: "100%",
    height: "100%",
  },
  thumbPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBadge: {
    position: "absolute",
    right: 3,
    bottom: 3,
    minWidth: 22,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 7,
    alignItems: "center",
  },
  lineBody: {
    flex: 1,
    minWidth: 0,
  },
  lineTotal: {
    fontWeight: "800",
    fontSize: 14,
    flexShrink: 0,
    fontVariant: ["tabular-nums"],
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 2,
  },
  total: {
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.3,
    fontVariant: ["tabular-nums"],
  },
});
