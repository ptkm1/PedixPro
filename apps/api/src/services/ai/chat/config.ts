import type { ReasoningEffort } from "./types.js";

const DEFAULT_MODEL = "openai/gpt-oss-120b";
const DEFAULT_MAX_COMPLETION_TOKENS = 2048;
const DEFAULT_REASONING_EFFORT: ReasoningEffort = "low";
const DEFAULT_TIMEOUT_MS = 30_000;

const EFFORTS: readonly ReasoningEffort[] = ["low", "medium", "high"];

export type ChatSettings = {
  configured: boolean;
  provider: "groq";
  model: string;
  maxCompletionTokens: number;
  reasoningEffort: ReasoningEffort;
  timeoutMs: number;
};

function readBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw?.trim()) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value)) return fallback;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function readEffort(raw: string | undefined): ReasoningEffort {
  const value = raw?.trim().toLowerCase();
  if (value && (EFFORTS as readonly string[]).includes(value)) {
    return value as ReasoningEffort;
  }
  return DEFAULT_REASONING_EFFORT;
}

/**
 * Configuração pública do chat. Não inclui a chave.
 * A chave só é lida dentro do provedor Groq, no momento da chamada.
 */
export function readChatSettings(): ChatSettings {
  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
  return {
    configured: Boolean(process.env.GROQ_API_KEY?.trim()),
    provider: "groq",
    model,
    maxCompletionTokens: readBoundedInt(
      process.env.GROQ_MAX_COMPLETION_TOKENS,
      DEFAULT_MAX_COMPLETION_TOKENS,
      1,
      8192,
    ),
    reasoningEffort: readEffort(process.env.GROQ_REASONING_EFFORT),
    timeoutMs: readBoundedInt(
      process.env.GROQ_TIMEOUT_MS,
      DEFAULT_TIMEOUT_MS,
      3_000,
      120_000,
    ),
  };
}
