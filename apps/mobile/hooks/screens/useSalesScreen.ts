import { useAuth } from "@/context/AuthContext";
import { useConfirm } from "@/context/ConfirmContext";
import { sharePdf } from "@/lib/api";
import { isRepeatableSale } from "@/lib/repeat-sale";
import { orderStatusBadgeLabel } from "@/lib/utils/order-status";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "expo-router";
import { useDebouncedValue } from "../useDebouncedValue";
import {
  useSalesListScreen,
  type SellerOrderListItem,
} from "./useSalesListScreen";

export type SaleFilterId =
  | "all"
  | "today"
  | "last7"
  | "last30"
  | "confirmed"
  | "pending"
  | "draft"
  | "cancelled"
  | "mine";

export type SaleSortId =
  | "recent"
  | "oldest"
  | "highest"
  | "lowest"
  | "customer_asc";

export type EnrichedSaleItem = {
  order: SellerOrderListItem;
  total: number;
  itemCount: number;
  lineCount: number;
  customerLabel: string;
  customerSubtitle: string | null;
  customerPhone: string | null;
  cityLabel: string | null;
  stageLabel: string;
  stageCode: string | null;
  paymentLabel: string | null;
  sellerName: string | null;
  isConfirmed: boolean;
  isCancelled: boolean;
  isPending: boolean;
  isDraft: boolean;
  isMine: boolean;
  canRepeat: boolean;
  /** Texto normalizado usado pela busca local. */
  searchText: string;
};

