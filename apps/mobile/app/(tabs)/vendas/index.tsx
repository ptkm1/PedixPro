import { moneyLabel } from "@/components/atoms/formatMoney";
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
import { HeaderIconButton } from "@/components/molecules/HeaderIconButton";
import { SalesOrderCard } from "@/components/molecules/SalesOrderCard";
import { useAuth } from "@/context/AuthContext";
import {
  type EnrichedSaleItem,
  type SaleFilterId,
  type SaleSortId,
  useSalesScreen,
} from "@/hooks/screens/useSalesScreen";
import { useTheme } from "@/lib/theme";
import { colorWithAlpha } from "@/lib/theme/colorAlpha";
import { radiiPx } from "@pedidos/design-tokens";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudOff,
  RotateCcw,
  Search,
  ShoppingBag,
  TrendingUp,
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

type SaleSection = {
  title: string;
  subtitle?: string;
  data: EnrichedSaleItem[];
};

const SORT_OPTIONS: Array<{
  id: SaleSortId;
  label: string;
  description: string;
}> = [
  {
    id: "recent",
    label: "Mais recentes",
    description: "Pedidos mais novos primeiro, agrupados por dia",
  },
  {
    id: "oldest",
    label: "Mais antigas",
    description: "Do pedido mais antigo ao mais novo",
  },
  {
    id: "highest",
    label: "Maior valor",
    description: "Prioriza os pedidos de maior ticket",
  },
  {
    id: "lowest",
    label: "Menor valor",
    description: "Começa pelos pedidos de menor valor",
  },
  {
    id: "customer_asc",
    label: "Cliente (A–Z)",
    description: "Ordena pelo nome do cliente",
  },
];

function compactMoney(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return moneyLabel(0);
  if (n >= 1_000_000) {
    return `R$ ${(n / 1_000_000).toLocaleString("pt-BR", {
      maximumFractionDigits: 1,
    })} mi`;
  }
  if (n >= 1_000) {
    return `R$ ${(n / 1_000).toLocaleString("pt-BR", {
      maximumFractionDigits: 1,
    })} mil`;
  }
  return moneyLabel(n);
}

function daySectionLabel(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "Sem data";
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const date0 = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round(
    (today0.getTime() - date0.getTime()) / (24 * 60 * 60 * 1000),
  );
  if (diffDays === 0) return "Hoje";
  if (diffDays === 1) return "Ontem";
  return date.toLocaleDateString(
    "pt-BR",
    date.getFullYear() === now.getFullYear()
      ? { day: "2-digit", month: "short" }
      : { day: "2-digit", month: "short", year: "numeric" },
  );
}

function sectionSubtitle(data: EnrichedSaleItem[]): string {
  const confirmedTotal = data.reduce(
    (acc, item) => (item.isConfirmed ? acc + item.total : acc),
    0,
  );
  const countLabel = `${data.length} ${data.length === 1 ? "pedido" : "pedidos"}`;
  return confirmedTotal > 0
    ? `${countLabel} · ${moneyLabel(confirmedTotal)}`
    : countLabel;
}

