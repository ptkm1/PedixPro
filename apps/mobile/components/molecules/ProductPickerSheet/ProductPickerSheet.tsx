import { ThemedTextInput } from "@/components/atoms/ThemedTextInput";
import {
  ProductCatalogTile,
  type CatalogTileProduct,
} from "@/components/organisms/ProductCatalogTile";
import { CATALOG_SEARCH_PLACEHOLDER } from "@/lib/catalog-search";
import { useTheme } from "@/lib/theme";
import { ScanBarcode, Search, SlidersHorizontal, X } from "lucide-react-native";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type ProductPickerChoice = {
  title: string;
  subtitle: string;
  loading?: boolean;
  rows: {
    id: string;
    title: string;
    detail?: string | null;
    trailing: string;
  }[];
  onSelect: (id: string) => void;
  onBack: () => void;
};

export type ProductPickerSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Escolha extra (ex.: tabela de preço) desenhada dentro deste sheet, sem outro Modal. */
  choice?: ProductPickerChoice | null;
  products: CatalogTileProduct[];
  emptyMessage: string;
  productQuery: string;
  onProductQueryChange: (q: string) => void;
  filterActive?: boolean;
  onOpenFilters: () => void;
  onOpenBarcode?: () => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (productId: string) => void;
  qtyByProductId: Record<string, number>;
  onAddPress: (product: CatalogTileProduct) => void;
  onQtyChange: (product: CatalogTileProduct, qty: number) => void;
  listTileWidth: number;
};

/**
 * Bottom sheet de catálogo para a etapa Produtos (busca + lista + concluir).
 * Só deve ser montado quando `visible` — evita Modal/FlatList no mount da tela.
 */
