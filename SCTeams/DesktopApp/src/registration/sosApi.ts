import { appConfig } from "../config";
import { apiFetch } from "../shared/http";
import { logger } from "../logging";

/** Server treats this as personal/all-teams scope (see getAdminsOrEmergencyContacts). */
export const SOS_ALL_TEAMS_TEAM_ID = "null";

/**
 * Full contact row for saveAssistance / notify.
 * Keep serviceUrl + user_tenant_id + user_id so the server can skip re-resolving contacts.
 */
export interface SosAdminContact {
  user_aadobject_id: string;
  user_name: string;
  email?: string;
  /** Present when API returns installation team; metadata only — pairing is user-scoped. */
  team_id?: string;
  team_name?: string;
  /** Teams conversation user id (MSTeamsAssistance.sent_to_ids). */
  user_id?: string;
  serviceUrl?: string | null;
  user_tenant_id?: string | null;
}

/** Initiator row from getAdminsOrEmergencyContacts / getAdmins index [1][0]. */
export interface SosInitiatorUser {
  user_id: string;
  user_name?: string;
  user_aadobject_id?: string;
  team_id?: string;
}

export interface SosRecipientsResult {
  contacts: SosAdminContact[];
  /** Initiator Teams user row needed by saveAssistance. */
  initiator: SosInitiatorUser | null;
  /** Count from getEmergencyContactUsers (before admin fallback). */
  emergencyCount: number;
  /** Count from getAdminList when emergency contacts were empty. */
  adminFallbackCount: number;
  source: "emergency" | "admin_fallback" | "none";
  /** Always all-teams scope for desktop. */
  scope: "all_teams";
}

function asOptionalString(value: unknown): string | undefined {
  if (value == null) {
    return undefined;
  }
  const text = String(value).trim();
  return text || undefined;
}

function readAadId(item: Record<string, unknown>): string {
  const raw = item.user_aadobject_id ?? item.userAadObjectId;
  if (raw == null) {
    return "";
  }
  return String(raw).trim();
}

function readUserName(item: Record<string, unknown>, aadId: string): string {
  if (typeof item.user_name === "string" && item.user_name.trim()) {
    return item.user_name.trim();
  }
  if (typeof item.title === "string" && item.title.trim()) {
    return item.title.trim();
  }
  return aadId;
}

function readEmail(item: Record<string, unknown>): string | undefined {
  if (typeof item.email === "string" && item.email.trim()) {
    return item.email.trim();
  }
  if (typeof item.userPrincipalName === "string" && item.userPrincipalName.trim()) {
    return item.userPrincipalName.trim();
  }
  return undefined;
}

function readTeamId(item: Record<string, unknown>): string | undefined {
  const raw = item.team_id ?? item.teamId;
  if (raw == null) {
    return undefined;
  }
  const value = String(raw).trim();
  return value && value !== "null" ? value : undefined;
}

function mapContactRow(item: Record<string, unknown>): SosAdminContact | null {
  const aadId = readAadId(item);
  if (!aadId) {
    return null;
  }

  const email = readEmail(item);
  const teamId = readTeamId(item);
  const teamName = asOptionalString(item.team_name ?? item.teamName);
  const userId = asOptionalString(item.user_id);
  const serviceUrl =
    item.serviceUrl == null ? undefined : String(item.serviceUrl);
  const userTenantId =
    item.user_tenant_id == null && item.userTenantId == null
      ? undefined
      : String(item.user_tenant_id ?? item.userTenantId);

  return {
    user_aadobject_id: aadId,
    user_name: readUserName(item, aadId),
    ...(email ? { email } : {}),
    ...(teamId ? { team_id: teamId } : {}),
    ...(teamName ? { team_name: teamName } : {}),
    ...(userId ? { user_id: userId } : {}),
    ...(serviceUrl !== undefined ? { serviceUrl } : {}),
    ...(userTenantId !== undefined ? { user_tenant_id: userTenantId } : {}),
  };
}

function mapInitiatorRow(item: Record<string, unknown> | null): SosInitiatorUser | null {
  if (!item) {
    return null;
  }
  const userId = asOptionalString(item.user_id);
  if (!userId) {
    return null;
  }
  return {
    user_id: userId,
    user_name: asOptionalString(item.user_name),
    user_aadobject_id: asOptionalString(
      item.user_aadobject_id ?? item.userAadObjectId,
    ),
    team_id: readTeamId(item),
  };
}

/**
 * API returns [contacts, initiatorUserRows]. Use contacts only (index 0).
 * Never data.flat() — that merges the SOS initiator into the recipient list.
 */
