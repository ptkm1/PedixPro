import {
    applySellerDiscountWithMinPrice,
    canOverrideOrderUnitPrice,
    matchesCustomerFieldSearch,
    pickDefaultPriceTableId,
    toCustomerSearchParams,
} from "@pedidos/shared";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fmtMoney } from "../../components/atoms/formatMoney";
import { useAuth } from "../../context/AuthContext";
import { useConfirm } from "../../context/ConfirmContext";
import { useAppToast } from "../../context/ToastContext";
import { apiFetch } from "../../lib/api";
import { enqueueOfflineSale } from "../../lib/offline-outbox";
import { postSellerSale } from "../../lib/offline-sale-sync";
import {
    buildRepeatSalePrefill,
    resolveRepeatSaleSource,
} from "../../lib/repeat-sale";
import {
    bumpCartQty,
    cartLineTotal,
    LAST_CUSTOMER_STORAGE_KEY,
    PRODUCT_DOUBLE_TAP_MS,
    setCartLineDiscount,
    setCartLineUnitPrice,
    syncCartLinesWithProducts,
    type BumpCartQtyOptions,
} from "../../lib/sale/cart";
import {
    filterCachedPriceOptionsForProduct,
    type CachedPriceTable,
} from "../../lib/sale/price-table-options";
import {
    repriceCartLines,
    resolveProductForQty,
    usablePriceTables,
} from "../../lib/sale/pricing";
import {
    getCartStockBlockMessage,
    getProductStockBlockMessage,
} from "../../lib/sale/stock";
import type {
    CartLine,
    CreditOverview,
    PaymentCondition,
    ProductPriceTableOption,
    QuickSaleTab,
    SaleCustomer,
    SaleProduct,
} from "../../lib/sale/types";
import { canAssignSaleSeller } from "../../lib/seller-login-messages";
import {
    fetchSellerCustomers,
    fetchSellerOrgSettings,
    fetchSellerPriceTables,
    fetchSellerPricingSync,
    SELLER_PRICING_KEY,
    sellerOfflineStaleTime,
    sellerProductPriceOptionsKey,
    SELLER_ORG_SETTINGS_KEY,
    SELLER_PRICE_TABLES_KEY,
} from "../../lib/seller-offline-queries";
import { findProductByBarcode } from "../../lib/utils/barcode";
import { computeCatalogTileWidths } from "../../lib/utils/catalog-layout";
import { useDebouncedValue } from "../useDebouncedValue";
import { useNetInfoOnline } from "../useNetInfoOnline";
import { useOrderSyncMode } from "../useOrderSyncMode";
import { useSellerProductCatalog } from "../useSellerProductCatalog";
import {
    DIRECT_SALE_OPTION_LABEL,
    ORDER_SELLER_FILTER_DIRECT,
} from "@pedidos/shared";
import { isNetworkError } from "../../lib/network-error";

type SubmitSaleResult =
  | { mode: "online"; status?: string }
  | { mode: "offlineQueued" };

type SaleSellerOption = { id: string; name: string };

function digitsOnly(v: string): string {
  return v.replace(/\D/g, "");
}

function formatDoc(c: SaleCustomer): string {
  if (c.cnpj) {
    const d = digitsOnly(c.cnpj);
    if (d.length === 14) {
      return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
    }
    return c.cnpj;
  }
  if (c.cpf) {
    const d = digitsOnly(c.cpf);
    if (d.length === 11) {
      return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
    }
    return c.cpf;
  }
  return "—";
}

