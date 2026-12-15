/**
 * Fetches emergency contacts (adminlist) from backend.
 * Used after login to populate session with the list of users to notify on SOS.
 */

import config from '../config/sosConfig';

const GET_EMERGENCY_CONTACT_USERS_PATH = '/areyousafetabhandler/getEmergencyContactUsers';

function normalizeContactRow(item) {
  if (!item || typeof item !== 'object') return null;
  const id = String(
    item.user_aadobject_id ??
      item.userAadObjectId ??
      item.user_id ??
      item.userId ??
      '',
  ).trim();
  const name = String(
    item.user_name ?? item.userName ?? item.name ?? item.title ?? '',
  ).trim();
  // Keep full backend fields (serviceUrl, tenant, team_id, user_id) for Teams-compatible notify.
  return {
    ...item,
    user_aadobject_id: id || String(item.user_aadobject_id || ''),
    user_name: name || String(item.user_name || item.userName || ''),
  };
}

/**
 * Fetch emergency contact users for the given user and team.
 * Backend returns [[admins...], [initiatorRows...]] — first sub-array is contacts to notify.
 * When teamId is null, use "null" as query param (personal / all-teams scope — same as SOS create).
 *
 * @param {string} userId - User's AAD object ID
 * @param {string|null|undefined} teamId - Team ID (null/undefined for personal scope)
 * @returns {Promise<{ adminlist: Array, initiator: object|null }>}
 */
export async function fetchEmergencyContactUsers(userId, teamId) {
  if (!userId) {
    console.warn('[emergencyContactsService] fetchEmergencyContactUsers: missing userId');
    return { adminlist: [], initiator: null };
  }

  const baseUrl = (config.baseUrl || '').replace(/\/$/, '');
  const teamIdParam = teamId != null && teamId !== '' ? String(teamId) : 'null';
  const params = new URLSearchParams({
    userId: String(userId),
    teamid: teamIdParam,
  });
  const url = `${baseUrl}${GET_EMERGENCY_CONTACT_USERS_PATH}?${params.toString()}`;
  const myId = String(userId).trim().toLowerCase();

  try {
    if (__DEV__) {
      console.log(
        '[emergencyContactsService] fetchEmergencyContactUsers - URL:',
        url,
        'userId:',
        userId,
        'teamId:',
        teamIdParam,
      );
    }
    const response = await fetch(url, { method: 'GET' });
    if (!response.ok) {
      console.warn(
        '[emergencyContactsService] fetchEmergencyContactUsers failed:',
        response.status,
        response.statusText,
      );
      return { adminlist: [], initiator: null };
    }

    const data = await response.json().catch(() => null);
    if (!data) {
      if (__DEV__) {
        console.log(
          '[emergencyContactsService] fetchEmergencyContactUsers - empty or non-JSON response',
        );
      }
      return { adminlist: [], initiator: null };
    }

    let adminRows = [];
    let initiatorRows = [];
    if (Array.isArray(data) && data.length > 0 && Array.isArray(data[0])) {
      // Correct shape: [contacts, initiatorMemberships] — do NOT flatten (would include self).
      adminRows = data[0];
      initiatorRows = Array.isArray(data[1]) ? data[1] : [];
    } else if (Array.isArray(data)) {
      adminRows = data;
    } else {
      adminRows = [data];
    }

    if (__DEV__ && adminRows.length > 0 && typeof adminRows[0] === 'object') {
      console.log(
        '[emergencyContactsService] fetchEmergencyContactUsers - raw item keys:',
        Object.keys(adminRows[0] || {}),
      );
    }

    const normalized = adminRows
      .map(normalizeContactRow)
      .filter((item) => item && String(item.user_aadobject_id || '').trim());

    // Never treat the requester as an SOS recipient (Teams UI .flat() sometimes does).
    const withoutSelf = normalized.filter(
      (item) =>
        String(item.user_aadobject_id || '')
          .trim()
          .toLowerCase() !== myId,
    );

    const seen = new Set();
    const adminlist = withoutSelf.filter((item) => {
      const id = String(item.user_aadobject_id).trim().toLowerCase();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });

    const initiator = normalizeContactRow(initiatorRows[0]) || null;

    if (__DEV__) {
      console.log(
        '[emergencyContactsService] fetchEmergencyContactUsers - adminlist length:',
        adminlist.length,
        'names:',
        adminlist.map((a) => a.user_name || a.user_aadobject_id),
        'initiator:',
        initiator?.user_name || initiator?.user_aadobject_id || null,
      );
    }
    return { adminlist, initiator };
  } catch (err) {
    console.warn(
      '[emergencyContactsService] fetchEmergencyContactUsers error:',
      err?.message,
    );
    return { adminlist: [], initiator: null };
  }
}
