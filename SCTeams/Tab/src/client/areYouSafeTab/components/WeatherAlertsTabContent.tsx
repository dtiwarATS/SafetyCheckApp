/**
 * Weather Alerts tab content: severe weather alerts for selected countries/cities.
 * Location search uses INTEGRATION_CONFIGURE.location.source
 * (all | office365 | manual) via team location-source cache.
 */
import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  tokens,
  Button,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Spinner,
  Text,
  Input,
  Toaster,
  Toast,
  ToastTitle,
  useId,
  useToastController,
} from "@fluentui/react-components";
import {
  Add20Filled,
  CalendarLtr20Regular,
  Checkmark20Regular,
  ChevronDown24Regular,
  ChevronUp24Regular,
  Delete24Regular,
  ArrowCollapseAll24Regular,
  ArrowExpandAll24Regular,
  Info16Regular,
  Search24Regular,
  Location20Regular,
  Location24Regular,
  Dismiss20Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import { useAppContext } from "../context/AppContext";
import { useIsSubscriptionOrTrialExpired } from "../hooks/useIsSubscriptionOrTrialExpired";
import {
  saveTravelAdvisorySelection,
  getTravelAdvisoryByTeam,
  getWeatherAlertLocations,
  deleteAdvisoryAlert,
  getDismissedAdvisoryAlerts,
  type WeatherAlertLocationCountry,
  type WeatherAlertLocationCity,
} from "../service/botService";
import {
  getWeatherAlerts,
  type WeatherAlertResult,
  type WeatherAlertArea,
} from "../service/weatherAlertService";
import { getLatestSyncedAt } from "../service/travelAdvisoryService";
import {
  coordKey,
  filterAlertsBySelectedCities,
  locationSelectionKey,
  normalizeCoordKey,
  type WeatherLocationSelection,
} from "../utils/weatherAlertFilter";
import { buildGoogleMapsUrl } from "../utils/mapsUrl";
import { languageToLocale, formatActiveTimeRangeForLocale, formatRelativeTimeAgo } from "../utils/localeFormat";
import { useRelativeTimeTick } from "../utils/useRelativeTimeTick";
import {
  extractWeatherAlertTexts,
  getUserTranslatorTarget,
  getCachedWeatherAlertTranslation,
  isUiLanguageEnglish,
  translateWeatherAlertContent,
  clearWeatherAlertTranslationCaches,
  type WeatherAlertDisplayContent,
  type WeatherAlertTranslatedContent,
} from "../utils/weatherAlertTranslation";
import {
  getIntegrationConfigureFromBotUserInfo,
  seedTenantLocationSourceFromIntegrationConfig,
  resolveWeatherLocationApiSource,
  LOCATION_SOURCE_UPDATED_EVENT,
  MANUAL_LOCATIONS_UPDATED_EVENT,
  type WeatherLocationApiSource,
  type LocationSource,
} from "../utils/locationCache";
import { PILL_STYLES } from "./pillStyles";

const VISIBLE_CHIPS_COLLAPSED = 5;

function isLocationAvailable(
  item: { available?: boolean } | null | undefined,
): boolean {
  return item?.available !== false;
}

function formatCityLocationLabel(c: WeatherAlertLocationCity): string {
  const cityPart = c.state ? `${c.cityName} (${c.state})` : c.cityName;
  return `${cityPart} - ${c.countryName}`;
}

function shortenCountryName(country: string): string {
  const trimmed = String(country || "").trim();
  const lower = trimmed.toLowerCase();
  if (lower === "united states" || lower === "united states of america") {
    return "USA";
  }
  if (lower === "united kingdom" || lower === "great britain") {
    return "UK";
  }
  return trimmed;
}

/** Chip label: City, State, Country (e.g. Dallas, Texas, USA) */
function formatLocationSelectionLabel(loc: WeatherLocationSelection): string {
  const country = shortenCountryName(loc.countryName || loc.countryCode || "");
  return [loc.cityName, loc.state, country].filter(Boolean).join(", ");
}

/** Left accent bar — matches Create Safety Check primary (#5b5fc7). */
const WEATHER_ALERT_BORDER_COLOR = "#5b5fc7";

function localizeKnownWeatherLevel(
  level: string,
  t?: (key: string) => string,
): string {
  const normalized = level.trim().toLowerCase();
  const keyByLevel: Record<string, { key: string; fallback: string }> = {
    extreme: { key: "weatherLevelExtreme", fallback: "Extreme" },
    severe: { key: "weatherLevelSevere", fallback: "Severe" },
    moderate: { key: "weatherLevelModerate", fallback: "Moderate" },
    minor: { key: "weatherLevelMinor", fallback: "Minor" },
  };
  const mapped = keyByLevel[normalized];
  if (!mapped) return level;
  // t() returns the key itself when missing from the dictionary — don't show that.
  const translated = t?.(mapped.key);
  if (translated && translated.trim() && translated !== mapped.key) {
    return translated;
  }
  return mapped.fallback;
}

function getWeatherLevelDisplay(
  result: WeatherAlertResult,
  t?: (key: string) => string,
): string {
  const level = String(result.level || "").trim();
  if (level && level !== "-") return localizeKnownWeatherLevel(level, t);

  const priority =
    typeof result.priority === "number" && !Number.isNaN(result.priority)
      ? result.priority
      : null;
  if (priority != null) {
    if (priority >= 70) return localizeKnownWeatherLevel("Extreme", t);
    if (priority >= 50) return localizeKnownWeatherLevel("Severe", t);
    if (priority >= 30) return localizeKnownWeatherLevel("Moderate", t);
    if (priority >= 15) return localizeKnownWeatherLevel("Minor", t);
  }

  return "-";
}

function getStatusPillColors(status: string): {
  pillBg: string;
  pillText: string;
} {
  const s = String(status || "").toLowerCase();
  if (/new|extend|update/.test(s)) {
    return { pillBg: "#fde7e9", pillText: "#a4262c" };
  }
  if (/continue/.test(s)) {
    return { pillBg: "#fff4ce", pillText: "#8a6116" };
  }
  return { pillBg: tokens.colorNeutralBackground3, pillText: tokens.colorNeutralForeground1 };
}

function formatCitySearchResultSuffix(c: WeatherAlertLocationCity): string {
  return [c.state, c.countryName].filter(Boolean).join(", ");
}

function formatCitySearchUnavailableLabel(
  c: WeatherAlertLocationCity,
  notAvailableText: string,
): string {
  const location = [c.cityName, c.state, c.countryName]
    .filter(Boolean)
    .join(", ");
  return `${location} (${notAvailableText})`;
}

function cityOptionValue(c: WeatherAlertLocationCity): string {
  return locationSelectionKey(c);
}

function cityToLocationSelection(
  c: WeatherAlertLocationCity,
): WeatherLocationSelection {
  return {
    countryCode: String(c.countryCode).toUpperCase(),
    countryName: c.countryName,
    cityName: c.cityName,
    state: c.state,
    latitude: c.latitude,
    longitude: c.longitude,
  };
}

const CITY_SEARCH_MIN_CHARS = 3;
const CITY_SEARCH_MAX_RESULTS = 100;
/** Countries with more than this many cities require 3+ character search. */
const CITY_SEARCH_THRESHOLD = 20;

const regionDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });

function getCountryDisplayName(
  countryCode: string | undefined,
  nameByCode: Map<string, string>,
): string {
  if (!countryCode) return "-";
  const code = String(countryCode).trim().toUpperCase();
  const fromCatalog = nameByCode.get(code);
  if (fromCatalog) return fromCatalog;
  try {
    const name = regionDisplayNames.of(code);
    if (name && name !== code) return name;
  } catch {
    /* ignore invalid region codes */
  }
  return countryCode;
}

/** Flatten result + area into a display card item */
interface WeatherCardItem {
  result: WeatherAlertResult;
  area: WeatherAlertArea;
  key: string;
}

function parseQueryCoord(
  raw: string,
): { latitude: number; longitude: number } | null {
  const parts = String(raw || "")
    .split(",")
    .map((p) => p.trim());
  if (parts.length !== 2) return null;
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    return null;
  }
  return { latitude: lat, longitude: lon };
}

/** Prefer matching selected city lat/lon + place label, then alert queryCoords. */
function resolveWeatherCardMapsCoords(
  card: WeatherCardItem,
  selectedLocations: WeatherLocationSelection[],
): {
  latitude?: number | null;
  longitude?: number | null;
  placeQuery?: string | null;
} {
  const locationKeys = Array.isArray(card.result.locationKeys)
    ? card.result.locationKeys
    : [];
  if (locationKeys.length > 0 && selectedLocations.length > 0) {
    const byKey = new Map(
      selectedLocations.map((loc) => [locationSelectionKey(loc), loc]),
    );
    for (const key of locationKeys) {
      const loc = byKey.get(String(key));
      if (!loc) continue;
      const lat =
        loc.latitude != null && !Number.isNaN(Number(loc.latitude))
          ? Number(loc.latitude)
          : NaN;
      const lon =
        loc.longitude != null && !Number.isNaN(Number(loc.longitude))
          ? Number(loc.longitude)
          : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          latitude: lat,
          longitude: lon,
          placeQuery: formatLocationSelectionLabel(loc),
        };
      }
    }
  }

  const queryCoords = Array.isArray(card.result.queryCoords)
    ? card.result.queryCoords
    : [];
  for (const qc of queryCoords) {
    const parsed = parseQueryCoord(String(qc));
    if (parsed) return parsed;
  }

  return {};
}

function flattenToCards(results: WeatherAlertResult[]): WeatherCardItem[] {
  const cards: WeatherCardItem[] = [];
  for (const r of results) {
    const areas = r.alertAreas || [];
    if (areas.length === 0) {
      cards.push({
        result: r,
        area: { name: "-" },
        key: `${r.alertId}-0`,
      });
    } else {
      areas.forEach((area, i) => {
        cards.push({
          result: r,
          area,
          key: `${r.alertId}-${i}-${area.name}`,
        });
      });
    }
  }
  return cards;
}

function formatActiveTimeForLocale(
  start: string | undefined,
  end: string | undefined,
  locale: string,
): string {
  return formatActiveTimeRangeForLocale(start, end, locale);
}

function displayOrDash(value: string | undefined | null): string {
  const trimmed = String(value || "").trim();
  return !trimmed || trimmed === "-" ? "-" : trimmed;
}

function stripLabelColon(label: string): string {
  return label.replace(/:$/, "").trim();
}

function getCountryWithCode(
  countryCode: string | undefined,
  nameByCode: Map<string, string>,
): string {
  if (!countryCode) return "-";
  const code = String(countryCode).trim().toUpperCase();
  const name = getCountryDisplayName(countryCode, nameByCode);
  if (name && name !== code) return `${name} (${code})`;
  return code;
}

const WEATHER_DETAILS_SECTION_LABEL_STYLE: React.CSSProperties = {
  display: "block",
  color: tokens.colorNeutralForeground2,
  marginBottom: 6,
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.4px",
  textTransform: "uppercase",
};

const WEATHER_DETAILS_META_LABEL_STYLE: React.CSSProperties = {
  display: "block",
  color: tokens.colorNeutralForeground2,
  marginBottom: 6,
  fontSize: 12,
  fontWeight: 400,
};

const WEATHER_DETAILS_DIVIDER_STYLE: React.CSSProperties = {
  borderTop: "1px solid #e5e5e5",
  margin: "20px 0",
};

