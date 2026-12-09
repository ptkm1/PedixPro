import type { OrderOperation, Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { decToNum } from "../util/money.js";
import { resolveOrderItemUnitCost } from "../util/order-item-cost.js";
import {
  applyOrderSellerFilter,
  sellerLabelOrDirect,
} from "../util/order-seller-filter.js";

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Snapshot da venda se for > 0; senão custo do cadastro (pedidos antigos sem carimbo). */
function monitoringUnitCost(item: {
  unitCost?: unknown | null;
  product?: { costPrice?: unknown | null } | null;
}): number | null {
  const snap =
    item.unitCost != null ? decToNum(item.unitCost) : Number.NaN;
  if (Number.isFinite(snap) && snap > 0) return snap;
  return resolveOrderItemUnitCost({
    unitCost: null,
    product: item.product,
  });
}

function parseOptionalDate(raw: string | undefined): Date | null {
  const s = raw?.trim();
  if (!s) return null;
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function resolvePeriod(from?: string, to?: string): { start: Date; end: Date } {
  const fromDt = parseOptionalDate(from);
  const toDt = parseOptionalDate(to);
  if (fromDt && toDt) return { start: fromDt, end: toDt };
  if (fromDt && !toDt) return { start: fromDt, end: new Date() };
  const now = new Date();
  if (!fromDt && toDt) {
    return {
      start: new Date(Date.UTC(toDt.getUTCFullYear(), toDt.getUTCMonth(), 1, 3, 0, 0, 0)),
      end: toDt,
    };
  }
  return {
    start: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 3, 0, 0, 0)),
    end: now,
  };
}

function taxFromSnapshot(snap: unknown): number {
  if (!snap || typeof snap !== "object") return 0;
  const o = snap as Record<string, unknown>;
  const n = (k: string) => {
    const v = o[k];
    const x = typeof v === "number" ? v : Number(v);
    return Number.isFinite(x) ? x : 0;
  };
  return roundMoney(n("icms") + n("pis") + n("cofins") + n("ipi") + n("fcp") + n("vST"));
}

type Acc = {
  label: string;
  extra?: string;
  orderIds: Set<string>;
  customerIds: Set<string>;
  productQty: number;
  saleAmount: number;
  cmv: number;
  commission: number;
  discount: number;
};

function emptyAcc(label: string, extra?: string): Acc {
  return {
    label,
    extra,
    orderIds: new Set(),
    customerIds: new Set(),
    productQty: 0,
    saleAmount: 0,
    cmv: 0,
    commission: 0,
    discount: 0,
  };
}

function bump(
  map: Map<string, Acc>,
  id: string,
  label: string,
  extra: string | undefined,
  delta: {
    orderId: string;
    customerId: string | null;
    productQty: number;
    saleAmount: number;
    cmv: number;
    commission: number;
    discount: number;
  },
) {
  const acc = map.get(id) ?? emptyAcc(label, extra);
  acc.orderIds.add(delta.orderId);
  if (delta.customerId) acc.customerIds.add(delta.customerId);
  acc.productQty += delta.productQty;
  acc.saleAmount += delta.saleAmount;
  acc.cmv += delta.cmv;
  acc.commission += delta.commission;
  acc.discount += delta.discount;
  map.set(id, acc);
}

export type SalesMonitoringRow = {
  id: string;
  label: string;
  extra?: string;
  orderCount: number;
  customerCount: number;
  productQty: number;
  saleAmount: number;
  cmv?: number;
  cmvPct?: number;
  otherVariableExpenses?: number;
  grossProfit?: number;
  marginPct?: number;
};

export type SalesMonitoringSellerRow = SalesMonitoringRow & {
  bySupplier: SalesMonitoringRow[];
  byProduct: SalesMonitoringRow[];
};

function accToRow(id: string, a: Acc, includeProfit: boolean): SalesMonitoringRow {
  const saleAmount = roundMoney(a.saleAmount);
  const cmv = roundMoney(a.cmv);
  const other = roundMoney(a.commission);
  const grossProfit = roundMoney(saleAmount - cmv - other);
  const marginPct = saleAmount > 0 ? roundMoney((grossProfit / saleAmount) * 100) : 0;
  const cmvPct = saleAmount > 0 ? roundMoney((cmv / saleAmount) * 100) : 0;
  const row: SalesMonitoringRow = {
    id,
    label: a.label,
    extra: a.extra,
    orderCount: a.orderIds.size,
    customerCount: a.customerIds.size,
    productQty: a.productQty,
    saleAmount,
  };
  if (includeProfit) {
    row.cmv = cmv;
    row.cmvPct = cmvPct;
    row.otherVariableExpenses = other;
    row.grossProfit = grossProfit;
    row.marginPct = marginPct;
  }
  return row;
}

