import { planHasFeature } from "@pedidos/shared";
import { prisma } from "../../db.js";
import {
  generateMonthlyInsight,
  type GenerateMonthlyInsightParams,
  type GenerateMonthlyInsightResult,
} from "./monthly-insight-service.js";
import {
  previousMonthKey,
  readMonthlyInsightTimeZone,
} from "./monthly-insight-period.js";

export type MonthlyInsightJobResult = {
  periodKey: string;
  considered: number;
  generated: number;
  skipped: number;
  failed: number;
  /** Preenchido quando o servidor não tem chave e ninguém injetou provedor. */
  skippedReason?: "not_configured";
};

export async function listEligibleMonthlyInsightOrgIds(
  organizationId?: string,
): Promise<string[]> {
  const rows = await prisma.organizationSubscription.findMany({
    where: {
      ...(organizationId ? { organizationId } : {}),
      status: { in: ["ACTIVE", "TRIAL", "PAST_DUE"] },
      organization: { accessStatus: { in: ["ACTIVE", "PAST_DUE"] } },
    },
    select: { organizationId: true, planId: true },
  });
  return rows
    .filter((row) => planHasFeature(row.planId, "reports_ai"))
    .map((row) => row.organizationId);
}

/**
 * Fecha o mês anterior para cada organização com reports_ai.
 * Sem GROQ_API_KEY não chama o provedor.
 */
export async function runMonthlyInsightsJob(params?: {
  organizationId?: string;
  periodKey?: string;
  now?: Date;
  force?: boolean;
  provider?: GenerateMonthlyInsightParams["provider"];
  listOrgIds?: (organizationId?: string) => Promise<string[]>;
  generate?: (
    input: GenerateMonthlyInsightParams,
  ) => Promise<GenerateMonthlyInsightResult>;
}): Promise<MonthlyInsightJobResult> {
  const now = params?.now ?? new Date();
  const periodKey =
    params?.periodKey?.trim() ||
    previousMonthKey(now, readMonthlyInsightTimeZone());

  if (!params?.provider && !process.env.GROQ_API_KEY?.trim()) {
    return {
      periodKey,
      considered: 0,
      generated: 0,
      skipped: 0,
      failed: 0,
      skippedReason: "not_configured",
    };
  }

  const listOrgIds = params?.listOrgIds ?? listEligibleMonthlyInsightOrgIds;
  const generate = params?.generate ?? generateMonthlyInsight;
  const orgIds = await listOrgIds(params?.organizationId);

  let generated = 0;
  let skipped = 0;
  let failed = 0;

  for (const organizationId of orgIds) {
    try {
      const result = await generate({
        organizationId,
        userId: null,
        source: "cron",
        periodKey,
        now,
        force: params?.force,
        skipPlanCheck: true,
        provider: params?.provider,
      });
      if (result.outcome === "generated") generated += 1;
      else skipped += 1;
    } catch (err) {
      failed += 1;
      const reason =
        err instanceof Error && err.name === "MonthlyInsightError"
          ? "monthly_insight"
          : err instanceof Error && "code" in err
            ? String((err as { code?: unknown }).code)
            : "unknown";
      console.warn(
        JSON.stringify({
          event: "MONTHLY_INSIGHT_FAILED",
          organizationId,
          periodKey,
          reason,
        }),
      );
    }
  }

  return {
    periodKey,
    considered: orgIds.length,
    generated,
    skipped,
    failed,
  };
}
