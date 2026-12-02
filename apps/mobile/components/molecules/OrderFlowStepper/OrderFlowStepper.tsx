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

/**
 * Stepper horizontal do fluxo de novo pedido (Cliente → Produtos → Revisão).
 * Visual dark/cyan Pedix; navegação fica a cargo do caller (ex.: goTab).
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
  /** Trilha fixa = círculo ativo; conectores ficam na mesma centerline. */
  const trackH = CIRCLE_ACTIVE;

  return (
    <View style={styles.wrap} accessibilityRole="tablist">
      <Text style={styles.headerLine} accessibilityRole="header">
        <Text style={{ color: colors.primary, fontWeight: "700" }}>
          {activeIndex + 1} de {total}
        </Text>
        <Text style={{ color: colors.text }}> · {active.title}</Text>
      </Text>

      <View style={styles.row}>
        {steps.map((step, index) => {
          const done = index < activeIndex;
          const current = index === activeIndex;
          const locked = isStepLocked?.(step.id) ?? false;
          const circleSize = current ? CIRCLE_ACTIVE : CIRCLE_IDLE;

          const labelColor = current
            ? colors.primary
            : done
              ? colors.text
              : colors.textMuted;
          const numberColor =
            done || current ? colors.primaryForeground : colors.textMuted;

          // Metades da linha: segmento i→i+1 fica cyan só se o passo i já foi concluído.
          const leftCyan = index > 0 && index - 1 < activeIndex;
          const rightCyan = index < activeIndex;

          return (
            <View key={step.id} style={styles.stepCol}>
              <View style={[styles.nodeRow, { height: trackH }]}>
                <View
                  style={[
                    styles.connector,
                    {
                      backgroundColor:
                        index === 0
                          ? "transparent"
                          : leftCyan
                            ? colors.primary
                            : colors.border,
                    },
                  ]}
                />

                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{
                    selected: current,
                    disabled: locked,
                  }}
                  accessibilityLabel={`${step.label}, passo ${index + 1} de ${total}`}
                  onPress={() => onStepPress(step.id)}
                  hitSlop={8}
                  style={[
                    styles.circle,
                    {
                      width: circleSize,
                      height: circleSize,
                      borderRadius: circleSize / 2,
                      backgroundColor:
                        done || current ? colors.primary : colors.background,
                      borderColor:
                        done || current ? colors.primary : colors.textMuted,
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
                </Pressable>

                <View
                  style={[
                    styles.connector,
                    {
                      backgroundColor:
                        index === total - 1
                          ? "transparent"
                          : rightCyan
                            ? colors.primary
                            : colors.border,
                    },
                  ]}
                />
              </View>

              <Text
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
            </View>
          );
        })}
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
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  stepCol: {
    flex: 1,
    alignItems: "center",
    gap: 8,
  },
  nodeRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    // altura fixa aplicada inline (= CIRCLE_ACTIVE) para centerline única
  },
  connector: {
    flex: 1,
    height: 2,
    borderRadius: 1,
  },
  circle: {
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  circleTxt: {
    fontWeight: "800",
  },
  stepLabel: {
    fontSize: 13,
    textAlign: "center",
  },
});
