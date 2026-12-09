import {
    KeyboardAvoidingScreen,
    MobileHeader,
    SafeScreen,
} from "@/components/layout";
import { AppToast } from "@/components/molecules/AppToast";
import { CartBottomSheet } from "@/components/molecules/CartBottomSheet";
import { CatalogFiltersModal } from "@/components/molecules/CatalogFiltersModal";
import { DiscountSheet } from "@/components/molecules/DiscountSheet";
import { DeliveryRecipientCard } from "@/components/molecules/DeliveryRecipientCard";
import { OrderFlowStepper } from "@/components/molecules/OrderFlowStepper";
import { OrderSummaryPanel } from "@/components/molecules/OrderSummaryPanel";
import { ProductPickerSheet } from "@/components/molecules/ProductPickerSheet";
import { QuantityStepper } from "@/components/molecules/QuantityStepper";
import type { CartLine } from "@/lib/sale/types";
import { formatCustomerCode } from "@pedidos/shared";
import {
    ChevronDown,
    ChevronRight,
    ChevronUp,
    ClipboardCheck,
    Package,
    Percent,
    Search,
    ShoppingCart,
    Trash2,
    X,
} from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    Keyboard,
    Modal,
    Pressable,
    ScrollView,
    Text,
    View,
} from "react-native";
import { BarcodeScannerModal } from "../components/BarcodeScannerModal";
import { ThemedTextInput } from "../components/atoms/ThemedTextInput";
import { fmtMoney } from "../components/atoms/formatMoney";
import { useQuickSaleScreen } from "../hooks/screens/useQuickSaleScreen";
import { useThemedStyles } from "../hooks/useThemedStyles";
import type { SaleProduct } from "../lib/sale/types";
import { useTheme } from "../lib/theme";
import { createQuickSaleStyles } from "@/styles/quick-sale.styles";

