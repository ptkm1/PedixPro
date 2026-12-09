import { afterEach, describe, expect, it } from "vitest";
import { readChatSettings } from "./config.js";
import { ChatNotConfiguredError } from "./types.js";
import { createGroqChatProvider } from "./groq-provider.js";

const ENV_KEYS = [
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "GROQ_MAX_COMPLETION_TOKENS",
  "GROQ_REASONING_EFFORT",
  "GROQ_TIMEOUT_MS",
] as const;

const previous = new Map<string, string | undefined>();

function rememberEnv() {
  for (const key of ENV_KEYS) {
    previous.set(key, process.env[key]);
    delete process.env[key];
  }
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = previous.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("readChatSettings", () => {
  it("não devolve a chave e usa os padrões do Groq", () => {
    rememberEnv();
    const secret = "gsk_test_only_not_real";
    process.env.GROQ_API_KEY = secret;
    const settings = readChatSettings();
    expect(settings).toEqual({
      configured: true,
      provider: "groq",
      model: "openai/gpt-oss-120b",
      maxCompletionTokens: 2048,
      reasoningEffort: "low",
      timeoutMs: 30_000,
    });
    expect(settings).not.toHaveProperty("apiKey");
    expect(JSON.stringify(settings)).not.toContain(secret);
    expect(JSON.stringify(settings)).not.toContain("gsk_");
  });

  it("fica desligado sem chave e aceita modelo, teto e esforço", () => {
    rememberEnv();
    expect(readChatSettings().configured).toBe(false);
    process.env.GROQ_MODEL = "openai/gpt-oss-20b";
    process.env.GROQ_MAX_COMPLETION_TOKENS = "512";
    process.env.GROQ_REASONING_EFFORT = "HIGH";
    process.env.GROQ_TIMEOUT_MS = "9000";
    expect(readChatSettings()).toMatchObject({
      configured: false,
      model: "openai/gpt-oss-20b",
      maxCompletionTokens: 512,
      reasoningEffort: "high",
      timeoutMs: 9000,
    });
  });

  it("ignora esforço inválido e limita tokens fora da faixa", () => {
    rememberEnv();
    process.env.GROQ_REASONING_EFFORT = "banana";
    process.env.GROQ_MAX_COMPLETION_TOKENS = "999999";
    process.env.GROQ_TIMEOUT_MS = "1";
    expect(readChatSettings()).toMatchObject({
      reasoningEffort: "low",
      maxCompletionTokens: 8192,
      timeoutMs: 3_000,
    });
  });

  it("recusa criar o provedor sem chave", () => {
    rememberEnv();
    expect(() => createGroqChatProvider()).toThrow(ChatNotConfiguredError);
  });
});
