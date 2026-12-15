/**
 * Travel-only mapper: State Dept + FEMA IPAWS → UnifiedAlertCardModel.
 * Does not import Weather alert types or mappers.
 */
import type { TravelAdvisory } from "../service/travelAdvisoryService";
import {
  formatActiveTimeRangeForLocale,
  formatDateForDisplay,
  formatDateTimeForLocale,
} from "./localeFormat";
import type { Language } from "./translations";

export type UnifiedAlertCardModel = {
  key: string;
  title: string;
  statusBadge: string;
  dateLabel: string;
  locationLabel: string;
  /** Optional map pin coords from the matching selected location. */
  latitude?: number | null;
  longitude?: number | null;
  category: string;
  level: string;
  source: string;
  sourceUrl?: string | null;
  sourceUrlLabel: string;
  summary: string;
  additionalInformation: string;
  levelNumber: number;
  isIpaws: boolean;
  raw: TravelAdvisory;
};

type IpawsPrimary = {
  status?: string | null;
  msgType?: string | null;
  title?: string;
  event?: string;
  severity?: string;
  responseType?: string;
  category?: string;
  summary?: string;
  description?: string;
  instruction?: string;
  link?: string | null;
  web?: string | null;
  pubDate?: string | null;
  sent?: string | null;
  onset?: string | null;
  effective?: string | null;
  expires?: string | null;
  source?: string | null;
  senderName?: string | null;
  areas?: Array<{ areaDesc?: string }>;
};

function isUsCountryCode(code: string | undefined): boolean {
  const c = String(code || "")
    .trim()
    .toUpperCase();
  return c === "US" || c === "USA" || c === "UNITED STATES";
}

function parseLocationKey(locationKey: string | null | undefined): {
  countryCode: string;
  cityName: string;
  state: string;
} {
  const parts = String(locationKey || "").split("|");
  return {
    countryCode: (parts[0] || "").trim().toUpperCase(),
    cityName: (parts[1] || "").trim(),
    state: (parts[2] || "").trim(),
  };
}

function parseApiResponseJson(raw: string | null | undefined): unknown {
  if (!raw || typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function getIpawsPrimary(adv: TravelAdvisory): IpawsPrimary | null {
  const parsed = parseApiResponseJson(adv.ApiResponseJson ?? null);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed[0] as IpawsPrimary;
  }
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return parsed as IpawsPrimary;
  }
  return null;
}

export function isIpawsAdvisory(adv: TravelAdvisory): boolean {
  const loc = parseLocationKey(adv.LocationKey);
  if (isUsCountryCode(loc.countryCode) && loc.cityName) return true;
  const primary = getIpawsPrimary(adv);
  if (!primary) return false;
  // IPAWS payloads typically have severity/event/areas; State Dept does not.
  return Boolean(
    primary.severity ||
      primary.event ||
      primary.responseType ||
      (Array.isArray(primary.areas) && primary.areas.length > 0),
  );
}

export function getLevelNumber(advisory: TravelAdvisory): number {
  if (advisory.levelNumber != null) return advisory.levelNumber;
  const match = (advisory.level || "").match(/\d+/);
  return match ? parseInt(match[0], 10) : 1;
}

function formatDateLabel(
  value: string | Date | null | undefined,
  localeOrLanguage?: string,
): string {
  if (value == null || value === "") return "";
  if (localeOrLanguage) {
    return formatDateForDisplay(value, localeOrLanguage as Language, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTimeLabel(
  value: string | Date | null | undefined,
  localeOrLanguage?: string,
): string {
  if (value == null || value === "") return "";
  if (!localeOrLanguage) {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
  }
  return formatDateTimeForLocale(value, localeOrLanguage);
}

function formatDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
  localeOrLanguage?: string,
): string {
  if (localeOrLanguage) {
    return formatActiveTimeRangeForLocale(start, end, localeOrLanguage);
  }
  const startLabel = formatDateTimeLabel(start);
  const endLabel = formatDateTimeLabel(end);
  if (startLabel && endLabel) return `${startLabel} – ${endLabel}`;
  return startLabel || endLabel || "";
}

/** Normalize API description/summary: treat null, empty, and placeholder as unavailable. */
function normalizeDescriptionField(
  value: string | null | undefined,
): string {
  const v = String(value ?? "").trim();
  if (!v || v === "No summary available" || v === "-" || v === "—") {
    return "";
  }
  return v;
}

const regionDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });

function looksLikeIsoCountryCode(value: string): boolean {
  return /^[A-Za-z]{2,3}$/.test(String(value || "").trim());
}

