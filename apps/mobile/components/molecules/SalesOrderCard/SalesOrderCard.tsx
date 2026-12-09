import { moneyLabel } from "@/components/atoms/formatMoney";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import type { EnrichedSaleItem } from "@/hooks/screens/useSalesScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { formatRelativeSaleDate } from "@pedidos/shared";
import { radiiPx } from "@pedidos/design-tokens";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  MapPin,
  MessageCircle,
  Package,
  RotateCcw,
  ShoppingBag,
  User,
} from "lucide-react-native";

export type SalesOrderCardProps = {
  item: EnrichedSaleItem;
  onPress: () => void;
  onPressRepeat: () => void;
  onPressPdf: () => void;
  pdfPending?: boolean;
  /** Exibe o vendedor responsável (staff). */
  showSeller?: boolean;
};

function whatsappUrl(phoneRaw: string): string | null {
  const digits = phoneRaw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}`;
}

function stageTone(
  item: EnrichedSaleItem,
  colors: ReturnType<typeof useTheme>["colors"],
): { bg: string; border: string; fg: string } {
  if (item.isCancelled || item.order.situation?.mapsToCancel) {
    return {
      bg: colorWithAlpha(colors.danger, 0.13),
      border: colorWithAlpha(colors.danger, 0.35),
      fg: colors.danger,
    };
  }
  if (item.isPending) {
    return {
      bg: colorWithAlpha(colors.warning, 0.14),
      border: colorWithAlpha(colors.warning, 0.35),
      fg: colors.warning,
    };
  }
  if (item.isDraft) {
    return {
      bg: colors.surfaceMuted,
      border: colors.border,
      fg: colors.textSecondary,
    };
  }
  switch (item.stageCode) {
    case "DELIVERED":
      return {
        bg: colorWithAlpha(colors.success, 0.14),
        border: colorWithAlpha(colors.success, 0.32),
        fg: colors.success,
      };
    case "PICKING":
    case "PACKED":
      return {
        bg: colorWithAlpha(colors.warning, 0.12),
        border: colorWithAlpha(colors.warning, 0.3),
        fg: colors.warning,
      };
    case "SENT":
    case "OPEN":
    default:
      return {
        bg: colorWithAlpha(colors.primary, 0.12),
        border: colorWithAlpha(colors.primary, 0.3),
        fg: colors.primary,
      };
  }
}

export function SalesOrderCard({
  item,
  onPress,
  onPressRepeat,
  onPressPdf,
  pdfPending = false,
  showSeller = false,
}: SalesOrderCardProps) {
  const { colors } = useTheme();
  const { order } = item;
  const tone = stageTone(item, colors);

  const codeLabel =
    order.orderNumber != null ? `#${order.orderNumber}` : "Pedido";

  const previewItems = order.items.slice(0, 2);
  const extraItems = order.items.length - previewItems.length;
  const productPreview =
    previewItems.length > 0
      ? `${previewItems
          .map((it) => `${it.quantity}× ${it.productName}`)
          .join(" · ")}${extraItems > 0 ? ` · +${extraItems}` : ""}`
      : null;

  const borderAccent = item.isCancelled
    ? colorWithAlpha(colors.danger, 0.38)
    : item.isPending
      ? colorWithAlpha(colors.warning, 0.4)
      : colors.glassBorder;

  const amountColor = item.isCancelled
    ? colors.textMuted
    : item.isConfirmed
      ? colors.success
      : colors.text;

  const handleWhatsApp = () => {
    if (!item.customerPhone) return;
    const url = whatsappUrl(item.customerPhone);
    if (url) {
      void Linking.openURL(url).catch(() =>
        Linking.openURL(`tel:${item.customerPhone}`),
      );
    } else {
      void Linking.openURL(`tel:${item.customerPhone}`);
    }
  };

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [{ opacity: pressed ? 0.94 : 1 }]}
    >
      <GlassSurface
        padded={false}
        radius={radiiPx.xl}
        style={{ borderColor: borderAccent }}
      >
        <View style={styles.container}>
          {/* Topo: identificação + cliente + total */}
          <View style={styles.topRow}>
            <View
              style={[
                styles.orderIcon,
                {
                  backgroundColor: colorWithAlpha(tone.fg, 0.13),
                  borderColor: colorWithAlpha(tone.fg, 0.28),
                },
              ]}
            >
              <ShoppingBag size={19} color={tone.fg} strokeWidth={2.2} />
            </View>

            <View style={styles.identityCol}>
              <View style={styles.titleLine}>
                <View
                  style={[
                    styles.codePill,
                    { backgroundColor: colorWithAlpha(colors.primary, 0.14) },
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
                    {codeLabel}
                  </ThemedText>
                </View>
                <ThemedText
                  variant="body"
                  numberOfLines={1}
                  style={styles.customerName}
                >
                  {item.customerLabel}
                </ThemedText>
              </View>

              {item.customerSubtitle ? (
                <ThemedText
                  variant="caption"
                  muted
                  numberOfLines={1}
                  style={styles.subtitle}
                >
                  {item.customerSubtitle}
                </ThemedText>
              ) : null}

              <View style={styles.metaRow}>
                <Clock size={11} color={colors.iconMuted} />
                <ThemedText variant="caption" muted numberOfLines={1}>
                  {formatRelativeSaleDate(order.createdAt)}
                </ThemedText>
                {item.cityLabel ? (
                  <>
                    <View
                      style={[
                        styles.metaDot,
                        { backgroundColor: colors.borderSubtle },
                      ]}
                    />
                    <MapPin size={11} color={colors.iconMuted} />
                    <ThemedText
                      variant="caption"
                      muted
                      numberOfLines={1}
                      style={styles.cityText}
                    >
                      {item.cityLabel}
                    </ThemedText>
                  </>
                ) : null}
              </View>
            </View>

            <View style={styles.amountCol}>
              <ThemedText
                variant="body"
                numberOfLines={1}
                style={[
                  styles.amount,
                  {
                    color: amountColor,
                    textDecorationLine: item.isCancelled
                      ? "line-through"
                      : undefined,
                  },
                ]}
              >
                {moneyLabel(item.total)}
              </ThemedText>
              <ChevronRight size={16} color={colors.iconMuted} />
            </View>
          </View>

          {/* Resumo de itens */}
          {productPreview ? (
            <View style={styles.productRow}>
              <Package size={12} color={colors.iconMuted} />
              <ThemedText
                variant="caption"
                muted
                numberOfLines={1}
                style={styles.productText}
              >
                {productPreview}
              </ThemedText>
            </View>
          ) : null}

          {/* Badges: etapa, pagamento, vendedor e volumes */}
          <View style={styles.badgesWrap}>
            <View
              style={[
                styles.badge,
                { backgroundColor: tone.bg, borderColor: tone.border },
              ]}
            >
              <View
                style={[styles.stageDot, { backgroundColor: tone.fg }]}
              />
              <ThemedText
                variant="caption"
                numberOfLines={1}
                style={[styles.badgeTxt, { color: tone.fg }]}
              >
                {item.stageLabel}
              </ThemedText>
            </View>

            {item.paymentLabel ? (
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <CreditCard size={11} color={colors.textSecondary} />
                <ThemedText
                  variant="caption"
                  numberOfLines={1}
                  style={[
                    styles.badgeTxt,
                    { color: colors.textSecondary },
                  ]}
                >
                  {item.paymentLabel}
                </ThemedText>
              </View>
            ) : null}

            {showSeller && item.sellerName ? (
              <View
                style={[
                  styles.badge,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <User size={11} color={colors.textSecondary} />
                <ThemedText
                  variant="caption"
                  numberOfLines={1}
                  style={[
                    styles.badgeTxt,
                    { color: colors.textSecondary },
                  ]}
                >
                  {item.sellerName}
                </ThemedText>
              </View>
            ) : null}

            <View
              style={[
                styles.badge,
                {
                  backgroundColor: colorWithAlpha(colors.primary, 0.1),
                  borderColor: colorWithAlpha(colors.primary, 0.22),
                },
              ]}
            >
              <Package size={11} color={colors.primary} />
              <ThemedText
                variant="caption"
                numberOfLines={1}
                style={[styles.badgeTxt, { color: colors.primary }]}
              >
                {item.itemCount} un. · {item.lineCount}{" "}
                {item.lineCount === 1 ? "item" : "itens"}
              </ThemedText>
            </View>
          </View>

          {/* Ações rápidas */}
          <View
            style={[styles.actionsBar, { borderTopColor: colors.borderSubtle }]}
          >
            <View style={styles.secondaryActions}>
              {item.customerPhone ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`WhatsApp para ${item.customerLabel}`}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleWhatsApp();
                  }}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <MessageCircle size={15} color={colors.success} />
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Baixar PDF do pedido ${codeLabel}`}
                disabled={pdfPending}
                onPress={(e) => {
                  e.stopPropagation();
                  onPressPdf();
                }}
                style={({ pressed }) => [
                  styles.iconBtn,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    opacity: pdfPending ? 0.6 : pressed ? 0.75 : 1,
                  },
                ]}
              >
                {pdfPending ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <FileText size={15} color={colors.primary} />
                )}
              </Pressable>
            </View>

            {item.canRepeat ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Repetir venda de ${item.customerLabel}`}
                onPress={(e) => {
                  e.stopPropagation();
                  onPressRepeat();
                }}
                style={({ pressed }) => [
                  styles.repeatBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <RotateCcw
                  size={14}
                  color={colors.primaryForeground}
                  strokeWidth={2.4}
                />
                <ThemedText
                  variant="caption"
                  style={{
                    color: colors.primaryForeground,
                    fontWeight: "800",
                    fontSize: 12,
                  }}
                >
                  Repetir
                </ThemedText>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Abrir pedido ${codeLabel}`}
                onPress={(e) => {
                  e.stopPropagation();
                  onPress();
                }}
                style={({ pressed }) => [
                  styles.openBtn,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.surfaceMuted,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <ThemedText
                  variant="caption"
                  style={{
                    color: colors.textSecondary,
                    fontWeight: "700",
                    fontSize: 12,
                  }}
                >
                  Detalhes
                </ThemedText>
                <ChevronRight size={14} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>
      </GlassSurface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },
  orderIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  identityCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  codePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  customerName: {
    flex: 1,
    fontWeight: "700",
    fontSize: 15,
  },
  subtitle: {
    fontSize: 11,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
    minWidth: 0,
  },
  metaDot: {
    width: 3,
    height: 3,
    borderRadius: 2,
    marginHorizontal: 2,
  },
  cityText: {
    flexShrink: 1,
  },
  amountCol: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 3,
    paddingTop: 2,
    flexShrink: 0,
  },
  amount: {
    fontWeight: "800",
    fontSize: 16,
    fontVariant: ["tabular-nums"],
    letterSpacing: -0.2,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingLeft: 2,
  },
  productText: {
    flex: 1,
    fontSize: 11,
  },
  badgesWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: "100%",
  },
  stageDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeTxt: {
    fontSize: 11,
    fontWeight: "700",
    flexShrink: 1,
  },
  actionsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 10,
    marginTop: 1,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  secondaryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  repeatBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  openBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
});
