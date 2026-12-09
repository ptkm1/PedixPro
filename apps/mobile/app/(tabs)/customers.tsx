import { GlassChip } from "@/components/atoms/GlassChip";
import { GlassSurface } from "@/components/atoms/GlassSurface";
import { ThemedButton } from "@/components/atoms/ThemedButton";
import { ThemedText } from "@/components/atoms/ThemedText";
import { ThemedTextInput } from "@/components/atoms/ThemedTextInput";
import {
  KeyboardAvoidingScreen,
  MobileHeader,
  SafeScreen,
} from "@/components/layout";
import { MOBILE_TAB_SCROLL_BOTTOM } from "@/components/layout/MobileScreen";
import { CustomerPortfolioCard } from "@/components/molecules/CustomerPortfolioCard";
import { HeaderIconButton } from "@/components/molecules/HeaderIconButton";
import {
  type CustomerFilterId,
  type CustomerSortId,
  type EnrichedCustomerItem,
  useCustomersScreen,
} from "@/hooks/screens/useCustomersScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import {
  AlertTriangle,
  ArrowUpDown,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
} from "react-native";

type CustomerSection = {
  title: string;
  subtitle?: string;
  data: EnrichedCustomerItem[];
};

const SORT_OPTIONS: Array<{
  id: CustomerSortId;
  label: string;
  description: string;
}> = [
  {
    id: "name_asc",
    label: "Ordem alfabética (A–Z)",
    description: "Agrupa clientes pela letra inicial",
  },
  {
    id: "longest_without_sale",
    label: "Mais tempo sem comprar",
    description: "Prioriza quem precisa de visita ou reativação",
  },
  {
    id: "recent_sale",
    label: "Última compra recente",
    description: "Clientes positivados mais recentemente no topo",
  },
  {
    id: "highest_revenue",
    label: "Maior faturamento (Curva ABC)",
    description: "Ordena pelos maiores compradores da carteira",
  },
];

function customerInitial(name: string): string {
  const first = name
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .charAt(0)
    .toUpperCase();
  return /^[A-Z]$/.test(first) ? first : "#";
}

function PortfolioKpiPill({
  icon: Icon,
  label,
  value,
  subValue,
  accent,
  active,
  onPress,
}: {
  icon: typeof Users;
  label: string;
  value: number | string;
  subValue?: string;
  accent: string;
  active?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.kpiWrapper,
        { opacity: pressed ? 0.88 : 1 },
      ]}
    >
      <GlassSurface
        padded={false}
        radius={radiiPx.lg}
        style={{
          flex: 1,
          width: "100%",
          borderColor: active ? accent : colors.glassBorder,
          borderWidth: active ? 1.5 : StyleSheet.hairlineWidth * 1.5,
        }}
      >
        <View style={styles.kpiInner}>
          <View
            style={[
              styles.kpiIconBox,
              { backgroundColor: colorWithAlpha(accent, 0.15) },
            ]}
          >
            <Icon size={14} color={accent} />
          </View>
          <ThemedText
            variant="titleSm"
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
            style={{
              marginTop: 5,
              fontWeight: "800",
              color: colors.text,
              fontSize: 17,
            }}
          >
            {value}
          </ThemedText>
          <ThemedText
            variant="caption"
            muted
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={{ fontWeight: "600", marginTop: 2, fontSize: 10 }}
          >
            {label}
          </ThemedText>
          {subValue ? (
            <ThemedText
              variant="caption"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={{
                fontSize: 10,
                color: accent,
                fontWeight: "700",
                marginTop: 1,
              }}
            >
              {subValue}
            </ThemedText>
          ) : null}
        </View>
      </GlassSurface>
    </Pressable>
  );
}

