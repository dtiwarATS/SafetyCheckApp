import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { clearAlertSession } from "../alert/alertSessionStore";
import { clearAllStoredIncidents } from "../alert/incidentTimelineStore";
import { clearAllOfficerSosRecords } from "../alert/sosOfficerChatStore";
import { ACTIVE_INCIDENTS_CHANGED_EVENT } from "../alert/types";
import { appConfig } from "../config";
import { logger } from "../logging";
import {
  connectSocketForPairedDevice,
  disconnectSocket,
} from "../socket";
import { useAppStore } from "../stores/appStore";
import { syncTrayStatus } from "../tray/status";
import type { DeviceMetadata, PairingResult, StoredPairingState } from "../types";
import { PairingApiError, unpairDevice, verifyPairingCode } from "./api";
import {
  bootstrapSosAvailability,
  clearSosContactsCache,
  stopSosContactsRefreshSchedule,
} from "./sosAvailability";

export { syncTrayStatus };

/** Brief wait so a fast network can flip tray to Online before restore returns. */
const RESTORE_ONLINE_GRACE_MS = 12_000;

function locationCacheKey(userAadObjectId: string): string {
  return `sc-companion:temp-location:${userAadObjectId}`;
}

/** Drop companion UI caches so an unpaired session cannot show the prior user/location. */
function clearCompanionLocalCaches(userAadObjectId?: string): void {
  clearSosContactsCache();
  stopSosContactsRefreshSchedule();
  try {
    if (userAadObjectId) {
      localStorage.removeItem(locationCacheKey(userAadObjectId));
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith("sc-companion:")) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

/**
 * Reset Chat badge sources so uninstall/reinstall or unpair never leaves a stale count.
 * Clears officer SOS (localStorage), alert session, and active_incidents.json.
 */
async function clearChatBadgeState(): Promise<void> {
  clearCompanionLocalCaches(undefined);
  clearAllOfficerSosRecords();
  clearAlertSession();
  try {
    await clearAllStoredIncidents();
  } catch {
    // ignore — file may already be gone
  }
  void emit(ACTIVE_INCIDENTS_CHANGED_EVENT);
}

/**
 * Wait until register_device succeeded (store.socketConnected).
 * Do not use socket.io `connected` — that is true before register ack.
 */
async function waitForDeviceRegistered(timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (useAppStore.getState().socketConnected) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return useAppStore.getState().socketConnected;
}

function resetStoreToUnpaired(): void {
  useAppStore.getState().clearPairedSession();
}

/**
 * Clear local pairing after the server definitively rejects the device
 * (e.g. register_device "Device not found or revoked"). Not used for network timeouts.
 */
export async function clearPairingDueToServerRevoke(
  reason: string,
): Promise<void> {
  const stale = useAppStore.getState().pairedDevice;
  disconnectSocket();
  await invoke("clear_pairing_state");
  await clearChatBadgeState();
  if (stale?.userAadObjectId) {
    clearCompanionLocalCaches(stale.userAadObjectId);
  }
  resetStoreToUnpaired();
  await syncTrayStatus("Not paired");

  try {
    const window = getCurrentWindow();
    await window.show();
    await window.setFocus();
  } catch {
    // Secondary windows may not own main; App bootstrap also shows Connect.
  }

  await logger.warn("registration", "Cleared pairing after server revoke", {
    reason,
    deviceId: stale?.deviceId,
  });
}

export function isDeviceRevokedError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : String(error ?? "");
  return /not found or revoked/i.test(message);
}

async function getDeviceMetadata(): Promise<DeviceMetadata> {
  return invoke<DeviceMetadata>("get_device_metadata", {
    agentVersion: appConfig.agentVersion,
  });
}

function toStoredPairingState(result: PairingResult): StoredPairingState {
  return {
    deviceId: result.deviceId,
    userAadObjectId: result.userAadObjectId,
    userName: result.userName,
    email: result.email,
    tenantId: result.tenantId,
    teamId: result.teamId,
    pairedAt: new Date().toISOString(),
  };
}

function toPairingResult(state: StoredPairingState): PairingResult {
  return {
    success: true,
    deviceId: state.deviceId,
    userAadObjectId: state.userAadObjectId,
    userName: state.userName,
    email: state.email,
    tenantId: state.tenantId,
    teamId: state.teamId,
  };
}

let restorePairingPromise: Promise<PairingResult | null> | null = null;

export async function restorePairingFromDisk(): Promise<PairingResult | null> {
  if (restorePairingPromise) {
    return restorePairingPromise;
  }

  restorePairingPromise = restorePairingFromDiskInternal().finally(() => {
    restorePairingPromise = null;
  });

  return restorePairingPromise;
}

async function restorePairingFromDiskInternal(): Promise<PairingResult | null> {
  const stored = await invoke<StoredPairingState | null>("load_pairing_state");
  if (!stored) {
    // Unpaired / post-uninstall: drop any leftover Chat badge data.
    await clearChatBadgeState();
    return null;
  }

  const result = toPairingResult(stored);
  const store = useAppStore.getState();

  // Keep pairing across reboot / slow network — never wipe on connect timeout.
  store.hydratePairedDevice(result);
  store.setCurrentView("home");
  await syncTrayStatus(`Paired as ${result.userName} · Offline`);

  // Stay tray-only while reconnecting (Rust already hid main when pairing.json exists).
  try {
    await getCurrentWindow().hide();
  } catch {
    // ignore
  }

  try {
    await connectSocketForPairedDevice(result);
  } catch (error) {
    if (isDeviceRevokedError(error)) {
      await clearPairingDueToServerRevoke(
        error instanceof Error ? error.message : String(error),
      );
      return null;
    }
    await logger.warn("socket", "Restore connect deferred; will retry", {
      error: error instanceof Error ? error.message : String(error),
      deviceId: result.deviceId,
    });
  }

  const registered = await waitForDeviceRegistered(RESTORE_ONLINE_GRACE_MS);
  if (registered) {
    await syncTrayStatus(`Paired as ${result.userName} · Online`);
    await logger.info("registration", "Restored pairing from disk (online)", {
      deviceId: result.deviceId,
      userName: result.userName,
    });
  } else {
    // pairing.json kept; socket client backoff continues reconnecting.
    await logger.info(
      "registration",
      "Restored pairing from disk (offline; reconnecting)",
      {
        deviceId: result.deviceId,
        userName: result.userName,
        graceMs: RESTORE_ONLINE_GRACE_MS,
      },
    );
  }

  await bootstrapSosAvailability(result);

  // Final reconcile so a late mount "Not paired" tray invoke cannot win permanently.
  const finalLabel = useAppStore.getState().trayStatusLabel;
  await syncTrayStatus(finalLabel);

  return result;
}

/**
 * Load pairing into the Zustand store only (no socket).
 * Used by secondary windows (incident-alert) so Accept can use adminAadObjectId.
 */
export async function hydratePairingFromDisk(): Promise<PairingResult | null> {
  const stored = await invoke<StoredPairingState | null>("load_pairing_state");
  if (!stored) {
    return null;
  }

  const result = toPairingResult(stored);
  const store = useAppStore.getState();
  store.hydratePairedDevice(result);
  return result;
}

export async function pairWithCode(code: string): Promise<PairingResult> {
  const normalizedCode = code.replace(/\D/g, "").slice(0, 6);
  if (normalizedCode.length !== 6) {
    throw new PairingApiError("Enter a valid 6-digit pairing code");
  }

  const store = useAppStore.getState();
  store.setPairingStatus("pairing");

  try {
    const deviceMetadata = await getDeviceMetadata();
    const result = await verifyPairingCode(normalizedCode, deviceMetadata);

    if (!result.success) {
      throw new PairingApiError(result.message || "Pairing failed");
    }

    const stored = toStoredPairingState(result);
    await invoke("save_pairing_state", { state: stored });

    // Fresh pair after uninstall/reinstall or unpair: never restore a stale Chat badge.
    await clearChatBadgeState();

    store.hydratePairedDevice(result);
    await syncTrayStatus(`Paired as ${result.userName} · Offline`);

    try {
      await connectSocketForPairedDevice(result);
    } catch (connectError) {
      await logger.error("socket", "Failed to connect after pairing", {
        error:
          connectError instanceof Error ? connectError.message : String(connectError),
      });
    }

    await bootstrapSosAvailability(result);

    await logger.info("registration", "Device paired successfully", {
      deviceId: result.deviceId,
      userName: result.userName,
      userAadObjectId: result.userAadObjectId,
      // teamId is legacy display only — pairing is user-scoped
      legacyTeamId: result.teamId,
      tenantId: result.tenantId,
    });

    return result;
  } catch (error) {
    disconnectSocket();
    store.setPairingStatus("unpaired");
    await syncTrayStatus("Not paired");

    const message =
      error instanceof PairingApiError
        ? error.message
        : error instanceof Error
          ? error.message
          : "Pairing failed";

    await logger.error("registration", "Pairing failed", { message });
    throw error instanceof Error ? error : new PairingApiError(message);
  }
}

export async function unpairCurrentDevice(): Promise<void> {
  const store = useAppStore.getState();
  const pairedDevice = store.pairedDevice;

  if (!pairedDevice) {
    disconnectSocket();
    await invoke("clear_pairing_state");
    await clearChatBadgeState();
    resetStoreToUnpaired();
    await syncTrayStatus("Not paired");
    return;
  }

  try {
    await unpairDevice(pairedDevice.deviceId, pairedDevice.userAadObjectId);
  } catch (error) {
    await logger.warn("registration", "Server unpair failed; clearing local state", {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  disconnectSocket();
  await invoke("clear_pairing_state");
  await clearChatBadgeState();
  clearCompanionLocalCaches(pairedDevice.userAadObjectId);
  resetStoreToUnpaired();
  await syncTrayStatus("Not paired");

  await logger.info("registration", "Device unpaired");
}
