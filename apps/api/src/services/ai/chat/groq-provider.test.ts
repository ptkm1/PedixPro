import { describe, expect, it, vi } from "vitest";
import { RateLimitError } from "groq-sdk";
import {
  buildGroqChatBody,
  GroqChatProvider,
  readRetryAfterMs,
  toProviderError,
  withSingleRateLimitRetry,
  type GroqCompletionClient,
} from "./groq-provider.js";
import {
  ChatCancelledError,
  ChatRateLimitError,
  type ProviderChatRequest,
} from "./types.js";

const request: ProviderChatRequest = {
  messages: [
    { role: "system", content: "sistema" },
    { role: "user", content: "oi" },
  ],
  model: "openai/gpt-oss-120b",
  maxCompletionTokens: 2048,
  reasoningEffort: "low",
  signal: new AbortController().signal,
  timeoutMs: 30_000,
};

function provider(create: GroqCompletionClient["chat"]["completions"]["create"], sleep?: (ms: number, signal: AbortSignal) => Promise<void>) {
  return new GroqChatProvider({
    client: { chat: { completions: { create } } },
    sleep,
  });
}

describe("GroqChatProvider", () => {
  it("monta o corpo sem tools, sem JSON forçado e sem a chave", () => {
    const body = buildGroqChatBody(request, false);
    expect(body).toMatchObject({
      model: "openai/gpt-oss-120b",
      max_completion_tokens: 2048,
      reasoning_effort: "low",
      reasoning_format: "parsed",
      stream: false,
    });
    expect(body).not.toHaveProperty("tools");
    expect(body).not.toHaveProperty("tool_choice");
    expect(body).not.toHaveProperty("response_format");
    expect(JSON.stringify(body)).not.toContain("gsk_");
  });

  it("pede uma conclusão e repassa o uso de tokens", async () => {
    const create = vi.fn(async (_body: Record<string, unknown>, options?: { maxRetries?: number }) => {
      expect(options?.maxRetries).toBe(0);
      return {
        model: "openai/gpt-oss-120b",
        choices: [{ message: { content: "Olá" } }],
        usage: { prompt_tokens: 4, completion_tokens: 2, total_tokens: 6 },
      };
    });
    const result = await provider(create).complete(request);
    expect(result).toEqual({
      content: "Olá",
      model: "openai/gpt-oss-120b",
      usage: { promptTokens: 4, completionTokens: 2, totalTokens: 6 },
    });
  });

  it("emite deltas e o uso no final do stream", async () => {
    const create = vi.fn(async () =>
      (async function* () {
        yield { model: "openai/gpt-oss-120b", choices: [{ delta: { content: "Olá" } }] };
        yield {
          model: "openai/gpt-oss-120b",
          choices: [{ delta: { content: "!" } }],
          x_groq: {
            usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 },
          },
        };
      })(),
    );
    const events = [];
    for await (const event of provider(create).stream({ ...request, signal: new AbortController().signal })) {
      events.push(event);
    }
    expect(events).toEqual([
      { type: "delta", text: "Olá" },
      { type: "delta", text: "!" },
      {
        type: "usage",
        model: "openai/gpt-oss-120b",
        usage: { promptTokens: 3, completionTokens: 2, totalTokens: 5 },
      },
    ]);
  });

  it("repete uma vez quando o Retry-After é curto", async () => {
    const sleep = vi.fn(async (_ms: number, _signal: AbortSignal) => {});
    let calls = 0;
    const create = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new RateLimitError(
          429,
          undefined,
          "rate gsk_SUPERSECRET",
          new Headers({ "retry-after": "1" }),
        );
      }
      return {
        model: "openai/gpt-oss-120b",
        choices: [{ message: { content: "ok" } }],
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      };
    });
    const result = await provider(create, sleep).complete({
      ...request,
      signal: new AbortController().signal,
    });
    expect(result.content).toBe("ok");
    expect(calls).toBe(2);
    expect(sleep).toHaveBeenCalledOnce();
    expect(sleep.mock.calls[0]?.[0]).toBe(1000);
  });

  it("não fica em retry quando o 429 pede uma espera longa", async () => {
    const sleep = vi.fn(async (_ms: number, _signal: AbortSignal) => {});
    const create = vi.fn(async () => {
      throw new RateLimitError(
        429,
        undefined,
        "rate gsk_SUPERSECRET",
        new Headers({ "retry-after": "30" }),
      );
    });
    await expect(
      provider(create, sleep).complete({
        ...request,
        signal: new AbortController().signal,
      }),
    ).rejects.toBeInstanceOf(ChatRateLimitError);
    expect(create).toHaveBeenCalledOnce();
    expect(sleep).not.toHaveBeenCalled();
  });

  it("para na segunda resposta 429", async () => {
    const create = vi.fn(async () => {
      throw new RateLimitError(
        429,
        undefined,
        "ainda limitado",
        new Headers({ "retry-after": "1" }),
      );
    });
    await expect(
      provider(create, async () => {}).complete({
        ...request,
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ retryAfterSeconds: 1 });
    expect(create).toHaveBeenCalledTimes(2);
  });

  it("não ecoa segredo que venha na mensagem do provedor", () => {
    const err = toProviderError(
      new RateLimitError(
        429,
        undefined,
        "invalid gsk_SUPERSECRET Bearer sk-live",
        new Headers({ "retry-after": "8" }),
      ),
    );
    expect(err).toBeInstanceOf(ChatRateLimitError);
    expect(err.message).not.toContain("gsk_");
    expect(err.message).not.toContain("sk-");
    expect(err.message).not.toContain("Bearer");
  });

  it("cancela quando o sinal já abortou", async () => {
    const controller = new AbortController();
    controller.abort();
    const create = vi.fn();
    await expect(
      provider(create).complete({ ...request, signal: controller.signal }),
    ).rejects.toBeInstanceOf(ChatCancelledError);
    expect(create).not.toHaveBeenCalled();
  });
});

describe("Retry-After", () => {
  it("lê segundos e data HTTP", () => {
    const now = Date.parse("2026-12-08T12:00:00.000Z");
    expect(
      readRetryAfterMs(
        { headers: new Headers({ "retry-after": "2" }) },
        now,
      ),
    ).toBe(2000);
    expect(
      readRetryAfterMs(
        { headers: new Headers({ "retry-after": "Tue, 08 Dec 2026 12:00:05 GMT" }) },
        now,
      ),
    ).toBe(5000);
  });

  it("não repete sem o cabeçalho", async () => {
    const run = vi.fn(async () => {
      throw Object.assign(new Error("limited gsk_SUPERSECRET"), { status: 429 });
    });
    await expect(
      withSingleRateLimitRetry(run, new AbortController().signal, async () => {}),
    ).rejects.toBeInstanceOf(ChatRateLimitError);
    expect(run).toHaveBeenCalledOnce();
  });
});