export default function QuickSaleScreen() {
  const styles = useThemedStyles(createQuickSaleStyles);
  const { colors } = useTheme();
  const s = useQuickSaleScreen();
  const { catalog, layout } = s;

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [cartExpanded, setCartExpanded] = useState(false);
  const [discountLine, setDiscountLine] = useState<CartLine | null>(null);
  const [activeSearchField, setActiveSearchField] = useState<string | null>(
    null,
  );

  const confirmCustomerSearch = (field: string) => {
    Keyboard.dismiss();
    setActiveSearchField(field);
    s.searchCustomers();
  };

  const hasCart = s.cartLines.length > 0;
  const filterActive =
    catalog.categoryFilterIds.length > 0 ||
    catalog.supplierFilterIds.length > 0;
  const cartItemCount = useMemo(
    () => s.cartLines.reduce((acc, line) => acc + line.qty, 0),
    [s.cartLines],
  );
  const liveDiscountLine = useMemo(() => {
    if (!discountLine) return null;
    return (
      s.cartLines.find((l) => l.productId === discountLine.productId) ?? null
    );
  }, [discountLine, s.cartLines]);

  useEffect(() => {
    if (discountLine && !liveDiscountLine) setDiscountLine(null);
  }, [discountLine, liveDiscountLine]);

  const setProductQty = (p: SaleProduct, qty: number) => {
    s.setCartQty(p, qty);
  };

  const qtyMaxForLine = (line: CartLine) => {
    const p = s.cartProductStub(line);
    if (
      p.blockSaleWhenOutOfStock &&
      typeof p.stockQty === "number" &&
      Number.isFinite(p.stockQty)
    ) {
      return Math.max(0, Math.floor(p.stockQty));
    }
    return undefined;
  };

  useEffect(() => {
    if (!hasCart) {
      setCartExpanded(false);
      setDiscountLine(null);
    }
  }, [hasCart]);

  useEffect(() => {
    if (s.tab !== "produtos") setProductPickerOpen(false);
  }, [s.tab]);

  useEffect(() => {
    if (!s.customerSearchLoading) setActiveSearchField(null);
  }, [s.customerSearchLoading]);

  const footerHeight = useMemo(() => {
    const padBottom = Math.max(s.insets.bottom, 12);
    // Barra compacta (~52) + CTA (56) + gaps — sem painel peek ocupando catálogo
    let h = 10 + padBottom + 56;
    if (s.err || s.creditBlockedCheckout) h += 28;
    if (hasCart && s.tab === "produtos") h += 52 + 8;
    return h;
  }, [
    s.insets.bottom,
    s.err,
    s.creditBlockedCheckout,
    hasCart,
    s.tab,
  ]);

  const toastBottom = footerHeight + 8;

  const flowStepper = (
    <OrderFlowStepper
      activeId={s.tab}
      onStepPress={(id) => s.goTab(id)}
      isStepLocked={(id) =>
        id !== "clientes" && !s.customerId
          ? true
          : id === "finalizar" && !s.canAccessFinalize
      }
    />
  );

  const creditBlock =
    s.customerId && s.creditInfo ? (
      <View
        style={[
          styles.creditBanner,
          s.creditInfo.effectiveAction === "BLOCK"
            ? styles.creditBannerDanger
            : styles.creditBannerWarn,
        ]}
      >
        <Text style={styles.creditBannerTitle}>Situação de crédito</Text>
        {s.creditInfo.creditBlocked ? (
          <Text style={styles.creditBannerTxt}>
            • Cliente bloqueado pelo escritório.
          </Text>
        ) : null}
        <Text style={styles.creditBannerTxt}>
          • Em aberto: R$ {fmtMoney(s.creditInfo.openBalance)}
          {s.creditInfo.creditLimit != null
            ? ` · Limite R$ ${fmtMoney(s.creditInfo.creditLimit)}`
            : ""}
        </Text>
        {s.creditInfo.overdueCount > 0 ? (
          <Text style={styles.creditBannerTxt}>
            • {s.creditInfo.overdueCount} título(s) vencido(s) · R${" "}
            {fmtMoney(s.creditInfo.overdueAmount)}
          </Text>
        ) : null}
        {s.creditInfo.violations.map((v, i) => (
          <Text key={`${v.code}-${i}`} style={styles.creditBannerTxt}>
            • {v.message}
          </Text>
        ))}
        {s.creditInfo.effectiveAction === "BLOCK" ? (
          <Text style={styles.creditBannerBold}>
            Não é possível confirmar este pedido.
          </Text>
        ) : s.creditInfo.effectiveAction === "APPROVAL" &&
          s.creditInfo.violations.length > 0 ? (
          <Text style={styles.creditBannerBold}>
            Este pedido pode ser enviado para aprovação no escritório.
          </Text>
        ) : null}
      </View>
    ) : s.creditLoading && s.customerId ? (
      <ActivityIndicator
        style={{ marginVertical: 10 }}
        color={colors.primary}
      />
    ) : null;

  const clientesTab = (
    <ScrollView
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
    >
      {!s.selectedCustomer ? (
        <>
          <Text style={styles.sectionTitle}>Identificar cliente</Text>
          <Text style={styles.microHint}>
            A venda só pode ser iniciada após selecionar um cliente.
          </Text>
          <View style={styles.formGrid}>
            <View style={styles.formFieldHalf}>
              <Text style={styles.fieldLabel}>Código / busca</Text>
              <View style={styles.customerSearchField}>
                <ThemedTextInput
                  style={styles.customerSearchInput}
                  value={s.customerSearch.code}
                  onChangeText={(code) =>
                    s.setCustomerSearch((prev) => ({ ...prev, code }))
                  }
                  onSubmitEditing={() => confirmCustomerSearch("code")}
                  returnKeyType="search"
                  placeholder="Código ou nome"
                  autoCapitalize="none"
                />
                <Pressable
                  style={styles.customerSearchBtn}
                  onPress={() => confirmCustomerSearch("code")}
                  accessibilityRole="button"
                  accessibilityLabel="Pesquisar por código ou nome"
                >
                  {s.customerSearchLoading && activeSearchField === "code" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Search size={20} color={colors.primary} strokeWidth={2.4} />
                  )}
                </Pressable>
              </View>
            </View>
            <View style={styles.formFieldHalf}>
              <Text style={styles.fieldLabel}>CNPJ / CPF</Text>
              <View style={styles.customerSearchField}>
                <ThemedTextInput
                  style={styles.customerSearchInput}
                  value={s.customerSearch.document}
                  onChangeText={(document) =>
                    s.setCustomerSearch((prev) => ({ ...prev, document }))
                  }
                  placeholder="00.000.000/0000-00"
                  keyboardType="number-pad"
                />
                <Pressable
                  style={styles.customerSearchBtn}
                  onPress={() => confirmCustomerSearch("document")}
                  accessibilityRole="button"
                  accessibilityLabel="Pesquisar por CNPJ ou CPF"
                >
                  {s.customerSearchLoading && activeSearchField === "document" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Search size={20} color={colors.primary} strokeWidth={2.4} />
                  )}
                </Pressable>
              </View>
            </View>
            <View style={styles.formFieldFull}>
              <Text style={styles.fieldLabel}>Razão social</Text>
              <View style={styles.customerSearchField}>
                <ThemedTextInput
                  style={styles.customerSearchInput}
                  value={s.customerSearch.legalName}
                  onChangeText={(legalName) =>
                    s.setCustomerSearch((prev) => ({ ...prev, legalName }))
                  }
                  onSubmitEditing={() => confirmCustomerSearch("legalName")}
                  returnKeyType="search"
                />
                <Pressable
                  style={styles.customerSearchBtn}
                  onPress={() => confirmCustomerSearch("legalName")}
                  accessibilityRole="button"
                  accessibilityLabel="Pesquisar por razão social"
                >
                  {s.customerSearchLoading && activeSearchField === "legalName" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Search size={20} color={colors.primary} strokeWidth={2.4} />
                  )}
                </Pressable>
              </View>
            </View>
            <View style={styles.formFieldFull}>
              <Text style={styles.fieldLabel}>Nome fantasia</Text>
              <View style={styles.customerSearchField}>
                <ThemedTextInput
                  style={styles.customerSearchInput}
                  value={s.customerSearch.tradeName}
                  onChangeText={(tradeName) =>
                    s.setCustomerSearch((prev) => ({ ...prev, tradeName }))
                  }
                  onSubmitEditing={() => confirmCustomerSearch("tradeName")}
                  returnKeyType="search"
                />
                <Pressable
                  style={styles.customerSearchBtn}
                  onPress={() => confirmCustomerSearch("tradeName")}
                  accessibilityRole="button"
                  accessibilityLabel="Pesquisar por nome fantasia"
                >
                  {s.customerSearchLoading && activeSearchField === "tradeName" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Search size={20} color={colors.primary} strokeWidth={2.4} />
                  )}
                </Pressable>
              </View>
            </View>
            <View style={styles.formFieldFull}>
              <Text style={styles.fieldLabel}>Cidade</Text>
              <View style={styles.customerSearchField}>
                <ThemedTextInput
                  style={styles.customerSearchInput}
                  value={s.customerSearch.city}
                  onChangeText={(city) =>
                    s.setCustomerSearch((prev) => ({ ...prev, city }))
                  }
                  onSubmitEditing={() => confirmCustomerSearch("city")}
                  returnKeyType="search"
                />
                <Pressable
                  style={styles.customerSearchBtn}
                  onPress={() => confirmCustomerSearch("city")}
                  accessibilityRole="button"
                  accessibilityLabel="Pesquisar por cidade"
                >
                  {s.customerSearchLoading && activeSearchField === "city" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Search size={20} color={colors.primary} strokeWidth={2.4} />
                  )}
                </Pressable>
              </View>
            </View>
          </View>

          {s.lastCustomerEntity ? (
            <Pressable
              style={styles.lastCustomerBtn}
              onPress={() => s.selectCustomer(s.lastCustomerEntity!.id)}
            >
              <Text style={styles.lastCustomerTxt}>
                Último:{" "}
                {s.lastCustomerEntity.tradeName || s.lastCustomerEntity.name}
              </Text>
            </Pressable>
          ) : null}

          <Text style={styles.subSection}>
            Resultados ({s.filteredCustomers.length})
          </Text>
          {s.customersLoading || s.customerSearchLoading ? (
            <View style={styles.customerSearchLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.customerSearchLoadingTxt}>
                Buscando clientes…
              </Text>
            </View>
          ) : (
            s.filteredCustomers.slice(0, 40).map((c) => (
            <Pressable
              key={c.id}
              style={styles.customerResultRow}
              onPress={() => s.selectCustomer(c.id)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.customerResultName}>
                  {c.tradeName || c.name}
                </Text>
                <Text style={styles.customerResultMeta}>
                  {s.formatDoc(c)}
                  {c.city ? ` · ${c.city}${c.state ? `/${c.state}` : ""}` : ""}
                </Text>
              </View>
            </Pressable>
            ))
          )}
          {!s.customersLoading &&
          !s.customerSearchLoading &&
          s.filteredCustomers.length === 0 ? (
            <Text style={styles.warn}>Nenhum cliente encontrado.</Text>
          ) : null}
          {s.customerSearchError ? (
            <Text style={styles.warn}>
              {s.customerSearchError instanceof Error
                ? s.customerSearchError.message
                : "Não foi possível pesquisar clientes."}
            </Text>
          ) : null}
        </>
      ) : (
        <>
          {creditBlock}
          <View style={styles.selectedCard}>
            <View style={styles.selectedCardHeader}>
              <Text style={styles.sectionTitle}>Cliente do pedido</Text>
              <Pressable
                onPress={s.clearCustomer}
                hitSlop={10}
                accessibilityLabel="Trocar cliente"
              >
                <X size={22} color={colors.danger} />
              </Pressable>
            </View>

            <DeliveryRecipientCard
              customer={s.selectedCustomer}
              variant="flat"
            />

            <View style={[styles.formGrid, { marginTop: 12 }]}>
              <View style={styles.formFieldHalf}>
                <Text style={styles.fieldLabel}>Código</Text>
                <Text style={styles.readonlyValue}>
                  {formatCustomerCode(s.selectedCustomer)}
                </Text>
              </View>
              <View style={styles.formFieldHalf}>
                <Text style={styles.fieldLabel}>Documento</Text>
                <Text style={styles.readonlyValue}>
                  {s.formatDoc(s.selectedCustomer)}
                </Text>
              </View>
            </View>

            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
              Condição de pagamento
            </Text>
            <Pressable
              style={styles.selectBtn}
              onPress={() => s.setPaymentPickerOpen(true)}
            >
              <Text style={styles.selectBtnTxt} numberOfLines={1}>
                {s.selectedPaymentCondition
                  ? `${s.selectedPaymentCondition.code} - ${s.selectedPaymentCondition.name}`
                  : "Selecione…"}
              </Text>
              <ChevronDown size={18} color={colors.textSecondary} />
            </Pressable>

            {s.canPickSeller ? (
              <>
                <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
                  Vendedor responsável
                </Text>
                <Pressable
                  style={styles.selectBtn}
                  onPress={() => s.setSellerPickerOpen(true)}
                >
                  <Text style={styles.selectBtnTxt} numberOfLines={2}>
                    {s.assignedSellerLabel ?? "Venda Direta"}
                  </Text>
                  <ChevronDown size={18} color={colors.textSecondary} />
                </Pressable>
              </>
            ) : null}

            {s.usableTables.length > 0 ? (
              <>
                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                  Tabela de preço
                </Text>
                <Pressable
                  style={styles.selectBtn}
                  onPress={() => s.setPriceTablePickerOpen(true)}
                >
                  <Text style={styles.selectBtnTxt} numberOfLines={1}>
                    {s.selectedPriceTable
                      ? s.selectedPriceTable.name
                      : "Selecione…"}
                  </Text>
                  <ChevronDown size={18} color={colors.textSecondary} />
                </Pressable>
              </>
            ) : null}

            <Text style={[styles.fieldLabel, { marginTop: 12 }]}>
              Operação do pedido
            </Text>
            <View style={styles.selectBtn}>
              <Text style={styles.selectBtnTxt}>1 - VENDA</Text>
            </View>

            <Pressable
              style={styles.creditLinkBtn}
              onPress={s.openCustomerCredit}
            >
              <Text style={styles.creditLinkTxt}>
                Mais informações / financeiro
              </Text>
            </Pressable>

            <Pressable
              style={[styles.finalBtn, { marginTop: 12 }]}
              onPress={() => s.goTab("produtos")}
            >
              <Text style={styles.finalTxt}>Continuar para produtos</Text>
            </Pressable>
          </View>
        </>
      )}
      <View style={{ height: 100 }} />
    </ScrollView>
  );

  const produtosTab = (
    <ScrollView
      contentContainerStyle={[
        styles.listContent,
        { paddingBottom: footerHeight + 24 },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      {s.selectedCustomer ? (
        <Text style={styles.customerChip}>
          {s.selectedCustomer.tradeName || s.selectedCustomer.name}
          {s.selectedPaymentCondition
            ? ` · ${s.selectedPaymentCondition.name}`
            : ""}
          {s.selectedPriceTable ? ` · ${s.selectedPriceTable.name}` : ""}
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>Produtos</Text>

      {hasCart ? (
        <View style={styles.cartSection}>
          {s.cartLines.map((line) => (
            <View key={line.productId} style={styles.cartRow}>
              <View style={styles.cartHead}>
                <Text style={styles.cartName} numberOfLines={2}>
                  {line.name}
                </Text>
                <Text style={styles.cartLineTotal}>
                  R$ {fmtMoney(s.cartLineTotal(line))}
                </Text>
              </View>
              <Text style={styles.cartMeta}>
                Unit. R$ {fmtMoney(line.effectiveUnitPrice)}
                {line.discountPercent > 0
                  ? ` · −${line.discountPercent}%`
                  : ""}
              </Text>
              <View style={styles.produtosLineActions}>
                <QuantityStepper
                  compact
                  value={line.qty}
                  min={0}
                  max={qtyMaxForLine(line)}
                  onChange={(qty) =>
                    s.setCartQty(s.cartProductStub(line), qty)
                  }
                />
                <View style={styles.cartActionSpacer} />
                <Pressable
                  style={[
                    styles.discBtn,
                    line.discountPercent > 0 && styles.discBtnOn,
                    line.maxSellerDiscountPercent <= 0 && styles.discBtnDis,
                  ]}
                  disabled={line.maxSellerDiscountPercent <= 0}
                  onPress={() => setDiscountLine(line)}
                  accessibilityLabel={
                    line.maxSellerDiscountPercent <= 0
                      ? `${line.name} sem desconto permitido`
                      : line.discountPercent > 0
                        ? `Alterar desconto de ${line.name}, ${line.discountPercent}%`
                        : `Aplicar desconto em ${line.name}`
                  }
                >
                  <Percent
                    size={14}
                    color={
                      line.discountPercent > 0
                        ? colors.primaryForeground
                        : colors.warning
                    }
                    strokeWidth={2.6}
                  />
                  <Text
                    style={[
                      styles.discBtnTxt,
                      line.discountPercent > 0 && styles.discBtnTxtOn,
                    ]}
                  >
                    {line.maxSellerDiscountPercent <= 0
                      ? "Sem desconto"
                      : line.discountPercent > 0
                        ? `Desconto ${line.discountPercent}%`
                        : "Aplicar desconto"}
                  </Text>
                </Pressable>
                <Pressable
                  hitSlop={8}
                  onPress={() => s.setCartQty(s.cartProductStub(line), 0)}
                  accessibilityLabel={`Remover ${line.name}`}
                  style={styles.iconBtn}
                >
                  <Trash2 size={18} color={colors.danger} strokeWidth={2.2} />
                </Pressable>
              </View>
            </View>
          ))}
          <View style={styles.cartTotalRow}>
            <Text style={styles.cartTotalLabel}>Total</Text>
            <Text style={styles.cartTotal}>
              R$ {fmtMoney(s.cartTotal)}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={styles.produtosEmptyHint}>
          Nenhum produto neste pedido ainda. Toque abaixo para buscar no
          catálogo.
        </Text>
      )}

      <Pressable
        style={styles.addProductRow}
        onPress={() => setProductPickerOpen(true)}
        accessibilityLabel="Adicionar produto"
      >
        <View
          style={[
            styles.addProductIcon,
            { backgroundColor: colors.primaryMuted },
          ]}
        >
          <Package size={22} color={colors.primary} strokeWidth={2.2} />
        </View>
        <View style={styles.addProductCopy}>
          <Text style={styles.addProductTitle}>Adicionar produto</Text>
          <Text style={styles.addProductSub}>
            Buscar e incluir itens neste pedido
          </Text>
        </View>
        <ChevronRight size={20} color={colors.textMuted} strokeWidth={2.2} />
      </Pressable>
    </ScrollView>
  );

  const finalizarTab = (
    <ScrollView
      contentContainerStyle={styles.listContent}
      keyboardShouldPersistTaps="handled"
    >
      <OrderSummaryPanel
        customerName={
          s.selectedCustomer
            ? s.selectedCustomer.tradeName || s.selectedCustomer.name
            : null
        }
        documentLabel={
          s.selectedCustomer ? s.formatDoc(s.selectedCustomer) : null
        }
        paymentLabel={
          s.selectedPaymentCondition
            ? `${s.selectedPaymentCondition.code} - ${s.selectedPaymentCondition.name}`
            : null
        }
        priceTableLabel={s.selectedPriceTable?.name ?? null}
        deliveryCustomer={s.selectedCustomer}
        lines={s.cartLines}
        cartTotal={s.cartTotal}
        itemCount={cartItemCount}
        lineTotal={s.cartLineTotal}
        notes={s.notes}
        onNotesChange={s.setNotes}
        creditSlot={creditBlock}
        canOverrideUnitPrice={s.canOverrideUnitPrice}
        onUnitPriceChange={(line, unitPrice) =>
          s.setLineUnitPrice(line.productId, unitPrice)
        }
      />
      {!s.paymentConditionId ? (
        <Text style={styles.warn}>
          Selecione a condição de pagamento (aba Clientes) para confirmar.
        </Text>
      ) : null}
      {s.usableTables.length > 0 && !s.priceTableId ? (
        <Text style={styles.warn}>
          Selecione a tabela de preço (aba Clientes) para confirmar.
        </Text>
      ) : null}
      {s.creditBlockedCheckout ? (
        <Text style={styles.warn}>
          Pedido bloqueado pela política de crédito — o escritório precisa
          liberar o cliente antes de confirmar.
        </Text>
      ) : null}
      <View style={{ height: 120 }} />
    </ScrollView>
  );

  return (
    <SafeScreen variant="topOnly">
      <MobileHeader
        title="Digitação de pedidos"
        subtitle={
          s.selectedCustomer
            ? s.selectedCustomer.tradeName || s.selectedCustomer.name
            : "Selecione o cliente"
        }
        showBack
      />
      {flowStepper}
      <KeyboardAvoidingScreen style={styles.flex} offset={8}>
        {s.tab === "clientes" ? clientesTab : null}

        {s.tab === "produtos" ? produtosTab : null}

        {s.tab === "finalizar" ? finalizarTab : null}

        <AppToast
          visible={!!s.scanMsg}
          message={s.scanMsg ?? ""}
          tone={s.scanMsgOk ? "success" : "warning"}
          onDismiss={s.clearScanMsg}
          bottomOffset={toastBottom}
        />

        {(s.tab === "produtos" || s.tab === "finalizar") && (
          <View
            style={[
              styles.footer,
              { paddingBottom: Math.max(s.insets.bottom, 12) },
            ]}
          >
            {hasCart && s.tab === "produtos" ? (
              <Pressable
                style={styles.cartSummaryBtn}
                onPress={() => setCartExpanded(true)}
                accessibilityLabel="Expandir carrinho"
              >
                <ShoppingCart
                  size={18}
                  color={colors.primary}
                  strokeWidth={2.2}
                />
                <Text style={styles.cartSummaryText} numberOfLines={1}>
                  {cartItemCount} {cartItemCount === 1 ? "item" : "itens"}
                </Text>
                <Text style={styles.cartSummaryMeta} numberOfLines={1}>
                  R$ {fmtMoney(s.cartTotal)}
                </Text>
                <ChevronUp size={20} color={colors.textSecondary} />
              </Pressable>
            ) : null}

            {s.err ? <Text style={styles.errFoot}>{s.err}</Text> : null}
            {s.creditBlockedCheckout ? (
              <Text style={styles.errFoot}>
                Pedido bloqueado pela política de crédito.
              </Text>
            ) : null}

            {s.tab === "produtos" ? (
              <Pressable
                style={[
                  styles.finalBtn,
                  (!hasCart || !s.customerId) && styles.finalBtnDis,
                ]}
                disabled={!hasCart || !s.customerId}
                onPress={() => s.goTab("finalizar")}
              >
                <Text style={styles.finalTxt}>
                  Ir para finalizar · R$ {fmtMoney(s.cartTotal)}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                style={[
                  styles.finalBtn,
                  (!s.canFinalize || s.create.isPending) && styles.finalBtnDis,
                ]}
                disabled={!s.canFinalize || s.create.isPending}
                onPress={s.finalize}
              >
                {s.create.isPending ? (
                  <ActivityIndicator color={colors.primaryForeground} />
                ) : (
                  <View style={styles.finalInner}>
                    <ClipboardCheck
                      color={colors.primaryForeground}
                      size={22}
                      strokeWidth={2}
                    />
                    <Text style={styles.finalTxt}>
                      Confirmar pedido · R$ {fmtMoney(s.cartTotal)}
                    </Text>
                  </View>
                )}
              </Pressable>
            )}
          </View>
        )}

        <CartBottomSheet
          visible={cartExpanded && hasCart && s.tab === "produtos"}
          lines={s.cartLines}
          cartTotal={s.cartTotal}
          onClose={() => setCartExpanded(false)}
          onFinalize={() => {
            setCartExpanded(false);
            s.goTab("finalizar");
          }}
          canFinalize={hasCart && !!s.customerId}
          lineTotal={s.cartLineTotal}
          onQtyChange={(line, qty) =>
            s.setCartQty(s.cartProductStub(line), qty)
          }
          qtyMaxForLine={qtyMaxForLine}
          onOpenDiscount={(line) => setDiscountLine(line)}
          onRemoveLine={(line) => s.setCartQty(s.cartProductStub(line), 0)}
          canOverrideUnitPrice={s.canOverrideUnitPrice}
          onUnitPriceChange={(line, unitPrice) =>
            s.setLineUnitPrice(line.productId, unitPrice)
          }
          overlay={
            cartExpanded && liveDiscountLine ? (
              <DiscountSheet
                embedded
                visible
                productName={liveDiscountLine.name}
                unitPrice={liveDiscountLine.effectiveUnitPrice}
                currentPercent={liveDiscountLine.discountPercent}
                maxPercent={liveDiscountLine.maxSellerDiscountPercent}
                onCancel={() => setDiscountLine(null)}
                onRemove={() => {
                  s.applyLineDiscount(liveDiscountLine.productId, 0);
                  setDiscountLine(null);
                }}
                onApply={(pct) => {
                  const ok = s.applyLineDiscount(
                    liveDiscountLine.productId,
                    pct,
                  );
                  if (ok) setDiscountLine(null);
                }}
              />
            ) : null
          }
        />

        {/* Montar só quando aberto — Modal+FlatList no mount da tela crashava no device. */}
        {productPickerOpen && s.tab === "produtos" ? (
          <ProductPickerSheet
            visible
            onClose={() => setProductPickerOpen(false)}
            products={catalog.filteredProducts}
            emptyMessage={s.emptyCatalogMessage}
            productQuery={catalog.productQuery}
            onProductQueryChange={catalog.setProductQuery}
            filterActive={filterActive}
            onOpenFilters={() => setFiltersOpen(true)}
            onOpenBarcode={() => s.setBarcodeOpen(true)}
            favoriteIds={catalog.favoriteIds}
            onToggleFavorite={catalog.toggleFavorite}
            qtyByProductId={s.cartQtyByProductId}
            onAddPress={(p) => s.scheduleProductTap(p as SaleProduct)}
            onQtyChange={(p, qty) => setProductQty(p as SaleProduct, qty)}
            choice={
              s.priceTablePicker
                ? {
                    title: "Tabela de preço",
                    subtitle: s.priceTablePicker.product.name,
                    loading: s.priceTablePicker.loading,
                    rows: s.priceTablePicker.options.map((item) => ({
                      id: item.priceTableId,
                      title: item.name,
                      detail: item.promotionLabel,
                      trailing: `R$ ${fmtMoney(item.effectiveUnitPrice)}`,
                    })),
                    onSelect: (id) => {
                      const item = s.priceTablePicker?.options.find(
                        (option) => option.priceTableId === id,
                      );
                      if (item) s.confirmPriceTableOption(item);
                    },
                    onBack: s.closePriceTablePicker,
                  }
                : null
            }
            listTileWidth={layout.listTileW}
          />
        ) : null}

        <DiscountSheet
          visible={!!liveDiscountLine && !cartExpanded}
          productName={liveDiscountLine?.name ?? ""}
          unitPrice={liveDiscountLine?.effectiveUnitPrice ?? 0}
          currentPercent={liveDiscountLine?.discountPercent ?? 0}
          maxPercent={liveDiscountLine?.maxSellerDiscountPercent ?? 0}
          onCancel={() => setDiscountLine(null)}
          onRemove={() => {
            if (!liveDiscountLine) return;
            s.applyLineDiscount(liveDiscountLine.productId, 0);
            setDiscountLine(null);
          }}
          onApply={(pct) => {
            if (!liveDiscountLine) return;
            const ok = s.applyLineDiscount(liveDiscountLine.productId, pct);
            if (ok) setDiscountLine(null);
          }}
        />

        <BarcodeScannerModal
          visible={s.barcodeOpen}
          onClose={() => s.setBarcodeOpen(false)}
          onBarcode={s.onBarcode}
        />

        <CatalogFiltersModal
          visible={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          categories={catalog.catalogCategories}
          selectedCategoryIds={catalog.categoryFilterIds}
          suppliers={catalog.catalogSuppliers}
          selectedSupplierIds={catalog.supplierFilterIds}
          onApply={({ categoryIds, supplierIds }) => {
            catalog.setCategoryFilterIds(categoryIds);
            catalog.setSupplierFilterIds(supplierIds);
          }}
        />

        <Modal
          visible={s.paymentPickerOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => s.setPaymentPickerOpen(false)}
        >
          <SafeScreen>
            <MobileHeader
              title="Condição de pagamento"
              showBack
              onBack={() => s.setPaymentPickerOpen(false)}
            />
            <FlatList
              data={s.paymentConditions}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16, gap: 4 }}
              ListEmptyComponent={
                <Text style={styles.warn}>
                  Nenhuma condição cadastrada. Peça ao admin para rodar o seed
                  ou cadastrar condições.
                </Text>
              }
              renderItem={({ item }) => {
                const active = item.id === s.paymentConditionId;
                return (
                  <Pressable
                    style={[
                      styles.paymentRow,
                      active && styles.paymentRowActive,
                    ]}
                    onPress={() => {
                      s.setPaymentConditionId(item.id);
                      s.setPaymentPickerOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.paymentRowTxt,
                        active && styles.paymentRowTxtActive,
                      ]}
                    >
                      {item.code} - {item.name}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </SafeScreen>
        </Modal>

        {s.canPickSeller ? (
          <Modal
            visible={s.sellerPickerOpen}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => s.setSellerPickerOpen(false)}
          >
            <SafeScreen>
              <MobileHeader
                title="Vendedor responsável"
                showBack
                onBack={() => s.setSellerPickerOpen(false)}
              />
              <FlatList
                data={[
                  {
                    id: "__direct__",
                    name: "Venda Direta — Sem comissão para vendedor",
                  },
                  ...s.saleSellers,
                ]}
                keyExtractor={(item) => item.id}
                contentContainerStyle={{ padding: 16, gap: 4 }}
                renderItem={({ item }) => {
                  const active = item.id === s.assignedSellerId;
                  return (
                    <Pressable
                      style={[
                        styles.paymentRow,
                        active && styles.paymentRowActive,
                      ]}
                      onPress={() => {
                        s.setAssignedSellerId(item.id);
                        s.setSellerPickerOpen(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.paymentRowTxt,
                          active && styles.paymentRowTxtActive,
                        ]}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </SafeScreen>
          </Modal>
        ) : null}

        <Modal
          visible={Boolean(s.priceTablePicker) && !productPickerOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => s.closePriceTablePicker()}
        >
          <SafeScreen>
            <MobileHeader
              title="Tabela de preço"
              showBack
              onBack={() => s.closePriceTablePicker()}
            />
            {s.priceTablePicker?.product ? (
              <Text style={styles.priceTableProduct} numberOfLines={2}>
                {s.priceTablePicker.product.name}
              </Text>
            ) : null}
            {s.priceTablePicker?.loading ? (
              <View style={styles.priceTableLoading}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.warn}>Carregando tabelas…</Text>
              </View>
            ) : (
              <FlatList
                data={s.priceTablePicker?.options ?? []}
                keyExtractor={(item) => item.priceTableId}
                contentContainerStyle={{ padding: 16, gap: 8 }}
                ListEmptyComponent={
                  <Text style={styles.warn}>
                    Nenhuma tabela disponível para este produto nesta operação.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    style={[styles.paymentRow, { flexDirection: "row", alignItems: "center" }]}
                    onPress={() => s.confirmPriceTableOption(item)}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.paymentRowTxt}>{item.name}</Text>
                      {item.promotionLabel ? (
                        <Text style={styles.priceTablePromo}>
                          {item.promotionLabel}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.priceTablePrice}>
                      R$ {fmtMoney(item.effectiveUnitPrice)}
                    </Text>
                  </Pressable>
                )}
              />
            )}
          </SafeScreen>
        </Modal>

        <Modal
          visible={s.priceTablePickerOpen}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => s.setPriceTablePickerOpen(false)}
        >
          <SafeScreen>
            <MobileHeader
              title="Tabela de preço"
              showBack
              onBack={() => s.setPriceTablePickerOpen(false)}
            />
            <FlatList
              data={s.usableTables}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ padding: 16, gap: 4 }}
              ListEmptyComponent={
                <Text style={styles.warn}>
                  Nenhuma tabela de preço disponível para este pedido.
                </Text>
              }
              renderItem={({ item }) => {
                const active = item.id === s.priceTableId;
                return (
                  <Pressable
                    style={[
                      styles.paymentRow,
                      active && styles.paymentRowActive,
                    ]}
                    onPress={() => {
                      void s.requestPriceTableId(item.id);
                    }}
                  >
                    <Text
                      style={[
                        styles.paymentRowTxt,
                        active && styles.paymentRowTxtActive,
                      ]}
                    >
                      {item.name}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </SafeScreen>
        </Modal>
      </KeyboardAvoidingScreen>
    </SafeScreen>
  );
}
