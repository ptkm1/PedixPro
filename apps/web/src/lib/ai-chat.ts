import { apiUrl, getAccessToken, getRefreshToken, setTokens } from "./api";
import { ApiError, errorFromResponse } from "./api-error";

export type ChatTurn = {
  role: "user" | "assistant";
  content: string;
};

export type ChatStatus = {
  enabled: boolean;
  provider: "groq";
  model: string;
};

type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; message?: string };

function tunnel(headers: Headers, url: string) {
  if (/ngrok(-free)?\.app/i.test(url)) {
    headers.set("ngrok-skip-browser-warning", "true");
  }
}

async function postStream(
  body: string,
  signal: AbortSignal,
): Promise<Response> {
  const send = (token: string | null) => {
    const headers = new Headers({
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const url = apiUrl("/admin/ai/chat/stream");
    tunnel(headers, url);
    return fetch(url, { method: "POST", headers, body, signal });
  };

  let response = await send(getAccessToken());
  const refresh = getRefreshToken();
  if (response.status === 401 && refresh) {
    const refreshUrl = apiUrl("/auth/refresh");
    const headers = new Headers({ "Content-Type": "application/json" });
    tunnel(headers, refreshUrl);
    const refreshed = await fetch(refreshUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ refreshToken: refresh }),
      signal,
    });
    if (refreshed.ok) {
      const data = (await refreshed.json()) as { accessToken: string };
      setTokens(data.accessToken, refresh);
      response = await send(data.accessToken);
    }
  }
  return response;
}

function parseSseChunk(chunk: string): StreamEvent | null {
  const line = chunk
    .split("\n")
    .map((item) => item.trim())
    .find((item) => item.startsWith("data:"));
  if (!line) return null;
  const raw = line.slice(5).trim();
  if (!raw || raw === "[DONE]") return null;
  return JSON.parse(raw) as StreamEvent;
}

export async function streamAdminChat(input: {
  messages: ChatTurn[];
  idempotencyKey: string;
  signal: AbortSignal;
  onDelta: (text: string) => void;
}): Promise<void> {
  const response = await postStream(
    JSON.stringify({
      messages: input.messages,
      idempotencyKey: input.idempotencyKey,
      promptId: "assistant",
    }),
    input.signal,
  );
  if (!response.ok) throw await errorFromResponse(response);
  if (!response.body) {
    throw new ApiError("O assistente não retornou texto.", 502);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const event = parseSseChunk(part);
      if (!event) continue;
      if (event.type === "delta") input.onDelta(event.text);
      if (event.type === "error") {
        throw new ApiError(event.message || "Não foi possível falar com o assistente agora.", 502);
      }
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) {
    const event = parseSseChunk(buffer);
    if (event?.type === "delta") input.onDelta(event.text);
    if (event?.type === "error") {
      throw new ApiError(event.message || "Não foi possível falar com o assistente agora.", 502);
    }
  }
}
