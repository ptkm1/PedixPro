import type { ChatMessage } from "./types.js";

/** Histórico enviado ao provedor, sem o system (esse é prefixado pelo servidor). */
export const CHAT_HISTORY_LIMITS = {
  maxMessages: 20,
  maxChars: 12_000,
} as const;

export function trimChatHistory(
  messages: ChatMessage[],
  limits: { maxMessages: number; maxChars: number } = CHAT_HISTORY_LIMITS,
): ChatMessage[] {
  const dialogue = messages.filter(
    (message) => message.role === "user" || message.role === "assistant",
  );
  let start = 0;
  const sizeFrom = (index: number) => {
    let chars = 0;
    for (let i = index; i < dialogue.length; i++) {
      chars += dialogue[i]!.content.length;
    }
    return chars;
  };

  while (start < dialogue.length) {
    const count = dialogue.length - start;
    const overMessages = count > limits.maxMessages;
    const overChars = sizeFrom(start) > limits.maxChars && count > 1;
    if (!overMessages && !overChars) break;
    start += 1;
  }

  const kept = dialogue.slice(start);
  if (kept.length === 1 && kept[0]!.content.length > limits.maxChars) {
    return [
      {
        role: kept[0]!.role,
        content: kept[0]!.content.slice(-limits.maxChars),
      },
    ];
  }
  return kept;
}
