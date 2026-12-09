import { ThemedText } from "@/components/atoms/ThemedText";
import { MiniMapThumb } from "@/components/molecules/MiniMapThumb";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { openGoogleMapsNavigation } from "@/lib/utils/open-navigation";
import { formatRelativeSaleDate } from "@pedidos/shared";
import { LinearGradient } from "expo-linear-gradient";
import { ChevronLeft, MapPin, Navigation } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  saleCustomerAddressLine,
  saleCustomerCity,
  saleCustomerCoordinates,
  saleCustomerName,
} from "./sale-detail-helpers";
import { SaleStageCard } from "./SaleStageCard";

/** Altura da área visível de mapa (o topo seguro é somado à parte). */
const MAP_HEIGHT = 380;

export type SaleMapHeroProps = {
  order: SellerOrderDetail;
  onBack: () => void;
  /** Sobrepor o acompanhamento no mapa (usado quando há timeline logística). */
  showStage?: boolean;
};

/**
 * Topo do detalhe inspirado em telas de acompanhamento de entrega: mapa da
 * localização do cliente como fundo, navegação flutuante e acompanhamento
 * sobreposto, no lugar do cabeçalho tradicional.
 */
export function SaleMapHero({
  order,
  onBack,
  showStage = true,
}: SaleMapHeroProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const coords = saleCustomerCoordinates(order.customer);
  if (!coords) return null;

  const customerName = saleCustomerName(order.customer);
  const address = saleCustomerAddressLine(order.customer);
  const city = saleCustomerCity(order.customer);
  const location = address ?? city ?? "Coordenadas cadastradas";
  const locationDetail = address && city ? city : null;
  const title =
    order.orderNumber != null
      ? `Pedido #${order.orderNumber}`
      : "Detalhe da venda";

  const openRoute = () => {
    void openGoogleMapsNavigation(
      coords.latitude,
      coords.longitude,
      customerName,
    ).catch(() => {
      /* silencioso — abrir o mapa não bloqueia o detalhe */
    });
  };

  return (
    <View
      style={[
        styles.hero,
        {
          height: MAP_HEIGHT + insets.top,
          backgroundColor: colors.surfaceMuted,
        },
      ]}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={openRoute}
        accessibilityRole="button"
        accessibilityLabel={`Abrir rota para ${customerName} no mapa`}
      >
        <MiniMapThumb
          key={`${coords.latitude},${coords.longitude}`}
          latitude={coords.latitude}
          longitude={coords.longitude}
          size={200}
          style={styles.map}
        />
      </Pressable>

      <LinearGradient
        pointerEvents="none"
        colors={[
          colorWithAlpha(colors.background, 0.86),
          colorWithAlpha(colors.background, 0),
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[styles.topScrim, { height: insets.top + 180 }]}
      />
      <LinearGradient
        pointerEvents="none"
        colors={[
          colorWithAlpha(colors.background, 0),
          colorWithAlpha(colors.background, 0.34),
        ]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.bottomScrim}
      />

      <View
        pointerEvents="box-none"
        style={[styles.content, { paddingTop: insets.top + 10 }]}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [
              styles.backBtn,
              {
                backgroundColor: colorWithAlpha(colors.background, 0.84),
                borderColor: colors.border,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Voltar"
          >
            <ChevronLeft color={colors.text} size={22} />
          </Pressable>

          <View
            style={[
              styles.titlePill,
              {
                backgroundColor: colorWithAlpha(colors.background, 0.84),
                borderColor: colors.border,
              },
            ]}
          >
            <ThemedText
              variant="bodySm"
              numberOfLines={1}
              style={{ fontWeight: "800" }}
            >
              {title}
            </ThemedText>
            <ThemedText variant="caption" muted numberOfLines={1}>
              {formatRelativeSaleDate(order.createdAt)}
            </ThemedText>
          </View>
        </View>

        {showStage ? (
          <View style={styles.stageWrap}>
            <SaleStageCard order={order} compact />
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={openRoute}
        style={({ pressed }) => [
          styles.locationPanel,
          {
            backgroundColor: colorWithAlpha(colors.card, 0.97),
            borderColor: colors.border,
            opacity: pressed ? 0.92 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Abrir rota para ${customerName} no mapa`}
        accessibilityHint="Abre o aplicativo de mapas com o trajeto até o cliente"
      >
        <View
          style={[
            styles.locationIcon,
            { backgroundColor: colorWithAlpha(colors.primary, 0.14) },
          ]}
        >
          <MapPin size={17} color={colors.primary} strokeWidth={2.4} />
        </View>

        <View style={styles.locationText}>
          <ThemedText variant="caption" muted numberOfLines={1}>
            Localização do cliente
          </ThemedText>
          <ThemedText
            variant="bodySm"
            numberOfLines={1}
            style={{ fontWeight: "800" }}
          >
            {location}
          </ThemedText>
          {locationDetail ? (
            <ThemedText variant="caption" muted numberOfLines={1}>
              {locationDetail}
            </ThemedText>
          ) : null}
        </View>

        <View style={[styles.routePill, { backgroundColor: colors.primary }]}>
          <Navigation
            size={13}
            color={colors.primaryForeground}
            strokeWidth={2.6}
          />
          <ThemedText
            variant="caption"
            style={{
              color: colors.primaryForeground,
              fontWeight: "800",
            }}
          >
            Rota
          </ThemedText>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    width: "100%",
    overflow: "hidden",
  },
  map: {
    width: "100%",
    height: "100%",
    borderRadius: 0,
  },
  topScrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  bottomScrim: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
  content: {
    ...StyleSheet.absoluteFillObject,
    paddingHorizontal: 16,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  titlePill: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  stageWrap: {
    marginTop: 10,
  },
  locationPanel: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 8,
  },
  locationIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  locationText: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  routePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 999,
    flexShrink: 0,
  },
});
