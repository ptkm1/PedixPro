import type { MonthlyReportsSnapshot } from "@pedidos/shared";
import { buildFinancialResult } from "../financial-result-report.js";
import {
  buildCreditAgingReport,
  buildSalesScorecard,
  buildStockHealthReport,
} from "../management-reports.js";
import {
  monthWindow,
  readMonthlyInsightTimeZone,
} from "./monthly-insight-period.js";

const TOP = 5;

function top<T>(rows: T[] | undefined): T[] {
  return (rows ?? []).slice(0, TOP);
}

/**
 * Monta os quatro relatórios do mês, recortados pela organização.
 * O JSON que segue para a IA não leva documento, pedido nem lista de clientes.
 */
export async function buildMonthlyReportsSnapshot(params: {
  organizationId: string;
  periodKey: string;
  timeZone?: string;
}): Promise<MonthlyReportsSnapshot> {
  const timeZone = params.timeZone ?? readMonthlyInsightTimeZone();
  const window = monthWindow(params.periodKey, timeZone);
  const from = window.start.toISOString();
  const to = window.end.toISOString();
  const organizationId = params.organizationId;

  const [sales, financial, stock, credit] = await Promise.all([
    buildSalesScorecard({ organizationId, from, to }),
    buildFinancialResult({
      organizationId,
      from,
      to,
      includeFixedCosts: true,
      periodGroup: "month",
    }),
    buildStockHealthReport(organizationId),
    buildCreditAgingReport(organizationId),
  ]);

  return {
    periodKey: window.periodKey,
    periodLabel: window.periodLabel,
    from,
    to,
    sales: {
      orderCount: sales.totals.orderCount,
      totalAmount: sales.totals.totalAmount,
      avgTicket: sales.totals.avgTicket,
      topSellers: top(sales.bySeller).map((row) => ({
        name: row.name,
        orderCount: row.orderCount,
        totalAmount: row.totalAmount,
      })),
      topProducts: top(sales.byProduct).map((row) => ({
        name: row.name,
        quantity: row.quantity,
        totalAmount: row.totalAmount,
      })),
    },
    financial: {
      revenue: financial.totals.revenue,
      productCost: financial.totals.productCost,
      commission: financial.totals.commission,
      profit: financial.totals.finalProfit,
      marginPct: financial.totals.finalMarginPct,
      previousRevenue: financial.previous.revenue,
      previousProfit: financial.previous.finalProfit,
      revenuePct: financial.evolution.revenuePct,
      profitPct: financial.evolution.finalProfitPct,
      topSellers: top(financial.bySeller).map((row) => ({
        name: row.label,
        revenue: row.revenue,
        profit: row.profit,
        marginPct: row.marginPct,
      })),
    },
    stock: {
      productCount: stock.totals.productCount,
      belowMinCount: stock.totals.belowMinCount,
      aboveMaxCount: stock.totals.aboveMaxCount,
      stagnantWithStockCount: stock.totals.stagnantWithStockCount,
      approxValuation: stock.totals.approxValuation,
      belowMinSample: top(stock.belowMin).map((row) => ({
        name: typeof row.name === "string" ? row.name : "",
        quantity: typeof row.quantity === "number" ? row.quantity : 0,
        deficit: typeof row.deficit === "number" ? row.deficit : 0,
      })),
    },
    credit: {
      openBalance: credit.totals.openBalance,
      buckets: {
        current: credit.totals.buckets.current,
        d1_30: credit.totals.buckets.d1_30,
        d31_60: credit.totals.buckets.d31_60,
        d61_90: credit.totals.buckets.d61_90,
        d90_plus: credit.totals.buckets.d90_plus,
      },
      blockedCustomers: credit.totals.blockedCustomers,
      overLimitCustomers: credit.totals.overLimitCustomers,
    },
  };
}
