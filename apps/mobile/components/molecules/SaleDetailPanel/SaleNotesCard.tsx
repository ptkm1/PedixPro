import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedText } from "@/components/atoms/ThemedText";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import { StickyNote } from "lucide-react-native";
import { StyleSheet, View } from "react-native";

export type SaleNotesCardProps = {
  notes: string;
};

/** Observação da venda com destaque em citação, sem competir com os dados. */
export function SaleNotesCard({ notes }: SaleNotesCardProps) {
  const { colors } = useTheme();
  return (
    <GlassSurface radius={radiiPx.xl} contentStyle={styles.card}>
      <View style={styles.head}>
        <View
          style={[
            styles.icon,
            { backgroundColor: colorWithAlpha(colors.warning, 0.13) },
          ]}
        >
          <StickyNote size={16} color={colors.warning} strokeWidth={2.3} />
        </View>
        <ThemedText variant="bodySm" style={{ fontWeight: "800" }}>
          Observação
        </ThemedText>
      </View>

      <View
        style={[
          styles.quote,
          {
            borderLeftColor: colorWithAlpha(colors.warning, 0.55),
            backgroundColor: colorWithAlpha(colors.warning, 0.07),
          },
        ]}
      >
        <ThemedText
          variant="bodySm"
          style={{ color: colors.textSecondary, lineHeight: 20 }}
        >
          {notes}
        </ThemedText>
      </View>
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
    gap: 10,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  quote: {
    borderLeftWidth: 3,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
});
