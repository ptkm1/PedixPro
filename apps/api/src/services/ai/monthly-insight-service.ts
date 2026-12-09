import type {
  MonthlyInsightPayload,
  MonthlyInsightRecord,
  MonthlyInsightSource,
  MonthlyInsightStatus,
  MonthlyReportsSnapshot,
} from "@pedidos/shared";
import { Prisma } from "@prisma/client";
import { prisma } from "../../db.js";
import { decToNum } from "../../util/money.js";
import { orgHasPlanFeature } from "../billing/entitlements.js";
import { readChatSettings } from "./chat/config.js";
import { createGroqChatProvider } from "./chat/groq-provider.js";
import {
  ChatError,
  type ChatProvider,
  type TokenUsage,
} from "./chat/types.js";
import {
  buildMonthlyInsightUserPrompt,
  extractJsonObject,
  MONTHLY_INSIGHT_SYSTEM_PROMPT,
  parseMonthlyInsightPayload,
} from "./monthly-insight-prompt.js";
import {
  assertPeriodNotFuture,
  currentMonthKey,
  monthWindow,
  periodLabel,
  previousMonthKey,
  readMonthlyInsightTimeZone,
} from "./monthly-insight-period.js";
import { buildMonthlyReportsSnapshot } from "./monthly-reports.js";

const USAGE_KIND = "monthly_insight";

export class MonthlyInsightError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "MonthlyInsightError";
    this.statusCode = statusCode;
  }
}

function readPositiveInt(envKey: string, fallback: number): number {
  const raw = process.env[envKey]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return fallback;
  return Math.floor(value);
}

export function readMonthlyInsightCooldownMinutes(): number {
  return readPositiveInt("MONTHLY_INSIGHT_COOLDOWN_MINUTES", 15);
}

export function readMonthlyInsightMaxPerMonth(): number {
  return readPositiveInt("MONTHLY_INSIGHT_MAX_PER_MONTH", 4);
}

function readMaxCompletionTokens(): number {
  const cap = readPositiveInt("MONTHLY_INSIGHT_MAX_COMPLETION_TOKENS", 1200);
  return Math.min(cap, readChatSettings().maxCompletionTokens);
}

type StoredRow = {
  periodKey: string;
  reports: unknown;
  insight: unknown;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: Prisma.Decimal | null;
  source: string;
  generatedAt: Date;
};

function asSource(value: string): MonthlyInsightSource {
  return value === "cron" ? "cron" : "manual";
}

export function toMonthlyInsightRecord(row: StoredRow): MonthlyInsightRecord {
  return {
    periodKey: row.periodKey,
    reports: row.reports as MonthlyReportsSnapshot,
    insight: row.insight as MonthlyInsightPayload,
    model: row.model,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    totalTokens: row.totalTokens,
    estimatedCostUsd:
      row.estimatedCostUsd != null ? decToNum(row.estimatedCostUsd) : null,
    source: asSource(row.source),
    generatedAt: row.generatedAt.toISOString(),
  };
}

async function countUsageThisMonth(organizationId: string, now: Date) {
  const timeZone = readMonthlyInsightTimeZone();
  const start = monthWindow(currentMonthKey(now, timeZone), timeZone).start;
  return prisma.aiUsageEvent.count({
    where: {
      organizationId,
      kind: USAGE_KIND,
      createdAt: { gte: start },
    },
  });
}

function resolveProvider(injected?: ChatProvider): ChatProvider {
  if (injected) return injected;
  if (!process.env.GROQ_API_KEY?.trim()) {
    throw new MonthlyInsightError(
      "O insight mensal está desligado neste servidor. A chave fica só na API.",
      503,
    );
  }
  return createGroqChatProvider();
}

export function resolveMonthlyPeriodKey(params: {
  periodKey?: string;
  now?: Date;
  timeZone?: string;
}): string {
  const now = params.now ?? new Date();
  const timeZone = params.timeZone ?? readMonthlyInsightTimeZone();
  const periodKey = params.periodKey?.trim() || previousMonthKey(now, timeZone);
  assertPeriodNotFuture(periodKey, now, timeZone);
  return periodKey;
}

export async function getMonthlyInsightStatus(params: {
  organizationId: string;
  periodKey?: string;
  now?: Date;
}): Promise<MonthlyInsightStatus> {
  const now = params.now ?? new Date();
  const periodKey = resolveMonthlyPeriodKey({
    periodKey: params.periodKey,
    now,
  });
  const configured = Boolean(process.env.GROQ_API_KEY?.trim());
  const planAllowed = await orgHasPlanFeature(
    params.organizationId,
    "reports_ai",
  );
  const [usageThisMonth, latestRow, lastAny] = await Promise.all([
    countUsageThisMonth(params.organizationId, now),
    prisma.organizationMonthlyInsight.findUnique({
      where: {
        organizationId_periodKey: {
          organizationId: params.organizationId,
          periodKey,
        },
      },
    }),
    prisma.organizationMonthlyInsight.findFirst({
      where: { organizationId: params.organizationId },
      orderBy: { generatedAt: "desc" },
      select: { generatedAt: true },
    }),
  ]);

  const maxPerMonth = readMonthlyInsightMaxPerMonth();
  const cooldownMinutes = readMonthlyInsightCooldownMinutes();
  let canGenerate = true;
  let reason: string | null = null;
  let cooldownRemainingSeconds = 0;

  if (!configured) {
    canGenerate = false;
    reason =
      "O insight mensal está desligado neste servidor. A chave fica só na API.";
  } else if (!planAllowed) {
    canGenerate = false;
    reason = "Seu plano não inclui análise por IA (reports_ai).";
  } else if (maxPerMonth > 0 && usageThisMonth >= maxPerMonth) {
    canGenerate = false;
    reason = `Limite de ${maxPerMonth} insights neste mês atingido.`;
  } else if (lastAny && cooldownMinutes > 0) {
    const elapsedMs = now.getTime() - lastAny.generatedAt.getTime();
    const needMs = cooldownMinutes * 60_000;
    if (elapsedMs < needMs) {
      cooldownRemainingSeconds = Math.ceil((needMs - elapsedMs) / 1000);
      canGenerate = false;
      const mins = Math.ceil(cooldownRemainingSeconds / 60);
      reason = `Aguarde ${mins} min antes de gerar de novo.`;
    }
  }

  return {
    configured,
    planAllowed,
    canGenerate,
    reason,
    model: readChatSettings().model,
    periodKey,
    periodLabel: periodLabel(periodKey),
    latest: latestRow ? toMonthlyInsightRecord(latestRow) : null,
    usageThisMonth,
    maxPerMonth,
    cooldownMinutes,
    cooldownRemainingSeconds,
  };
}

