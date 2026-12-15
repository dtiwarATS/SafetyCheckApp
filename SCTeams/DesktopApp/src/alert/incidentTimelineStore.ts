import { invoke } from "@tauri-apps/api/core";

import type { IncidentAlertShowPayload } from "./types";
import type {
  ActiveIncidentRecord,
  StoredTimelineItem,
  TimelineItem,
} from "./incidentTimelineTypes";

export function serializeTimeline(
  timeline: TimelineItem[],
  submittedCommentCards: Map<string, string>,
): StoredTimelineItem[] {
  return timeline
    .filter((item) => item.type !== "typing")
    .map((item) => {
      if (item.type === "user" || item.type === "bot-text") {
        return {
          id: item.id,
          itemType: item.type,
          timestamp: item.timestamp,
          content: item.content,
          ...(item.type === "bot-text"
            ? {
                additionalCommentsLabel: item.additionalCommentsLabel ?? null,
                additionalComment: item.additionalComment ?? null,
              }
            : {}),
        };
      }

      return {
        id: item.id,
        itemType: "follow-up-card",
        timestamp: item.timestamp,
        content: item.confirmationText ?? "",
        uiCopy: item.uiCopy,
        submittedComment: submittedCommentCards.get(item.id),
      };
    });
}

export function deserializeTimeline(
  stored: StoredTimelineItem[],
): {
  timeline: TimelineItem[];
  submittedCommentCards: Map<string, string>;
} {
  const timeline: TimelineItem[] = [];
  const submittedCommentCards = new Map<string, string>();

  for (const item of stored) {
    if (item.itemType === "user" || item.itemType === "bot-text") {
      timeline.push(
        item.itemType === "bot-text"
          ? {
              id: item.id,
              type: "bot-text",
              content: item.content ?? "",
              timestamp: item.timestamp,
              additionalCommentsLabel: item.additionalCommentsLabel ?? null,
              additionalComment: item.additionalComment ?? null,
            }
          : {
              id: item.id,
              type: "user",
              content: item.content ?? "",
              timestamp: item.timestamp,
            },
      );
      continue;
    }

    if (item.itemType === "follow-up-card") {
      timeline.push({
        id: item.id,
        type: "follow-up-card",
        confirmationText: item.content?.trim() ? item.content : null,
        timestamp: item.timestamp,
        uiCopy: item.uiCopy ?? {
          additionalCommentsLabel: "",
          sendButtonLabel: "",
        },
      });
      if (item.submittedComment?.trim()) {
        submittedCommentCards.set(item.id, item.submittedComment);
      }
    }
  }

  return { timeline, submittedCommentCards };
}

export async function loadStoredIncidents(): Promise<ActiveIncidentRecord[]> {
  return invoke<ActiveIncidentRecord[]>("list_active_incidents");
}

/** Wipe Safety Check history used for the Chat badge (unpair / fresh pair). */
export async function clearAllStoredIncidents(): Promise<void> {
  await invoke("clear_all_active_incidents");
}

/** Safety Checks still needing a response (no user timeline entry). */
export function countUnansweredIncidents(
  incidents: ActiveIncidentRecord[],
): number {
  return incidents.filter((incident) => {
    if (incident.dismissedUnanswered) {
      return true;
    }
    const hasUserResponse = incident.timeline.some(
      (item) => item.itemType === "user",
    );
    return !hasUserResponse;
  }).length;
}

export async function saveIncidentTimeline(
  incId: string,
  timeline: TimelineItem[],
  submittedCommentCards: Map<string, string>,
): Promise<void> {
  await invoke("update_incident_timeline", {
    incId,
    timeline: serializeTimeline(timeline, submittedCommentCards),
  });
}

export async function markIncidentDismissedUnanswered(
  incId: string,
  dismissedUnanswered: boolean,
): Promise<void> {
  await invoke("set_incident_dismissed_unanswered", {
    incId,
    dismissedUnanswered,
  });
}

export function payloadToActiveIncidentRecord(
  payload: IncidentAlertShowPayload,
): ActiveIncidentRecord {
  return {
    incId: payload.incId,
    commandId: payload.commandId,
    deviceId: payload.deviceId,
    userAadObjectId: payload.userAadObjectId,
    teamId: payload.teamId,
    incTitle: payload.incTitle,
    incGuidance: payload.incGuidance,
    helloText: payload.helloText,
    messageBody: payload.messageBody,
    level: payload.level,
    incTypeId: payload.incTypeId,
    responseOptions: payload.responseOptions,
    responseType: payload.responseType,
    sentAt: payload.sentAt,
    creator: payload.creator,
    receivedAt: new Date().toISOString(),
    timeline: [],
    dismissedUnanswered: false,
  };
}

export async function upsertActiveIncidentFromPayload(
  payload: IncidentAlertShowPayload,
): Promise<void> {
  await invoke("upsert_active_incident", {
    record: payloadToActiveIncidentRecord(payload),
  });
}

export function recordToShowPayload(
  record: ActiveIncidentRecord,
): IncidentAlertShowPayload {
  return {
    commandId: record.commandId,
    deviceId: record.deviceId,
    userAadObjectId: record.userAadObjectId,
    userName: undefined,
    teamId: record.teamId,
    incId: record.incId,
    incTitle: record.incTitle,
    incGuidance: record.incGuidance,
    helloText: record.helloText,
    messageBody: record.messageBody,
    level: record.level,
    incTypeId: record.incTypeId,
    responseOptions: record.responseOptions,
    responseType: record.responseType,
    sentAt: record.sentAt,
    creator: record.creator,
  };
}

export async function loadStoredIncidentState(incId: string): Promise<{
  timeline: TimelineItem[];
  submittedCommentCards: Map<string, string>;
} | null> {
  const incidents = await loadStoredIncidents();
  const record = incidents.find((item) => item.incId === incId);
  if (!record) {
    return null;
  }
  return deserializeTimeline(record.timeline);
}
