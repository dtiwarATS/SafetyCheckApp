import { localStorageCache } from "./localStorageCache";

export type LocationSource = "office365" | "manual";

/** API source for Weather Manage Locations (null location integration → all). */
export type WeatherLocationApiSource = "all" | "office365" | "manual";

export type CachedManualLocation = {
  id?: number;
  country: string;
  city: string;
  state?: string | null;
  department?: string | null;
};

const TTL_MS = 24 * 60 * 60 * 1000;

export const LOCATION_SOURCE_UPDATED_EVENT = "safetybot:locationSourceUpdated";
export const MANUAL_LOCATIONS_UPDATED_EVENT =
  "safetybot:manualLocationsUpdated";

/** Location source is tenant-scoped (INTEGRATION_CONFIGURE saved per user_tenant_id). */
function tenantSourceKey(tenantId: string): string {
  return `safetyBot_locationSource_tenant_${tenantId}`;
}

/** @deprecated Prefer tenant source key; kept for one-release migration reads. */
function teamSourceKey(teamId: string): string {
  return `safetyBot_locationSource_team_${teamId}`;
}

function teamManualKey(teamId: string): string {
  return `safetyBot_manualLocations_team_${teamId}`;
}

function tenantManualKey(tenantId: string): string {
  return `safetyBot_manualLocations_tenant_${tenantId}`;
}

function isFresh(timestamp: number | undefined): boolean {
  return typeof timestamp === "number" && timestamp > 0 && Date.now() - timestamp < TTL_MS;
}

export function parseLocationSourceFromIntegrationConfig(
  raw: unknown,
): LocationSource | null {
  try {
    if (raw == null) return null;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const source = parsed?.location?.source;
    if (source === "office365" || source === "manual") return source;
    return null;
  } catch {
    return null;
  }
}

function parseLocationSourceFromConfig(raw: unknown): LocationSource | null {
  return parseLocationSourceFromIntegrationConfig(raw);
}

export function getIntegrationConfigureFromBotUserInfo(
  botUserInfo: unknown,
): unknown {
  const info = botUserInfo as {
    companyData?: { INTEGRATION_CONFIGURE?: unknown };
  } | null;
  return info?.companyData?.INTEGRATION_CONFIGURE ?? null;
}

