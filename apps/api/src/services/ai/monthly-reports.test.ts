import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../management-reports.js", () => ({
  buildSalesScorecard: vi.fn(),
  buildStockHealthReport: vi.fn(),
  buildCreditAgingReport: vi.fn(),
}));

vi.mock("../financial-result-report.js", () => ({
  buildFinancialResult: vi.fn(),
}));

import { buildFinancialResult } from "../financial-result-report.js";
import {
  buildCreditAgingReport,
  buildSalesScorecard,
  buildStockHealthReport,
} from "../management-reports.js";
import { buildMonthlyReportsSnapshot } from "./monthly-reports.js";

const secretDocument = "12345678901";

beforeEach(() => {
  vi.mocked(buildSalesScorecard).mockResolvedValue({
    totals: { orderCount: 2, totalAmount: 100, avgTicket: 50 },
    bySeller: [
      { sellerId: "s1", name: "Ana", orderCount: 2, totalAmount: 100 },
    ],
    byProduct: [
      {
        productId: "p1",
        name: "Água",
        quantity: 3,
        orderCount: 2,
        totalAmount: 30,
      },
    ],
  } as never);
  vi.mocked(buildFinancialResult).mockResolvedValue({
    totals: {
      revenue: 100,
      productCost: 40,
      commission: 10,
      finalProfit: 20,
      finalMarginPct: 20,
    },
    previous: { revenue: 80, finalProfit: 10 },
    evolution: { revenuePct: 25, finalProfitPct: 100 },
    bySeller: [
      { label: "Ana", revenue: 100, profit: 50, marginPct: 50 },
    ],
  } as never);
  vi.mocked(buildStockHealthReport).mockResolvedValue({
    totals: {
      productCount: 4,
      belowMinCount: 1,
      aboveMaxCount: 0,
      stagnantWithStockCount: 1,
      approxValuation: 200,
    },
    belowMin: [{ name: "Água", quantity: 1, deficit: 5, sku: "SKU-1" }],
  } as never);
  vi.mocked(buildCreditAgingReport).mockResolvedValue({
    totals: {
      openBalance: 10,
      buckets: {
        current: 4,
        d1_30: 6,
        d31_60: 0,
        d61_90: 0,
        d90_plus: 0,
      },
      blockedCustomers: 1,
      overLimitCustomers: 0,
    },
    customers: [
      { name: "Cliente Sigiloso", document: secretDocument },
    ],
  } as never);
});

describe("relatórios do mês", () => {
  it("repassa só a organização pedida e não leva documento de cliente", async () => {
    const snapshot = await buildMonthlyReportsSnapshot({
      organizationId: "org-a",
      periodKey: "2026-11",
      timeZone: "America/Sao_Paulo",
    });

    for (const call of [
      vi.mocked(buildSalesScorecard).mock.calls[0]?.[0],
      vi.mocked(buildFinancialResult).mock.calls[0]?.[0],
    ]) {
      expect(call).toMatchObject({ organizationId: "org-a" });
      expect(JSON.stringify(call)).not.toContain("org-b");
    }
    expect(vi.mocked(buildStockHealthReport)).toHaveBeenCalledWith("org-a");
    expect(vi.mocked(buildCreditAgingReport)).toHaveBeenCalledWith("org-a");

    const json = JSON.stringify(snapshot);
    expect(json).not.toContain(secretDocument);
    expect(json).not.toContain("Cliente Sigiloso");
    expect(json).not.toContain("SKU-1");
    expect(snapshot.sales.totalAmount).toBe(100);
    expect(snapshot.sales.topSellers).toEqual([
      { name: "Ana", orderCount: 2, totalAmount: 100 },
    ]);
    expect(snapshot.credit.openBalance).toBe(10);
    expect(snapshot.financial.profit).toBe(20);
  });
});