export function useQuickSaleScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { showToast } = useAppToast();
  const { alert, confirm } = useConfirm();
  const { customerId: customerIdParam, repeatSaleId: repeatSaleIdParam } =
    useLocalSearchParams<{
      customerId?: string;
      repeatSaleId?: string;
    }>();
  const repeatSaleId =
    typeof repeatSaleIdParam === "string" ? repeatSaleIdParam : undefined;
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const layout = computeCatalogTileWidths(useWindowDimensions().width);

  const canPickSeller = Boolean(user?.role && canAssignSaleSeller(user.role));
  const canOverrideUnitPrice = canOverrideOrderUnitPrice(user?.role);
  const [assignedSellerId, setAssignedSellerId] = useState<string>(
    ORDER_SELLER_FILTER_DIRECT,
  );
  const [sellerPickerOpen, setSellerPickerOpen] = useState(false);

  const [tab, setTab] = useState<QuickSaleTab>("clientes");
  const [customerId, setCustomerIdState] = useState<string | undefined>();
  const [paymentConditionId, setPaymentConditionId] = useState<
    string | undefined
  >();
  const [priceTableId, setPriceTableIdState] = useState<string | undefined>();
  const [priceTablePickerOpen, setPriceTablePickerOpen] = useState(false);
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [scanMsgOk, setScanMsgOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lastCustomerId, setLastCustomerId] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState({
    code: "",
    document: "",
    legalName: "",
    tradeName: "",
    city: "",
  });
  const [submittedCustomerSearch, setSubmittedCustomerSearch] = useState<{
    code: string;
    document: string;
    legalName: string;
    tradeName: string;
    city: string;
  } | null>(null);
  const [paymentPickerOpen, setPaymentPickerOpen] = useState(false);
  const [notes, setNotes] = useState("");
  const [priceTablePicker, setPriceTablePicker] = useState<{
    product: SaleProduct;
    qty: number;
    options: ProductPriceTableOption[];
    loading: boolean;
  } | null>(null);
  const productTapTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const inFlightAddQty = useRef<Map<string, number>>(new Map());
  const pricePickGen = useRef(0);
  const repeatAppliedRef = useRef<string | null>(null);

  const isOnline = useNetInfoOnline();
  const { orderSyncMode } = useOrderSyncMode();

  const { data: pricing = null } = useQuery({
    queryKey: SELLER_PRICING_KEY,
    staleTime: sellerOfflineStaleTime,
    queryFn: fetchSellerPricingSync,
  });

  const catalog = useSellerProductCatalog({
    customerId,
    priceTableId,
    pricing,
  });
  const { products } = catalog;

  const { data: orgSettings } = useQuery({
    queryKey: SELLER_ORG_SETTINGS_KEY,
    staleTime: sellerOfflineStaleTime,
    queryFn: fetchSellerOrgSettings,
  });
  const orgDefaultMaxDiscount =
    orgSettings?.defaultMaxSellerDiscountPercent ?? null;

  useQuery({
    queryKey: SELLER_PRICE_TABLES_KEY,
    staleTime: sellerOfflineStaleTime,
    queryFn: fetchSellerPriceTables,
  });

  const setCustomerId = useCallback((id: string | undefined) => {
    setCustomerIdState(id);
    setPaymentConditionId(undefined);
    setPriceTableIdState(undefined);
    if (!id) setTab("clientes");
  }, []);

  useEffect(() => {
    if (repeatSaleId) return;
    if (typeof customerIdParam === "string" && customerIdParam.length > 0) {
      setCustomerIdState(customerIdParam);
    }
  }, [customerIdParam, repeatSaleId]);

  useEffect(() => {
    if (!repeatSaleId) return;
    if (repeatAppliedRef.current === repeatSaleId) return;
    let cancelled = false;

    void (async () => {
      const cachedList = qc.getQueryData<
        {
          id: string;
          status: string;
          customerId?: string | null;
          paymentConditionId?: string | null;
          items: {
            productId?: string;
            productName?: string;
            quantity: number;
            unitPrice?: unknown;
          }[];
        }[]
      >(["seller", "sales"]);
      const fromList = cachedList?.find((o) => o.id === repeatSaleId);
      const order =
        fromList?.items.some((i) => i.productId)
          ? fromList
          : await resolveRepeatSaleSource(repeatSaleId);

      if (cancelled) return;

      const prefill = order ? buildRepeatSalePrefill(order) : null;
      if (!prefill) {
        void alert({
          title: "Repetir venda",
          description: "Nenhuma venda anterior para repetir",
        });
        return;
      }

      repeatAppliedRef.current = repeatSaleId;
      if (prefill.customerId) setCustomerIdState(prefill.customerId);
      if (prefill.paymentConditionId) {
        setPaymentConditionId(prefill.paymentConditionId);
      }
      setCart(prefill.cart);
      setErr(null);
      setTab(prefill.customerId ? "produtos" : "clientes");
      showToast({
        message: "Venda anterior carregada — edite e finalize",
        tone: "success",
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [alert, qc, repeatSaleId, showToast]);

  const { data: customers = [], isLoading: customersLoading } = useQuery({
    queryKey: ["seller", "customers"],
    staleTime: sellerOfflineStaleTime,
    queryFn: () => fetchSellerCustomers() as Promise<SaleCustomer[]>,
  });

  const debouncedCustomerSearch = useDebouncedValue(customerSearch, 300);
  const searchForApi =
    submittedCustomerSearch &&
    submittedCustomerSearch.code === customerSearch.code &&
    submittedCustomerSearch.document === customerSearch.document &&
    submittedCustomerSearch.legalName === customerSearch.legalName &&
    submittedCustomerSearch.tradeName === customerSearch.tradeName &&
    submittedCustomerSearch.city === customerSearch.city
      ? submittedCustomerSearch
      : debouncedCustomerSearch;
  const customerSearchParams = toCustomerSearchParams(searchForApi);
  const customerSearchQs = customerSearchParams.toString();

  const {
    data: searchedCustomers = [],
    isFetching: customerSearchLoading,
    error: customerSearchError,
  } = useQuery({
    queryKey: ["seller", "customers", "search", customerSearchQs],
    enabled: customerSearchQs.length > 0,
    queryFn: () =>
      apiFetch<SaleCustomer[]>(`/seller/customers?${customerSearchQs}`),
  });

  useEffect(() => {
    if (!customerId || customers.length === 0) return;
    const c = customers.find((x) => x.id === customerId);
    if (c?.approvalStatus && c.approvalStatus !== "APPROVED") {
      setCustomerIdState(undefined);
    }
  }, [customerId, customers]);

  const { data: paymentConditions = [] } = useQuery({
    queryKey: ["seller", "payment-conditions"],
    staleTime: sellerOfflineStaleTime,
    queryFn: () => apiFetch<PaymentCondition[]>("/seller/payment-conditions"),
  });

  const { data: saleSellers = [] } = useQuery({
    queryKey: ["seller", "sale-sellers"],
    enabled: canPickSeller,
    staleTime: sellerOfflineStaleTime,
    queryFn: () => apiFetch<SaleSellerOption[]>("/seller/sale-sellers"),
  });

  const assignedSellerLabel = useMemo(() => {
    if (!canPickSeller) return null;
    if (
      !assignedSellerId ||
      assignedSellerId === ORDER_SELLER_FILTER_DIRECT
    ) {
      return DIRECT_SALE_OPTION_LABEL;
    }
    return (
      saleSellers.find((s) => s.id === assignedSellerId)?.name ??
      DIRECT_SALE_OPTION_LABEL
    );
  }, [canPickSeller, assignedSellerId, saleSellers]);

  const apiAssignedSellerId = useMemo(() => {
    if (!canPickSeller) return undefined;
    if (
      !assignedSellerId ||
      assignedSellerId === ORDER_SELLER_FILTER_DIRECT
    ) {
      return null;
    }
    return assignedSellerId;
  }, [canPickSeller, assignedSellerId]);

  useEffect(() => {
    if (paymentConditionId) return;
    const cash = paymentConditions.find(
      (p) => p.days === 0 || p.code === "1" || /vista/i.test(p.name),
    );
    if (cash) setPaymentConditionId(cash.id);
    else if (paymentConditions[0])
      setPaymentConditionId(paymentConditions[0].id);
  }, [paymentConditions, paymentConditionId, customerId]);

  useEffect(() => {
    let cancelled = false;
    void AsyncStorage.getItem(LAST_CUSTOMER_STORAGE_KEY).then((id) => {
      if (!cancelled && id) setLastCustomerId(id);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      productTapTimers.current.forEach((t) => clearTimeout(t));
      productTapTimers.current.clear();
    };
  }, []);

  useEffect(() => {
    setCart((prev) =>
      repriceCartLines(
        syncCartLinesWithProducts(prev, products, orgDefaultMaxDiscount),
        products,
        {
          pricing,
          customerId,
          priceTableId,
        },
      ),
    );
  }, [products, orgDefaultMaxDiscount, pricing, customerId, priceTableId]);

  useEffect(() => {
    if (!scanMsg) return;
    const t = setTimeout(() => {
      setScanMsg(null);
      setScanMsgOk(false);
    }, 3800);
    return () => clearTimeout(t);
  }, [scanMsg]);

  useEffect(() => {
    if (!customerId) return;
    void AsyncStorage.setItem(LAST_CUSTOMER_STORAGE_KEY, customerId);
    setLastCustomerId(customerId);
  }, [customerId]);

  const selectedCustomer = useMemo(() => {
    if (!customerId) return null;
    return customers.find((c) => c.id === customerId) ?? null;
  }, [customers, customerId]);

  const usableTables = useMemo(
    () =>
      usablePriceTables(pricing, {
        customerId,
        sellerId: user?.sellerId,
        regionId: selectedCustomer?.regionId,
      }),
    [pricing, customerId, user?.sellerId, selectedCustomer?.regionId],
  );

  const selectedPriceTable = useMemo(
    () => usableTables.find((t) => t.id === priceTableId) ?? null,
    [usableTables, priceTableId],
  );

  useEffect(() => {
    if (!customerId) return;
    if (priceTableId && usableTables.some((t) => t.id === priceTableId)) return;
    const picked = pickDefaultPriceTableId({
      allowedTableIds: usableTables.map((t) => t.id),
      customerDefaultId: selectedCustomer?.defaultPriceTableId,
      sellerDefaultId: pricing?.sellerDefaultPriceTableId,
    });
    if (picked) setPriceTableIdState(picked);
  }, [
    customerId,
    priceTableId,
    usableTables,
    selectedCustomer?.defaultPriceTableId,
    pricing?.sellerDefaultPriceTableId,
  ]);

  const selectedPaymentCondition = useMemo(() => {
    if (!paymentConditionId) return null;
    return paymentConditions.find((p) => p.id === paymentConditionId) ?? null;
  }, [paymentConditions, paymentConditionId]);

  const lastCustomerEntity = useMemo(() => {
    if (!lastCustomerId) return null;
    const c = customers.find((x) => x.id === lastCustomerId) ?? null;
    if (c?.approvalStatus && c.approvalStatus !== "APPROVED") return null;
    return c;
  }, [customers, lastCustomerId]);

  const filteredCustomers = useMemo(() => {
    const approved = (customer: SaleCustomer) =>
      !customer.approvalStatus || customer.approvalStatus === "APPROVED";
    const matches = (customer: SaleCustomer) =>
      approved(customer) &&
      matchesCustomerFieldSearch(customer, customerSearch);
    const byId = new Map<string, SaleCustomer>();
    for (const customer of customers) {
      if (matches(customer)) byId.set(customer.id, customer);
    }
    if (customerSearchQs.length > 0) {
      for (const customer of searchedCustomers) {
        if (matches(customer) && !byId.has(customer.id)) {
          byId.set(customer.id, customer);
        }
      }
    }
    return [...byId.values()];
  }, [customers, searchedCustomers, customerSearch, customerSearchQs]);

  const cartQtyByProductId = useMemo(() => {
    const o: Record<string, number> = {};
    for (const line of Object.values(cart)) o[line.productId] = line.qty;
    return o;
  }, [cart]);

  const cartLines = useMemo(() => Object.values(cart), [cart]);
  const cartTotal = useMemo(
    () => cartLines.reduce((s, l) => s + cartLineTotal(l), 0),
    [cartLines],
  );

  const { data: creditInfo, isFetching: creditLoading } = useQuery({
    queryKey: ["seller", "customer-credit", customerId ?? "", cartTotal],
    queryFn: () =>
      apiFetch<CreditOverview>(
        `/seller/customers/${customerId}/credit?previewAmount=${encodeURIComponent(String(cartTotal))}`,
      ),
    enabled: !!customerId,
  });

  const creditBlockedCheckout =
    !!customerId && creditInfo?.effectiveAction === "BLOCK";

  const canAccessProducts = !!customerId;
  const needsPriceTable = usableTables.length > 0;
  const canFinalize =
    !!customerId &&
    !!paymentConditionId &&
    (!needsPriceTable || !!priceTableId) &&
    cartLines.length > 0 &&
    !creditBlockedCheckout;
  const canAccessFinalize = !!customerId && cartLines.length > 0;

  const requestPriceTableId = useCallback(
    async (nextId: string) => {
      if (nextId === priceTableId) {
        setPriceTablePickerOpen(false);
        return;
      }
      const hasItems = Object.keys(cart).length > 0;
      if (hasItems && priceTableId) {
        const ok = await confirm({
          title: "Alterar tabela de preço?",
          description:
            "Alterar a tabela de preço recalculará os preços dos produtos deste pedido.",
          confirmLabel: "Alterar tabela",
          cancelLabel: "Cancelar",
        });
        if (!ok) return;
      }
      setPriceTableIdState(nextId);
      setPriceTablePickerOpen(false);
    },
    [cart, confirm, priceTableId],
  );

  const bumpQty = useCallback(
    (p: SaleProduct, delta: number, opts?: BumpCartQtyOptions): boolean => {
      if (!customerId) {
        setErr("Selecione um cliente antes de adicionar produtos.");
        setTab("clientes");
        return false;
      }
      const currentQty = cart[p.id]?.qty ?? 0;
      const nextQty = currentQty + delta;
      const priced = resolveProductForQty(p, Math.max(nextQty, 1), {
        pricing,
        customerId,
        priceTableId,
      });
      const blockMsg = getProductStockBlockMessage(priced, currentQty, delta);
      if (blockMsg) {
        setErr(blockMsg);
        void alert({
          title: "Sem estoque",
          description: blockMsg,
          tone: "danger",
        });
        return false;
      }
      const minCheck = applySellerDiscountWithMinPrice({
        catalogUnitPrice:
          typeof priced.effectiveUnitPrice === "number"
            ? priced.effectiveUnitPrice
            : 0,
        discountPercent: 0,
        minPrice:
          priced.tableMinPrice ??
          (priced.minSaleUnitPrice != null
            ? Number(priced.minSaleUnitPrice)
            : null),
      });
      if (delta > 0 && !minCheck.ok) {
        setErr(minCheck.message);
        void alert({
          title: "Preço mínimo",
          description: minCheck.message,
          tone: "danger",
        });
        return false;
      }
      setErr(null);
      setCart((prev) => {
        const bumped = bumpCartQty(prev, priced, delta, {
          ...opts,
          orgDefaultMaxDiscount:
            opts?.orgDefaultMaxDiscount ?? orgDefaultMaxDiscount,
        });
        return repriceCartLines(bumped, products, {
          pricing,
          customerId,
          priceTableId,
        });
      });
      return true;
    },
    [alert, cart, customerId, orgDefaultMaxDiscount, priceTableId, pricing, products],
  );

  /** Define quantidade absoluta (0 remove o item). */
  const setCartQty = useCallback(
    (p: SaleProduct, qty: number): boolean => {
      const currentQty = cart[p.id]?.qty ?? 0;
      const target = Math.floor(qty);
      if (!Number.isFinite(target)) return false;
      if (target === currentQty) return true;
      return bumpQty(p, target - currentQty);
    },
    [bumpQty, cart],
  );

  const resolvePriceOptions = useCallback(
    async (productId: string): Promise<ProductPriceTableOption[]> => {
      if (!customerId) return [];
      const regionId = selectedCustomer?.regionId ?? null;
      return qc.fetchQuery({
        queryKey: sellerProductPriceOptionsKey(customerId, productId),
        staleTime: sellerOfflineStaleTime,
        queryFn: async () => {
          try {
            const res = await apiFetch<{ options: ProductPriceTableOption[] }>(
              `/seller/products/${productId}/price-options?customerId=${encodeURIComponent(customerId)}`,
            );
            return res.options ?? [];
          } catch (e) {
            if (!isNetworkError(e)) throw e;
            const tables =
              qc.getQueryData<CachedPriceTable[]>(SELLER_PRICE_TABLES_KEY) ??
              [];
            return filterCachedPriceOptionsForProduct({
              tables,
              productId,
              customerId,
              regionId,
            });
          }
        },
      });
    },
    [customerId, qc, selectedCustomer?.regionId],
  );

  const applyProductWithPriceOption = useCallback(
    (
      p: SaleProduct,
      qty: number,
      option: ProductPriceTableOption | null,
    ): boolean => {
      const priced: SaleProduct = option
        ? {
            ...p,
            effectiveUnitPrice: option.effectiveUnitPrice,
            catalogUnitPrice: option.catalogUnitPrice,
            promotionLabel: option.promotionLabel,
          }
        : p;
      return bumpQty(priced, qty, {
        priceTableId: option?.priceTableId ?? null,
        priceTableName: option?.name ?? null,
        effectiveUnitPrice: option?.effectiveUnitPrice,
        catalogUnitPrice: option?.catalogUnitPrice,
        promotionLabel: option?.promotionLabel ?? null,
        orgDefaultMaxDiscount,
      });
    },
    [bumpQty, orgDefaultMaxDiscount],
  );

  const beginAddProduct = useCallback(
    async (p: SaleProduct, qty: number) => {
      if (!customerId) {
        setErr("Selecione um cliente antes de adicionar produtos.");
        setTab("clientes");
        return;
      }
      // Já no carrinho: só altera quantidade (mantém tabela/preço escolhidos).
      if (cart[p.id]) {
        const ok = bumpQty(p, qty);
        if (ok) {
          const next = (cart[p.id]?.qty ?? 0) + qty;
          showToast({
            message: `${p.name} · ${next} no carrinho`,
            tone: "success",
            durationMs: 1400,
          });
        }
        return;
      }

      const gen = ++pricePickGen.current;
      const qtyNow = () => inFlightAddQty.current.get(p.id) ?? qty;
      const cached =
        qc.getQueryData<ProductPriceTableOption[]>(
          sellerProductPriceOptionsKey(customerId, p.id),
        ) ?? [];
      setPriceTablePicker({
        product: p,
        qty: qtyNow(),
        options: cached.length > 1 ? cached : [],
        loading: cached.length <= 1,
      });

      try {
        const options = await resolvePriceOptions(p.id);
        if (pricePickGen.current !== gen) return;
        const chosenQty = qtyNow();
        if (options.length <= 1) {
          setPriceTablePicker(null);
          const ok = applyProductWithPriceOption(p, chosenQty, options[0] ?? null);
          if (!ok) return;
          showToast({
            message: `${p.name} · adicionado`,
            tone: "success",
            durationMs: 1400,
          });
          return;
        }
        setPriceTablePicker({
          product: p,
          qty: chosenQty,
          options,
          loading: false,
        });
      } catch (e) {
        if (pricePickGen.current !== gen) return;
        setPriceTablePicker(null);
        const msg =
          e instanceof Error
            ? e.message
            : "Não foi possível carregar tabelas de preço.";
        setErr(msg);
        void alert({
          title: "Tabela de preço",
          description: msg,
          tone: "danger",
        });
      }
    },
    [
      alert,
      applyProductWithPriceOption,
      bumpQty,
      cart,
      customerId,
      qc,
      resolvePriceOptions,
      showToast,
    ],
  );

  const confirmPriceTableOption = useCallback(
    (option: ProductPriceTableOption) => {
      if (!priceTablePicker) return;
      pricePickGen.current += 1;
      const { product, qty } = priceTablePicker;
      setPriceTablePicker(null);
      const ok = applyProductWithPriceOption(product, qty, option);
      if (ok) {
        showToast({
          message: `${product.name} · adicionado`,
          tone: "success",
          durationMs: 1400,
        });
      }
    },
    [applyProductWithPriceOption, priceTablePicker, showToast],
  );

  const closePriceTablePicker = useCallback(() => {
    pricePickGen.current += 1;
    setPriceTablePicker(null);
  }, []);

  const scheduleProductTap = useCallback(
    (p: SaleProduct) => {
      if (!customerId) {
        setErr("Selecione um cliente antes de adicionar produtos.");
        setTab("clientes");
        return;
      }
      const id = p.id;
      const timers = productTapTimers.current;
      const pending = timers.get(id);
      if (cart[id]) {
        if (pending !== undefined) {
          clearTimeout(pending);
          timers.delete(id);
          void beginAddProduct(p, 2);
          return;
        }
        const t = setTimeout(() => {
          timers.delete(id);
          void beginAddProduct(p, 1);
        }, PRODUCT_DOUBLE_TAP_MS);
        timers.set(id, t);
        return;
      }
      if (pending !== undefined) {
        clearTimeout(pending);
        timers.delete(id);
        inFlightAddQty.current.set(id, 2);
        setPriceTablePicker((prev) =>
          prev && prev.product.id === id ? { ...prev, qty: 2 } : prev,
        );
        return;
      }
      inFlightAddQty.current.set(id, 1);
      const t = setTimeout(() => {
        timers.delete(id);
      }, PRODUCT_DOUBLE_TAP_MS);
      timers.set(id, t);
      void beginAddProduct(p, 1);
    },
    [beginAddProduct, cart, customerId],
  );

  /** Aplica % de desconto manual (modal). 0 remove. Respeita máx. e preço mínimo. */
  const applyLineDiscount = useCallback(
    (productId: string, percent: number): boolean => {
      const result = setCartLineDiscount(cart, productId, percent);
      const nextLine = result.cart[productId];
      if (!nextLine) return false;
      if (result.exceededMax) {
        showToast({
          message: `Desconto máximo deste produto: ${result.maxPct}%`,
          tone: "warning",
        });
      }
      const check = applySellerDiscountWithMinPrice({
        catalogUnitPrice:
          nextLine.catalogUnitPrice ?? nextLine.effectiveUnitPrice,
        discountPercent: result.appliedPercent,
        minPrice: nextLine.minPrice,
      });
      if (!check.ok) {
        setErr(check.message);
        void alert({
          title: "Preço mínimo",
          description: check.message,
          tone: "danger",
        });
        return false;
      }
      setErr(null);
      setCart(result.cart);
      return true;
    },
    [alert, cart, showToast],
  );

  const setLineUnitPrice = useCallback(
    (productId: string, unitPrice: number): boolean => {
      if (!canOverrideUnitPrice) return false;
      const line = cart[productId];
      if (!line) return false;
      const check = applySellerDiscountWithMinPrice({
        catalogUnitPrice: unitPrice,
        discountPercent: line.discountPercent,
        minPrice: line.minPrice,
      });
      if (!check.ok) {
        setErr(check.message);
        void alert({
          title: "Preço mínimo",
          description: check.message,
          tone: "danger",
        });
        return false;
      }
      setErr(null);
      setCart((prev) => setCartLineUnitPrice(prev, productId, unitPrice));
      return true;
    },
    [alert, canOverrideUnitPrice, cart],
  );

  const onBarcode = useCallback(
    (raw: string) => {
      if (!customerId) {
        setBarcodeOpen(false);
        setErr("Selecione um cliente antes de adicionar produtos.");
        setTab("clientes");
        return;
      }
      const codeLabel = raw.trim() || "(vazio)";
      const p = findProductByBarcode(products, raw);
      setBarcodeOpen(false);
      if (p && typeof p.effectiveUnitPrice === "number") {
        void (async () => {
          const before = cart[p.id]?.qty ?? 0;
          await beginAddProduct(p, 1);
          // beginAddProduct é async; feedback simples
          setScanMsgOk(true);
          setScanMsg(`Produto: ${p.name}`);
          if (
            getProductStockBlockMessage(p, before, 1) &&
            !cart[p.id]
          ) {
            setScanMsgOk(false);
            setScanMsg(
              getProductStockBlockMessage(p, before, 1) ??
                `Não foi possível adicionar ${p.name}.`,
            );
          }
        })();
      } else {
        setScanMsgOk(false);
        setScanMsg(`Não existe produto com o código ${codeLabel} no sistema.`);
      }
    },
    [cart, products, beginAddProduct, customerId],
  );

  const cartProductStub = useCallback(
    (line: CartLine): SaleProduct => {
      const fromCatalog = products.find((p) => p.id === line.productId);
      return {
        id: line.productId,
        name: line.name,
        sku: line.sku ?? fromCatalog?.sku,
        imageUrl: line.imageUrl ?? fromCatalog?.imageUrl,
        effectiveUnitPrice: line.effectiveUnitPrice,
        catalogUnitPrice: line.catalogUnitPrice,
        promotionLabel: line.promotionLabel,
        basePrice: fromCatalog?.basePrice ?? null,
        maxSellerDiscountPercentEffective: line.maxSellerDiscountPercent,
        stockQty: fromCatalog?.stockQty,
        blockSaleWhenOutOfStock: fromCatalog?.blockSaleWhenOutOfStock,
        minSaleUnitPrice: fromCatalog?.minSaleUnitPrice,
        tableMinPrice: fromCatalog?.tableMinPrice ?? line.minPrice,
        priceOriginLabel: line.priceOriginLabel,
        resolvedPriceTableId:
          fromCatalog?.resolvedPriceTableId ?? priceTableId ?? null,
        commissionSync: fromCatalog?.commissionSync,
      };
    },
    [products, priceTableId],
  );

  const create = useMutation({
    mutationFn: async (): Promise<SubmitSaleResult> => {
      const lines = Object.values(cart);
      if (!customerId) throw new Error("Selecione o cliente do pedido.");
      if (!paymentConditionId) {
        throw new Error("Selecione a condição de pagamento.");
      }
      if (!lines.length) throw new Error("Adicione pelo menos um produto");
      if (usableTables.length > 0 && !priceTableId) {
        throw new Error("Selecione a tabela de preço.");
      }
      const clientMutationId = Crypto.randomUUID();
      const payload = {
        customerId,
        paymentConditionId,
        ...(priceTableId ? { priceTableId } : {}),
        operation: "SALE" as const,
        status: "CONFIRMED" as const,
        ...(canPickSeller ? { sellerId: apiAssignedSellerId ?? null } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        items: lines.map((l) => ({
          productId: l.productId,
          quantity: l.qty,
          ...(l.discountPercent > 0
            ? { discountPercent: l.discountPercent }
            : {}),
          ...(l.priceTableId ? { priceTableId: l.priceTableId } : {}),
          ...(canOverrideUnitPrice && l.priceOverridden
            ? { unitPrice: l.effectiveUnitPrice }
            : {}),
        })),
        clientMutationId,
      };

      const buildSnapshot = () => {
        const customerLabel =
          selectedCustomer?.tradeName ||
          selectedCustomer?.name ||
          customers.find((c) => c.id === customerId)?.name;
        return {
          customerLabel,
          paymentConditionLabel: selectedPaymentCondition
            ? `${selectedPaymentCondition.code} - ${selectedPaymentCondition.name}`
            : undefined,
          lineSummaries: lines.map(
            (l) => `${l.name} × ${l.qty} · R$ ${fmtMoney(cartLineTotal(l))}`,
          ),
          cartTotalApprox: cartTotal,
        };
      };

      const enqueueLocal = async () => {
        const ok = await enqueueOfflineSale({
          ...payload,
          snapshot: buildSnapshot(),
        });
        if (!ok) {
          throw new Error(
            "Armazenamento local indisponível. Offline está disponível na app iOS/Android com SQLite.",
          );
        }
        return { mode: "offlineQueued" as const };
      };

      if (orderSyncMode === "MANUAL") {
        return enqueueLocal();
      }

      const result = await postSellerSale(payload);
      if (result.kind === "success")
        return { mode: "online", status: result.status };
      if (result.kind === "dead") throw new Error(result.reason);
      if (result.kind === "auth") throw new Error(result.reason);

      return enqueueLocal();
    },
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ["seller", "sales"] });
      void qc.invalidateQueries({ queryKey: ["seller", "products"] });
      void qc.invalidateQueries({
        queryKey: ["seller", "commission-dashboard"],
      });
      void qc.invalidateQueries({ queryKey: ["seller", "customer-credit"] });
      if (data.mode === "offlineQueued") {
        void alert({
          title:
            orderSyncMode === "MANUAL"
              ? "Pedido na fila"
              : "Pedido na fila offline",
          description:
            orderSyncMode === "MANUAL"
              ? "Envio manual ativo: toque em Sincronizar na fila de pedidos para enviar ao servidor."
              : "Assim que houver internet, enviamos automaticamente. Veja em Início → Fila offline.",
        }).then(() => router.back());
        setCart({});
        return;
      }
      if (data.status === "PENDING_CREDIT_APPROVAL") {
        void alert({
          title: "Aguardando aprovação",
          description:
            "O escritório precisa liberar este pedido por causa do crédito do cliente.",
        }).then(() => router.back());
        return;
      }
      showToast({
        message: "Venda realizada com sucesso!",
        tone: "success",
      });
      router.back();
    },
  });

  const finalize = useCallback(() => {
    setErr(null);
    if (!customerId) {
      setErr("Selecione o cliente do pedido.");
      showToast({
        message: "Selecione o cliente do pedido.",
        tone: "danger",
      });
      setTab("clientes");
      return;
    }
    if (!paymentConditionId) {
      setErr("Selecione a condição de pagamento.");
      showToast({
        message: "Selecione a condição de pagamento.",
        tone: "danger",
      });
      setTab("finalizar");
      return;
    }
    if (usableTables.length > 0 && !priceTableId) {
      setErr("Selecione a tabela de preço.");
      showToast({
        message: "Selecione a tabela de preço.",
        tone: "danger",
      });
      setTab("finalizar");
      return;
    }
    if (creditBlockedCheckout) {
      setErr("Pedido bloqueado pela política de crédito.");
      showToast({
        message: "Pedido bloqueado pela política de crédito.",
        tone: "danger",
      });
      setTab("finalizar");
      return;
    }
    if (cartLines.length === 0) {
      setErr("Adicione produtos ao pedido.");
      showToast({
        message: "Adicione produtos ao pedido.",
        tone: "danger",
      });
      setTab("produtos");
      return;
    }
    const stockMsg = getCartStockBlockMessage(cartLines, products);
    if (stockMsg) {
      setErr(stockMsg);
      void alert({
        title: "Sem estoque",
        description: stockMsg,
        tone: "danger",
      });
      setTab("produtos");
      return;
    }
    create.mutate(undefined, {
      onError: (e) => {
        const msg = e instanceof Error ? e.message : "Erro";
        setErr(msg);
        void alert({
          title: "Não foi possível finalizar",
          description: msg,
          tone: "danger",
        });
      },
    });
  }, [
    alert,
    cartLines,
    create,
    creditBlockedCheckout,
    customerId,
    paymentConditionId,
    priceTableId,
    products,
    showToast,
    usableTables.length,
  ]);

  const openCustomerCredit = useCallback(() => {
    if (customerId) router.push(`/customer/${customerId}`);
  }, [customerId, router]);

  const clearScanMsg = useCallback(() => {
    setScanMsg(null);
    setScanMsgOk(false);
  }, []);

  const selectCustomer = useCallback(
    (id: string) => {
      setCustomerId(id);
      setErr(null);
    },
    [setCustomerId],
  );

  const clearCustomer = useCallback(() => {
    setCustomerId(undefined);
    setCart({});
    setCustomerSearch({
      code: "",
      document: "",
      legalName: "",
      tradeName: "",
      city: "",
    });
    setSubmittedCustomerSearch(null);
  }, [setCustomerId]);

  const searchCustomers = useCallback(() => {
    const hasTerm = Object.values(customerSearch).some((value) => value.trim());
    setSubmittedCustomerSearch(hasTerm ? { ...customerSearch } : null);
  }, [customerSearch]);

  const goTab = useCallback(
    (next: QuickSaleTab) => {
      if (next !== "clientes" && !customerId) {
        setErr("Selecione um cliente para continuar.");
        showToast({
          message: "Selecione um cliente para continuar.",
          tone: "danger",
        });
        setTab("clientes");
        return;
      }
      if (next === "finalizar" && cartLines.length === 0) {
        setErr("Adicione pelo menos um produto para continuar.");
        showToast({
          message: "Adicione pelo menos um produto para continuar.",
          tone: "danger",
        });
        setTab("produtos");
        return;
      }
      // Nunca resetar silenciosamente para Clientes: pagamento/tabela e
      // crédito são resolvidos na própria aba Finalizar (CTA visível).
      if (next === "finalizar") {
        if (!paymentConditionId) {
          setErr("Selecione a condição de pagamento para confirmar o pedido.");
          showToast({
            message: "Selecione a condição de pagamento na aba Finalizar.",
            tone: "danger",
          });
        } else if (usableTables.length > 0 && !priceTableId) {
          setErr("Selecione a tabela de preço para confirmar o pedido.");
          showToast({
            message: "Selecione a tabela de preço na aba Finalizar.",
            tone: "danger",
          });
        } else if (creditBlockedCheckout) {
          setErr("Pedido bloqueado pela política de crédito.");
          showToast({
            message: "Pedido bloqueado pela política de crédito.",
            tone: "danger",
          });
        } else {
          setErr(null);
        }
        setTab("finalizar");
        return;
      }
      setErr(null);
      setTab(next);
    },
    [
      cartLines.length,
      creditBlockedCheckout,
      customerId,
      paymentConditionId,
      priceTableId,
      showToast,
      usableTables.length,
    ],
  );

  const emptyCatalogMessage =
    products.length === 0
      ? !isOnline
        ? "Sem catálogo em cache. Liga a internet uma vez para sincronizar."
        : "Nenhum produto liberado pelo admin."
      : "Nenhum resultado para esta pesquisa ou categoria.";

  return {
    insets,
    layout,
    tab,
    goTab,
    customerId,
    setCustomerId,
    selectedCustomer,
    formatDoc,
    customers,
    customersLoading,
    customerSearchLoading,
    customerSearchError,
    filteredCustomers,
    customerSearch,
    setCustomerSearch,
    searchCustomers,
    selectCustomer,
    clearCustomer,
    lastCustomerEntity,
    paymentConditions,
    paymentConditionId,
    setPaymentConditionId,
    selectedPaymentCondition,
    paymentPickerOpen,
    setPaymentPickerOpen,
    canPickSeller,
    canOverrideUnitPrice,
    saleSellers,
    assignedSellerId,
    setAssignedSellerId,
    assignedSellerLabel,
    sellerPickerOpen,
    setSellerPickerOpen,
    usableTables,
    priceTableId,
    selectedPriceTable,
    priceTablePickerOpen,
    setPriceTablePickerOpen,
    requestPriceTableId,
    notes,
    setNotes,
    catalog,
    cartLines,
    cartTotal,
    cartQtyByProductId,
    creditInfo,
    creditLoading,
    creditBlockedCheckout,
    canAccessProducts,
    canAccessFinalize,
    canFinalize,
    bumpQty,
    setCartQty,
    scheduleProductTap,
    applyLineDiscount,
    setLineUnitPrice,
    priceTablePicker,
    confirmPriceTableOption,
    closePriceTablePicker,
    cartProductStub,
    cartLineTotal,
    barcodeOpen,
    setBarcodeOpen,
    scanMsg,
    scanMsgOk,
    clearScanMsg,
    onBarcode,
    err,
    create,
    finalize,
    openCustomerCredit,
    emptyCatalogMessage,
  };
}
