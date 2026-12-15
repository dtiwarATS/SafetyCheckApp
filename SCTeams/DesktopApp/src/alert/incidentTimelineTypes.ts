import type { DesktopResponseUiCopy } from "../registration/incidentResponseApi";
import type { NotificationLevel } from "../types/notification";
import type { DesktopResponseCreator } from "../registration/incidentResponseApi";

export type TimelineItem =
  | {
      id: string;
      type: "user";
      content: string;
      timestamp: string;
    }
  | {
      id: string;
      type: "bot-text";
      content: string;
      timestamp: string;
      additionalCommentsLabel?: string | null;
      additionalComment?: string | null;
    }
  | {
      id: string;
      type: "follow-up-card";
      confirmationText: string | null;
      timestamp: string;
      uiCopy: DesktopResponseUiCopy;
    }
  | {
      id: string;
      type: "typing";
      timestamp: string;
    };

export interface StoredTimelineItem {
  id: string;
  itemType: string;
  timestamp: string;
  content?: string;
  additionalCommentsLabel?: string | null;
  additionalComment?: string | null;
  uiCopy?: DesktopResponseUiCopy;
  submittedComment?: string;
}

export interface ActiveIncidentRecord {
  incId: string;
  commandId: string;
  deviceId?: string;
  userAadObjectId?: string;
  teamId?: string;
  incTitle: string;
  incGuidance?: string;
  helloText?: string;
  messageBody?: string;
  level: NotificationLevel;
  incTypeId?: number;
  responseOptions?: Array<{ id: number; option: string; color?: string }>;
  responseType?: "buttons" | "dropdown";
  sentAt?: string;
  creator?: DesktopResponseCreator | null;
  receivedAt: string;
  timeline: StoredTimelineItem[];
  /** True after user closed the center alert without sending a response. */
  dismissedUnanswered?: boolean;
}

export const EMPTY_COMMENT_UI: DesktopResponseUiCopy = {
  additionalCommentsLabel: "",
  sendButtonLabel: "",
};

/** English stubs only for incId === "test" local path — never for live API. */
export const TEST_COMMENT_UI: DesktopResponseUiCopy = {
  additionalCommentsLabel: "Additional Comments",
  sendButtonLabel: "Send",
};

export const TYPING_ITEM_ID = "typing-indicator";

export function createTimelineMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