/**
 * Prefer a real country name over ISO codes (e.g. JP → Japan).
 * Title is authoritative for State Dept cards ("United Kingdom - Level 2: ...")
 * so we prefer it over a mismatched lookup name (e.g. stale FIPS GB = Gabon).
 */
function resolveCountryDisplayName(adv: TravelAdvisory): string {
  const code = String(adv.countryCode || "").trim().toUpperCase();
  const country = String(adv.country || "").trim();

  if (isUsCountryCode(code) || isUsCountryCode(country)) {
    return "United States";
  }

  // Title often starts with "Japan - Level 1: ..."
  const title = String(adv.title || "").trim();
  const titleCountry = title.split(/\s+-\s+/)[0]?.trim() || "";
  if (titleCountry && !looksLikeIsoCountryCode(titleCountry)) {
    return titleCountry;
  }

  if (code) {
    try {
      const name = regionDisplayNames.of(code);
      if (name && name !== code) return name;
    } catch {
      /* ignore invalid region codes */
    }
  }

  // Real name when present and not just the ISO code
  if (
    country &&
    !looksLikeIsoCountryCode(country) &&
    country.toUpperCase() !== code
  ) {
    return country;
  }

  return country || code || "-";
}

function buildStateDeptLocation(adv: TravelAdvisory): string {
  return resolveCountryDisplayName(adv);
}

/** US IPAWS pin: match saved-location chips — City, State, Country. */
function buildIpawsLocation(
  adv: TravelAdvisory,
  primary: IpawsPrimary | null,
): string {
  const loc = parseLocationKey(adv.LocationKey);
  const city =
    loc.cityName ||
    (primary?.areas?.[0]?.areaDesc
      ? String(primary.areas[0].areaDesc).split(",")[0].trim()
      : "");
  const country = "United States";
  if (!city) return country;
  return [city, loc.state, country].filter(Boolean).join(", ");
}

function resolveIpawsSource(primary: IpawsPrimary | null, adv: TravelAdvisory): string {
  const sender =
    String(primary?.senderName || primary?.source || adv.source || "").trim();
  if (sender) {
    const lower = sender.toLowerCase();
    if (
      lower.includes("national weather") ||
      lower.includes("nws") ||
      lower.includes("ipaws") ||
      lower.includes("fema")
    ) {
      return sender;
    }
    return sender;
  }
  return "FEMA IPAWS / National Weather Service";
}

function mapStateDept(
  adv: TravelAdvisory,
  key: string,
  localeOrLanguage?: string,
): UnifiedAlertCardModel {
  const levelNum = getLevelNumber(adv);
  const levelLabel =
    String(adv.level || "").trim() || `Level ${levelNum}`;
  const dateLabel =
    formatDateLabel(adv.lastUpdated, localeOrLanguage) ||
    formatDateLabel(adv.pubDate, localeOrLanguage) ||
    "";
  // Body uses advisory summary; Additional Information uses API description.
  const summary = normalizeDescriptionField(adv.summary);
  const additional = normalizeDescriptionField(adv.description);

  return {
    key,
    title:
      adv.title?.trim() ||
      (adv.country ? `${adv.country} - Travel Advisory` : "Travel Advisory"),
    statusBadge: levelLabel,
    dateLabel,
    locationLabel: buildStateDeptLocation(adv),
    category: "Travel Advisory",
    level: levelLabel,
    source: "U.S. Department of State",
    sourceUrl: adv.link || null,
    sourceUrlLabel: "",
    summary,
    additionalInformation: additional,
    levelNumber: levelNum,
    isIpaws: false,
    raw: adv,
  };
}

