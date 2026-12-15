import React from "react";
import {
  tokens,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Button,
  SearchBox,
  Text,
  Divider,
  Spinner,
  Tooltip,
} from "@fluentui/react-components";
import {
  ChevronDown20Regular,
  Location20Regular,
  Checkmark20Regular,
} from "@fluentui/react-icons";
import { useAppContext } from "../context/AppContext";
import { useTranslation } from "../utils/translations";
import {
  SaveDynamicLocation,
  getManualLocations,
  getUserLocationData,
} from "../service/botService";
import {
  readManualLocationsCache,
  readTeamLocationSource,
  readTenantLocationSource,
  resolveLocationSourceSync,
  writeManualLocationsCache,
  parseLocationSourceFromUserTeamCache,
  LOCATION_SOURCE_UPDATED_EVENT,
  MANUAL_LOCATIONS_UPDATED_EVENT,
  type LocationSource as CachedLocationSource,
} from "../utils/locationCache";

type LocationOption = {
  key: string;
  label: string; // "City, Country"
};

type LocationSource = "office365" | "manual";

type LocationConfig = {
  source: LocationSource | null;
};

const OPTIONS_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const MAX_OPTIONS_TO_KEEP = 5000; // safety cap for very large tenants

function normalizeStr(val: unknown): string {
  return String(val ?? "").trim();
}

function getCityCountryLabel(city: unknown, country: unknown): string | null {
  const c = normalizeStr(city);
  const k = normalizeStr(country);
  if (!c || !k) return null;
  return `${c}, ${k}`;
}

function normalizeLocationLabelForCompare(label: string): string {
  return label.replace(/\s+/g, " ").trim().toLowerCase();
}

function locationLabelsMatch(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const left = normalizeLocationLabelForCompare(String(a ?? ""));
  const right = normalizeLocationLabelForCompare(String(b ?? ""));
  if (!left || !right) return false;
  return left === right;
}

function getBool(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") return val.toLowerCase() === "true";
  if (typeof val === "number") return val === 1;
  return false;
}

function getUserAadObjectIdFromRecord(record: any): string | null {
  const candidates = [
    record?.userAadObjId,
    record?.user_aadobject_id,
    record?.userAadObjectId,
    record?.aadUserId,
    record?.aad_object_id,
    record?.aadObjectId,
    record?.id,
  ];
  for (const c of candidates) {
    const v = normalizeStr(c);
    if (v) return v;
  }
  return null;
}

function getCityFromRecord(record: any): string {
  return (
    normalizeStr(record?.city) ||
    normalizeStr(record?.CITY) ||
    normalizeStr(record?.City) ||
    ""
  );
}

function getCountryFromRecord(record: any): string {
  return (
    normalizeStr(record?.country) ||
    normalizeStr(record?.COUNTRY) ||
    normalizeStr(record?.Country) ||
    ""
  );
}

export interface LocationDropdownProps {
  teamId: string;
  userAadObjId?: string;
}

function getLocationStorageKey(userAadObjId: string): string {
  return `safetyBot_locationSelection_${userAadObjId}`;
}

function getLocationOptionsStorageKey(userAadObjId: string): string {
  return `safetyBot_locationOptions_${userAadObjId}`;
}

function getO365EnabledStorageKey(userAadObjId: string): string {
  return `safetyBot_o365Enabled_${userAadObjId}`;
}

function getProfileLocationStorageKey(userAadObjId: string): string {
  return `safetyBot_profileLocation_${userAadObjId}`;
}

function getManualLocationStorageKey(userAadObjId: string): string {
  return `safetyBot_manualLocationSelection_${userAadObjId}`;
}

function parseLocationConfig(raw: unknown): LocationConfig {
  try {
    if (raw == null) return { source: null };
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const source =
      parsed?.location?.source === "office365" ||
      parsed?.location?.source === "manual"
        ? parsed.location.source
        : null;

    return { source };
  } catch {
    return { source: null };
  }
}

function readStoredSelectionLabel(
  uid: string,
  teamId: string,
  tenantId?: string,
): string | null {
  try {
    const cachedSource =
      (tenantId ? readTenantLocationSource(tenantId) : null) ??
      readTeamLocationSource(teamId) ??
      parseLocationSourceFromUserTeamCache(uid, teamId);
    const key =
      cachedSource === "manual"
        ? getManualLocationStorageKey(uid)
        : getLocationStorageKey(uid);
    const stored = normalizeStr(localStorage.getItem(key));
    return stored || null;
  } catch {
    return null;
  }
}

