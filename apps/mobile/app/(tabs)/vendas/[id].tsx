import { ThemedButton } from "@/components/atoms/ThemedButton";
import { ThemedText } from "@/components/atoms/ThemedText";
import { MobileHeader, MobileScreen, SafeScreen } from "@/components/layout";
import {
  SaleDetailPanel,
  SaleMapHero,
  SaleStageCard,
} from "@/components/molecules/SaleDetailPanel";
import {
  saleCustomerCoordinates,
  saleStageStepIndex,
} from "@/components/molecules/SaleDetailPanel/sale-detail-helpers";
import { useSaleDetailScreen } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { formatRelativeSaleDate } from "@pedidos/shared";
import { useRouter } from "expo-router";
import { AlertCircle, FileText, RotateCcw } from "lucide-react-native";
import {
  ActivityIndicator,
  StyleSheet,
  View,
} from "react-native";

/** Mapa em tela cheia: a tela não aplica o inset superior. */
const MAP_SAFE_EDGES = ["left", "right"] as const;

export default function SaleDetailScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const {
    order,
    isLoading,
    isRefetching,
    isError,
    error,
    refetch,
    pdfPending,
    pdfErr,
    shareOrderPdf,
    canRepeatSale,
    repeatThisSale,
  } = useSaleDetailScreen();

  const headerTitle =
    order?.orderNumber != null
      ? `Pedido #${order.orderNumber}`
      : "Detalhe da venda";
  const headerSubtitle = order
    ? formatRelativeSaleDate(order.createdAt)
    : undefined;

  const hasMap = Boolean(order && saleCustomerCoordinates(order.customer));
  const stageIsTimeline = order ? saleStageStepIndex(order) >= 0 : false;

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/vendas");
  };

  const actions = (
    <View style={styles.actions}>
      <View style={styles.actionsRow}>
        {canRepeatSale ? (
          <ThemedButton
            onPress={repeatThisSale}
            style={styles.actionBtn}
            accessibilityLabel="Repetir esta venda"
          >
            <View style={styles.actionInner}>
              <RotateCcw
                size={16}
                color={colors.primaryForeground}
                strokeWidth={2.4}
              />
              <ThemedText
                variant="bodySm"
                style={{
                  color: colors.primaryForeground,
                  fontWeight: "700",
                }}
              >
                Repetir venda
              </ThemedText>
            </View>
          </ThemedButton>
        ) : null}

        <ThemedButton
          variant={canRepeatSale ? "outline" : "primary"}
          onPress={() => void shareOrderPdf()}
          disabled={pdfPending}
          style={styles.actionBtn}
          accessibilityLabel="Baixar ou compartilhar PDF do pedido"
        >
          <View style={styles.actionInner}>
            {pdfPending ? (
              <ActivityIndicator
                size="small"
                color={
                  canRepeatSale
                    ? colors.primary
                    : colors.primaryForeground
                }
              />
            ) : (
              <FileText
                size={16}
                color={
                  canRepeatSale
                    ? colors.primary
                    : colors.primaryForeground
                }
                strokeWidth={2.4}
              />
            )}
            <ThemedText
              variant="bodySm"
              style={{
                color: canRepeatSale
                  ? colors.primary
                  : colors.primaryForeground,
                fontWeight: "700",
              }}
            >
              {pdfPending ? "Gerando…" : "PDF"}
            </ThemedText>
          </View>
        </ThemedButton>
      </View>

      {pdfErr ? (
        <ThemedText variant="caption" style={{ color: colors.danger }}>
          {pdfErr}
        </ThemedText>
      ) : null}
    </View>
  );

  const detailCards = order ? (
    <>
      {!hasMap || !stageIsTimeline ? <SaleStageCard order={order} /> : null}
      <SaleDetailPanel
        order={order}
        actions={actions}
        showStage={false}
        onOpenCustomer={
          order.customerId
            ? () => router.push(`/customer/${order.customerId}`)
            : undefined
        }
      />
    </>
  ) : null;

  return (
    <SafeScreen
      variant="tab"
      edges={hasMap ? MAP_SAFE_EDGES : undefined}
    >
      {!hasMap ? (
        <MobileHeader
          title={headerTitle}
          subtitle={headerSubtitle}
          showBack
        />
      ) : null}

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
          <ThemedText variant="caption" muted style={{ marginTop: 10 }}>
            Carregando pedido…
          </ThemedText>
        </View>
      ) : !order ? (
        <View style={styles.centered}>
          <View
            style={[
              styles.errorIcon,
              { backgroundColor: colorWithAlpha(colors.danger, 0.12) },
            ]}
          >
            <AlertCircle size={26} color={colors.danger} />
          </View>
          <ThemedText
            variant="bodySm"
            style={{ fontWeight: "700", textAlign: "center" }}
          >
            Não foi possível carregar este pedido
          </ThemedText>
          <ThemedText
            variant="caption"
            muted
            style={{ textAlign: "center", marginTop: 4 }}
          >
            {isError && error instanceof Error
              ? error.message
              : "Verifique a conexão e tente novamente."}
          </ThemedText>
          <ThemedButton
            variant="outline"
            onPress={() => void refetch()}
            style={{ marginTop: 12, minWidth: 180 }}
          >
            Tentar novamente
          </ThemedButton>
        </View>
      ) : hasMap ? (
        <MobileScreen
          scroll
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.mapContent}
        >
          <SaleMapHero
            order={order}
            onBack={goBack}
            showStage={stageIsTimeline}
          />
          <View style={styles.mapBody}>{detailCards}</View>
        </MobileScreen>
      ) : (
        <MobileScreen
          scroll
          refreshing={isRefetching}
          onRefresh={() => void refetch()}
          contentContainerStyle={styles.content}
        >
          {detailCards}
        </MobileScreen>
      )}
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  errorIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  content: {
    gap: 12,
    paddingTop: 14,
  },
  mapContent: {
    gap: 12,
    paddingTop: 0,
    paddingHorizontal: 0,
  },
  mapBody: {
    gap: 12,
    paddingHorizontal: 16,
  },
  actions: {
    gap: 8,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    minHeight: 46,
  },
  actionInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
});
