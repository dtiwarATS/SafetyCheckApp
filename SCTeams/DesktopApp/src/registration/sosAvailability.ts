import { getCurrentWindow } from "@tauri-apps/api/window";
import { logger } from "../logging";
import { useAppStore } from "../stores/appStore";
import type { PairingResult } from "../types";
import {
  fetchDesktopSosUi,
  type DesktopSosUiCopy,
} from "./sosAssistanceApi";
import {
  resolveSosRecipients,
  type SosAdminContact,
  type SosInitiatorUser,
} from "./sosApi";

const BOOTSTRAP_RETRY_DELAYS_MS = [0, 800, 1600];
/** Soft-refresh officer cache while paired (Tab push + reconnect also refresh). */
const SOS_CONTACTS_REFRESH_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Cached SOS recipients for fast send.
 * Who is saved/named/notified on a send = this list at tap time (server skips re-resolve).
 */
let cachedSosContacts: SosAdminContact[] = [];
let cachedSosInitiator: SosInitiatorUser | null = null;
let cachedSosUiCopy: DesktopSosUiCopy | null = null;
let cachedFetchedAt = 0;
let refreshTimerId: ReturnType<typeof setInterval> | null = null;
/** Stored as the promise (set synchronously) so repeat calls can't stack listeners. */
let windowShowUnlisten: Promise<() => void> | null = null;
let refreshInFlight: Promise<void> | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getCachedSosContacts(): SosAdminContact[] {
  return cachedSosContacts.slice();
}

export function getCachedSosInitiator(): SosInitiatorUser | null {
  return cachedSosInitiator ? { ...cachedSosInitiator } : null;
}

export function getCachedSosUiCopy(): DesktopSosUiCopy | null {
  return cachedSosUiCopy ? { ...cachedSosUiCopy } : null;
}

export function setCachedSosUiCopy(ui: DesktopSosUiCopy | null): void {
  cachedSosUiCopy = ui ? { ...ui } : null;
}

export function getCachedSosFetchedAt(): number {
  return cachedFetchedAt;
}

export function setCachedSosContacts(contacts: SosAdminContact[]): void {
  cachedSosContacts = Array.isArray(contacts) ? contacts.slice() : [];
}

export function setCachedSosInitiator(initiator: SosInitiatorUser | null): void {
  cachedSosInitiator = initiator ? { ...initiator } : null;
}

export function clearSosContactsCache(): void {
  cachedSosContacts = [];
  cachedSosInitiator = null;
  cachedSosUiCopy = null;
  cachedFetchedAt = 0;
}

function applyResolvedCache(
  contacts: SosAdminContact[],
  initiator: SosInitiatorUser | null,
): void {
  cachedSosContacts = contacts.slice();
  cachedSosInitiator = initiator ? { ...initiator } : null;
  cachedFetchedAt = Date.now();
}

