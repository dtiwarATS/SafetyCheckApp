import type { ReactNode } from "react";
import safetyCheckLogo from "../assets/safety-check-logo.png";
import "../emergency/sosChat.css";

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatTimeOnly(parsed: Date): string {
  let hours = parsed.getHours();
  const minutes = String(parsed.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

function localDateFromParts(
  year: number,
  month: number,
  day: number,
  hours: number,
  minutes: number,
  seconds: number,
): Date {
  return new Date(year, month - 1, day, hours, minutes, seconds, 0);
}

/**
 * Parse chat timestamps for display/ordering.
 * - ISO with Z/offset → absolute Instant (then format in local TZ)
 * - Naive SQL / API strings without offset → local wall-clock
 */
export function parseChatTimestamp(value?: string | null): Date | null {
  if (!value?.trim()) {
    return null;
  }

  const raw = value.trim();

  // ISO with Z or numeric offset → true Instant
  if (
    /^\d{4}-\d{2}-\d{2}T/.test(raw) &&
    /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  ) {
    const instant = new Date(raw);
    return Number.isNaN(instant.getTime()) ? null : instant;
  }

  // yyyy-MM-dd[ T]HH:mm[:ss[.fff]] (no offset) → local wall-clock
  const sqlMatch = raw.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/,
  );
  if (sqlMatch) {
    return localDateFromParts(
      Number(sqlMatch[1]),
      Number(sqlMatch[2]),
      Number(sqlMatch[3]),
      Number(sqlMatch[4]),
      Number(sqlMatch[5]),
      Number(sqlMatch[6] ?? "0"),
    );
  }

  // MM-dd-yyyy h:mm[:ss] AM/PM (desktop formatTimestamp / comment_date)
  const usMatch = raw.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i,
  );
  if (usMatch) {
    let hours = Number(usMatch[4]);
    const ampm = usMatch[7].toUpperCase();
    if (ampm === "PM" && hours < 12) {
      hours += 12;
    }
    if (ampm === "AM" && hours === 12) {
      hours = 0;
    }
    return localDateFromParts(
      Number(usMatch[3]),
      Number(usMatch[1]),
      Number(usMatch[2]),
      hours,
      Number(usMatch[5]),
      Number(usMatch[6] ?? "0"),
    );
  }

  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

/**
 * SQL `datetime` values often arrive as ISO with a trailing `Z` (mssql useUTC)
 * even though the wall-clock was stored without a real timezone. Strip `Z` so
 * chat shows that wall-clock in the user's local sense.
 */
export function normalizeAssistanceTimestamp(
  value?: string | null,
): string | null {
  if (!value?.trim()) {
    return null;
  }

  const raw = value.trim();
  const zMatch = raw.match(
    /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?Z$/i,
  );
  if (zMatch) {
    return zMatch[1];
  }

  return raw;
}

/** Epoch ms for ordering; 0 if unparseable. Applies assistance SQL-Z normalize. */
export function assistanceTimestampMs(value?: string | null): number {
  const normalized = normalizeAssistanceTimestamp(value);
  const parsed = parseChatTimestamp(normalized);
  return parsed ? parsed.getTime() : 0;
}

export function formatDisplayDate(value?: string | null): string {
  if (!value) {
    return "";
  }

  const parsed = parseChatTimestamp(value);
  if (!parsed) {
    return value;
  }

  if (isSameLocalDay(parsed, new Date())) {
    return formatTimeOnly(parsed);
  }

  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  const day = String(parsed.getDate()).padStart(2, "0");
  const year = parsed.getFullYear();
  return `${month}-${day}-${year} ${formatTimeOnly(parsed)}`;
}

/** Format an assistance/SQL timestamp for bubble meta (local wall-clock). */
export function formatAssistanceDisplayDate(value?: string | null): string {
  return formatDisplayDate(normalizeAssistanceTimestamp(value));
}

export function BotBubble({
  timestamp,
  children,
  /** When true, treat ISO-Z as SQL naive datetime (SOS assist fields). */
  assistanceTimestamp = false,
}: {
  timestamp?: string | null;
  children: ReactNode;
  assistanceTimestamp?: boolean;
}) {
  const display = assistanceTimestamp
    ? formatAssistanceDisplayDate(timestamp)
    : formatDisplayDate(timestamp);

  return (
    <div className="sos-chat-row bot">
      <div className="sos-chat-avatar" aria-hidden="true">
        <img src={safetyCheckLogo} alt="" />
      </div>
      <div>
        <div className="sos-chat-meta">
          Safety Check&nbsp;&nbsp;{display}
        </div>
        <div className="sos-chat-bubble bot">{children}</div>
      </div>
    </div>
  );
}

export function UserBubble({
  timestamp,
  children,
  assistanceTimestamp = false,
}: {
  timestamp?: string | null;
  children: ReactNode;
  assistanceTimestamp?: boolean;
}) {
  const display = assistanceTimestamp
    ? formatAssistanceDisplayDate(timestamp)
    : formatDisplayDate(timestamp);

  return (
    <div className="sos-chat-row user">
      <div className="sos-chat-col">
        <div className="sos-chat-meta user">{display}</div>
        <div className="sos-chat-bubble user">{children}</div>
      </div>
    </div>
  );
}

export function SendPlaneIcon() {
  return (
    <svg
      className="sos-chat-send-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M22 2L11 13" />
      <path d="M22 2L15 22L11 13L2 9L22 2Z" />
    </svg>
  );
}
