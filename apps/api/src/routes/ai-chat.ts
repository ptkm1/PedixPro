import type { FastifyPluginAsync, FastifyReply } from "fastify";
import type { OutgoingHttpHeaders } from "node:http";
import { z } from "zod";
import { requireAdmin } from "../auth/org-roles.js";
import { readChatSettings } from "../services/ai/chat/config.js";
import {
  completeOrgChat,
  streamOrgChat,
} from "../services/ai/chat/chat-service.js";
import { loadChatOrgSnapshot } from "../services/ai/chat/chat-data.js";
import { createGroqChatProvider } from "../services/ai/chat/groq-provider.js";
import { CHAT_PROMPT_IDS } from "../services/ai/chat/prompts.js";
import {
  ChatNotConfiguredError,
  chatErrorToHttp,
  type ChatHttpError,
} from "../services/ai/chat/types.js";

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(8_000),
      }),
    )
    .min(1)
    .max(32),
  idempotencyKey: z
    .string()
    .trim()
    .min(8)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+$/),
  promptId: z.enum(CHAT_PROMPT_IDS).optional(),
});

function sendHttpError(reply: FastifyReply, http: ChatHttpError) {
  if (http.retryAfterSeconds != null) {
    reply.header("Retry-After", String(http.retryAfterSeconds));
  }
  return reply.status(http.status).send({
    error: http.error,
    ...(http.retryAfterSeconds != null
      ? { retryAfterSeconds: http.retryAfterSeconds }
      : {}),
  });
}

async function readOrgDataContext(
  organizationId: string,
  log: { warn: (obj: unknown) => void },
): Promise<string | null> {
  try {
    return await loadChatOrgSnapshot(organizationId);
  } catch {
    log.warn({ event: "ai_chat_data_unavailable", organizationId });
    return null;
  }
}

function logChatFailure(
  reply: FastifyReply,
  organizationId: string,
  http: ChatHttpError,
) {
  reply.log.warn({
    event: "ai_chat_failed",
    organizationId,
    status: http.status,
    provider: "groq",
  });
}

/** Rotas admin: /ai/chat — gate reports_ai pelo prefixo /ai. */
export const aiChatRoutes: FastifyPluginAsync = async (app) => {
  app.get("/chat/status", async (req, reply) => {
    const auth = req.auth!;
    if (!requireAdmin(reply, auth)) return;
    const settings = readChatSettings();
    return {
      enabled: settings.configured,
      provider: settings.provider,
      model: settings.model,
    };
  });

  app.post("/chat", async (req, reply) => {
    const auth = req.auth!;
    if (!requireAdmin(reply, auth)) return;
    const body = bodySchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({
        error: "Dados inválidos",
        issues: body.error.issues.map((issue) => ({
          code: issue.path.join(".") || undefined,
          message: issue.message,
        })),
      });
    }

    const settings = readChatSettings();
    if (!settings.configured) {
      const http = chatErrorToHttp(new ChatNotConfiguredError());
      logChatFailure(reply, auth.organizationId, http);
      return sendHttpError(reply, http);
    }

    const controller = new AbortController();
    let settled = false;
    const onClose = () => {
      if (!settled && req.raw.aborted) controller.abort();
    };
    req.raw.on("close", onClose);

    const dataContext = await readOrgDataContext(auth.organizationId, req.log);
    try {
      const result = await completeOrgChat({
        organizationId: auth.organizationId,
        userId: auth.sub,
        messages: body.data.messages,
        idempotencyKey: body.data.idempotencyKey,
        promptId: body.data.promptId,
        dataContext,
        provider: createGroqChatProvider(),
        settings,
        signal: controller.signal,
      });
      if (reply.sent) return;
      req.log.info({
        event: "ai_chat_usage",
        provider: "groq",
        organizationId: auth.organizationId,
        model: result.model,
        promptTokens: result.usage.promptTokens,
        completionTokens: result.usage.completionTokens,
        totalTokens: result.usage.totalTokens,
        cached: result.cached,
      });
      return {
        message: { role: "assistant" as const, content: result.content },
        model: result.model,
        usage: result.usage,
        cached: result.cached,
      };
    } catch (err) {
      if (reply.sent) return;
      const http = chatErrorToHttp(err);
      if (http.status !== 499) logChatFailure(reply, auth.organizationId, http);
      return sendHttpError(reply, http);
    } finally {
      settled = true;
      req.raw.removeListener("close", onClose);
    }
  });

  app.post("/chat/stream", async (req, reply) => {
    const auth = req.auth!;
    if (!requireAdmin(reply, auth)) return;
    const body = bodySchema.safeParse(req.body);
    if (!body.success) {
      return reply.status(400).send({
        error: "Dados inválidos",
        issues: body.error.issues.map((issue) => ({
          code: issue.path.join(".") || undefined,
          message: issue.message,
        })),
      });
    }

    const settings = readChatSettings();
    if (!settings.configured) {
      const http = chatErrorToHttp(new ChatNotConfiguredError());
      logChatFailure(reply, auth.organizationId, http);
      return sendHttpError(reply, http);
    }

    const headers: OutgoingHttpHeaders = {};
    for (const [key, value] of Object.entries(reply.getHeaders())) {
      if (typeof value === "string" || typeof value === "number") {
        headers[key] = value;
      } else if (Array.isArray(value)) {
        headers[key] = value.map(String);
      }
    }
    headers["content-type"] = "text/event-stream; charset=utf-8";
    headers["cache-control"] = "no-cache, no-transform";
    headers.connection = "keep-alive";
    headers["x-accel-buffering"] = "no";

    reply.hijack();
    reply.raw.writeHead(200, headers);

    const controller = new AbortController();
    let finished = false;
    const onClose = () => {
      if (!finished && req.raw.aborted) controller.abort();
    };
    req.raw.on("close", onClose);

    const write = (payload: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const dataContext = await readOrgDataContext(auth.organizationId, req.log);
    try {
      for await (const event of streamOrgChat({
        organizationId: auth.organizationId,
        userId: auth.sub,
        messages: body.data.messages,
        idempotencyKey: body.data.idempotencyKey,
        promptId: body.data.promptId,
        dataContext,
        provider: createGroqChatProvider(),
        settings,
        signal: controller.signal,
      })) {
        write(event);
        if (event.type === "done") {
          req.log.info({
            event: "ai_chat_usage",
            provider: "groq",
            organizationId: auth.organizationId,
            model: event.model,
            promptTokens: event.usage.promptTokens,
            completionTokens: event.usage.completionTokens,
            totalTokens: event.usage.totalTokens,
            cached: event.cached,
          });
        }
      }
    } catch (err) {
      const http = chatErrorToHttp(err);
      if (http.status !== 499) {
        logChatFailure(reply, auth.organizationId, http);
        try {
          write({
            type: "error",
            message: http.error,
            ...(http.retryAfterSeconds != null
              ? { retryAfterSeconds: http.retryAfterSeconds }
              : {}),
          });
        } catch {
          /* cliente já foi embora */
        }
      }
    } finally {
      finished = true;
      req.raw.removeListener("close", onClose);
      if (!reply.raw.writableEnded) reply.raw.end();
    }
  });
};
