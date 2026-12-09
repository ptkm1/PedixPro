import Groq from "groq-sdk";
import { readChatSettings } from "./config.js";
import {
  ChatCancelledError,
  ChatError,
  ChatNotConfiguredError,
  ChatProviderError,
  ChatRateLimitError,
  ChatTimeoutError,
  type ChatProvider,
  type ProviderChatRequest,
  type ProviderChatResult,
  type ProviderStreamEvent,
  type TokenUsage,
} from "./types.js";

/** Uma única retentativa, e só se o Retry-After couber neste teto. */
const MAX_RETRY_AFTER_MS = 2_000;

type Sleep = (ms: number, signal: AbortSignal) => Promise<void>;

export type GroqCompletionClient = {
  chat: {
    completions: {
      create: (
        body: Record<string, unknown>,
        options?: {
          signal?: AbortSignal | null;
          maxRetries?: number;
          timeout?: number;
        },
      ) => Promise<unknown>;
    };
  };
};

type GroqUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
};

type GroqChunk = {
  model?: string;
  choices?: Array<{ delta?: { content?: string | null } }>;
  usage?: GroqUsage | null;
  x_groq?: { usage?: GroqUsage | null };
};

function readApiKey(): string {
  return process.env.GROQ_API_KEY?.trim() ?? "";
}

export function createGroqChatProvider(): ChatProvider {
  const apiKey = readApiKey();
  if (!apiKey) throw new ChatNotConfiguredError();
  const settings = readChatSettings();
  const client = new Groq({
    apiKey,
    timeout: settings.timeoutMs,
    maxRetries: 0,
  });
  return new GroqChatProvider({
    client: {
      chat: {
        completions: {
          create: (body, options) =>
            client.chat.completions.create(
              body as never,
              options,
            ) as Promise<unknown>,
        },
      },
    },
    sleep: abortableSleep,
  });
}

export class GroqChatProvider implements ChatProvider {
  readonly id = "groq";

  constructor(
    private readonly deps: {
      client: GroqCompletionClient;
      sleep?: Sleep;
    },
  ) {}

  async complete(request: ProviderChatRequest): Promise<ProviderChatResult> {
    const completion = await this.invoke(request, false);
    const row = completion as {
      model?: string;
      choices?: Array<{ message?: { content?: string | null } }>;
      usage?: GroqUsage | null;
    };
    const content = row.choices?.[0]?.message?.content?.trim() ?? "";
    if (!content) {
      throw new ChatProviderError("O assistente não retornou texto.");
    }
    return {
      content,
      model: row.model || request.model,
      usage: mapUsage(row.usage),
    };
  }

  async *stream(
    request: ProviderChatRequest,
  ): AsyncIterable<ProviderStreamEvent> {
    const completion = await this.invoke(request, true);
    let sawText = false;
    for await (const chunk of completion as AsyncIterable<GroqChunk>) {
      if (request.signal.aborted) {
        throw abortError(request.signal);
      }
      const text = chunk.choices?.[0]?.delta?.content ?? "";
      if (text) {
        sawText = true;
        yield { type: "delta", text };
      }
      const usage = chunk.x_groq?.usage ?? chunk.usage;
      if (usage && (usage.total_tokens || usage.prompt_tokens || usage.completion_tokens)) {
        yield {
          type: "usage",
          model: chunk.model || request.model,
          usage: mapUsage(usage),
        };
      }
    }
    if (!sawText) {
      throw new ChatProviderError("O assistente não retornou texto.");
    }
  }

  private async invoke(
    request: ProviderChatRequest,
    stream: boolean,
  ): Promise<unknown> {
    const body = buildGroqChatBody(request, stream);
    const sleep = this.deps.sleep ?? abortableSleep;
    return withSingleRateLimitRetry(
      () =>
        this.deps.client.chat.completions.create(body, {
          signal: request.signal,
          maxRetries: 0,
          timeout: request.timeoutMs,
        }),
      request.signal,
      sleep,
    );
  }
}

