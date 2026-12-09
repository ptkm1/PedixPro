import { prisma } from "../../../db.js";
import type { TokenUsage } from "./types.js";

const USAGE_FIELDS = [
  "organizationId",
  "userId",
  "kind",
  "model",
  "promptTokens",
  "completionTokens",
  "totalTokens",
] as const;

export type ChatUsageRecord = {
  organizationId: string;
  userId: string;
  model: string;
  usage: TokenUsage;
};

/**
 * Telemetria de tokens. Não grava prompt, resposta nem chave.
 */
export async function recordChatUsage(input: ChatUsageRecord): Promise<void> {
  const data = {
    organizationId: input.organizationId,
    userId: input.userId,
    kind: "chat_completion",
    model: input.model,
    promptTokens: input.usage.promptTokens,
    completionTokens: input.usage.completionTokens,
    totalTokens: input.usage.totalTokens,
  };
  for (const key of Object.keys(data)) {
    if (!(USAGE_FIELDS as readonly string[]).includes(key)) {
      throw new Error("Campo de uso de chat não permitido.");
    }
  }
  await prisma.aiUsageEvent.create({ data });
}
