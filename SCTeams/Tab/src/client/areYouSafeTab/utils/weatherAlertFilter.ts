/**
 * Filter Azure weather alerts to selected monitored locations.
 *
 * Prefer provenance tags (`locationKeys`) set when alerts were fetched for a
 * city's lat/lon. Fall back to city/state name matching on alertAreas.
 * Untagged same-country alerts are kept as a safety net when Azure area names
 * are zones/counties that do not include the city token (e.g. "Central Cook"
 * vs "Chicago").
 */

export type WeatherLocationSelection = {
  countryCode: string;
  countryName?: string;
  cityName: string;
  state?: string | null;
  latitude?: number | null;
  longitude?: number | null;
};

function normalize(s: string | undefined | null): string {
  return String(s || "")
    .trim()
    .toLowerCase();
}

/** Normalize for token compare: drop punctuation so "Miyako-machi" → "miyakomachi". */
function normalizeToken(s: string | undefined | null): string {
  return normalize(s).replace(/[^a-z0-9\u00c0-\u024f]+/gi, "");
}

/**
 * Match area name to a city/state term without treating "Miyako" as "Miyako-machi".
 * Compares place tokens (split on comma/slash/space; hyphens stay in the token).
 */
function nameMatches(areaName: string, terms: Set<string>): boolean {
  const areaNorm = normalize(areaName);
  if (!areaNorm) return false;

  const areaTokens = new Set(
    areaNorm
      .split(/[,/]| +/)
      .map((p) => normalizeToken(p))
      .filter(Boolean),
  );
  areaTokens.add(normalizeToken(areaName));

  for (const term of terms) {
    if (!term) continue;
    const termToken = normalizeToken(term);
    if (!termToken) continue;
    if (areaTokens.has(termToken)) return true;
  }
  return false;
}

export function locationSelectionKey(loc: {
  countryCode: string;
  cityName: string;
  state?: string | null;
}): string {
  return `${String(loc.countryCode || "")
    .trim()
    .toUpperCase()}|${String(loc.cityName || "").trim()}|${
    loc.state != null ? String(loc.state).trim() : ""
  }`;
}

export function coordKey(lat: number, lon: number): string {
  return `${lat},${lon}`;
}

/** Normalize "lat,lon" strings so 41.8781 and "41.8781000" still match. */
export function normalizeCoordKey(raw: string): string {
  const parts = String(raw || "")
    .split(",")
    .map((p) => p.trim());
  if (parts.length !== 2) return String(raw || "").trim();
  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return String(raw || "").trim();
  }
  return coordKey(lat, lon);
}

export function filterAlertsBySelectedCities<
  T extends {
    countryCode?: string;
    locationKeys?: string[];
    alertAreas?: Array<{ name?: string; [key: string]: unknown }>;
  },
>(alerts: T[], locationSelections: WeatherLocationSelection[]): T[] {
  if (!Array.isArray(alerts) || alerts.length === 0) return [];
  if (!Array.isArray(locationSelections) || locationSelections.length === 0) {
    return [];
  }

  const selectedKeys = new Set(
    locationSelections.map((loc) => locationSelectionKey(loc)),
  );

  const citiesByCountry = new Map<string, Set<string>>();
  const statesByCountry = new Map<string, Set<string>>();
  const anyCities = new Set<string>();
  const anyStates = new Set<string>();

  for (const loc of locationSelections) {
    const city = normalize(loc.cityName);
    const state = normalize(loc.state);
    const code = String(loc.countryCode || "")
      .trim()
      .toUpperCase();

    if (!code) {
      if (city) anyCities.add(city);
      if (state) anyStates.add(state);
      continue;
    }

    if (!citiesByCountry.has(code)) {
      citiesByCountry.set(code, new Set());
      statesByCountry.set(code, new Set());
    }
    if (city) citiesByCountry.get(code)!.add(city);
    if (state) statesByCountry.get(code)!.add(state);
  }

  const filtered: T[] = [];
  for (const alert of alerts) {
    const keys = Array.isArray(alert.locationKeys) ? alert.locationKeys : [];

    // Provenance from fetch/storage: keep alerts tagged for the selected cities
    if (keys.length > 0) {
      const matchedKeys = keys.filter((k) => selectedKeys.has(k));
      if (matchedKeys.length > 0) {
        filtered.push({ ...alert, locationKeys: matchedKeys });
        continue;
      }
      // Stale/mismatched tags — fall through to name / country safety-net
    }

    const alertCode = String(alert.countryCode || "")
      .trim()
      .toUpperCase();
    const countryCities = citiesByCountry.get(alertCode);
    const countryStates = statesByCountry.get(alertCode);
    const hasCountrySelection = Boolean(countryCities);
    const hasAnySelection = anyCities.size > 0 || anyStates.size > 0;

    if (!hasCountrySelection && !hasAnySelection) continue;

    const terms = new Set<string>([
      ...(countryCities || []),
      ...(countryStates || []),
      ...anyCities,
      ...anyStates,
    ]);

    if (terms.size === 0) continue;

    const areas = Array.isArray(alert.alertAreas) ? alert.alertAreas : [];
    const matchedAreas = areas.filter((area) => {
      const areaName = normalize(area?.name);
      if (!areaName) return false;
      return nameMatches(areaName, terms);
    });

    if (matchedAreas.length > 0) {
      filtered.push({ ...alert, alertAreas: matchedAreas });
      continue;
    }

    // Safety net: alert was returned for this country's selected cities but
    // Azure area names are zones/counties that don't include the city token.
    if (hasCountrySelection && areas.length > 0) {
      filtered.push(alert);
    }
  }
  return filtered;
}