export function readTenantLocationSource(
  tenantId: string,
): LocationSource | null {
  if (!tenantId) return null;
  try {
    const raw = localStorage.getItem(tenantSourceKey(tenantId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      source?: LocationSource;
      timestamp?: number;
    };
    if (!isFresh(parsed?.timestamp)) return null;
    if (parsed?.source === "office365" || parsed?.source === "manual") {
      return parsed.source;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeTenantLocationSource(
  tenantId: string,
  source: LocationSource | null,
): void {
  if (!tenantId) return;
  try {
    if (!source) {
      localStorage.removeItem(tenantSourceKey(tenantId));
      dispatchLocationSourceUpdated({ tenantId, source: null });
      return;
    }
    localStorage.setItem(
      tenantSourceKey(tenantId),
      JSON.stringify({ source, timestamp: Date.now() }),
    );
    dispatchLocationSourceUpdated({ tenantId, source });
  } catch {
    // ignore
  }
}

/**
 * Seed tenant location-source cache from INTEGRATION_CONFIGURE when missing/stale.
 * Does not overwrite a fresh cache entry (Settings may have changed source before Save).
 */
export function seedTenantLocationSourceFromIntegrationConfig(
  tenantId: string,
  integrationConfigure: unknown,
): LocationSource | null {
  if (!tenantId) return null;
  const fromConfig = parseLocationSourceFromIntegrationConfig(
    integrationConfigure,
  );
  const cached = readTenantLocationSource(tenantId);
  if (cached) return cached;

  if (fromConfig) {
    writeTenantLocationSource(tenantId, fromConfig);
  }
  return fromConfig;
}

/** @deprecated Location source is tenant-scoped; use readTenantLocationSource. */
export function readTeamLocationSource(teamId: string): LocationSource | null {
  if (!teamId) return null;
  try {
    const raw = localStorage.getItem(teamSourceKey(teamId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      source?: LocationSource;
      timestamp?: number;
    };
    if (!isFresh(parsed?.timestamp)) return null;
    if (parsed?.source === "office365" || parsed?.source === "manual") {
      return parsed.source;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * @deprecated Location source is tenant-scoped; use writeTenantLocationSource.
 * Still writes a team key for older listeners during migration.
 */
export function writeTeamLocationSource(
  teamId: string,
  source: LocationSource | null,
): void {
  if (!teamId) return;
  try {
    if (!source) {
      localStorage.removeItem(teamSourceKey(teamId));
      dispatchLocationSourceUpdated({ teamId, source: null });
      return;
    }
    localStorage.setItem(
      teamSourceKey(teamId),
      JSON.stringify({ source, timestamp: Date.now() }),
    );
    dispatchLocationSourceUpdated({ teamId, source });
  } catch {
    // ignore
  }
}

/** @deprecated Use seedTenantLocationSourceFromIntegrationConfig. */
export function seedTeamLocationSourceFromIntegrationConfig(
  teamId: string,
  integrationConfigure: unknown,
): LocationSource | null {
  if (!teamId) return null;
  const fromConfig = parseLocationSourceFromIntegrationConfig(
    integrationConfigure,
  );
  const cached = readTeamLocationSource(teamId);
  if (cached) return cached;
  if (fromConfig) {
    writeTeamLocationSource(teamId, fromConfig);
  }
  return fromConfig;
}

/**
 * Resolve Weather Manage Locations API source:
 * tenant cache → INTEGRATION_CONFIGURE → userTeamData → "all".
 */
export function resolveWeatherLocationApiSource(params: {
  tenantId?: string;
  teamId?: string;
  userAadObjId?: string;
  integrationConfigure?: unknown;
  dbSource?: LocationSource | null;
}): WeatherLocationApiSource {
  const {
    tenantId,
    teamId,
    userAadObjId,
    integrationConfigure,
    dbSource,
  } = params;

  const cachedTenant = tenantId ? readTenantLocationSource(tenantId) : null;
  if (cachedTenant === "office365" || cachedTenant === "manual") {
    return cachedTenant;
  }

  // Migration: fall back to legacy team cache if present
  const cachedTeam = teamId ? readTeamLocationSource(teamId) : null;
  if (cachedTeam === "office365" || cachedTeam === "manual") {
    if (tenantId) writeTenantLocationSource(tenantId, cachedTeam);
    return cachedTeam;
  }

  const fromConfig = parseLocationSourceFromIntegrationConfig(
    integrationConfigure,
  );
  if (fromConfig === "office365" || fromConfig === "manual") return fromConfig;

  if (userAadObjId && teamId) {
    const fromUserTeam = parseLocationSourceFromUserTeamCache(
      userAadObjId,
      teamId,
    );
    if (fromUserTeam === "office365" || fromUserTeam === "manual") {
      return fromUserTeam;
    }
  }

  if (dbSource === "office365" || dbSource === "manual") return dbSource;

  return "all";
}

export function readManualLocationsCache(
  teamId: string,
  tenantId?: string,
): CachedManualLocation[] {
  const keys: string[] = [];
  if (tenantId) keys.push(tenantManualKey(tenantId));
  if (teamId) keys.push(teamManualKey(teamId));

  let best: CachedManualLocation[] = [];
  let bestTs = 0;

  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        locations?: CachedManualLocation[];
        timestamp?: number;
      };
      const ts = typeof parsed?.timestamp === "number" ? parsed.timestamp : 0;
      if (
        isFresh(ts) &&
        Array.isArray(parsed?.locations) &&
        parsed.locations.length > 0 &&
        ts >= bestTs
      ) {
        best = parsed.locations;
        bestTs = ts;
      }
    } catch {
      // skip
    }
  }

  return best;
}

export function writeManualLocationsCache(
  teamId: string,
  tenantId: string | undefined,
  locations: CachedManualLocation[],
  dispatchEvent = true,
): void {
  const payload = JSON.stringify({ locations, timestamp: Date.now() });
  try {
    if (teamId) {
      localStorage.setItem(teamManualKey(teamId), payload);
    }
    if (tenantId) {
      localStorage.setItem(tenantManualKey(tenantId), payload);
    }
    if (dispatchEvent) {
      window.dispatchEvent(
        new CustomEvent(MANUAL_LOCATIONS_UPDATED_EVENT, {
          detail: { teamId, tenantId },
        }),
      );
    }
  } catch {
    // ignore
  }
}

export function parseLocationSourceFromUserTeamCache(
  userAadObjId: string,
  teamId: string,
): LocationSource | null {
  if (!userAadObjId || !teamId) return null;

  let teams: any[] | null = null;
  try {
    teams =
      localStorageCache.get<any[]>("userTeamData", { userAadObjId }) ??
      localStorageCache.get<any[]>("userTeamData", { userId: userAadObjId });
  } catch {
    return null;
  }

  if (!Array.isArray(teams) || teams.length === 0) return null;

  const team =
    teams.find((t: any) => String(t?.teamId ?? "").trim() === teamId) ??
    teams[0];
  if (!team) return null;

  return parseLocationSourceFromConfig(team.INTEGRATION_CONFIGURE);
}

export function resolveLocationSourceSync(params: {
  teamId: string;
  userAadObjId: string;
  dbSource: LocationSource | null;
  teamFilterEnabled: boolean;
  effectiveIsO365Enabled: boolean | null;
  tenantId?: string;
}): LocationSource | null {
  const {
    teamId,
    userAadObjId,
    dbSource,
    teamFilterEnabled,
    effectiveIsO365Enabled,
    tenantId,
  } = params;

  const cachedTenantSource = tenantId
    ? readTenantLocationSource(tenantId)
    : null;
  const cachedTeamSource = readTeamLocationSource(teamId);
  const cachedConfigSource = parseLocationSourceFromUserTeamCache(
    userAadObjId,
    teamId,
  );

  // Tenant cache wins (location is tenant-scoped); Settings may update before Save.
  if (cachedTenantSource === "office365") return "office365";
  if (cachedTenantSource === "manual") return "manual";

  if (cachedTeamSource === "office365") return "office365";
  if (cachedTeamSource === "manual") return "manual";

  if (dbSource === "manual") return "manual";
  if (cachedConfigSource === "manual") return "manual";

  if (dbSource === "office365") return "office365";
  if (cachedConfigSource === "office365") return "office365";

  if (effectiveIsO365Enabled || teamFilterEnabled) return "office365";

  return null;
}

export type LocationSourceUpdatedDetail = {
  tenantId?: string;
  teamId?: string;
  source: LocationSource | null;
};

export function dispatchLocationSourceUpdated(
  detail: LocationSourceUpdatedDetail | string,
  sourceMaybe?: LocationSource | null,
): void {
  try {
    const payload: LocationSourceUpdatedDetail =
      typeof detail === "string"
        ? { teamId: detail, source: sourceMaybe ?? null }
        : detail;
    window.dispatchEvent(
      new CustomEvent(LOCATION_SOURCE_UPDATED_EVENT, {
        detail: payload,
      }),
    );
  } catch {
    // ignore
  }
}

export function dispatchManualLocationsUpdated(detail: {
  teamId?: string;
  tenantId?: string;
}): void {
  try {
    window.dispatchEvent(
      new CustomEvent(MANUAL_LOCATIONS_UPDATED_EVENT, {
        detail,
      }),
    );
  } catch {
    // ignore
  }
}
