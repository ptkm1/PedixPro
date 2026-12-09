import { useAuth } from "@/auth/AuthContext";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { streamAdminChat, type ChatStatus, type ChatTurn } from "@/lib/ai-chat";
import { apiFetch } from "@/lib/api";
import { ApiError, getErrorMessage } from "@/lib/api-error";
import { isWebAdmin } from "@/lib/staff";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, MessageSquarePlus, Send, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ChatMarkdown } from "@/components/chat/ChatMarkdown";

function newKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `chat-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function AssistentePage() {
  const { user } = useAuth();
  const admin = isWebAdmin(user?.role);
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const status = useQuery({
    queryKey: ["ai-chat-status"],
    queryFn: () => apiFetch<ChatStatus>("/admin/ai/chat/status"),
    enabled: admin,
  });

  const send = useMutation({
    mutationFn: async (input: { text: string; history: ChatTurn[] }) => {
      const snapshot = input.history;
      const history = [...snapshot, { role: "user" as const, content: input.text }];
      setMessages([...history, { role: "assistant", content: "" }]);
      setError(null);
      const controller = new AbortController();
      abortRef.current = controller;
      let received = false;
      try {
        await streamAdminChat({
          messages: history,
          idempotencyKey: newKey(),
          signal: controller.signal,
          onDelta: (delta) => {
            received = true;
            setMessages((current) => {
              const copy = [...current];
              const last = copy[copy.length - 1];
              if (!last || last.role !== "assistant") return current;
              copy[copy.length - 1] = {
                role: "assistant",
                content: last.content + delta,
              };
              return copy;
            });
          },
        });
      } catch (err) {
        if (controller.signal.aborted) {
          if (!received) {
            setMessages((current) => {
              const copy = [...current];
              const last = copy[copy.length - 1];
              if (last?.role === "assistant" && !last.content) copy.pop();
              return copy;
            });
          }
          return;
        }
        if (!received) {
          setMessages(snapshot);
          setDraft(input.text);
        }
        const message =
          err instanceof ApiError
            ? err.message
            : getErrorMessage(err);
        setError(message);
        throw err;
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages, send.isPending]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  if (!admin) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Assistente</h1>
        <p className="text-sm text-muted-foreground">
          Apenas administradores podem usar o assistente.
        </p>
      </div>
    );
  }

  const enabled = status.data?.enabled === true;
  const busy = send.isPending;

  function stop() {
    abortRef.current?.abort();
  }

  function resetConversation() {
    stop();
    setMessages([]);
    setDraft("");
    setError(null);
  }

  return (
    <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Assistente
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Pergunte em português sobre o uso do Pedix Pro e sobre os números
            desta empresa. A conversa fica só nesta tela.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={resetConversation}>
          <MessageSquarePlus />
          Nova conversa
        </Button>
      </div>

      {status.isError ? (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>Não foi possível consultar o assistente</AlertTitle>
          <AlertDescription>{getErrorMessage(status.error)}</AlertDescription>
        </Alert>
      ) : null}

      {status.data && !status.data.enabled ? (
        <Alert>
          <AlertTitle>Assistente desligado</AlertTitle>
          <AlertDescription>
            A API ainda não tem GROQ_API_KEY. A chave fica só no servidor.
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTriangle />
          <AlertTitle>A resposta não foi concluída</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card">
        <div className="flex min-h-48 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <p className="m-auto max-w-sm text-center text-sm text-muted-foreground">
              Envie uma pergunta para começar. O histórico some ao abrir uma
              nova conversa ou sair desta tela.
            </p>
          ) : (
            messages.map((message, index) => {
              const mine = message.role === "user";
              const waiting = !mine && !message.content && busy;
              return (
                <div
                  key={`${message.role}-${index}`}
                  className={cn("flex", mine ? "justify-end" : "justify-start")}
                >
                  <div
                    className={cn(
                      "min-w-0 max-w-[85%] rounded-2xl px-3 py-2",
                      mine
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-foreground",
                    )}
                  >
                    {mine ? (
                      <p className="whitespace-pre-wrap break-words text-sm">
                        {message.content}
                      </p>
                    ) : waiting ? (
                      <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="size-4 animate-spin" />
                        Pensando…
                      </span>
                    ) : (
                      <ChatMarkdown text={message.content} />
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        <form
          className="flex items-end gap-2 border-t p-3"
          onSubmit={(event) => {
            event.preventDefault();
            const text = draft.trim();
            if (!text || busy || !enabled) return;
            setDraft("");
            void send.mutate({ text, history: messages });
          }}
        >
          <Textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Escreva sua mensagem"
            aria-label="Mensagem para o assistente"
            disabled={!enabled || status.isLoading}
            rows={2}
            className="min-h-16 flex-1 resize-none"
          />
          {busy ? (
            <Button type="button" variant="outline" onClick={stop}>
              <Square />
              Parar
            </Button>
          ) : (
            <Button type="submit" disabled={!enabled || !draft.trim() || status.isLoading}>
              {status.isLoading ? <Loader2 className="animate-spin" /> : <Send />}
              Enviar
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}
