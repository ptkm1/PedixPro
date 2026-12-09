import type { CustomerRecord } from "@pedidos/shared";
import { matchesCustomerQuery } from "@pedidos/shared";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import {
  fetchSellerCustomers,
  fetchSellerSales,
  SELLER_CUSTOMERS_KEY,
  SELLER_SALES_KEY,
  sellerOfflineStaleTime,
} from "../../lib/seller-offline-queries";
import { useDebouncedValue } from "../useDebouncedValue";
import type { SellerOrderListItem } from "./useSalesListScreen";

export type CustomerFilterId =
  | "all"
  | "active"
  | "no_recent_sale"
  | "alerts"
  | "mine"
  | "gps"
  | "inactive";

export type CustomerSortId =
  | "name_asc"
  | "recent_sale"
  | "longest_without_sale"
  | "highest_revenue";

export type CustomerSalesMetrics = {
  orderCount: number;
  totalRevenue: number;
  lastOrderDate: string | null;
  lastOrderAmount: number | null;
  daysSinceLastOrder: number | null;
  abcCurve: "A" | "B" | "C" | null;
};

export type EnrichedCustomerItem = {
  customer: CustomerRecord;
  sales: CustomerSalesMetrics;
  hasGps: boolean;
  isMine: boolean;
  hasCreditAlert: boolean;
  hasApprovalAlert: boolean;
  hasAnyAlert: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const RECENT_SALE_DAYS = 30;

function parseCoord(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const t = value.trim();
    if (!t) return null;
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  if (typeof value === "object") {
    const dec = value as { toNumber?: () => number; toString?: () => string };
    if (typeof dec.toNumber === "function") {
      const n = dec.toNumber();
      return Number.isFinite(n) ? n : null;
    }
    if (typeof dec.toString === "function") {
      const n = Number(dec.toString());
      return Number.isFinite(n) ? n : null;
    }
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function customerCoordinates(
  c: CustomerRecord,
): { latitude: number; longitude: number } | null {
  const lat = parseCoord(c.latitude);
  const lng = parseCoord(c.longitude);
  if (lat == null || lng == null) return null;
  if (lat === 0 && lng === 0) return null;
  return { latitude: lat, longitude: lng };
}

export function useCustomersScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  const [filter, setFilter] = useState<CustomerFilterId>("all");
  const [sortBy, setSortBy] = useState<CustomerSortId>("name_asc");
  const [selectedCity, setSelectedCity] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: SELLER_CUSTOMERS_KEY,
    staleTime: sellerOfflineStaleTime,
    queryFn: fetchSellerCustomers,
  });

  const salesQuery = useQuery({
    queryKey: SELLER_SALES_KEY,
    staleTime: sellerOfflineStaleTime,
    queryFn: fetchSellerSales,
  });

  const customers = useMemo(
    () => listQuery.data ?? ([] as CustomerRecord[]),
    [listQuery.data],
  );
  const orders = useMemo(
    () => salesQuery.data ?? ([] as SellerOrderListItem[]),
    [salesQuery.data],
  );

  const enrichedCustomers = useMemo<EnrichedCustomerItem[]>(() => {
    const nowMs = Date.now();
    const map = new Map<
      string,
      {
        orderCount: number;
        totalRevenue: number;
        lastOrderDate: string | null;
        lastOrderMs: number;
        lastOrderAmount: number | null;
      }
    >();

    for (const o of orders) {
      if (!o.customerId || o.status === "CANCELLED") continue;
      const amt = Number(o.totalAmount) || 0;
      const createdMs = new Date(o.createdAt).getTime();
      const validDate = Number.isFinite(createdMs);
      const prev = map.get(o.customerId) ?? {
        orderCount: 0,
        totalRevenue: 0,
        lastOrderDate: null,
        lastOrderMs: 0,
        lastOrderAmount: null,
      };
      prev.orderCount += 1;
      if (o.status === "CONFIRMED") {
        prev.totalRevenue = Math.round((prev.totalRevenue + amt) * 100) / 100;
      }
      if (validDate && createdMs >= prev.lastOrderMs) {
        prev.lastOrderMs = createdMs;
        prev.lastOrderDate = o.createdAt;
        prev.lastOrderAmount = amt;
      }
      map.set(o.customerId, prev);
    }

    // Cálculo de Curva ABC sobre o faturamento confirmado na carteira
    const totalPortfolioRevenue = [...map.values()].reduce(
      (acc, v) => acc + v.totalRevenue,
      0,
    );
    const abcMap = new Map<string, "A" | "B" | "C">();
    if (totalPortfolioRevenue > 0) {
      const ranked = [...map.entries()]
        .filter(([, v]) => v.totalRevenue > 0)
        .sort((a, b) => b[1].totalRevenue - a[1].totalRevenue);
      let cumulative = 0;
      for (const [cid, v] of ranked) {
        const shareBefore = cumulative / totalPortfolioRevenue;
        cumulative += v.totalRevenue;
        if (shareBefore < 0.7) abcMap.set(cid, "A");
        else if (shareBefore < 0.9) abcMap.set(cid, "B");
        else abcMap.set(cid, "C");
      }
    }

    return customers.map((customer) => {
      const m = map.get(customer.id);
      const daysSinceLastOrder =
        m && m.lastOrderMs > 0
          ? Math.max(0, Math.floor((nowMs - m.lastOrderMs) / DAY_MS))
          : null;

      const coords = customerCoordinates(customer);
      const isMine = Boolean(
        user?.sellerId && customer.sellerId === user.sellerId,
      );
      const hasCreditAlert = Boolean(
        customer.creditBlocked ||
          customer.creditSituation === "OVERDUE" ||
          (customer.creditOverdueAmount != null &&
            customer.creditOverdueAmount > 0),
      );
      const hasApprovalAlert =
        customer.approvalStatus === "PENDING" ||
        customer.approvalStatus === "REJECTED";

      return {
        customer,
        sales: {
          orderCount: m?.orderCount ?? 0,
          totalRevenue: m?.totalRevenue ?? 0,
          lastOrderDate: m?.lastOrderDate ?? null,
          lastOrderAmount: m?.lastOrderAmount ?? null,
          daysSinceLastOrder,
          abcCurve: abcMap.get(customer.id) ?? null,
        },
        hasGps: coords != null,
        isMine,
        hasCreditAlert,
        hasApprovalAlert,
        hasAnyAlert: hasCreditAlert || hasApprovalAlert,
      };
    });
  }, [customers, orders, user?.sellerId]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let inactiveCount = 0;
    let noRecentSaleCount = 0;
    let alertsCount = 0;
    let mineCount = 0;
    let gpsCount = 0;
    let positivados30d = 0;

    for (const item of enrichedCustomers) {
      const isInactive = item.customer.status === "INACTIVE";
      if (isInactive) inactiveCount += 1;
      else activeCount += 1;

      if (
        !isInactive &&
        item.customer.approvalStatus !== "REJECTED" &&
        (item.sales.daysSinceLastOrder == null ||
          item.sales.daysSinceLastOrder > RECENT_SALE_DAYS)
      ) {
        noRecentSaleCount += 1;
      }

      if (
        item.sales.daysSinceLastOrder != null &&
        item.sales.daysSinceLastOrder <= RECENT_SALE_DAYS
      ) {
        positivados30d += 1;
      }

      if (item.hasAnyAlert) alertsCount += 1;
      if (item.isMine) mineCount += 1;
      if (item.hasGps) gpsCount += 1;
    }

    return {
      total: enrichedCustomers.length,
      activeCount,
      inactiveCount,
      noRecentSaleCount,
      alertsCount,
      mineCount,
      gpsCount,
      positivados30d,
    };
  }, [enrichedCustomers]);

  const availableCities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { customer } of enrichedCustomers) {
      const city = customer.city?.trim();
      if (!city) continue;
      const label = customer.state?.trim()
        ? `${city}/${customer.state.trim().toUpperCase()}`
        : city;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
      .map(([label, count]) => ({ label, count }));
  }, [enrichedCustomers]);

  const filteredAndSorted = useMemo(() => {
    const q = debouncedSearch.trim();
    const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

    const list = enrichedCustomers.filter((item) => {
      const { customer, sales, hasGps, isMine, hasAnyAlert } = item;

      if (q && !matchesCustomerQuery(customer, q)) {
        return false;
      }

      if (selectedCity) {
        const city = customer.city?.trim();
        const label = city
          ? customer.state?.trim()
            ? `${city}/${customer.state.trim().toUpperCase()}`
            : city
          : "";
        if (label !== selectedCity) return false;
      }

      switch (filter) {
        case "active":
          return customer.status !== "INACTIVE";
        case "inactive":
          return customer.status === "INACTIVE";
        case "no_recent_sale":
          return (
            customer.status !== "INACTIVE" &&
            customer.approvalStatus !== "REJECTED" &&
            (sales.daysSinceLastOrder == null ||
              sales.daysSinceLastOrder > RECENT_SALE_DAYS)
          );
        case "alerts":
          return hasAnyAlert;
        case "mine":
          return isMine;
        case "gps":
          return hasGps;
        case "all":
        default:
          return true;
      }
    });

    return list.sort((a, b) => {
      switch (sortBy) {
        case "recent_sale": {
          const da = a.sales.lastOrderDate
            ? new Date(a.sales.lastOrderDate).getTime()
            : -1;
          const db = b.sales.lastOrderDate
            ? new Date(b.sales.lastOrderDate).getTime()
            : -1;
          if (db !== da) return db - da;
          return collator.compare(a.customer.name, b.customer.name);
        }
        case "longest_without_sale": {
          // Nunca comprou vem primeiro (Infinity), depois maior daysSinceLastOrder
          const da = a.sales.daysSinceLastOrder ?? Number.POSITIVE_INFINITY;
          const db = b.sales.daysSinceLastOrder ?? Number.POSITIVE_INFINITY;
          if (db !== da) return db - da;
          return collator.compare(a.customer.name, b.customer.name);
        }
        case "highest_revenue": {
          if (b.sales.totalRevenue !== a.sales.totalRevenue) {
            return b.sales.totalRevenue - a.sales.totalRevenue;
          }
          return collator.compare(a.customer.name, b.customer.name);
        }
        case "name_asc":
        default:
          return collator.compare(a.customer.name, b.customer.name);
      }
    });
  }, [enrichedCustomers, debouncedSearch, selectedCity, filter, sortBy]);

  function openCustomer(id: string) {
    router.push(`/customer/${id}`);
  }

  function openNewCustomer() {
    router.push("/customer/form");
  }

  function openQuickSale(customerId: string) {
    router.push({
      pathname: "/quick-sale",
      params: { customerId },
    });
  }

  function openCustomerCredit(customerId: string) {
    router.push(`/customer/${customerId}/credit`);
  }

  async function refreshAll() {
    await Promise.all([listQuery.refetch(), salesQuery.refetch()]);
  }

  return {
    customers,
    enrichedCustomers: filteredAndSorted,
    totalCount: customers.length,
    stats,
    availableCities,
    search,
    setSearch,
    debouncedSearch,
    filter,
    setFilter,
    sortBy,
    setSortBy,
    selectedCity,
    setSelectedCity,
    isLoading: listQuery.isLoading,
    isRefetching: listQuery.isRefetching || salesQuery.isRefetching,
    refetch: refreshAll,
    openCustomer,
    openNewCustomer,
    openQuickSale,
    openCustomerCredit,
  };
}
