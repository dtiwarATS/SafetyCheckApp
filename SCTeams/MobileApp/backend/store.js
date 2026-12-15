/**
 * In-memory FCM token store.
 * Note: data is lost when the backend process restarts.
 */
const tokenStore = new Map();

function normalizeId(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizePlatform(platform) {
  return typeof platform === 'string' && platform.trim() ? platform.trim().toLowerCase() : 'android';
}

/**
 * Save FCM token and device info. Inserts only - no updates. Allows multiple devices per user.
 * @param {string} userId
 * @param {string} fcmToken
 * @param {string} platform
 * @param {object} deviceInfo - optional: { osVersion, deviceBrand, deviceManufacturer, deviceModel, authStatus }
 */
async function saveToken(userId, fcmToken, platform = 'android', deviceInfo = {}) {
  const uid = normalizeId(userId);
  const token = typeof fcmToken === 'string' ? fcmToken.trim() : '';
  const normalizedPlatform = normalizePlatform(platform);
  console.log('[store] saveToken CALLED:', { userId: uid, fcmToken: token, platform: normalizedPlatform, deviceInfo });

  if (!uid || !token) {
    console.log('[store] saveToken SKIP: userId or fcmToken missing');
    return;
  }

  const existing = tokenStore.get(uid) || [];
  const alreadyExists = existing.some((row) => row.fcmToken === token);
  if (alreadyExists) {
    console.log('[store] saveToken SKIP: duplicate token for userId:', uid);
    return;
  }

  existing.push({
    fcmToken: token,
    platform: normalizedPlatform,
    deviceInfo: {
      osVersion: deviceInfo?.osVersion ?? null,
      deviceBrand: deviceInfo?.deviceBrand ?? null,
      deviceManufacturer: deviceInfo?.deviceManufacturer ?? null,
      deviceModel: deviceInfo?.deviceModel ?? null,
      authStatus: deviceInfo?.authStatus ?? null,
    },
  });
  tokenStore.set(uid, existing);
  console.log('[store] saveToken INSERT executed successfully for userId:', uid);
}

async function getToken(userId) {
  const tokens = await getTokens(userId);
  return tokens.length > 0 ? tokens[0].fcmToken : null;
}

/**
 * Get FCM tokens for multiple users (e.g. admins). Filters by platform and auth_status.
 * @param {string[]} userIds - Admin AAD Object IDs
 * @param {string} platform - 'android' | 'ios' (default 'android')
 * @returns {Promise<Array<{user_id: string, fcmToken: string}>>}
 */
async function getTokensForUsers(userIds, platform = 'android') {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];

  const wantedPlatform = normalizePlatform(platform);
  const sanitized = [...new Set(userIds.map(normalizeId).filter(Boolean))];
  if (sanitized.length === 0) return [];

  const rows = [];
  for (const uid of sanitized) {
    const entries = tokenStore.get(uid) || [];
    for (const row of entries) {
      const authStatus = row.deviceInfo?.authStatus ?? null;
      if (normalizePlatform(row.platform) === wantedPlatform && (authStatus === 1 || authStatus == null)) {
        rows.push({ user_id: uid, fcmToken: row.fcmToken });
      }
    }
  }
  return rows;
}

/**
 * Get all FCM tokens for a user (multiple devices).
 * @param {string} userId
 * @returns {Promise<Array<{fcmToken: string, platform: string}>>}
 */
async function getTokens(userId) {
  const uid = normalizeId(userId);
  if (!uid) return [];

  const entries = tokenStore.get(uid) || [];
  return entries.map((row) => ({
    fcmToken: row.fcmToken,
    platform: normalizePlatform(row.platform),
  }));
}

function getAllTokens() {
  throw new Error('getAllTokens requires async - use getAllTokensAsync');
}

async function getAllTokensAsync() {
  const out = {};
  for (const [uid, entries] of tokenStore.entries()) {
    out[uid] = entries.map((row) => ({
      fcmToken: row.fcmToken,
      platform: normalizePlatform(row.platform),
    }));
  }
  return out;
}

module.exports = { saveToken, getToken, getTokens, getTokensForUsers, getAllTokens, getAllTokensAsync };
