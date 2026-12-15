/**
 * Batched user activity logging. Events are queued and flushed when the queue
 * reaches BATCH_SIZE or after FLUSH_INTERVAL_MS. Also flushes on page hide.
 */

// Flush policy: send when queue reaches 10, otherwise flush every 5s.
export const BATCH_SIZE = 10;
export const FLUSH_INTERVAL_MS = 5000;
const SESSION_STORAGE_KEY = "safetyCheckSessionId";

export type UserActivityEvent = {
  userId?: string;
  teamId?: string;
  tenantId?: string;
  sessionId: string;
  eventName: string;
  moduleName: string;
  actionName: string;
  metadata?: string;
  eventDateTime?: string;
};

export type TrackEventInput = {
  eventName: string;
  moduleName?: string;
  actionName: string;
  metadata?: Record<string, unknown>;
  userId?: string;
  teamId?: string;
  tenantId?: string;
};

type UserActivityTrackerConfig = {
  getUserId: () => string | undefined;
  getTeamId: () => string | undefined;
  getTenantId: () => string | undefined;
  getModuleName: () => string;
  flushEvents: (events: UserActivityEvent[]) => Promise<void>;
};

let config: UserActivityTrackerConfig | null = null;
const queue: UserActivityEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let isFlushing = false;
let unloadListenersRegistered = false;

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getSessionId(): string {
  try {
    let sessionId = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!sessionId) {
      sessionId = generateUuid();
      sessionStorage.setItem(SESSION_STORAGE_KEY, sessionId);
    }
    return sessionId;
  } catch {
    return generateUuid();
  }
}

function serializeMetadata(
  metadata?: Record<string, unknown>,
): string | undefined {
  if (metadata == null) {
    return undefined;
  }
  try {
    return JSON.stringify(metadata);
  } catch {
    return undefined;
  }
}

function buildEvent(input: TrackEventInput): UserActivityEvent {
  const sessionId = getSessionId();
  return {
    userId: input.userId ?? config?.getUserId(),
    teamId: input.teamId ?? config?.getTeamId(),
    tenantId: input.tenantId ?? config?.getTenantId(),
    sessionId,
    eventName: input.eventName,
    moduleName: input.moduleName ?? config?.getModuleName() ?? "SafetyCheckTab",
    actionName: input.actionName,
    metadata: serializeMetadata(input.metadata),
    eventDateTime: new Date().toISOString(),
  };
}

function clearFlushTimer(): void {
  if (flushTimer != null) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
}

function scheduleFlush(): void {
  if (queue.length >= BATCH_SIZE) {
    void flushQueue();
    return;
  }
  clearFlushTimer();
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushQueue();
  }, FLUSH_INTERVAL_MS);
}

export async function flushQueue(): Promise<void> {
  if (!config || queue.length === 0 || isFlushing) {
    return;
  }
  clearFlushTimer();
  isFlushing = true;
  const batch = queue.splice(0, queue.length);
  try {
    await config.flushEvents(batch);
  } catch (err) {
    console.error("Failed to flush user activity logs:", err);
    queue.unshift(...batch);
    scheduleFlush();
  } finally {
    isFlushing = false;
  }
}

function flushOnPageHide(): void {
  if (!config || queue.length === 0) {
    return;
  }
  const batch = queue.splice(0, queue.length);
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/trackUserActivity/`;
  const body = JSON.stringify({ events: batch });
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon(url, blob)) {
        return;
      }
    }
  } catch {
    // fall through to async flush
  }
  void config.flushEvents(batch).catch((err) => {
    console.error("Failed to flush user activity logs on page hide:", err);
  });
}

function registerUnloadListeners(): void {
  if (unloadListenersRegistered || typeof window === "undefined") {
    return;
  }
  unloadListenersRegistered = true;
  window.addEventListener("pagehide", flushOnPageHide);
  window.addEventListener("beforeunload", flushOnPageHide);
}

export function initUserActivityTracker(
  trackerConfig: UserActivityTrackerConfig,
): void {
  config = trackerConfig;
  registerUnloadListeners();
}

export function trackEvent(input: TrackEventInput): void {
  if (!config) {
    return;
  }
  queue.push(buildEvent(input));
  scheduleFlush();
}
