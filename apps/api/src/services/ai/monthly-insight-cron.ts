import { civilParts, readMonthlyInsightTimeZone } from "./monthly-insight-period.js";
import { runMonthlyInsightsJob } from "./monthly-insight-job.js";

/**
 * No dia 1, a partir das 06:00 America/Sao_Paulo, gera o insight do mês anterior.
 * Liga com MONTHLY_INSIGHTS_CRON=1. Se o processo subir depois das 06:00
 * ainda no dia 1, o tick recupera o fechamento. Mês já gravado não chama o Groq de novo.
 * O mesmo trabalho responde em POST /api/v1/jobs/monthly-insights (CRON_SECRET).
 */
export function scheduleMonthlyInsightsCron(log?: {
  info: (o: unknown, msg?: string) => void;
  error: (o: unknown, msg?: string) => void;
}) {
  if (process.env.MONTHLY_INSIGHTS_CRON?.trim() !== "1") return;

  const timeZone = readMonthlyInsightTimeZone();
  const hour = Number(process.env.MONTHLY_INSIGHTS_CRON_HOUR?.trim() || "6");
  const day = Number(process.env.MONTHLY_INSIGHTS_CRON_DAY?.trim() || "1");
  let lastRunKey = "";

  const tick = async () => {
    try {
      const parts = civilParts(new Date(), timeZone);
      if (parts.day !== day || parts.hour < hour) return;
      const dayKey = `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
      if (lastRunKey === dayKey) return;
      lastRunKey = dayKey;
      log?.info(
        { timeZone, dayKey },
        "[monthly-insights] iniciando job agendado",
      );
      const result = await runMonthlyInsightsJob();
      log?.info(result, "[monthly-insights] job concluído");
    } catch (err) {
      log?.error(err, "[monthly-insights] falha no job agendado");
    }
  };

  void tick();
  const timer = setInterval(() => void tick(), 60_000);
  if (typeof timer.unref === "function") timer.unref();
  log?.info(
    { timeZone, hour, day },
    "[monthly-insights] cron mensal ativo (MONTHLY_INSIGHTS_CRON=1)",
  );
}
