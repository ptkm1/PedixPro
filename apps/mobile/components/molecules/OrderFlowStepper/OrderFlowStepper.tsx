import { useTheme } from "@/lib/theme";
import { Check } from "lucide-react-native";
import { useState } from "react";
import {
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

export type OrderFlowStepId = "clientes" | "produtos" | "finalizar";

export type OrderFlowStep = {
  id: OrderFlowStepId;
  /** Rótulo sob o círculo (ex.: Revisão no lugar de Finalizar). */
  label: string;
  /** Título da linha “N de M · …”. */
  title: string;
};

export const DEFAULT_ORDER_FLOW_STEPS: OrderFlowStep[] = [
  { id: "clientes", label: "Cliente", title: "Selecionar cliente" },
  { id: "produtos", label: "Produtos", title: "Selecionar produtos" },
  { id: "finalizar", label: "Revisão", title: "Revisar pedido" },
];

export type OrderFlowStepperProps = {
  steps?: OrderFlowStep[];
  activeId: OrderFlowStepId;
  onStepPress: (id: OrderFlowStepId) => void;
  /** Passos ainda inacessíveis (mesmo critério das abas). */
  isStepLocked?: (id: OrderFlowStepId) => boolean;
};

const CIRCLE_ACTIVE = 30;
const CIRCLE_IDLE = 24;
const LINE_H = 2;

/**
 * Stepper horizontal do fluxo de novo pedido (Cliente → Produtos → Revisão).
 * Linha contínua em Y fixo (largura numérica via onLayout); círculos overlay.
 */
export function OrderFlowStepper({
  steps = DEFAULT_ORDER_FLOW_STEPS,
  activeId,
  onStepPress,
  isStepLocked,
}: OrderFlowStepperProps) {
  const { colors } = useTheme();
  const [trackW, setTrackW] = useState(0);
  const activeIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === activeId),
  );
  const active = steps[activeIndex] ?? steps[0];
  const total = Math.max(1, steps.length);
  const progress =
    total <= 1 ? 0 : Math.min(1, Math.max(0, activeIndex / (total - 1)));

  // Centro do 1º → centro do último = (n-1)/n da largura total.
  const lineSpan = trackW > 0 ? trackW * ((total - 1) / total) : 0;
  const lineLeft = trackW > 0 ? trackW / (total * 2) : 0;
  const progressW = lineSpan * progress;

  const onTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (Number.isFinite(w) && w > 0 && Math.abs(w - trackW) > 0.5) {
      setTrackW(w);
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.headerLine}>
        <Text style={{ color: colors.primary, fontWeight: "700" }}>
          {activeIndex + 1} de {total}
        </Text>
        <Text style={{ color: colors.text }}> · {active.title}</Text>
      </Text>

      <View style={styles.stepsBlock}>
        <View style={styles.track} onLayout={onTrackLayout}>
          {trackW > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.lineTrack,
                {
                  left: lineLeft,
                  width: lineSpan,
                  backgroundColor: colors.border,
                },
              ]}
            >
              {progressW > 0 ? (
                <View
                  style={[
                    styles.lineProgress,
                    {
                      width: progressW,
                      backgroundColor: colors.primary,
                    },
                  ]}
                />
              ) : null}
            </View>
          ) : null}

          <View style={styles.circlesRow}>
            {steps.map((step, index) => {
              const done = index < activeIndex;
              const current = index === activeIndex;
              const locked = isStepLocked?.(step.id) ?? false;
              const visualSize = current ? CIRCLE_ACTIVE : CIRCLE_IDLE;
              const numberColor =
                done || current ? colors.primaryForeground : colors.textMuted;

              return (
                <View key={step.id} style={styles.circleSlot}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: current,
                      disabled: locked,
                    }}
                    accessibilityLabel={`${step.label}, passo ${index + 1} de ${total}`}
                    onPress={() => onStepPress(step.id)}
                    hitSlop={8}
                    style={styles.circleHit}
                  >
                    <View
                      style={[
                        styles.circleFace,
                        {
                          width: visualSize,
                          height: visualSize,
                          borderRadius: visualSize / 2,
                          backgroundColor:
                            done || current
                              ? colors.primary
                              : colors.background,
                          borderColor:
                            done || current
                              ? colors.primary
                              : colors.textMuted,
                          borderWidth: done || current ? 0 : 1.5,
                          opacity: locked && !current && !done ? 0.55 : 1,
                        },
                      ]}
                    >
                      {done ? (
                        <Check
                          size={14}
                          color={colors.primaryForeground}
                          strokeWidth={3}
                        />
                      ) : (
                        <Text
                          style={[
                            styles.circleTxt,
                            {
                              color: numberColor,
                              fontSize: current ? 14 : 12,
                            },
                          ]}
                        >
                          {index + 1}
                        </Text>
                      )}
                    </View>
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.labelsRow}>
          {steps.map((step, index) => {
            const done = index < activeIndex;
            const current = index === activeIndex;
            const locked = isStepLocked?.(step.id) ?? false;
            const labelColor = current
              ? colors.primary
              : done
                ? colors.text
                : colors.textMuted;

            return (
              <Text
                key={`${step.id}-label`}
                style={[
                  styles.stepLabel,
                  {
                    color: labelColor,
                    fontWeight: current || done ? "700" : "600",
                    opacity: locked && !current && !done ? 0.55 : 1,
                  },
                ]}
                numberOfLines={1}
              >
                {step.label}
              </Text>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingTop: 6,
    paddingBottom: 10,
    paddingHorizontal: 12,
    gap: 12,
  },
  headerLine: {
    textAlign: "center",
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
  stepsBlock: {
    gap: 8,
  },
  track: {
    width: "100%",
    height: CIRCLE_ACTIVE,
    position: "relative",
    justifyContent: "center",
  },
  lineTrack: {
    position: "absolute",
    top: (CIRCLE_ACTIVE - LINE_H) / 2,
    height: LINE_H,
    borderRadius: 1,
    overflow: "hidden",
    zIndex: 0,
  },
  lineProgress: {
    height: LINE_H,
    borderRadius: 1,
  },
  circlesRow: {
    flexDirection: "row",
    alignItems: "center",
    height: CIRCLE_ACTIVE,
    zIndex: 1,
  },
  circleSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  circleHit: {
    width: CIRCLE_ACTIVE,
    height: CIRCLE_ACTIVE,
    alignItems: "center",
    justifyContent: "center",
  },
  circleFace: {
    alignItems: "center",
    justifyContent: "center",
  },
  circleTxt: {
    fontWeight: "800",
  },
  labelsRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  stepLabel: {
    flex: 1,
    fontSize: 13,
    textAlign: "center",
  },
});
