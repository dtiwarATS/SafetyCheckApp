/**
 * Client service for Travel Advisory API (same-origin: /advisories, /countries).
 */

const getBaseUrl = (): string => {
  if (typeof window === "undefined") return "";
  return window.location.origin;
};

export interface TravelCountry {
  id?: string;
  name: string;
  code: string;
  level: string;
  continent?: string;
  latitude?: number;
  longitude?: number;
}

export type CountryItem = TravelCountry;

/** Fallback when API does not return continent. ISO 2-letter code -> continent. */
export const COUNTRY_CODE_TO_CONTINENT: Record<string, string> = {
  AF: "Asia",
  AL: "Europe",
  DZ: "Africa",
  AD: "Europe",
  AO: "Africa",
  AG: "North America",
  AR: "South America",
  AM: "Asia",
  AU: "Oceania",
  AT: "Europe",
  AZ: "Asia",
  BS: "North America",
  BH: "Asia",
  BD: "Asia",
  BB: "North America",
  BY: "Europe",
  BE: "Europe",
  BZ: "North America",
  BJ: "Africa",
  BT: "Asia",
  BO: "South America",
  BA: "Europe",
  BW: "Africa",
  BR: "South America",
  BN: "Asia",
  BG: "Europe",
  BF: "Africa",
  BI: "Africa",
  KH: "Asia",
  CM: "Africa",
  CA: "North America",
  CV: "Africa",
  CF: "Africa",
  TD: "Africa",
  CL: "South America",
  CN: "Asia",
  CO: "South America",
  KM: "Africa",
  CG: "Africa",
  CD: "Africa",
  CR: "North America",
  CI: "Africa",
  HR: "Europe",
  CU: "North America",
  CY: "Asia",
  CZ: "Europe",
  DK: "Europe",
  DJ: "Africa",
  DO: "North America",
  EC: "South America",
  EG: "Africa",
  SV: "North America",
  GQ: "Africa",
  ER: "Africa",
  EE: "Europe",
  ET: "Africa",
  FJ: "Oceania",
  FI: "Europe",
  FR: "Europe",
  GA: "Africa",
  GM: "Africa",
  GE: "Asia",
  DE: "Europe",
  GH: "Africa",
  GR: "Europe",
  GT: "North America",
  GN: "Africa",
  GW: "Africa",
  GY: "South America",
  HT: "North America",
  HN: "North America",
  HU: "Europe",
  IS: "Europe",
  IN: "Asia",
  ID: "Asia",
  IR: "Asia",
  IQ: "Asia",
  IE: "Europe",
  IL: "Asia",
  IT: "Europe",
  JM: "North America",
  JP: "Asia",
  JO: "Asia",
  KZ: "Asia",
  KE: "Africa",
  KI: "Oceania",
  KP: "Asia",
  KR: "Asia",
  KW: "Asia",
  KG: "Asia",
  LA: "Asia",
  LV: "Europe",
  LB: "Asia",
  LS: "Africa",
  LR: "Africa",
  LY: "Africa",
  LI: "Europe",
  LT: "Europe",
  LU: "Europe",
  MK: "Europe",
  MG: "Africa",
  MW: "Africa",
  MY: "Asia",
  MV: "Asia",
  ML: "Africa",
  MT: "Europe",
  MH: "Oceania",
  MR: "Africa",
  MU: "Africa",
  MX: "North America",
  FM: "Oceania",
  MD: "Europe",
  MC: "Europe",
  MN: "Asia",
  ME: "Europe",
  MA: "Africa",
  MZ: "Africa",
  MM: "Asia",
  NA: "Africa",
  NR: "Oceania",
  NP: "Asia",
  NL: "Europe",
  NZ: "Oceania",
  NI: "North America",
  NE: "Africa",
  NG: "Africa",
  NO: "Europe",
  OM: "Asia",
  PK: "Asia",
  PW: "Oceania",
  PA: "North America",
  PG: "Oceania",
  PY: "South America",
  PE: "South America",
  PH: "Asia",
  PL: "Europe",
  PT: "Europe",
  QA: "Asia",
  RO: "Europe",
  RU: "Europe",
  RW: "Africa",
  KN: "North America",
  LC: "North America",
  VC: "North America",
  WS: "Oceania",
  SM: "Europe",
  ST: "Africa",
  SA: "Asia",
  SN: "Africa",
  RS: "Europe",
  SC: "Africa",
  SL: "Africa",
  SG: "Asia",
  SK: "Europe",
  SI: "Europe",
  SB: "Oceania",
  SO: "Africa",
  ZA: "Africa",
  SS: "Africa",
  ES: "Europe",
  LK: "Asia",
  SD: "Africa",
  SR: "South America",
  SE: "Europe",
  CH: "Europe",
  SY: "Asia",
  TW: "Asia",
  TJ: "Asia",
  TZ: "Africa",
  TH: "Asia",
  TL: "Asia",
  TG: "Africa",
  TO: "Oceania",
  TT: "North America",
  TN: "Africa",
  TR: "Asia",
  TM: "Asia",
  TV: "Oceania",
  UG: "Africa",
  UA: "Europe",
  AE: "Asia",
  GB: "Europe",
  US: "North America",
  UY: "South America",
  UZ: "Asia",
  VU: "Oceania",
  VA: "Europe",
  VE: "South America",
  VN: "Asia",
  YE: "Asia",
  ZM: "Africa",
  ZW: "Africa",
  GL: "North America",
  XK: "Europe",
  AL: "Europe",
};