function sortRows(rows: SalesMonitoringRow[]): SalesMonitoringRow[] {
  return rows.sort((a, b) => b.saleAmount - a.saleAmount || a.label.localeCompare(b.label, "pt-BR"));
}

export type SalesMonitoringTotals = {
  saleAmount: number;
  orderCount: number;
  productQty: number;
  avgTicket: number;
  positivacao: number;
  discountTotal: number;
  taxTotal: number;
  cmv?: number;
  cmvPct?: number;
  otherVariableExpenses?: number;
  grossProfit?: number;
  marginPct?: number;
  linesMissingCost: number;
};

export type SalesMonitoringReport = {
  period: { from: string; to: string };
  includeProfit: boolean;
  totals: SalesMonitoringTotals;
  sellers: SalesMonitoringSellerRow[];
  suppliers: SalesMonitoringRow[];
  products: SalesMonitoringRow[];
};

const orderSelect = {
  id: true,
  sellerId: true,
  customerId: true,
  totalAmount: true,
  comboDiscountTotal: true,
  seller: {
    select: {
      teamId: true,
      team: { select: { name: true } },
      user: { select: { name: true } },
    },
  },
  items: {
    select: {
      productId: true,
      productName: true,
      quantity: true,
      unitPrice: true,
      unitCost: true,
      commissionAmount: true,
      product: {
        select: {
          costPrice: true,
          supplierId: true,
          supplier: { select: { tradeName: true, legalName: true } },
        },
      },
    },
  },
} as const;

