import { emit, emitTo, listen } from "@tauri-apps/api/event";

/** Queued when officer taps Accept and respond on the arrival toast. */
export interface PendingOfficerSosAccept {
  requestAssistanceid: string;
}

export const PENDING_OFFICER_SOS_ACCEPT_EVENT = "officer-sos-accept:pending";

let pending: PendingOfficerSosAccept | null = null;
const listeners = new Set<(value: PendingOfficerSosAccept) => void>();

function notify(value: PendingOfficerSosAccept): void {
  for (const listener of listeners) {
    try {
      listener(value);
    } catch {
      // ignore
    }
  }
}

export function subscribePendingOfficerSosAccept(
  listener: (value: PendingOfficerSosAccept) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Call from main webview when a pending accept arrives (toast → Chat). */
export function setPendingOfficerSosAccept(
  next: PendingOfficerSosAccept,
): void {
  pending = next;
  notify(next);
}

export function takePendingOfficerSosAccept(
  requestAssistanceid?: string,
): PendingOfficerSosAccept | null {
  if (!pending) {
    return null;
  }
  if (
    requestAssistanceid &&
    pending.requestAssistanceid !== requestAssistanceid
  ) {
    return null;
  }
  const value = pending;
  pending = null;
  return value;
}

/**
 * From the alert toast webview: deliver Accept to main Chat.
 */
export async function queueOfficerSosAcceptForChat(
  next: PendingOfficerSosAccept,
): Promise<void> {
  setPendingOfficerSosAccept(next);
  await Promise.all([
    emitTo("main", PENDING_OFFICER_SOS_ACCEPT_EVENT, next).catch(
      () => undefined,
    ),
    emit(PENDING_OFFICER_SOS_ACCEPT_EVENT, next),
  ]);
}

/** Main window: keep module store in sync with toast emits. */
export function startPendingOfficerSosAcceptBridge(): () => void {
  const unlistenPromise = listen<PendingOfficerSosAccept>(
    PENDING_OFFICER_SOS_ACCEPT_EVENT,
    (event) => {
      if (event.payload?.requestAssistanceid) {
        setPendingOfficerSosAccept(event.payload);
      }
    },
  );
  return () => {
    void unlistenPromise.then((unlisten) => unlisten());
  };
}
