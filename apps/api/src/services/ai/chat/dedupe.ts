import type { TokenUsage } from "./types.js";

const DEFAULT_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 200;

export type CachedChatReply = {
  content: string;
  model: string;
  usage: TokenUsage;
};

type CompletedEntry = {
  expiresAt: number;
  value: CachedChatReply;
};

type DedupeState = {
  completed: Map<string, CompletedEntry>;
  inflightKeys: Set<string>;
  inflightFingerprints: Map<string, string>;
  now: () => number;
  ttlMs: number;
};

const state: DedupeState = {
  completed: new Map(),
  inflightKeys: new Set(),
  inflightFingerprints: new Map(),
  now: () => Date.now(),
  ttlMs: DEFAULT_TTL_MS,
};

export type ChatTurnClaim =
  | { status: "fresh" }
  | { status: "replay"; value: CachedChatReply }
  | { status: "duplicate" };

function scopeKey(
  organizationId: string,
  userId: string,
  idempotencyKey: string,
): string {
  return `${organizationId}:${userId}:${idempotencyKey}`;
}

function fingerprintKey(
  organizationId: string,
  userId: string,
  lastUserText: string,
): string {
  return `${organizationId}:${userId}:${hashText(lastUserText)}`;
}

/** FNV-1a. Evita guardar o texto do usuário no mapa de dedupe. */
function hashText(text: string): string {
  const norm = text.trim().replace(/\s+/g, " ").toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < norm.length; i++) {
    hash ^= norm.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function sweepExpired(now: number) {
  for (const [key, entry] of state.completed) {
    if (entry.expiresAt <= now) state.completed.delete(key);
  }
  while (state.completed.size > MAX_ENTRIES) {
    const oldest = state.completed.keys().next().value;
    if (oldest === undefined) break;
    state.completed.delete(oldest);
  }
}

export function claimChatTurn(input: {
  organizationId: string;
  userId: string;
  idempotencyKey: string;
  lastUserText: string;
}): ChatTurnClaim {
  const now = state.now();
  sweepExpired(now);
  const key = scopeKey(input.organizationId, input.userId, input.idempotencyKey);
  const cached = state.completed.get(key);
  if (cached && cached.expiresAt > now) {
    return { status: "replay", value: cached.value };
  }
  if (state.inflightKeys.has(key)) return { status: "duplicate" };

  const finger = fingerprintKey(
    input.organizationId,
    input.userId,
    input.lastUserText,
  );
  const owner = state.inflightFingerprints.get(finger);
  if (owner && owner !== key) return { status: "duplicate" };

  state.inflightKeys.add(key);
  state.inflightFingerprints.set(finger, key);
  return { status: "fresh" };
}

export function completeChatTurn(input: {
  organizationId: string;
  userId: string;
  idempotencyKey: string;
  lastUserText: string;
  value: CachedChatReply;
}) {
  const key = scopeKey(input.organizationId, input.userId, input.idempotencyKey);
  const finger = fingerprintKey(
    input.organizationId,
    input.userId,
    input.lastUserText,
  );
  state.inflightKeys.delete(key);
  if (state.inflightFingerprints.get(finger) === key) {
    state.inflightFingerprints.delete(finger);
  }
  state.completed.set(key, {
    expiresAt: state.now() + state.ttlMs,
    value: input.value,
  });
}

export function releaseChatTurn(input: {
  organizationId: string;
  userId: string;
  idempotencyKey: string;
  lastUserText: string;
}) {
  const key = scopeKey(input.organizationId, input.userId, input.idempotencyKey);
  const finger = fingerprintKey(
    input.organizationId,
    input.userId,
    input.lastUserText,
  );
  state.inflightKeys.delete(key);
  if (state.inflightFingerprints.get(finger) === key) {
    state.inflightFingerprints.delete(finger);
  }
}

export function resetChatDedupeForTests(opts?: {
  now?: () => number;
  ttlMs?: number;
}) {
  state.completed.clear();
  state.inflightKeys.clear();
  state.inflightFingerprints.clear();
  state.now = opts?.now ?? (() => Date.now());
  state.ttlMs = opts?.ttlMs ?? DEFAULT_TTL_MS;
}
