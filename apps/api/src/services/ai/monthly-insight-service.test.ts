import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MonthlyReportsSnapshot } from "@pedidos/shared";
import type { ChatProvider } from "./chat/types.js";

vi.mock("../../db.js", () => ({
  prisma: {
    organizationMonthlyInsight: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      upsert: vi.fn(),
    },
    aiUsageEvent: {
      count: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
  },
}));

vi.mock("../billing/entitlements.js", () => ({
  orgHasPlanFeature: vi.fn(async () => true),
}));

vi.mock("./monthly-reports.js", () => ({
  buildMonthlyReportsSnapshot: vi.fn(),
}));

import { prisma } from "../../db.js";
import { orgHasPlanFeature } from "../billing/entitlements.js";
import { buildMonthlyReportsSnapshot } from "./monthly-reports.js";
import {
  generateMonthlyInsight,
  MonthlyInsightError,
} from "./monthly-insight-service.js";

const reports: MonthlyReportsSnapshot = {
  periodKey: "2026-11",
  periodLabel: "novembro de 2026",
  from: "2026-11-01T03:00:00.000Z",
  to: "2026-12-01T02:59:59.999Z",
  sales: {
    orderCount: 2,
    totalAmount: 100,
    avgTicket: 50,
    topSellers: [{ name: "Ana", orderCount: 2, totalAmount: 100 }],
    topProducts: [],
  },
  financial: {
    revenue: 100,
    productCost: 40,
    commission: 10,
    profit: 20,
    marginPct: 20,
    previousRevenue: 80,
    previousProfit: 10,
    revenuePct: 25,
    profitPct: 100,
    topSellers: [],
  },
  stock: {
    productCount: 4,
    belowMinCount: 1,
    aboveMaxCount: 0,
    stagnantWithStockCount: 0,
    approxValuation: 200,
    belowMinSample: [],
  },
  credit: {
    openBalance: 10,
    buckets: { current: 4, d1_30: 6, d31_60: 0, d61_90: 0, d90_plus: 0 },
    blockedCustomers: 0,
    overLimitCustomers: 0,
  },
};

const insightJson = {
  periodLabel: "novembro de 2026",
  headline: "Dois pedidos e crédito curto no vencido.",
  reports: [
    { id: "vendas", title: "Vendas", summary: "2 pedidos, R$ 100." },
    { id: "financeiro", title: "Financeiro", summary: "Lucro R$ 20." },
    { id: "estoque", title: "Estoque", summary: "1 item abaixo do mínimo." },
    { id: "credito", title: "Crédito", summary: "R$ 10 em aberto." },
  ],
  sections: [
    {
      id: "resumo",
      title: "Resumo",
      items: [{ text: "O mês fechou com 2 pedidos.", severity: "info" }],
    },
  ],
};

const savedRow = {
  periodKey: "2026-11",
  reports,
  insight: insightJson,
  model: "openai/gpt-oss-120b",
  promptTokens: 11,
  completionTokens: 7,
  totalTokens: 18,
  estimatedCostUsd: null,
  source: "manual",
  generatedAt: new Date("2026-12-01T09:00:00.000Z"),
};

function provider(content: string, onCall?: (user: string) => void): ChatProvider {
  return {
    id: "groq",
    complete: async (request) => {
      const user = request.messages.find((message) => message.role === "user");
      onCall?.(user?.content ?? "");
      return {
        content,
        model: "openai/gpt-oss-120b",
        usage: { promptTokens: 11, completionTokens: 7, totalTokens: 18 },
      };
    },
    stream: async function* () {
      yield { type: "delta" as const, text: "" };
    },
  };
}

const originalKey = process.env.GROQ_API_KEY;

beforeEach(() => {
  delete process.env.GROQ_API_KEY;
  vi.mocked(prisma.organizationMonthlyInsight.upsert).mockClear();
  vi.mocked(prisma.aiUsageEvent.create).mockClear();
  vi.mocked(buildMonthlyReportsSnapshot).mockClear();
  vi.mocked(orgHasPlanFeature).mockResolvedValue(true);
  vi.mocked(prisma.aiUsageEvent.count).mockResolvedValue(0);
  vi.mocked(prisma.organizationMonthlyInsight.findFirst).mockResolvedValue(null);
  vi.mocked(prisma.organizationMonthlyInsight.findUnique).mockResolvedValue(null);
  vi.mocked(prisma.organizationMonthlyInsight.upsert).mockResolvedValue(
    savedRow as never,
  );
  vi.mocked(prisma.aiUsageEvent.create).mockResolvedValue({ id: "evt" } as never);
  vi.mocked(buildMonthlyReportsSnapshot).mockResolvedValue(reports);
});