function isManualSourceOnInit(
  teamId: string,
  userAadObjId: string,
  tenantId?: string,
): boolean {
  if (tenantId && readTenantLocationSource(tenantId) === "manual") return true;
  if (readTeamLocationSource(teamId) === "manual") return true;
  if (parseLocationSourceFromUserTeamCache(userAadObjId, teamId) === "manual") {
    return true;
  }
  return false;
}

const LocationDropdown: React.FC<LocationDropdownProps> = ({
  teamId,
  userAadObjId,
}) => {
  const { state } = useAppContext();
  const { t } = useTranslation();

  const initTenantId = normalizeStr(
    (state.botUserInfo as any)?.tenantid ||
      (state.botUserInfo as any)?.tenant_id ||
      "",
  );

  const initialIsManual = isManualSourceOnInit(
    teamId,
    normalizeStr(userAadObjId),
    initTenantId || undefined,
  );

  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [selectedLabel, setSelectedLabel] = React.useState<string | null>(
    () => {
      try {
        const uid = normalizeStr(userAadObjId);
        if (!uid) return null;
        return readStoredSelectionLabel(uid, teamId, initTenantId || undefined);
      } catch {
        return null;
      }
    },
  );
  // Load cached options SYNCHRONOUSLY on initial render - scan localStorage for any cached options and use most recent
  const loadCachedOptionsSync = (): {
    options: LocationOption[];
    source: "cache" | "none";
  } => {
    try {
      // Scan localStorage for any location options cache (key pattern: safetyBot_locationOptions_*)
      let bestOptions: LocationOption[] = [];
      let bestTimestamp = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("safetyBot_locationOptions_")) {
          try {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            const parsed = JSON.parse(raw) as {
              options?: LocationOption[];
              timestamp?: number;
            };
            const ts =
              typeof parsed?.timestamp === "number" ? parsed.timestamp : 0;
            const isFresh = ts > 0 && Date.now() - ts < OPTIONS_TTL_MS;
            if (
              isFresh &&
              Array.isArray(parsed?.options) &&
              parsed.options.length > 0 &&
              ts > bestTimestamp
            ) {
              bestOptions = parsed.options.slice(0, MAX_OPTIONS_TO_KEEP);
              bestTimestamp = ts;
            }
          } catch (e) {
            // skip invalid entries
          }
        }
      }
      return {
        options: bestOptions,
        source: bestOptions.length > 0 ? "cache" : "none",
      };
    } catch (e) {
      return { options: [], source: "none" };
    }
  };
  const initialCache = initialIsManual
    ? { options: [] as LocationOption[], source: "none" as const }
    : loadCachedOptionsSync();
  const [options, setOptions] = React.useState<LocationOption[]>(
    initialCache.options,
  );
  const [isOptionsLoading, setIsOptionsLoading] = React.useState(false);
  const [optionsSource, setOptionsSource] = React.useState<
    "none" | "cache" | "computed"
  >(initialCache.source);
  const [cachedProfileLocation, setCachedProfileLocation] = React.useState<
    string | null
  >(() => {
    // Best-effort instant hydration: if tenantId isn't ready yet, we'll refresh later.
    return null;
  });
  const [cachedO365Enabled, setCachedO365Enabled] = React.useState<
    boolean | null
  >(() => {
    try {
      const uid =
        normalizeStr(userAadObjId) ||
        normalizeStr(state.botUserInfo?.user_aadobject_id);
      if (!uid) return null;
      const raw = localStorage.getItem(getO365EnabledStorageKey(uid));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        enabled?: boolean;
        timestamp?: number;
      };
      const ts = typeof parsed?.timestamp === "number" ? parsed.timestamp : 0;
      const isFresh = ts > 0 && Date.now() - ts < OPTIONS_TTL_MS;
      if (!isFresh) return null;
      return Boolean(parsed?.enabled);
    } catch (e) {
      return null;
    }
  });
  const hasUserSelectedRef = React.useRef(false);
  const buildRef = React.useRef<{
    tenantId: string;
    listLen: number;
    startedAt: number;
  } | null>(null);

  // We no longer read FILTER_ENABLED from teamInfo; it comes from getUserLocationData API.
  const [filterEnabledFromApi, setFilterEnabledFromApi] = React.useState<
    boolean | null
  >(null);
  const [manualLocations, setManualLocations] = React.useState<
    Array<{ country: string; city: string; department?: string | null }>
  >(() => readManualLocationsCache(teamId));

  const currentUserAadObjId = React.useMemo(() => {
    return (
      normalizeStr(userAadObjId) ||
      normalizeStr(state.botUserInfo?.user_aadobject_id) ||
      ""
    );
  }, [state.botUserInfo, userAadObjId]);

  const currentTeamInfo = React.useMemo(() => {
    const teams = Array.isArray(state.userTeamData) ? state.userTeamData : [];
    return (
      teams.find((team: any) => normalizeStr(team?.teamId) === teamId) ||
      teams[0] ||
      null
    );
  }, [state.userTeamData, teamId]);
  const currentTenantId = normalizeStr(
    (currentTeamInfo as any)?.tenant_id ||
      (state.botUserInfo as any)?.tenantid ||
      (state.botUserInfo as any)?.tenant_id ||
      "",
  );

  // Removed currentUserRecord and profileLocationLabel - no longer using allTenantUsers
  // We rely on dynamicLocation, botUserProfileLocationLabel, and cachedProfileLocation instead

  // Some environments may already have city/country on botUserInfo; use it as an immediate fallback if present.
  const botUserProfileLocationLabel = React.useMemo(() => {
    const u: any = state.botUserInfo as any;
    return getCityCountryLabel(getCityFromRecord(u), getCountryFromRecord(u));
  }, [state.botUserInfo]);

  // Load cached profile location instantly so header label doesn't wait for tenant user load.
  React.useEffect(() => {
    // Load cached profile location (fast) so header label doesn't wait.
    if (!currentUserAadObjId) return;
    try {
      const raw = localStorage.getItem(
        getProfileLocationStorageKey(currentUserAadObjId),
      );
      if (!raw) return;
      const parsed = JSON.parse(raw) as { label?: string; timestamp?: number };
      const ts = typeof parsed?.timestamp === "number" ? parsed.timestamp : 0;
      const isFresh = ts > 0 && Date.now() - ts < OPTIONS_TTL_MS;
      const label = normalizeStr(parsed?.label);
      if (isFresh && label) {
        setCachedProfileLocation(label);
      }
    } catch (e) {
      // ignore
    }
  }, [currentUserAadObjId]);

  // Cache botUserProfileLocationLabel when available
  React.useEffect(() => {
    if (!currentUserAadObjId) return;
    try {
      const key = getProfileLocationStorageKey(currentUserAadObjId);
      if (botUserProfileLocationLabel) {
        localStorage.setItem(
          key,
          JSON.stringify({
            timestamp: Date.now(),
            label: botUserProfileLocationLabel,
          }),
        );
        setCachedProfileLocation(botUserProfileLocationLabel);
      }
    } catch (e) {
      // ignore
    }
  }, [currentUserAadObjId, botUserProfileLocationLabel]);

  const effectiveIsO365Enabled = filterEnabledFromApi ?? cachedO365Enabled;
  const locationConfig = React.useMemo(
    () => parseLocationConfig((currentTeamInfo as any)?.INTEGRATION_CONFIGURE),
    [currentTeamInfo],
  );
  const teamFilterEnabled = getBool((currentTeamInfo as any)?.FILTER_ENABLED);
  const configuredLocationSource: LocationSource | null = React.useMemo(
    () =>
      resolveLocationSourceSync({
        teamId,
        userAadObjId: currentUserAadObjId,
        dbSource: locationConfig.source as CachedLocationSource | null,
        teamFilterEnabled,
        effectiveIsO365Enabled: Boolean(effectiveIsO365Enabled),
        tenantId: currentTenantId || undefined,
      }),
    [
      teamId,
      currentUserAadObjId,
      locationConfig.source,
      teamFilterEnabled,
      effectiveIsO365Enabled,
      currentTenantId,
    ],
  );

  const manualLocationOptions = React.useMemo<LocationOption[]>(() => {
    const map = new Map<string, LocationOption>();
    for (const location of manualLocations) {
      const label = getCityCountryLabel(location.city, location.country);
      if (!label) continue;
      const key = label.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { key, label });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
    );
  }, [manualLocations]);
  // Priority: 1) DYNAMIC_LOCATION from DB (botUserInfo), 2) Profile city/country, 3) Cached
  const dynamicLocation = React.useMemo(() => {
    const dynLoc = normalizeStr((state.botUserInfo as any)?.DYNAMIC_LOCATION);
    return dynLoc || null;
  }, [state.botUserInfo]);
  const o365ProfileLocationLabel =
    botUserProfileLocationLabel || cachedProfileLocation;
  const effectiveProfileLocationLabel =
    configuredLocationSource === "manual"
      ? dynamicLocation || o365ProfileLocationLabel
      : o365ProfileLocationLabel;

  React.useEffect(() => {
    const onSourceUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          tenantId?: string;
          teamId?: string;
          source?: CachedLocationSource;
        }>
      ).detail;
      if (
        detail?.tenantId &&
        currentTenantId &&
        detail.tenantId !== currentTenantId
      ) {
        return;
      }
      if (
        !detail?.tenantId &&
        detail?.teamId &&
        detail.teamId !== teamId
      ) {
        return;
      }
      if (detail?.source !== "office365") return;

      hasUserSelectedRef.current = false;
      try {
        if (currentUserAadObjId) {
          const o365Stored = normalizeStr(
            localStorage.getItem(getLocationStorageKey(currentUserAadObjId)),
          );
          setSelectedLabel(o365Stored || o365ProfileLocationLabel || null);
          hasUserSelectedRef.current = Boolean(o365Stored);
        }
      } catch {
        setSelectedLabel(o365ProfileLocationLabel || null);
      }
    };

    window.addEventListener(LOCATION_SOURCE_UPDATED_EVENT, onSourceUpdated);
    return () => {
      window.removeEventListener(LOCATION_SOURCE_UPDATED_EVENT, onSourceUpdated);
    };
  }, [teamId, currentTenantId, currentUserAadObjId, o365ProfileLocationLabel]);

  const isMountedRef = React.useRef(true);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshManualLocations = React.useCallback(async () => {
    if (!currentTenantId) return;
    try {
      const locations = await getManualLocations(currentTenantId);
      if (!isMountedRef.current) return;
      setManualLocations(locations);
      writeManualLocationsCache(teamId, currentTenantId, locations, false);
    } catch {
      // keep cached list on failure
    }
  }, [currentTenantId, teamId]);

  React.useEffect(() => {
    if (configuredLocationSource !== "manual") {
      return;
    }
    if (!currentTenantId) return;

    refreshManualLocations();
  }, [configuredLocationSource, currentTenantId, refreshManualLocations]);

  React.useEffect(() => {
    const onManualLocationsUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ teamId?: string; tenantId?: string }>)
        .detail;
      if (detail?.teamId && detail.teamId !== teamId) return;
      if (configuredLocationSource !== "manual") return;

      const cached = readManualLocationsCache(teamId, currentTenantId);
      if (cached.length > 0) {
        setManualLocations(cached);
      }
      if (currentTenantId) {
        refreshManualLocations();
      }
    };

    window.addEventListener(
      MANUAL_LOCATIONS_UPDATED_EVENT,
      onManualLocationsUpdated,
    );
    return () => {
      window.removeEventListener(
        MANUAL_LOCATIONS_UPDATED_EVENT,
        onManualLocationsUpdated,
      );
    };
  }, [
    teamId,
    currentTenantId,
    configuredLocationSource,
    refreshManualLocations,
  ]);

  // Store location data from GetUserLocationData API (works for both admin and non-admin)
  const [locationData, setLocationData] = React.useState<any[]>([]);

  // Load location data from API on page load (works for all users, not just admin)
  React.useEffect(() => {
    if (!currentUserAadObjId) return;
    if (configuredLocationSource === "manual") return;

    let cancelled = false;
    const loadLocationData = async () => {
      try {
        console.log("🔍 Loading location data for teamId:", teamId);
        if (!currentUserAadObjId) return;
        const data = await getUserLocationData(
          teamId,
          currentUserAadObjId,
          false,
          (freshData) => {
            if (cancelled || !isMountedRef.current) return;
            if (freshData && Array.isArray(freshData.locationData)) {
              console.log(
                `✅ Location data received via callback: ${freshData.locationData.length} items`,
                freshData.locationData.slice(0, 3),
              );
              setLocationData(freshData.locationData);
              setFilterEnabledFromApi(
                freshData.filterEnabled == null
                  ? null
                  : getBool(freshData.filterEnabled),
              );
              try {
                if (currentUserAadObjId) {
                  localStorage.setItem(
                    getO365EnabledStorageKey(currentUserAadObjId),
                    JSON.stringify({
                      timestamp: Date.now(),
                      enabled: getBool(freshData.filterEnabled),
                    }),
                  );
                }
              } catch (e) {
                // ignore
              }
            }
          },
        );
        if (cancelled || !isMountedRef.current) return;
        if (data && Array.isArray(data.locationData)) {
          console.log(
            `✅ Location data received: ${data.locationData.length} items`,
            data.locationData.slice(0, 3),
          );
          setLocationData(data.locationData);
          setFilterEnabledFromApi(
            data.filterEnabled == null ? null : getBool(data.filterEnabled),
          );
        } else {
          console.warn(
            "⚠️ No location data received or data is not an array:",
            data,
          );
        }
      } catch (e) {
        console.error("❌ Error loading location data:", e);
      }
    };

    loadLocationData();
    return () => {
      cancelled = true;
    };
  }, [teamId, currentUserAadObjId, configuredLocationSource]);

  // Load cached location options IMMEDIATELY on mount (not just when popover opens) so list is ready instantly.
  React.useEffect(() => {
    if (!currentUserAadObjId) return;
    if (configuredLocationSource === "manual") return;
    try {
      const raw = localStorage.getItem(
        getLocationOptionsStorageKey(currentUserAadObjId),
      );
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        options?: LocationOption[];
        timestamp?: number;
      };
      const ts = typeof parsed?.timestamp === "number" ? parsed.timestamp : 0;
      const isFresh = ts > 0 && Date.now() - ts < OPTIONS_TTL_MS;
      if (
        isFresh &&
        Array.isArray(parsed?.options) &&
        parsed.options.length > 0
      ) {
        setOptions(parsed.options.slice(0, MAX_OPTIONS_TO_KEEP));
        setOptionsSource("cache");
      }
    } catch (e) {
      // ignore
    }
  }, [currentUserAadObjId, configuredLocationSource]);

  // Build location options from GetUserLocationData API immediately when data is loaded (works for all users, not just admin)
  React.useEffect(() => {
    if (configuredLocationSource === "manual") return;

    // If we already have cached options loaded, skip computation entirely
    if (optionsSource === "cache" && options.length > 0) {
      console.log("✅ Using cached options, skipping computation");
      return;
    }

    // Use locationData from API only
    if (!Array.isArray(locationData) || locationData.length === 0) {
      // No location data yet - but if we have cached options, we're good. Otherwise wait.
      if (options.length === 0) {
        console.log("⏳ Waiting for location data...");
      }
      return;
    }

    // Avoid restarting a build if we're already building for this same dataset.
    if (
      buildRef.current &&
      buildRef.current.tenantId === teamId &&
      buildRef.current.listLen === locationData.length &&
      isOptionsLoading
    ) {
      console.log("⏸️ Already processing this dataset, skipping...");
      return;
    }

    // If we already computed options for this dataset, skip
    if (
      buildRef.current &&
      buildRef.current.tenantId === teamId &&
      buildRef.current.listLen === locationData.length &&
      options.length > 0 &&
      optionsSource === "computed"
    ) {
      console.log("✅ Options already computed for this dataset");
      return;
    }

    let cancelled = false;
    setIsOptionsLoading(true);
    buildRef.current = {
      tenantId: teamId,
      listLen: locationData.length,
      startedAt: Date.now(),
    };

    // Process synchronously since it's usually a small dataset
    const map = new Map<string, LocationOption>();

    // Process location data - it has COUNTRY, CITY, STATE, DEPARTMENT fields
    console.log(`🔄 Processing ${locationData.length} location data items...`);
    let processedCount = 0;
    let skippedCount = 0;

    for (const item of locationData) {
      if (cancelled) break;

      // Extract city and country from the location data - try multiple field name variations
      const city = normalizeStr(item?.CITY || item?.city || item?.City);
      const country = normalizeStr(
        item?.COUNTRY || item?.country || item?.Country,
      );
      const label = getCityCountryLabel(city, country);

      if (!label) {
        skippedCount++;
        if (processedCount === 0 && skippedCount <= 3) {
          console.log("⚠️ Skipped item (no city/country):", item);
        }
        continue;
      }
      const key = label.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { key, label });
        processedCount++;
        if (map.size >= MAX_OPTIONS_TO_KEEP) {
          break;
        }
      }
    }

    console.log(
      `📊 Processed: ${processedCount} unique locations, skipped: ${skippedCount} items`,
    );

    // Final sort + cache write
    try {
      const next = Array.from(map.values()).sort((a, b) =>
        a.label.localeCompare(b.label, undefined, { sensitivity: "base" }),
      );
      console.log(
        `✅ Processed ${next.length} location options from ${locationData.length} location data items`,
      );
      setOptions(next);
      setOptionsSource("computed");
      setIsOptionsLoading(false);
      try {
        if (currentUserAadObjId) {
          localStorage.setItem(
            getLocationOptionsStorageKey(currentUserAadObjId),
            JSON.stringify({ timestamp: Date.now(), options: next }),
          );
        }
      } catch (e) {
        // ignore
      }
    } catch (e) {
      console.error("Error processing location options:", e);
      setIsOptionsLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [locationData, currentUserAadObjId, configuredLocationSource]);

  // Always seed at least the user's own location so the list doesn't look empty.
  const seededOptions = React.useMemo<LocationOption[]>(() => {
    if (options.length > 0) return options;
    if (effectiveProfileLocationLabel) {
      const key = effectiveProfileLocationLabel.toLowerCase();
      return [{ key, label: effectiveProfileLocationLabel }];
    }
    return [];
  }, [options, effectiveProfileLocationLabel]);

  const availableLocationOptions =
    configuredLocationSource === "manual" ? manualLocationOptions : seededOptions;
  const selectedManualLocationLabel = React.useMemo(() => {
    const label = normalizeStr(selectedLabel);
    if (!label) return null;
    return manualLocationOptions.some(
      (option) => option.label.toLowerCase() === label.toLowerCase(),
    )
      ? label
      : null;
  }, [manualLocationOptions, selectedLabel]);

  const filteredOptions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return availableLocationOptions;
    return availableLocationOptions.filter((o) =>
      o.label.toLowerCase().includes(q),
    );
  }, [availableLocationOptions, search]);

  // Initialize from localStorage (fast) when enabled (but don't override a user selection within the session).
  React.useEffect(() => {
    if (!configuredLocationSource) return;
    if (
      configuredLocationSource === "office365" &&
      !effectiveIsO365Enabled
    ) {
      return;
    }
    if (hasUserSelectedRef.current) return;
    if (!currentUserAadObjId) return;
    try {
      const key =
        configuredLocationSource === "manual"
          ? getManualLocationStorageKey(currentUserAadObjId)
          : getLocationStorageKey(currentUserAadObjId);
      const stored = normalizeStr(localStorage.getItem(key));
      if (stored) {
        hasUserSelectedRef.current = true;
        setSelectedLabel(stored);
      } else if (configuredLocationSource === "manual") {
        setSelectedLabel(null);
      }
    } catch (e) {
      // ignore storage errors (private mode, blocked storage, etc.)
    }
  }, [configuredLocationSource, effectiveIsO365Enabled, currentUserAadObjId]);

  // Set default selection from profile location when enabled (but don't override a stored or user-made selection within the session).
  React.useEffect(() => {
    if (!configuredLocationSource) {
      setSelectedLabel(null);
      setSearch("");
      hasUserSelectedRef.current = false;
      // Best effort cleanup of stored selection when integration is off (avoids stale UI if toggled).
      try {
        if (currentUserAadObjId) {
          localStorage.removeItem(getLocationStorageKey(currentUserAadObjId));
        }
      } catch (e) {
        // ignore
      }
      return;
    }

    if (configuredLocationSource === "manual") {
      setSearch("");
      hasUserSelectedRef.current = false;
      try {
        if (currentUserAadObjId) {
          const stored = normalizeStr(
            localStorage.getItem(getManualLocationStorageKey(currentUserAadObjId)),
          );
          setSelectedLabel(stored || null);
          hasUserSelectedRef.current = Boolean(stored);
        }
      } catch (e) {
        setSelectedLabel(null);
      }
      return;
    }

    if (configuredLocationSource === "office365") {
      setSearch("");
      hasUserSelectedRef.current = false;
      try {
        if (currentUserAadObjId) {
          const o365Stored = normalizeStr(
            localStorage.getItem(getLocationStorageKey(currentUserAadObjId)),
          );
          setSelectedLabel(o365Stored || o365ProfileLocationLabel || null);
          hasUserSelectedRef.current = Boolean(o365Stored);
        } else {
          setSelectedLabel(o365ProfileLocationLabel || null);
        }
      } catch {
        setSelectedLabel(o365ProfileLocationLabel || null);
      }
      return;
    }

    if (!effectiveIsO365Enabled) {
      setSelectedLabel(null);
      setSearch("");
      hasUserSelectedRef.current = false;
      return;
    }

    if (!hasUserSelectedRef.current) {
      setSelectedLabel(o365ProfileLocationLabel || null);
    }
  }, [
    configuredLocationSource,
    effectiveIsO365Enabled,
    o365ProfileLocationLabel,
    currentUserAadObjId,
  ]);

  /** Label used for trigger + checkmark (must stay in sync). */
  const activeLocationLabel = React.useMemo(() => {
    if (!configuredLocationSource) return "";
    if (configuredLocationSource === "manual") {
      return (
        normalizeStr(selectedLabel) ||
        normalizeStr(dynamicLocation) ||
        selectedManualLocationLabel ||
        ""
      );
    }
    if (effectiveIsO365Enabled === false) return "";
    return normalizeStr(selectedLabel || effectiveProfileLocationLabel || "");
  }, [
    configuredLocationSource,
    dynamicLocation,
    effectiveIsO365Enabled,
    effectiveProfileLocationLabel,
    selectedManualLocationLabel,
    selectedLabel,
  ]);

  const triggerLabel = React.useMemo(() => {
    if (!configuredLocationSource) return "";
    if (configuredLocationSource === "manual") {
      return activeLocationLabel || t("selectLocation");
    }
    if (effectiveIsO365Enabled === false) return t("locationUnavailable");
    // If integration state is unknown but we have a stored label, show it immediately.
    if (effectiveIsO365Enabled == null && activeLocationLabel) {
      return activeLocationLabel;
    }
    if (!effectiveProfileLocationLabel) return t("locationNotSet");
    return activeLocationLabel || t("locationNotSet");
  }, [
    activeLocationLabel,
    configuredLocationSource,
    effectiveIsO365Enabled,
    effectiveProfileLocationLabel,
    t,
  ]);

  if (!configuredLocationSource) {
    return null;
  }

  const helperRowStyle: React.CSSProperties = {
    display: "flex",
    gap: 10,
    alignItems: "flex-start",
  };
  const helperIconStyle: React.CSSProperties = {
    marginTop: 2,
    width: 20,
    height: 20,
    minWidth: 20,
  };

  return (
    <Popover
      open={open}
      onOpenChange={(_, data) => setOpen(Boolean(data.open))}
      positioning="below-start"
    >
      <PopoverTrigger disableButtonEnhancement>
        <Tooltip content={triggerLabel} relationship="label">
          <Button
            className="locationDropdownTrigger"
            data-track-module="Header"
            data-track-action="Change Location"
            appearance="subtle"
            size="small"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              padding: "6px 10px",
              borderRadius: 8,
              backgroundColor: tokens.colorNeutralBackground1,
             // border: "1px solid rgba(0,0,0,0.06)",
              boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
              whiteSpace: "nowrap",
            }}
          >
            <Location20Regular />
            <Text size={300} weight="semibold">
              {triggerLabel}
            </Text>
            <ChevronDown20Regular />
          </Button>
        </Tooltip>
      </PopoverTrigger>

      <PopoverSurface style={{ width: 380, padding: 12 }}>
        {configuredLocationSource === "manual" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <SearchBox
              value={search}
              onChange={(_, data) => setSearch(data.value)}
              placeholder={t("locationSearchPlaceholder")}
              aria-label={t("locationSearchPlaceholder")}
            />

            <div style={{ maxHeight: 320, overflowY: "auto" }}>
              {availableLocationOptions.length > 0 &&
                filteredOptions.slice(0, 200).map((opt) => {
                  const isSelected = locationLabelsMatch(
                    activeLocationLabel,
                    opt.label,
                  );
                  return (
                    <Button
                      key={opt.key}
                      appearance={isSelected ? "primary" : "subtle"}
                      size="small"
                      onClick={async () => {
                        hasUserSelectedRef.current = true;
                        setSelectedLabel(opt.label);
                        try {
                          if (currentUserAadObjId) {
                            localStorage.setItem(
                              getManualLocationStorageKey(currentUserAadObjId),
                              opt.label,
                            );
                            await SaveDynamicLocation(
                              currentUserAadObjId,
                              opt.label,
                              configuredLocationSource,
                            );
                          }
                        } catch (e) {
                          console.error("Error saving location to server:", e);
                        }
                        setOpen(false);
                      }}
                      style={{
                        width: "100%",
                        justifyContent: "space-between",
                        marginBottom: 4,
                        height: 30,
                        fontSize: 14,
                      }}
                    >
                      <span>{opt.label}</span>
                      {isSelected && (
                        <Checkmark20Regular
                          style={{ flexShrink: 0, color: "#fff" }}
                        />
                      )}
                    </Button>
                  );
                })}
              {availableLocationOptions.length === 0 && (
                <Text size={300} style={{ color: tokens.colorNeutralForeground2 }}>
                  {t("noLocationsConfigured")}
                </Text>
              )}
              {availableLocationOptions.length > 0 &&
                filteredOptions.length === 0 && (
                  <Text size={300} style={{ color: tokens.colorNeutralForeground2 }}>
                    {t("noLocationsFound") || "No locations found"}
                  </Text>
                )}
            </div>
          </div>
        ) : effectiveIsO365Enabled === false ? (
          <div style={helperRowStyle}>
            <Location20Regular style={helperIconStyle} />
            <Text size={300}>{t("locationUnavailableHelp")}</Text>
          </div>
        ) : effectiveIsO365Enabled == null ? (
          <div style={helperRowStyle}>
            <Location20Regular style={helperIconStyle} />
            <Text size={300}>{t("loading")}</Text>
          </div>
        ) : !effectiveProfileLocationLabel ? (
          <div style={helperRowStyle}>
            <Location20Regular style={helperIconStyle} />
            <Text size={300}>{t("locationNotFoundHelp")}</Text>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <SearchBox
              value={search}
              onChange={(_, data) => setSearch(data.value)}
              placeholder={t("locationSearchPlaceholder")}
              aria-label={t("locationSearchPlaceholder")}
            />

            <div style={{ maxHeight: 320, overflowY: "auto" }}>
              {/* Show loading only if we don't have options yet */}
              {availableLocationOptions.length === 0 &&
                (isOptionsLoading || locationData.length === 0) && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "16px",
                      justifyContent: "center",
                    }}
                  >
                    <Spinner size="small" />
                    <Text size={300} style={{ color: tokens.colorNeutralForeground2 }}>
                      {t("loading")}
                    </Text>
                  </div>
                )}
              {/* Always show options if we have them (from cache or computed) */}
              {availableLocationOptions.length > 0 &&
                filteredOptions.slice(0, 200).map((opt) => {
                  const isSelected = locationLabelsMatch(
                    activeLocationLabel,
                    opt.label,
                  );
                  return (
                    <Button
                      key={opt.key}
                      appearance={isSelected ? "primary" : "subtle"}
                      size="small"
                      onClick={async () => {
                        hasUserSelectedRef.current = true;
                        setSelectedLabel(opt.label);
                        // Persist selection for faster initial render next time
                        try {
                          if (currentUserAadObjId) {
                            localStorage.setItem(
                              getLocationStorageKey(currentUserAadObjId),
                              opt.label,
                            );
                            // Save to server
                            try {
                              await SaveDynamicLocation(
                                currentUserAadObjId,
                                opt.label,
                                configuredLocationSource,
                              );
                            } catch (e) {
                              console.error(
                                "Error saving location to server:",
                                e,
                              );
                              // Don't block UI if server save fails - localStorage is already saved
                            }
                          }
                        } catch (e) {
                          // ignore
                        }
                        setOpen(false);
                      }}
                      style={{
                        width: "100%",
                        justifyContent: "space-between",
                        marginBottom: 4,
                        height: 30,
                        fontSize: 14,
                      }}
                    >
                      <span>{opt.label}</span>
                      {isSelected && (
                        <Checkmark20Regular
                          style={{ flexShrink: 0, color: "#fff" }}
                        />
                      )}
                    </Button>
                  );
                })}
              {filteredOptions.length === 0 &&
                !isOptionsLoading &&
                locationData.length > 0 && (
                  <Text size={300} style={{ color: tokens.colorNeutralForeground2 }}>
                    {t("noLocationsFound") || "No locations found"}
                  </Text>
                )}
            </div>
          </div>
        )}
      </PopoverSurface>
    </Popover>
  );
};

LocationDropdown.displayName = "LocationDropdown";

export default LocationDropdown;
