import { appConfig } from "../config";
import { apiFetch } from "../shared/http";

export class IncidentResponseApiError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = "IncidentResponseApiError";
  }

  get isClosedIncident(): boolean {
    return this.statusCode === 409;
  }
}

export interface DesktopResponseUiCopy {
  additionalCommentsLabel: string;
  sendButtonLabel: string;
}

export interface DesktopResponseCreator {
  name: string;
  id?: string;
  email?: string;
}

/** Local wall-clock matching Teams/SQL naive timestamp (yyyy-MM-dd HH:mm:ss). */
export function formatDesktopLocalTimestamp(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
}

export interface SubmitDesktopIncidentResponseInput {
  deviceId: string;
  userAadObjectId: string;
  teamId: string;
  incId: string;
  responseOptionId: number;
  commandId?: string;
  timestamp?: string;
}

export interface SubmitDesktopIncidentResponseResult {
  success: boolean;
  responseOptionId: number;
  responseLabel: string;
  confirmationMessage?: string;
  ui?: DesktopResponseUiCopy;
  creator?: DesktopResponseCreator | null;
  message?: string;
}

export interface SubmitDesktopIncidentCommentInput {
  deviceId: string;
  userAadObjectId: string;
  teamId: string;
  incId: string;
  comment: string;
  commandId?: string;
  timestamp?: string;
}

export interface SubmitDesktopIncidentCommentResult {
  success: boolean;
  confirmationMessage?: string;
  additionalCommentsLabel?: string | null;
  additionalComment?: string | null;
  creator?: DesktopResponseCreator | null;
  message?: string;
}

export async function submitDesktopIncidentResponse(
  input: SubmitDesktopIncidentResponseInput,
): Promise<SubmitDesktopIncidentResponseResult> {
  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/submit-desktop-incident-response`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...input,
        timestamp: input.timestamp || formatDesktopLocalTimestamp(),
      }),
    },
  );

  const payload = (await response.json()) as SubmitDesktopIncidentResponseResult & {
    message?: string;
  };

  if (!response.ok || !payload.success) {
    throw new IncidentResponseApiError(
      payload.message || `Request failed with status ${response.status}`,
      response.status,
    );
  }

  return payload;
}

export async function submitDesktopIncidentComment(
  input: SubmitDesktopIncidentCommentInput,
): Promise<SubmitDesktopIncidentCommentResult> {
  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/submit-desktop-incident-comment`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...input,
        timestamp: input.timestamp || formatDesktopLocalTimestamp(),
      }),
    },
  );

  const payload = (await response.json()) as SubmitDesktopIncidentCommentResult & {
    message?: string;
  };

  if (!response.ok || !payload.success) {
    throw new IncidentResponseApiError(
      payload.message || `Request failed with status ${response.status}`,
      response.status,
    );
  }

  return payload;
}