export function normalizeSaleSearch(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysBefore(date: Date, days: number): Date {
  const d = startOfDay(date);
  d.setDate(d.getDate() - days);
  return d;
}

function parseSalePaymentLabel(
  paymentCondition: SellerOrderListItem["paymentCondition"],
): string | null {
  if (!paymentCondition) return null;
  const name = paymentCondition.name?.trim();
  if (name) return name;
  const days = paymentCondition.days ?? 0;
  return days === 0 ? "À vista" : `${days} dias`;
}

export function useSalesScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { alert } = useConfirm();
  const base = useSalesListScreen();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [filter, setFilter] = useState<SaleFilterId>("all");
  const [sortBy, setSortBy] = useState<SaleSortId>("recent");
  const [pdfPendingId, setPdfPendingId] = useState<string | null>(null);

  const enrichedOrders = useMemo<EnrichedSaleItem[]>(() => {
    return base.orders.map((order) => {
      const total = Number(order.totalAmount) || 0;
      const itemCount = order.items.reduce(
        (acc, item) => acc + (Number(item.quantity) || 0),
        0,
      );

      const trade = order.customer?.tradeName?.trim() ?? "";
      const legal = order.customer?.legalName?.trim() ?? "";
      const name = order.customer?.name?.trim() ?? "";
      const customerLabel = trade || name || legal || "Consumidor avulso";
      const customerSubtitle =
        legal && normalizeSaleSearch(legal) !== normalizeSaleSearch(customerLabel)
          ? legal
          : trade && normalizeSaleSearch(trade) !== normalizeSaleSearch(customerLabel)
            ? trade
            : null;

      const city = order.customer?.city?.trim() ?? "";
      const state = order.customer?.state?.trim().toUpperCase() ?? "";
      const cityLabel = city ? (state ? `${city}/${state}` : city) : null;

      const isConfirmed = order.status === "CONFIRMED";
      const isCancelled = order.status === "CANCELLED";
      const isPending = order.status === "PENDING_CREDIT_APPROVAL";
      const isDraft = order.status === "DRAFT";
      const isMine = Boolean(
        user?.sellerId && order.sellerId === user.sellerId,
      );

      const searchText = normalizeSaleSearch(
        [
          order.orderNumber != null ? `#${order.orderNumber}` : "",
          order.orderNumber,
          order.customer?.name,
          order.customer?.tradeName,
          order.customer?.legalName,
          order.customer?.city,
          order.customer?.state,
          order.customer?.neighborhood,
          order.customer?.street,
          order.customer?.phone,
          order.customer?.cnpj,
          order.customer?.cpf,
          order.seller?.user?.name,
          order.situation?.name,
          order.situation?.code,
          order.paymentCondition?.name,
          order.paymentCondition?.code,
          order.priceTable?.name,
          ...order.items.map((item) => item.productName),
        ].join(" "),
      );

      return {
        order,
        total,
        itemCount,
        lineCount: order.items.length,
        customerLabel,
        customerSubtitle,
        customerPhone: order.customer?.phone?.trim() || null,
        cityLabel,
        stageLabel: orderStatusBadgeLabel(order.status, order.situation),
        stageCode: order.situation?.code ?? null,
        paymentLabel: parseSalePaymentLabel(order.paymentCondition),
        sellerName: order.seller?.user?.name?.trim() || null,
        isConfirmed,
        isCancelled,
        isPending,
        isDraft,
        isMine,
        canRepeat: isRepeatableSale(order),
        searchText,
      };
    });
  }, [base.orders, user?.sellerId]);

  const stats = useMemo(() => {
    const now = new Date();
    const today0 = startOfDay(now);
    const last7 = daysBefore(now, 6);
    const last30 = daysBefore(now, 29);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    let todayCount = 0;
    let last7Count = 0;
    let last30Count = 0;
    let confirmedCount = 0;
    let pendingCount = 0;
    let draftCount = 0;
    let cancelledCount = 0;
    let mineCount = 0;
    let todayRevenue = 0;
    let monthRevenue = 0;
    let monthConfirmedCount = 0;
    let last30Revenue = 0;
    let last30ConfirmedCount = 0;
    let pendingAmount = 0;

    for (const item of enrichedOrders) {
      const createdMs = new Date(item.order.createdAt).getTime();
      const hasValidDate = Number.isFinite(createdMs);

      if (hasValidDate && createdMs >= today0.getTime()) {
        todayCount += 1;
        if (item.isConfirmed) todayRevenue += item.total;
      }
      if (hasValidDate && createdMs >= last7.getTime()) last7Count += 1;
      if (hasValidDate && createdMs >= last30.getTime()) {
        last30Count += 1;
        if (item.isConfirmed) {
          last30Revenue += item.total;
          last30ConfirmedCount += 1;
        }
      }
      if (hasValidDate && createdMs >= monthStart.getTime() && item.isConfirmed) {
        monthRevenue += item.total;
        monthConfirmedCount += 1;
      }

      if (item.isConfirmed) confirmedCount += 1;
      if (item.isPending) {
        pendingCount += 1;
        pendingAmount += item.total;
      }
      if (item.isDraft) draftCount += 1;
      if (item.isCancelled) cancelledCount += 1;
      if (item.isMine) mineCount += 1;
    }

    return {
      total: enrichedOrders.length,
      todayCount,
      last7Count,
      last30Count,
      confirmedCount,
      pendingCount,
      draftCount,
      cancelledCount,
      mineCount,
      todayRevenue,
      monthRevenue,
      monthConfirmedCount,
      last30Revenue,
      last30ConfirmedCount,
      pendingAmount,
      avgTicket:
        monthConfirmedCount > 0 ? monthRevenue / monthConfirmedCount : 0,
      ticket30d:
        last30ConfirmedCount > 0 ? last30Revenue / last30ConfirmedCount : 0,
    };
  }, [enrichedOrders]);

  const filteredAndSorted = useMemo(() => {
    const now = new Date();
    const today0 = startOfDay(now).getTime();
    const last7 = daysBefore(now, 6).getTime();
    const last30 = daysBefore(now, 29).getTime();
    const query = normalizeSaleSearch(debouncedSearch);
    const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

    const list = enrichedOrders.filter((item) => {
      if (query && !item.searchText.includes(query)) return false;

      const createdMs = new Date(item.order.createdAt).getTime();
      const hasValidDate = Number.isFinite(createdMs);

      switch (filter) {
        case "today":
          return hasValidDate && createdMs >= today0;
        case "last7":
          return hasValidDate && createdMs >= last7;
        case "last30":
          return hasValidDate && createdMs >= last30;
        case "confirmed":
          return item.isConfirmed;
        case "pending":
          return item.isPending;
        case "draft":
          return item.isDraft;
        case "cancelled":
          return item.isCancelled;
        case "mine":
          return item.isMine;
        case "all":
        default:
          return true;
      }
    });

    return list.sort((a, b) => {
      const aMs = new Date(a.order.createdAt).getTime() || 0;
      const bMs = new Date(b.order.createdAt).getTime() || 0;
      switch (sortBy) {
        case "oldest":
          if (aMs !== bMs) return aMs - bMs;
          break;
        case "highest":
          if (b.total !== a.total) return b.total - a.total;
          break;
        case "lowest":
          if (a.total !== b.total) return a.total - b.total;
          break;
        case "customer_asc": {
          const byName = collator.compare(
            a.customerLabel,
            b.customerLabel,
          );
          if (byName !== 0) return byName;
          break;
        }
        case "recent":
        default:
          if (bMs !== aMs) return bMs - aMs;
          break;
      }
      return bMs - aMs;
    });
  }, [enrichedOrders, debouncedSearch, filter, sortBy]);

  const openOrder = useCallback(
    (id: string) => {
      router.push(`/(tabs)/vendas/${id}`);
    },
    [router],
  );

  const repeatOrder = useCallback(
    (id: string) => {
      router.push({
        pathname: "/quick-sale",
        params: { repeatSaleId: id },
      });
    },
    [router],
  );

  const shareOrderPdf = useCallback(
    async (order: SellerOrderListItem) => {
      if (pdfPendingId) return;
      setPdfPendingId(order.id);
      try {
        const code =
          order.orderNumber != null
            ? String(order.orderNumber)
            : order.id.slice(0, 8);
        await sharePdf(`/seller/sales/${order.id}/pdf`, `pedido-${code}.pdf`);
      } catch (err) {
        await alert({
          title: "PDF do pedido",
          description:
            err instanceof Error ? err.message : "Falha ao gerar PDF",
        });
      } finally {
        setPdfPendingId(null);
      }
    },
    [alert, pdfPendingId],
  );

  return {
    orders: base.orders,
    enrichedOrders: filteredAndSorted,
    totalCount: base.orders.length,
    stats,
    search,
    setSearch,
    debouncedSearch,
    filter,
    setFilter,
    sortBy,
    setSortBy,
    isLoading: base.isLoading,
    isRefetching: base.isRefetching,
    refetch: base.refetch,
    pending: base.pending,
    dead: base.dead,
    goQuickSale: base.goQuickSale,
    goRepeatSale: base.goRepeatSale,
    goOfflineQueue: base.goOfflineQueue,
    openOrder,
    repeatOrder,
    shareOrderPdf,
    pdfPendingId,
  };
}
