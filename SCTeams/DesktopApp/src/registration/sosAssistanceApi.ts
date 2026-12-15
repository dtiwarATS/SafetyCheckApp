import { appConfig } from "../config";
import { apiFetch, readJsonSafe } from "../shared/http";
import { SOS_ALL_TEAMS_TEAM_ID } from "./sosApi";

export interface AssistanceRecord {
  id: number;
  user_id?: string;
  requested_date?: string;
  comments?: string;
  comment_date?: string;
  sent_to_names?: string;
  sent_to_ids?: string;
  FIRST_RESPONDER?: string;
  FIRST_RESPONDER_RESPONDED_AT?: string;
  status?: string;
}

export interface DesktopSosUiCopy {
  iNeedAssistance: string;
  yourRequestForAssistanceHasBeenSentTo: string;
  emergencyDisclaimer: string;
  isHandlingYourSOSRequest: string;
  gotItIveSharedYourDetailsWithTheTeam: string;
  typeAdditionalDetailsHere: string;
  chatFirstNameTemplate?: string;
  callFirstNameTemplate?: string;
}

export interface DesktopSosFirstResponder {
  name: string;
  id?: string;
  email?: string;
  chatUrl?: string | null;
  callUrl?: string | null;
}

/** Full payload from get-desktop-sos-chat and sos_assistance_update. */
export interface DesktopSosAcceptPayload {
  requestAssistanceid?: number | string;
  userAadObjId?: string;
  FIRST_RESPONDER?: string | null;
  FIRST_RESPONDER_RESPONDED_AT?: string | null;
  firstResponder?: DesktopSosFirstResponder | null;
  confirmationMessage?: string | null;
  chatButtonLabel?: string | null;
  callButtonLabel?: string | null;
  ui?: DesktopSosUiCopy | null;
  /** Present when officer marks SOS Closed */
  status?: string | null;
  closedByName?: string | null;
  closedAt?: string | null;
  comment?: string | null;
  title?: string | null;
  message?: string | null;
  footerMessage?: string | null;
}

export interface DesktopSosChatSnapshot extends DesktopSosAcceptPayload {
  success?: boolean;
  assist?: AssistanceRecord | null;
  message?: string;
}

export function formatTimestamp(date?: Date): string {
  const value = date ?? new Date();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  const year = value.getFullYear();
  let hours = value.getHours();
  const minutes = String(value.getMinutes()).padStart(2, "0");
  const seconds = String(value.getSeconds()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  // Include seconds so same-minute accept vs comment ordering is reliable.
  return `${month}-${day}-${year} ${hours}:${minutes}:${seconds} ${ampm}`;
}

/** One-shot load for SOS chat: assistance + translated UI (+ first responder if already accepted). */
export async function fetchDesktopSosChat(
  userAadObjectId: string,
  assistId: number,
): Promise<DesktopSosChatSnapshot> {
  const params = new URLSearchParams({
    userAadObjectId,
    assistId: String(assistId),
  });
  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/get-desktop-sos-chat?${params.toString()}`,
  );

  const payload = await readJsonSafe<DesktopSosChatSnapshot>(response);

  if (!response.ok || payload == null || payload.success === false) {
    throw new Error(
      payload?.message || `Failed to load SOS chat (${response.status})`,
    );
  }

  return payload;
}

/** Preload translated SOS UI strings (no active assist required). */
export async function fetchDesktopSosUi(
  userAadObjectId: string,
): Promise<DesktopSosUiCopy> {
  const params = new URLSearchParams({
    userAadObjectId,
  });
  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/get-desktop-sos-ui?${params.toString()}`,
  );
  const payload = await readJsonSafe<{
    success?: boolean;
    message?: string;
    ui?: DesktopSosUiCopy | null;
  }>(response);

  if (!response.ok || payload?.success === false || !payload?.ui) {
    throw new Error(
      payload?.message || `Failed to load SOS UI copy (${response.status})`,
    );
  }

  return payload.ui;
}

export async function submitAssistanceComment(input: {
  userAadObjectId: string;
  /** Ignored for notify scope — SOS is user/all-teams; always send "null". */
  teamId?: string;
  assistId: number;
  userId: string;
  comment: string;
  /** Desktop fast path: [admins, [initiator]] — skips server contacts resolve. */
  adminlist?: [unknown[], unknown[]];
}): Promise<boolean> {
  const ts = formatTimestamp();
  // Backend expects userAadObjId (Teams tab convention).
  // teamid must match SOS scope (all teams) so officers resolve for bot notify.
  const params = new URLSearchParams({
    userAadObjId: input.userAadObjectId,
    assistId: String(input.assistId),
    userId: input.userId,
    ts,
    teamid: SOS_ALL_TEAMS_TEAM_ID,
  });

  const body: { comment: string; adminlist?: [unknown[], unknown[]] } = {
    comment: input.comment,
  };
  if (input.adminlist) {
    body.adminlist = input.adminlist;
  }

  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/addCommentToAssistance/?${params.toString()}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    return false;
  }

  const data = await response.json();
  return Boolean(data);
}