function normalizeWeatherAlertResult(alert: unknown): WeatherAlertResult | null {
  if (!alert || typeof alert !== "object") return null;
  const a = alert as Record<string, unknown>;
  if (a.alertId == null && !a.countryCode) return null;
  return {
    ...(alert as WeatherAlertResult),
    category:
      a.category != null ? String(a.category).trim() : "",
    level: a.level != null ? String(a.level).trim() : "",
  };
}

function parseStoredWeatherAlerts(advisories: unknown): WeatherAlertResult[] {
  const byAlertId = new Map<number, WeatherAlertResult>();
  if (!Array.isArray(advisories)) return [];
  for (const row of advisories) {
    const r = row as { ApiResponseJson?: string; LocationKey?: string | null };
    const locationKey =
      r?.LocationKey != null && String(r.LocationKey).trim() !== ""
        ? String(r.LocationKey)
        : null;
    try {
      const parsed = JSON.parse(r?.ApiResponseJson || "[]");
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const alert of items) {
        const normalized = normalizeWeatherAlertResult(alert);
        if (!normalized) continue;
        const existing = byAlertId.get(normalized.alertId);
        if (existing) {
          if (locationKey) {
            const keys = new Set(existing.locationKeys || []);
            keys.add(locationKey);
            existing.locationKeys = Array.from(keys);
          }
        } else {
          byAlertId.set(normalized.alertId, {
            ...normalized,
            locationKeys: locationKey ? [locationKey] : [],
          });
        }
      }
    } catch {
      // skip invalid json
    }
  }
  return Array.from(byAlertId.values());
}

async function fetchLiveWeatherResults(
  locations: WeatherLocationSelection[],
  requestLanguage?: string,
): Promise<WeatherAlertResult[]> {
  const seen = new Set<string>();
  const coordsUnique: Array<{ latitude: number; longitude: number }> = [];
  const locationKeysByCoord = new Map<string, string[]>();
  const allLocationKeys: string[] = [];
  const skippedNoCoords: string[] = [];

  for (const loc of locations) {
    const lat = Number(loc.latitude);
    const lon = Number(loc.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      skippedNoCoords.push(locationSelectionKey(loc));
      continue;
    }
    const locKey = locationSelectionKey(loc);
    if (seen.has(locKey)) continue;
    seen.add(locKey);
    allLocationKeys.push(locKey);
    coordsUnique.push({ latitude: lat, longitude: lon });
    const cKey = coordKey(lat, lon);
    const existing = locationKeysByCoord.get(cKey) || [];
    existing.push(locKey);
    locationKeysByCoord.set(cKey, existing);
  }

  console.log("[WeatherAPI] fetchLiveWeatherResults START", {
    locationCount: locations.length,
    locations,
    coordsUnique,
    allLocationKeys,
    skippedNoCoords,
    requestLanguage: requestLanguage || null,
  });

  if (coordsUnique.length === 0) {
    console.warn(
      "[WeatherAPI] fetchLiveWeatherResults SKIPPED — no valid coords",
      { locations, skippedNoCoords },
    );
    return [];
  }

  const res = await getWeatherAlerts(coordsUnique, requestLanguage);
  const byAlertId = new Map<number, WeatherAlertResult>();
  let skippedNormalize = 0;

  for (const alert of res.results || []) {
    const normalized = normalizeWeatherAlertResult(alert);
    if (!normalized) {
      skippedNormalize += 1;
      console.warn("[WeatherAPI] alert failed normalize", alert);
      continue;
    }

    const queryCoords = Array.isArray(
      (alert as WeatherAlertResult).queryCoords,
    )
      ? (alert as WeatherAlertResult).queryCoords!
      : [];
    const locationKeys = new Set<string>();
    for (const qc of queryCoords) {
      const cKey = normalizeCoordKey(String(qc));
      for (const k of locationKeysByCoord.get(cKey) || []) {
        locationKeys.add(k);
      }
    }
    // Older proxies / missed coord mapping: still attribute the alert to the
    // cities we queried so city-level filtering does not wipe the list.
    if (locationKeys.size === 0) {
      for (const k of allLocationKeys) locationKeys.add(k);
    }

    const existing = byAlertId.get(normalized.alertId);
    if (existing) {
      for (const k of locationKeys) {
        if (!existing.locationKeys?.includes(k)) {
          existing.locationKeys = [...(existing.locationKeys || []), k];
        }
      }
    } else {
      byAlertId.set(normalized.alertId, {
        ...normalized,
        locationKeys: Array.from(locationKeys),
        queryCoords,
      });
    }
  }

  const beforeFilter = Array.from(byAlertId.values());
  const filtered = filterAlertsBySelectedCities(beforeFilter, locations);

  console.log("[WeatherAPI] fetchLiveWeatherResults END", {
    rawApiCount: (res.results || []).length,
    afterNormalizeCount: beforeFilter.length,
    skippedNormalize,
    afterCityFilterCount: filtered.length,
    beforeFilter: beforeFilter.map((a) => ({
      alertId: a.alertId,
      countryCode: a.countryCode,
      locationKeys: a.locationKeys,
      queryCoords: a.queryCoords,
      areaNames: (a.alertAreas || []).map((area) => area.name),
    })),
    afterFilter: filtered.map((a) => ({
      alertId: a.alertId,
      countryCode: a.countryCode,
      locationKeys: a.locationKeys,
    })),
    selectedLocationKeys: locations.map((l) => locationSelectionKey(l)),
  });

  if (beforeFilter.length > 0 && filtered.length === 0) {
    console.warn(
      "[WeatherAPI] city filter removed ALL alerts — likely LocationKey / area-name mismatch",
      {
        selectedLocationKeys: locations.map((l) => locationSelectionKey(l)),
        alertLocationKeys: beforeFilter.map((a) => a.locationKeys),
        alertAreas: beforeFilter.map((a) =>
          (a.alertAreas || []).map((area) => area.name),
        ),
      },
    );
  }

  return filtered;
}

/** Merge newly fetched city alerts into the existing list (dedupe by alertId). */
function mergeWeatherAlertResults(
  existing: WeatherAlertResult[],
  incoming: WeatherAlertResult[],
  nextLocations: WeatherLocationSelection[],
): WeatherAlertResult[] {
  const kept = filterAlertsBySelectedCities(existing, nextLocations);
  const byId = new Map<number, WeatherAlertResult>();
  for (const alert of kept) {
    byId.set(alert.alertId, alert);
  }
  for (const alert of incoming) {
    const prev = byId.get(alert.alertId);
    if (prev) {
      const locationKeys = new Set([
        ...(prev.locationKeys || []),
        ...(alert.locationKeys || []),
      ]);
      byId.set(alert.alertId, {
        ...prev,
        ...alert,
        locationKeys: Array.from(locationKeys),
      });
    } else {
      byId.set(alert.alertId, alert);
    }
  }
  return Array.from(byId.values());
}

function buildWeatherIncidentPrefill(
  content: WeatherAlertTranslatedContent,
  t: (key: string) => string,
): { title: string; guidance: string } {
  const title =
    `Weather Alert: ${content.title !== "-" ? content.title : "Weather Alert"}`.trim();
  const alertDetails = content.details !== "-" ? content.details : "";
  const defaultMessage =
    t("thisIsASafetyCheckFrom") ||
    "This is a safety check from <IncidentCreator>. We think you may be affected by <IncidentTitle>. Mark yourself as safe, or ask for assistance.";
  const guidance = alertDetails
    ? `${defaultMessage}\n\n${alertDetails}`
    : defaultMessage;
  return { title, guidance };
}

interface WeatherAlertsTabContentProps {
  teamId: string;
  userId: string;
  tenantId?: string;
}

export const WeatherAlertsTabContent: React.FC<
  WeatherAlertsTabContentProps
