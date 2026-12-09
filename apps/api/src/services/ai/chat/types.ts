/**
 * Contrato do chat. Trocar de provedor no futuro = outra classe com esta interface.
 * Não há tool calling, RAG, memória persistente nem resposta estruturada.
 */

export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = {
  role: ChatRole;
  content: string;
};

export type TokenUsage = {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

export type ReasoningEffort = "low" | "medium" | "high";

export type ProviderChatRequest = {
  messages: ChatMessage[];
  model: string;
  maxCompletionTokens: number;
  reasoningEffort: ReasoningEffort;
  signal: AbortSignal;
  timeoutMs: number;
};

export type ProviderChatResult = {
  content: string;
  model: string;
  usage: TokenUsage;
};

export type ProviderStreamEvent =
  | { type: "delta"; text: string }
  | { type: "usage"; model: string; usage: TokenUsage };

export interface ChatProvider {
  readonly id: string;
  complete(request: ProviderChatRequest): Promise<ProviderChatResult>;
  stream(request: ProviderChatRequest): AsyncIterable<ProviderStreamEvent>;
}

export class ChatError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class ChatNotConfiguredError extends ChatError {
  constructor() {
    super("not_configured", "O assistente está desligado neste servidor.");
  }
}

export class ChatValidationError extends ChatError {
  constructor(message: string) {
    super("validation", message);
  }
}

export class ChatRateLimitError extends ChatError {
  readonly retryAfterSeconds: number | null;

  constructor(retryAfterSeconds: number | null) {
    const wait =
      retryAfterSeconds != null && retryAfterSeconds > 0
        ? ` Tente novamente em ${retryAfterSeconds} segundos.`
        : " Tente novamente em instantes.";
    super("rate_limited", `Muitas requisições ao assistente.${wait}`);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ChatTimeoutError extends ChatError {
  constructor() {
    super(
      "timeout",
      "O assistente demorou demais para responder. Tente de novo.",
    );
  }
}

export class ChatCancelledError extends ChatError {
  constructor() {
    super("cancelled", "A resposta foi cancelada.");
  }
}

export class ChatDuplicateError extends ChatError {
  constructor() {
    super("duplicate", "Esta mensagem já está em processamento.");
  }
}

export class ChatProviderError extends ChatError {
  constructor(message: string) {
    super("provider", message);
  }
}

export type ChatHttpError = {
  status: number;
  error: string;
  retryAfterSeconds?: number;
};

/** Mapeia erro de domínio para HTTP. A mensagem já é segura para o cliente. */
export function chatErrorToHttp(err: unknown): ChatHttpError {
  if (err instanceof ChatValidationError) {
    return { status: 400, error: err.message };
  }
  if (err instanceof ChatDuplicateError) {
    return { status: 409, error: err.message };
  }
  if (err instanceof ChatNotConfiguredError) {
    return { status: 503, error: err.message };
  }
  if (err instanceof ChatRateLimitError) {
    return {
      status: 429,
      error: err.message,
      retryAfterSeconds: err.retryAfterSeconds ?? undefined,
    };
  }
  if (err instanceof ChatTimeoutError) {
    return { status: 504, error: err.message };
  }
  if (err instanceof ChatCancelledError) {
    return { status: 499, error: err.message };
  }
  if (err instanceof ChatProviderError) {
    return { status: 502, error: err.message };
  }
  return {
    status: 502,
    error: "Não foi possível falar com o assistente agora.",
  };
}
