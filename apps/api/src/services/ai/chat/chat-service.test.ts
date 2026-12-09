import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../db.js", () => ({
  prisma: {
    aiUsageEvent: {
      create: vi.fn(async () => ({ id: "evt" })),
    },
  },
}));

import { prisma } from "../../../db.js";
import { completeOrgChat, streamOrgChat } from "./chat-service.js";
import { resetChatDedupeForTests } from "./dedupe.js";
import {
  ChatCancelledError,
  ChatDuplicateError,
  ChatRateLimitError,
  ChatTimeoutError,
  chatErrorToHttp,
  type ChatProvider,
  type ProviderChatRequest,
  type ProviderChatResult,
} from "./types.js";

const settings = {
  model: "openai/gpt-oss-120b",
  maxCompletionTokens: 2048,
  reasoningEffort: "low" as const,
  timeoutMs: 5_000,
};

const usage = { promptTokens: 5, completionTokens: 3, totalTokens: 8 };
const secret = "gsk_should_not_be_stored";
const userText = `o cliente pediu ${secret} na nota`;

function okResult(content = "Resposta em português."): ProviderChatResult {
  return { content, model: "openai/gpt-oss-120b", usage };
}

function fakeProvider(
  complete: ChatProvider["complete"],
  stream?: ChatProvider["stream"],
): ChatProvider {
  return {
    id: "groq",
    complete,
    stream:
      stream ??
      (async function* () {
        yield { type: "delta" as const, text: "Resposta em português." };
        yield { type: "usage" as const, model: "openai/gpt-oss-120b", usage };
      }),
  };
}

function input(overrides: Partial<Parameters<typeof completeOrgChat>[0]> = {}) {
  return {
    organizationId: "org-1",
    userId: "user-1",
    messages: [{ role: "user" as const, content: userText }],
    idempotencyKey: "idem-0001",
    provider: fakeProvider(async () => okResult()),
    settings,
    ...overrides,
  };
}

beforeEach(() => {
  resetChatDedupeForTests();
  vi.mocked(prisma.aiUsageEvent.create).mockClear();
});