export type GenerateMonthlyInsightParams = {
  organizationId: string;
  userId: string | null;
  source: MonthlyInsightSource;
  periodKey?: string;
  now?: Date;
  force?: boolean;
  /** Cron já filtrou o plano na assinatura local e não sincroniza a Asaas. */
  skipPlanCheck?: boolean;
  provider?: ChatProvider;
  loadReports?: typeof buildMonthlyReportsSnapshot;
};

export type GenerateMonthlyInsightResult =
  | { outcome: "generated"; latest: MonthlyInsightRecord }
  | { outcome: "skipped"; reason: string; latest: MonthlyInsightRecord | null };

export async function generateMonthlyInsight(
  params: GenerateMonthlyInsightParams,
): Promise<GenerateMonthlyInsightResult> {
  const now = params.now ?? new Date();
  const periodKey = resolveMonthlyPeriodKey({
    periodKey: params.periodKey,
    now,
  });

  if (params.source === "manual") {
    const status = await getMonthlyInsightStatus({
      organizationId: params.organizationId,
      periodKey,
      now,
    });
    if (!status.canGenerate) {
      throw new MonthlyInsightError(
        status.reason || "Não é possível gerar o insight mensal.",
        status.configured ? 403 : 503,
      );
    }
  } else if (!params.skipPlanCheck) {
    const planAllowed = await orgHasPlanFeature(
      params.organizationId,
      "reports_ai",
    );
    if (!planAllowed) {
      return { outcome: "skipped", reason: "plan", latest: null };
    }
  }

  if (params.source !== "manual") {
    if (!params.provider && !process.env.GROQ_API_KEY?.trim()) {
      return { outcome: "skipped", reason: "not_configured", latest: null };
    }
    if (!params.force) {
      const existing = await prisma.organizationMonthlyInsight.findUnique({
        where: {
          organizationId_periodKey: {
            organizationId: params.organizationId,
            periodKey,
          },
        },
      });
      if (existing) {
        return {
          outcome: "skipped",
          reason: "already_generated",
          latest: toMonthlyInsightRecord(existing),
        };
      }
    }
  }

  const loadReports = params.loadReports ?? buildMonthlyReportsSnapshot;
  const reports = await loadReports({
    organizationId: params.organizationId,
    periodKey,
  });
  const provider = resolveProvider(params.provider);
  const settings = readChatSettings();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);

  let content: string;
  let model: string;
  let usage: TokenUsage;
  try {
    const chat = await provider.complete({
      messages: [
        { role: "system", content: MONTHLY_INSIGHT_SYSTEM_PROMPT },
        {
          role: "user",
          content: buildMonthlyInsightUserPrompt(JSON.stringify(reports)),
        },
      ],
      model: settings.model,
      maxCompletionTokens: readMaxCompletionTokens(),
      reasoningEffort: "low",
      signal: controller.signal,
      timeoutMs: settings.timeoutMs,
    });
    content = chat.content;
    model = chat.model;
    usage = chat.usage;
  } catch (err) {
    const reason = err instanceof ChatError ? err.code : "provider";
    console.warn(
      JSON.stringify({
        event: "MONTHLY_INSIGHT_FAILED",
        organizationId: params.organizationId,
        periodKey,
        reason,
      }),
    );
    if (err instanceof ChatError) throw err;
    throw new MonthlyInsightError(
      "Não foi possível falar com o assistente agora.",
      502,
    );
  } finally {
    clearTimeout(timer);
  }

  let insight: MonthlyInsightPayload;
  try {
    insight = parseMonthlyInsightPayload(extractJsonObject(content));
  } catch {
    console.warn(
      JSON.stringify({
        event: "MONTHLY_INSIGHT_FAILED",
        organizationId: params.organizationId,
        periodKey,
        reason: "invalid_json_schema",
      }),
    );
    throw new MonthlyInsightError(
      "A IA devolveu um insight fora do formato esperado.",
      502,
    );
  }

  const [row] = await prisma.$transaction([
    prisma.organizationMonthlyInsight.upsert({
      where: {
        organizationId_periodKey: {
          organizationId: params.organizationId,
          periodKey,
        },
      },
      create: {
        organizationId: params.organizationId,
        periodKey,
        reports,
        insight,
        model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: null,
        source: params.source,
        generatedByUserId: params.userId,
        generatedAt: now,
      },
      update: {
        reports,
        insight,
        model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: null,
        source: params.source,
        generatedByUserId: params.userId,
        generatedAt: now,
      },
    }),
    prisma.aiUsageEvent.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId,
        kind: USAGE_KIND,
        model,
        promptTokens: usage.promptTokens,
        completionTokens: usage.completionTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: null,
      },
    }),
  ]);

  return { outcome: "generated", latest: toMonthlyInsightRecord(row) };
}
