/**
 * SOS push notification service. Sends FCM notifications to admins when an SOS is requested.
 */
const { getTokensForUsers } = require('./store');
const { sendPushNotification, initFirebase } = require('./fcm');

/**
 * Send SOS push notifications to admins who have Android FCM tokens.
 * @param {object[]} admins - Admin objects with user_aadobject_id, user_name
 * @param {object} user - Requester user object with user_name
 * @param {string} userAadObjId - Requester's AAD Object ID (person who clicked SOS)
 * @param {string|number} requestAssistanceid - SOS request ID
 * @param {string} baseUrl - Base URL for accept link 
 * @returns {Promise<{ sent: number }>}
 */
async function sendSosPushToAdmins(admins, user, userAadObjId, requestAssistanceid, baseUrl) {
  if (!admins || admins.length === 0) return { sent: 0 };
  const adminIds = [...new Set(admins.map((a) => a.user_aadobject_id).filter(Boolean))];
  if (adminIds.length === 0) return { sent: 0 };

  let tokens;
  try {
    tokens = await getTokensForUsers(adminIds, 'android');
  } catch (err) {
    console.error('[sendSosPushToAdmins] getTokensForUsers error:', err);
    return { sent: 0 };
  }
  if (!tokens || tokens.length === 0) return { sent: 0 };

  initFirebase();
  const title = 'SOS Alert';
  const body = `${user?.user_name || 'Someone'} needs assistance`;
  let sentCount = 0;

  for (const row of tokens) {
    const adminId = row.user_id;
    const acceptLink = `${(baseUrl || '').replace(/\/$/, '')}/acceptSOS?id=${requestAssistanceid}&adminId=${adminId}`;
    const data = {
      requestAssistanceid: String(requestAssistanceid),
      userAadObjId: String(userAadObjId || ''),
      adminId,
      acceptLink,
    };
    try {
      await sendPushNotification(row.fcmToken, title, body, data);
      sentCount++;
      console.log('[sendSosPushToAdmins] SENT to admin', adminId);
    } catch (err) {
      console.error('[sendSosPushToAdmins] sendPushNotification error for admin', adminId, err?.message);
    }
  }

  return { sent: sentCount };
}

module.exports = { sendSosPushToAdmins };
