/**
 * Client service for Weather Alerts API (same-origin: GET /weather/alerts).
 */

const getBaseUrl = (): string => {
  if (typeof window === "undefined") return "";
  return window.location.origin;
};

export interface WeatherAlertArea {
  name: string;
  summary?: string;
  startTime?: string;
  endTime?: string;
  latestStatus?: { localized?: string; english?: string };
  alertDetails?: string;
  alertDetailsLanguageCode?: string;
}

export interface WeatherAlertResult {
  countryCode: string;
  alertId: number;
  description?: { localized?: string; english?: string };
  category?: string;
  level?: string;
  priority?: number;
  source?: string;
  sourceId?: number;
  alertAreas?: WeatherAlertArea[];
  /** Saved-location keys (COUNTRY|city|state) this alert was fetched/stored for. */
  locationKeys?: string[];
  /** Raw "lat,lon" queries from the weather proxy that returned this alert. */
  queryCoords?: string[];
}

export interface GetWeatherAlertsResponse {
  success?: boolean;
  results: WeatherAlertResult[];
  timestamp?: string;
  requestId?: string;
}

/**
 * Fetches weather alerts for the given coordinate pairs.
 * @param coords Array of { latitude, longitude } - only coordinates, no country code
 */
export const getWeatherAlerts = async (
  coords: Array<{ latitude: number; longitude: number }>,
  language?: string,
): Promise<GetWeatherAlertsResponse> => {
  const base = getBaseUrl();
  const coordStrings = coords
    .map((c) => {
      const lat = Number(c.latitude);
      const lon = Number(c.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      return `${lat},${lon}`;
    })
    .filter((s): s is string => Boolean(s));
  const coordsParam = coordStrings.join("|");
  const params = new URLSearchParams();
  if (coordsParam) {
    params.set("coords", coordsParam);
  }
  if (language) {
    params.set("language", language);
  }
  const queryString = params.toString();
  const url = `${base}/weather/alerts${queryString ? `?${queryString}` : ""}`;

  // DEBUG: verify Weather API is called when adding a city
  console.log("[WeatherAPI] getWeatherAlerts CALL", {
    url,
    coordsCount: coordStrings.length,
    coords: coordStrings,
    language: language || null,
  });

  try {
    const res = await fetch(url);
    const json = await res.json();

    console.log("[WeatherAPI] getWeatherAlerts RESPONSE", {
      ok: res.ok,
      status: res.status,
      success: json?.success,
      resultsCount: Array.isArray(json?.results) ? json.results.length : 0,
      results: json?.results ?? [],
      timestamp: json?.timestamp,
      requestId: json?.requestId,
      error: json?.error,
      rawKeys: json && typeof json === "object" ? Object.keys(json) : [],
    });

    if (!res.ok) {
      console.error("[WeatherAPI] getWeatherAlerts HTTP error", {
        status: res.status,
        error: json?.error,
        json,
      });
      throw new Error(
        json?.error || `Failed to fetch weather alerts: ${res.status}`,
      );
    }

    return {
      success: json.success,
      results: json.results ?? [],
      timestamp: json.timestamp,
      requestId: json.requestId,
    };
  } catch (err) {
    console.error("[WeatherAPI] getWeatherAlerts FAILED", err);
    throw err;
  }
};