async function refreshSosUiCopyQuietly(userAadObjectId: string): Promise<void> {
  try {
    const ui = await fetchDesktopSosUi(userAadObjectId);
    setCachedSosUiCopy(ui);
  } catch (error) {
    await logger.warn("sos", "SOS UI copy refresh failed", {
      userAadObjectId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * User-scoped SOS readiness: officers across all teams for this user.
 * Paired teamId is ignored (legacy display field only).
 */
export async function bootstrapSosAvailability(
  pairedDevice: PairingResult,
): Promise<void> {
  const store = useAppStore.getState();
  store.setSosReadiness("loading");

  let lastError: unknown;

  for (let attempt = 0; attempt < BOOTSTRAP_RETRY_DELAYS_MS.length; attempt += 1) {
    const delay = BOOTSTRAP_RETRY_DELAYS_MS[attempt];
    if (delay > 0) {
      await sleep(delay);
    }

    try {
      const [resolved] = await Promise.all([
        resolveSosRecipients(pairedDevice.userAadObjectId),
        refreshSosUiCopyQuietly(pairedDevice.userAadObjectId),
      ]);
      applyResolvedCache(resolved.contacts, resolved.initiator);

      store.setSosReadiness(resolved.contacts.length > 0 ? "ready" : "unavailable");

      await logger.info("sos", "SOS availability bootstrap complete", {
        userAadObjectId: pairedDevice.userAadObjectId,
        scope: resolved.scope,
        attempt: attempt + 1,
        emergencyCount: resolved.emergencyCount,
        adminFallbackCount: resolved.adminFallbackCount,
        source: resolved.source,
        readiness: resolved.contacts.length > 0 ? "ready" : "unavailable",
        hasInitiator: Boolean(resolved.initiator?.user_id),
        hasUiCopy: Boolean(cachedSosUiCopy?.iNeedAssistance),
      });
      ensureSosContactsRefreshSchedule(pairedDevice);
      return;
    } catch (error) {
      lastError = error;
      await logger.warn("sos", "SOS availability bootstrap attempt failed", {
        attempt: attempt + 1,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  await logger.warn("sos", "Failed to bootstrap SOS availability after retries", {
    error: lastError instanceof Error ? lastError.message : String(lastError),
    userAadObjectId: pairedDevice.userAadObjectId,
    scope: "all_teams",
  });
  // Successful empty resolve → unavailable; network failure after retries → still
  // unavailable in label, but SOS tap can live-resolve again.
  store.setSosReadiness("unavailable");
  ensureSosContactsRefreshSchedule(pairedDevice);
}

/** Background refresh without flipping UI to loading (keeps SOS button usable). */
export async function refreshSosContactsQuietly(
  pairedDevice?: PairingResult | null,
): Promise<void> {
  const device = pairedDevice ?? useAppStore.getState().pairedDevice;
  if (!device) {
    return;
  }

  if (refreshInFlight) {
    await refreshInFlight;
    return;
  }

  refreshInFlight = (async () => {
    try {
      const [resolved] = await Promise.all([
        resolveSosRecipients(device.userAadObjectId),
        refreshSosUiCopyQuietly(device.userAadObjectId),
      ]);
      applyResolvedCache(resolved.contacts, resolved.initiator);
      useAppStore
        .getState()
        .setSosReadiness(resolved.contacts.length > 0 ? "ready" : "unavailable");
      await logger.info("sos", "SOS contacts quiet refresh complete", {
        userAadObjectId: device.userAadObjectId,
        count: resolved.contacts.length,
        source: resolved.source,
        hasInitiator: Boolean(resolved.initiator?.user_id),
        hasUiCopy: Boolean(cachedSosUiCopy?.iNeedAssistance),
      });
    } catch (error) {
      await logger.warn("sos", "SOS contacts quiet refresh failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      refreshInFlight = null;
    }
  })();

  await refreshInFlight;
}

/** Tab invalidate: clear cache and re-bootstrap. */
export async function invalidateSosContactsCache(
  reason = "invalidate",
): Promise<void> {
  const pairedDevice = useAppStore.getState().pairedDevice;
  clearSosContactsCache();
  await logger.info("sos", "SOS contacts cache invalidated", { reason });
  if (!pairedDevice) {
    useAppStore.getState().setSosReadiness("loading");
    return;
  }
  await bootstrapSosAvailability(pairedDevice);
}

export function stopSosContactsRefreshSchedule(): void {
  if (refreshTimerId != null) {
    clearInterval(refreshTimerId);
    refreshTimerId = null;
  }
  if (windowShowUnlisten) {
    void windowShowUnlisten.then((unlisten) => unlisten());
    windowShowUnlisten = null;
  }
}

export function ensureSosContactsRefreshSchedule(
  pairedDevice?: PairingResult | null,
): void {
  const device = pairedDevice ?? useAppStore.getState().pairedDevice;
  if (!device) {
    stopSosContactsRefreshSchedule();
    return;
  }

  if (refreshTimerId == null) {
    refreshTimerId = setInterval(() => {
      const current = useAppStore.getState().pairedDevice;
      if (!current) {
        stopSosContactsRefreshSchedule();
        return;
      }
      void refreshSosContactsQuietly(current);
    }, SOS_CONTACTS_REFRESH_INTERVAL_MS);
  }

  if (windowShowUnlisten == null) {
    try {
      const STALE_ON_FOCUS_MS = 5 * 60 * 1000;
      windowShowUnlisten = getCurrentWindow().onFocusChanged(
        ({ payload: focused }) => {
          if (!focused) {
            return;
          }
          const current = useAppStore.getState().pairedDevice;
          if (!current) {
            return;
          }
          const age = Date.now() - cachedFetchedAt;
          if (cachedFetchedAt > 0 && age < STALE_ON_FOCUS_MS) {
            return;
          }
          void refreshSosContactsQuietly(current);
        },
      );
    } catch {
      // Web / non-Tauri context — interval + socket invalidate still apply.
    }
  }
}