> = ({ teamId, userId, tenantId }) => {
  const { t, language } = useTranslation();
  const relativeNow = useRelativeTimeTick(30_000);
  const {
    state: appState,
    setCreateIncidentIntent,
    setHideNewCreateIncidentForm,
    setShowCreateIncident,
  } = useAppContext();
  const isSubscriptionOrTrialExpired = useIsSubscriptionOrTrialExpired();
  const subscriptionDisabledTooltip =
    t("renewalBannerExpired") || t("trialBannerExpired");

  const effectiveTenantId = useMemo(() => {
    const fromProps = String(tenantId || "").trim();
    if (fromProps) return fromProps;
    const bot = appState?.botUserInfo as any;
    const fromBot = String(
      bot?.tenantid ||
        bot?.tenant_id ||
        bot?.companyData?.userTenantId ||
        "",
    ).trim();
    if (fromBot) return fromBot;
    const teams = appState?.userTeamData;
    if (Array.isArray(teams) && teams.length > 0) {
      return String(teams[0]?.tenant_id || "").trim();
    }
    return "";
  }, [tenantId, appState?.botUserInfo, appState?.userTeamData]);

  const effectiveTeamId = useMemo(() => {
    const fromProps = String(teamId || "").trim();
    if (fromProps && fromProps !== "null") return fromProps;
    const bot = appState?.botUserInfo as any;
    const fromBot = String(
      bot?.team_id || bot?.companyData?.teamId || "",
    ).trim();
    if (fromBot) return fromBot;
    const teams = appState?.userTeamData;
    if (Array.isArray(teams) && teams.length > 0) {
      return String(teams[0]?.teamId || "").trim();
    }
    return "";
  }, [teamId, appState?.botUserInfo, appState?.userTeamData]);

  const integrationConfigure = useMemo(() => {
    // Prefer companyData from getUserPermission (available even when props.teamId is null).
    const fromBot = getIntegrationConfigureFromBotUserInfo(
      appState?.botUserInfo,
    );
    if (fromBot != null) return fromBot;

    if (!Array.isArray(appState?.userTeamData) || appState.userTeamData.length === 0) {
      return null;
    }
    if (effectiveTeamId) {
      const teamRow = appState.userTeamData.find(
        (t: any) =>
          String(t?.teamId ?? "").trim() === String(effectiveTeamId).trim(),
      );
      if (teamRow?.INTEGRATION_CONFIGURE != null) {
        return teamRow.INTEGRATION_CONFIGURE;
      }
    }
    return appState.userTeamData[0]?.INTEGRATION_CONFIGURE ?? null;
  }, [appState?.botUserInfo, appState?.userTeamData, effectiveTeamId]);

  const [locationApiSource, setLocationApiSource] =
    useState<WeatherLocationApiSource | null>(null);
  const [locationSourceReady, setLocationSourceReady] = useState(false);

  const [selectedCountryCodes, setSelectedCountryCodes] = useState<string[]>(
    [],
  );
  const [selectedLocations, setSelectedLocations] = useState<
    WeatherLocationSelection[]
  >([]);
  const [weatherCountries, setWeatherCountries] = useState<
    WeatherAlertLocationCountry[]
  >([]);
  const [weatherCities, setWeatherCities] = useState<
    WeatherAlertLocationCity[]
  >([]);
  const [results, setResults] = useState<WeatherAlertResult[]>([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  const [alertsLoading, setAlertsLoading] = useState(true);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [initialLoadInProgress, setInitialLoadInProgress] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<Set<string>>(
    () => new Set(),
  );
  /** Location keys currently fetching weather (chip spinner replaces close icon). */
  const [pendingLocationKeys, setPendingLocationKeys] = useState<string[]>([]);
  const pendingLocationKeysRef = useRef<string[]>([]);

  const [citySearchQuery, setCitySearchQuery] = useState("");
  const [citySearchOpen, setCitySearchOpen] = useState(false);
  const [citySearchRemoteResults, setCitySearchRemoteResults] = useState<
    WeatherAlertLocationCity[] | null
  >(null);
  const [citySearchRemoteLoading, setCitySearchRemoteLoading] = useState(false);
  const [activeLocationFilterKeys, setActiveLocationFilterKeys] = useState<
    Set<string>
  >(() => new Set());
  const [locationsMoreOpen, setLocationsMoreOpen] = useState(false);
  const expandTranslateRequestedRef = useRef<Set<string>>(new Set());
  const [expandedCardKeys, setExpandedCardKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [viewDetailsCard, setViewDetailsCard] =
    useState<WeatherCardItem | null>(null);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [showOriginalText, setShowOriginalText] = useState(false);
  const [alertDisplayContent, setAlertDisplayContent] =
    useState<WeatherAlertDisplayContent | null>(null);
  const [isTranslatingDetails, setIsTranslatingDetails] = useState(false);
  const [isOpeningCreateIncident, setIsOpeningCreateIncident] = useState(false);
  const [cardTranslations, setCardTranslations] = useState<
    Record<string, WeatherAlertDisplayContent>
  >({});
  const [cardShowOriginal, setCardShowOriginal] = useState<Set<string>>(
    () => new Set(),
  );

  const toasterId = useId("weather-alerts-toaster");
  const { dispatchToast } = useToastController(toasterId);

  const citySearchWrapRef = useRef<HTMLDivElement | null>(null);
  const persistInFlightRef = useRef(false);
  const persistQueuedRef = useRef<WeatherLocationSelection[] | null>(null);
  const persistQueuedForceFetchRef = useRef(false);
  /** Latest selection — used so queued persists / in-flight fetches don't use stale state. */
  const selectedLocationsRef = useRef<WeatherLocationSelection[]>([]);
  const selectedCountryCodesRef = useRef<string[]>([]);
  /** Bumped on remove so an in-flight add fetch cannot overwrite local results. */
  const selectionEpochRef = useRef(0);
  /** Pending chip keys owned by the in-flight add fetch (cleared when that fetch finishes). */
  const inFlightPendingKeysRef = useRef<string[]>([]);

  const markLocationsPending = useCallback((keys: string[]) => {
    if (!keys.length) return;
    setPendingLocationKeys((prev) => {
      const next = [...prev];
      for (const key of keys) {
        if (!next.includes(key)) next.push(key);
      }
      pendingLocationKeysRef.current = next;
      return next;
    });
  }, []);

  const clearLocationsPending = useCallback((keys: string[]) => {
    if (!keys.length) return;
    setPendingLocationKeys((prev) => {
      const remove = new Set(keys);
      const next = prev.filter((key) => !remove.has(key));
      pendingLocationKeysRef.current = next;
      return next;
    });
  }, []);

  const clearAllPendingLocations = useCallback(() => {
    pendingLocationKeysRef.current = [];
    setPendingLocationKeys([]);
  }, []);

  const weatherAlertsNotAvailableLabel =
    t("weatherAlertsNotAvailable") || "Weather alerts currently not available";
  const fallbackModalContent = viewDetailsCard
    ? extractWeatherAlertTexts(viewDetailsCard)
    : null;
  const modalContent =
    showOriginalText || !alertDisplayContent
      ? alertDisplayContent?.original ?? fallbackModalContent
      : alertDisplayContent.translated;
  const detailsToggleLabel = showOriginalText
    ? t("showTranslatedText")
    : t("showOriginalText");
  const weatherLocale = languageToLocale(language);

  const selectedLocationKeys = useMemo(
    () => new Set(selectedLocations.map((loc) => locationSelectionKey(loc))),
    [selectedLocations],
  );

  const cityMatchesQuery = useCallback(
    (city: WeatherAlertLocationCity, q: string) => {
      const cityPart = city.cityName.toLowerCase();
      const statePart = (city.state || "").toLowerCase();
      const countryPart = city.countryName.toLowerCase();
      return (
        cityPart.includes(q) ||
        statePart.includes(q) ||
        countryPart.includes(q)
      );
    },
    [],
  );

  const citySearchResults = useMemo(() => {
    const q = citySearchQuery.trim().toLowerCase();
    const qLen = q.length;
    const useRemoteSearch =
      locationApiSource === "all" && qLen >= CITY_SEARCH_MIN_CHARS;
    const isConfiguredSource =
      locationApiSource === "manual" || locationApiSource === "office365";

    // Full catalog: never dump cities until the user types 3+ characters.
    if (locationApiSource === "all" && qLen < CITY_SEARCH_MIN_CHARS) {
      return [];
    }

    // Manual / Office 365: if the configured list has more than 20 cities,
    // require 3+ characters (same as Settings Manual Locations).
    if (
      isConfiguredSource &&
      weatherCities.length > CITY_SEARCH_THRESHOLD &&
      qLen < CITY_SEARCH_MIN_CHARS
    ) {
      return [];
    }

    if (useRemoteSearch) {
      const remote = citySearchRemoteResults || [];
      const matchedAvailable: WeatherAlertLocationCity[] = [];
      const matchedUnavailable: WeatherAlertLocationCity[] = [];
      for (const city of remote) {
        if (isLocationAvailable(city)) matchedAvailable.push(city);
        else matchedUnavailable.push(city);
      }
      return [
        ...matchedAvailable.slice(0, CITY_SEARCH_MAX_RESULTS),
        ...matchedUnavailable.slice(0, CITY_SEARCH_MAX_RESULTS),
      ];
    }

    const matchedAvailable: WeatherAlertLocationCity[] = [];
    const matchedUnavailable: WeatherAlertLocationCity[] = [];

    for (const city of weatherCities) {
      if (qLen > 0 && !cityMatchesQuery(city, q)) continue;

      if (isLocationAvailable(city)) {
        matchedAvailable.push(city);
      } else {
        matchedUnavailable.push(city);
      }
    }

    return [
      ...matchedAvailable.slice(0, CITY_SEARCH_MAX_RESULTS),
      ...matchedUnavailable.slice(0, CITY_SEARCH_MAX_RESULTS),
    ];
  }, [
    citySearchQuery,
    weatherCities,
    cityMatchesQuery,
    locationApiSource,
    citySearchRemoteResults,
  ]);

  const citySearchQueryTrimmed = citySearchQuery.trim();
  const citySearchNeedsRemote =
    locationApiSource === "all" &&
    citySearchQueryTrimmed.length >= CITY_SEARCH_MIN_CHARS;
  const isConfiguredLocationSource =
    locationApiSource === "manual" || locationApiSource === "office365";
  const configuredListRequiresSearch =
    isConfiguredLocationSource &&
    weatherCities.length > CITY_SEARCH_THRESHOLD;

  const showCitySearchLoading =
    citySearchOpen &&
    ((citySearchNeedsRemote && citySearchRemoteLoading) ||
      (countriesLoading &&
        weatherCities.length === 0 &&
        isConfiguredLocationSource));

  // Hint when open and under 3 chars with nothing to browse:
  // - source=all always
  // - manual/office365 when the configured list has more than 20 cities
  // Small configured lists (≤20) still show all cities on open.
  const showCitySearchHint =
    citySearchOpen &&
    !showCitySearchLoading &&
    citySearchQueryTrimmed.length < CITY_SEARCH_MIN_CHARS &&
    citySearchResults.length === 0 &&
    (locationApiSource === "all" || configuredListRequiresSearch);

  const showCitySearchResults =
    citySearchOpen && !showCitySearchLoading && citySearchResults.length > 0;

  const showCitySearchNoResults =
    citySearchOpen &&
    !showCitySearchLoading &&
    citySearchQueryTrimmed.length >= CITY_SEARCH_MIN_CHARS &&
    citySearchResults.length === 0;

  const showLocationSourceBanner = isConfiguredLocationSource;

  const locationSourceBannerText =
    locationApiSource === "office365"
      ? t("office365LocationsBanner") ||
        "Office 365 integration is turned on. You will only see the countries and cities available for your team"
      : t("settingsLocationsBanner") ||
        "You will only see the countries and cities added under Settings > Locations";

  const showCitySearchDropdown =
    showCitySearchHint ||
    showCitySearchLoading ||
    showCitySearchResults ||
    showCitySearchNoResults;

  useEffect(() => {
    if (!citySearchNeedsRemote) {
      setCitySearchRemoteResults(null);
      setCitySearchRemoteLoading(false);
      return;
    }

    let cancelled = false;
    setCitySearchRemoteLoading(true);
    const handle = window.setTimeout(() => {
      void getWeatherAlertLocations(
        "all",
        effectiveTeamId,
        effectiveTenantId,
        citySearchQueryTrimmed,
      )
        .then((data) => {
          if (cancelled) return;
          setCitySearchRemoteResults(data.cities || []);
        })
        .catch(() => {
          if (cancelled) return;
          setCitySearchRemoteResults([]);
        })
        .finally(() => {
          if (!cancelled) setCitySearchRemoteLoading(false);
        });
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [
    citySearchNeedsRemote,
    citySearchQueryTrimmed,
    effectiveTeamId,
    effectiveTenantId,
  ]);

  const locationsFetchGenRef = useRef(0);

  const refreshWeatherLocations = useCallback(
    async (source: WeatherLocationApiSource) => {
      const gen = ++locationsFetchGenRef.current;
      setCountriesLoading(true);
      try {
        const data = await getWeatherAlertLocations(
          source,
          effectiveTeamId,
          effectiveTenantId,
        );
        if (gen !== locationsFetchGenRef.current) return;
        setWeatherCountries(data.countries || []);
        setWeatherCities(data.cities || []);
      } catch {
        if (gen !== locationsFetchGenRef.current) return;
        setWeatherCountries([]);
        setWeatherCities([]);
      } finally {
        if (gen === locationsFetchGenRef.current) {
          setCountriesLoading(false);
        }
      }
    },
    [effectiveTeamId, effectiveTenantId],
  );

  useEffect(() => {
    // Wait until we have config and/or tenant so we don't fire source=all prematurely.
    const hasConfig =
      integrationConfigure != null ||
      Boolean(effectiveTenantId) ||
      Boolean(appState?.botUserInfo);
    if (!hasConfig) return;

    if (effectiveTenantId) {
      seedTenantLocationSourceFromIntegrationConfig(
        effectiveTenantId,
        integrationConfigure,
      );
    }
    const resolved = resolveWeatherLocationApiSource({
      tenantId: effectiveTenantId,
      teamId: effectiveTeamId,
      userAadObjId: userId,
      integrationConfigure,
    });
    setLocationApiSource(resolved);
    setLocationSourceReady(true);
  }, [
    effectiveTenantId,
    effectiveTeamId,
    userId,
    integrationConfigure,
    appState?.botUserInfo,
  ]);

  useEffect(() => {
    const applySourceAndRefresh = (next: WeatherLocationApiSource) => {
      setLocationApiSource(next);
      setLocationSourceReady(true);
      void refreshWeatherLocations(next);
    };

    const onSourceUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          tenantId?: string;
          teamId?: string;
          source?: LocationSource | null;
        }>
      ).detail;
      if (
        detail?.tenantId &&
        effectiveTenantId &&
        detail.tenantId !== effectiveTenantId
      ) {
        return;
      }
      if (
        !detail?.tenantId &&
        detail?.teamId &&
        effectiveTeamId &&
        detail.teamId !== effectiveTeamId
      ) {
        return;
      }
      // Prefer event payload so Settings changes win over stale INTEGRATION_CONFIGURE.
      if (detail?.source === "office365" || detail?.source === "manual") {
        applySourceAndRefresh(detail.source);
        return;
      }
      if (detail && "source" in detail && detail.source == null) {
        applySourceAndRefresh("all");
        return;
      }
      applySourceAndRefresh(
        resolveWeatherLocationApiSource({
          tenantId: effectiveTenantId,
          teamId: effectiveTeamId,
          userAadObjId: userId,
          integrationConfigure,
        }),
      );
    };

    const onManualLocationsUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{ teamId?: string; tenantId?: string }>
      ).detail;
      // Manual locations are tenant-scoped; prefer tenant match and do not
      // block refresh on teamId mismatch when the tenant matches.
      if (
        detail?.tenantId &&
        effectiveTenantId &&
        detail.tenantId !== effectiveTenantId
      ) {
        return;
      }
      if (
        !detail?.tenantId &&
        detail?.teamId &&
        effectiveTeamId &&
        detail.teamId !== effectiveTeamId
      ) {
        return;
      }
      // Always reload the manual catalog so newly saved cities appear immediately,
      // even if the Weather Alerts source had not switched to "manual" yet.
      setLocationApiSource("manual");
      setLocationSourceReady(true);
      setCitySearchRemoteResults(null);
      void refreshWeatherLocations("manual");
    };

    window.addEventListener(LOCATION_SOURCE_UPDATED_EVENT, onSourceUpdated);
    window.addEventListener(
      MANUAL_LOCATIONS_UPDATED_EVENT,
      onManualLocationsUpdated,
    );
    return () => {
      window.removeEventListener(
        LOCATION_SOURCE_UPDATED_EVENT,
        onSourceUpdated,
      );
      window.removeEventListener(
        MANUAL_LOCATIONS_UPDATED_EVENT,
        onManualLocationsUpdated,
      );
    };
  }, [
    effectiveTenantId,
    effectiveTeamId,
    userId,
    integrationConfigure,
    refreshWeatherLocations,
  ]);

  useEffect(() => {
    if (!locationSourceReady || !locationApiSource) return;
    void refreshWeatherLocations(locationApiSource);
  }, [
    locationSourceReady,
    locationApiSource,
    refreshWeatherLocations,
  ]);

  useEffect(() => {
    let cancelled = false;
    // Always show Travel-style spinner until saved selection fetch finishes.
    // Do not clear this early or the empty state flashes before load.
    setInitialLoadInProgress(true);
    setAlertsLoading(true);
    setAlertsError(null);

    // tenantId may be "" until UserTeamData / botUserInfo is ready — keep spinner
    if (!effectiveTenantId) {
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      getTravelAdvisoryByTeam(effectiveTenantId, "Weather"),
      getDismissedAdvisoryAlerts(effectiveTenantId, "Weather"),
    ])
      .then(async ([data, dismissedKeys]: [any, string[]]) => {
        if (cancelled) return;
        const dismissed = new Set(dismissedKeys);
        setDismissedAlertKeys(dismissed);
        const locations: WeatherLocationSelection[] = Array.isArray(
          data?.locationSelections,
        )
          ? data.locationSelections
          : [];
        selectedLocationsRef.current = locations;
        setSelectedLocations(locations);

        const fromSelection = data?.countryCodes;
        const codes = (
          Array.isArray(fromSelection) && fromSelection.length > 0
            ? fromSelection
            : locations.map((l) => l.countryCode)
        )
          .filter(Boolean)
          .flatMap((code: string) =>
            String(code)
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean),
          );

        const nextCodes = [...new Set(codes as string[])];
        selectedCountryCodesRef.current = nextCodes;
        setSelectedCountryCodes(nextCodes);

        // Set Last Refresh immediately from AdvisoryDetail.SyncedAtUtc (before live fetch).
        const syncedFromDb = getLatestSyncedAt(
          data?.advisories,
          data?.lastSyncedAt,
        );
        if (locations.length > 0) {
          setLastRefreshedAt(syncedFromDb);
        } else {
          setLastRefreshedAt(null);
        }

        let filtered: WeatherAlertResult[] = [];
        let usedLiveWeather = false;
        if (locations.length > 0) {
          try {
            filtered = await fetchLiveWeatherResults(
              locations,
              getUserTranslatorTarget(language),
            );
            usedLiveWeather = true;
          } catch {
            filtered = filterAlertsBySelectedCities(
              parseStoredWeatherAlerts(data?.advisories),
              locations,
            );
          }
          if (filtered.length === 0) {
            const storedFallback = filterAlertsBySelectedCities(
              parseStoredWeatherAlerts(data?.advisories),
              locations,
            );
            if (storedFallback.length > 0) {
              filtered = storedFallback;
              usedLiveWeather = false;
            }
          }
        }
        if (cancelled) return;
        setResults(
          filtered.filter(
            (a) => !dismissed.has(String(a.alertId ?? "").trim()),
          ),
        );
        // Prefer live fetch timestamp when live weather alerts succeeded; fall back to DB sync time otherwise.
        if (locations.length === 0) {
          setLastRefreshedAt(null);
        } else if (usedLiveWeather) {
          setLastRefreshedAt(new Date());
        } else if (syncedFromDb) {
          setLastRefreshedAt(syncedFromDb);
        }
      })
      .catch(() => {
        if (cancelled) return;
        selectedCountryCodesRef.current = [];
        selectedLocationsRef.current = [];
        setSelectedCountryCodes([]);
        setSelectedLocations([]);
        setResults([]);
        setDismissedAlertKeys(new Set());
        setLastRefreshedAt(null);
      })
      .finally(() => {
        if (!cancelled) {
          setAlertsLoading(false);
          setInitialLoadInProgress(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveTenantId, teamId, language]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        citySearchWrapRef.current &&
        !citySearchWrapRef.current.contains(event.target as Node)
      ) {
        setCitySearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const buildCoordsString = useCallback(
    (locations: WeatherLocationSelection[]) => {
      const seen = new Set<string>();
      const coordsUnique: Array<{ latitude: number; longitude: number }> = [];
      for (const loc of locations) {
        const lat = Number(loc.latitude);
        const lon = Number(loc.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
          continue;
        }
        const key = locationSelectionKey(loc);
        if (seen.has(key)) continue;
        seen.add(key);
        coordsUnique.push({
          latitude: lat,
          longitude: lon,
        });
      }
      return {
        coordsUnique,
        coordsStr:
          coordsUnique.length > 0
            ? coordsUnique
                .map((c) => `${c.latitude},${c.longitude}`)
                .join("|")
            : "",
      };
    },
    [],
  );

  const persistSelectedLocations = useCallback(
    async (
      nextLocations: WeatherLocationSelection[],
      options?: { forceFetchAlerts?: boolean },
    ) => {
      const forceFetchAlerts = options?.forceFetchAlerts === true;

      // Prefer refs so a queued run after add/remove sees the latest selection.
      const prevLocations = selectedLocationsRef.current;
      const prevCountryCodes = selectedCountryCodesRef.current;

      const prevLocationKeys = new Set(
        prevLocations.map((loc) => locationSelectionKey(loc)),
      );
      const nextLocationKeys = new Set(
        nextLocations.map((loc) => locationSelectionKey(loc)),
      );
      const removedLocationKeys = [...prevLocationKeys].filter(
        (key) => !nextLocationKeys.has(key),
      );
      const addedLocationKeys = [...nextLocationKeys].filter(
        (key) => !prevLocationKeys.has(key),
      );
      const isRemoveOnly =
        removedLocationKeys.length > 0 && addedLocationKeys.length === 0;
      const selectionUnchanged =
        removedLocationKeys.length === 0 && addedLocationKeys.length === 0;

      // Explicit + add must always hit Weather API even if ref already matches
      // (race: ref updated before diff, or queued replay after first add).
      const shouldFetchLiveAlerts =
        forceFetchAlerts ||
        (!isRemoveOnly && !selectionUnchanged && nextLocations.length > 0);

      const prevCountrySet = new Set(
        prevCountryCodes.map((c) => String(c).trim().toUpperCase()).filter(Boolean),
      );
      const nextCountrySet = new Set(
        nextLocations
          .map((loc) => String(loc.countryCode || "").trim().toUpperCase())
          .filter(Boolean),
      );
      const removedCountryCodes = [...prevCountrySet].filter(
        (code) => !nextCountrySet.has(code),
      );

      const nextCountryCodes = [...nextCountrySet];
      // Update chips immediately (like Travel) so pending spinner can show even if queued.
      selectedLocationsRef.current = nextLocations;
      selectedCountryCodesRef.current = nextCountryCodes;
      setSelectedCountryCodes(nextCountryCodes);
      setSelectedLocations(nextLocations);

      if (addedLocationKeys.length > 0) {
        markLocationsPending(addedLocationKeys);
      }
      if (removedLocationKeys.length > 0) {
        clearLocationsPending(removedLocationKeys);
      }
      if (nextLocations.length === 0) {
        clearAllPendingLocations();
      }

      if (persistInFlightRef.current) {
        console.warn(
          "[WeatherAPI] persistSelectedLocations QUEUED — another persist in flight",
          {
            queuedCount: nextLocations.length,
            queuedKeys: nextLocations.map((l) => locationSelectionKey(l)),
            forceFetchAlerts,
          },
        );
        persistQueuedRef.current = nextLocations;
        // Preserve force-fetch intent for the queued run (explicit + add).
        persistQueuedForceFetchRef.current = forceFetchAlerts;
        return;
      }
      persistInFlightRef.current = true;

      console.log("[WeatherAPI] persistSelectedLocations entered", {
        addedLocationKeys,
        removedLocationKeys,
        isRemoveOnly,
        selectionUnchanged,
        forceFetchAlerts,
        shouldFetchLiveAlerts,
        prevLocationKeys: [...prevLocationKeys],
        nextLocationKeys: [...nextLocationKeys],
        nextLocationsCount: nextLocations.length,
        effectiveTenantId,
        tenantId,
        userId: userId || null,
      });

      // Removals (and no-ops) update alerts locally — never refetch / show spinner.
      if (nextLocations.length === 0) {
        setResults([]);
        setLastRefreshedAt(null);
      } else if (isRemoveOnly || (selectionUnchanged && !forceFetchAlerts)) {
        if (isRemoveOnly) {
          setResults((prev) =>
            filterAlertsBySelectedCities(prev, nextLocations),
          );
        }
      }

      const finishPersist = () => {
        persistInFlightRef.current = false;
        const queued = persistQueuedRef.current;
        const queuedForce = persistQueuedForceFetchRef.current;
        persistQueuedRef.current = null;
        persistQueuedForceFetchRef.current = false;
        if (queued) {
          console.log(
            "[WeatherAPI] persistSelectedLocations running queued selection",
            { queuedCount: queued.length, queuedForce },
          );
          void persistSelectedLocations(queued, {
            forceFetchAlerts: queuedForce,
          });
        }
      };

      const saveTenantId = effectiveTenantId || tenantId;

      // Remove-only / unchanged (and not an explicit + add): save only, no live fetch.
      if (!shouldFetchLiveAlerts) {
        if (saveTenantId && userId) {
          const { coordsStr } = buildCoordsString(nextLocations);
          void saveTravelAdvisorySelection(
            saveTenantId,
            userId,
            nextCountryCodes,
            "Weather",
            coordsStr || null,
            nextLocations,
            {
              removedLocationKeys,
              removedCountryCodes,
              replaceSelections: true,
            },
          );
        } else {
          console.warn(
            "[WeatherAPI] skip save (no live fetch path) — missing tenantId or userId",
            { saveTenantId: saveTenantId || null, userId: userId || null },
          );
        }
        finishPersist();
        return;
      }

      // ADD / force-fetch path: fetch only new cities; keep existing cards visible.
      const epochAtStart = selectionEpochRef.current;
      const fetchKeys =
        addedLocationKeys.length > 0
          ? addedLocationKeys
          : forceFetchAlerts
            ? pendingLocationKeysRef.current.filter((key) =>
                nextLocationKeys.has(key),
              )
            : [];
      inFlightPendingKeysRef.current = fetchKeys.length
        ? fetchKeys
        : pendingLocationKeysRef.current.filter((key) =>
            nextLocationKeys.has(key),
          );
      if (inFlightPendingKeysRef.current.length > 0) {
        markLocationsPending(inFlightPendingKeysRef.current);
      }

      try {
        const locationsToFetch =
          fetchKeys.length > 0
            ? nextLocations.filter((loc) =>
                fetchKeys.includes(locationSelectionKey(loc)),
              )
            : [];
        const { coordsStr } = buildCoordsString(nextLocations);

        console.log("[WeatherAPI] persistSelectedLocations ADD path", {
          addedLocationKeys,
          fetchKeys,
          forceFetchAlerts,
          nextLocations,
          locationsToFetch,
          coordsStr,
          language: getUserTranslatorTarget(language),
          epochAtStart,
          willCallWeatherApi: locationsToFetch.length > 0,
          willSave: Boolean(saveTenantId && userId),
          saveTenantId: saveTenantId || null,
          userId: userId || null,
        });

        // Per-city chip spinner only — do not blank the whole alerts list.
        setAlertsError(null);
        let liveFetchedAt: Date | null = null;
        if (locationsToFetch.length > 0) {
          const fetched = await fetchLiveWeatherResults(
            locationsToFetch,
            getUserTranslatorTarget(language),
          );
          liveFetchedAt = new Date();
          if (epochAtStart === selectionEpochRef.current) {
            setLastRefreshedAt(liveFetchedAt);
            console.log("[WeatherAPI] setResults after add (merge)", {
              fetchedCount: fetched.length,
              fetchKeys,
              fetched,
            });
            setResults((prev) =>
              mergeWeatherAlertResults(
                prev,
                fetched,
                selectedLocationsRef.current,
              ),
            );
          } else {
            console.warn(
              "[WeatherAPI] add fetch stale — epoch changed (city removed during fetch)",
              {
                epochAtStart,
                epochNow: selectionEpochRef.current,
              },
            );
            setResults((prev) =>
              filterAlertsBySelectedCities(
                prev,
                selectedLocationsRef.current,
              ),
            );
          }
        }

        // Await save so Last Refresh updates in this session (no page refresh).
        if (epochAtStart === selectionEpochRef.current) {
          if (saveTenantId && userId) {
            try {
              const saveResult = await saveTravelAdvisorySelection(
                saveTenantId,
                userId,
                nextCountryCodes,
                "Weather",
                coordsStr || null,
                nextLocations,
                {
                  removedLocationKeys,
                  removedCountryCodes,
                  replaceSelections: true,
                },
              );
              if (epochAtStart === selectionEpochRef.current) {
                let synced = getLatestSyncedAt(
                  Array.isArray(saveResult?.advisories)
                    ? saveResult.advisories
                    : Array.isArray(saveResult?.data?.advisories)
                      ? saveResult.data!.advisories
                      : [],
                  saveResult?.lastSyncedAt ?? saveResult?.data?.lastSyncedAt,
                );
                if (!synced) {
                  try {
                    const teamData = await getTravelAdvisoryByTeam(
                      saveTenantId,
                      "Weather",
                    );
                    synced = getLatestSyncedAt(
                      teamData?.advisories,
                      teamData?.lastSyncedAt,
                    );
                  } catch {
                    // Keep any existing Last Refresh value.
                  }
                }
                // Only update when server returned a newer sync time (or no live fetch just ran).
                if (
                  synced &&
                  (!liveFetchedAt || synced.getTime() >= liveFetchedAt.getTime())
                ) {
                  setLastRefreshedAt(synced);
                }
              }
            } catch (saveErr) {
              console.warn(
                "[WeatherAPI] save after live fetch failed (alerts still shown)",
                saveErr,
              );
            }
          } else {
            console.warn(
              "[WeatherAPI] live alerts fetched but save SKIPPED — missing tenantId or userId",
              { saveTenantId: saveTenantId || null, userId: userId || null },
            );
          }
        }
      } catch (err) {
        console.error("[WeatherAPI] persistSelectedLocations ADD FAILED", err);
        if (epochAtStart === selectionEpochRef.current) {
          // Avoid wiping cities added while this request was in flight.
          const currentKeys = new Set(
            selectedLocationsRef.current.map((l) => locationSelectionKey(l)),
          );
          const ourNextKeys = new Set(
            nextLocations.map((l) => locationSelectionKey(l)),
          );
          const unchangedSinceOurUpdate =
            currentKeys.size === ourNextKeys.size &&
            [...ourNextKeys].every((k) => currentKeys.has(k));
          if (unchangedSinceOurUpdate) {
            selectedCountryCodesRef.current = prevCountryCodes;
            selectedLocationsRef.current = prevLocations;
            setSelectedCountryCodes(prevCountryCodes);
            setSelectedLocations(prevLocations);
          }
          setAlertsError(
            (err as Error)?.message || "Failed to load weather alerts",
          );
        }
      } finally {
        if (inFlightPendingKeysRef.current.length > 0) {
          clearLocationsPending(inFlightPendingKeysRef.current);
          inFlightPendingKeysRef.current = [];
        }
        finishPersist();
      }
    },
    [
      effectiveTenantId,
      tenantId,
      userId,
      language,
      buildCoordsString,
      markLocationsPending,
      clearLocationsPending,
      clearAllPendingLocations,
    ],
  );

  const handleAddCity = useCallback(
    (city: WeatherAlertLocationCity) => {
      if (!isLocationAvailable(city)) return;

      const key = locationSelectionKey(city);
      if (selectedLocationKeys.has(key)) {
        dispatchToast(
          <Toast>
            <ToastTitle>
              {t("locationAlreadySelected") || "Location is already selected."}
            </ToastTitle>
          </Toast>,
          { position: "top", intent: "warning" },
        );
        return;
      }

      const nextLocations = [
        ...selectedLocationsRef.current,
        cityToLocationSelection(city),
      ];
      console.log("[WeatherAPI] handleAddCity", {
        city,
        key,
        latitude: city.latitude,
        longitude: city.longitude,
        nextLocationsCount: nextLocations.length,
        forceFetchAlerts: true,
      });
      // Mark pending on click so the chip paints with a spinner before the API call.
      markLocationsPending([key]);
      // Always force live Weather API on explicit + — selectionUnchanged can be
      // true if the ref already matches (race / prior save), which used to skip fetch.
      void persistSelectedLocations(nextLocations, { forceFetchAlerts: true });
    },
    [
      selectedLocationKeys,
      dispatchToast,
      t,
      persistSelectedLocations,
      markLocationsPending,
    ],
  );

  const handleRemoveLocation = useCallback(
    (loc: WeatherLocationSelection) => {
      const key = locationSelectionKey(loc);
      setActiveLocationFilterKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });

      const prevLocations = selectedLocationsRef.current;
      const nextLocations = prevLocations.filter(
        (item) => locationSelectionKey(item) !== key,
      );
      if (nextLocations.length === prevLocations.length) return;

      const prevCountryCodes = selectedCountryCodesRef.current;
      const nextCountryCodes = [
        ...new Set(
          nextLocations
            .map((item) =>
              String(item.countryCode || "")
                .trim()
                .toUpperCase(),
            )
            .filter(Boolean),
        ),
      ];
      const prevCountrySet = new Set(
        prevCountryCodes
          .map((c) => String(c).trim().toUpperCase())
          .filter(Boolean),
      );
      const nextCountrySet = new Set(nextCountryCodes);
      const removedCountryCodes = [...prevCountrySet].filter(
        (code) => !nextCountrySet.has(code),
      );

      // Invalidate any in-flight add fetch and update UI immediately — no spinner.
      selectionEpochRef.current += 1;
      selectedLocationsRef.current = nextLocations;
      selectedCountryCodesRef.current = nextCountryCodes;
      setSelectedLocations(nextLocations);
      setSelectedCountryCodes(nextCountryCodes);
      setAlertsLoading(false);
      clearLocationsPending([key]);
      if (nextLocations.length === 0) {
        clearAllPendingLocations();
        setLastRefreshedAt(null);
      }
      setResults((prev) =>
        nextLocations.length === 0
          ? []
          : filterAlertsBySelectedCities(prev, nextLocations),
      );

      // If an add/persist is in flight, apply this selection when it finishes
      // (as a no-op / remove-only path — never a full reload).
      if (persistInFlightRef.current) {
        persistQueuedRef.current = nextLocations;
      }

      const saveTenantId = effectiveTenantId || tenantId;
      if (!saveTenantId || !userId) return;

      const { coordsStr } = buildCoordsString(nextLocations);
      void saveTravelAdvisorySelection(
        saveTenantId,
        userId,
        nextCountryCodes,
        "Weather",
        coordsStr || null,
        nextLocations,
        {
          removedLocationKeys: [key],
          removedCountryCodes,
          replaceSelections: true,
        },
      );
    },
    [effectiveTenantId, tenantId, userId, buildCoordsString, clearLocationsPending, clearAllPendingLocations],
  );

  const handleToggleLocationFilter = useCallback(
    (loc: WeatherLocationSelection) => {
      const key = locationSelectionKey(loc);
      setActiveLocationFilterKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    },
    [],
  );

  const renderLocationChip = (loc: WeatherLocationSelection) => {
    const locKey = locationSelectionKey(loc);
    const isPending = pendingLocationKeys.includes(locKey);
    const isActive = !isPending && activeLocationFilterKeys.has(locKey);
    const label = formatLocationSelectionLabel(loc);
    return (
      <span
        key={locKey}
        className={
          isActive
            ? "weather-locations-chip is-active"
            : isPending
              ? "weather-locations-chip is-loading"
              : "weather-locations-chip"
        }
      >
        <Location20Regular className="weather-locations-chip-pin" />
        <button
          type="button"
          className="weather-locations-chip-label-btn"
          onClick={() => {
            if (isPending) return;
            handleToggleLocationFilter(loc);
          }}
          disabled={isPending}
          aria-pressed={isActive}
          aria-busy={isPending}
          aria-label={
            isPending
              ? `${label}. ${t("checkingAlerts") || "Checking alerts..."}`
              : isActive
                ? `${t("remove") || "Remove"} ${label} ${t("filter") || "filter"}`
                : `${t("filter") || "Filter"} ${label}`
          }
        >
          {label}
        </button>
        {isActive && (
          <button
            type="button"
            className="weather-locations-chip-check"
            onClick={() => handleToggleLocationFilter(loc)}
            aria-label={`${t("remove") || "Remove"} ${label} ${t("filter") || "filter"}`}
          >
            <Checkmark20Regular />
          </button>
        )}
        {isPending ? (
          <span
            className="weather-locations-chip-status"
            role="status"
            aria-label={t("checkingAlerts") || "Checking alerts..."}
          >
            <span className="weather-locations-chip-status-text">
              {t("checkingAlerts") || "Checking alerts..."}
            </span>
            <span className="weather-locations-chip-spinner" aria-hidden>
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
              <span className="weather-locations-chip-spinner-dot" />
            </span>
          </span>
        ) : (
          <button
            type="button"
            className="weather-locations-chip-remove"
            onClick={(e) => {
              e.stopPropagation();
              handleRemoveLocation(loc);
            }}
            aria-label={`${t("delete") || "Delete"} ${label}`}
          >
            <Dismiss20Regular />
          </button>
        )}
      </span>
    );
  };

  const hiddenLocations = selectedLocations.slice(VISIBLE_CHIPS_COLLAPSED);
  const moreChipHasActiveFilter = hiddenLocations.some((loc) =>
    activeLocationFilterKeys.has(locationSelectionKey(loc)),
  );

  useEffect(() => {
    setActiveLocationFilterKeys((prev) => {
      if (prev.size === 0) return prev;
      const selectedKeys = new Set(
        selectedLocations.map((loc) => locationSelectionKey(loc)),
      );
      let changed = false;
      const next = new Set<string>();
      for (const key of prev) {
        if (selectedKeys.has(key)) next.add(key);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [selectedLocations]);

  useEffect(() => {
    if (selectedLocations.length <= VISIBLE_CHIPS_COLLAPSED) {
      setLocationsMoreOpen(false);
    }
  }, [selectedLocations.length]);

  const openCreateIncidentWithWeather = useCallback(
    (content: WeatherAlertTranslatedContent) => {
      if (isSubscriptionOrTrialExpired) {
        return;
      }
      const { title, guidance } = buildWeatherIncidentPrefill(content, t);
      setCreateIncidentIntent({
        incMsgType: "Safety Check",
        prefill: { title, guidance },
      });
      setHideNewCreateIncidentForm(true);
      setShowCreateIncident(true);
    },
    [
      t,
      isSubscriptionOrTrialExpired,
      setCreateIncidentIntent,
      setHideNewCreateIncidentForm,
      setShowCreateIncident,
    ],
  );

  const closeDetailsDialog = useCallback(() => {
    setIsOpeningCreateIncident(false);
    setDetailsDialogOpen(false);
    setShowOriginalText(false);
    setAlertDisplayContent(null);
    setTimeout(() => setViewDetailsCard(null), 280);
  }, []);

  useEffect(() => {
    if (!isOpeningCreateIncident) return;
    if (appState.showCreateIncident && appState.hideNewCreateIncidentForm) {
      closeDetailsDialog();
    }
  }, [
    isOpeningCreateIncident,
    appState.showCreateIncident,
    appState.hideNewCreateIncidentForm,
    closeDetailsDialog,
  ]);

  useEffect(() => {
    if (!isOpeningCreateIncident) return;
    const timeout = window.setTimeout(() => {
      setIsOpeningCreateIncident(false);
    }, 15000);
    return () => window.clearTimeout(timeout);
  }, [isOpeningCreateIncident]);

  useEffect(() => {
    let cancelled = false;

    if (!detailsDialogOpen || !viewDetailsCard) {
      setIsTranslatingDetails(false);
      if (!detailsDialogOpen) {
        setAlertDisplayContent(null);
        setShowOriginalText(false);
      }
      return;
    }

    setShowOriginalText(false);
    setIsTranslatingDetails(true);

    translateWeatherAlertContent(
      viewDetailsCard,
      getUserTranslatorTarget(language),
      {
        mode: isUiLanguageEnglish(language) ? "details" : "full",
      },
    )
      .then((content) => {
        if (!cancelled) {
          setAlertDisplayContent(content);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAlertDisplayContent(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsTranslatingDetails(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [detailsDialogOpen, viewDetailsCard, language]);

  const hasLocations = selectedLocations.length > 0 || selectedCountryCodes.length > 0;
  // Derive filter countries from monitored selections (not catalog ∩ codes),
  // so options stay populated when weatherCountries is empty/partial (e.g. manual source).
  const monitoredCountries = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of selectedLocations) {
      const code = String(loc.countryCode || "").trim().toUpperCase();
      if (!code) continue;
      if (!map.has(code)) {
        map.set(
          code,
          loc.countryName ||
            weatherCountries.find(
              (c) => String(c.code).toUpperCase() === code,
            )?.name ||
            code,
        );
      }
    }
    if (map.size === 0) {
      for (const raw of selectedCountryCodes) {
        const code = String(raw || "").trim().toUpperCase();
        if (!code) continue;
        const fromCatalog = weatherCountries.find(
          (c) => String(c.code).toUpperCase() === code,
        );
        map.set(code, fromCatalog?.name || code);
      }
    }
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [selectedLocations, selectedCountryCodes, weatherCountries]);
  const countryNameByCode = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of weatherCountries) {
      const code = String(c.code || "").trim().toUpperCase();
      if (code && c.name) map.set(code, c.name);
    }
    for (const { code, name } of monitoredCountries) {
      const key = String(code || "").trim().toUpperCase();
      if (key && name) map.set(key, name);
    }
    return map;
  }, [weatherCountries, monitoredCountries]);
  const locationFilteredResults = useMemo(() => {
    const withoutDismissed = results.filter(
      (a) => !dismissedAlertKeys.has(String(a.alertId ?? "").trim()),
    );
    if (activeLocationFilterKeys.size === 0) return withoutDismissed;
    const filterLocations = selectedLocations.filter((loc) =>
      activeLocationFilterKeys.has(locationSelectionKey(loc)),
    );
    if (filterLocations.length === 0) return withoutDismissed;
    return filterAlertsBySelectedCities(withoutDismissed, filterLocations);
  }, [
    results,
    activeLocationFilterKeys,
    selectedLocations,
    dismissedAlertKeys,
  ]);

  const allCards = useMemo(
    () => flattenToCards(locationFilteredResults),
    [locationFilteredResults],
  );

  const filteredCards = allCards;

  const handleDeleteWeatherAlert = useCallback(
    async (card: WeatherCardItem) => {
      const alertId = card.result.alertId;
      if (alertId == null) return;
      const tenant = effectiveTenantId || tenantId || "";
      if (!tenant) {
        dispatchToast(
          <Toast>
            <ToastTitle>Unable to delete alert</ToastTitle>
          </Toast>,
          { intent: "error" },
        );
        return;
      }

      const key = String(alertId).trim();
      const prevResults = results;
      const prevDismissed = dismissedAlertKeys;
      const nextDismissed = new Set(dismissedAlertKeys);
      nextDismissed.add(key);
      setDismissedAlertKeys(nextDismissed);
      setResults((list) =>
        list.filter((a) => String(a.alertId ?? "").trim() !== key),
      );

      const result = await deleteAdvisoryAlert({
        tenantId: tenant,
        advisoryType: "Weather",
        alertId,
      });
      if (!result.success) {
        setResults(prevResults);
        setDismissedAlertKeys(prevDismissed);
        dispatchToast(
          <Toast>
            <ToastTitle>
              {result.error || "Failed to delete alert"}
            </ToastTitle>
          </Toast>,
          { intent: "error" },
        );
      }
    },
    [
      dismissedAlertKeys,
      dispatchToast,
      effectiveTenantId,
      results,
      tenantId,
    ],
  );

  const toggleCardExpanded = useCallback((key: string) => {
    setExpandedCardKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const expandAllCards = useCallback(() => {
    setExpandedCardKeys(new Set(filteredCards.map((c) => c.key)));
  }, [filteredCards]);

  const collapseAllCards = useCallback(() => {
    setExpandedCardKeys(new Set());
  }, []);

  const handleCreateSafetyCheckFromCard = useCallback(
    (card: WeatherCardItem) => {
      if (isSubscriptionOrTrialExpired) return;
      const display = cardTranslations[card.key];
      const showingOriginal = cardShowOriginal.has(card.key);
      const content =
        display == null
          ? extractWeatherAlertTexts(card)
          : showingOriginal || !display.hasTranslation
            ? display.original
            : display.translated;
      openCreateIncidentWithWeather(content);
    },
    [cardTranslations, cardShowOriginal, openCreateIncidentWithWeather, isSubscriptionOrTrialExpired],
  );

  const toggleCardOriginal = useCallback(
    async (key: string) => {
      const showingOriginal = cardShowOriginal.has(key);
      // "Show Translated Text" → translate all fields (not only Additional Information)
      if (showingOriginal) {
        const card = filteredCards.find((c) => c.key === key);
        if (card) {
          try {
            const content = await translateWeatherAlertContent(
              card,
              getUserTranslatorTarget(language),
              { mode: "full" },
            );
            setCardTranslations((prev) => ({ ...prev, [key]: content }));
          } catch {
            // keep existing details-only translation if full translate fails
          }
        }
        setCardShowOriginal((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
        return;
      }
      // "View original message"
      setCardShowOriginal((prev) => {
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    },
    [cardShowOriginal, filteredCards, language],
  );

  useEffect(() => {
    setCardShowOriginal(new Set());
    clearWeatherAlertTranslationCaches();
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    const cards = filteredCards;

    if (cards.length === 0) {
      setCardTranslations({});
      return;
    }

    const target = getUserTranslatorTarget(language);
    const english = isUiLanguageEnglish(language);

    // Instant paint from session/memory cache (same language reload).
    const hydrated: Record<string, WeatherAlertDisplayContent> = {};
    for (const card of cards) {
      const cached = getCachedWeatherAlertTranslation(card, target);
      if (cached) hydrated[card.key] = cached;
    }
    setCardTranslations(hydrated);

    const applyCard = async (
      card: (typeof cards)[number],
      mode: "quick" | "full" | "details",
    ) => {
      try {
        const content = await translateWeatherAlertContent(card, target, {
          mode,
        });
        if (!cancelled) {
          setCardTranslations((prev) => ({ ...prev, [card.key]: content }));
        }
      } catch {
        if (!cancelled) {
          const fallback = extractWeatherAlertTexts(card);
          setCardTranslations((prev) => ({
            ...prev,
            [card.key]: {
              original: fallback,
              translated: fallback,
              hasTranslation: false,
              hasFullTranslation: false,
            },
          }));
        }
      }
    };

    // On load only what a collapsed card shows: nothing to translate for an English UI,
    // title/status/category/level otherwise. Details are translated when a card is expanded.
    expandTranslateRequestedRef.current = new Set();
    if (!english) {
      void Promise.all(cards.map((card) => applyCard(card, "quick")));
    }

    return () => {
      cancelled = true;
    };
  }, [filteredCards, language]);

  // Translate the full alert (details included) only when its card is expanded.
  useEffect(() => {
    if (expandedCardKeys.size === 0) return;
    const target = getUserTranslatorTarget(language);
    const mode = isUiLanguageEnglish(language) ? "details" : "full";
    for (const card of filteredCards) {
      if (!expandedCardKeys.has(card.key)) continue;
      if (expandTranslateRequestedRef.current.has(card.key)) continue;
      expandTranslateRequestedRef.current.add(card.key);
      translateWeatherAlertContent(card, target, { mode })
        .then((content) =>
          setCardTranslations((prev) => ({ ...prev, [card.key]: content })),
        )
        .catch(() => {
          expandTranslateRequestedRef.current.delete(card.key);
        });
    }
  }, [expandedCardKeys, filteredCards, language]);

  const allAlertsExpanded =
    filteredCards.length > 0 &&
    filteredCards.every((card) => expandedCardKeys.has(card.key));

  // Same as Travel Alerts: keep spinner until tenant is ready and selection loaded
  const showInitialLoading = initialLoadInProgress || !tenantId;

  return (
    <div className="alerts-tab-root">
      <Toaster toasterId={toasterId} />
      {showInitialLoading && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            flex: 1,
            minHeight: 0,
            width: "100%",
          }}
        >
          <Spinner size="large" label={t("loading")} />
        </div>
      )}
      {!showInitialLoading && (
        <>
          <div className="alerts-tab-sticky">
          <div
            ref={citySearchWrapRef}
            className={
              citySearchOpen
                ? "weather-locations-search is-open"
                : "weather-locations-search"
            }
          >
            <Input
              placeholder={t("searchForACity") || "Search for a city"}
              value={citySearchQuery}
              onChange={(e) => {
                setCitySearchQuery((e.target as HTMLInputElement).value ?? "");
                setCitySearchOpen(true);
              }}
              onFocus={() => setCitySearchOpen(true)}
              contentBefore={
                <span className="weather-locations-search-icon">
                  <Search24Regular />
                </span>
              }
              aria-label={t("searchForACity") || "Search for a city"}
            />
            {showCitySearchDropdown && (
              <div className="weather-locations-search-dropdown">
                {showCitySearchHint && (
                  <div
                    className="weather-locations-search-hint"
                    role="status"
                  >
                    {t("typeAtLeast3CharsToSearchCities") ||
                      "Type at least 3 characters to search for cities"}
                  </div>
                )}
                {showCitySearchLoading && (
                  <div
                    className="weather-locations-search-hint"
                    role="status"
                  >
                    {t("loading")}
                  </div>
                )}
                {showCitySearchResults && (
                  <div
                    className="weather-locations-search-dropdown-list"
                    role="listbox"
                    aria-label={t("searchForACity") || "Search for a city"}
                  >
                    {citySearchResults.map((city) => {
                      const available = isLocationAvailable(city);
                      const suffix = formatCitySearchResultSuffix(city);
                      const isSelected = selectedLocationKeys.has(
                        locationSelectionKey(city),
                      );
                      return (
                        <div
                          key={cityOptionValue(city)}
                          className={
                            !available
                              ? "weather-locations-search-option is-disabled"
                              : isSelected
                                ? "weather-locations-search-option is-selected"
                                : "weather-locations-search-option is-clickable"
                          }
                          role="option"
                          aria-selected={isSelected}
                          aria-disabled={!available}
                          tabIndex={available && !isSelected ? 0 : -1}
                          onClick={() => {
                            if (available && !isSelected) handleAddCity(city);
                          }}
                          onKeyDown={(e) => {
                            if (!available || isSelected) return;
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleAddCity(city);
                            }
                          }}
                        >
                          <Location24Regular className="weather-locations-search-option-icon" />
                          {available ? (
                            <>
                              <span className="weather-locations-search-option-label">
                                <strong>{city.cityName}</strong>
                                {suffix ? `, ${suffix}` : ""}
                              </span>
                              {isSelected && (
                                <span
                                  className="weather-locations-search-added"
                                  aria-label={`${formatCityLocationLabel(city)} ${t("added") || "Added"}`}
                                >
                                  <Checkmark20Regular />
                                  {t("added") || "Added"}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="weather-locations-search-option-label">
                              {formatCitySearchUnavailableLabel(
                                city,
                                weatherAlertsNotAvailableLabel,
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {showCitySearchNoResults && (
                  <div
                    className="weather-locations-search-hint"
                    role="status"
                  >
                    {t("noMatchingCities") || "No matching cities found"}
                  </div>
                )}
                {showLocationSourceBanner && (
                  <div
                    className="weather-locations-search-banner"
                    role="note"
                  >
                    <Info16Regular className="weather-locations-search-banner-icon" />
                    <span className="weather-locations-search-banner-text">
                      {locationSourceBannerText}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {selectedLocations.length > 0 && (
            <div className="weather-locations-section">
              <h3 className="weather-locations-heading">
                {t("savedLocations") || "Saved locations"} (
                {selectedLocations.length})
              </h3>
              <div className="weather-locations-chips">
                {selectedLocations
                  .slice(0, VISIBLE_CHIPS_COLLAPSED)
                  .map(renderLocationChip)}
                {selectedLocations.length > VISIBLE_CHIPS_COLLAPSED && (
                  <Popover
                    open={locationsMoreOpen}
                    onOpenChange={(_, data) =>
                      setLocationsMoreOpen(Boolean(data.open))
                    }
                    positioning="below-start"
                  >
                    <PopoverTrigger disableButtonEnhancement>
                      <button
                        type="button"
                        className={
                          moreChipHasActiveFilter
                            ? "weather-locations-more is-active"
                            : "weather-locations-more"
                        }
                        aria-expanded={locationsMoreOpen}
                        aria-pressed={moreChipHasActiveFilter}
                        aria-label={`${selectedLocations.length - VISIBLE_CHIPS_COLLAPSED} ${t("more") || "more"} ${t("savedLocations") || "saved locations"}`}
                      >
                        +{selectedLocations.length - VISIBLE_CHIPS_COLLAPSED}{" "}
                        {t("more") || "more"}
                      </button>
                    </PopoverTrigger>
                    <PopoverSurface
                      className="weather-locations-more-popover"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="weather-locations-more-list">
                        {hiddenLocations.map(renderLocationChip)}
                      </div>
                    </PopoverSurface>
                  </Popover>
                )}
              </div>
            </div>
          )}

          {hasLocations && (
            <>
              {alertsError && (
                <Text
                  as="p"
                  className="sc-text-secondary"
                  style={{ color: "#a4262c", marginBottom: 8 }}
                >
                  {alertsError}
                </Text>
              )}

              {(lastRefreshedAt || filteredCards.length > 0) && (
                <div className="weather-alerts-actions">
                  {lastRefreshedAt && (
                    <span className="weather-alerts-last-refreshed">
                      {(() => {
                        const label = t("lastUpdated") || t("lastRefreshed");
                        return !label ||
                          label === "lastUpdated" ||
                          label === "lastRefreshed"
                          ? "Last Update"
                          : label;
                      })()}
                      : {formatRelativeTimeAgo(lastRefreshedAt, relativeNow)}
                    </span>
                  )}
                  {filteredCards.length > 0 && (
                    <button
                      type="button"
                      className={
                        allAlertsExpanded
                          ? "weather-alerts-action-btn is-active"
                          : "weather-alerts-action-btn"
                      }
                      aria-pressed={allAlertsExpanded}
                      onClick={
                        allAlertsExpanded ? collapseAllCards : expandAllCards
                      }
                      disabled={pendingLocationKeys.length > 0}
                    >
                      {allAlertsExpanded ? (
                        <>
                          <ArrowCollapseAll24Regular />
                          {t("collapseAll") || "Collapse all"}
                        </>
                      ) : (
                        <>
                          <ArrowExpandAll24Regular />
                          {t("expandAll") || "Expand all"}
                        </>
                      )}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          </div>

          <div className="alerts-tab-scroll">
          {selectedLocations.length === 0 && (
            <div className="weather-locations-empty">
              <p className="weather-locations-empty-title">
                {t("noLocationsAddedYet") || "No locations added yet"}
              </p>
              <p className="weather-locations-empty-subtitle">
                {t("searchAndAddLocationsForAlerts") ||
                  "Search and add locations to receive weather alerts."}
              </p>
            </div>
          )}

          {hasLocations && (
            <>
          {!alertsLoading &&
            !alertsError &&
            filteredCards.length === 0 &&
            pendingLocationKeys.length === 0 && (
            <div className="weather-alerts-empty">
              <p className="weather-alerts-empty-message">
                {(activeLocationFilterKeys.size === 1 ||
                (activeLocationFilterKeys.size === 0 &&
                  selectedLocations.length === 1)
                  ? t("noActiveWeatherAlertsForSelectedLocation") ||
                    "No active weather alerts for your selected location."
                  : t("noActiveWeatherAlertsForSelectedLocations") ||
                    "No active weather alerts for your selected locations.")}
              </p>
            </div>
          )}

          {filteredCards.length > 0 && (
            <div className="weather-alerts-list-wrap">
              <div className="weather-alerts-list">
                {filteredCards.map((card) => {
                  const translation = cardTranslations[card.key];
                  const fallbackTexts = extractWeatherAlertTexts(card);
                  const showingOriginal = cardShowOriginal.has(card.key);
                  const isExpanded = expandedCardKeys.has(card.key);
                  // Always prefer selected-language text (collapsed + expanded).
                  // "View original message" switches back to source/original.
                  const displayTexts: WeatherAlertTranslatedContent =
                    translation == null
                      ? fallbackTexts
                      : showingOriginal || !translation.hasTranslation
                        ? translation.original
                        : translation.translated;
                  const alertName =
                    displayTexts.title !== "-"
                      ? displayTexts.title
                      : "Weather Alert";
                  const status =
                    displayTexts.status !== "-" ? displayTexts.status : "";
                  // Match pill colors against original English status (not MT text).
                  const statusForColors =
                    translation?.original.status &&
                    translation.original.status !== "-"
                      ? translation.original.status
                      : fallbackTexts.status !== "-"
                        ? fallbackTexts.status
                        : status;
                  const statusColors = getStatusPillColors(statusForColors);
                  const summaryText =
                    displayTexts.summary !== "-" ? displayTexts.summary : "";
                  const detailsText =
                    displayTexts.details !== "-" ? displayTexts.details : "";
                  const categoryLabel = displayOrDash(displayTexts.category);
                  const levelFromTranslation =
                    displayTexts.level !== "-"
                      ? displayTexts.level
                      : getWeatherLevelDisplay(card.result, t);
                  const levelLabel = displayOrDash(levelFromTranslation);
                  const sourceLabel = displayOrDash(card.result.source);
                  const timeLabel = formatActiveTimeForLocale(
                    card.area.startTime,
                    card.area.endTime,
                    weatherLocale,
                  );
                  const locationLabel = [
                    card.area.name && card.area.name !== "-"
                      ? card.area.name
                      : null,
                    getCountryDisplayName(
                      card.result.countryCode,
                      countryNameByCode,
                    ),
                  ]
                    .filter(Boolean)
                    .join(", ");
                  const mapsCoords = resolveWeatherCardMapsCoords(
                    card,
                    selectedLocations,
                  );
                  const mapsQuery =
                    mapsCoords.placeQuery || locationLabel || null;
                  const mapsUrl = mapsQuery
                    ? buildGoogleMapsUrl({
                        latitude: mapsCoords.latitude,
                        longitude: mapsCoords.longitude,
                        query: mapsQuery,
                      })
                    : buildGoogleMapsUrl({
                        latitude: mapsCoords.latitude,
                        longitude: mapsCoords.longitude,
                      });
                  const collapsedSummary =
                    summaryText.length > 180
                      ? `${summaryText.slice(0, 180)}...`
                      : summaryText;
                  const canToggleOriginal =
                    translation?.hasTranslation === true;

                  return (
                    <div
                      key={card.key}
                      className={
                        isExpanded
                          ? "weather-alert-card is-expanded"
                          : "weather-alert-card"
                      }
                    >
                      <div
                        className="weather-alert-card-bar"
                        style={{ backgroundColor: WEATHER_ALERT_BORDER_COLOR }}
                      />
                      <div className="weather-alert-card-content">
                        <div className="weather-alert-card-header">
                          <div className="weather-alert-card-title-row">
                            <Text
                              as="strong"
                              className="weather-alert-card-title"
                            >
                              {alertName}
                            </Text>
                            {status && (
                              <span
                                style={{
                                  ...PILL_STYLES,
                                  backgroundColor: statusColors.pillBg,
                                  color: statusColors.pillText,
                                  flexShrink: 0,
                                }}
                              >
                                {status}
                              </span>
                            )}
                          </div>
                          <div className="weather-alert-card-header-actions">
                            <button
                              type="button"
                              className="weather-alert-card-expand-btn"
                              onClick={() => toggleCardExpanded(card.key)}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? t("collapseAll") || "Collapse"
                                  : t("expandAll") || "Expand"
                              }
                            >
                              {isExpanded ? (
                                <ChevronUp24Regular />
                              ) : (
                                <ChevronDown24Regular />
                              )}
                            </button>
                            <button
                              type="button"
                              className="weather-alert-card-expand-btn weather-alert-card-delete-btn"
                              onClick={() => handleDeleteWeatherAlert(card)}
                              aria-label={t("delete") || "Delete"}
                            >
                              <Delete24Regular />
                            </button>
                          </div>
                        </div>

                        <div className="weather-alert-card-meta">
                          {timeLabel !== "-" && (
                            <div className="weather-alert-card-meta-item">
                              <CalendarLtr20Regular />
                              <span>{timeLabel}</span>
                            </div>
                          )}
                          {locationLabel && (
                            <div className="weather-alert-card-meta-item">
                              <Location20Regular />
                              {mapsUrl ? (
                                <a
                                  className="weather-alert-card-meta-location is-link"
                                  href={mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  {locationLabel}
                                </a>
                              ) : (
                                <span className="weather-alert-card-meta-location">
                                  {locationLabel}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {isExpanded ? (
                          <>
                            <div className="weather-alert-card-facts">
                              <div className="weather-alert-card-fact">
                                <span className="weather-alert-card-fact-label">
                                  {t("weatherAlertCategoryLabel") ||
                                    "Category"}
                                  :
                                </span>{" "}
                                <span className="weather-alert-card-fact-value">
                                  {categoryLabel}
                                </span>
                              </div>
                              <div className="weather-alert-card-fact">
                                <span className="weather-alert-card-fact-label">
                                  {t("weatherAlertLevelLabel") || "Level"}:
                                </span>{" "}
                                <span className="weather-alert-card-fact-value">
                                  {levelLabel}
                                </span>
                              </div>
                              <div className="weather-alert-card-fact">
                                <span className="weather-alert-card-fact-label">
                                  {stripLabelColon(t("sourceLabel")) ||
                                    "Source"}
                                  :
                                </span>{" "}
                                <span className="weather-alert-card-fact-value">
                                  {sourceLabel}
                                </span>
                              </div>
                            </div>

                            {summaryText && (
                              <p className="weather-alert-card-body">
                                {summaryText}
                              </p>
                            )}

                            {detailsText && (
                              <div className="weather-alert-card-section">
                                <h4 className="weather-alert-card-section-title">
                                  {t("additionalInformation") ||
                                    "Additional Information"}
                                </h4>
                                <div className="weather-alert-card-additional">
                                  {detailsText}
                                </div>
                              </div>
                            )}

                            {canToggleOriginal && (
                              <button
                                type="button"
                                className="weather-alert-card-original-link"
                                onClick={() => toggleCardOriginal(card.key)}
                              >
                                {showingOriginal
                                  ? t("showTranslatedText") ||
                                    "Show Translated Text"
                                  : t("viewOriginalMessage") ||
                                    "View original message"}
                              </button>
                            )}
                          </>
                        ) : (
                          collapsedSummary && (
                            <p className="weather-alert-card-body">
                              {collapsedSummary}
                            </p>
                          )
                        )}

                        <div className="weather-alert-card-footer">
                          <Button
                            appearance="primary"
                            className="weather-alert-card-cta"
                            disabled={isSubscriptionOrTrialExpired}
                            onClick={() =>
                              handleCreateSafetyCheckFromCard(card)
                            }
                            style={{
                              opacity: isSubscriptionOrTrialExpired ? 0.6 : 1,
                              pointerEvents: isSubscriptionOrTrialExpired
                                ? "none"
                                : "auto",
                              cursor: isSubscriptionOrTrialExpired
                                ? "not-allowed"
                                : "pointer",
                            }}
                            title={
                              isSubscriptionOrTrialExpired
                                ? subscriptionDisabledTooltip
                                : undefined
                            }
                          >
                            {t("createSafetyCheck") || "Create Safety Check"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
            </>
          )}
          </div>
        </>
      )}

      {/* View Details Popup */}
      <Dialog
        open={detailsDialogOpen}
        onOpenChange={(_, data) => {
          if (!data.open) closeDetailsDialog();
        }}
        modalType="modal"
        aria-labelledby="view-details-weather-title"
      >
        <DialogSurface
          style={{
            width: "700px",
            maxWidth: "92vw",
            minHeight: "400px",
            maxHeight: "85vh",
          }}
        >
          <DialogBody>
            <DialogTitle
              id="view-details-weather-title"
              action={
                <Button
                  appearance="subtle"
                  icon={<Dismiss20Regular />}
                  aria-label={t("close") || "Close"}
                  onClick={closeDetailsDialog}
                />
              }
            >
              {modalContent?.title ||
                viewDetailsCard?.result.description?.localized ||
                "Weather Alert"}
            </DialogTitle>
            <DialogContent
              style={{ overflowY: "auto", maxHeight: "calc(85vh - 160px)" }}
            >
              {viewDetailsCard && (isTranslatingDetails || isOpeningCreateIncident) && (
                <div
                  style={{
                    minHeight: 220,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Spinner
                    size="large"
                    label={
                      isOpeningCreateIncident
                        ? t("openingCreateIncident")
                        : t("loading")
                    }
                  />
                </div>
              )}
              {viewDetailsCard &&
                !isTranslatingDetails &&
                !isOpeningCreateIncident && (
                <>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      marginTop: 4,
                      paddingBottom: 20,
                      borderBottom: "1px solid #e5e5e5",
                    }}
                  >
                    <div
                      style={{
                        flex: "0 0 auto",
                        paddingRight: 20,
                        minWidth: 100,
                      }}
                    >
                      <Text
                        as="span"
                        className="sc-text-small"
                        style={WEATHER_DETAILS_META_LABEL_STYLE}
                      >
                        {t("status")}
                      </Text>
                      <span
                        style={{
                          ...PILL_STYLES,
                          backgroundColor: "#fff4ce",
                          color: "#8a6116",
                        }}
                      >
                        {modalContent?.status || "-"}
                      </span>
                    </div>
                    <div
                      style={{
                        flex: "0 0 auto",
                        paddingLeft: 20,
                        paddingRight: 20,
                        borderLeft: "1px solid #e5e5e5",
                        minWidth: 120,
                      }}
                    >
                      <Text
                        as="span"
                        className="sc-text-small"
                        style={WEATHER_DETAILS_META_LABEL_STYLE}
                      >
                        {stripLabelColon(t("countryLabel"))}
                      </Text>
                      <Text
                        as="p"
                        className="sc-text-normal"
                        style={{ margin: 0 }}
                      >
                        {getCountryWithCode(
                          viewDetailsCard.result.countryCode,
                          countryNameByCode,
                        )}
                      </Text>
                    </div>
                    <div
                      style={{
                        flex: "0 0 auto",
                        paddingLeft: 20,
                        paddingRight: 20,
                        borderLeft: "1px solid #e5e5e5",
                        minWidth: 100,
                      }}
                    >
                      <Text
                        as="span"
                        className="sc-text-small"
                        style={WEATHER_DETAILS_META_LABEL_STYLE}
                      >
                        {stripLabelColon(t("areaLabel"))}
                      </Text>
                      <Text
                        as="p"
                        className="sc-text-normal"
                        style={{ margin: 0 }}
                      >
                        {viewDetailsCard.area.name || "-"}
                      </Text>
                    </div>
                    <div
                      style={{
                        flex: "1 1 220px",
                        paddingLeft: 20,
                        borderLeft: "1px solid #e5e5e5",
                        minWidth: 220,
                      }}
                    >
                      <Text
                        as="span"
                        className="sc-text-small"
                        style={WEATHER_DETAILS_META_LABEL_STYLE}
                      >
                        {stripLabelColon(t("dateLabel"))}
                      </Text>
                      <Text
                        as="p"
                        className="sc-text-normal"
                        style={{ margin: 0 }}
                      >
                        {formatActiveTimeForLocale(
                          viewDetailsCard.area.startTime,
                          viewDetailsCard.area.endTime,
                          weatherLocale,
                        )}
                      </Text>
                    </div>
                  </div>

                  <div style={{ paddingTop: 20, marginBottom: 0 }}>
                    <Text
                      as="strong"
                      className="sc-text-small"
                      style={WEATHER_DETAILS_SECTION_LABEL_STYLE}
                    >
                      {t("summary")}
                    </Text>
                    <Text
                      as="p"
                      className="sc-text-normal"
                      style={{ margin: 0 }}
                    >
                      {modalContent?.summary || "-"}
                    </Text>
                    {viewDetailsCard.result.source && (
                      <Text
                        as="p"
                        className="sc-text-normal"
                        style={{ margin: "8px 0 0" }}
                      >
                        {stripLabelColon(t("sourceLabel"))}:{" "}
                        {viewDetailsCard.result.source}
                      </Text>
                    )}
                  </div>

                  <div style={WEATHER_DETAILS_DIVIDER_STYLE} />

                  <div style={{ marginBottom: 20 }}>
                    <Text
                      as="strong"
                      className="sc-text-small"
                      style={WEATHER_DETAILS_SECTION_LABEL_STYLE}
                    >
                      {t("alertDetails")}
                    </Text>
                    <div
                      className="sc-text-normal"
                      style={{
                        whiteSpace: "pre-wrap",
                        padding: 12,
                        border: "1px solid #e5e5e5",
                        borderRadius: 8,
                        backgroundColor: "#f9f9f9",
                      }}
                    >
                      {modalContent?.details || "-"}
                    </div>
                    {alertDisplayContent?.hasTranslation && (
                      <Button
                        appearance="transparent"
                        style={{ paddingLeft: 0, marginTop: 8 }}
                        onClick={async () => {
                          // "Show Translated Text" → translate all fields for this alert
                          if (showOriginalText && viewDetailsCard) {
                            try {
                              setIsTranslatingDetails(true);
                              const content =
                                await translateWeatherAlertContent(
                                  viewDetailsCard,
                                  getUserTranslatorTarget(language),
                                  { mode: "full" },
                                );
                              setAlertDisplayContent(content);
                              setCardTranslations((prev) => ({
                                ...prev,
                                [viewDetailsCard.key]: content,
                              }));
                            } catch {
                              // keep existing translation if full translate fails
                            } finally {
                              setIsTranslatingDetails(false);
                            }
                            setShowOriginalText(false);
                            return;
                          }
                          setShowOriginalText(true);
                        }}
                      >
                        {detailsToggleLabel}
                      </Button>
                    )}
                  </div>

                  <div>
                    <Text
                      as="strong"
                      className="sc-text-small"
                      style={WEATHER_DETAILS_SECTION_LABEL_STYLE}
                    >
                      {stripLabelColon(t("areaLabel"))}
                    </Text>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Location24Regular />
                      <span className="sc-text-normal">
                        {viewDetailsCard.area.name || "-"}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </DialogContent>
            <DialogActions>
              <Button
                appearance="primary"
                icon={
                  isOpeningCreateIncident ? (
                    <Spinner size="tiny" />
                  ) : (
                    <Add20Filled />
                  )
                }
                disabled={
                  isTranslatingDetails ||
                  !modalContent ||
                  isOpeningCreateIncident
                }
                onClick={() => {
                  if (modalContent && !isOpeningCreateIncident) {
                    setIsOpeningCreateIncident(true);
                    openCreateIncidentWithWeather(modalContent);
                  }
                }}
              >
                {t("createIncident")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
};
WeatherAlertsTabContent.displayName = "WeatherAlertsTabContent";
export default WeatherAlertsTabContent;