export async function buildSalesMonitoring(params: {
  organizationId: string;
  from?: string;
  to?: string;
  sellerId?: string;
  sellerIds?: string[];
  supplierId?: string;
  teamId?: string;
  operation?: OrderOperation;
  establishmentIds?: string[];
  includeProfit: boolean;
}): Promise<SalesMonitoringReport> {
  const period = resolvePeriod(params.from, params.to);
  const where: Prisma.OrderWhereInput = {
    organizationId: params.organizationId,
    status: "CONFIRMED",
    createdAt: { gte: period.start, lte: period.end },
  };
  if (params.sellerIds?.length) {
    where.sellerId = { in: params.sellerIds };
  }
  if (params.sellerId) {
    if (
      params.sellerIds?.length &&
      !params.sellerIds.includes(params.sellerId)
    ) {
      where.id = { in: [] };
    } else {
      applyOrderSellerFilter(where, params.sellerId);
    }
  }
  if (params.teamId) {
    where.seller = { is: { teamId: params.teamId } };
  }
  if (params.operation) where.operation = params.operation;
  if (params.establishmentIds?.length) {
    where.establishmentId = { in: params.establishmentIds };
  }

  const orders = await prisma.order.findMany({
    where,
    select: orderSelect,
  });

  const bySeller = new Map<string, Acc>();
  const bySupplier = new Map<string, Acc>();
  const byProduct = new Map<string, Acc>();
  const sellerSupplier = new Map<string, Map<string, Acc>>();
  const sellerProduct = new Map<string, Map<string, Acc>>();

  let saleAmount = 0;
  let productQty = 0;
  let commission = 0;
  let discountTotal = 0;
  let cmv = 0;
  let linesMissingCost = 0;
  const orderIds = new Set<string>();
  const customerIds = new Set<string>();

  for (const order of orders) {
    const billed = roundMoney(decToNum(order.totalAmount));
    const orderDiscount = roundMoney(decToNum(order.comboDiscountTotal ?? 0));
    const lineParts = order.items
      .filter((item) => {
        if (!params.supplierId) return true;
        return item.product.supplierId === params.supplierId;
      })
      .map((item) => {
        const lineGross = roundMoney(decToNum(item.unitPrice) * item.quantity);
        const unitCost = monitoringUnitCost(item);
        if (unitCost == null) linesMissingCost += 1;
        return {
          item,
          lineGross,
          lineCost: unitCost != null ? roundMoney(unitCost * item.quantity) : 0,
          lineCommission: item.commissionAmount ? decToNum(item.commissionAmount) : 0,
        };
      });
    if (!lineParts.length) continue;

    const gross = roundMoney(lineParts.reduce((s, p) => s + p.lineGross, 0));
    let allocatedRevenue = 0;
    let allocatedDiscount = 0;

    const sellerId = order.sellerId ?? "direct";
    const sellerName = sellerLabelOrDirect(order.seller?.user.name);
    const teamName = order.seller?.team?.name?.trim() || "—";

    lineParts.forEach((part, idx) => {
      const isLast = idx === lineParts.length - 1;
      const lineRevenue =
        gross <= 0
          ? 0
          : isLast
            ? roundMoney(billed - allocatedRevenue)
            : roundMoney((part.lineGross / gross) * billed);
      allocatedRevenue = roundMoney(allocatedRevenue + lineRevenue);
      const lineDiscount =
        orderDiscount <= 0 || gross <= 0
          ? 0
          : isLast
            ? roundMoney(orderDiscount - allocatedDiscount)
            : roundMoney((part.lineGross / gross) * orderDiscount);
      allocatedDiscount = roundMoney(allocatedDiscount + lineDiscount);

      const delta = {
        orderId: order.id,
        customerId: order.customerId,
        productQty: part.item.quantity,
        saleAmount: lineRevenue,
        cmv: part.lineCost,
        commission: part.lineCommission,
        discount: lineDiscount,
      };

      bump(bySeller, sellerId, sellerName, teamName, delta);
      const supId = part.item.product.supplierId ?? "none";
      const supName =
        part.item.product.supplier?.tradeName?.trim() ||
        part.item.product.supplier?.legalName?.trim() ||
        "Sem fornecedor";
      bump(bySupplier, supId, supName, undefined, delta);
      bump(byProduct, part.item.productId, part.item.productName, undefined, delta);

      const ss = sellerSupplier.get(sellerId) ?? new Map<string, Acc>();
      bump(ss, supId, supName, undefined, delta);
      sellerSupplier.set(sellerId, ss);
      const sp = sellerProduct.get(sellerId) ?? new Map<string, Acc>();
      bump(sp, part.item.productId, part.item.productName, undefined, delta);
      sellerProduct.set(sellerId, sp);

      saleAmount += lineRevenue;
      productQty += part.item.quantity;
      commission += part.lineCommission;
      discountTotal += lineDiscount;
      cmv += part.lineCost;
    });
    orderIds.add(order.id);
    if (order.customerId) customerIds.add(order.customerId);
  }

  let taxTotal = 0;
  if (orderIds.size) {
    const invoices = await prisma.fiscalInvoice.findMany({
      where: {
        organizationId: params.organizationId,
        direction: "OUTBOUND",
        status: "AUTHORIZED",
        orderId: { in: [...orderIds] },
      },
      select: { items: { select: { taxSnapshot: true } } },
    });
    for (const inv of invoices) {
      for (const it of inv.items) {
        taxTotal += taxFromSnapshot(it.taxSnapshot);
      }
    }
    taxTotal = roundMoney(taxTotal);
  }

  const sale = roundMoney(saleAmount);
  const cmvR = roundMoney(cmv);
  const other = roundMoney(commission);
  const profit = roundMoney(sale - cmvR - other);
  const totals: SalesMonitoringTotals = {
    saleAmount: sale,
    orderCount: orderIds.size,
    productQty,
    avgTicket: orderIds.size > 0 ? roundMoney(sale / orderIds.size) : 0,
    positivacao: customerIds.size,
    discountTotal: roundMoney(discountTotal),
    taxTotal,
    linesMissingCost,
  };
  if (params.includeProfit) {
    totals.cmv = cmvR;
    totals.cmvPct = sale > 0 ? roundMoney((cmvR / sale) * 100) : 0;
    totals.otherVariableExpenses = other;
    totals.grossProfit = profit;
    totals.marginPct = sale > 0 ? roundMoney((profit / sale) * 100) : 0;
  }

  const sellers: SalesMonitoringSellerRow[] = sortRows(
    [...bySeller.entries()].map(([id, a]) => accToRow(id, a, params.includeProfit)),
  ).map((row) => ({
    ...row,
    bySupplier: sortRows(
      [...(sellerSupplier.get(row.id)?.entries() ?? [])].map(([id, a]) =>
        accToRow(id, a, params.includeProfit),
      ),
    ),
    byProduct: sortRows(
      [...(sellerProduct.get(row.id)?.entries() ?? [])].map(([id, a]) =>
        accToRow(id, a, params.includeProfit),
      ),
    ),
  }));

  return {
    period: { from: period.start.toISOString(), to: period.end.toISOString() },
    includeProfit: params.includeProfit,
    totals,
    sellers,
    suppliers: sortRows(
      [...bySupplier.entries()].map(([id, a]) => accToRow(id, a, params.includeProfit)),
    ),
    products: sortRows(
      [...byProduct.entries()].map(([id, a]) => accToRow(id, a, params.includeProfit)),
    ),
  };
}