function parseContactsResponse(
  data: unknown,
  initiatorAadObjectId?: string,
): { contacts: SosAdminContact[]; initiator: SosInitiatorUser | null } {
  if (!Array.isArray(data)) {
    return { contacts: [], initiator: null };
  }

  const isNested = data.length > 0 && Array.isArray(data[0]);
  const source: unknown[] = isNested ? (data[0] as unknown[]) : data;
  const flat = source.filter(
    (item): item is Record<string, unknown> =>
      Boolean(item) && typeof item === "object",
  );

  const initiatorKey = initiatorAadObjectId?.trim().toLowerCase() || "";
  const seen = new Set<string>();
  const contacts: SosAdminContact[] = [];

  for (const item of flat) {
    const contact = mapContactRow(item);
    if (!contact) {
      continue;
    }
    const key = contact.user_aadobject_id.toLowerCase();
    if (seen.has(key) || (initiatorKey && key === initiatorKey)) {
      continue;
    }
    seen.add(key);
    contacts.push(contact);
  }

  let initiator: SosInitiatorUser | null = null;
  if (isNested && Array.isArray(data[1]) && data[1].length > 0) {
    const first = data[1][0];
    if (first && typeof first === "object") {
      initiator = mapInitiatorRow(first as Record<string, unknown>);
    }
  }

  return { contacts, initiator };
}

async function fetchContactsPayload(
  path: "getEmergencyContactUsers" | "getAdminList",
  userAadObjectId: string,
  teamId: string,
): Promise<{ contacts: SosAdminContact[]; initiator: SosInitiatorUser | null }> {
  const params = new URLSearchParams({
    userId: userAadObjectId,
    teamid: teamId || SOS_ALL_TEAMS_TEAM_ID,
  });

  const response = await apiFetch(
    `${appConfig.apiBaseUrl}/areyousafetabhandler/${path}?${params.toString()}`,
  );

  if (!response.ok) {
    throw new Error(`Failed to load ${path} (${response.status})`);
  }

  const data = await response.json();
  if (!data) {
    return { contacts: [], initiator: null };
  }

  return parseContactsResponse(data, userAadObjectId);
}

async function fetchAdminListFallback(
  userAadObjectId: string,
  teamId: string = SOS_ALL_TEAMS_TEAM_ID,
): Promise<{ contacts: SosAdminContact[]; initiator: SosInitiatorUser | null }> {
  return fetchContactsPayload("getAdminList", userAadObjectId, teamId);
}

/**
 * User-scoped SOS: emergency contacts across all teams, then admin fallback.
 * Does not use paired device teamId — desktop pairing is to the user.
 */
export async function resolveSosRecipients(
  userAadObjectId: string,
): Promise<SosRecipientsResult> {
  const teamId = SOS_ALL_TEAMS_TEAM_ID;
  let emergency: SosAdminContact[] = [];
  let emergencyInitiator: SosInitiatorUser | null = null;
  let emergencyError: unknown;

  try {
    const parsed = await fetchContactsPayload(
      "getEmergencyContactUsers",
      userAadObjectId,
      teamId,
    );
    emergency = parsed.contacts;
    emergencyInitiator = parsed.initiator;
  } catch (error) {
    emergencyError = error;
    await logger.warn("sos", "Emergency contacts fetch failed; trying admin fallback", {
      userAadObjectId,
      teamId,
      scope: "all_teams",
      error: error instanceof Error ? error.message : String(error),
    });
  }

  if (emergency.length > 0) {
    const result: SosRecipientsResult = {
      contacts: emergency,
      initiator: emergencyInitiator,
      emergencyCount: emergency.length,
      adminFallbackCount: 0,
      source: "emergency",
      scope: "all_teams",
    };
    await logger.info("sos", "Resolved SOS recipients from emergency contacts", {
      userAadObjectId,
      teamId,
      scope: result.scope,
      emergencyCount: result.emergencyCount,
      adminFallbackCount: 0,
      source: result.source,
      hasInitiator: Boolean(result.initiator?.user_id),
    });
    return result;
  }

  let adminFallback: SosAdminContact[] = [];
  let adminInitiator: SosInitiatorUser | null = null;
  try {
    const parsed = await fetchAdminListFallback(userAadObjectId, teamId);
    adminFallback = parsed.contacts;
    adminInitiator = parsed.initiator;
  } catch (error) {
    await logger.warn("sos", "Admin list fallback failed", {
      userAadObjectId,
      teamId,
      scope: "all_teams",
      error: error instanceof Error ? error.message : String(error),
      priorEmergencyError:
        emergencyError instanceof Error
          ? emergencyError.message
          : emergencyError
            ? String(emergencyError)
            : undefined,
    });
    if (emergencyError) {
      throw emergencyError instanceof Error
        ? emergencyError
        : new Error(String(emergencyError));
    }
    throw error;
  }

  const result: SosRecipientsResult = {
    contacts: adminFallback,
    initiator: adminInitiator,
    emergencyCount: 0,
    adminFallbackCount: adminFallback.length,
    source: adminFallback.length > 0 ? "admin_fallback" : "none",
    scope: "all_teams",
  };

  await logger.info("sos", "Resolved SOS recipients", {
    userAadObjectId,
    teamId,
    scope: result.scope,
    emergencyCount: result.emergencyCount,
    adminFallbackCount: result.adminFallbackCount,
    source: result.source,
    hasInitiator: Boolean(result.initiator?.user_id),
  });

  return result;
}