afterEach(() => {
  if (originalKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalKey;
});

describe("generateMonthlyInsight", () => {
  it("pede o insight só com os relatórios da organização e grava o uso sem o texto", async () => {
    process.env.GROQ_API_KEY = "gsk_nao_chamar_rede";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    let userPrompt = "";
    const result = await generateMonthlyInsight({
      organizationId: "org-1",
      userId: "user-1",
      source: "manual",
      periodKey: "2026-11",
      now: new Date("2026-12-09T12:00:00.000Z"),
      provider: provider(JSON.stringify(insightJson), (user) => {
        userPrompt = user;
      }),
    });

    expect(result.outcome).toBe("generated");
    expect(buildMonthlyReportsSnapshot).toHaveBeenCalledWith({
      organizationId: "org-1",
      periodKey: "2026-11",
    });
    expect(userPrompt).toContain("100");
    expect(userPrompt).not.toContain("org-2");
    expect(userPrompt).not.toContain("gsk_nao_chamar_rede");

    const usage = vi.mocked(prisma.aiUsageEvent.create).mock.calls[0]?.[0].data;
    expect(usage).toMatchObject({
      organizationId: "org-1",
      userId: "user-1",
      kind: "monthly_insight",
      totalTokens: 18,
    });
    expect(JSON.stringify(usage)).not.toContain("gsk_");
    expect(JSON.stringify(usage)).not.toContain("Dois pedidos");
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("não chama o Groq sem chave nem com plano sem reports_ai", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const complete = vi.fn();
    await expect(
      generateMonthlyInsight({
        organizationId: "org-1",
        userId: "user-1",
        source: "manual",
        periodKey: "2026-11",
        now: new Date("2026-12-09T12:00:00.000Z"),
        provider: { id: "groq", complete, stream: async function* () {} },
      }),
    ).rejects.toBeInstanceOf(MonthlyInsightError);
    expect(complete).not.toHaveBeenCalled();

    process.env.GROQ_API_KEY = "gsk_nao_chamar_rede";
    vi.mocked(orgHasPlanFeature).mockResolvedValue(false);
    await expect(
      generateMonthlyInsight({
        organizationId: "org-1",
        userId: "user-1",
        source: "manual",
        periodKey: "2026-11",
        now: new Date("2026-12-09T12:00:00.000Z"),
        provider: { id: "groq", complete, stream: async function* () {} },
      }),
    ).rejects.toBeInstanceOf(MonthlyInsightError);
    expect(complete).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("isola a organização na gravação e no cron não repete o mês", async () => {
    process.env.GROQ_API_KEY = "gsk_nao_chamar_rede";
    await generateMonthlyInsight({
      organizationId: "org-2",
      userId: "user-2",
      source: "manual",
      periodKey: "2026-11",
      now: new Date("2026-12-09T12:00:00.000Z"),
      provider: provider(JSON.stringify(insightJson)),
    });
    const where = vi.mocked(prisma.organizationMonthlyInsight.upsert).mock
      .calls[0]?.[0].where;
    expect(where).toEqual({
      organizationId_periodKey: {
        organizationId: "org-2",
        periodKey: "2026-11",
      },
    });

    vi.mocked(prisma.organizationMonthlyInsight.findUnique).mockResolvedValue({
      ...savedRow,
      source: "cron",
    } as never);
    const skipped = await generateMonthlyInsight({
      organizationId: "org-2",
      userId: null,
      source: "cron",
      periodKey: "2026-11",
      now: new Date("2026-12-09T12:00:00.000Z"),
      skipPlanCheck: true,
      provider: provider(JSON.stringify(insightJson)),
    });
    expect(skipped.outcome).toBe("skipped");
    expect(vi.mocked(buildMonthlyReportsSnapshot)).toHaveBeenCalledTimes(1);
  });

  it("não registra o texto quando a resposta sai do schema", async () => {
    process.env.GROQ_API_KEY = "gsk_nao_chamar_rede";
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(
      generateMonthlyInsight({
        organizationId: "org-1",
        userId: "user-1",
        source: "manual",
        periodKey: "2026-11",
        now: new Date("2026-12-09T12:00:00.000Z"),
        provider: provider("cpf 12345678901 fora do json"),
      }),
    ).rejects.toBeInstanceOf(MonthlyInsightError);
    expect(prisma.organizationMonthlyInsight.upsert).not.toHaveBeenCalled();
    expect(warn.mock.calls.map((call) => String(call[0])).join("")).not.toContain(
      "12345678901",
    );
    warn.mockRestore();
  });
});
