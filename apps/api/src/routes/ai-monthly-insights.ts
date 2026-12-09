import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { requireAdmin } from "../auth/org-roles.js";
import { ChatError, chatErrorToHttp } from "../services/ai/chat/types.js";
import { isPeriodKey } from "../services/ai/monthly-insight-period.js";
import {
  generateMonthlyInsight,
  getMonthlyInsightStatus,
  MonthlyInsightError,
} from "../services/ai/monthly-insight-service.js";
import { sendZodError } from "../util/zod-reply.js";

const periodSchema = z
  .string()
  .trim()
  .refine(isPeriodKey, "Mês inválido. Use YYYY-MM.");

/** Rotas admin: /ai/monthly-insights/* — gate reports_ai pelo prefixo /ai. */
export const aiMonthlyInsightsRoutes: FastifyPluginAsync = async (app) => {
  app.get("/monthly-insights/status", async (req, reply) => {
    const auth = req.auth!;
    if (!requireAdmin(reply, auth)) return;
    const query = z
      .object({ periodKey: periodSchema.optional() })
      .safeParse(req.query ?? {});
    if (!query.success) {
      return sendZodError(reply, query.error, req, "Mês inválido");
    }
    try {
      return await getMonthlyInsightStatus({
        organizationId: auth.organizationId,
        periodKey: query.data.periodKey,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Mês inválido";
      return reply.status(400).send({ error: message });
    }
  });

  app.post("/monthly-insights/generate", async (req, reply) => {
    const auth = req.auth!;
    if (!requireAdmin(reply, auth)) return;
    const body = z
      .object({ periodKey: periodSchema.optional() })
      .safeParse(req.body ?? {});
    if (!body.success) {
      return sendZodError(reply, body.error, req, "Mês inválido");
    }
    try {
      const result = await generateMonthlyInsight({
        organizationId: auth.organizationId,
        userId: auth.sub,
        source: "manual",
        periodKey: body.data.periodKey,
      });
      if (result.outcome !== "generated") {
        return reply.status(409).send({ error: "Insight não gerado." });
      }
      return { latest: result.latest };
    } catch (err) {
      if (err instanceof MonthlyInsightError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      if (err instanceof ChatError) {
        const http = chatErrorToHttp(err);
        return reply.status(http.status).send({ error: http.error });
      }
      const message = err instanceof Error ? err.message : "Mês inválido";
      if (message.includes("Mês") || message.includes("futuro")) {
        return reply.status(400).send({ error: message });
      }
      return reply.status(502).send({ error: "Falha ao gerar o insight mensal." });
    }
  });
};
