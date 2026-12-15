import { emit, emitTo, listen } from "@tauri-apps/api/event";

/** Queued when user taps I am safe / Need assistance on the arrival toast. */
export interface PendingIncidentResponse {
  incId: string;
  optionId: number;
  optionLabel: string;
}

export const PENDING_INCIDENT_RESPONSE_EVENT = "incident-response:pending";

let pending: PendingIncidentResponse | null = null;
const listeners = new Set<(value: PendingIncidentResponse) => void>();

function notify(value: PendingIncidentResponse): void {
  for (const listener of listeners) {
    try {
      listener(value);
    } catch {
      // ignore
    }
  }
}

export function subscribePendingIncidentResponse(
  listener: (value: PendingIncidentResponse) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Call from main webview when a pending response arrives (toast → Chat). */
export function setPendingIncidentResponse(
  next: PendingIncidentResponse,
): void {
  pending = next;
  notify(next);
}

export function takePendingIncidentResponse(
  incId?: string,
): PendingIncidentResponse | null {
  if (!pending) {
    return null;
  }
  if (incId && pending.incId !== incId) {
    return null;
  }
  const value = pending;
  pending = null;
  return value;
}

/**
 * From the alert toast webview: deliver the chosen response to main Chat.
 */
export async function queueIncidentResponseForChat(
  next: PendingIncidentResponse,
): Promise<void> {
  setPendingIncidentResponse(next);
  await Promise.all([
    emitTo("main", PENDING_INCIDENT_RESPONSE_EVENT, next).catch(() => undefined),
    emit(PENDING_INCIDENT_RESPONSE_EVENT, next),
  ]);
}

/** Main window: keep module store in sync with toast emits. */
export function startPendingIncidentResponseBridge(): () => void {
  const unlistenPromise = listen<PendingIncidentResponse>(
    PENDING_INCIDENT_RESPONSE_EVENT,
    (event) => {
      if (event.payload?.incId) {
        setPendingIncidentResponse(event.payload);
      }
    },
  );
  return () => {
    void unlistenPromise.then((unlisten) => unlisten());
  };
}
