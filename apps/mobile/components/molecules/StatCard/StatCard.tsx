import { joinMoneyLabel } from "@/components/atoms/formatMoney";
import { ThemedText } from "@/components/atoms/ThemedText";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import { GlowIcon } from "@/components/atoms/GlowIcon";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import type { LucideIcon } from "lucide-react-native";
import { TrendingDown, TrendingUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

/** Altura rígida: o card não cresce quando o valor tem mais dígitos. */
const COMPACT_CARD_HEIGHT = 80;
const DEFAULT_CARD_HEIGHT = 100;
const COMPACT_VALUE_FONT = 22;
const DEFAULT_VALUE_FONT = 28;
const COMPACT_VALUE_SLOT = 26;
const DEFAULT_VALUE_SLOT = 34;
/** Piso ainda legível (caption do design system). Abaixo disso, reticências. */
const MIN_VALUE_FONT = 12;

/**
 * Largura média do glifo / fontSize (peso 700).
 * Conservadora de propósito: se a fonte real for mais estreita, sobra folga;
 * se for mais larga, o autosize nativo desce até o piso e aí entra ellipsis.
 */
function textEmWidth(text: string): number {
  let em = 0;
  for (const ch of text) {
    if (ch >= "0" && ch <= "9") em += 0.64;
    else if (ch === "\u00A0" || ch === " ") em += 0.34;
    else if (ch === "." || ch === ",") em += 0.36;
    else if (ch === "R") em += 0.72;
    else if (ch === "$") em += 0.7;
    else em += 0.58;
  }
  return em;
}

function fontSizeForSlot(
  text: string,
  width: number,
  base: number,
  min: number,
): number {
  if (width <= 0) return base;
  const em = textEmWidth(text);
  if (em <= 0) return base;
  if (em * base <= width) return base;
  const fitted = Math.floor((width / em) * 10) / 10;
  return Math.max(min, Math.min(base, fitted));
}

type Props = {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: LucideIcon;
  trend?: { value: number; label?: string };
  onPress?: () => void;
  style?: object;
  compact?: boolean;
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  onPress,
  style,
  compact = false,
}: Props) {
  const { colors } = useTheme();
  const isPositive = trend ? trend.value >= 0 : true;
  const metric = joinMoneyLabel(String(value));
  const baseFont = compact ? COMPACT_VALUE_FONT : DEFAULT_VALUE_FONT;
  const slot = compact ? COMPACT_VALUE_SLOT : DEFAULT_VALUE_SLOT;
  const [slotWidth, setSlotWidth] = useState(0);
  const assumedWidth = compact ? 108 : 156;
  const fontSize = fontSizeForSlot(
    metric,
    (slotWidth || assumedWidth) - 2,
    baseFont,
    MIN_VALUE_FONT,
  );
  // Escala mínima é relativa ao fontSize já ajustado, para o piso absoluto
  // continuar em MIN_VALUE_FONT (12) e não descer abaixo disso.
  const minimumFontScale = Math.min(1, MIN_VALUE_FONT / fontSize);
  const lockHeight = !subtitle && !trend;
  const cardHeight = compact ? COMPACT_CARD_HEIGHT : DEFAULT_CARD_HEIGHT;
  const frameStyle = lockHeight
    ? { height: cardHeight, minHeight: cardHeight, maxHeight: cardHeight }
    : { minHeight: cardHeight };

  const body = (
    <View style={[styles.inner, compact && styles.innerCompact]}>
      <View style={styles.row}>
        <View style={styles.body}>
          <ThemedText
            variant="bodySm"
            muted
            numberOfLines={1}
            ellipsizeMode="tail"
            maxFontSizeMultiplier={1}
            includeFontPadding={false}
          >
            {title}
          </ThemedText>
          <View
            style={[styles.valueSlot, { marginTop: compact ? 5 : 8, height: slot }]}
            onLayout={(e) => {
              const next = e.nativeEvent.layout.width;
              setSlotWidth((prev) =>
                Math.abs(prev - next) < 0.5 ? prev : next,
              );
            }}
          >
            <ThemedText
              variant="display"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={minimumFontScale}
              ellipsizeMode="tail"
              maxFontSizeMultiplier={1}
              includeFontPadding={false}
              style={[styles.value, { fontSize, lineHeight: slot }]}
            >
              {metric}
            </ThemedText>
          </View>
          {subtitle ? (
            <ThemedText variant="bodySm" muted style={{ marginTop: 4 }}>
              {subtitle}
            </ThemedText>
          ) : null}
          {trend ? (
            <View style={styles.trendRow}>
              {isPositive ? (
                <TrendingUp color={colors.primary} size={14} />
              ) : (
                <TrendingDown color={colors.danger} size={14} />
              )}
              <ThemedText
                variant="bodySm"
                style={{
                  color: isPositive ? colors.primary : colors.danger,
                  fontWeight: "600",
                }}
              >
                {isPositive ? "+" : ""}
                {trend.value}%
              </ThemedText>
              {trend.label ? (
                <ThemedText variant="caption" muted>
                  {trend.label}
                </ThemedText>
              ) : null}
            </View>
          ) : null}
        </View>
        {Icon ? (
          <GlowIcon
            Icon={Icon}
            size={compact ? 15 : 16}
            glowSize={compact ? 28 : 36}
          />
        ) : null}
      </View>
    </View>
  );

  if (!onPress) {
    return (
      <GlassSurface style={[styles.card, style, frameStyle]} padded={false}>
        {body}
      </GlassSurface>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        { flex: 1, minWidth: 0, opacity: pressed ? 0.92 : 1 },
        style,
        frameStyle,
      ]}
    >
      <GlassSurface style={[styles.card, frameStyle]} padded={false}>
        {body}
      </GlassSurface>
    </Pressable>
  );
}

type ProgressProps = {
  title: string;
  current: number;
  target: number;
  formatValue?: (v: number) => string;
};

export function ProgressStat({
  title,
  current,
  target,
  formatValue = (v) => String(v),
}: ProgressProps) {
  const { colors } = useTheme();
  const pct = target > 0 ? Math.min((current / target) * 100, 100) : 0;

  return (
    <GlassSurface style={styles.card} padded={false}>
      <View style={styles.inner}>
        <View style={styles.progressHead}>
          <ThemedText variant="bodySm" muted>
            {title}
          </ThemedText>
          <ThemedText
            variant="bodySm"
            style={{ color: colors.primary, fontWeight: "600" }}
          >
            {pct.toFixed(1)}%
          </ThemedText>
        </View>
        <View style={{ marginTop: 12 }}>
          <View style={styles.progressValues}>
            <ThemedText variant="titleSm">{formatValue(current)}</ThemedText>
            <ThemedText variant="bodySm" muted>
              de {formatValue(target)}
            </ThemedText>
          </View>
          <View
            style={[
              styles.track,
              { backgroundColor: colorWithAlpha(colors.primary, 0.15) },
            ]}
          >
            <View
              style={[
                styles.fill,
                { width: `${pct}%`, backgroundColor: colors.primary },
              ]}
            />
          </View>
        </View>
      </View>
    </GlassSurface>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    width: "100%",
    minWidth: 0,
  },
  inner: { padding: 16 },
  innerCompact: { padding: 12 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    width: "100%",
    minWidth: 0,
  },
  body: { flex: 1, minWidth: 0 },
  valueSlot: {
    width: "100%",
    overflow: "hidden",
    justifyContent: "center",
  },
  value: {
    width: "100%",
    flexShrink: 1,
  },
  trendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  progressHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  progressValues: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
});
