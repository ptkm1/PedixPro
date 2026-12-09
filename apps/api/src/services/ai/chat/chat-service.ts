import { claimChatTurn, completeChatTurn, releaseChatTurn } from "./dedupe.js";
import { trimChatHistory } from "./history.js";
import {
  DEFAULT_CHAT_PROMPT_ID,
  resolveChatSystemPrompt,
  type ChatPromptId,
} from "./prompts.js";
import {
  ChatCancelledError,
  ChatDuplicateError,
  ChatError,
  ChatProviderError,
  ChatTimeoutError,
  ChatValidationError,
  type ChatMessage,
  type ChatProvider,
  type ProviderChatResult,
  type TokenUsage,
} from "./types.js";
import { recordChatUsage } from "./usage.js";
import type { ChatSettings } from "./config.js";

export type OrgChatInput = {
  organizationId: string;
  userId: string;
  messages: Array<Pick<ChatMessage, "role" | "content"> & { role: "user" | "assistant" }>;
  idempotencyKey: string;
  promptId?: ChatPromptId;
  /** JSON do recorte da org. null = leitura falhou. undefined = prompt antigo, sem números. */
  dataContext?: string | null;
  provider: ChatProvider;
  settings: Pick<
    ChatSettings,
    "model" | "maxCompletionTokens" | "reasoningEffort" | "timeoutMs"
  >;
  signal?: AbortSignal;
};

export type OrgChatResult = ProviderChatResult & { cached: boolean };

type PreparedTurn = {
  lastUserText: string;
  providerMessages: ChatMessage[];
  signal: AbortSignal;
  didTimeout: () => boolean;
};

function prepareTurn(input: OrgChatInput): PreparedTurn {
  const trimmed = trimChatHistory(
    input.messages.map((message) => ({
      role: message.role,
      content: message.content.trim(),
    })),
  ).filter((message) => message.content.length > 0);

  const last = trimmed[trimmed.length - 1];
  if (!last || last.role !== "user") {
    throw new ChatValidationError("A última mensagem precisa ser do usuário.");
  }

  const linked = linkTimeout(input.signal, input.settings.timeoutMs);
  return {
    lastUserText: last.content,
    providerMessages: [
      {
        role: "system",
        content: resolveChatSystemPrompt(
          input.promptId ?? DEFAULT_CHAT_PROMPT_ID,
          input.dataContext,
        ),
      },
      ...trimmed,
    ],
    signal: linked.signal,
    didTimeout: linked.didTimeout,
  };
}

function claimOrReplay(input: OrgChatInput, lastUserText: string) {
  const claim = claimChatTurn({
    organizationId: input.organizationId,
    userId: input.userId,
    idempotencyKey: input.idempotencyKey,
    lastUserText,
  });
  if (claim.status === "duplicate") throw new ChatDuplicateError();
  return claim;
}

export async function completeOrgChat(input: OrgChatInput): Promise<OrgChatResult> {
  const prepared = prepareTurn(input);
  const claim = claimOrReplay(input, prepared.lastUserText);
  if (claim.status === "replay") {
    return { ...claim.value, cached: true };
  }

  try {
    const result = await input.provider.complete({
      messages: prepared.providerMessages,
      model: input.settings.model,
      maxCompletionTokens: input.settings.maxCompletionTokens,
      reasoningEffort: input.settings.reasoningEffort,
      signal: prepared.signal,
      timeoutMs: input.settings.timeoutMs,
    });
    const value = {
      content: result.content,
      model: result.model,
      usage: result.usage,
    };
    completeChatTurn({
      organizationId: input.organizationId,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      lastUserText: prepared.lastUserText,
      value,
    });
    await persistUsage(input, value.model, value.usage);
    return { ...value, cached: false };
  } catch (err) {
    releaseChatTurn({
      organizationId: input.organizationId,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      lastUserText: prepared.lastUserText,
    });
    throw normalizeFailure(err, prepared.didTimeout());
  }
}

export async function* streamOrgChat(
  input: OrgChatInput,
): AsyncGenerator<
  | { type: "delta"; text: string }
  | { type: "done"; model: string; usage: TokenUsage; cached: boolean }
> {
  const prepared = prepareTurn(input);
  const claim = claimOrReplay(input, prepared.lastUserText);
  if (claim.status === "replay") {
    yield { type: "delta", text: claim.value.content };
    yield {
      type: "done",
      model: claim.value.model,
      usage: claim.value.usage,
      cached: true,
    };
    return;
  }

  let content = "";
  let model = input.settings.model;
  let usage: TokenUsage | null = null;
  try {
    for await (const event of input.provider.stream({
      messages: prepared.providerMessages,
      model: input.settings.model,
      maxCompletionTokens: input.settings.maxCompletionTokens,
      reasoningEffort: input.settings.reasoningEffort,
      signal: prepared.signal,
      timeoutMs: input.settings.timeoutMs,
    })) {
      if (prepared.signal.aborted) {
        throw prepared.didTimeout()
          ? new ChatTimeoutError()
          : new ChatCancelledError();
      }
      if (event.type === "delta") {
        content += event.text;
        yield event;
      } else {
        model = event.model || model;
        usage = event.usage;
      }
    }
    const value = {
      content: content.trim(),
      model,
      usage: usage ?? {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
      },
    };
    if (!value.content) {
      throw new ChatProviderError("O assistente não retornou texto.");
    }
    completeChatTurn({
      organizationId: input.organizationId,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      lastUserText: prepared.lastUserText,
      value,
    });
    await persistUsage(input, value.model, value.usage);
    yield { type: "done", model: value.model, usage: value.usage, cached: false };
  } catch (err) {
    releaseChatTurn({
      organizationId: input.organizationId,
      userId: input.userId,
      idempotencyKey: input.idempotencyKey,
      lastUserText: prepared.lastUserText,
    });
    throw normalizeFailure(err, prepared.didTimeout());
  }
}

async function persistUsage(
  input: OrgChatInput,
  model: string,
  usage: TokenUsage,
) {
  try {
    await recordChatUsage({
      organizationId: input.organizationId,
      userId: input.userId,
      model,
      usage,
    });
  } catch (err) {
    console.warn(
      JSON.stringify({
        event: "ai_chat_usage_failed",
        organizationId: input.organizationId,
        provider: input.provider.id,
        reason: err instanceof Error ? err.name : "unknown",
      }),
    );
  }
}

function normalizeFailure(err: unknown, timedOut: boolean): ChatError {
  if (timedOut) return new ChatTimeoutError();
  if (err instanceof ChatError) return err;
  if (isAbortError(err)) return new ChatCancelledError();
  return new ChatError(
    "provider",
    "Não foi possível falar com o assistente agora.",
  );
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== "object" || !("name" in err)) return false;
  const name = String((err as { name?: unknown }).name);
  return name === "AbortError" || name === "APIUserAbortError";
}

function linkTimeout(parent: AbortSignal | undefined, timeoutMs: number) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const controller = new AbortController();
  const follow = (source: AbortSignal) => {
    if (!controller.signal.aborted) controller.abort(source.reason);
  };
  if (parent?.aborted) follow(parent);
  else parent?.addEventListener("abort", () => follow(parent), { once: true });
  if (timeoutSignal.aborted) follow(timeoutSignal);
  else {
    timeoutSignal.addEventListener("abort", () => follow(timeoutSignal), {
      once: true,
    });
  }
  return {
    signal: controller.signal,
    didTimeout: () => timeoutSignal.aborted && !parent?.aborted,
  };
}