function mapIpaws(
  adv: TravelAdvisory,
  key: string,
  localeOrLanguage?: string,
): UnifiedAlertCardModel {
  const primary = getIpawsPrimary(adv);
  const levelNum = getLevelNumber(adv);
  const severity =
    String(primary?.severity || adv.severity || "").trim() ||
    String(adv.level || "")
      .replace(/^Severity:\s*/i, "")
      .trim();
  const responseType = String(
    primary?.responseType || adv.responseType || "",
  ).trim();
  const statusBadge = responseType || severity || adv.level || "Alert";
  const levelLabel = severity || adv.level || `Level ${levelNum}`;
  const category =
    String(primary?.category || adv.category || primary?.event || "").trim() ||
    "IPAWS Alert";
  const effective =
    primary?.onset ||
    primary?.effective ||
    primary?.pubDate ||
    primary?.sent ||
    adv.pubDate ||
    null;
  const expires = primary?.expires || adv.expires || null;
  const dateLabel = formatDateRange(effective, expires, localeOrLanguage);
  // IPAWS Summary → CAP description field from API response.
  const summary = normalizeDescriptionField(
    primary?.description ||
      adv.description ||
      primary?.summary ||
      adv.summary,
  );
  const instruction = normalizeDescriptionField(
    primary?.instruction || adv.instruction,
  );
  // Prefer dedicated instruction; avoid duplicating the description when absent.
  let additional = instruction;
  if (!additional) {
    const fallback = normalizeDescriptionField(adv.description);
    if (fallback && fallback !== summary) {
      additional = fallback;
    }
  }
  const sourceUrl =
    primary?.link || primary?.web || adv.link || null;

  return {
    key,
    title:
      String(primary?.title || adv.title || primary?.event || "").trim() ||
      "IPAWS Alert",
    statusBadge,
    dateLabel,
    locationLabel: buildIpawsLocation(adv, primary),
    category,
    level: levelLabel,
    source: resolveIpawsSource(primary, adv),
    sourceUrl,
    sourceUrlLabel: "",
    summary,
    additionalInformation: additional,
    levelNumber: levelNum,
    isIpaws: true,
    raw: adv,
  };
}

const IPAWS_TEST_MESSAGE_RE =
  /\btest\s+message\b|\brequired\s+(weekly|monthly)\s+test\b|\bthis\s+is\s+(only\s+)?a\s+test\b|\bexercise\s+message\b/i;

function isIpawsPrimaryInactiveOrTest(
  primary: IpawsPrimary | null,
  nowMs: number,
): boolean {
  if (!primary) return false;
  const status = String(primary.status || "")
    .trim()
    .toLowerCase();
  if (status && status !== "actual") return true;
  const msgType = String(primary.msgType || "")
    .trim()
    .toLowerCase();
  if (msgType === "cancel" || msgType === "error") return true;
  const text = `${primary.title || ""} ${primary.event || ""} ${primary.summary || ""}`;
  if (IPAWS_TEST_MESSAGE_RE.test(text)) return true;
  if (primary.expires) {
    const expMs = Date.parse(String(primary.expires));
    if (Number.isFinite(expMs) && expMs <= nowMs) return true;
  }
  return false;
}

/**
 * True when a Travel Advisory record is real (not a CAP Test/Exercise/Cancel alert)
 * and not expired.
 */
export function isTravelAdvisoryActiveAndReal(
  adv: TravelAdvisory,
  nowMs = Date.now(),
): boolean {
  if (!adv) return false;
  const titleText = String(adv.title || "");
  if (IPAWS_TEST_MESSAGE_RE.test(titleText)) return false;

  if (isIpawsAdvisory(adv)) {
    const parsed = parseApiResponseJson(adv.ApiResponseJson ?? null);
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return false;
      const hasActiveReal = parsed.some(
        (item) => !isIpawsPrimaryInactiveOrTest(item as IpawsPrimary, nowMs),
      );
      if (!hasActiveReal) return false;
    } else if (parsed && typeof parsed === "object") {
      if (isIpawsPrimaryInactiveOrTest(parsed as IpawsPrimary, nowMs)) {
        return false;
      }
    }
  }

  if (adv.expires) {
    const expMs = Date.parse(String(adv.expires));
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

export function getAdvisoryCardKey(adv: TravelAdvisory): string {
  if (adv.LocationKey) return String(adv.LocationKey);
  return `${adv.countryCode}|${adv.pubDate || adv.title || adv.id || ""}`;
}

export function mapTravelAdvisoryToCardModel(
  adv: TravelAdvisory,
  localeOrLanguage?: string,
): UnifiedAlertCardModel {
  const key = getAdvisoryCardKey(adv);
  if (isIpawsAdvisory(adv)) {
    return mapIpaws(adv, key, localeOrLanguage);
  }
  return mapStateDept(adv, key, localeOrLanguage);
}

export function getStatusPillColors(levelNumber: number): {
  pillBg: string;
  pillText: string;
} {
  switch (levelNumber) {
    case 1:
      return { pillBg: "#dff6dd", pillText: "#107c10" };
    case 2:
      return { pillBg: "#fff4ce", pillText: "#8a6116" };
    case 3:
      return { pillBg: "#fde7e9", pillText: "#a4262c" };
    case 4:
      return { pillBg: "#fde7e9", pillText: "#5c0011" };
    default:
      return { pillBg: "#edebe9", pillText: "#323130" };
  }
}