export interface TravelAdvisory {
  id?: string;
  country: string;
  countryCode: string;
  level: string;
  levelNumber?: number;
  title?: string;
  summary?: string;
  restrictions?: string[];
  recommendations?: string[];
  link?: string;
  pubDate?: string;
  lastUpdated?: string | Date;
  /** Cron / sync write time from AdvisoryDetail.SyncedAtUtc */
  syncedAt?: string | Date;
  description?: string;
  LocationKey?: string | null;
  /** Raw IPAWS/State feed payload JSON when persisted from server. */
  ApiResponseJson?: string | null;
  source?: string | null;
  expires?: string | null;
  category?: string | null;
  instruction?: string | null;
  responseType?: string | null;
  severity?: string | null;
}

/** Parse AdvisoryDetail.SyncedAtUtc (stored UTC) into a Date. */
export function parseSyncedAtUtc(
  value: string | Date | null | undefined,
): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const raw = String(value).trim();
  if (!raw) return null;
  // SQL-style "YYYY-MM-DD HH:mm:ss[.mmm]" without zone → treat as UTC
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(raw) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
    const d = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Latest SyncedAtUtc across advisory detail rows (cron last refresh). */
export function getLatestSyncedAt(
  items:
    | Array<{
        syncedAt?: string | Date | null;
        SyncedAtUtc?: string | Date | null;
      } | null | undefined>
    | null
    | undefined,
  explicitLastSyncedAt?: string | Date | null,
): Date | null {
  const fromExplicit = parseSyncedAtUtc(explicitLastSyncedAt);
  let maxMs = fromExplicit ? fromExplicit.getTime() : 0;
  for (const item of items || []) {
    const d = parseSyncedAtUtc(item?.syncedAt ?? item?.SyncedAtUtc);
    if (!d) continue;
    const ms = d.getTime();
    if (ms > maxMs) maxMs = ms;
  }
  return maxMs > 0 ? new Date(maxMs) : null;
}

export interface CountriesResponse {
  success: boolean;
  data: { countries: TravelCountry[] };
}

export interface AdvisoriesResponse {
  data: TravelAdvisory[];
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export async function getCountries(): Promise<TravelCountry[]> {
  const base = getBaseUrl();
  const res = await fetch(`${base}/countries`);
  if (!res.ok) {
    throw new Error(`Failed to fetch countries: ${res.status}`);
  }
  const json: CountriesResponse = await res.json();
  if (!json.data?.countries) {
    return [];
  }
  return json.data.countries;
}

export async function getAdvisories(options?: {
  countryCode?: string;
  country?: string;
  /** Comma-separated country codes for server-side filtering (e.g. "US,CA,GB") */
  countryCodes?: string;
  limit?: number;
  offset?: number;
  sortBy?: string;
  sortOrder?: string;
}): Promise<AdvisoriesResponse> {
  const base = getBaseUrl();
  const params = new URLSearchParams();
  if (options?.countryCode) params.set("countryCode", options.countryCode);
  if (options?.country) params.set("country", options.country);
  if (options?.countryCodes) params.set("countryCodes", options.countryCodes);
  if (options?.limit != null) params.set("limit", String(options.limit));
  if (options?.offset != null) params.set("offset", String(options.offset));
  if (options?.sortBy) params.set("sortBy", options.sortBy);
  if (options?.sortOrder) params.set("sortOrder", options.sortOrder);

  const qs = params.toString();

  const requestOptions = {
    method: "GET",
    redirect: "follow",
  };

  const res = await fetch(`${base}/advisories/${options?.countryCode}`);

  // const url = `${base}/advisories${qs ? `?${qs}` : ""}`;
  // const res = await fetch(url);
  // if (!res.ok) {
  //   throw new Error(`Failed to fetch advisories: ${res.status}`);
  // }
  const json = await res.json();
  return {
    data: json.data ?? [],
    pagination: json.pagination,
  };
}
