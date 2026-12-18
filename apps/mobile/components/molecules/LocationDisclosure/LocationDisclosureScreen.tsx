import { ThemedButton } from "@/components/atoms/ThemedButton";
import { ThemedText } from "@/components/atoms/ThemedText";
import { LOCATION_PRIVACY_POLICY_URL } from "@/lib/location-disclosure";
import { useTheme } from "@/lib/theme";
import { MapPin } from "lucide-react-native";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Props = {
  title: string;
  collected: string;
  reason: string;
  confirmLabel: string;
  busy: boolean;
  onAgree: () => void;
  onDecline: () => void;
};

/**
 * Declaração em tela cheia, em português, antes do prompt nativo de localização.
 * Não é um card sobre o mapa: cobre a tela até o usuário concordar ou recusar.
 */
export function LocationDisclosureScreen({
  title,
  collected,
  reason,
  confirmLabel,
  busy,
  onAgree,
  onDecline,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.root, { backgroundColor: colors.background }]}
      accessibilityViewIsModal
      accessibilityRole="alert"
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 28 },
        ]}
        bounces={false}
      >
        <View
          style={[styles.iconWrap, { backgroundColor: colors.surfaceMuted }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <MapPin color={colors.primary} size={32} strokeWidth={2.2} />
        </View>

        <ThemedText variant="title" style={styles.title}>
          {title}
        </ThemedText>

        <ThemedText variant="label" style={{ color: colors.primary }}>
          O que coletamos
        </ThemedText>
        <ThemedText variant="body" style={styles.body}>
          {collected}
        </ThemedText>

        <ThemedText variant="label" style={{ color: colors.primary }}>
          Por que
        </ThemedText>
        <ThemedText variant="body" style={styles.body}>
          {reason}
        </ThemedText>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            paddingBottom: Math.max(insets.bottom, 16),
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
      >
        <ThemedButton
          size="lg"
          onPress={onAgree}
          disabled={busy}
          accessibilityLabel={confirmLabel}
        >
          {confirmLabel}
        </ThemedButton>
        <ThemedButton
          size="lg"
          variant="outline"
          onPress={onDecline}
          disabled={busy}
          accessibilityLabel="Agora não"
        >
          Agora não
        </ThemedButton>
        <Pressable
          onPress={() => void Linking.openURL(LOCATION_PRIVACY_POLICY_URL)}
          accessibilityRole="link"
          accessibilityLabel="Política de privacidade"
          hitSlop={8}
        >
          <ThemedText variant="caption" style={[styles.link, { color: colors.link }]}>
            Política de privacidade
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    gap: 10,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: {
    marginBottom: 12,
  },
  body: {
    marginBottom: 16,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 16,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  link: {
    textAlign: "center",
    textDecorationLine: "underline",
    paddingVertical: 4,
  },
});
