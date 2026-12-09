import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import type { SellerOrderDetail } from "@/hooks/screens/useSaleDetailScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import {
  Check,
  FilePenLine,
  Route,
  ShieldAlert,
  XCircle,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import {
  parseSaleCreditReasons,
  SALE_STAGE_STEPS,
  saleIsCancelled,
  saleIsCreditPending,
  saleIsDraft,
  saleStageDescription,
  saleStageStepIndex,
  saleStageTone,
  type SaleCreditReason,
} from "./sale-detail-helpers";

type BannerTone = "danger" | "warning" | "neutral";

function Banner({
  icon: Icon,
  tone,
  title,
  description,
  reasons,
}: {
  icon: typeof ShieldAlert;
  tone: BannerTone;
  title: string;
  description: string;
  reasons?: SaleCreditReason[];
}) {
  const { colors } = useTheme();
  const accent =
    tone === "danger"
      ? colors.danger
      : tone === "warning"
        ? colors.warning
        : colors.textSecondary;
  const border =
    tone === "danger"
      ? colorWithAlpha(colors.danger, 0.35)
      : tone === "warning"
        ? colorWithAlpha(colors.warning, 0.35)
        : colors.border;

  return (
    <GlassSurface
      radius={radiiPx.xl}
      style={{ borderColor: border }}
      contentStyle={styles.banner}
    >
      <View style={styles.bannerHead}>
        <View
          style={[
            styles.bannerIcon,
            { backgroundColor: colorWithAlpha(accent, 0.14) },
          ]}
        >
          <Icon size={17} color={accent} strokeWidth={2.3} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <ThemedText
            variant="bodySm"
            style={{ fontWeight: "800", color: accent }}
          >
            {title}
          </ThemedText>
          <ThemedText variant="caption" muted style={{ marginTop: 1 }}>
            {description}
          </ThemedText>
        </View>
      </View>

      {reasons && reasons.length > 0 ? (
        <View
          style={[
            styles.reasons,
            { borderTopColor: colorWithAlpha(accent, 0.22) },
          ]}
        >
          {reasons.map((reason, index) => (
            <View
              key={`${reason.code ?? "reason"}-${index}`}
              style={styles.reasonRow}
            >
              <View
                style={[styles.reasonDot, { backgroundColor: accent }]}
              />
              <ThemedText
                variant="caption"
                style={{ flex: 1, color: colors.textSecondary }}
              >
                {reason.message ??
                  (reason.code ? `Pendência: ${reason.code}` : "")}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}
    </GlassSurface>
  );
}

function StageTimeline({
  order,
  compact,
}: {
  order: SellerOrderDetail;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const tone = saleStageTone(order, colors);
  const currentIndex = saleStageStepIndex(order);
  const description = saleStageDescription(currentIndex);
  const currentLabel = SALE_STAGE_STEPS[currentIndex]?.label ?? "";

  return (
    <GlassSurface
      radius={radiiPx.xl}
      style={{ borderColor: colorWithAlpha(tone.fg, 0.24) }}
      contentStyle={[
        styles.timelineCard,
        compact ? styles.timelineCardCompact : null,
      ]}
    >
      <View style={styles.timelineHead}>
        <View style={styles.timelineTitleRow}>
          <View
            style={[
              styles.bannerIcon,
              { backgroundColor: colorWithAlpha(tone.fg, 0.14) },
            ]}
          >
            <Route size={17} color={tone.fg} strokeWidth={2.3} />
          </View>
          <ThemedText variant="bodySm" style={{ fontWeight: "800" }}>
            Acompanhamento
          </ThemedText>
        </View>
        <View
          style={[
            styles.currentPill,
            {
              backgroundColor: tone.bg,
              borderColor: tone.border,
            },
          ]}
        >
          <View style={[styles.statusDot, { backgroundColor: tone.fg }]} />
          <ThemedText
            variant="caption"
            numberOfLines={1}
            style={[styles.currentPillText, { color: tone.fg }]}
          >
            {currentLabel}
          </ThemedText>
        </View>
      </View>

      {description && !compact ? (
        <ThemedText variant="caption" muted>
          {description}
        </ThemedText>
      ) : null}

      <View style={styles.steps}>
        {SALE_STAGE_STEPS.map((step, index) => {
          const done = index < currentIndex;
          const current = index === currentIndex;
          const reached = done || current;
          const lineLeft =
            index === 0
              ? "transparent"
              : index <= currentIndex
                ? colorWithAlpha(tone.fg, 0.55)
                : colors.borderSubtle;
          const lineRight =
            index === SALE_STAGE_STEPS.length - 1
              ? "transparent"
              : index < currentIndex
                ? colorWithAlpha(tone.fg, 0.55)
                : colors.borderSubtle;

          return (
            <View key={step.code} style={styles.step}>
              <View style={styles.stepTrack}>
                <View
                  style={[styles.line, { backgroundColor: lineLeft }]}
                />
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: done
                        ? colors.success
                        : current
                          ? tone.fg
                          : colors.surfaceMuted,
                      borderColor: done
                        ? colors.success
                        : current
                          ? tone.fg
                          : colors.border,
                    },
                  ]}
                >
                  {done ? (
                    <Check
                      size={10}
                      color={colors.primaryForeground}
                      strokeWidth={3}
                    />
                  ) : current ? (
                    <View
                      style={[
                        styles.dotInner,
                        { backgroundColor: colors.primaryForeground },
                      ]}
                    />
                  ) : null}
                </View>
                <View
                  style={[styles.line, { backgroundColor: lineRight }]}
                />
              </View>
              <ThemedText
                variant="caption"
                numberOfLines={1}
                style={[
                  styles.stepLabel,
                  {
                    color: current
                      ? tone.fg
                      : reached
                        ? colors.textSecondary
                        : colors.textMuted,
                    fontWeight: current ? "800" : "600",
                  },
                ]}
              >
                {step.label}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </GlassSurface>
  );
}

export type SaleStageCardProps = {
  order: SellerOrderDetail;
  /** Versão compacta para sobreposição no mapa (sem descrição da etapa). */
  compact?: boolean;
};

/**
 * Acompanhamento do pedido: timeline logística para etapas do sistema e
 * avisos claros para exceções (cancelado, liberação de crédito, rascunho).
 */
export function SaleStageCard({ order, compact }: SaleStageCardProps) {
  if (saleIsCancelled(order)) {
    return (
      <Banner
        icon={XCircle}
        tone="danger"
        title="Pedido cancelado"
        description="Esta venda foi cancelada e não segue mais o fluxo de entrega."
      />
    );
  }

  if (saleIsCreditPending(order)) {
    return (
      <Banner
        icon={ShieldAlert}
        tone="warning"
        title="Aguardando liberação"
        description="O pedido está na fila de liberação do escritório."
        reasons={parseSaleCreditReasons(order.creditHoldReasons)}
      />
    );
  }

  if (saleIsDraft(order)) {
    return (
      <Banner
        icon={FilePenLine}
        tone="neutral"
        title="Rascunho"
        description="Este pedido ainda não foi confirmado e não entrou no fluxo de entrega."
      />
    );
  }

  const index = saleStageStepIndex(order);
  if (index < 0) {
    const customLabel = order.situation?.name?.trim();
    if (!customLabel) return null;
    return (
      <Banner
        icon={Route}
        tone="neutral"
        title={customLabel}
        description="Etapa personalizada do fluxo de pedidos da sua empresa."
      />
    );
  }

  return <StageTimeline order={order} compact={compact} />;
}

const styles = StyleSheet.create({
  banner: {
    gap: 12,
  },
  bannerHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  bannerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  reasons: {
    gap: 7,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reasonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 7,
  },
  reasonDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    marginTop: 6,
  },
  timelineCard: {
    gap: 12,
  },
  timelineCardCompact: {
    gap: 10,
    paddingVertical: 14,
  },
  timelineHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  timelineTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  currentPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: "48%",
  },
  currentPillText: {
    fontWeight: "800",
    fontSize: 10,
    flexShrink: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  steps: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 2,
  },
  step: {
    flex: 1,
    alignItems: "center",
    minWidth: 0,
  },
  stepTrack: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
    height: 20,
  },
  line: {
    flex: 1,
    height: 2,
    borderRadius: 1,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dotInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stepLabel: {
    fontSize: 10,
    lineHeight: 13,
    marginTop: 5,
    textAlign: "center",
    alignSelf: "stretch",
  },
});
