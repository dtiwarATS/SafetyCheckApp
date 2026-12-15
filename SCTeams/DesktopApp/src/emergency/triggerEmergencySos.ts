import { logger } from "../logging";
import {
  resolveSosRecipients,
  SOS_ALL_TEAMS_TEAM_ID,
  type SosAdminContact,
} from "../registration/sosApi";
import {
  getCachedSosContacts,
  getCachedSosInitiator,
  setCachedSosContacts,
  setCachedSosInitiator,
} from "../registration/sosAvailability";
import { socketClient } from "../socket";
import { useAppStore } from "../stores/appStore";
import type { SosTriggerSource } from "./types";
import {
  setVictimSosActive,
  setVictimSosError,
  setVictimSosSending,
} from "./victimSosStore";

/** Same gate as server socket useFastPath — needs serviceUrl + tenant on officers. */
function usableSosAdmins(contacts: SosAdminContact[]): SosAdminContact[] {
  return contacts.filter(
    (a) => a && a.serviceUrl != null && a.user_tenant_id != null,
  );
}

function formatInterimSentToNames(contacts: SosAdminContact[]): string {
  const names = [
    ...new Set(
      contacts
        .map((c) => c.user_name?.trim())
        .filter((n): n is string => Boolean(n)),
    ),
  ];
  return names.join(", ");
}

interface SosAttempt {
  source: SosTriggerSource;
  /** Server de-dupes on this — reused by Retry so a lost ack can't double-send. */
  clientRequestId: string;
}

export interface TriggerEmergencySosOptions {
  source?: SosTriggerSource;
  /** Retry the last failed trigger (same clientRequestId). */
  retry?: boolean;
}

/** One send at a time across button, Retry and the SOS shortcut. */
let inFlight: Promise<void> | null = null;
/** Last trigger that has not succeeded yet. */
let pendingAttempt: SosAttempt | null = null;

export function isSosSendInFlight(): boolean {
  return inFlight !== null;
}

/**
 * One-click SOS: mark sending (Dashboard shows typing/confirmation), then submit.
 * Concurrent calls join the send already in progress.
 */
export function triggerEmergencySos(
  options: TriggerEmergencySosOptions = {},
): Promise<void> {
  if (inFlight) {
    void logger.info("sos", "SOS trigger joined the send already in progress", {
      source: options.source,
    });
    return inFlight;
  }

  const attempt: SosAttempt =
    options.retry && pendingAttempt
      ? pendingAttempt
      : {
          source: options.source ?? "DesktopButton",
          clientRequestId: crypto.randomUUID(),
        };
  pendingAttempt = attempt;

  inFlight = runEmergencySos(attempt)
    .then(() => {
      pendingAttempt = null;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/**
 * Recipients come from bootstrap cache when warm; confirmation names from socket ack
 * (server saveAssistance sent_to_names — same list, no re-resolve when cache is full).
 */
async function runEmergencySos(attempt: SosAttempt): Promise<void> {
  const pairedDevice = useAppStore.getState().pairedDevice;
  if (!pairedDevice) {
    await logger.warn("sos", "Emergency SOS ignored because device is not paired");
    throw new Error("Device is not paired");
  }

  // Mark sending so Dashboard can replace the SOS button with the flow UI.
  // Offline is handled by ensureConnectedForSos below (reconnects, else retryable error).
  setVictimSosSending();
  // Yield so React can paint the typing indicator before network work. rAF never
  // fires while the window is hidden (shortcut path), so cap the wait.
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
    setTimeout(resolve, 50);
  });

  await logger.info("sos", "SOS send started", {
    source: attempt.source,
    clientRequestId: attempt.clientRequestId,
  });

  try {
    await socketClient.ensureConnectedForSos();
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Not connected. Reconnect from the tray menu and try again.";
    setVictimSosError(message);
    throw error instanceof Error ? error : new Error(message);
  }

  let adminlist: SosAdminContact[] = [];
  let initiator = getCachedSosInitiator();
  const readiness = useAppStore.getState().sosReadiness;
  const cached = getCachedSosContacts();

  const cacheReadyForFastPath =
    readiness === "ready" &&
    cached.length > 0 &&
    usableSosAdmins(cached).length > 0 &&
    Boolean(initiator?.user_id);

  if (cacheReadyForFastPath) {
    adminlist = cached;
    await logger.info("sos", "SOS tap using cached recipients for socket payload", {
      userAadObjectId: pairedDevice.userAadObjectId,
      count: adminlist.length,
      usableCount: usableSosAdmins(adminlist).length,
      hasInitiator: Boolean(initiator?.user_id),
    });
  } else {
    // Cold cache, or cache missing initiator/serviceUrl (would force server GET).
    try {
      const resolved = await resolveSosRecipients(pairedDevice.userAadObjectId);
      adminlist = resolved.contacts;
      initiator = resolved.initiator;
      setCachedSosContacts(adminlist);
      setCachedSosInitiator(initiator);

      useAppStore
        .getState()
        .setSosReadiness(adminlist.length > 0 ? "ready" : "unavailable");

      await logger.info("sos", "SOS tap resolved recipients", {
        userAadObjectId: pairedDevice.userAadObjectId,
        scope: resolved.scope,
        emergencyCount: resolved.emergencyCount,
        adminFallbackCount: resolved.adminFallbackCount,
        source: resolved.source,
        hasInitiator: Boolean(initiator?.user_id),
        usableCount: usableSosAdmins(adminlist).length,
        refreshedBecauseCacheIncomplete: readiness === "ready" && cached.length > 0,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load safety officers";
      await logger.error("sos", "Failed to load SOS recipients", {
        error: message,
      });
      setVictimSosError(message);
      throw error instanceof Error ? error : new Error(message);
    }
  }

  if (!adminlist.length) {
    await logger.warn("sos", "No safety officers after all-teams emergency + admin fallback", {
      userAadObjectId: pairedDevice.userAadObjectId,
      scope: "all_teams",
    });
    const message = "No safety officers configured for SOS";
    setVictimSosError(message, { retryable: false });
    throw new Error(message);
  }

  try {
    const result = await socketClient.submitSosRequest({
      userId: pairedDevice.userAadObjectId,
      userName: pairedDevice.userName,
      // Personal / all-teams scope — same as Tab when teamId is null.
      teamId: SOS_ALL_TEAMS_TEAM_ID,
      adminlist,
      initiator: initiator ?? undefined,
      source: attempt.source,
      clientRequestId: attempt.clientRequestId,
    });

    if (result.sosRequestId == null) {
      const message = "SOS sent but no request id was returned";
      setVictimSosError(message);
      throw new Error(message);
    }

    // Prefer server ack names; fall back to local officer names so boot typing ends.
    const sentToNames =
      (result.sentToNames || "").trim() ||
      formatInterimSentToNames(adminlist) ||
      undefined;

    setVictimSosActive({
      sosRequestId: result.sosRequestId,
      adminlist,
      sentToNames,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to send SOS request";
    await logger.error("sos", "Failed to submit SOS request", { error: message });
    setVictimSosError(message);
    throw error instanceof Error ? error : new Error(message);
  }
}
