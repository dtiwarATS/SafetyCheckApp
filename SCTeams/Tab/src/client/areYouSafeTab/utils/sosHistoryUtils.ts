/**
 * Shared SOS History utilities for building and formatting timeline events.
 * Used by NeedAssistanceGrid (History dialog) and ReportsTab (SOS detail cards).
 */

import React from "react";
import type { Language } from "./translations";
import { formatSosDateTimeForLocale } from "./localeFormat";

export interface SosHistoryEvent {
  time: string;
  sentence: React.ReactNode;
  sortKey: number;
  dateLike?: any;
  asUtc?: boolean;
  displayAsStoredTime?: boolean;
  seq?: number;
}

interface SosLogRow {
  LogId?: string | number;
  UserId?: string;
  MessageSentVia?: string;
  DeliveryStatus?: string;
  MessageType?: string;
  FailureReason?: string;
  EventDateTime?: string;
  LogEntryCreatedAt?: string;
  FIRST_RESPONDER_RESPONDED_AT?: string;
  FIRST_RESPONDER?: string;
  user_name?: string;
  first_responder?: string;
  [k: string]: any;
}

export interface BuildSosHistoryEventsOptions {
  userId?: string;
  userName?: string;
  /** Selected UI culture code (e.g. zh-cn, es-es). */
  language?: Language;
}

