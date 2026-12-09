import { useTheme } from "@/lib/theme";
import { Minus, Plus } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

export type QuantityStepperProps = {
  value: number;
  onChange: (qty: number) => void;
  /** Mínimo aceito ao confirmar (0 = remover, se o caller tratar). Default 0. */
  min?: number;
  /** Máximo opcional (ex.: estoque). Validação comercial continua no caller. */
  max?: number;
  disabled?: boolean;
  /** Versão compacta para tiles do catálogo. */
  compact?: boolean;
  /** Ocupa 100% da largura do pai (input cresce no meio). */
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Stepper de quantidade com +/- e input digitável (teclado numérico).
 * Enquanto o campo está focado, a digitação fica em rascunho e só confirma
 * no blur / submit — assim dá para digitar 120 sem passar por 1/12 unidades.
 */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max,
  disabled = false,
  compact = false,
  fullWidth = false,
  style,
}: QuantityStepperProps) {
  const { colors, isDark } = useTheme();
  const [draft, setDraft] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  /**
   * Só confirma digitação se houve tecla real (dígito/backspace).
   * Evita o repro iOS: foco + select-all + Done sem digitar → qty saltava
   * para 99 (texto nativo espúrio no dismiss, não refletido no draft visual).
   */
  const typedRef = useRef(false);

  /** Fundo suave na cor da marca (primaryMuted no light é cinza genérico). */
  const shellBg = isDark ? colors.primaryMuted : `${colors.primary}14`;
  const shellBorder = isDark ? colors.primary : `${colors.primary}55`;

  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);

  const clamp = (n: number) => {
    let next = Math.max(min, n);
    if (typeof max === "number" && Number.isFinite(max)) {
      next = Math.min(next, max);
    }
    return next;
  };

  const commitTyped = (raw: string) => {
    if (!typedRef.current) {
      setDraft(String(value));
      return;
    }
    typedRef.current = false;
    const cleaned = raw.replace(/\D/g, "");
    if (cleaned === "") {
      setDraft(String(value));
      return;
    }
    const n = Number.parseInt(cleaned, 10);
    if (!Number.isFinite(n)) {
      setDraft(String(value));
      return;
    }
    const next = clamp(n);
    if (next !== value) onChange(next);
    setDraft(String(next));
  };

  const stepBy = (delta: number) => {
    const next = clamp(value + delta);
    if (next === value) return;
    onChange(next);
    // Mantém o input visível alinhado aos totais mesmo com o campo focado.
    setDraft(String(next));
  };

  const atMin = disabled || value <= min;
  const atMax =
    disabled ||
    (typeof max === "number" && Number.isFinite(max) && value >= max);

  const shellH = compact ? 34 : 40;
  const btnSize = compact ? 24 : 32;
  // Largura mínima para 3–4 dígitos (evita “teto” visual de 2 chars ≈ 99).
  const inputMinW = compact ? 56 : 68;
  const iconSize = compact ? 15 : 18;
  const fontSize = compact ? 15 : 17;
  const shellRadius = shellH / 2;
  const btnRadius = btnSize / 2;
  const display = focused ? draft : String(value);
  const digitCount = Math.max(display.length, 1);
  const inputW = Math.max(inputMinW, digitCount * (compact ? 11 : 13) + 12);

  return (
    <View
      style={[
        styles.shell,
        compact && styles.shellCompact,
        fullWidth && styles.shellFull,
        {
          height: shellH,
          borderRadius: shellRadius,
          backgroundColor: shellBg,
          borderColor: shellBorder,
        },
        disabled && styles.shellDisabled,
        style,
      ]}
      accessibilityRole="adjustable"
      accessibilityLabel={`Quantidade ${value}`}
    >
      <Pressable
        hitSlop={compact ? 4 : 6}
        disabled={atMin}
        style={[
          styles.btn,
          {
            width: btnSize,
            height: btnSize,
            borderRadius: btnRadius,
            backgroundColor: colors.card,
            opacity: atMin ? 0.35 : 1,
          },
        ]}
        onPress={() => stepBy(-1)}
        accessibilityLabel="Diminuir quantidade"
      >
        <Minus size={iconSize} color={colors.primary} strokeWidth={2.75} />
      </Pressable>

      <TextInput
        value={display}
        editable={!disabled}
        keyboardType="number-pad"
        inputMode="numeric"
        selectTextOnFocus
        returnKeyType="done"
        blurOnSubmit
        // Sem maxLength curto: quantidades ≥100 (estoque 297/552) precisam caber.
        onFocus={() => {
          typedRef.current = false;
          setFocused(true);
          setDraft(String(value));
        }}
        onKeyPress={(e) => {
          const k = e.nativeEvent.key;
          if (k === "Backspace" || k === "Delete" || /^\d$/.test(k)) {
            typedRef.current = true;
          }
        }}
        onChangeText={(t) => {
          const cleaned = t.replace(/\D/g, "");
          const prev = draftRef.current;
          // Fallback quando number-pad não dispara onKeyPress: só marca
          // edição incremental (evita saltos espúrios tipo "1" → "99" no Done).
          const incremental =
            (cleaned.startsWith(prev) && cleaned.length === prev.length + 1) ||
            (prev.startsWith(cleaned) && cleaned.length === prev.length - 1) ||
            (cleaned.length <= 1 && prev.length >= 1);
          if (incremental) typedRef.current = true;
          setDraft(cleaned);
        }}
        onBlur={() => {
          setFocused(false);
          commitTyped(draftRef.current);
        }}
        onSubmitEditing={() => commitTyped(draftRef.current)}
        style={[
          styles.input,
          fullWidth ? styles.inputFull : null,
          {
            ...(fullWidth ? {} : { minWidth: inputMinW, width: inputW }),
            height: btnSize,
            fontSize,
            color: colors.primary,
            opacity: disabled ? 0.45 : 1,
          },
        ]}
        accessibilityLabel="Quantidade"
      />

      <Pressable
        hitSlop={compact ? 4 : 6}
        disabled={atMax}
        style={[
          styles.btn,
          {
            width: btnSize,
            height: btnSize,
            borderRadius: btnRadius,
            backgroundColor: colors.primary,
            opacity: atMax ? 0.35 : 1,
          },
        ]}
        onPress={() => stepBy(1)}
        accessibilityLabel="Aumentar quantidade"
      >
        <Plus
          size={iconSize}
          color={colors.primaryForeground}
          strokeWidth={2.75}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    flexShrink: 0,
    gap: 2,
    paddingHorizontal: 3,
    borderWidth: 1.5,
  },
  shellCompact: {
    gap: 1,
    paddingHorizontal: 2.5,
  },
  shellFull: {
    alignSelf: "stretch",
    width: "100%",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  shellDisabled: {
    opacity: 0.55,
  },
  btn: {
    alignItems: "center",
    justifyContent: "center",
    flexGrow: 0,
    flexShrink: 0,
  },
  input: {
    textAlign: "center",
    fontWeight: "800",
    letterSpacing: 0.2,
    paddingHorizontal: 4,
    paddingVertical: 0,
    flexGrow: 0,
    flexShrink: 0,
  },
  inputFull: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    // Antes: minWidth 36 ≈ 2 dígitos; agora comporta 3–4+ no flex do tile.
    minWidth: 56,
    width: undefined,
  },
});
