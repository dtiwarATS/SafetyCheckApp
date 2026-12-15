export type PhoneSource = "office365" | "spreadsheet";

const TTL_MS = 24 * 60 * 60 * 1000;

function teamSourceKey(teamId: string): string {
  return `safetyBot_phoneSource_team_${teamId}`;
}

function isFresh(timestamp: number | undefined): boolean {
  return (
    typeof timestamp === "number" &&
    timestamp > 0 &&
    Date.now() - timestamp < TTL_MS
  );
}

export function parsePhoneSourceFromIntegrationConfig(
  raw: unknown,
): PhoneSource | null {
  try {
    if (raw == null) return null;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    const source = parsed?.phone?.source;
    if (source === "office365" || source === "spreadsheet") return source;
    return null;
  } catch {
    return null;
  }
}

export function isLegacyPhoneConfig(raw: unknown): boolean {
  try {
    if (raw == null) return false;
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Boolean(parsed && typeof parsed === "object" && !("phone" in parsed));
  } catch {
    return false;
  }
}

export function readTeamPhoneSource(teamId: string): PhoneSource | null {
  if (!teamId) return null;
  try {
    const raw = localStorage.getItem(teamSourceKey(teamId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      source?: PhoneSource;
      timestamp?: number;
    };
    if (!isFresh(parsed?.timestamp)) return null;
    if (parsed?.source === "office365" || parsed?.source === "spreadsheet") {
      return parsed.source;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeTeamPhoneSource(
  teamId: string,
  source: PhoneSource | null,
): void {
  if (!teamId) return;
  try {
    if (!source) {
      localStorage.removeItem(teamSourceKey(teamId));
      return;
    }
    localStorage.setItem(
      teamSourceKey(teamId),
      JSON.stringify({ source, timestamp: Date.now() }),
    );
    dispatchPhoneSourceUpdated(teamId, source);
  } catch {
    // ignore
  }
}

export function parsePhoneSourceFromUserTeamCache(
  userAadObjId: string,
  teamId: string,
): PhoneSource | null {
  try {
    const raw = localStorage.getItem("userTeamData");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      data?: Array<Record<string, unknown>>;
    };
    const teams = parsed?.data;
    if (!Array.isArray(teams)) return null;
    const team = teams.find(
      (row) =>
        String(row?.teamId ?? row?.team_id ?? "").trim() === String(teamId).trim(),
    );
    if (!team) return null;
    return parsePhoneSourceFromIntegrationConfig(team.INTEGRATION_CONFIGURE);
  } catch {
    return null;
  }
}

export function resolvePhoneSourceSync(params: {
  teamId: string;
  userAadObjId?: string;
  dbSource: PhoneSource | null;
}): PhoneSource | null {
  const { teamId, userAadObjId, dbSource } = params;
  const cachedTeamSource = readTeamPhoneSource(teamId);
  if (cachedTeamSource) return cachedTeamSource;

  if (userAadObjId) {
    const cachedConfigSource = parsePhoneSourceFromUserTeamCache(
      userAadObjId,
      teamId,
    );
    if (cachedConfigSource) return cachedConfigSource;
  }

  if (dbSource === "spreadsheet") return "spreadsheet";
  if (dbSource === "office365") return "office365";

  return null;
}

export function dispatchPhoneSourceUpdated(
  teamId: string,
  source: PhoneSource | null,
): void {
  window.dispatchEvent(
    new CustomEvent("safetybot:phoneSourceUpdated", {
      detail: { teamId, source },
    }),
  );
}
