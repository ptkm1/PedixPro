import { SafeScreen, TabBarIcon } from "@/components/layout";
import {
    TAB_BAR_HEIGHT,
    TAB_FAB_GAP,
    TAB_SIDE_MARGIN,
    tabBarBottomOffset,
} from "@/components/layout/tabBarMetrics";
import { useAuth } from "@/context/AuthContext";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import {
    CommonActions,
    type EventArg,
    type NavigationState,
} from "@react-navigation/native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, Tabs, useRouter } from "expo-router";
import {
    ClipboardCheck,
    LayoutDashboard,
    MapPin,
    ShoppingBag,
    Users,
} from "lucide-react-native";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Keyboard,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../../lib/theme";
import { colorWithAlpha } from "../../lib/theme/colorAlpha";

function QuickSaleFab() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const bottom =
    tabBarBottomOffset(insets.bottom) + TAB_BAR_HEIGHT + TAB_FAB_GAP;
  const glassTint = colorWithAlpha(colors.primary, isDark ? 0.22 : 0.18);
  const rim = colorWithAlpha(isDark ? "#a5e8ff" : colors.primary, 0.45);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Nova venda"
      style={[
        fabStyles.wrap,
        {
          bottom,
          borderColor: rim,
          shadowColor: colors.primary,
          backgroundColor:
            Platform.OS === "android"
              ? colorWithAlpha(
                  isDark ? "#0d2438" : "#ffffff",
                  isDark ? 0.72 : 0.45,
                )
              : "transparent",
        },
      ]}
      onPress={() => router.push("/quick-sale")}
    >
      <BlurView
        intensity={Platform.OS === "ios" ? (isDark ? 48 : 64) : 36}
        tint={
          isDark ? "systemThinMaterialDark" : "systemUltraThinMaterialLight"
        }
        // FAB fica fora do SafeScreen — sem blurTarget no Android
        blurMethod={Platform.OS === "android" ? "none" : undefined}
        style={StyleSheet.absoluteFillObject}
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFillObject, { backgroundColor: glassTint }]}
      />
      <View
        pointerEvents="none"
        style={[
          fabStyles.topEdge,
          { backgroundColor: colorWithAlpha("#ffffff", isDark ? 0.35 : 0.7) },
        ]}
      />
      <View style={fabStyles.content}>
        <ClipboardCheck color={colors.primary} size={22} strokeWidth={2.5} />
        <Text style={[fabStyles.label, { color: colors.primary }]}>
          Nova venda
        </Text>
      </View>
    </Pressable>
  );
}

/** Vidro da tab — mesmo blur/borda do GlassSurface; no Android, o fallback do FAB. */
function TabBarGlass() {
  const { isDark } = useTheme();
  const nativeBlur = Platform.OS === "ios";
  const tint = isDark
    ? colorWithAlpha("#0d2438", nativeBlur ? 0.5 : 0.72)
    : nativeBlur
      ? colorWithAlpha("#FFFFFF", 0.28)
      : colorWithAlpha("#F7F8FA", 0.72);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <BlurView
        intensity={nativeBlur ? (isDark ? 55 : 72) : 36}
        tint={
          isDark ? "systemThinMaterialDark" : "systemUltraThinMaterialLight"
        }
        blurMethod={Platform.OS === "android" ? "none" : undefined}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tint }]} />
      {!isDark && nativeBlur ? (
        <LinearGradient
          colors={[
            "rgba(255,255,255,0.55)",
            "rgba(255,255,255,0)",
            "rgba(0,0,0,0.03)",
          ]}
          locations={[0, 0.55, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      ) : null}
      <View
        style={[
          tabStyles.topEdge,
          {
            backgroundColor: colorWithAlpha(
              isDark ? "#a5e8ff" : "#ffffff",
              isDark ? 0.22 : 1,
            ),
          },
        ]}
      />
    </View>
  );
}

function tabA11yLabel(
  options: BottomTabBarProps["descriptors"][string]["options"],
  fallback: string,
) {
  if (typeof options.tabBarAccessibilityLabel === "string") {
    return options.tabBarAccessibilityLabel;
  }
  if (typeof options.title === "string" && options.title.length > 0) {
    return options.title;
  }
  return fallback;
}

function tabVisualLabel(
  options: BottomTabBarProps["descriptors"][string]["options"],
  fallback: string,
) {
  if (typeof options.title === "string" && options.title.length > 0) {
    return options.title;
  }
  return fallback;
}

function isHiddenTab(
  options: BottomTabBarProps["descriptors"][string]["options"],
) {
  const flat = StyleSheet.flatten(options.tabBarItemStyle);
  return flat?.display === "none";
}

