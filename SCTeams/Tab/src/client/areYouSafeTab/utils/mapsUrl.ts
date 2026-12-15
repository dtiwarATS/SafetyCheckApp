/**
 * Build a Google Maps place URL.
 * Prefer named place + @lat,lon,11z (e.g. /place/Avondale,+AZ,+USA/@33.38,-112.31,11z).
 * No API key required.
 */

export type MapsLocationInput = {
  latitude?: number | null;
  longitude?: number | null;
  query?: string | null;
};

function isValidCoord(lat: number, lon: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
  );
}

/** Encode a place path segment like Google Maps (spaces as +). */
function encodePlacePath(value: string): string {
  return encodeURIComponent(value.trim()).replace(/%20/g, "+");
}

/**
 * Returns a Google Maps URL, or null if neither coords nor query are usable.
 */
export function buildGoogleMapsUrl(input: MapsLocationInput): string | null {
  const lat =
    input.latitude != null ? Number(input.latitude) : Number.NaN;
  const lon =
    input.longitude != null ? Number(input.longitude) : Number.NaN;
  const hasCoords = isValidCoord(lat, lon);
  const query = String(input.query ?? "").trim();
  const hasQuery = Boolean(query && query !== "-");

  // Named place centered on city coords — matches
  // /maps/place/Avondale,+AZ,+USA/@33.38,-112.31,11z
  if (hasQuery && hasCoords) {
    return `https://www.google.com/maps/place/${encodePlacePath(
      query,
    )}/@${lat},${lon},11z`;
  }

  if (hasCoords) {
    const point = `${lat},${lon}`;
    return `https://www.google.com/maps/place/${encodePlacePath(
      point,
    )}/@${point},17z`;
  }

  if (hasQuery) {
    return `https://www.google.com/maps/place/${encodePlacePath(query)}`;
  }

  return null;
}