function safeTimeSortKey(dateLike: any): number {
  if (!dateLike) return Number.POSITIVE_INFINITY;
  const d = new Date(dateLike);
  const t = d.getTime();
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

function parseAsUtcIfNeeded(dateLike: any, asUtc: boolean): Date | null {
  if (!dateLike) return null;
  let normalized: any = dateLike;
  if (
    asUtc &&
    typeof dateLike === "string" &&
    !/Z$/i.test(String(dateLike).trim())
  ) {
    normalized = String(dateLike).trim().replace(" ", "T") + "Z";
  }
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function looksLikeDisplayFormattedDate(dateLike: any): boolean {
  if (!dateLike || typeof dateLike !== "string") return false;
  const s = String(dateLike).trim();
  return /\/\d{4}\s+\d{1,2}:\d{2}\s*(AM|PM)/i.test(s) || /(AM|PM)/i.test(s);
}

function bucketTimestampForAttempt(dateLike: any): number {
  if (!dateLike) return 0;
  const t = new Date(dateLike).getTime();
  return Number.isFinite(t) ? Math.floor(t / 60000) * 60000 : 0;
}

function looksLikeGuid(s: string | undefined): boolean {
  if (!s || typeof s !== "string") return false;
  const trimmed = s.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    trimmed
  );
}

function formatTime(
  dateLike: any,
  asUtc = false,
  displayInUtc = false,
  language: Language = "en-us"
): string {
  const d =
    parseAsUtcIfNeeded(dateLike, asUtc || displayInUtc) ?? new Date(dateLike);
  if (isNaN(d.getTime())) return "";
  return formatSosDateTimeForLocale(d, language, {
    variant: "timeOnly",
    ...(displayInUtc ? { timeZone: "UTC" } : {}),
  });
}

function formatInitiatedOn(
  dateLike: any,
  ontitle = false,
  asUtc = false,
  displayInUtc = false,
  language: Language = "en-us"
): string {
  if (!dateLike) return "";
  try {
    const d =
      parseAsUtcIfNeeded(dateLike, asUtc || displayInUtc) ?? new Date(dateLike);
    if (isNaN(d.getTime())) return "";
    return formatSosDateTimeForLocale(d, language, {
      variant: ontitle ? "numeric" : "medium",
      ...(displayInUtc ? { timeZone: "UTC" } : {}),
    });
  } catch {
    return "";
  }
}

export function formatHistoryDate(
  dateLike: any,
  asUtc = false,
  displayInUtc = false,
  language: Language = "en-us"
): string {
  if (!dateLike) return "";
  try {
    const d =
      parseAsUtcIfNeeded(dateLike, asUtc || displayInUtc) ?? new Date(dateLike);
    if (isNaN(d.getTime())) return "";
    return formatSosDateTimeForLocale(d, language, {
      variant: "dateOnly",
      ...(displayInUtc ? { timeZone: "UTC" } : {}),
    });
  } catch {
    return "";
  }
}

function channelLabel(sentVia: any): string {
  const raw = String(sentVia || "").toUpperCase();
  if (!raw) return "";
  if (raw.includes("TEAMS")) return "TEAMS";
  if (raw.includes("WHATSAPP")) return "WHATSAPP";
  if (raw.includes("SMS")) return "SMS";
  if (raw.includes("EMAIL")) return "EMAIL";
  return raw;
}

/**
 * Build SOS history events from API log rows and SOS record.
 * Same logic as NeedAssistanceGrid buildHistoryEventsFromLogs.
 */
export function buildSosHistoryEvents(
  logRows: SosLogRow[] | null | undefined,
  sosRecord: any,
  options?: BuildSosHistoryEventsOptions
): SosHistoryEvent[] {
  if (!Array.isArray(logRows) || logRows.length === 0) return [];

  const language = options?.language || "en-us";
  const initiatorName = sosRecord?.UserName || "";
  const firstResponder =
    sosRecord?.first_responder ||
    sosRecord?.FirstResponder ||
    sosRecord?.firstResponder ||
    "";

  const seen = new Set<string>();
  const deduped: SosLogRow[] = [];
  for (const r of logRows) {
    const t = r.EventDateTime || r.LogEntryCreatedAt || "";
    const key = [
      String(r.LogId ?? ""),
      String(r.MessageType ?? ""),
      String(r.DeliveryStatus ?? ""),
      String(r.UserId ?? ""),
      String(t),
    ].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(r);
  }

  const sortedAsc = [...deduped].sort((a, b) => {
    return (
      safeTimeSortKey(a.EventDateTime || a.LogEntryCreatedAt) -
      safeTimeSortKey(b.EventDateTime || b.LogEntryCreatedAt)
    );
  });

  const hasAnyUsefulRow = deduped.some((r) => {
    const type = String(r?.MessageType || "").trim();
    if (type) return true;
    const s = String(r?.DeliveryStatus || "").toUpperCase();
    return s === "SEND_SUCCESS" || s === "SEND_FAILED" || s === "FAILED";
  });
  if (!hasAnyUsefulRow) return [];

  const attemptIndexByKey = new Map<string, number>();
  const typeCounter = new Map<string, number>();
  for (const r of sortedAsc) {
    const status = String(r?.DeliveryStatus || "").toUpperCase();
    if (status === "SENDING") continue;
    const type = String(r.MessageType || "").trim();
    if (!type) continue;
    const ts = r.EventDateTime || r.LogEntryCreatedAt;
    const bucket = bucketTimestampForAttempt(ts);
    const k = `${type}|${bucket}`;
    if (!attemptIndexByKey.has(k)) {
      const next = (typeCounter.get(type) || 0) + 1;
      typeCounter.set(type, next);
      attemptIndexByKey.set(k, next);
    }
  }

  const events: SosHistoryEvent[] = [];
  let seq = 0;
  const userId = options?.userId ?? "";
  const userName = options?.userName ?? "";

  const triggeredAt = sosRecord?.requested_date || sosRecord?.Real_requested_date;
  if (triggeredAt && initiatorName) {
    events.push({
      time: formatTime(triggeredAt, true, true, language),
      sentence: `${initiatorName} triggered SOS request`,
      sortKey: safeTimeSortKey(triggeredAt),
      dateLike: triggeredAt,
      asUtc: false,
      displayAsStoredTime: true,
      seq: ++seq,
    });
  }

  const comments = String(sosRecord?.comments || "").trim();
  if (comments) {
    const commentDate = sosRecord?.real_comment_date;
    const commentDateAsUtc =
      !!sosRecord?.requested_date &&
      !looksLikeDisplayFormattedDate(commentDate || triggeredAt);
    events.push({
      time: formatTime(commentDate, commentDateAsUtc, false, language),
      sentence: React.createElement(
        React.Fragment,
        null,
        initiatorName,
        " added message: ",
        React.createElement("strong", null, comments)
      ),
      sortKey: safeTimeSortKey(commentDate || triggeredAt),
      dateLike: commentDate || triggeredAt,
      asUtc: commentDateAsUtc,
      seq: ++seq,
    });
  }

  const responderRows = sortedAsc.filter(
    (r) => String(r?.FIRST_RESPONDER_RESPONDED_AT || "").trim().length > 0
  );
  if (responderRows.length > 0) {
    const earliest = responderRows.reduce(
      (best: SosLogRow | null, curr) => {
        if (!best) return curr;
        const bt = safeTimeSortKey(best.FIRST_RESPONDER_RESPONDED_AT);
        const ct = safeTimeSortKey(curr.FIRST_RESPONDER_RESPONDED_AT);
        return ct < bt ? curr : best;
      },
      null
    );
    const respondedAtRaw = earliest?.FIRST_RESPONDER_RESPONDED_AT;
    const respondedAtAsUtc = !looksLikeDisplayFormattedDate(respondedAtRaw);
    const fromLog =
      earliest?.first_responder ||
      earliest?.user_name ||
      (looksLikeGuid(earliest?.FIRST_RESPONDER)
        ? ""
        : earliest?.FIRST_RESPONDER);
    const name = firstResponder || fromLog || "First responder";
    events.push({
      time: formatTime(respondedAtRaw, respondedAtAsUtc, false, language),
      sentence: `${name} accepted the SOS and became the first responder`,
      sortKey: safeTimeSortKey(respondedAtRaw),
      dateLike: respondedAtRaw,
      asUtc: respondedAtAsUtc,
      seq: ++seq,
    });
  }

  if (String(sosRecord?.status || "").toLowerCase() === "closed") {
    const closedByName =
      sosRecord?.closed_by_user_name || sosRecord?.closedByUserName || "";
    const closedById = sosRecord?.closed_by_user || sosRecord?.closedBy || "";
    const closedBy = looksLikeGuid(closedById)
      ? closedByName
      : closedByName || closedById;
    const closedAt = sosRecord?.closed_at || sosRecord?.closedAt || "";
    const closedAtAsUtc = !looksLikeDisplayFormattedDate(closedAt);
    if (closedAt) {
      const closedAtFormatted = formatInitiatedOn(
        closedAt,
        true,
        closedAtAsUtc,
        false,
        language
      );
      const closedByLabel =
        closedBy ||
        (closedById &&
        userId &&
        String(closedById) === String(userId)
          ? userName || "User"
          : "User");
      events.push({
        time: formatTime(closedAt, closedAtAsUtc, false, language),
        sentence: `${closedByLabel} closed the SOS request initiated by ${initiatorName} on ${closedAtFormatted}`,
        sortKey: safeTimeSortKey(closedAt),
        dateLike: closedAt,
        asUtc: closedAtAsUtc,
        seq: ++seq,
      });
    }
    if (initiatorName && closedAt) {
      events.push({
        time: formatTime(closedAt, closedAtAsUtc, false, language),
        sentence: `${initiatorName} notified that the SOS request is closed`,
        sortKey: safeTimeSortKey(closedAt) + 1,
        dateLike: closedAt,
        asUtc: closedAtAsUtc,
        seq: ++seq,
      });
    }
  }

  for (const r of deduped) {
    const type = String(r.MessageType || "").trim();
    const status = String(r.DeliveryStatus || "").toUpperCase();
    if (status === "SENDING") continue;
    const dateLike = r.EventDateTime || r.LogEntryCreatedAt;
    const asUtc = !looksLikeDisplayFormattedDate(dateLike);
    const time = formatTime(dateLike, asUtc, false, language);
    const channel = channelLabel(r.MessageSentVia);
    const rUserName = String(r.user_name || "").trim();
    const failureReason = String(r.FailureReason || "").trim();

    const attempt = type
      ? attemptIndexByKey.get(
          `${type}|${bucketTimestampForAttempt(
            r.EventDateTime || r.LogEntryCreatedAt
          )}`
        ) || undefined
      : undefined;

    let sentence: React.ReactNode | null = null;

    if (!type) {
      if (status === "SEND_FAILED" || status === "FAILED") {
        if (rUserName) {
          sentence = `Failed to send SOS message to ${rUserName} via ${channel || "channel"}${
            failureReason ? ` (${failureReason})` : ""
          }`;
        }
      } else if (status === "SEND_SUCCESS") {
        if (rUserName) {
          sentence = `SOS message sent to ${rUserName} via ${channel || "channel"}`;
        }
      }
    } else
      switch (type) {
        case "InitiatorNoResponseNotification": {
          if (status === "SEND_FAILED" || status === "FAILED") {
            sentence = `Failed to send SOS message to ${initiatorName || "initiator"} via ${channel || "channel"}${
              failureReason ? ` (${failureReason})` : ""
            }`;
          } else if (initiatorName) {
            sentence = `${initiatorName} notified that no one accepted the SOS after ${
              attempt ?? 0
            } follow-ups`;
          } else {
            sentence = `Initiator notified that no one accepted the SOS after ${
              attempt ?? 0
            } follow-ups`;
          }
          break;
        }
        case "BeforeAcknowledgementReminder": {
          if (status === "SEND_FAILED" || status === "FAILED") {
            sentence = `Failed to send SOS follow-up via ${channel || "channel"}${
              failureReason ? ` (${failureReason})` : ""
            }`;
          } else if (rUserName) {
            sentence = `Follow-up message sent to ${rUserName} via ${channel || "channel"} (Attempt ${
              attempt ?? 1
            })`;
          } else {
            sentence = `Follow-up message sent (Attempt ${attempt ?? 1})`;
          }
          break;
        }
        case "AfterAcknowledgementEscalation": {
          if (status === "SEND_FAILED" || status === "FAILED") {
            sentence = `Failed to send escalation message via ${channel || "channel"}${
              failureReason ? ` (${failureReason})` : ""
            }`;
          } else {
            sentence =
              "Message sent to additional responders due to no confirmation from the initiator or the first responder";
          }
          break;
        }
        default: {
          sentence = `${type}${channel ? ` via ${channel}` : ""}${
            rUserName ? ` (${rUserName})` : ""
          }`;
          break;
        }
      }

    if (!sentence) continue;
    events.push({
      time,
      sentence,
      sortKey: safeTimeSortKey(dateLike),
      dateLike,
      asUtc,
      seq: ++seq,
    });
  }

  const sorted = events
    .filter((e) => e.sentence)
    .sort((a, b) => b.sortKey - a.sortKey || (b.seq || 0) - (a.seq || 0));
  const triggerIdx = sorted.findIndex(
    (e) =>
      typeof e.sentence === "string" &&
      e.sentence.includes("triggered SOS request")
  );
  if (triggerIdx >= 0) {
    const [triggered] = sorted.splice(triggerIdx, 1);
    sorted.push(triggered);
  }
  return sorted;
}
