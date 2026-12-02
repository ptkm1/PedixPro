import { useTheme } from "@/lib/theme";
import { Check } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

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
 * Uma linha contínua em Y fixo; círculos (caixa layout igual) por cima.
 * O tamanho visual do ativo não move a trilha.
 */
export function OrderFlowStepper({
  steps = DEFAULT_ORDER_FLOW_STEPS,
  activeId,
  onStepPress,
  isStepLocked,
}: OrderFlowStepperProps) {
  const { colors } = useTheme();
  const activeIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === activeId),
  );
  const active = steps[activeIndex] ?? steps[0];
  const total = steps.length;
  const progress =
    total <= 1 ? 0 : Math.min(1, Math.max(0, activeIndex / (total - 1)));

  return (
    <View style={styles.wrap} accessibilityRole="tablist">
      <Text style={styles.headerLine} accessibilityRole="header">
        <Text style={{ color: colors.primary, fontWeight: "700" }}>
          {activeIndex + 1} de {total}
        </Text>
        <Text style={{ color: colors.text }}> · {active.title}</Text>
      </Text>

      <View style={styles.stepsBlock}>
        <View style={styles.track}>
          {/* Trilha única centro→centro: cinza + progresso cyan (um View só). */}
          <View pointerEvents="none" style={styles.lineLayer}>
            <View style={styles.lineHalfPad} />
            <View
              style={[
                styles.lineTrack,
                {
                  flex: Math.max(1, total - 1),
                  backgroundColor: colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.lineProgress,
                  {
                    backgroundColor: colors.primary,
                    width: `${progress * 100}%`,
                  },
                ]}
              />
            </View>
            <View style={styles.lineHalfPad} />
          </View>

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
                  {/* Caixa de layout sempre CIRCLE_ACTIVE — ativo só muda o desenho. */}
                  <Pressable
                    accessibilityRole="tab"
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
                          borderWidth: done || current ? 0 : StyleSheet.hairlineWidth * 2,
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
                    fontWeight: current ? "700" : done ? "600" : "500",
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
  lineLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 0,
  },
  lineHalfPad: {
    flex: 0.5,
  },
  lineTrack: {
    height: LINE_H,
    borderRadius: 1,
    overflow: "hidden",
    justifyContent: "flex-start",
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
