import { fmtMoney } from "@/components/atoms/formatMoney";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import {
  customerCoordinates,
  type EnrichedCustomerItem,
} from "@/hooks/screens/useCustomersScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { openGoogleMapsNavigation } from "@/lib/utils/open-navigation";
import { radiiPx } from "@pedidos/design-tokens";
import {
  formatCnpjMask,
  formatCpfMask,
  formatCustomerCode,
  isFieldNotApplicable,
} from "@pedidos/shared";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShoppingCart,
  Tag,
  User,
} from "lucide-react-native";
import { Linking, Pressable, StyleSheet, View } from "react-native";

export type CustomerPortfolioCardProps = {
  item: EnrichedCustomerItem;
  onPress: () => void;
  onPressSale: () => void;
  onPressCredit: () => void;
};

function initialsFromName(name: string): string {
  const parts = name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

function formatDocumentShort(c: EnrichedCustomerItem["customer"]): {
  type: "CNPJ" | "CPF" | null;
  formatted: string | null;
} {
  if (c.cnpj?.trim()) {
    return { type: "CNPJ", formatted: formatCnpjMask(c.cnpj) };
  }
  if (c.cpf?.trim()) {
    return { type: "CPF", formatted: formatCpfMask(c.cpf) };
  }
  return { type: null, formatted: null };
}

function formatLocationLine(c: EnrichedCustomerItem["customer"]): string | null {
  const cityUf = [c.city?.trim(), c.state?.trim().toUpperCase()]
    .filter(Boolean)
    .join("/");
  const neighborhood = c.neighborhood?.trim();
  const street = [c.street?.trim(), c.number?.trim()]
    .filter(Boolean)
    .join(", ");

  if (cityUf && neighborhood) return `${neighborhood} · ${cityUf}`;
  if (cityUf && street) return `${street} · ${cityUf}`;
  if (cityUf) return cityUf;
  if (street) return street;
  return null;
}

function cleanBuyerName(raw?: string | null): string | null {
  if (!raw?.trim()) return null;
  if (isFieldNotApplicable(raw)) return null;
  return raw.trim();
}

function whatsappUrl(phoneRaw: string): string | null {
  const digits = phoneRaw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}`;
}

function formatLastPurchaseLabel(
  daysSinceLastOrder: number | null,
  lastOrderAmount: number | null,
): string {
  if (daysSinceLastOrder == null) return "Sem compras registradas";
  const dayLabel =
    daysSinceLastOrder === 0
      ? "Hoje"
      : daysSinceLastOrder === 1
        ? "Ontem"
        : `Há ${daysSinceLastOrder}d`;
  if (lastOrderAmount != null && lastOrderAmount > 0) {
    return `Últ. compra: ${dayLabel} · R$ ${fmtMoney(lastOrderAmount)}`;
  }
  return `Últ. compra: ${dayLabel}`;
}

export function CustomerPortfolioCard({
  item,
  onPress,
  onPressSale,
  onPressCredit,
}: CustomerPortfolioCardProps) {
  const { colors, isDark } = useTheme();
  const { customer, sales, hasGps } = item;

  const isPending = customer.approvalStatus === "PENDING";
  const isRejected = customer.approvalStatus === "REJECTED";
  const isInactive = customer.status === "INACTIVE";
  const canSell = !isPending && !isRejected;

  const creditBlocked = Boolean(customer.creditBlocked);
  const creditOverdue =
    creditBlocked ||
    customer.creditSituation === "OVERDUE" ||
    (customer.creditOverdueAmount != null && customer.creditOverdueAmount > 0);
  const creditOpen =
    !creditOverdue &&
    (customer.creditSituation === "OPEN" ||
      (customer.creditOpenAmount != null && customer.creditOpenAmount > 0));

  const codeLabel =
    customer.code != null ? `#${formatCustomerCode(customer)}` : null;
  const doc = formatDocumentShort(customer);
  const locationLine = formatLocationLine(customer);
  const buyer = cleanBuyerName(customer.buyerName);
  const regionName = customer.region?.name?.trim() || null;
  const coords = customerCoordinates(customer);
  const specialPricesCount = Array.isArray(
    (customer as { specialPrices?: unknown[] }).specialPrices,
  )
    ? ((customer as { specialPrices?: unknown[] }).specialPrices?.length ?? 0)
    : 0;

  const subtitleName =
    customer.legalName?.trim() &&
    customer.legalName.trim().toLowerCase() !==
      customer.name.trim().toLowerCase()
      ? customer.legalName.trim()
      : customer.tradeName?.trim() &&
          customer.tradeName.trim().toLowerCase() !==
            customer.name.trim().toLowerCase()
        ? customer.tradeName.trim()
        : null;

  const borderAccent = isRejected
    ? colorWithAlpha(colors.danger, 0.45)
    : creditOverdue
      ? colorWithAlpha(colors.danger, 0.42)
      : isPending
        ? colorWithAlpha(colors.warning, 0.45)
        : colors.glassBorder;

  const avatarTone = creditOverdue
    ? {
        bg: colorWithAlpha(colors.danger, 0.16),
        fg: colors.danger,
        border: colorWithAlpha(colors.danger, 0.35),
      }
    : sales.abcCurve === "A"
      ? {
          bg: colorWithAlpha(colors.primary, 0.2),
          fg: colors.primary,
          border: colorWithAlpha(colors.primary, 0.4),
        }
      : {
          bg: colorWithAlpha(colors.primary, 0.12),
          fg: colors.primary,
          border: colorWithAlpha(colors.primary, 0.22),
        };

  const handleCall = () => {
    if (!customer.phone?.trim()) return;
    void Linking.openURL(`tel:${customer.phone.trim()}`);
  };

  const handleWhatsApp = () => {
    if (!customer.phone?.trim()) return;
    const url = whatsappUrl(customer.phone);
    if (!url) {
      handleCall();
      return;
    }
    void Linking.openURL(url).catch(() => handleCall());
  };

  const handleMaps = () => {
    if (!coords) return;
    void openGoogleMapsNavigation(
      coords.latitude,
      coords.longitude,
      customer.name,
    );
  };

  const staleSale =
    sales.daysSinceLastOrder != null && sales.daysSinceLastOrder > 30;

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
          {/* Topo: Avatar + Identificação Principal + Curva ABC / Código */}
          <View style={styles.topRow}>
            <View
              style={[
                styles.avatar,
                {
                  backgroundColor: avatarTone.bg,
                  borderColor: avatarTone.border,
                },
              ]}
            >
              <ThemedText
                variant="titleSm"
                style={{ color: avatarTone.fg, fontWeight: "800" }}
              >
                {initialsFromName(customer.name)}
              </ThemedText>
              {sales.abcCurve ? (
                <View
                  style={[
                    styles.abcPip,
                    {
                      backgroundColor:
                        sales.abcCurve === "A"
                          ? colors.primary
                          : colors.surface,
                      borderColor: colors.primary,
                    },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    style={{
                      fontSize: 9,
                      lineHeight: 11,
                      fontWeight: "800",
                      color:
                        sales.abcCurve === "A"
                          ? colors.primaryForeground
                          : colors.primary,
                    }}
                  >
                    {sales.abcCurve}
                  </ThemedText>
                </View>
              ) : null}
            </View>

            <View style={styles.identityCol}>
              <View style={styles.titleLine}>
                {codeLabel ? (
                  <View
                    style={[
                      styles.codePill,
                      {
                        backgroundColor: colorWithAlpha(colors.primary, 0.14),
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
                      {codeLabel}
                    </ThemedText>
                  </View>
                ) : null}
                <ThemedText
                  variant="body"
                  numberOfLines={1}
                  style={styles.customerName}
                >
                  {customer.name}
                </ThemedText>
              </View>

              {subtitleName ? (
                <ThemedText
                  variant="caption"
                  muted
                  numberOfLines={1}
                  style={styles.subtitleName}
                >
                  {subtitleName}
                </ThemedText>
              ) : null}

              <View style={styles.docMetaRow}>
                {doc.formatted ? (
                  <View style={styles.inlineMeta}>
                    <Building2 size={12} color={colors.iconMuted} />
                    <ThemedText
                      variant="caption"
                      muted
                      numberOfLines={1}
                      style={styles.monoDoc}
                    >
                      {doc.type}: {doc.formatted}
                    </ThemedText>
                  </View>
                ) : null}
                {buyer ? (
                  <View style={styles.inlineMeta}>
                    <User size={12} color={colors.iconMuted} />
                    <ThemedText variant="caption" muted numberOfLines={1}>
                      {buyer}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            </View>

            <ChevronRight color={colors.iconMuted} size={18} />
          </View>

          {/* Linha de Endereço + Região + GPS */}
          {locationLine || regionName || hasGps ? (
            <View style={styles.locationRow}>
              <MapPin
                size={13}
                color={hasGps ? colors.primary : colors.iconMuted}
              />
              <ThemedText
                variant="caption"
                muted
                numberOfLines={1}
                style={{ flex: 1 }}
              >
                {locationLine ?? "Endereço cadastrado"}
                {regionName ? ` · ${regionName}` : ""}
              </ThemedText>
              {hasGps ? (
                <View
                  style={[
                    styles.gpsMiniTag,
                    { backgroundColor: colorWithAlpha(colors.primary, 0.12) },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    style={{
                      color: colors.primary,
                      fontSize: 10,
                      fontWeight: "700",
                    }}
                  >
                    GPS
                  </ThemedText>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Badges de Status, Crédito, Preços Especiais e Última Compra */}
          <View style={styles.badgesWrap}>
            {/* Status de Validação ou Situação Comercial */}
            {isPending ? (
              <View
                style={[
                  styles.statusChip,
                  {
                    backgroundColor: colorWithAlpha(colors.warning, 0.15),
                    borderColor: colorWithAlpha(colors.warning, 0.38),
                  },
                ]}
              >
                <Clock size={11} color={colors.warning} />
                <ThemedText
                  variant="caption"
                  style={[styles.chipTxt, { color: colors.warning }]}
                >
                  Aguardando validação
                </ThemedText>
              </View>
            ) : isRejected ? (
              <View
                style={[
                  styles.statusChip,
                  {
                    backgroundColor: colorWithAlpha(colors.danger, 0.14),
                    borderColor: colorWithAlpha(colors.danger, 0.38),
                  },
                ]}
              >
                <AlertTriangle size={11} color={colors.danger} />
                <ThemedText
                  variant="caption"
                  style={[styles.chipTxt, { color: colors.danger }]}
                >
                  Cadastro rejeitado
                </ThemedText>
              </View>
            ) : isInactive ? (
              <View
                style={[
                  styles.statusChip,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                  },
                ]}
              >
                <ThemedText
                  variant="caption"
                  style={[styles.chipTxt, { color: colors.textSecondary }]}
                >
                  Inativo
                </ThemedText>
              </View>
            ) : null}

            {/* Situação de Crédito */}
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                onPressCredit();
              }}
              style={[
                styles.statusChip,
                creditOverdue
                  ? {
                      backgroundColor: colorWithAlpha(colors.danger, 0.14),
                      borderColor: colorWithAlpha(colors.danger, 0.38),
                    }
                  : creditOpen
                    ? {
                        backgroundColor: colorWithAlpha(colors.warning, 0.14),
                        borderColor: colorWithAlpha(colors.warning, 0.35),
                      }
                    : {
                        backgroundColor: colorWithAlpha(colors.success, 0.12),
                        borderColor: colorWithAlpha(colors.success, 0.3),
                      },
              ]}
            >
              {creditOverdue ? (
                <AlertTriangle size={11} color={colors.danger} />
              ) : creditOpen ? (
                <CreditCard size={11} color={colors.warning} />
              ) : (
                <CheckCircle2 size={11} color={colors.success} />
              )}
              <ThemedText
                variant="caption"
                style={[
                  styles.chipTxt,
                  {
                    color: creditOverdue
                      ? colors.danger
                      : creditOpen
                        ? colors.warning
                        : colors.success,
                  },
                ]}
              >
                {creditBlocked
                  ? "Crédito bloqueado"
                  : creditOverdue
                    ? customer.creditOverdueAmount
                      ? `Vencido R$ ${fmtMoney(customer.creditOverdueAmount)}`
                      : "Inadimplente"
                    : creditOpen
                      ? `Aberto R$ ${fmtMoney(customer.creditOpenAmount ?? 0)}`
                      : "Crédito em dia"}
              </ThemedText>
            </Pressable>

            {/* Preço especial se houver */}
            {specialPricesCount > 0 ? (
              <View
                style={[
                  styles.statusChip,
                  {
                    backgroundColor: colorWithAlpha(colors.primary, 0.12),
                    borderColor: colorWithAlpha(colors.primary, 0.28),
                  },
                ]}
              >
                <Tag size={11} color={colors.primary} />
                <ThemedText
                  variant="caption"
                  style={[styles.chipTxt, { color: colors.primary }]}
                >
                  {specialPricesCount} preço{specialPricesCount > 1 ? "s" : ""}{" "}
                  esp.
                </ThemedText>
              </View>
            ) : null}

            {/* Indicador de Última Compra */}
            <View
              style={[
                styles.statusChip,
                staleSale
                  ? {
                      backgroundColor: colorWithAlpha(colors.warning, 0.1),
                      borderColor: colorWithAlpha(colors.warning, 0.25),
                    }
                  : {
                      backgroundColor: isDark
                        ? "rgba(255,255,255,0.04)"
                        : "rgba(15,23,42,0.04)",
                      borderColor: colors.borderSubtle,
                    },
              ]}
            >
              <Clock
                size={11}
                color={staleSale ? colors.warning : colors.iconMuted}
              />
              <ThemedText
                variant="caption"
                style={[
                  styles.chipTxt,
                  {
                    color: staleSale ? colors.warning : colors.textSecondary,
                  },
                ]}
              >
                {formatLastPurchaseLabel(
                  sales.daysSinceLastOrder,
                  sales.lastOrderAmount,
                )}
              </ThemedText>
            </View>
          </View>

          {/* Barra de Ações Rápidas */}
          <View
            style={[
              styles.actionsBar,
              { borderTopColor: colors.borderSubtle },
            ]}
          >
            <View style={styles.secondaryActions}>
              {customer.phone?.trim() ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`WhatsApp para ${customer.name}`}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleWhatsApp();
                    }}
                    style={({ pressed }) => [
                      styles.iconActionBtn,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <MessageCircle size={15} color={colors.success} />
                    <ThemedText
                      variant="caption"
                      style={styles.secondaryActionTxt}
                    >
                      WhatsApp
                    </ThemedText>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Ligar para ${customer.name}`}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleCall();
                    }}
                    style={({ pressed }) => [
                      styles.iconOnlyBtn,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        opacity: pressed ? 0.75 : 1,
                      },
                    ]}
                  >
                    <Phone size={15} color={colors.textSecondary} />
                  </Pressable>
                </>
              ) : null}

              {coords ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Navegar até ${customer.name}`}
                  onPress={(e) => {
                    e.stopPropagation();
                    handleMaps();
                  }}
                  style={({ pressed }) => [
                    styles.iconActionBtn,
                    {
                      backgroundColor: colors.surfaceMuted,
                      borderColor: colors.border,
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Navigation size={14} color={colors.primary} />
                  <ThemedText
                    variant="caption"
                    style={styles.secondaryActionTxt}
                  >
                    Rota
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>

            {canSell ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Fazer pedido para ${customer.name}`}
                onPress={(e) => {
                  e.stopPropagation();
                  onPressSale();
                }}
                style={({ pressed }) => [
                  styles.sellBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <ShoppingCart size={14} color={colors.primaryForeground} />
                <ThemedText
                  variant="caption"
                  style={{
                    color: colors.primaryForeground,
                    fontWeight: "800",
                    fontSize: 12,
                  }}
                >
                  Vender
                </ThemedText>
              </Pressable>
            ) : null}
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
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radiiPx.md,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  abcPip: {
    position: "absolute",
    bottom: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  identityCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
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
  subtitleName: {
    fontSize: 12,
  },
  docMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    marginTop: 2,
  },
  inlineMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  monoDoc: {
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 2,
  },
  gpsMiniTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  badgesWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipTxt: {
    fontSize: 11,
    fontWeight: "700",
  },
  actionsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 10,
    marginTop: 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  secondaryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    flexWrap: "wrap",
  },
  iconActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  iconOnlyBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryActionTxt: {
    fontSize: 11,
    fontWeight: "600",
  },
  sellBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
});