export default function CustomersScreen() {
  const { colors, isDark } = useTheme();
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);

  const {
    enrichedCustomers,
    totalCount,
    stats,
    availableCities,
    search,
    setSearch,
    filter,
    setFilter,
    sortBy,
    setSortBy,
    selectedCity,
    setSelectedCity,
    isLoading,
    isRefetching,
    refetch,
    openCustomer,
    openNewCustomer,
    openQuickSale,
    openCustomerCredit,
  } = useCustomersScreen();

  const filterChips = useMemo<
    Array<{ id: CustomerFilterId; label: string; count?: number }>
  >(
    () => [
      { id: "all", label: "Todos", count: stats.total },
      { id: "active", label: "Ativos", count: stats.activeCount },
      {
        id: "no_recent_sale",
        label: "Sem compra >30d",
        count: stats.noRecentSaleCount,
      },
      { id: "alerts", label: "Alertas / Crédito", count: stats.alertsCount },
      ...(stats.mineCount > 0 && stats.mineCount < stats.total
        ? [
            {
              id: "mine" as const,
              label: "Minha carteira",
              count: stats.mineCount,
            },
          ]
        : []),
      { id: "gps", label: "Com GPS", count: stats.gpsCount },
      ...(stats.inactiveCount > 0
        ? [
            {
              id: "inactive" as const,
              label: "Inativos",
              count: stats.inactiveCount,
            },
          ]
        : []),
    ],
    [stats],
  );

  const sections = useMemo<CustomerSection[]>(() => {
    if (enrichedCustomers.length === 0) return [];

    if (sortBy === "name_asc") {
      const grouped = new Map<string, EnrichedCustomerItem[]>();
      for (const item of enrichedCustomers) {
        const title = customerInitial(item.customer.name);
        const group = grouped.get(title) ?? [];
        group.push(item);
        grouped.set(title, group);
      }
      return [...grouped.entries()]
        .sort(([a], [b]) => a.localeCompare(b, "pt-BR"))
        .map(([title, data]) => ({
          title,
          subtitle: `${data.length}`,
          data,
        }));
    }

    const activeSort = SORT_OPTIONS.find((s) => s.id === sortBy);
    return [
      {
        title: activeSort?.label ?? "Clientes",
        subtitle: `${enrichedCustomers.length} resultado${enrichedCustomers.length === 1 ? "" : "s"}`,
        data: enrichedCustomers,
      },
    ];
  }, [enrichedCustomers, sortBy]);

  const activeSortLabel =
    SORT_OPTIONS.find((s) => s.id === sortBy)?.label ?? "A–Z";
  const hasActiveFilters =
    filter !== "all" || Boolean(selectedCity) || Boolean(search.trim());

  const listHeader = (
    <View style={styles.header}>
      {/* Painel de KPIs da Carteira (clicáveis para filtrar rápido) */}
      <View style={styles.kpiRow}>
        <PortfolioKpiPill
          icon={Users}
          label="Na carteira"
          value={stats.total}
          subValue={`${stats.positivados30d} positiv. 30d`}
          accent={colors.primary}
          active={filter === "all"}
          onPress={() => setFilter("all")}
        />
        <PortfolioKpiPill
          icon={Clock}
          label="Sem compra >30d"
          value={stats.noRecentSaleCount}
          subValue="Oportunidade"
          accent={colors.warning}
          active={filter === "no_recent_sale"}
          onPress={() =>
            setFilter(filter === "no_recent_sale" ? "all" : "no_recent_sale")
          }
        />
        <PortfolioKpiPill
          icon={
            stats.alertsCount > 0 ? AlertTriangle : CheckCircle2
          }
          label="Alertas / Créd."
          value={stats.alertsCount}
          subValue={stats.alertsCount > 0 ? "Requer atenção" : "Carteira OK"}
          accent={stats.alertsCount > 0 ? colors.danger : colors.success}
          active={filter === "alerts"}
          onPress={() => setFilter(filter === "alerts" ? "all" : "alerts")}
        />
      </View>

      {/* Barra de Busca + Botão de Ordenação */}
      <View style={styles.searchControlsRow}>
        <View
          style={[
            styles.searchRow,
            {
              backgroundColor: colors.searchBackground,
              borderColor: colors.inputBorder,
            },
          ]}
        >
          <Search
            size={18}
            color={colors.iconMuted}
            style={{ marginRight: 6 }}
          />
          <ThemedTextInput
            style={styles.searchInput}
            placeholder="Nome, fantasia, código, CNPJ/CPF, cidade…"
            value={search}
            onChangeText={setSearch}
            autoCorrect={false}
          />
          {search.trim().length > 0 ? (
            <Pressable
              accessibilityLabel="Limpar busca"
              onPress={() => setSearch("")}
              style={styles.clearBtn}
            >
              <X size={16} color={colors.iconMuted} />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ordenar clientes. Atual: ${activeSortLabel}`}
          onPress={() => setSortSheetOpen(true)}
          style={[
            styles.sortBtn,
            {
              backgroundColor:
                sortBy !== "name_asc"
                  ? colorWithAlpha(colors.primary, 0.16)
                  : colors.searchBackground,
              borderColor:
                sortBy !== "name_asc" ? colors.primary : colors.inputBorder,
            },
          ]}
        >
          <ArrowUpDown size={18} color={colors.primary} />
        </Pressable>
      </View>

      {/* Chips de Filtro Rápido + Seletor de Cidade */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsScroll}
      >
        {availableCities.length > 1 ? (
          <GlassChip
            active={Boolean(selectedCity)}
            onPress={() => setCityModalOpen(true)}
            label={
              <View style={styles.chipInnerRow}>
                <MapPin
                  size={12}
                  color={
                    selectedCity ? colors.chipTextActive : colors.primary
                  }
                />
                <ThemedText
                  variant="caption"
                  style={{
                    fontWeight: "700",
                    color: selectedCity
                      ? colors.chipTextActive
                      : colors.chipText,
                  }}
                >
                  {selectedCity ?? "Cidade"}
                </ThemedText>
              </View>
            }
          />
        ) : null}

        {filterChips.map((chip) => {
          const isActive = filter === chip.id;
          return (
            <GlassChip
              key={chip.id}
              active={isActive}
              onPress={() => setFilter(chip.id)}
              label={
                <View style={styles.chipInnerRow}>
                  <ThemedText
                    variant="caption"
                    style={{
                      fontWeight: "600",
                      color: isActive
                        ? colors.chipTextActive
                        : colors.chipText,
                    }}
                  >
                    {chip.label}
                  </ThemedText>
                  {chip.count !== undefined ? (
                    <View
                      style={[
                        styles.chipCountPill,
                        {
                          backgroundColor: isActive
                            ? colorWithAlpha(colors.chipTextActive, 0.18)
                            : colorWithAlpha(colors.text, 0.08),
                        },
                      ]}
                    >
                      <ThemedText
                        variant="caption"
                        style={{
                          fontSize: 10,
                          fontWeight: "800",
                          color: isActive
                            ? colors.chipTextActive
                            : colors.textSecondary,
                        }}
                      >
                        {chip.count}
                      </ThemedText>
                    </View>
                  ) : null}
                </View>
              }
            />
          );
        })}
      </ScrollView>

      {/* Resumo de Filtros Ativos / Ordenação */}
      {(hasActiveFilters || sortBy !== "name_asc") && (
        <View style={styles.activeSummaryBar}>
          <ThemedText variant="caption" muted style={{ flex: 1 }}>
            Exibindo{" "}
            <ThemedText variant="caption" style={{ fontWeight: "700" }}>
              {enrichedCustomers.length}
            </ThemedText>{" "}
            de {totalCount} · {activeSortLabel}
          </ThemedText>
          {hasActiveFilters ? (
            <Pressable
              onPress={() => {
                setFilter("all");
                setSelectedCity(null);
                setSearch("");
              }}
            >
              <ThemedText
                variant="caption"
                style={{ color: colors.primary, fontWeight: "700" }}
              >
                Limpar filtros
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );

  return (
    <SafeScreen variant="tab">
      <MobileHeader
        title="Clientes"
        subtitle={`${totalCount} cadastrado${totalCount === 1 ? "" : "s"} · ${stats.activeCount} ativo${stats.activeCount === 1 ? "" : "s"}`}
        rightAction={
          <View style={styles.headerActions}>
            <HeaderIconButton
              accessibilityLabel="Cadastrar novo cliente"
              onPress={openNewCustomer}
            >
              <UserPlus color={colors.primary} size={20} />
            </HeaderIconButton>
          </View>
        }
      />

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: 28 }} color={colors.primary} />
      ) : (
        <KeyboardAvoidingScreen>
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.customer.id}
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            stickySectionHeadersEnabled={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            ListHeaderComponent={listHeader}
            contentContainerStyle={styles.list}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            SectionSeparatorComponent={() => <View style={{ height: 6 }} />}
            renderSectionHeader={({ section }) => (
              <View style={styles.sectionHeader}>
                <View
                  style={[
                    styles.sectionBadge,
                    { backgroundColor: colorWithAlpha(colors.primary, 0.14) },
                  ]}
                >
                  <ThemedText
                    variant="caption"
                    style={{
                      color: colors.primary,
                      fontWeight: "800",
                      fontSize: 12,
                    }}
                  >
                    {section.title}
                  </ThemedText>
                </View>
                <View
                  style={[
                    styles.sectionLine,
                    { backgroundColor: colors.borderSubtle },
                  ]}
                />
                {section.subtitle ? (
                  <ThemedText variant="caption" muted>
                    {section.subtitle}
                  </ThemedText>
                ) : null}
              </View>
            )}
            ListEmptyComponent={
              <GlassSurface style={styles.emptyCard}>
                <View style={styles.emptyInner}>
                  <View
                    style={[
                      styles.emptyIconCircle,
                      { backgroundColor: colorWithAlpha(colors.primary, 0.12) },
                    ]}
                  >
                    <Building2 size={26} color={colors.primary} />
                  </View>
                  <ThemedText
                    variant="titleSm"
                    style={{ fontWeight: "700", textAlign: "center" }}
                  >
                    {hasActiveFilters
                      ? "Nenhum cliente encontrado"
                      : "Sua carteira ainda está vazia"}
                  </ThemedText>
                  <ThemedText
                    variant="bodySm"
                    muted
                    style={{ textAlign: "center" }}
                  >
                    {hasActiveFilters
                      ? "Tente ajustar os filtros ou buscar por outro termo (nome, CNPJ, código ou cidade)."
                      : "Cadastre seu primeiro cliente para consultar crédito, traçar rotas e iniciar pedidos."}
                  </ThemedText>
                  {hasActiveFilters ? (
                    <ThemedButton
                      variant="outline"
                      onPress={() => {
                        setFilter("all");
                        setSelectedCity(null);
                        setSearch("");
                      }}
                      style={{ marginTop: 6 }}
                    >
                      Limpar filtros
                    </ThemedButton>
                  ) : (
                    <ThemedButton
                      onPress={openNewCustomer}
                      style={{ marginTop: 6 }}
                    >
                      <View style={styles.newBtnInner}>
                        <UserPlus color={colors.primaryForeground} size={18} />
                        <ThemedText
                          style={{
                            color: colors.primaryForeground,
                            fontWeight: "700",
                          }}
                        >
                          Novo cliente
                        </ThemedText>
                      </View>
                    </ThemedButton>
                  )}
                </View>
              </GlassSurface>
            }
            renderItem={({ item }) => (
              <CustomerPortfolioCard
                item={item}
                onPress={() => openCustomer(item.customer.id)}
                onPressSale={() => openQuickSale(item.customer.id)}
                onPressCredit={() => openCustomerCredit(item.customer.id)}
              />
            )}
          />
        </KeyboardAvoidingScreen>
      )}

      {/* Modal de Ordenação */}
      <Modal
        visible={sortSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSortSheetOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSortSheetOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              {
                backgroundColor: isDark ? "#0d2438" : "#FFFFFF",
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <ThemedText variant="titleSm" style={{ fontWeight: "700" }}>
                Ordenar carteira por
              </ThemedText>
              <Pressable onPress={() => setSortSheetOpen(false)}>
                <X size={20} color={colors.iconMuted} />
              </Pressable>
            </View>
            <View style={styles.modalOptions}>
              {SORT_OPTIONS.map((opt) => {
                const selected = sortBy === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      setSortBy(opt.id);
                      setSortSheetOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: selected
                          ? colorWithAlpha(colors.primary, 0.12)
                          : "transparent",
                        borderColor: selected
                          ? colorWithAlpha(colors.primary, 0.4)
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <ThemedText
                        variant="bodySm"
                        style={{
                          fontWeight: "700",
                          color: selected ? colors.primary : colors.text,
                        }}
                      >
                        {opt.label}
                      </ThemedText>
                      <ThemedText variant="caption" muted>
                        {opt.description}
                      </ThemedText>
                    </View>
                    {selected ? (
                      <Check size={18} color={colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Modal de Filtro por Cidade */}
      <Modal
        visible={cityModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCityModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCityModalOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              {
                backgroundColor: isDark ? "#0d2438" : "#FFFFFF",
                borderColor: colors.border,
                maxHeight: "75%",
              },
            ]}
          >
            <View style={styles.modalHeader}>
              <ThemedText variant="titleSm" style={{ fontWeight: "700" }}>
                Filtrar por cidade
              </ThemedText>
              <Pressable onPress={() => setCityModalOpen(false)}>
                <X size={20} color={colors.iconMuted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.modalOptions}>
              <Pressable
                onPress={() => {
                  setSelectedCity(null);
                  setCityModalOpen(false);
                }}
                style={[
                  styles.modalOptionRow,
                  {
                    backgroundColor: !selectedCity
                      ? colorWithAlpha(colors.primary, 0.12)
                      : "transparent",
                    borderColor: !selectedCity
                      ? colorWithAlpha(colors.primary, 0.4)
                      : colors.borderSubtle,
                  },
                ]}
              >
                <ThemedText
                  variant="bodySm"
                  style={{
                    flex: 1,
                    fontWeight: "700",
                    color: !selectedCity ? colors.primary : colors.text,
                  }}
                >
                  Todas as cidades ({totalCount})
                </ThemedText>
                {!selectedCity ? (
                  <Check size={18} color={colors.primary} />
                ) : null}
              </Pressable>

              {availableCities.map((c) => {
                const selected = selectedCity === c.label;
                return (
                  <Pressable
                    key={c.label}
                    onPress={() => {
                      setSelectedCity(c.label);
                      setCityModalOpen(false);
                    }}
                    style={[
                      styles.modalOptionRow,
                      {
                        backgroundColor: selected
                          ? colorWithAlpha(colors.primary, 0.12)
                          : "transparent",
                        borderColor: selected
                          ? colorWithAlpha(colors.primary, 0.4)
                          : colors.borderSubtle,
                      },
                    ]}
                  >
                    <ThemedText
                      variant="bodySm"
                      style={{
                        flex: 1,
                        fontWeight: "600",
                        color: selected ? colors.primary : colors.text,
                      }}
                    >
                      {c.label}
                    </ThemedText>
                    <ThemedText variant="caption" muted>
                      {c.count} cliente{c.count === 1 ? "" : "s"}
                    </ThemedText>
                    {selected ? (
                      <Check size={18} color={colors.primary} />
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeScreen>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  header: {
    gap: 12,
    paddingBottom: 8,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 8,
  },
  kpiWrapper: {
    flex: 1,
    minWidth: 0,
  },
  kpiInner: {
    padding: 11,
  },
  kpiIconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  searchControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: "transparent",
    minHeight: 46,
    fontSize: 14,
  },
  clearBtn: {
    padding: 4,
  },
  sortBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipsScroll: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  chipInnerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chipCountPill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  activeSummaryBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: MOBILE_TAB_SCROLL_BOTTOM,
    paddingTop: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 12,
    paddingBottom: 8,
  },
  sectionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  sectionLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  emptyCard: {
    marginTop: 20,
  },
  emptyInner: {
    alignItems: "center",
    paddingVertical: 20,
    paddingHorizontal: 12,
    gap: 10,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  newBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    borderRadius: radiiPx.xl,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  modalOptions: {
    gap: 8,
  },
  modalOptionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
});
