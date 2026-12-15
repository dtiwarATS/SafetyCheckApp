/**
 * Travel Alerts tab: Weather-like search + chips + advisory cards.
 * Locations from CountryList/CityList (Travel-only API). No O365/Manual source.
 * U.S. cities → IPAWS (server); other cities → parent-country State Dept advisory.
 */
import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Spinner,
  Text,
  Toaster,
  Toast,
  ToastTitle,
  useId,
  useToastController,
} from "@fluentui/react-components";
import {
  ArrowCollapseAll24Regular,
  ArrowExpandAll24Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import { useAppContext } from "../context/AppContext";
import { useIsSubscriptionOrTrialExpired } from "../hooks/useIsSubscriptionOrTrialExpired";
import {
  getTravelAdvisoryByTeam,
  saveTravelAdvisorySelection,
  deleteAdvisoryAlert,
  getDismissedAdvisoryAlerts,
} from "../service/botService";
import type { TravelAdvisory } from "../service/travelAdvisoryService";
import { getLatestSyncedAt } from "../service/travelAdvisoryService";
import {
  isTravelAdvisoryActiveAndReal,
  mapTravelAdvisoryToCardModel,
} from "../utils/travelAdvisoryCardModel";
import {
  clearTravelAdvisoryTranslationCaches,
  extractTravelAdvisoryTexts,
  getUserTranslatorTarget,
  getCachedTravelAdvisoryTranslation,
  translateTravelAdvisoryContent,
  type TravelAdvisoryDisplayContent,
} from "../utils/travelAdvisoryTranslation";
import { isUiLanguageEnglish } from "../utils/weatherAlertTranslation";
import { formatRelativeTimeAgo } from "../utils/localeFormat";
import { useRelativeTimeTick } from "../utils/useRelativeTimeTick";
import UnifiedAlertCard from "./UnifiedAlertCard";
import TravelAdvisoryLocationSelector, {
  travelLocationKey,
  collapseTravelLocationSelections,
  type TravelLocationSelection,
} from "./TravelAdvisoryLocationSelector";

function isUsCountryCode(code: string | undefined): boolean {
  const c = String(code || "")
    .trim()
    .toUpperCase();
  return c === "US" || c === "USA" || c === "UNITED STATES";
}

function advisoryMatchesLocationFilter(
  adv: TravelAdvisory,
  loc: TravelLocationSelection,
): boolean {
  const code = String(loc.countryCode || "")
    .trim()
    .toUpperCase();
  const advCode = String(adv.countryCode || "")
    .trim()
    .toUpperCase();
  const city = String(loc.cityName || "").trim();
  const locKey = travelLocationKey(loc);
  const advLocKey =
    adv.LocationKey != null ? String(adv.LocationKey) : null;

  if (isUsCountryCode(code) && city) {
    return advLocKey === locKey;
  }
  if (isUsCountryCode(code) && !city) {
    return (
      (advCode === "US" || advCode === "USA") &&
      (advLocKey == null || advLocKey === "" || advLocKey === "US||")
    );
  }
  return advCode === code;
}

function isTravelAdvisoryDismissed(
  adv: TravelAdvisory,
  dismissed: Set<string>,
): boolean {
  if (dismissed.size === 0) return false;
  if (adv.id != null && dismissed.has(String(adv.id))) return true;
  const locKey =
    adv.LocationKey != null ? String(adv.LocationKey).trim() : "";
  if (locKey && dismissed.has(`lk:${locKey}`)) return true;
  const code = String(adv.countryCode || "")
    .trim()
    .toUpperCase();
  if (!locKey && code && dismissed.has(`cc:${code}`)) return true;
  return false;
}

interface AlertsTabContentProps {
  teamId: string;
  userId: string;
  tenantId?: string;
}

export type { TravelLocationSelection };

export const AlertsTabContent: React.FC<AlertsTabContentProps> = ({
  teamId: _teamId,
  userId,
  tenantId,
}) => {
  const { t, language } = useTranslation();
  const relativeNow = useRelativeTimeTick(30_000);
  const {
    state: appState,
    setCreateIncidentIntent,
    setHideNewCreateIncidentForm,
    setShowCreateIncident,
  } = useAppContext();
  const isSubscriptionOrTrialExpired = useIsSubscriptionOrTrialExpired();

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

  const [selectedLocations, setSelectedLocations] = useState<
    TravelLocationSelection[]
  >([]);
  const [advisories, setAdvisories] = useState<TravelAdvisory[]>([]);
  const [advisoriesLoading, setAdvisoriesLoading] = useState(true);
  const [advisoriesError, setAdvisoriesError] = useState<string | null>(null);
  const [initialLoadInProgress, setInitialLoadInProgress] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date | null>(null);
  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<Set<string>>(
    () => new Set(),
  );

  const [activeLocationFilterKeys, setActiveLocationFilterKeys] = useState<
    Set<string>
  >(() => new Set());
  const [pendingLocationKeys, setPendingLocationKeys] = useState<string[]>([]);
  const pendingLocationKeysRef = useRef<string[]>([]);
  const expandTranslateRequestedRef = useRef<Set<string>>(new Set());
  const [expandedCardKeys, setExpandedCardKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const [cardTranslations, setCardTranslations] = useState<
    Record<string, TravelAdvisoryDisplayContent>
  >({});
  const [cardShowOriginal, setCardShowOriginal] = useState<Set<string>>(
    () => new Set(),
  );
  const [alertPendingDelete, setAlertPendingDelete] = useState<{
    raw: TravelAdvisory;
    title: string;
  } | null>(null);

  const toasterId = useId("travel-alerts-toaster");
  const { dispatchToast } = useToastController(toasterId);
  const selectedLocationsRef = useRef<TravelLocationSelection[]>([]);
  const persistInFlightRef = useRef(false);
  const persistQueuedRef = useRef<TravelLocationSelection[] | null>(null);
  const selectionEpochRef = useRef(0);
  const pendingCollapsePersistRef = useRef<TravelLocationSelection[] | null>(
    null,
  );
  /** Pending chip keys owned by the in-flight save (cleared when that save finishes). */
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

  const mapLocationSelections = useCallback(
    (
      rows: Array<{
        countryCode?: string;
        countryName?: string;
        cityName?: string;
        state?: string | null;
        latitude?: number | null;
        longitude?: number | null;
      }>,
    ): TravelLocationSelection[] =>
      collapseTravelLocationSelections(
        rows.map((l) => ({
          countryCode: String(l.countryCode || "").trim(),
          countryName: l.countryName,
          cityName: l.cityName || "",
          state: l.state ?? null,
          latitude: l.latitude ?? null,
          longitude: l.longitude ?? null,
        })),
      ),
    [],
  );

  const filterAdvisoriesForLocations = useCallback(
    (list: TravelAdvisory[], locations: TravelLocationSelection[]) => {
      if (locations.length === 0) return [];
      return list.filter((adv) =>
        locations.some((loc) => advisoryMatchesLocationFilter(adv, loc)),
      );
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setInitialLoadInProgress(true);
    setAdvisoriesLoading(true);
    setAdvisoriesError(null);

    if (!effectiveTenantId) {
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      getTravelAdvisoryByTeam(effectiveTenantId, "Travel"),
      getDismissedAdvisoryAlerts(effectiveTenantId, "Travel"),
    ])
      .then(([data, dismissedKeys]) => {
        if (cancelled) return;
        setDismissedAlertKeys(new Set(dismissedKeys));
        const locations: TravelLocationSelection[] = Array.isArray(
          data?.locationSelections,
        )
          ? data.locationSelections.map((l) => ({
              countryCode: String(l.countryCode || "").trim(),
              countryName: l.countryName,
              cityName: l.cityName || "",
              state: l.state ?? null,
              latitude: l.latitude ?? null,
              longitude: l.longitude ?? null,
            }))
          : [];

        // Legacy: country codes only, no locationSelections → synthesize country chips
        if (locations.length === 0 && Array.isArray(data?.countryCodes)) {
          for (const raw of data.countryCodes) {
            for (const code of String(raw)
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean)) {
              locations.push({
                countryCode: code,
                countryName: code,
                cityName: "",
                state: null,
              });
            }
          }
        }

        // Non-U.S. cities → country chips (State Dept is country-level)
        const collapsed = collapseTravelLocationSelections(locations);
        selectedLocationsRef.current = collapsed;
        setSelectedLocations(collapsed);
        const dismissed = new Set(dismissedKeys);
        setAdvisories(
          ((data.advisories || []) as TravelAdvisory[]).filter(
            (adv) =>
              isTravelAdvisoryActiveAndReal(adv) &&
              !isTravelAdvisoryDismissed(adv, dismissed),
          ),
        );
        if (collapsed.length > 0) {
          setLastRefreshedAt(
            getLatestSyncedAt(
              data.advisories as TravelAdvisory[],
              (data as { lastSyncedAt?: string | null }).lastSyncedAt,
            ),
          );
        } else {
          setLastRefreshedAt(null);
        }

        const rawKeys = locations
          .map((l) => travelLocationKey(l))
          .sort()
          .join("|");
        const collapsedKeys = collapsed
          .map((l) => travelLocationKey(l))
          .sort()
          .join("|");
        if (rawKeys !== collapsedKeys && collapsed.length > 0) {
          pendingCollapsePersistRef.current = collapsed;
        }
      })
      .catch((err) => {
        if (cancelled) return;
        selectedLocationsRef.current = [];
        setSelectedLocations([]);
        setAdvisories([]);
        setLastRefreshedAt(null);
        setDismissedAlertKeys(new Set());
        setAdvisoriesError(err?.message || "Failed to load advisories");
      })
      .finally(() => {
        if (!cancelled) {
          setAdvisoriesLoading(false);
          setInitialLoadInProgress(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [effectiveTenantId]);

  useEffect(() => {
    setActiveLocationFilterKeys((prev) => {
      if (prev.size === 0) return prev;
      const selectedKeys = new Set(
        selectedLocations.map((loc) => travelLocationKey(loc)),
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

  const deriveCountryCodes = useCallback(
    (locations: TravelLocationSelection[]) => [
      ...new Set(
        locations
          .map((l) => String(l.countryCode || "").trim().toUpperCase())
          .filter(Boolean),
      ),
    ],
    [],
  );

  const toSavePayload = useCallback(
    (locations: TravelLocationSelection[]) =>
      locations.map((l) => ({
        countryCode: l.countryCode,
        countryName: l.countryName,
        cityName: l.cityName || "",
        state: l.state ?? null,
        latitude: l.latitude ?? null,
        longitude: l.longitude ?? null,
      })),
    [],
  );

  const persistSelectedLocations = useCallback(
    async (nextLocations: TravelLocationSelection[]) => {
      const prevLocations = selectedLocationsRef.current;
      const normalizedNext = collapseTravelLocationSelections(nextLocations);

      const prevKeys = new Set(
        prevLocations.map((loc) => travelLocationKey(loc)),
      );
      const nextKeys = new Set(
        normalizedNext.map((loc) => travelLocationKey(loc)),
      );
      const removedLocationKeys = [...prevKeys].filter(
        (key) => !nextKeys.has(key),
      );
      const addedLocationKeys = [...nextKeys].filter(
        (key) => !prevKeys.has(key),
      );
      const isRemoveOnly =
        removedLocationKeys.length > 0 && addedLocationKeys.length === 0;

      const prevCountrySet = new Set(deriveCountryCodes(prevLocations));
      const nextCountryCodes = deriveCountryCodes(normalizedNext);
      const nextCountrySet = new Set(nextCountryCodes);
      const removedCountryCodes = [...prevCountrySet].filter(
        (code) => !nextCountrySet.has(code),
      );
      const addedCountryCodes = [...nextCountrySet].filter(
        (code) => !prevCountrySet.has(code),
      );

      selectedLocationsRef.current = normalizedNext;
      setSelectedLocations(normalizedNext);

      const saveTenantId = effectiveTenantId || tenantId;

      // Removals (and clear-all): update cards locally — never refetch / show spinner.
      if (normalizedNext.length === 0 || isRemoveOnly) {
        selectionEpochRef.current += 1;
        setAdvisoriesLoading(false);
        if (normalizedNext.length === 0) {
          clearAllPendingLocations();
          setLastRefreshedAt(null);
        } else if (removedLocationKeys.length > 0) {
          clearLocationsPending(removedLocationKeys);
        }
        setAdvisories((prev) =>
          filterAdvisoriesForLocations(prev, normalizedNext),
        );

        if (persistInFlightRef.current) {
          persistQueuedRef.current = normalizedNext;
          return;
        }

        if (saveTenantId && userId) {
          void saveTravelAdvisorySelection(
            saveTenantId,
            userId,
            nextCountryCodes,
            "Travel",
            "",
            toSavePayload(normalizedNext),
            {
              removedLocationKeys,
              removedCountryCodes,
              replaceSelections: true,
            },
          );
        }
        return;
      }

      // Mark newly added chips as loading immediately (spinner replaces close icon).
      if (addedLocationKeys.length > 0) {
        markLocationsPending(addedLocationKeys);
      }

      if (persistInFlightRef.current) {
        persistQueuedRef.current = normalizedNext;
        return;
      }
      persistInFlightRef.current = true;

      const epochAtStart = selectionEpochRef.current;
      // Capture which pending chips this in-flight save owns (alert or no alert).
      inFlightPendingKeysRef.current =
        pendingLocationKeysRef.current.filter((key) => nextKeys.has(key));

      try {
        if (saveTenantId && userId) {
          // Keep existing cards visible; pending chips show a spinner.
          setAdvisoriesLoading(true);
          setAdvisoriesError(null);
          const saveResult = await saveTravelAdvisorySelection(
            saveTenantId,
            userId,
            nextCountryCodes,
            "Travel",
            "",
            toSavePayload(normalizedNext),
            {
              addedLocationKeys,
              addedCountryCodes,
              replaceSelections: true,
            },
          );

          // Drop stale add if user removed a location while save was in flight.
          if (epochAtStart !== selectionEpochRef.current) {
            setAdvisories((prev) =>
              filterAdvisoriesForLocations(prev, selectedLocationsRef.current),
            );
            return;
          }

          let advisoriesFromSave =
            (Array.isArray(saveResult?.advisories)
              ? saveResult.advisories
              : null) ||
            (Array.isArray(saveResult?.data?.advisories)
              ? saveResult.data!.advisories
              : null);

          let lastSyncedAtFromSave: string | Date | null | undefined =
            saveResult?.lastSyncedAt ?? saveResult?.data?.lastSyncedAt ?? null;

          let locationSelectionsFromSave: TravelLocationSelection[] | null =
            null;
          if (Array.isArray(saveResult?.locationSelections)) {
            locationSelectionsFromSave = mapLocationSelections(
              saveResult.locationSelections,
            );
          } else if (Array.isArray(saveResult?.data?.locationSelections)) {
            locationSelectionsFromSave = mapLocationSelections(
              saveResult.data!.locationSelections!,
            );
          }

          // Refetch when save omitted advisories (or returned none without a sync time).
          if (
            advisoriesFromSave == null ||
            (advisoriesFromSave.length === 0 && lastSyncedAtFromSave == null)
          ) {
            const data = await getTravelAdvisoryByTeam(saveTenantId, "Travel");
            if (epochAtStart !== selectionEpochRef.current) {
              setAdvisories((prev) =>
                filterAdvisoriesForLocations(
                  prev,
                  selectedLocationsRef.current,
                ),
              );
              return;
            }
            advisoriesFromSave = data.advisories || [];
            if (data.lastSyncedAt != null) {
              lastSyncedAtFromSave = data.lastSyncedAt;
            }
            if (Array.isArray(data.locationSelections)) {
              locationSelectionsFromSave = mapLocationSelections(
                data.locationSelections,
              );
            }
          }

          if (locationSelectionsFromSave) {
            selectedLocationsRef.current = locationSelectionsFromSave;
            setSelectedLocations(locationSelectionsFromSave);
          }

          // Prefer server list when present; otherwise merge into existing cards
          // so previously loaded advisories stay visible if the response is partial.
          const nextLocs =
            locationSelectionsFromSave || selectedLocationsRef.current;
          if (advisoriesFromSave && advisoriesFromSave.length > 0) {
            setAdvisories(
              ((advisoriesFromSave || []) as TravelAdvisory[]).filter((adv) =>
                isTravelAdvisoryActiveAndReal(adv),
              ),
            );
          } else {
            setAdvisories((prev) =>
              filterAdvisoriesForLocations(prev, nextLocs),
            );
          }
          if (nextLocs.length === 0) {
            setLastRefreshedAt(null);
          } else {
            const synced = getLatestSyncedAt(
              advisoriesFromSave as TravelAdvisory[],
              lastSyncedAtFromSave,
            );
            // Never clear a known sync time when the add response omits it.
            if (synced) setLastRefreshedAt(synced);
          }
          if (saveResult?.success === false && saveResult.error) {
            setAdvisoriesError(saveResult.error);
          }

          // Stop spinner as soon as API data is applied (with or without alerts).
          clearLocationsPending(inFlightPendingKeysRef.current);
          inFlightPendingKeysRef.current = [];
        } else {
          // No tenant/user — cannot fetch; stop spinner anyway.
          clearLocationsPending(inFlightPendingKeysRef.current);
          inFlightPendingKeysRef.current = [];
        }
      } catch (err) {
        if (epochAtStart === selectionEpochRef.current) {
          setAdvisoriesError(
            (err as Error)?.message ||
              "Failed to save travel advisory selection",
          );
        }
      } finally {
        // Safety net: always stop spinner when this save attempt ends.
        if (inFlightPendingKeysRef.current.length > 0) {
          clearLocationsPending(inFlightPendingKeysRef.current);
          inFlightPendingKeysRef.current = [];
        }
        if (epochAtStart === selectionEpochRef.current) {
          setAdvisoriesLoading(false);
        }
        persistInFlightRef.current = false;
        const queued = persistQueuedRef.current;
        persistQueuedRef.current = null;
        if (queued) {
          void persistSelectedLocations(queued);
        }
      }
    },
    [
      effectiveTenantId,
      tenantId,
      userId,
      deriveCountryCodes,
      toSavePayload,
      filterAdvisoriesForLocations,
      mapLocationSelections,
      markLocationsPending,
      clearLocationsPending,
      clearAllPendingLocations,
    ],
  );

  // Persist once after load when legacy non-U.S. city chips were collapsed to countries
  useEffect(() => {
    if (initialLoadInProgress || advisoriesLoading) return;
    const pending = pendingCollapsePersistRef.current;
    if (!pending) return;
    pendingCollapsePersistRef.current = null;
    void persistSelectedLocations(pending);
  }, [initialLoadInProgress, advisoriesLoading, persistSelectedLocations]);

  const handleAddLocation = useCallback(
    (next: TravelLocationSelection) => {
      // Mark pending on click so the chip paints with a spinner before the API call.
      const prevKeys = new Set(
        selectedLocationsRef.current.map((loc) => travelLocationKey(loc)),
      );
      const addedKeys = collapseTravelLocationSelections([
        ...selectedLocationsRef.current,
        next,
      ])
        .map((loc) => travelLocationKey(loc))
        .filter((key) => !prevKeys.has(key));
      markLocationsPending(addedKeys);
      void persistSelectedLocations([...selectedLocationsRef.current, next]);
    },
    [persistSelectedLocations, markLocationsPending],
  );

  const handleRemoveLocation = useCallback(
    (loc: TravelLocationSelection) => {
      const key = travelLocationKey(loc);
      setActiveLocationFilterKeys((prev) => {
        if (!prev.has(key)) return prev;
        const next = new Set(prev);
        next.delete(key);
        return next;
      });

      const prevLocations = selectedLocationsRef.current;
      const nextLocations = prevLocations.filter(
        (item) => travelLocationKey(item) !== key,
      );
      if (nextLocations.length === prevLocations.length) return;

      const prevCountrySet = new Set(deriveCountryCodes(prevLocations));
      const nextCountryCodes = deriveCountryCodes(nextLocations);
      const nextCountrySet = new Set(nextCountryCodes);
      const removedCountryCodes = [...prevCountrySet].filter(
        (code) => !nextCountrySet.has(code),
      );

      // Invalidate any in-flight add fetch and update UI immediately — no spinner.
      selectionEpochRef.current += 1;
      selectedLocationsRef.current = nextLocations;
      setSelectedLocations(nextLocations);
      setAdvisoriesLoading(false);
      clearLocationsPending([key]);
      if (nextLocations.length === 0) {
        setLastRefreshedAt(null);
      }
      setAdvisories((prev) =>
        filterAdvisoriesForLocations(prev, nextLocations),
      );

      if (persistInFlightRef.current) {
        persistQueuedRef.current = nextLocations;
      }

      const saveTenantId = effectiveTenantId || tenantId;
      if (!saveTenantId || !userId) return;

      void saveTravelAdvisorySelection(
        saveTenantId,
        userId,
        nextCountryCodes,
        "Travel",
        "",
        toSavePayload(nextLocations),
        {
          removedLocationKeys: [key],
          removedCountryCodes,
          replaceSelections: true,
        },
      );
    },
    [
      effectiveTenantId,
      tenantId,
      userId,
      deriveCountryCodes,
      toSavePayload,
      filterAdvisoriesForLocations,
      clearLocationsPending,
    ],
  );

  const handleToggleLocationFilter = useCallback(
    (loc: TravelLocationSelection) => {
      const key = travelLocationKey(loc);
      setActiveLocationFilterKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    },
    [],
  );

  const openCreateIncidentWithAdvisory = useCallback(
    (
      advisory: TravelAdvisory,
      display?: {
        title: string;
        summary: string;
        details: string;
        sourceUrl?: string | null;
      },
    ) => {
      if (isSubscriptionOrTrialExpired) {
        return;
      }
      const title =
        (display?.title && display.title !== "-"
          ? display.title
          : advisory.title?.trim()) ||
        (advisory.country
          ? advisory.country + " - Travel Advisory"
          : "Travel Advisory");
      const summary =
        display?.summary && display.summary !== "-"
          ? display.summary
          : advisory.summary || "";
      const details =
        display?.details && display.details !== "-"
          ? display.details
          : advisory.description ||
            (advisory as { instruction?: string }).instruction ||
            "";
      const sourceUrl = String(
        display?.sourceUrl || advisory.link || "",
      ).trim();

      // U.S. city (IPAWS): put field records into Travel Update —
      // description/summary, additional info/instruction, and original alert URL.
      const isUsCityIpaws =
        Boolean(String(advisory.LocationKey || "").trim()) &&
        isUsCountryCode(advisory.countryCode);

      const meaningful = (s: string) => {
        const t = String(s || "").trim();
        return t && t !== "-" ? t : "";
      };

      let guidance = summary || "";
      let travelUpdate = [sourceUrl, details].filter(Boolean).join("\n\n");

      if (isUsCityIpaws) {
        travelUpdate = [summary, details, sourceUrl]
          .map(meaningful)
          .filter(Boolean)
          .join("\n\n");
        // Avoid duplicating the same body in Guidance; content is in Travel Update.
        guidance = "";
      }

      setCreateIncidentIntent({
        incMsgType: "Travel Advisory",
        prefill: {
          title,
          guidance,
          travelUpdate,
        },
      });
      setHideNewCreateIncidentForm(true);
      setShowCreateIncident(true);
    },
    [
      isSubscriptionOrTrialExpired,
      setCreateIncidentIntent,
      setHideNewCreateIncidentForm,
      setShowCreateIncident,
    ],
  );

  const filteredAdvisories = useMemo(() => {
    if (selectedLocations.length === 0) return [];
    const activeLocs =
      activeLocationFilterKeys.size > 0
        ? selectedLocations.filter((loc) =>
            activeLocationFilterKeys.has(travelLocationKey(loc)),
          )
        : selectedLocations;
    if (activeLocs.length === 0) return [];
    return advisories.filter(
      (adv) =>
        isTravelAdvisoryActiveAndReal(adv) &&
        !isTravelAdvisoryDismissed(adv, dismissedAlertKeys) &&
        activeLocs.some((loc) => advisoryMatchesLocationFilter(adv, loc)),
    );
  }, [
    advisories,
    selectedLocations,
    activeLocationFilterKeys,
    dismissedAlertKeys,
  ]);

  const handleDeleteAdvisory = useCallback(
    async (adv: TravelAdvisory) => {
      const detailId = adv.id;
      if (detailId == null || detailId === "") return;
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

      const prev = advisories;
      const nextDismissed = new Set(dismissedAlertKeys);
      nextDismissed.add(String(detailId));
      const locKey =
        adv.LocationKey != null ? String(adv.LocationKey).trim() : "";
      if (locKey) nextDismissed.add(`lk:${locKey}`);
      else {
        const code = String(adv.countryCode || "")
          .trim()
          .toUpperCase();
        if (code) nextDismissed.add(`cc:${code}`);
      }
      setDismissedAlertKeys(nextDismissed);
      setAdvisories((list) =>
        list.filter((a) => String(a.id) !== String(detailId)),
      );

      const result = await deleteAdvisoryAlert({
        tenantId: tenant,
        advisoryType: "Travel",
        detailId,
      });
      if (!result.success) {
        setAdvisories(prev);
        setDismissedAlertKeys(dismissedAlertKeys);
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
      advisories,
      dismissedAlertKeys,
      dispatchToast,
      effectiveTenantId,
      tenantId,
    ],
  );

  const cardModels = useMemo(
    () =>
      filteredAdvisories.map((adv) => {
        const model = mapTravelAdvisoryToCardModel(adv, language);
        const match = selectedLocations.find((loc) =>
          advisoryMatchesLocationFilter(adv, loc),
        );
        const lat =
          match?.latitude != null && !Number.isNaN(Number(match.latitude))
            ? Number(match.latitude)
            : null;
        const lon =
          match?.longitude != null && !Number.isNaN(Number(match.longitude))
            ? Number(match.longitude)
            : null;
        return {
          ...model,
          latitude: lat,
          longitude: lon,
        };
      }),
    [filteredAdvisories, language, selectedLocations],
  );

  useEffect(() => {
    setCardShowOriginal(new Set());
    clearTravelAdvisoryTranslationCaches();
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    const cards = cardModels;

    if (cards.length === 0) {
      setCardTranslations({});
      return;
    }

    const target = getUserTranslatorTarget(language);
    const english = isUiLanguageEnglish(language);

    const hydrated: Record<string, TravelAdvisoryDisplayContent> = {};
    for (const model of cards) {
      const cached = getCachedTravelAdvisoryTranslation(model, target);
      if (cached) hydrated[model.key] = cached;
    }
    setCardTranslations(hydrated);

    const applyCard = async (
      model: (typeof cards)[number],
      mode: "quick" | "full" | "details",
    ) => {
      try {
        const content = await translateTravelAdvisoryContent(model, target, {
          mode,
        });
        if (!cancelled) {
          setCardTranslations((prev) => ({ ...prev, [model.key]: content }));
        }
      } catch {
        if (!cancelled) {
          const fallback = extractTravelAdvisoryTexts(model);
          setCardTranslations((prev) => ({
            ...prev,
            [model.key]: {
              original: fallback,
              translated: fallback,
              hasTranslation: false,
              hasFullTranslation: false,
            },
          }));
        }
      }
    };

    // On load only what a collapsed card shows: nothing for an English UI, short fields otherwise.
    // Additional information is translated when a card is expanded (effect below).
    expandTranslateRequestedRef.current = new Set();
    if (!english) {
      void Promise.all(cards.map((model) => applyCard(model, "quick")));
    }

    return () => {
      cancelled = true;
    };
  }, [cardModels, language]);

  // Translate the full advisory only when its card is expanded.
  useEffect(() => {
    if (expandedCardKeys.size === 0) return;
    const target = getUserTranslatorTarget(language);
    const mode = isUiLanguageEnglish(language) ? "details" : "full";
    for (const model of cardModels) {
      if (!expandedCardKeys.has(model.key)) continue;
      if (expandTranslateRequestedRef.current.has(model.key)) continue;
      expandTranslateRequestedRef.current.add(model.key);
      translateTravelAdvisoryContent(model, target, { mode })
        .then((content) =>
          setCardTranslations((prev) => ({ ...prev, [model.key]: content })),
        )
        .catch(() => {
          expandTranslateRequestedRef.current.delete(model.key);
        });
    }
  }, [expandedCardKeys, cardModels, language]);

  const toggleCardOriginal = useCallback(
    async (key: string) => {
      const showingOriginal = cardShowOriginal.has(key);
      // "Show Translated Text" → translate all fields (not only Additional Information)
      if (showingOriginal) {
        const model = cardModels.find((m) => m.key === key);
        if (model) {
          try {
            const content = await translateTravelAdvisoryContent(
              model,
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
    [cardShowOriginal, cardModels, language],
  );

  const allCardsExpanded =
    cardModels.length > 0 &&
    cardModels.every((model) => expandedCardKeys.has(model.key));

  const expandAllCards = useCallback(() => {
    setExpandedCardKeys(new Set(cardModels.map((m) => m.key)));
  }, [cardModels]);

  const collapseAllCards = useCallback(() => {
    setExpandedCardKeys(new Set());
  }, []);

  const toggleCardExpanded = useCallback((key: string) => {
    setExpandedCardKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const hasLocations = selectedLocations.length > 0;
  const showInitialLoading = initialLoadInProgress;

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
            <TravelAdvisoryLocationSelector
              selectedLocations={selectedLocations}
              activeLocationFilterKeys={activeLocationFilterKeys}
              pendingLocationKeys={pendingLocationKeys}
              toasterId={toasterId}
              onAddLocation={handleAddLocation}
              onRemoveLocation={handleRemoveLocation}
              onToggleLocationFilter={handleToggleLocationFilter}
            />

            {hasLocations && (
              <>
                {advisoriesError && (
                  <Text
                    as="p"
                    className="sc-text-secondary"
                    style={{ color: "#a4262c", marginBottom: 8 }}
                  >
                    {advisoriesError}
                  </Text>
                )}

                {(lastRefreshedAt || cardModels.length > 0) && (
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
                    {cardModels.length > 0 && (
                      <button
                        type="button"
                        className={
                          allCardsExpanded
                            ? "weather-alerts-action-btn is-active"
                            : "weather-alerts-action-btn"
                        }
                        aria-pressed={allCardsExpanded}
                        onClick={
                          allCardsExpanded ? collapseAllCards : expandAllCards
                        }
                        disabled={advisoriesLoading}
                      >
                        {allCardsExpanded ? (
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
            {hasLocations &&
              !advisoriesLoading &&
              !advisoriesError &&
              cardModels.length === 0 &&
              pendingLocationKeys.length === 0 && (
                <div className="weather-alerts-empty">
                  <p className="weather-alerts-empty-message">
                    {t("noAdvisoriesForSelectedLocations") ||
                      "No active travel alerts for your selected locations."}
                  </p>
                </div>
              )}

            {hasLocations && cardModels.length > 0 && (
              <div className="weather-alerts-list-wrap">
                <div className="weather-alerts-list">
                  {cardModels.map((model) => {
                    const translation = cardTranslations[model.key];
                    const showingOriginal = cardShowOriginal.has(model.key);
                    const isExpanded = expandedCardKeys.has(model.key);
                    const fallbackTexts = extractTravelAdvisoryTexts(model);
                    // Always prefer selected-language text (collapsed + expanded).
                    // "View original message" switches back to English/original.
                    const displayTexts =
                      translation == null
                        ? fallbackTexts
                        : showingOriginal || !translation.hasTranslation
                          ? translation.original
                          : translation.translated;
                    const canToggleOriginal =
                      isExpanded && translation?.hasTranslation === true;

                    return (
                      <UnifiedAlertCard
                        key={model.key}
                        model={model}
                        isExpanded={isExpanded}
                        displayTexts={displayTexts}
                        canToggleOriginal={canToggleOriginal}
                        showingOriginal={showingOriginal}
                        onToggleOriginal={() => toggleCardOriginal(model.key)}
                        onToggleExpand={() => toggleCardExpanded(model.key)}
                        onDelete={() =>
                          setAlertPendingDelete({
                            raw: model.raw,
                            title: displayTexts.title || model.title || "",
                          })
                        }
                        onCreateSafetyCheck={() =>
                          openCreateIncidentWithAdvisory(model.raw, {
                            title: displayTexts.title,
                            summary: displayTexts.summary,
                            details: displayTexts.details,
                            sourceUrl: model.sourceUrl,
                          })
                        }
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </>
      )}
      <Dialog
        open={!!alertPendingDelete}
        onOpenChange={(_, data) => {
          if (!data.open) setAlertPendingDelete(null);
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>
              {t("deleteTravelAlertTitle") || "Delete travel alert?"}
            </DialogTitle>
            <DialogContent>
              <p style={{ margin: 0 }}>
                {t("areYouSureYouWantToDeleteTravelAlert") ||
                  "Are you sure you want to delete this travel alert?"}
              </p>
              {alertPendingDelete?.title ? (
                <p style={{ margin: "8px 0 0", fontWeight: 600 }}>
                  {alertPendingDelete.title}
                </p>
              ) : null}
            </DialogContent>
            <DialogActions>
              <Button
                appearance="secondary"
                onClick={() => setAlertPendingDelete(null)}
              >
                {t("cancel") || "Cancel"}
              </Button>
              <Button
                appearance="primary"
                onClick={() => {
                  const pending = alertPendingDelete;
                  setAlertPendingDelete(null);
                  if (pending) {
                    void handleDeleteAdvisory(pending.raw);
                  }
                }}
              >
                {t("delete") || "Delete"}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
};

AlertsTabContent.displayName = "AlertsTabContent";
export default AlertsTabContent;
