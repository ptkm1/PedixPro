/** Relatório mensal da organização + insight gerado em cima desses números. */

export const MONTHLY_REPORT_IDS = [
  "vendas",
  "financeiro",
  "estoque",
  "credito",
] as const;

export type MonthlyReportId = (typeof MONTHLY_REPORT_IDS)[number];

export const MONTHLY_INSIGHT_SECTION_IDS = [
  "resumo",
  "alertas",
  "oportunidades",
  "acoes",
] as const;

export type MonthlyInsightSectionId =
  (typeof MONTHLY_INSIGHT_SECTION_IDS)[number];

export type MonthlyInsightSeverity = "info" | "warn" | "crit";

export type MonthlyInsightItem = {
  text: string;
  severity?: MonthlyInsightSeverity;
  href?: string;
};

export type MonthlyInsightSection = {
  id: MonthlyInsightSectionId;
  title: string;
  items: MonthlyInsightItem[];
};

/** Texto que a IA escreve a partir do relatório numérico. */
export type MonthlyReportNarrative = {
  id: MonthlyReportId;
  title: string;
  summary: string;
};

export type MonthlyInsightPayload = {
  periodLabel: string;
  headline: string;
  reports: MonthlyReportNarrative[];
  sections: MonthlyInsightSection[];
};

export type MonthlyReportsSnapshot = {
  periodKey: string;
  periodLabel: string;
  from: string;
  to: string;
  sales: {
    orderCount: number;
    totalAmount: number;
    avgTicket: number;
    topSellers: Array<{
      name: string;
      orderCount: number;
      totalAmount: number;
    }>;
    topProducts: Array<{
      name: string;
      quantity: number;
      totalAmount: number;
    }>;
  };
  financial: {
    revenue: number;
    productCost: number;
    commission: number;
    profit: number;
    marginPct: number;
    previousRevenue: number;
    previousProfit: number;
    revenuePct: number | null;
    profitPct: number | null;
    topSellers: Array<{
      name: string;
      revenue: number;
      profit: number;
      marginPct: number;
    }>;
  };
  stock: {
    productCount: number;
    belowMinCount: number;
    aboveMaxCount: number;
    stagnantWithStockCount: number;
    approxValuation: number;
    belowMinSample: Array<{
      name: string;
      quantity: number;
      deficit: number;
    }>;
  };
  credit: {
    openBalance: number;
    buckets: {
      current: number;
      d1_30: number;
      d31_60: number;
      d61_90: number;
      d90_plus: number;
    };
    blockedCustomers: number;
    overLimitCustomers: number;
  };
};

export type MonthlyInsightSource = "manual" | "cron";

export type MonthlyInsightRecord = {
  periodKey: string;
  reports: MonthlyReportsSnapshot;
  insight: MonthlyInsightPayload;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number | null;
  source: MonthlyInsightSource;
  generatedAt: string;
};

export type MonthlyInsightStatus = {
  /** GROQ_API_KEY presente no servidor. A chave em si não sai da API. */
  configured: boolean;
  planAllowed: boolean;
  canGenerate: boolean;
  reason: string | null;
  model: string;
  periodKey: string;
  periodLabel: string;
  latest: MonthlyInsightRecord | null;
  usageThisMonth: number;
  maxPerMonth: number;
  cooldownMinutes: number;
  cooldownRemainingSeconds: number;
};
