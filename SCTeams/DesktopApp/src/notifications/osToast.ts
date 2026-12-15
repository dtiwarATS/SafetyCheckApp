import {
  isPermissionGranted,
  onAction,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";

import { openMainChatTab } from "../alert/openMainChatTab";
import type { PendingChatFocus } from "../alert/pendingChatFocus";
import { logger } from "../logging";

export type OsAlertKind = "incident" | "sos" | "connectivity";

export interface OsAlertToastInput {
  kind: OsAlertKind;
  id: string;
  title: string;
  body?: string;
}

/** Stable 31-bit positive id so repeats update the same OS toast. */
export function notificationIdFor(kind: OsAlertKind, id: string): number {
  const key = `${kind}:${id}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  // Keep in signed 32-bit positive range required by the plugin.
  return (hash >>> 0) % 0x7fffffff || 1;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const permission = await requestPermission();
      granted = permission === "granted";
    }
    return granted;
  } catch (error) {
    void logger.warn("system", "OS notification permission check failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    return false;
  }
}

/**
 * Post a Windows Notification Center toast. Failures are ignored so the
 * in-app alert session still works without OS permission.
 */
export async function showOsAlertToast(
  input: OsAlertToastInput,
): Promise<void> {
  try {
    const granted = await ensureNotificationPermission();
    if (!granted) {
      return;
    }

    const title = input.title.trim() || "Safety Check";
    const body = input.body?.trim() || undefined;

    sendNotification({
      id: notificationIdFor(input.kind, input.id),
      title,
      body,
      autoCancel: true,
      extra: {
        kind: input.kind,
        id: input.id,
      },
    });
  } catch (error) {
    void logger.warn("system", "Failed to send OS alert toast", {
      error: error instanceof Error ? error.message : String(error),
      kind: input.kind,
      id: input.id,
    });
  }
}

function focusFromExtra(
  extra: Record<string, unknown> | undefined,
): PendingChatFocus | null {
  if (!extra) {
    return null;
  }
  const kind = extra.kind;
  const id = typeof extra.id === "string" ? extra.id.trim() : "";
  if (!id) {
    return null;
  }
  if (kind === "incident" || kind === "sos") {
    return { kind, id };
  }
  return null;
}

/**
 * Main window: OS toast click → open Chat focused on that SC/SOS.
 * Connectivity toasts re-open the alert session instead.
 */
export function startOsNotificationClickHandler(): () => void {
  let cancelled = false;
  let unlisten: (() => void) | undefined;

  void onAction((notification) => {
    if (cancelled) {
      return;
    }
    const extra = notification.extra as Record<string, unknown> | undefined;
    if (extra?.kind === "connectivity") {
      void (async () => {
        try {
          const { appendAlertSessionItem } = await import(
            "../alert/alertSessionStore"
          );
          const { showAlertSession } = await import(
            "../alert/showIncidentAlert"
          );
          appendAlertSessionItem({
            kind: "connectivity",
            id: typeof extra.id === "string" ? extra.id : "offline",
            sortAt: new Date().toISOString(),
          });
          await showAlertSession();
        } catch (error) {
          void logger.warn("system", "OS connectivity toast open failed", {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      })();
      return;
    }
    const focus = focusFromExtra(extra);
    void openMainChatTab({
      hideToast: true,
      focus: focus ?? undefined,
    }).catch((error) => {
      void logger.warn("system", "OS notification click open Chat failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  })
    .then((listener) => {
      if (cancelled) {
        void listener.unregister();
        return;
      }
      unlisten = () => {
        void listener.unregister();
      };
    })
    .catch((error) => {
      void logger.warn("system", "OS notification click listener failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    });

  return () => {
    cancelled = true;
    unlisten?.();
  };
}
