import { emit } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";

import type { IncidentNotificationPayload } from "../types/notification";
import { clearAlertSession } from "./alertSessionStore";
import {
  ACTIVE_INCIDENTS_CHANGED_EVENT,
  INCIDENT_ALERT_HIDE_EVENT,
  type IncomingSosAlertPayload,
  type SosClosedBannerPayload,
} from "./types";

export async function showIncidentAlert(
  payload: IncidentNotificationPayload,
  commandId: string,
): Promise<void> {
  await invoke("show_incident_alert", {
    payload: {
      ...payload,
      commandId,
    },
  });
}

export async function showUnifiedIncidentChat(): Promise<void> {
  await invoke("show_unified_incident_alert");
}

/**
 * Show/focus the session popup (only alerts in the current open session).
 * `followAlertPosition`: true for Safety Check / SOS (tray "Alert position"); other
 * notices (offline) leave it false and stay bottom-right.
 */
export async function showAlertSession(
  followAlertPosition = false,
): Promise<void> {
  await invoke("show_alert_session", { followAlertPosition });
}

export async function showSosClosedAlert(
  payload: SosClosedBannerPayload,
): Promise<void> {
  await invoke("show_sos_closed_alert", { payload });
}

export async function showIncomingSosAlert(
  payload: IncomingSosAlertPayload,
): Promise<void> {
  await invoke("show_incoming_sos_alert", { payload });
}

export async function hideIncidentAlert(): Promise<void> {
  clearAlertSession();
  await emit(INCIDENT_ALERT_HIDE_EVENT);
  await invoke("hide_incident_alert");
}

export async function notifyActiveIncidentsChanged(): Promise<void> {
  await emit(ACTIVE_INCIDENTS_CHANGED_EVENT);
}
