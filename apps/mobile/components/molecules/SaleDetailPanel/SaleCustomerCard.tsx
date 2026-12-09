import { ThemedButton } from "@/components/atoms/ThemedButton";
import { ThemedText } from "@/components/atoms/ThemedText";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import {
  ChevronRight,
  MapPin,
  MessageCircle,
  Phone,
  UserRound,
} from "lucide-react-native";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import {
  saleCustomerAddressLine,
  saleCustomerCity,
  saleCustomerDocument,
  saleCustomerName,
  saleCustomerPhone,
  saleCustomerSubtitle,
} from "./sale-detail-helpers";

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function whatsappUrl(phoneRaw: string): string | null {
  const digits = phoneRaw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const withCountry = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${withCountry}`;
}

export type SaleCustomerCardProps = {
  order: SellerOrderDetail;
  onOpenCustomer?: () => void;
};

/**
 * Cartão do cliente com documento, cidade, endereço e contato rápido
 * (WhatsApp/telefone), no padrão de detalhes de pedido de delivery apps.
 */
export function SaleCustomerCard({
  order,
  onOpenCustomer,
}: SaleCustomerCardProps) {
  const { colors } = useTheme();
  const { customer } = order;
  if (!customer) return null;

  const name = saleCustomerName(customer);
  const subtitle = saleCustomerSubtitle(customer);
  const doc = saleCustomerDocument(customer);
  const city = saleCustomerCity(customer);
  const address = saleCustomerAddressLine(customer);
  const phone = customer.phone?.trim() || null;
  const phoneLabel = saleCustomerPhone(customer);
  const canOpenCustomer = Boolean(order.customerId && onOpenCustomer);
  const waUrl = phone ? whatsappUrl(phone) : null;

  return (
    <GlassSurface radius={radiiPx.xl} contentStyle={styles.card}>
      <View style={styles.head}>
        <View style={styles.headTitle}>
          <View
            style={[
              styles.headIcon,
              { backgroundColor: colorWithAlpha(colors.primary, 0.13) },
            ]}
          >
            <UserRound size={16} color={colors.primary} strokeWidth={2.3} />
          </View>
          <ThemedText variant="bodySm" style={{ fontWeight: "800" }}>
            Cliente
          </ThemedText>
        </View>

        {canOpenCustomer ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Abrir ficha de ${name}`}
            onPress={onOpenCustomer}
            style={({ pressed }) => [
              styles.linkBtn,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <ThemedText
              variant="caption"
              style={{ color: colors.primary, fontWeight: "800" }}
            >
              Ver ficha
            </ThemedText>
            <ChevronRight size={14} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.identity}>
        <View
          style={[
            styles.avatar,
            {
              backgroundColor: colorWithAlpha(colors.primary, 0.16),
              borderColor: colorWithAlpha(colors.primary, 0.3),
            },
          ]}
        >
          <ThemedText
            style={{
              color: colors.primary,
              fontWeight: "800",
              fontSize: 17,
            }}
          >
            {initials(name)}
          </ThemedText>
        </View>

        <View style={styles.identityText}>
          <ThemedText
            variant="body"
            numberOfLines={1}
            style={{ fontWeight: "700" }}
          >
            {name}
          </ThemedText>
          {subtitle ? (
            <ThemedText variant="caption" muted numberOfLines={1}>
              {subtitle}
            </ThemedText>
          ) : null}
          <View style={styles.metaRow}>
            {doc ? (
              <ThemedText variant="caption" muted numberOfLines={1}>
                {doc.label} {doc.value}
              </ThemedText>
            ) : null}
            {doc && city ? (
              <View
                style={[styles.dot, { backgroundColor: colors.textMuted }]}
              />
            ) : null}
            {city ? (
              <View style={styles.cityRow}>
                <MapPin size={11} color={colors.iconMuted} />
                <ThemedText variant="caption" muted numberOfLines={1}>
                  {city}
                </ThemedText>
              </View>
            ) : null}
          </View>
          {address ? (
            <ThemedText variant="caption" muted numberOfLines={1}>
              {address}
            </ThemedText>
          ) : null}
        </View>
      </View>

      {phone ? (
        <View style={styles.actions}>
          <ThemedButton
            variant="outline"
            size="sm"
            style={styles.actionBtn}
            onPress={() => {
              if (waUrl) {
                void Linking.openURL(waUrl).catch(() =>
                  Linking.openURL(`tel:${phone}`),
                );
              } else {
                void Linking.openURL(`tel:${phone}`);
              }
            }}
            accessibilityLabel={`Abrir WhatsApp de ${name}`}
          >
            <View style={styles.actionInner}>
              <MessageCircle size={15} color={colors.success} />
              <ThemedText
                variant="caption"
                style={{ color: colors.success, fontWeight: "700" }}
              >
                WhatsApp
              </ThemedText>
            </View>
          </ThemedButton>

          <ThemedButton
            variant="outline"
            size="sm"
            style={styles.actionBtn}
            onPress={() => void Linking.openURL(`tel:${phone}`)}
            accessibilityLabel={`Ligar para ${name}`}
          >
            <View style={styles.actionInner}>
              <Phone size={15} color={colors.primary} />
              <ThemedText
                variant="caption"
                style={{ color: colors.primary, fontWeight: "700" }}
              >
                {phoneLabel ?? "Ligar"}
              </ThemedText>
            </View>
          </ThemedButton>
        </View>
      ) : null}
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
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
  linkBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingVertical: 4,
    paddingLeft: 6,
  },
  identity: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  identityText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingTop: 1,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 1,
  },
  cityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    flexShrink: 1,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 2,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  actionBtn: {
    flex: 1,
  },
  actionInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
});