describe("completeOrgChat", () => {
  it("prefixa o system em português e grava só o uso de tokens", async () => {
    let seen: ProviderChatRequest | undefined;
    const provider = fakeProvider(async (request) => {
      seen = request;
      return okResult();
    });
    const result = await completeOrgChat(input({ provider }));
    expect(result.content).toBe("Resposta em português.");
    expect(result.cached).toBe(false);
    expect(seen?.messages[0]).toMatchObject({ role: "system" });
    expect(seen?.messages[0]?.content.toLowerCase()).toContain("português");
    expect(seen?.messages.at(-1)).toEqual({ role: "user", content: userText });
    expect(seen?.messages.some((message) => message.role === "system" && message.content === userText)).toBe(false);

    const data = vi.mocked(prisma.aiUsageEvent.create).mock.calls[0]?.[0]?.data;
    expect(data).toEqual({
      organizationId: "org-1",
      userId: "user-1",
      kind: "chat_completion",
      model: "openai/gpt-oss-120b",
      promptTokens: 5,
      completionTokens: 3,
      totalTokens: 8,
    });
    expect(JSON.stringify(data)).not.toContain(secret);
    expect(JSON.stringify(data)).not.toContain("cliente");
  });

  it("não chama o provedor de novo com a mesma chave", async () => {
    const complete = vi.fn(async () => okResult());
    const provider = fakeProvider(complete);
    const first = await completeOrgChat(input({ provider }));
    const second = await completeOrgChat(input({ provider }));
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.content).toBe(first.content);
    expect(complete).toHaveBeenCalledOnce();
    expect(prisma.aiUsageEvent.create).toHaveBeenCalledOnce();
  });

  it("recusa duplicata enquanto a primeira ainda está no provedor", async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const complete = vi.fn(async () => {
      await gate;
      return okResult();
    });
    const provider = fakeProvider(complete);
    const pending = completeOrgChat(input({ provider, idempotencyKey: "idem-0002" }));
    await vi.waitFor(() => expect(complete).toHaveBeenCalledOnce());
    await expect(
      completeOrgChat(input({ provider, idempotencyKey: "idem-0003" })),
    ).rejects.toBeInstanceOf(ChatDuplicateError);
    expect(complete).toHaveBeenCalledOnce();
    release?.();
    await pending;
  });

  it("corta o histórico antes de chamar o provedor", async () => {
    let count = 0;
    const provider = fakeProvider(async (request) => {
      count = request.messages.length;
      return okResult();
    });
    const messages = Array.from({ length: 30 }, (_, index) => ({
      role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: `mensagem ${index}`,
    }));
    messages.push({ role: "user", content: "última" });
    await completeOrgChat(
      input({
        provider,
        messages,
        idempotencyKey: "idem-hist",
      }),
    );
    expect(count).toBe(21);
  });

  it("cancela e não grava uso", async () => {
    const controller = new AbortController();
    const provider = fakeProvider(
      (request) =>
        new Promise((_resolve, reject) => {
          const fail = () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          };
          if (request.signal.aborted) {
            fail();
            return;
          }
          request.signal.addEventListener("abort", fail, { once: true });
          controller.abort();
        }),
    );
    await expect(
      completeOrgChat(input({ provider, signal: controller.signal, idempotencyKey: "idem-cancel" })),
    ).rejects.toBeInstanceOf(ChatCancelledError);
    expect(prisma.aiUsageEvent.create).not.toHaveBeenCalled();
  });

  it("estoura o tempo e não grava uso", async () => {
    const provider = fakeProvider(
      (request) =>
        new Promise((_resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            reject(request.signal.reason);
          });
        }),
    );
    await expect(
      completeOrgChat(
        input({
          provider,
          settings: { ...settings, timeoutMs: 20 },
          idempotencyKey: "idem-timeout",
        }),
      ),
    ).rejects.toBeInstanceOf(ChatTimeoutError);
    expect(prisma.aiUsageEvent.create).not.toHaveBeenCalled();
  });

  it("devolve a resposta mesmo se o registro de uso falhar", async () => {
    vi.mocked(prisma.aiUsageEvent.create).mockRejectedValueOnce(new Error("db down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await completeOrgChat(input({ idempotencyKey: "idem-usage" }));
    expect(result.content).toBe("Resposta em português.");
    expect(warn).toHaveBeenCalled();
    const logged = String(warn.mock.calls[0]?.[0]);
    expect(logged).toContain("ai_chat_usage_failed");
    expect(logged).not.toContain(secret);
    expect(logged).not.toContain("cliente");
    warn.mockRestore();
  });

  it("propaga 429 sem tentar de novo na camada de serviço", async () => {
    const complete = vi.fn(async () => {
      throw new ChatRateLimitError(12);
    });
    await expect(
      completeOrgChat(input({ provider: fakeProvider(complete), idempotencyKey: "idem-429" })),
    ).rejects.toBeInstanceOf(ChatRateLimitError);
    expect(complete).toHaveBeenCalledOnce();
    expect(chatErrorToHttp(new ChatRateLimitError(12))).toEqual({
      status: 429,
      error: "Muitas requisições ao assistente. Tente novamente em 12 segundos.",
      retryAfterSeconds: 12,
    });
  });
});

describe("streamOrgChat", () => {
  it("repete a resposta em cache sem novo uso", async () => {
    const complete = vi.fn(async () => okResult("via stream"));
    const provider = fakeProvider(complete, async function* () {
      yield { type: "delta", text: "via stream" };
      yield { type: "usage", model: "openai/gpt-oss-120b", usage };
    });
    const first = [];
    for await (const event of streamOrgChat(input({ provider, idempotencyKey: "idem-stream" }))) {
      first.push(event);
    }
    const second = [];
    for await (const event of streamOrgChat(input({ provider, idempotencyKey: "idem-stream" }))) {
      second.push(event);
    }
    expect(first.at(-1)).toMatchObject({ type: "done", cached: false });
    expect(second).toEqual([
      { type: "delta", text: "via stream" },
      { type: "done", model: "openai/gpt-oss-120b", usage, cached: true },
    ]);
    expect(prisma.aiUsageEvent.create).toHaveBeenCalledOnce();
  });
});