export function buildGroqChatBody(
  request: ProviderChatRequest,
  stream: boolean,
): Record<string, unknown> {
  return {
    model: request.model,
    messages: request.messages.map((message) => ({
      role: message.role,
      content: message.content,
    })),
    max_completion_tokens: request.maxCompletionTokens,
    reasoning_effort: request.reasoningEffort,
    reasoning_format: "parsed",
    stream,
  };
}

export function mapUsage(usage: GroqUsage | null | undefined): TokenUsage {
  const promptTokens = nonNegativeInt(usage?.prompt_tokens);
  const completionTokens = nonNegativeInt(usage?.completion_tokens);
  const reported = nonNegativeInt(usage?.total_tokens);
  return {
    promptTokens,
    completionTokens,
    totalTokens: reported || promptTokens + completionTokens,
  };
}

function nonNegativeInt(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.round(value);
}

/**
 * No máximo uma nova tentativa. Sem Retry-After, ou com espera longa, devolve 429.
 */
export async function withSingleRateLimitRetry<T>(
  run: () => Promise<T>,
  signal: AbortSignal,
  sleep: Sleep,
): Promise<T> {
  let retried = false;
  while (true) {
    try {
      if (signal.aborted) throw abortError(signal);
      return await run();
    } catch (err) {
      if (err instanceof ChatError) throw err;
      if (signal.aborted || isAbortError(err)) throw abortError(signal);
      const status = readHttpStatus(err);
      const retryAfterMs = readRetryAfterMs(err);
      const canRetry =
        status === 429 &&
        !retried &&
        retryAfterMs != null &&
        retryAfterMs <= MAX_RETRY_AFTER_MS;
      if (canRetry) {
        retried = true;
        await sleep(retryAfterMs, signal);
        continue;
      }
      throw toProviderError(err);
    }
  }
}

export function toProviderError(err: unknown): ChatProviderError | ChatRateLimitError | ChatTimeoutError | ChatCancelledError {
  if (isAbortError(err)) return new ChatCancelledError();
  if (isTimeoutError(err)) return new ChatTimeoutError();
  const status = readHttpStatus(err);
  if (status === 429) {
    const ms = readRetryAfterMs(err);
    const seconds = ms == null ? null : Math.ceil(ms / 1000);
    return new ChatRateLimitError(seconds);
  }
  if (status === 401 || status === 403) {
    return new ChatProviderError(
      "O assistente recusou a credencial configurada no servidor.",
    );
  }
  if (status === 400) {
    return new ChatProviderError("O pedido ao assistente foi recusado.");
  }
  return new ChatProviderError("Não foi possível falar com o assistente agora.");
}

export function readRetryAfterMs(err: unknown, now = Date.now()): number | null {
  const raw = readHeader(err, "retry-after");
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    if (!Number.isFinite(seconds) || seconds < 0) return null;
    return Math.round(seconds * 1000);
  }
  const date = Date.parse(trimmed);
  if (Number.isNaN(date)) return null;
  return Math.max(0, date - now);
}

function readHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object" || !("status" in err)) return undefined;
  const status = (err as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
}

function readHeader(err: unknown, name: string): string | null {
  if (!err || typeof err !== "object" || !("headers" in err)) return null;
  const headers = (err as { headers?: unknown }).headers;
  if (!headers) return null;
  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name);
  }
  if (typeof headers === "object") {
    const record = headers as Record<string, unknown>;
    const value = record[name] ?? record[name.toLowerCase()];
    return typeof value === "string" ? value : null;
  }
  return null;
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name) : "";
  return name === "AbortError" || name === "APIUserAbortError";
}

function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name) : "";
  return name === "TimeoutError" || name === "APIConnectionTimeoutError";
}

function abortError(signal: AbortSignal): ChatTimeoutError | ChatCancelledError {
  if (isTimeoutReason(signal.reason)) return new ChatTimeoutError();
  return new ChatCancelledError();
}

function isTimeoutReason(reason: unknown): boolean {
  return (
    !!reason &&
    typeof reason === "object" &&
    "name" in reason &&
    (reason as { name?: unknown }).name === "TimeoutError"
  );
}

function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError(signal));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError(signal));
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