export function ProductPickerSheet({
  visible,
  onClose,
  choice,
  products,
  emptyMessage,
  productQuery,
  onProductQueryChange,
  filterActive,
  onOpenFilters,
  onOpenBarcode,
  favoriteIds,
  onToggleFavorite,
  qtyByProductId,
  onAddPress,
  onQtyChange,
  listTileWidth,
}: ProductPickerSheetProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const innerW = Math.max(280, width - 28);
  const tileW = Math.min(
    Number.isFinite(listTileWidth) && listTileWidth > 0
      ? listTileWidth
      : innerW,
    innerW,
  );

  if (!visible) return null;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Fechar seleção de produtos"
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.text }]}>
              {choice ? choice.title : "Selecionar produto"}
            </Text>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityLabel="Fechar"
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <X size={18} color={colors.textSecondary} strokeWidth={2.4} />
            </Pressable>
          </View>

          {choice ? (
            <Text style={[styles.choiceSubtitle, { color: colors.textMuted }]} numberOfLines={2}>
              {choice.subtitle}
            </Text>
          ) : null}

          {choice ? null : (
          <View
            style={[
              styles.searchRow,
              {
                backgroundColor: colors.searchBackground,
                borderColor: colors.inputBorder,
              },
            ]}
          >
            <View style={styles.searchIconWrap}>
              <Search size={18} color={colors.iconMuted} strokeWidth={2.2} />
            </View>
            <ThemedTextInput
              style={styles.searchInput}
              placeholder={CATALOG_SEARCH_PLACEHOLDER}
              value={productQuery}
              onChangeText={onProductQueryChange}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
            />
            {productQuery.length > 0 ? (
              <Pressable
                style={styles.iconBtn}
                onPress={() => onProductQueryChange("")}
                accessibilityLabel="Limpar busca"
                hitSlop={8}
              >
                <X size={18} color={colors.textSecondary} strokeWidth={2.4} />
              </Pressable>
            ) : null}
            <Pressable
              style={styles.iconBtn}
              onPress={onOpenFilters}
              accessibilityLabel="Filtros"
            >
              <SlidersHorizontal
                size={20}
                color={colors.primary}
                strokeWidth={2.2}
              />
              {filterActive ? (
                <View
                  style={[
                    styles.filterBadge,
                    { backgroundColor: colors.primary },
                  ]}
                />
              ) : null}
            </Pressable>
            {onOpenBarcode ? (
              <Pressable
                style={[styles.scanBtn, { backgroundColor: colors.primary }]}
                onPress={onOpenBarcode}
                accessibilityLabel="Ler código de barras"
              >
                <ScanBarcode
                  size={20}
                  color={colors.primaryForeground}
                  strokeWidth={2.2}
                />
              </Pressable>
            ) : null}
          </View>
          )}

          {choice ? (
            <FlatList
              data={choice.loading ? [] : choice.rows}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                choice.loading ? (
                  <View style={styles.choiceLoading}>
                    <ActivityIndicator color={colors.primary} />
                    <Text style={[styles.empty, { color: colors.textMuted }]}>
                      Carregando tabelas…
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.empty, { color: colors.textMuted }]}>
                    Nenhuma opção disponível.
                  </Text>
                )
              }
              renderItem={({ item }) => (
                <Pressable
                  style={[styles.choiceRow, { borderColor: colors.border }]}
                  onPress={() => choice.onSelect(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                >
                  <View style={styles.choiceCopy}>
                    <Text style={[styles.choiceTitle, { color: colors.text }]}>
                      {item.title}
                    </Text>
                    {item.detail ? (
                      <Text style={[styles.choiceDetail, { color: colors.primary }]}>
                        {item.detail}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={[styles.choiceTrailing, { color: colors.success }]}>
                    {item.trailing}
                  </Text>
                </Pressable>
              )}
            />
          ) : (
            <FlatList
              data={products}
              keyExtractor={(item) => item.id}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              ListEmptyComponent={
                <Text style={[styles.empty, { color: colors.textMuted }]}>
                  {emptyMessage}
                </Text>
              }
              renderItem={({ item: p }) => (
                <ProductCatalogTile
                  variant="list"
                  tileWidth={tileW}
                  product={p}
                  favorite={favoriteIds.has(p.id)}
                  onToggleFavorite={() => onToggleFavorite(p.id)}
                  onAddPress={() => onAddPress(p)}
                  onQtyChange={(qty) => onQtyChange(p, qty)}
                  qtyInCart={qtyByProductId[p.id]}
                />
              )}
            />
          )}

          <Pressable
            style={[styles.confirmBtn, { backgroundColor: colors.primary }]}
            onPress={choice ? choice.onBack : onClose}
            accessibilityLabel={
              choice ? "Voltar aos produtos" : "Concluir seleção de produtos"
            }
          >
            <Text
              style={[styles.confirmTxt, { color: colors.primaryForeground }]}
            >
              {choice ? "Voltar aos produtos" : "Concluir"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  sheet: {
    flex: 88,
    minHeight: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 14,
    gap: 10,
    overflow: "hidden",
  },
  handle: {
    alignSelf: "center",
    width: 44,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingLeft: 4,
    overflow: "hidden",
  },
  searchIconWrap: {
    width: 36,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  searchInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: "transparent",
    minHeight: 44,
  },
  iconBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  scanBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  list: { flex: 1 },
  listContent: { gap: 8, paddingBottom: 8, paddingTop: 4 },
  empty: {
    textAlign: "center",
    paddingVertical: 28,
    fontSize: 14,
  },
  confirmBtn: {
    paddingVertical: 10,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmTxt: {
    fontSize: 14,
    fontWeight: "800",
  },
  choiceSubtitle: {
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 2,
  },
  choiceLoading: {
    alignItems: "center",
    gap: 12,
    paddingTop: 28,
  },
  choiceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  choiceCopy: { flex: 1, gap: 2 },
  choiceTitle: { fontSize: 15, fontWeight: "700" },
  choiceDetail: { fontSize: 12, fontWeight: "700" },
  choiceTrailing: { fontSize: 15, fontWeight: "800" },
});
