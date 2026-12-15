/**
 * Session service: stores user-specific config obtained from login and emergency-contacts API.
 * Replaces hardcoded userId, userName, teamId, adminlist in sosConfig.
 *
 * Flow:
 * 1. User logs in -> AuthContext calls setSession(userData, adminlist, initiator)
 * 2. Consumers (sosApi, ChatScreen, notificationService) call getEffectiveConfig()
 * 3. On logout -> clearSession()
 */

import config from '../config/sosConfig';

/** In-memory session. Set on login, cleared on logout. */
let session = null;

/**
 * Set the current session from login/restore.
 * @param {object} userData - From validateCode: { userId, aadObjectId, team_id, user_name, email }
 * @param {Array} adminlist - Emergency contacts (recipients only, not self)
 * @param {object|null} [initiator] - Requester membership row from getEmergencyContactUsers[1][0]
 */
export function setSession(userData, adminlist = [], initiator = null) {
  if (!userData) {
    session = null;
    return;
  }
  const userId = userData.aadObjectId ?? userData.userId ?? userData.user_aadobject_id;
  const teamId = userData.team_id ?? userData.teamId;
  const userName = userData.user_name ?? userData.userName;
  session = {
    userId: userId || '',
    userName: userName || '',
    tenantId: userData.tenantId ?? userData.tenant_id ?? userData.tenantid ?? '',
    teamId: teamId || '',
    adminlist: Array.isArray(adminlist) ? adminlist : [],
    initiator: initiator && typeof initiator === 'object' ? initiator : null,
  };
}

/**
 * Get current session (or null if not logged in).
 * @returns {{ userId, userName, teamId, adminlist, initiator } | null}
 */
export function getSession() {
  return session;
}

/**
 * Clear session on logout.
 */
export function clearSession() {
  session = null;
}

/**
 * Merges static config (sosConfig) with session data.
 * Use this instead of importing config directly for user-specific values.
 *
 * @returns {object} Full config object with baseUrl, socketUrl, userId, userName, teamId, adminlist, initiator, tenantId, etc.
 */
export function getEffectiveConfig() {
  const cfg = { ...config };
  if (session) {
    cfg.userId = session.userId;
    cfg.userName = session.userName;
    cfg.teamId = session.teamId;
    cfg.adminlist = session.adminlist;
    cfg.initiator = session.initiator;
    if (session.tenantId) cfg.tenantId = session.tenantId;
  }
  return cfg;
}
