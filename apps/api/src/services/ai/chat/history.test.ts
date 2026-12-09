import { describe, expect, it } from "vitest";
import { trimChatHistory } from "./history.js";

describe("trimChatHistory", () => {
  it("mantém a conversa quando cabe no limite", () => {
    const messages = [
      { role: "user" as const, content: "oi" },
      { role: "assistant" as const, content: "olá" },
    ];
    expect(trimChatHistory(messages)).toEqual(messages);
  });

  it("descarta as mensagens mais antigas acima do teto", () => {
    const messages = [
      { role: "user" as const, content: "um" },
      { role: "assistant" as const, content: "dois" },
      { role: "user" as const, content: "três" },
      { role: "assistant" as const, content: "quatro" },
    ];
    expect(
      trimChatHistory(messages, { maxMessages: 2, maxChars: 10_000 }),
    ).toEqual(messages.slice(2));
  });

  it("corta por caracteres e preserva o final da mensagem mais nova", () => {
    const messages = [
      { role: "user" as const, content: "antigo" },
      { role: "assistant" as const, content: "abcdef" },
    ];
    expect(trimChatHistory(messages, { maxMessages: 10, maxChars: 8 })).toEqual([
      { role: "assistant", content: "abcdef" },
    ]);
    expect(
      trimChatHistory(
        [{ role: "user", content: "0123456789" }],
        { maxMessages: 10, maxChars: 4 },
      ),
    ).toEqual([{ role: "user", content: "6789" }]);
  });

  it("ignora papéis que não são user ou assistant", () => {
    expect(
      trimChatHistory([
        { role: "system", content: "não entra" },
        { role: "user", content: "pergunta" },
      ]),
    ).toEqual([{ role: "user", content: "pergunta" }]);
  });
});
