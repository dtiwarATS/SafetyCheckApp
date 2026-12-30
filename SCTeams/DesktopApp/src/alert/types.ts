import type { NotificationLevel } from "../types/notification";
import type { DesktopResponseCreator } from "../registration/incidentResponseApi";

export const DEFAULT_RESPONSE_OPTIONS = [
  { id: 1, option: "I am safe", color: "#4CAF50" },
  { id: 2, option: "I need assistance", color: "#F44336" },
] as const;

export const LEVEL_LABELS: Record<NotificationLevel, string> = {
  information: "Information",
  reminder: "Reminder",
  warning: "Safety Check",
  critical: "Safety Alert",
};

/** Resolve response buttons for an incident payload. Types ≠ 1 never fall back to Safe/Assistance. */
export function resolveIncidentResponseOptions(
  responseOptions: Array<{ id: number; option: string; color?: string }> | undefined,
  incTypeId?: number,
): Array<{ id: number; option: string; color?: string }> {
  const filtered = (responseOptions ?? []).filter((option) =>
    option.option.trim(),
  );

  if (filtered.length > 0) {
    return filtered;
  }

  const typeId = Number(incTypeId);
  if (!Number.isFinite(typeId) || typeId === 1) {
    return [...DEFAULT_RESPONSE_OPTIONS];
  }

  return [];
}

export interface IncidentAlertShowPayload {
  commandId: string;
  deviceId?: string;
  userAadObjectId?: string;
  userName?: string;
  teamId?: string;
  incId: string;
  incTitle: string;
  incTypeId?: number;
  incGuidance?: string;
  helloText?: string;
  messageBody?: string;
  level: NotificationLevel;
  responseOptions?: Array<{ id: number; option: string; color?: string }>;
  responseType?: "buttons" | "dropdown";
  sentAt?: string;
  creator?: DesktopResponseCreator | null;
}

export const INCIDENT_ALERT_SHOW_EVENT = "incident-alert:show";
export const INCIDENT_ALERT_SHOW_UNIFIED_EVENT = "incident-alert:show-unified";
export const INCIDENT_ALERT_SHOW_SESSION_EVENT =
  "incident-alert:show-session";
export const INCIDENT_ALERT_SHOW_SOS_CLOSED_EVENT =
  "incident-alert:show-sos-closed";
export const INCIDENT_ALERT_SHOW_INCOMING_SOS_EVENT =
  "incident-alert:show-incoming-sos";
export const INCIDENT_ALERT_HIDE_EVENT = "incident-alert:hide";
export const INCIDENT_ALERT_ACKNOWLEDGED_EVENT = "incident-alert:acknowledged";
export const ACTIVE_INCIDENTS_CHANGED_EVENT = "active-incidents:changed";

export interface SosClosedBannerPayload {
  requestAssistanceid?: number | string;
  userAadObjId?: string;
  status?: string;
  closedByName?: string | null;
  closedAt?: string | null;
  requestedAt?: string | null;
  comment?: string | null;
  title?: string | null;
  message?: string | null;
  footerMessage?: string | null;
}

/** Incoming SOS for a paired safety officer (server `incoming_sos` / `sos_taken`). */
export interface IncomingSosAlertPayload {
  requestAssistanceid?: number | string;
  userAadObjId?: string;
  userName?: string;
  teamId?: string;
  /** Injected by main window for Accept in the alert webview. */
  adminAadObjectId?: string;
  /** Teams-parity body, e.g. "{Name} needs assistance." */
  messageBody?: string;
  acceptButtonLabel?: string;
  /** Set when another officer already accepted (`sos_taken`). */
  status?: string;
  confirmationMessage?: string | null;
  FIRST_RESPONDER?: string | null;
  FIRST_RESPONDER_RESPONDED_AT?: string | null;
  firstResponder?: {
    name?: string;
    id?: string;
    email?: string;
    chatUrl?: string | null;
    callUrl?: string | null;
  } | null;
  ui?: {
    iNeedAssistance?: string;
    isHandlingYourSOSRequest?: string;
    [key: string]: string | undefined;
  } | null;
  /** Victim SOS comments (`sos_comment` and optional seed). */
  comments?: OfficerSosComment[];
  /** Single comment from `sos_comment` socket event. */
  comment?: string;
  commentDate?: string;
}

export interface OfficerSosComment {
  text: string;
  at: string;
}
