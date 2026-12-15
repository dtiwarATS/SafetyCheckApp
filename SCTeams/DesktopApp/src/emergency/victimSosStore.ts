import { emit, emitTo } from "@tauri-apps/api/event";

import type { SosAdminContact } from "../registration/sosApi";

export const VICTIM_SOS_CHANGED_EVENT = "victim-sos:changed";

export type VictimSosStatus = "idle" | "sending" | "active" | "error";

export interface VictimSosSession {
  status: VictimSosStatus;
  sosRequestId?: string | number;
  adminlist: SosAdminContact[];
  sentToNames?: string;
  error?: string | null;
  /** When false, Chat error UI hides Retry (e.g. no officers configured). */
  retryable?: boolean;
  startedAt: string;
  updatedAt: string;
  /** Set when an officer accepts — Chat history shows accept card only after this. */
  acceptedAt?: string | null;
}

/** Minimal SOS chat paint cache so Chat remounts don't wait on HTTP. */
export interface VictimSosChatCache {
  sosRequestId: string | number;
  comments?: string | null;
  commentDate?: string | null;
  userId?: string | null;
  sentToNames?: string | null;
  gotItAck?: string | null;
  iNeedAssistance?: string | null;
  sentPrefix?: string | null;
  emergencyDisclaimer?: string | null;
  typeAdditionalDetailsHere?: string | null;
}

type VictimSosListener = (session: VictimSosSession) => void;

const STORAGE_KEY = "safety-check-victim-sos-v1";
const CHAT_CACHE_STORAGE_KEY = "safety-check-victim-sos-chat-v1";
const listeners = new Set<VictimSosListener>();

const idleSession = (): VictimSosSession => {
  const now = new Date().toISOString();
  return {
    status: "idle",
    adminlist: [],
    error: null,
    retryable: true,
    startedAt: now,
    updatedAt: now,
  };
};

function readPersisted(): VictimSosSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as VictimSosSession;
    if (
      !parsed ||
      (parsed.status !== "sending" &&
        parsed.status !== "active" &&
        parsed.status !== "error")
    ) {
      return null;
    }
    return {
      ...parsed,
      adminlist: Array.isArray(parsed.adminlist) ? parsed.adminlist : [],
      retryable: parsed.retryable !== false,
    };
  } catch {
    return null;
  }
}

function persist(next: VictimSosSession): void {
  try {
    if (next.status === "idle") {
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota / private mode
  }
}

function readChatCache(): VictimSosChatCache | null {
  try {
    const raw = sessionStorage.getItem(CHAT_CACHE_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as VictimSosChatCache;
    if (parsed?.sosRequestId == null) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistChatCache(next: VictimSosChatCache | null): void {
  try {
    if (!next) {
      sessionStorage.removeItem(CHAT_CACHE_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(CHAT_CACHE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota / private mode
  }
}

let chatCache: VictimSosChatCache | null = readChatCache();
let session: VictimSosSession = readPersisted() ?? idleSession();

function notifyChanged(): void {
  persist(session);
  for (const listener of listeners) {
    try {
      listener(session);
    } catch {
      // ignore subscriber errors
    }
  }
  void emit(VICTIM_SOS_CHANGED_EVENT);
  void emitTo("main", VICTIM_SOS_CHANGED_EVENT).catch(() => undefined);
}

/** Same-webview sync subscription (Tauri emit can miss if Chat is not mounted yet). */
export function subscribeVictimSos(listener: VictimSosListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getVictimSosSession(): VictimSosSession {
  return session;
}

export function getVictimSosChatCache(
  sosRequestId?: string | number,
): VictimSosChatCache | null {
  if (!chatCache) {
    return null;
  }
  if (
    sosRequestId != null &&
    String(chatCache.sosRequestId) !== String(sosRequestId)
  ) {
    return null;
  }
  return chatCache;
}

export function setVictimSosChatCache(
  patch: VictimSosChatCache | Partial<VictimSosChatCache> & {
    sosRequestId: string | number;
  },
): void {
  const next: VictimSosChatCache = {
    ...(chatCache &&
    String(chatCache.sosRequestId) === String(patch.sosRequestId)
      ? chatCache
      : { sosRequestId: patch.sosRequestId }),
    ...patch,
    sosRequestId: patch.sosRequestId,
  };
  chatCache = next;
  persistChatCache(next);
}

export function clearVictimSosChatCache(): void {
  chatCache = null;
  persistChatCache(null);
}

export function setVictimSosSending(): void {
  const now = new Date().toISOString();
  clearVictimSosChatCache();
  session = {
    status: "sending",
    adminlist: [],
    error: null,
    retryable: true,
    startedAt: now,
    updatedAt: now,
    acceptedAt: null,
  };
  notifyChanged();
}

export function setVictimSosActive(payload: {
  sosRequestId: string | number;
  adminlist: SosAdminContact[];
  sentToNames?: string;
}): void {
  const now = new Date().toISOString();
  session = {
    status: "active",
    sosRequestId: payload.sosRequestId,
    adminlist: payload.adminlist,
    sentToNames: payload.sentToNames,
    error: null,
    retryable: true,
    startedAt: session.status === "sending" ? session.startedAt : now,
    updatedAt: now,
    acceptedAt: null,
  };
  notifyChanged();
}

/** Mark officer accept so Chat history can show the accept card in timeline order. */
export function markVictimSosAccepted(acceptedAt?: string | null): void {
  if (session.status !== "active") {
    return;
  }
  const at =
    (acceptedAt && String(acceptedAt).trim()) || new Date().toISOString();
  if (session.acceptedAt) {
    return;
  }
  session = {
    ...session,
    acceptedAt: at,
    updatedAt: new Date().toISOString(),
  };
  notifyChanged();
}

export function setVictimSosError(
  error: string,
  options?: { retryable?: boolean },
): void {
  const now = new Date().toISOString();
  session = {
    ...session,
    status: "error",
    error,
    retryable: options?.retryable !== false,
    updatedAt: now,
  };
  notifyChanged();
}

export function clearVictimSosSession(): void {
  clearVictimSosChatCache();
  session = idleSession();
  notifyChanged();
}
