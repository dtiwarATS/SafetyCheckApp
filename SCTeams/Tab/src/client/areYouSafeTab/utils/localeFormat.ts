import type { Language } from "./translations";
import { defaultDatePickerStrings } from "@fluentui/react-datepicker-compat";

const RECURRENCE_DAY_REFERENCE: Record<string, Date> = {
  "7": new Date(2026, 0, 4),
  "1": new Date(2026, 0, 5),
  "2": new Date(2026, 0, 6),
  "3": new Date(2026, 0, 7),
  "4": new Date(2026, 0, 8),
  "5": new Date(2026, 0, 9),
  "6": new Date(2026, 0, 10),
};

export const RECURRENCE_DAY_ORDER = [7, 1, 2, 3, 4, 5, 6] as const;

export const RECURRENCE_DAY_TRANSLATION_KEYS: Record<string, string> = {
  "1": "monday",
  "2": "tuesday",
  "3": "wednesday",
  "4": "thursday",
  "5": "friday",
  "6": "saturday",
  "7": "sunday",
};

/**
 * Native numbering systems for locales that commonly keep Latin digits by default.
 * Keys are ISO 639-1 language prefixes.
 */
const NUMBERING_SYSTEM_BY_LANG: Record<string, string> = {
  ar: "arab",
  as: "beng",
  bn: "beng",
  gu: "gujr",
  hi: "deva",
  kn: "knda",
  kok: "deva", // Konkani
  gom: "deva", // Konkani (ISO 639-3 / translator code)
  mr: "deva",
  ne: "deva",
  or: "orya",
  pa: "guru",
  sa: "deva",
  sd: "arab",
  si: "sinh",
  ta: "tamldec",
  te: "telu",
  th: "thai",
  ur: "arabext",
  fa: "arabext",
  my: "mymr",
  km: "khmr",
  lo: "laoo",
  ml: "mlym",
};

const digitMapCache = new Map<string, string[] | null>();

/** Map any culture / short code to a BCP-47 locale for Intl. */
export function languageToLocale(language: Language): string {
  const normalized = String(language || "").trim();
  if (!normalized) return "en-US";

  const lower = normalized.toLowerCase();
  const shortMap: Record<string, string> = {
    en: "en-US",
    fr: "fr-FR",
    es: "es-ES",
    pt: "pt-BR",
    de: "de-DE",
    ko: "ko-KR",
  };
  if (shortMap[lower]) return shortMap[lower];

  // Pass through culture codes from SYS_LANGUAGE (e.g. "fr-fr", "zh-cn")
  return normalized;
}

/** Language prefix from a locale/culture (e.g. gu-IN → gu). */
export function localeLanguagePrefix(locale: string): string {
  return String(locale || "")
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
}

/** CLDR numbering system for a locale, if we force native digits. */
export function getNumberingSystemForLocale(locale: string): string | null {
  const prefix = localeLanguagePrefix(locale);
  return NUMBERING_SYSTEM_BY_LANG[prefix] || null;
}

/**
 * Locale tag with native numbering system (e.g. gu-IN-u-nu-gujr).
 * Falls back to the plain locale when no native system is configured.
 */
export function localeWithNativeDigits(locale: string): string {
  const base = String(locale || "").trim() || "en-US";
  const nu = getNumberingSystemForLocale(base);
  if (!nu) return base;
  // Avoid stacking -u-nu- if already present
  if (/-u-nu-/i.test(base)) return base;
  return `${base}-u-nu-${nu}`;
}

/** 0–9 mapped to native digits for the locale, or null when Latin. */
export function getNativeDigitMap(locale: string): string[] | null {
  const key = localeWithNativeDigits(locale).toLowerCase();
  if (digitMapCache.has(key)) return digitMapCache.get(key) ?? null;

  let map: string[] | null = null;
  try {
    const fmt = new Intl.NumberFormat(key, { useGrouping: false });
    const digits = Array.from({ length: 10 }, (_, i) => fmt.format(i));
    if (digits.join("") !== "0123456789") {
      map = digits;
    }
  } catch {
    map = null;
  }
  digitMapCache.set(key, map);
  return map;
}

/** Replace ASCII digits 0-9 with the locale’s native digits (no-op for Latin). */
export function localizeDigitsInText(
  text: string,
  localeOrLanguage: string,
): string {
  const value = String(text ?? "");
  if (!value) return value;
  const locale = languageToLocale(localeOrLanguage as Language);
  const map = getNativeDigitMap(locale);
  if (!map) return value;
  return value.replace(/[0-9]/g, (digit) => map[Number(digit)] ?? digit);
}

export function formatNumberForLocale(
  value: number,
  language: Language,
  options?: Intl.NumberFormatOptions,
): string {
  const locale = localeWithNativeDigits(languageToLocale(language));
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return String(value);
  }
}

function isKoreanLocale(language: Language): boolean {
  return languageToLocale(language).toLowerCase().startsWith("ko");
}

export function parseDisplayDate(
  value: Date | string | null | undefined,
): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const trimmed = value.trim();
  if (!trimmed) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const parsed = new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDateForDisplay(
  value: Date | string | null | undefined,
  language: Language,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = parseDisplayDate(value);
  if (!date) return typeof value === "string" ? value : "";

  return date.toLocaleDateString(
    localeWithNativeDigits(languageToLocale(language)),
    options ?? { year: "numeric", month: "short", day: "numeric" },
  );
}