function SalesKpiPill({
  icon: Icon,
  label,
  value,
  subValue,
  accent,
  active,
  onPress,
}: {
  icon: typeof ShoppingBag;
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

export default function VendasListScreen() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const {
    enrichedOrders,
    totalCount,
    stats,
    search,
    setSearch,
    filter,
    setFilter,
    sortBy,
    setSortBy,
    isLoading,
    isRefetching,
    refetch,
    pending,
    dead,
    goQuickSale,
    goRepeatSale,
    goOfflineQueue,
    openOrder,
    repeatOrder,
    shareOrderPdf,
    pdfPendingId,
  } = useSalesScreen();

  const showSeller = user?.role !== "SELLER";

  const filterChips = useMemo<
    Array<{ id: SaleFilterId; label: string; count?: number }>
  >(
    () => [
      { id: "all", label: "Todos", count: stats.total },
      { id: "today", label: "Hoje", count: stats.todayCount },
      { id: "last7", label: "7 dias", count: stats.last7Count },
      { id: "last30", label: "30 dias", count: stats.last30Count },
      { id: "confirmed", label: "Confirmados", count: stats.confirmedCount },
      { id: "pending", label: "Pendentes", count: stats.pendingCount },
      ...(stats.draftCount > 0
        ? [
            {
              id: "draft" as const,
              label: "Rascunhos",
              count: stats.draftCount,
            },
          ]
        : []),
      ...(stats.cancelledCount > 0
        ? [
            {
              id: "cancelled" as const,
              label: "Cancelados",
              count: stats.cancelledCount,
            },
          ]
        : []),
      ...(stats.mineCount > 0 && stats.mineCount < stats.total
        ? [
            {
              id: "mine" as const,
              label: "Minhas vendas",
              count: stats.mineCount,
            },
          ]
        : []),
    ],
    [stats],
  );

  const sections = useMemo<SaleSection[]>(() => {
    if (enrichedOrders.length === 0) return [];

    if (sortBy === "recent") {
      const groups = new Map<string, EnrichedSaleItem[]>();
      for (const item of enrichedOrders) {
        const title = daySectionLabel(item.order.createdAt);
        const group = groups.get(title) ?? [];
        group.push(item);
        groups.set(title, group);
      }
      return [...groups.entries()].map(([title, data]) => ({
        title,
        subtitle: sectionSubtitle(data),
        data,
      }));
    }

    return [
      {
        title: SORT_OPTIONS.find((s) => s.id === sortBy)?.label ?? "Pedidos",
        subtitle: sectionSubtitle(enrichedOrders),
        data: enrichedOrders,
      },
    ];
  }, [enrichedOrders, sortBy]);

  const activeSortLabel =
    SORT_OPTIONS.find((s) => s.id === sortBy)?.label ?? "Mais recentes";
  const hasActualFilters = filter !== "all" || Boolean(search.trim());
  const hasActiveFilters = hasActualFilters || sortBy !== "recent";
  const showFilteredEmpty = totalCount > 0 && hasActualFilters;
  const queueCount = pending + dead;

  const listHeader = (
    <View style={styles.header}>
      {/* Fila offline */}
      {queueCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${queueCount} pedidos na fila offline. Toque para revisar.`}
          onPress={goOfflineQueue}
          style={({ pressed }) => ({ opacity: pressed ? 0.88 : 1 })}
        >
          <GlassSurface
            padded={false}
            radius={radiiPx.lg}
            style={{
              borderColor: colorWithAlpha(colors.warning, 0.42),
            }}
          >
            <View style={styles.queueInner}>
              <View
                style={[
                  styles.queueIcon,
                  {
                    backgroundColor: colorWithAlpha(colors.warning, 0.15),
                  },
                ]}
              >
                <CloudOff size={17} color={colors.warning} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText
                  variant="bodySm"
                  style={{ fontWeight: "700" }}
                  numberOfLines={1}
                >
                  {queueCount} {queueCount === 1 ? "pedido" : "pedidos"} na fila
                  offline
                </ThemedText>
                <ThemedText variant="caption" muted numberOfLines={1}>
                  {dead > 0
                    ? `${dead} com erro · toque para revisar`
                    : "Aguardando sincronização · toque para revisar"}
                </ThemedText>
              </View>
              <ChevronRight size={18} color={colors.iconMuted} />
            </View>
          </GlassSurface>
        </Pressable>
      ) : null}

      {/* KPIs */}
      <View style={styles.kpiRow}>
        <SalesKpiPill
          icon={ShoppingBag}
          label="Pedidos"
          value={stats.total}
          subValue={`${stats.todayCount} hoje`}
          accent={colors.primary}
          active={filter === "all"}
          onPress={() => setFilter("all")}
        />
        <SalesKpiPill
          icon={TrendingUp}
          label="Faturamento 30d"
          value={compactMoney(stats.last30Revenue)}
          subValue={`Ticket ${compactMoney(stats.ticket30d)}`}
          accent={colors.success}
          active={filter === "last30"}
          onPress={() =>
            setFilter(filter === "last30" ? "all" : "last30")
          }
        />
        <SalesKpiPill
          icon={stats.pendingCount > 0 ? AlertTriangle : CheckCircle2}
          label="Pendentes"
          value={stats.pendingCount}
          subValue={
            stats.pendingCount > 0
              ? `${compactMoney(stats.pendingAmount)} em análise`
              : "Nada em análise"
          }
          accent={
            stats.pendingCount > 0 ? colors.warning : colors.success
          }
          active={filter === "pending"}
          onPress={() =>
            setFilter(filter === "pending" ? "all" : "pending")
          }
        />
      </View>

      {/* Busca + ordenação */}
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
            placeholder="Cliente, nº do pedido, cidade, produto…"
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
          accessibilityLabel={`Ordenar vendas. Atual: ${activeSortLabel}`}
          onPress={() => setSortSheetOpen(true)}
          style={[
            styles.sortBtn,
            {
              backgroundColor:
                sortBy !== "recent"
                  ? colorWithAlpha(colors.primary, 0.16)
                  : colors.searchBackground,
              borderColor:
                sortBy !== "recent" ? colors.primary : colors.inputBorder,
            },
          ]}
        >
          <ArrowUpDown size={18} color={colors.primary} />
        </Pressable>
      </View>

      {/* Chips de filtro */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsScroll}
      >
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

      {/* Resumo do filtro ativo */}
      {totalCount > 0 && hasActiveFilters ? (
        <View style={styles.activeSummaryBar}>
          <ThemedText variant="caption" muted style={{ flex: 1 }}>
            Exibindo{" "}
            <ThemedText variant="caption" style={{ fontWeight: "700" }}>
              {enrichedOrders.length}
            </ThemedText>{" "}
            de {totalCount} · {activeSortLabel}
          </ThemedText>
          {hasActualFilters ? (
            <Pressable
              onPress={() => {
                setFilter("all");
                setSearch("");
                setSortBy("recent");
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
      ) : null}
    </View>
  );

  return (
    <SafeScreen variant="tab">
      <MobileHeader
        title="Vendas"
        subtitle={`${totalCount} ${totalCount === 1 ? "pedido" : "pedidos"} · ${
          stats.confirmedCount
        } confirmado${stats.confirmedCount === 1 ? "" : "s"}`}
        rightAction={
          <View style={styles.headerActions}>
            <HeaderIconButton
              accessibilityLabel="Repetir uma venda anterior"
              onPress={goRepeatSale}
            >
              <RotateCcw color={colors.primary} size={20} />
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
            keyExtractor={(item) => item.order.id}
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
                    <ShoppingBag size={26} color={colors.primary} />
                  </View>
                  <ThemedText
                    variant="titleSm"
                    style={{ fontWeight: "700", textAlign: "center" }}
                  >
                    {showFilteredEmpty
                      ? "Nenhum pedido encontrado"
                      : "Nenhuma venda registrada"}
                  </ThemedText>
                  <ThemedText
                    variant="bodySm"
                    muted
                    style={{ textAlign: "center" }}
                  >
                    {showFilteredEmpty
                      ? "Tente ajustar os filtros ou buscar por cliente, número do pedido, cidade ou produto."
                      : "As vendas lançadas no app aparecem aqui, com status, valores e ações rápidas."}
                  </ThemedText>
                  {showFilteredEmpty ? (
                    <ThemedButton
                      variant="outline"
                      onPress={() => {
                        setFilter("all");
                        setSearch("");
                        setSortBy("recent");
                      }}
                      style={{ marginTop: 6 }}
                    >
                      Limpar filtros
                    </ThemedButton>
                  ) : (
                    <ThemedButton onPress={goQuickSale} style={{ marginTop: 6 }}>
                      <View style={styles.newBtnInner}>
                        <ShoppingBag
                          color={colors.primaryForeground}
                          size={18}
                        />
                        <ThemedText
                          style={{
                            color: colors.primaryForeground,
                            fontWeight: "700",
                          }}
                        >
                          Nova venda
                        </ThemedText>
                      </View>
                    </ThemedButton>
                  )}
                </View>
              </GlassSurface>
            }
            renderItem={({ item }) => (
              <SalesOrderCard
                item={item}
                showSeller={showSeller}
                pdfPending={pdfPendingId === item.order.id}
                onPress={() => openOrder(item.order.id)}
                onPressRepeat={() => repeatOrder(item.order.id)}
                onPressPdf={() => void shareOrderPdf(item.order)}
              />
            )}
          />
        </KeyboardAvoidingScreen>
      )}

      {/* Modal de ordenação */}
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
                Ordenar vendas por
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
  queueInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 11,
  },
  queueIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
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