function FloatingTabBar({ state, descriptors, navigation, insets }: BottomTabBarProps) {
  const { colors, isDark } = useTheme();
  const focusedKey = state.routes[state.index]?.key;
  const hideOnKeyboard =
    (focusedKey
      ? descriptors[focusedKey]?.options.tabBarHideOnKeyboard
      : undefined) ?? true;
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const onShow = Keyboard.addListener(showEvent, () =>
      setKeyboardVisible(true),
    );
    const onHide = Keyboard.addListener(hideEvent, () =>
      setKeyboardVisible(false),
    );
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, []);

  if (hideOnKeyboard && keyboardVisible) return null;

  const rim = isDark ? colors.tabBarBorder : colors.glassBorder;
  const bottom = tabBarBottomOffset(insets.bottom);

  return (
    <View
      style={[
        tabStyles.shell,
        {
          bottom,
          borderColor: rim,
          shadowColor: isDark ? "#000" : "#9CA3AF",
          shadowOpacity: isDark ? 0.35 : 0.12,
          elevation: isDark ? 6 : 0,
        },
      ]}
    >
      <TabBarGlass />
      <View style={tabStyles.row}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          if (isHiddenTab(options)) return null;
          const focused = state.index === index;
          const color = focused ? colors.primary : colors.iconMuted;
          const a11yLabel = tabA11yLabel(options, route.name);
          const label = tabVisualLabel(options, route.name);

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (focused || event.defaultPrevented) return;
            navigation.dispatch({
              ...CommonActions.navigate(route),
              target: state.key,
            });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole={Platform.OS === "ios" ? "button" : "tab"}
              accessibilityState={{ selected: focused }}
              accessibilityLabel={a11yLabel}
              onPress={onPress}
              onLongPress={() => {
                navigation.emit({
                  type: "tabLongPress",
                  target: route.key,
                });
              }}
              style={tabStyles.item}
            >
              {options.tabBarIcon?.({ focused, color, size: 18 })}
              <Text
                numberOfLines={1}
                style={[
                  tabStyles.label,
                  {
                    color,
                    fontWeight: focused ? "700" : "500",
                  },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function tabIcon(Icon: typeof ShoppingBag) {
  return ({
    color,
    focused,
  }: {
    color: string;
    focused: boolean;
    size: number;
  }) => <TabBarIcon Icon={Icon} color={color} focused={focused} />;
}

/**
 * Segundo toque na tab já focada: volta ao ecrã raiz dessa stack
 * (ex. detalhe de venda → lista de vendas).
 */
function tabPressPopToRoot(tabName: string, rootScreen = "index") {
  return ({
    navigation,
    route,
  }: {
    navigation: { navigate: (name: string, params?: object) => void };
    route: { state?: NavigationState; name: string };
  }) => ({
    tabPress: (e: EventArg<"tabPress", true, undefined>) => {
      const nested = route.state;
      if (nested && typeof nested.index === "number" && nested.index > 0) {
        e.preventDefault();
        const root = nested.routes[0];
        navigation.navigate(tabName, {
          screen: root?.name ?? rootScreen,
        });
      }
    },
  });
}

/** Rotas fora da tab bar — acessíveis pela home, header ou perfil. */
const HIDDEN_TAB = { href: null } as const;

export default function TabsLayout() {
  const { user, loading } = useAuth();
  const { colors } = useTheme();

  if (loading) {
    return (
      <SafeScreen style={{ alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.primary} />
      </SafeScreen>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Início",
            tabBarAccessibilityLabel: "Início",
            tabBarIcon: tabIcon(LayoutDashboard),
          }}
          listeners={tabPressPopToRoot("index")}
        />
        <Tabs.Screen
          name="vendas"
          options={{
            title: "Vendas",
            tabBarAccessibilityLabel: "Vendas",
            tabBarIcon: tabIcon(ShoppingBag),
          }}
          listeners={tabPressPopToRoot("vendas")}
        />
        <Tabs.Screen
          name="customers"
          options={{
            title: "Clientes",
            tabBarAccessibilityLabel: "Clientes",
            tabBarIcon: tabIcon(Users),
          }}
          listeners={tabPressPopToRoot("customers")}
        />
        <Tabs.Screen
          name="route-plan"
          options={{
            title: "Rota",
            tabBarAccessibilityLabel: "Rota",
            tabBarIcon: tabIcon(MapPin),
          }}
          listeners={tabPressPopToRoot("route-plan")}
        />

        <Tabs.Screen name="commission" options={HIDDEN_TAB} />
        <Tabs.Screen name="products" options={HIDDEN_TAB} />
        <Tabs.Screen name="notifications" options={HIDDEN_TAB} />
        <Tabs.Screen name="profile" options={HIDDEN_TAB} />
        <Tabs.Screen name="reports" options={HIDDEN_TAB} />
        <Tabs.Screen name="imports" options={HIDDEN_TAB} />
      </Tabs>
      {user.role === "SELLER" ||
      user.role === "ADMIN" ||
      user.role === "MANAGER" ? (
        <QuickSaleFab />
      ) : null}
    </View>
  );
}

const tabStyles = StyleSheet.create({
  shell: {
    position: "absolute",
    left: TAB_SIDE_MARGIN,
    right: TAB_SIDE_MARGIN,
    height: TAB_BAR_HEIGHT,
    borderRadius: TAB_BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth * 1.5,
    overflow: "hidden",
    backgroundColor: "transparent",
    zIndex: 20,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
  },
  topEdge: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: StyleSheet.hairlineWidth * 2,
    zIndex: 2,
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 3,
  },
  item: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    paddingHorizontal: 2,
  },
  label: {
    fontSize: 10,
    lineHeight: 12,
    textAlign: "center",
    letterSpacing: 0.1,
  },
});

const fabStyles = StyleSheet.create({
  wrap: {
    position: "absolute",
    right: 18,
    height: 54,
    borderRadius: 27,
    paddingHorizontal: 18,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    elevation: 8,
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    zIndex: 50,
  },
  topEdge: {
    position: "absolute",
    top: 0,
    left: 12,
    right: 12,
    height: StyleSheet.hairlineWidth,
    zIndex: 2,
  },
  content: {
    zIndex: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  label: {
    fontWeight: "700",
    fontSize: 14,
  },
});
