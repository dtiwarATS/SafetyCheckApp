import { logger } from "../logging";
import { useAppStore } from "../stores/appStore";
import { reconnectSocket } from "./client";

/** Continuous offline while paired before showing the desktop alert. */
export const OFFLINE_ALERT_AFTER_MS = 5 * 60 * 1000;

const RETRY_DELAYS_MS = [2_000, 5_000, 15_000, 30_000] as const;
const RETRY_EVERY_MS = 60_000;

const CONNECTIVITY_ALERT_ID = "offline";

let unsubscribe: (() => void) | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let alertTimer: ReturnType<typeof setTimeout> | null = null;
let offlineSinceMs: number | null = null;
let alertShownForStreak = false;
let retryAttempt = 0;

function clearRetryTimer(): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function clearAlertTimer(): void {
  if (alertTimer) {
    clearTimeout(alertTimer);
    alertTimer = null;
  }
}

function nextRetryDelayMs(): number {
  if (retryAttempt < RETRY_DELAYS_MS.length) {
    return RETRY_DELAYS_MS[retryAttempt];
  }
  return RETRY_EVERY_MS;
}

function scheduleRetry(): void {
  clearRetryTimer();
  const delay = nextRetryDelayMs();
  retryAttempt += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    const { pairingStatus, pairedDevice, socketConnected } =
      useAppStore.getState();
    if (pairingStatus !== "paired" || !pairedDevice || socketConnected) {
      return;
    }
    void logger.info("socket", "Connection watchdog forcing reconnect", {
      attempt: retryAttempt,
      delayMs: delay,
    });
    reconnectSocket();
    scheduleRetry();
  }, delay);
}

async function showConnectivityOfflineAlert(): Promise<void> {
  try {
    const { appendAlertSessionItem } = await import(
      "../alert/alertSessionStore"
    );
    const { showAlertSession } = await import("../alert/showIncidentAlert");
    const { showOsAlertToast } = await import("../notifications/osToast");

    appendAlertSessionItem({
      kind: "connectivity",
      id: CONNECTIVITY_ALERT_ID,
      sortAt: new Date().toISOString(),
    });
    await showAlertSession();
    await showOsAlertToast({
      kind: "connectivity",
      id: CONNECTIVITY_ALERT_ID,
      title: "Unable to connect",
      body: "Safety Check could not reach the server. Open the alert and click Reconnect, or use Reconnect from the tray.",
    });
    await logger.warn("socket", "Shown 5-minute offline connectivity alert");
  } catch (error) {
    await logger.warn("socket", "Failed to show offline connectivity alert", {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function scheduleOfflineAlert(): void {
  clearAlertTimer();
  if (alertShownForStreak || offlineSinceMs == null) {
    return;
  }
  const elapsed = Date.now() - offlineSinceMs;
  const remaining = Math.max(0, OFFLINE_ALERT_AFTER_MS - elapsed);
  alertTimer = setTimeout(() => {
    alertTimer = null;
    const { pairingStatus, pairedDevice, socketConnected } =
      useAppStore.getState();
    if (pairingStatus !== "paired" || !pairedDevice || socketConnected) {
      return;
    }
    if (alertShownForStreak) {
      return;
    }
    alertShownForStreak = true;
    void showConnectivityOfflineAlert();
  }, remaining);
}

function enterOfflineStreak(): void {
  if (offlineSinceMs == null) {
    offlineSinceMs = Date.now();
    alertShownForStreak = false;
    retryAttempt = 0;
  }
  if (!retryTimer) {
    scheduleRetry();
  }
  scheduleOfflineAlert();
}

function clearOfflineStreak(): void {
  offlineSinceMs = null;
  alertShownForStreak = false;
  retryAttempt = 0;
  clearRetryTimer();
  clearAlertTimer();
}

function reconcile(): void {
  const { pairingStatus, pairedDevice, socketConnected } =
    useAppStore.getState();
  const paired = pairingStatus === "paired" && pairedDevice != null;

  if (!paired) {
    clearOfflineStreak();
    return;
  }

  if (socketConnected) {
    clearOfflineStreak();
    return;
  }

  enterOfflineStreak();
}

/**
 * Keep trying to reconnect while paired and offline, and after 5 minutes
 * surface a desktop alert so the user can Reconnect manually.
 * Call once from the main window bootstrap; safe to call again (no-ops).
 */
export function startConnectionWatchdog(): () => void {
  if (unsubscribe) {
    return stopConnectionWatchdog;
  }

  unsubscribe = useAppStore.subscribe(() => {
    reconcile();
  });
  reconcile();

  return stopConnectionWatchdog;
}

export function stopConnectionWatchdog(): void {
  clearOfflineStreak();
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
}