export function formatDateLongForDisplay(
  value: Date | string | null | undefined,
  language: Language,
): string {
  return formatDateForDisplay(value, language, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Recurrence modal date fields: locale year-month-day (e.g. ko → 2026. 7. 2.) */
export function formatRecurrenceDateForDisplay(
  value: Date | string | null | undefined,
  language: Language,
): string {
  const date = parseDisplayDate(value);
  if (!date) return typeof value === "string" ? value : "";

  const locale = localeWithNativeDigits(languageToLocale(language));
  if (isKoreanLocale(language)) {
    return date.toLocaleDateString(locale, {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  }

  return date.toLocaleDateString(locale, {
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
}

export function toLocalDateFromStorage(
  value: string | null | undefined,
): Date | undefined {
  const parsed = parseDisplayDate(value);
  return parsed ?? undefined;
}

function buildIntlDateGridStrings(language: Language) {
  const locale = localeWithNativeDigits(languageToLocale(language));
  const months: string[] = [];
  const shortMonths: string[] = [];

  for (let month = 0; month < 12; month += 1) {
    const date = new Date(2026, month, 1);
    months.push(
      new Intl.DateTimeFormat(locale, { month: "long" }).format(date),
    );
    shortMonths.push(
      new Intl.DateTimeFormat(locale, { month: "short" }).format(date),
    );
  }

  const days: string[] = [];
  const shortDays: string[] = [];
  for (let day = 0; day < 7; day += 1) {
    const date = new Date(2026, 0, 4 + day);
    days.push(
      new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date),
    );
    shortDays.push(
      new Intl.DateTimeFormat(locale, { weekday: "narrow" }).format(date),
    );
  }

  return { months, shortMonths, days, shortDays };
}

export function getLocalizedDatePickerStrings(language: Language) {
  return {
    ...defaultDatePickerStrings,
    ...buildIntlDateGridStrings(language),
  };
}

export function getRecurrenceDayShortLabel(
  day: number,
  language: Language,
): string {
  const referenceDate = RECURRENCE_DAY_REFERENCE[String(day)];
  if (!referenceDate) return "";

  return new Intl.DateTimeFormat(
    localeWithNativeDigits(languageToLocale(language)),
    {
      weekday: "narrow",
    },
  ).format(referenceDate);
}

/** Date+time label with native digits for Weather/Travel cards. */
export function formatDateTimeForLocale(
  value: string | Date | null | undefined,
  localeOrLanguage: string,
): string {
  if (value == null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const locale = localeWithNativeDigits(
    languageToLocale(localeOrLanguage as Language),
  );
  try {
    return d.toLocaleString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
  } catch {
    return String(value);
  }
}

/**
 * Relative "Last Update" label from a past timestamp.
 * Examples: Just now, 1 minute ago, 5 minutes ago, 1 hour ago.
 */
export function formatRelativeTimeAgo(
  value: string | Date | null | undefined,
  now: Date | number = Date.now(),
): string {
  if (value == null || value === "") return "";
  const then = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(then.getTime())) return "";

  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const diffMs = Math.max(0, nowMs - then.getTime());
  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return "Just now";
  if (diffMinutes === 1) return "1 minute ago";
  if (diffMinutes < 60) return `${diffMinutes} minutes ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours === 1) return "1 hour ago";
  if (diffHours < 24) return `${diffHours} hours ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "1 day ago";
  return `${diffDays} days ago`;
}

export type SosDateTimeFormatOptions = {
  /** Date + time with numeric month (SOS grid "Initiated on" column). */
  variant?: "numeric" | "medium" | "dateOnly" | "timeOnly";
  timeZone?: string;
};

/**
 * Locale-aware date/time for SOS grids and history.
 * Uses the selected UI language (e.g. zh-cn → Chinese order/AM-PM, tr-tr → Turkish).
 */
export function formatSosDateTimeForLocale(
  value: Date | string | null | undefined,
  language: Language,
  opts?: SosDateTimeFormatOptions,
): string {
  if (value == null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) {
    return typeof value === "string" ? value : "";
  }

  const locale = localeWithNativeDigits(languageToLocale(language));
  const timeZone = opts?.timeZone;
  const variant = opts?.variant ?? "numeric";

  try {
    if (variant === "timeOnly") {
      return d.toLocaleTimeString(locale, {
        hour: "numeric",
        minute: "2-digit",
        ...(timeZone ? { timeZone } : {}),
      });
    }
    if (variant === "dateOnly") {
      return d.toLocaleDateString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
        ...(timeZone ? { timeZone } : {}),
      });
    }
    if (variant === "medium") {
      return d.toLocaleString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        ...(timeZone ? { timeZone } : {}),
      });
    }
    // numeric — matches unified medium date shape with time across cards/reports/SOS
    return d.toLocaleString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
    });
  } catch {
    return String(value);
  }
}

export function formatActiveTimeRangeForLocale(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
  localeOrLanguage: string,
): string {
  if (!start && !end) return "-";
  if (start && end) {
    return `${formatDateTimeForLocale(start, localeOrLanguage)} – ${formatDateTimeForLocale(end, localeOrLanguage)}`;
  }
  return start
    ? formatDateTimeForLocale(start, localeOrLanguage) || "-"
    : formatDateTimeForLocale(end, localeOrLanguage) || "-";
}
