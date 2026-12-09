import { GlowIcon } from "@/components/atoms/GlowIcon";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import type { LucideIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";

const ICON_SIZE = 18;

type Props = {
  Icon: LucideIcon;
  color: string;
  focused: boolean;
};

export function TabBarIcon({ Icon, color, focused }: Props) {
  const { colors, isDark } = useTheme();

  if (focused) {
    return (
      <View
        style={[
          styles.slot,
          styles.active,
          {
            backgroundColor: colorWithAlpha(
              colors.primary,
              isDark ? 0.22 : 0.14,
            ),
          },
        ]}
      >
        <GlowIcon
          Icon={Icon}
          size={ICON_SIZE}
          glowSize={26}
          color={colors.primary}
          strokeWidth={2}
        />
      </View>
    );
  }

  return (
    <View style={styles.slot}>
      <Icon color={color} size={ICON_SIZE} strokeWidth={1.5} />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 44,
    height: 32,
  },
  active: {
    borderRadius: 16,
    paddingHorizontal: 10,
  },
});
