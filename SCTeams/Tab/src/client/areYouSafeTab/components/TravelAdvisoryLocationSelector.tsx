/**
 * Travel Advisory location selector: cities via Travel API only (Weather-style).
 * Non-U.S. cities promote to country chips on add. No O365/Manual sources.
 */
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Input,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Toast,
  ToastTitle,
  useToastController,
} from "@fluentui/react-components";
import {
  Checkmark20Regular,
  Dismiss20Regular,
  Location20Regular,
  Location24Regular,
  Search24Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import {
  getTravelAdvisoryLocations,
  type TravelAdvisoryLocationCity,
} from "../service/botService";

const VISIBLE_CHIPS_COLLAPSED = 5;
const SEARCH_MIN_CHARS = 3;

export type TravelLocationSelection = {
  countryCode: string;
  countryName?: string;
  cityName?: string;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

export function travelLocationKey(loc: {
  countryCode?: string;
  cityName?: string;
  state?: string | null;
}): string {
  const code = String(loc.countryCode || "")
    .trim()
    .toUpperCase();
  const city = String(loc.cityName || "").trim();
  const state = loc.state != null ? String(loc.state).trim() : "";
  if (!city) return `${code}||`;
  return `${code}|${city}|${state}`;
}

function isUsCountryCode(code: string | undefined): boolean {
  const c = String(code || "")
    .trim()
    .toUpperCase();
  return c === "US" || c === "USA" || c === "UNITED STATES";
}

/**
 * UI-only: for non-U.S. results, keep one city per country (same monitored location).
 * U.S. cities are kept in full. Preserves API order (prefix-ranked).
 */
function dedupeTravelSearchResultsForDisplay(
  cities: TravelAdvisoryLocationCity[],
): TravelAdvisoryLocationCity[] {
  const seenNonUsCountries = new Set<string>();
  const result: TravelAdvisoryLocationCity[] = [];
  for (const city of cities || []) {
    if (isUsCountryCode(city.countryCode)) {
      result.push(city);
      continue;
    }
    const code = String(city.countryCode || "")
      .trim()
      .toUpperCase();
    if (!code || seenNonUsCountries.has(code)) continue;
    seenNonUsCountries.add(code);
    result.push(city);
  }
  return result;
}

/**
 * Non-U.S. cities promote to country-level State Dept advisory.
 * U.S. cities stay city-level for IPAWS.
 */
export function normalizeTravelLocationSelection(
  loc: TravelLocationSelection,
): TravelLocationSelection {
  const code = String(loc.countryCode || "")
    .trim()
    .toUpperCase();
  const city = String(loc.cityName || "").trim();
  if (city && !isUsCountryCode(code)) {
    return {
      countryCode: code,
      countryName: String(loc.countryName || "").trim() || code,
      cityName: "",
      state: null,
      latitude: null,
      longitude: null,
    };
  }
  return {
    countryCode: code,
    countryName: String(loc.countryName || "").trim(),
    cityName: city,
    state: loc.state != null ? String(loc.state).trim() : null,
    latitude:
      loc.latitude != null && !Number.isNaN(Number(loc.latitude))
        ? Number(loc.latitude)
        : null,
    longitude:
      loc.longitude != null && !Number.isNaN(Number(loc.longitude))
        ? Number(loc.longitude)
        : null,
  };
}

/** Collapse legacy non-U.S. city chips to one country chip; keep U.S. cities. */
export function collapseTravelLocationSelections(
  locations: TravelLocationSelection[],
): TravelLocationSelection[] {
  const map = new Map<string, TravelLocationSelection>();
  for (const raw of locations || []) {
    if (!raw) continue;
    const loc = normalizeTravelLocationSelection(raw);
    const key = travelLocationKey(loc);
    if (!key || key === "||") continue;
    if (!map.has(key)) map.set(key, loc);
  }
  return Array.from(map.values());
}

/**
 * Whether a search result is already represented in saved locations.
 * Non-U.S.: any row with same countryCode counts (one advisory per country).
 * U.S. city: exact city key; U.S. country-only: exact US||.
 */
export function isTravelLocationAlreadySelected(
  candidate: TravelLocationSelection,
  selectedLocations: TravelLocationSelection[],
): boolean {
  const normalized = normalizeTravelLocationSelection(candidate);
  const code = String(normalized.countryCode || "")
    .trim()
    .toUpperCase();
  if (!code) return false;

  if (isUsCountryCode(code)) {
    const city = String(normalized.cityName || "").trim();
    if (city) {
      const key = travelLocationKey(normalized);
      return selectedLocations.some(
        (loc) => travelLocationKey(normalizeTravelLocationSelection(loc)) === key,
      );
    }
    // U.S. country-only
    return selectedLocations.some((loc) => {
      const n = normalizeTravelLocationSelection(loc);
      return (
        isUsCountryCode(n.countryCode) && !String(n.cityName || "").trim()
      );
    });
  }

  // Non-U.S.: country already represented (country chip or legacy city chip)
  return selectedLocations.some((loc) => {
    const n = normalizeTravelLocationSelection(loc);
    return (
      String(n.countryCode || "")
        .trim()
        .toUpperCase() === code
    );
  });
}

function formatLocationLabel(loc: TravelLocationSelection): string {
  const city = String(loc.cityName || "").trim();
  if (city) {
    if (isUsCountryCode(loc.countryCode)) {
      const parts = [city];
      if (loc.state) parts.push(String(loc.state));
      if (loc.countryName) parts.push(String(loc.countryName));
      return parts.join(", ");
    }
    const country =
      String(loc.countryName || "").trim() ||
      String(loc.countryCode || "").trim();
    return country ? `${city}, ${country}` : city;
  }
  return (
    String(loc.countryName || "").trim() ||
    String(loc.countryCode || "").trim() ||
    "Location"
  );
}

function formatCitySearchLabel(c: TravelAdvisoryLocationCity): string {
  // Match Weather Alerts: City, State, Country (state whenever present)
  const suffix = [c.state, c.countryName].filter(Boolean).join(", ");
  return suffix ? `${c.cityName}, ${suffix}` : c.cityName;
}

function formatCitySearchResultSuffix(c: TravelAdvisoryLocationCity): string {
  return [c.state, c.countryName].filter(Boolean).join(", ");
}

function cityToSelection(
  c: TravelAdvisoryLocationCity,
): TravelLocationSelection {
  return {
    countryCode: c.countryCode,
    countryName: c.countryName,
    cityName: c.cityName,
    state: c.state,
    latitude: c.latitude,
    longitude: c.longitude,
  };
}

/** Aria / toast label after normalize (non-US → country name). */
function formatAddAriaLabel(city: TravelAdvisoryLocationCity): string {
  if (isUsCountryCode(city.countryCode)) {
    return formatCitySearchLabel(city);
  }
  return String(city.countryName || city.countryCode || "").trim();
}

export type TravelAdvisoryLocationSelectorProps = {
  selectedLocations: TravelLocationSelection[];
  activeLocationFilterKeys: Set<string>;
  /** Location keys currently fetching advisories (spinner replaces close icon). */
  pendingLocationKeys?: string[];
  toasterId: string;
  onAddLocation: (loc: TravelLocationSelection) => void;
  onRemoveLocation: (loc: TravelLocationSelection) => void;
  onToggleLocationFilter: (loc: TravelLocationSelection) => void;
};

export const TravelAdvisoryLocationSelector: React.FC<
  TravelAdvisoryLocationSelectorProps
> = ({
  selectedLocations,
  activeLocationFilterKeys,
  pendingLocationKeys,
  toasterId,
  onAddLocation,
  onRemoveLocation,
  onToggleLocationFilter,
}) => {
  const { t } = useTranslation();
  const { dispatchToast } = useToastController(toasterId);

  const [locationSearchQuery, setLocationSearchQuery] = useState("");
  const [locationSearchOpen, setLocationSearchOpen] = useState(false);
  const [remoteCities, setRemoteCities] = useState<
    TravelAdvisoryLocationCity[]
  >([]);
  const [remoteSearchLoading, setRemoteSearchLoading] = useState(false);
  const [locationsMoreOpen, setLocationsMoreOpen] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  const queryTrimmed = locationSearchQuery.trim();
  const showSearchHint =
    locationSearchOpen && queryTrimmed.length < SEARCH_MIN_CHARS;
  const showSearchLoading =
    locationSearchOpen &&
    queryTrimmed.length >= SEARCH_MIN_CHARS &&
    remoteSearchLoading;
  const showSearchResults =
    locationSearchOpen &&
    queryTrimmed.length >= SEARCH_MIN_CHARS &&
    !remoteSearchLoading &&
    remoteCities.length > 0;
  const showSearchNoResults =
    locationSearchOpen &&
    queryTrimmed.length >= SEARCH_MIN_CHARS &&
    !remoteSearchLoading &&
    remoteCities.length === 0;

  useEffect(() => {
    const q = locationSearchQuery.trim();
    if (q.length < SEARCH_MIN_CHARS) {
      setRemoteCities([]);
      setRemoteSearchLoading(false);
      return;
    }
    let cancelled = false;
    setRemoteSearchLoading(true);
    const timer = window.setTimeout(() => {
      getTravelAdvisoryLocations(q)
        .then((data) => {
          if (cancelled) return;
          setRemoteCities(
            dedupeTravelSearchResultsForDisplay(data.cities || []),
          );
        })
        .catch(() => {
          if (cancelled) return;
          setRemoteCities([]);
        })
        .finally(() => {
          if (!cancelled) setRemoteSearchLoading(false);
        });
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [locationSearchQuery]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(event.target as Node)
      ) {
        setLocationSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (selectedLocations.length <= VISIBLE_CHIPS_COLLAPSED) {
      setLocationsMoreOpen(false);
    }
  }, [selectedLocations.length]);

  const handleAdd = useCallback(
    (next: TravelLocationSelection) => {
      const normalized = normalizeTravelLocationSelection(next);
      if (isTravelLocationAlreadySelected(normalized, selectedLocations)) {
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
      onAddLocation(normalized);
      setLocationSearchQuery("");
      setLocationSearchOpen(false);
    },
    [selectedLocations, onAddLocation, dispatchToast, t],
  );

  const renderLocationChip = (loc: TravelLocationSelection) => {
    const locKey = travelLocationKey(normalizeTravelLocationSelection(loc));
    const isPending = (pendingLocationKeys || []).includes(locKey);
    const isActive = !isPending && activeLocationFilterKeys.has(locKey);
    const label = formatLocationLabel(loc);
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
            onToggleLocationFilter(loc);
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
            onClick={() => onToggleLocationFilter(loc)}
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
              onRemoveLocation(loc);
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
    activeLocationFilterKeys.has(travelLocationKey(loc)),
  );

  return (
    <>
      <div
        ref={searchWrapRef}
        className={
          locationSearchOpen
            ? "weather-locations-search is-open"
            : "weather-locations-search"
        }
      >
        <Input
          placeholder={t("searchForACity") || "Search for a city"}
          value={locationSearchQuery}
          onChange={(e) => {
            setLocationSearchQuery(
              (e.target as HTMLInputElement).value ?? "",
            );
            setLocationSearchOpen(true);
          }}
          onFocus={() => setLocationSearchOpen(true)}
          contentBefore={
            <span className="weather-locations-search-icon">
              <Search24Regular />
            </span>
          }
          aria-label={t("searchForACity") || "Search for a city"}
        />
        {locationSearchOpen && (
          <div className="weather-locations-search-dropdown">
            {showSearchHint && (
              <div className="weather-locations-search-hint" role="status">
                {t("typeAtLeast3CharsToSearchCities") ||
                  "Type at least 3 characters to search for cities"}
              </div>
            )}
            {showSearchLoading && (
              <div className="weather-locations-search-hint" role="status">
                {t("loading")}
              </div>
            )}
            {showSearchResults && (
              <div
                className="weather-locations-search-dropdown-list"
                role="listbox"
                aria-label={t("searchForACity") || "Search for a city"}
              >
                {remoteCities.map((city) => {
                  const sel = cityToSelection(city);
                  const isSelected = isTravelLocationAlreadySelected(
                    sel,
                    selectedLocations,
                  );
                  const suffix = formatCitySearchResultSuffix(city);
                  const addLabel = formatAddAriaLabel(city);
                  return (
                    <div
                      key={`city-${travelLocationKey(sel)}`}
                      className={
                        isSelected
                          ? "weather-locations-search-option is-selected"
                          : "weather-locations-search-option is-clickable"
                      }
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={isSelected ? -1 : 0}
                      onClick={() => {
                        if (!isSelected) handleAdd(sel);
                      }}
                      onKeyDown={(e) => {
                        if (isSelected) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          handleAdd(sel);
                        }
                      }}
                    >
                      <Location24Regular className="weather-locations-search-option-icon" />
                      <span className="weather-locations-search-option-label">
                        <strong>{city.cityName}</strong>
                        {suffix ? `, ${suffix}` : ""}
                      </span>
                      {isSelected && (
                        <span
                          className="weather-locations-search-added"
                          aria-label={`${addLabel} ${t("added") || "Added"}`}
                        >
                          <Checkmark20Regular />
                          {t("added") || "Added"}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {showSearchNoResults && (
              <div className="weather-locations-search-hint" role="status">
                {t("noMatchingCities") || "No matching cities found"}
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

      {selectedLocations.length === 0 && (
        <div className="weather-locations-empty">
          <p className="weather-locations-empty-title">
            {t("noLocationsAddedYet") || "No locations added yet"}
          </p>
          <p className="weather-locations-empty-subtitle">
            {t("searchAndAddLocationsForTravelAlerts") ||
              "Search and add countries or cities to receive travel advisories."}
          </p>
        </div>
      )}
    </>
  );
};

TravelAdvisoryLocationSelector.displayName = "TravelAdvisoryLocationSelector";
export default TravelAdvisoryLocationSelector;
