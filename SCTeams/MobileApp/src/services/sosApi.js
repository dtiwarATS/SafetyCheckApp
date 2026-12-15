import { getEffectiveConfig } from './sessionService';
import { upsertSosAlert } from './activeIncidentsStore';

/**
 * Format emergency-contact names for the requester confirmation bubble
 * (e.g. "Alice, Bob, and Carol").
 */
export function formatEmergencyContactNames(adminlist) {
  const names = (Array.isArray(adminlist) ? adminlist : [])
    .map((a) => {
      const name = String(
        a?.user_name || a?.userName || a?.name || a?.title || '',
      ).trim();
      if (name) return name;
      const id = String(a?.user_aadobject_id || a?.userId || '').trim();
      return id ? 'Safety officer' : '';
    })
    .filter(Boolean);
  if (names.length === 0) return null;
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

/**
 * Nested [admins, [initiator]] shape expected by Teams proactive/socket fast path.
 */
function buildNestedAdminlistPayload(config) {
  const admins = Array.isArray(config?.adminlist) ? config.adminlist : [];
  const initiator =
    config?.initiator && typeof config.initiator === 'object'
      ? config.initiator
      : {
          user_aadobject_id: config?.userId || '',
          user_name: config?.userName || '',
          user_id: config?.userId || '',
        };
  return [admins, [initiator]];
}

/**
 * Merge session admin AAD ids with Step 1 sent_to_ids so FCM hits everyone
 * the server recorded (not only the cached login list).
 */
function collectSosRecipientIds(config, step1Data = null) {
  const ids = [];
  const seen = new Set();
  const pushId = (raw) => {
    const id = String(raw || '').trim();
    if (!id) return;
    const key = id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ids.push(id);
  };

  const adminlist = config?.adminlist || [];
  adminlist.forEach((a) =>
    pushId(a?.user_aadobject_id ?? a?.userAadObjectId ?? a?.userId),
  );

  const sentRaw =
    step1Data?.sent_to_ids ??
    step1Data?.sentToIds ??
    step1Data?.Sent_To_Ids ??
    '';
  if (typeof sentRaw === 'string' && sentRaw.trim()) {
    sentRaw.split(',').forEach((s) => pushId(s));
  } else if (Array.isArray(sentRaw)) {
    sentRaw.forEach((s) => pushId(s));
  }

  const myId = String(config?.userId || '')
    .trim()
    .toLowerCase();
  return ids.filter((id) => id.toLowerCase() !== myId);
}

/**
 * Format timestamp as MM-dd-yyyy hh:mm tt (e.g. 01-30-2026 02:45 PM)
 */
const formatTimestamp = () => {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const y = now.getFullYear();
  const h = now.getHours();
  const min = String(now.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${m}-${d}-${y} ${String(h12).padStart(2, '0')}:${min} ${ampm}`;
};

/**
 * Safely parse response text as JSON. Handles non-JSON responses (e.g. "ok", HTML).
 */
const safeParseJson = (text, context = '') => {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    console.log(`[SOS API] ${context} - Empty response body`);
    return null;
  }
  if (trimmed[0] !== '{' && trimmed[0] !== '[') {
    console.log(`[SOS API] ${context} - Response is not JSON, raw text:`, trimmed.substring(0, 100));
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch (e) {
    console.log(`[SOS API] ${context} - JSON parse error:`, e?.message, 'Raw text:', trimmed.substring(0, 200));
    throw e;
  }
};

/** Step 1 must finish quickly so chat can leave the typing state. */
const STEP1_TIMEOUT_MS = 20000;
/** Background notify can be long; keep a finite limit to avoid hung fetches. */
const BACKGROUND_NOTIFY_TIMEOUT_MS = 120000;

/**
 * fetch with AbortController timeout. Throws a clear Error on timeout.
 */
const fetchWithTimeout = async (url, options = {}, timeoutMs = STEP1_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(
        `Request timed out after ${Math.round(timeoutMs / 1000)}s. Please check your connection and try again.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
};

/**
 * Step 1 - Create the SOS request (personal scope: teamid=null)
 * GET {baseUrl}/areyousafetabhandler/requestAssistance/?userId={userId}&ts={timestamp}&teamid=null
 * Returns full assistance object, including { id, sent_to_names, ... }
 */
export const createSosRequest = async () => {
  const config = getEffectiveConfig();
  const ts = formatTimestamp();
  const params = new URLSearchParams({
    userId: config.userId,
    ts,
    teamid: 'null',
  });
  const url = `${(config.baseUrl || '').replace(/\/$/, '')}/areyousafetabhandler/requestAssistance/?${params.toString()}`;

  console.log('[SOS API] Step 1 - Requesting assistance (personal scope, teamid=null)');
  console.log('[SOS API] Step 1 - URL:', url);
  console.log('[SOS API] Step 1 - Params: userId=', config.userId, ', ts=', ts, ', teamid=null');

  const response = await fetchWithTimeout(url, { method: 'GET' }, STEP1_TIMEOUT_MS);

  console.log('[SOS API] Step 1 - Response status:', response.status, response.statusText);
  console.log('[SOS API] Step 1 - Content-Type:', response.headers.get('Content-Type'));

  const responseText = await response.text();
  console.log('[SOS API] Step 1 - Raw response (first 500 chars):', responseText.substring(0, 500));

  if (!response.ok) {
    throw new Error(`Request assistance failed: ${response.status} ${response.statusText}. Body: ${responseText.substring(0, 200)}`);
  }

  const data = safeParseJson(responseText, 'Step 1');
  if (!data) {
    const msg = responseText.trim().toLowerCase();
    if (msg.includes('no safety officers')) {
      throw new Error('No safety officers are configured for your team. Please contact your administrator to set up emergency contacts.');
    }
    throw new Error(`Step 1: API returned non-JSON response. Expected {"id":"..."}. Got: ${responseText.substring(0, 100)}`);
  }

  const sosRequestId = data?.id;
  console.log('[SOS API] Step 1 - Parsed data:', data, 'sosRequestId:', sosRequestId);

  if (!sosRequestId) {
    throw new Error(`Invalid response: missing id. Response: ${JSON.stringify(data)}`);
  }

  return data;
};

/**
 * Step 2 - Send proactive message (personal scope: teamId=null)
 * POST {baseUrl}/areyousafetabhandler/sendNeedAssistanceProactiveMessage/?userId=...&teamId=null&requestAssistance=...&issendemail=true
 * Body: { "data": { "adminlist": "<JSON string>", "ulocData": null } }
 */
export const sendProactiveMessage = async (sosRequestId) => {
  const config = getEffectiveConfig();
  const params = new URLSearchParams({
    userId: config.userId,
    teamId: 'null',
    requestAssistance: sosRequestId,
    issendemail: 'true',
  });
  const url = `${(config.baseUrl || '').replace(/\/$/, '')}/areyousafetabhandler/sendNeedAssistanceProactiveMessage/?${params.toString()}`;

  const body = {
    data: {
      // Nested [admins, [initiator]] — same shape Teams / desktop socket uses.
      adminlist: JSON.stringify(buildNestedAdminlistPayload(config)),
      ulocData: null,
    },
  };

  console.log('[SOS API] Step 2 - Sending proactive message');
  console.log('[SOS API] Step 2 - URL:', url);
  console.log('[SOS API] Step 2 - Body:', JSON.stringify(body, null, 2));

  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    BACKGROUND_NOTIFY_TIMEOUT_MS,
  );

  console.log('[SOS API] Step 2 - Response status:', response.status, response.statusText);
  console.log('[SOS API] Step 2 - Content-Type:', response.headers.get('Content-Type'));

  const responseText = await response.text();
  console.log('[SOS API] Step 2 - Raw response (first 500 chars):', responseText.substring(0, 500));

  if (!response.ok) {
    throw new Error(`Send proactive message failed: ${response.status} ${response.statusText}. Body: ${responseText.substring(0, 200)}`);
  }

  // Step 2 may return non-JSON (e.g. "ok", empty). Treat 2xx as success.
  const parsed = safeParseJson(responseText, 'Step 2');
  if (parsed) {
    console.log('[SOS API] Step 2 - Parsed response:', parsed);
  } else {
    console.log('[SOS API] Step 2 - Non-JSON response, treating as success (status was', response.status, ')');
  }

  return true;
};

/**
 * Get all user assistance data
 * GET {baseUrl}/areyousafetabhandler/getAllUserAssistanceData/?&teamid={teamId}&userId={userId}
 * Returns array of assistance objects
 */
export const getAllUserAssistanceData = async () => {
  const config = getEffectiveConfig();
  const params = new URLSearchParams({
    teamid: config.teamId,
    userId: config.userId,
  });
  const url = `${(config.baseUrl || '').replace(/\/$/, '')}/areyousafetabhandler/getAllUserAssistanceData/?&${params.toString()}`;

  console.log('[SOS API] getAllUserAssistanceData - Fetching assistance data');
  console.log('[SOS API] getAllUserAssistanceData - URL:', url);
  console.log('[SOS API] getAllUserAssistanceData - Params: userId=', config.userId, ', teamid=', config.teamId);

  const response = await fetch(url, { method: 'GET' });

  console.log('[SOS API] getAllUserAssistanceData - Response status:', response.status, response.statusText);
  console.log('[SOS API] getAllUserAssistanceData - Content-Type:', response.headers.get('Content-Type'));

  const responseText = await response.text();
  console.log('[SOS API] getAllUserAssistanceData - Raw response (first 500 chars):', responseText.substring(0, 500));

  if (!response.ok) {
    throw new Error(`Get assistance data failed: ${response.status} ${response.statusText}. Body: ${responseText.substring(0, 200)}`);
  }

  const data = safeParseJson(responseText, 'getAllUserAssistanceData');
  if (!data) {
    // Backend sometimes returns 200 with empty body; treat as no data so polling continues
    console.log('[SOS API] getAllUserAssistanceData - Empty or non-JSON body, returning []');
    return [];
  }

  if (!Array.isArray(data)) {
    console.log('[SOS API] getAllUserAssistanceData - Response was not array, returning []');
    return [];
  }

  console.log('[SOS API] getAllUserAssistanceData - Parsed data:', data, 'Count:', data.length);

  return data;
};

const OPEN_SOS_MAX_AGE_MS = 48 * 60 * 60 * 1000;
const OPEN_SOS_SYNC_LIMIT = 8;

function parseAssistanceDate(row) {
  const raw =
    row?.Real_requested_date ||
    row?.real_requested_date ||
    row?.requested_date ||
    row?.requestedDate ||
    null;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isOpenAssistanceRow(row) {
  const status = String(row?.status || '').toLowerCase();
  if (status.includes('close') || status === 'closed' || status === 'resolved') {
    return false;
  }
  if (row?.closed_by_user || row?.closed_at) return false;
  const fr = row?.first_responder || row?.FIRST_RESPONDER;
  if (fr && String(fr).trim()) return false;
  return true;
}

function shouldSyncAssistanceForUser(row, config) {
  const myId = String(config?.userId || '').trim().toLowerCase();
  const myName = String(config?.userName || '').trim().toLowerCase();
  const requesterAad = String(
    row?.user_aadobject_id || row?.userAadObjId || '',
  )
    .trim()
    .toLowerCase();
  const requesterName = String(
    row?.UserName || row?.user_name || row?.userName || '',
  )
    .trim()
    .toLowerCase();

  // Do not show the requester their own SOS as a responder card.
  if (myId && requesterAad && myId === requesterAad) return false;
  if (myName && requesterName && myName === requesterName) return false;

  const sentIds = String(row?.sent_to_ids || '');
  const sentNames = String(
    row?.SentToUserNames || row?.sent_to_names || '',
  ).toLowerCase();

  if (myId && sentIds.toLowerCase().includes(myId)) return true;
  if (myName && sentNames.includes(myName)) return true;

  // Teams user_id is often in sent_to_ids (not AAD). Mobile session may only have AAD,
  // so include recent open team SOS for responders when we cannot match precisely.
  // Own SOS is already excluded above by AAD/name.
  return true;
}

/**
 * Pull recent open SOS into local Chat history so the latest alert shows
 * even if the user never taps the push notification.
 */
export const syncOpenSosAlertsIntoChat = async () => {
  try {
    const config = getEffectiveConfig();
    if (!config?.userId || !config?.teamId) return [];

    const rows = await getAllUserAssistanceData();
    if (!Array.isArray(rows) || rows.length === 0) return [];

    const now = Date.now();
    const openRecent = rows
      .filter((row) => isOpenAssistanceRow(row))
      .filter((row) => {
        const d = parseAssistanceDate(row);
        if (!d) return true;
        return now - d.getTime() <= OPEN_SOS_MAX_AGE_MS;
      })
      .filter((row) => shouldSyncAssistanceForUser(row, config))
      .slice(0, OPEN_SOS_SYNC_LIMIT);

    const upserted = [];
    for (const row of openRecent) {
      const id = row?.id ?? row?.requestAssistanceid;
      if (id == null) continue;
      const userName =
        row?.UserName || row?.user_name || row?.userName || 'Someone';
      const locationParts = [row?.CITY, row?.COUNTRY].filter(Boolean);
      const saved = await upsertSosAlert({
        type: 'SOS',
        requestAssistanceid: String(id),
        userAadObjId: String(row?.user_aadobject_id || ''),
        userName: String(userName),
        location: locationParts.join(', '),
        comment: String(row?.comments || ''),
        title: 'SOS Alert',
        body: `${userName} needs assistance`,
      });
      if (saved) upserted.push(saved);
    }

    if (__DEV__) {
      console.log(
        '[SOS API] syncOpenSosAlertsIntoChat upserted',
        upserted.length,
      );
    }
    return upserted;
  } catch (e) {
    console.warn('[SOS API] syncOpenSosAlertsIntoChat error:', e?.message);
    return [];
  }
};

/**
 * Add user comment to an existing assistance request.
 * PUT {baseUrl}/areyousafetabhandler/addCommentToAssistance?userAadObjId=...&teamid=...&assistId=...&ts=...
 * Body: { comment: string }
 */
export const addCommentToAssistance = async ({ assistId, comment }) => {
  const trimmedComment = (comment || '').trim();
  if (!trimmedComment) {
    throw new Error('Comment is required');
  }
  if (!assistId) {
    throw new Error('assistId is required');
  }

  const config = getEffectiveConfig();
  const ts = formatTimestamp();
  const params = new URLSearchParams({
    userAadObjId: config.userId || '',
    teamid: config.teamId || '',
    assistId: String(assistId),
    ts,
  });
  const url = `${(config.baseUrl || '').replace(/\/$/, '')}/areyousafetabhandler/addCommentToAssistance?${params.toString()}`;

  console.log('[SOS API] addCommentToAssistance - URL:', url);
  console.log('[SOS API] addCommentToAssistance - Body:', { comment: trimmedComment });

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ comment: trimmedComment }),
  });

  const responseText = await response.text();
  console.log('[SOS API] addCommentToAssistance - Response status:', response.status, response.statusText);
  console.log('[SOS API] addCommentToAssistance - Raw response:', responseText.substring(0, 200));

  if (!response.ok) {
    throw new Error(
      `Add comment failed: ${response.status} ${response.statusText}. Body: ${responseText.substring(0, 200)}`
    );
  }

  const parsed = safeParseJson(responseText, 'addCommentToAssistance');
  return parsed ?? true;
};

/**
 * Step 3 - Send SOS push notifications to admins via sendNotification endpoint (one call per admin)
 * Uses session adminlist if available; otherwise falls back to sent_to_ids from Step 1 response.
 * @param {string|number} sosRequestId
 * @param {object} [step1Data] - Optional createSosRequest response with sent_to_ids (comma-separated admin IDs)
 */
const sendNotificationsToAdmins = async (sosRequestId, step1Data = null) => {
  const config = getEffectiveConfig();
  console.log('[SOS API] sendNotificationsToAdmins - ENTRY sosRequestId:', sosRequestId);
  const baseUrl = config.fcmRegisterBaseUrl || config.baseUrl;
  // Union cached contacts + server sent_to_ids so we don't miss officers
  // that personal-scope Step 1 included but login-scoped cache omitted.
  const adminIds = collectSosRecipientIds(config, step1Data);
  console.log(
    '[SOS API] sendNotificationsToAdmins - recipient count:',
    adminIds.length,
    'ids:',
    adminIds,
  );
  console.log('[SOS API] sendNotificationsToAdmins - baseUrl:', baseUrl, 'adminIds length:', adminIds.length);
  if (!baseUrl || adminIds.length === 0) {
    console.warn('[SOS API] sendNotificationsToAdmins - SKIP: baseUrl=' + !!baseUrl + ', adminIds=' + adminIds.length + '. Ensure getEmergencyContactUsers returns admins or requestAssistance returns sent_to_ids.');
    return;
  }
  const base = baseUrl.replace(/\/$/, '');
  // Only use sendNotificationPathPrefix; do NOT fall back to fcmRegisterPathPrefix - Azure areyousafetabhandler routes are at root.
  const rawPrefix = config.sendNotificationPathPrefix;
  const prefix = (rawPrefix != null && rawPrefix !== '') ? String(rawPrefix).replace(/\/$/, '') : '';
  const path = prefix ? `${prefix}/areyousafetabhandler/sendNotification` : '/areyousafetabhandler/sendNotification';
  const url = base + path;
  console.log('[SOS API] sendNotificationsToAdmins - POST URL:', url, prefix ? '(prefix: ' + prefix + ')' : '');
  const title = 'SOS Alert';
  const body = `${config.userName || 'Someone'} needs assistance`;
  const userAadObjId = config.userId || '';
  let sentCount = 0;
  const adminCount = adminIds.length;
  console.log('[SOS API] sendNotificationsToAdmins - Looping over', adminCount, 'admin(s)');
  for (let i = 0; i < adminIds.length; i++) {
    const userId = adminIds[i];
    console.log('[SOS API] sendNotificationsToAdmins - Admin', i + 1, '/', adminCount, 'userId:', userId);
    const payload = {
      userId,
      title,
      body,
      data: {
        type: 'SOS',
        requestAssistanceid: String(sosRequestId),
        userAadObjId,
        userName: String(config.userName || ''),
        adminId: String(userId),
      },
    };
    console.log('[SOS API] sendNotificationsToAdmins - Fetching sendNotification for userId:', userId, 'payload:', JSON.stringify(payload));
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const responseText = await response.text();
      console.log('[SOS API] sendNotificationsToAdmins - Response status:', response.status, 'body:', responseText?.substring(0, 200));
      if (response.ok) {
        sentCount++;
        console.log('[SOS API] sendNotificationsToAdmins - SENT to admin', userId);
      } else {
        console.warn('[SOS API] sendNotificationsToAdmins - FAILED for', userId, 'status:', response.status, 'body:', responseText);
      }
    } catch (err) {
      console.warn('[SOS API] sendNotificationsToAdmins - FETCH ERROR for', userId, ':', err?.message, err);
    }
  }
  console.log('[SOS API] sendNotificationsToAdmins - EXIT sentCount:', sentCount, '/', adminCount);
  if (sentCount < adminCount && adminCount > 0) {
    console.warn('[SOS API] sendNotificationsToAdmins - Some admins did not receive. Check: 1) Admins opened app and granted notifications 2) registerFcmToken stores token under same userId 3) Azure sendNotification endpoint exists and returns 200.');
  }
};

const EVENT_SOS_REQUEST = 'sos_request';
const ACK_TIMEOUT_MS = 4000; // Fail fast to HTTP if socket ack is slow; UI no longer waits on this.

/**
 * Request SOS assistance via Socket.IO (fast path).
 * Emits sos_request and resolves via acknowledgment callback.
 * Officer FCM/Teams notify still runs in background after ack (same as HTTP).
 * @param {object} socket - Connected Socket.IO client
 * @returns {Promise<{ success: boolean, sosRequestId?: string, sentToNames?: string, error?: string }>}
 */
export const requestSosAssistanceViaSocket = (socket) => {
  return new Promise((resolve) => {
    if (!socket || typeof socket.emit !== 'function') {
      resolve({ success: false, error: 'Invalid socket' });
      return;
    }
    const config = getEffectiveConfig();
    const { userId, userName, adminlist } = config;
    const adminArray = Array.isArray(adminlist) ? adminlist : [];

    if (!userId || !userName) {
      resolve({ success: false, error: 'userId and userName required' });
      return;
    }
    if (adminArray.length === 0) {
      resolve({ success: false, error: 'adminlist must be non-empty for WebSocket SOS' });
      return;
    }

    const payload = {
      userId,
      userName,
      teamId: 'null',
      // Nested shape for desktop/socket fast path when supported.
      adminlist: buildNestedAdminlistPayload(config),
    };

    console.log('[SOS API] requestSosAssistanceViaSocket - emitted, waiting for ack');

    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      console.warn('[SOS API] requestSosAssistanceViaSocket - ack timeout');
      resolve({ success: false, error: 'SOS request acknowledgment timeout' });
    }, ACK_TIMEOUT_MS);

    socket.emit(EVENT_SOS_REQUEST, payload, (response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      const res = response || {};
      const success = res.success === true;
      // Socket ack only creates the SOS row + broadcasts new_sos_teams.
      // FCM/Teams officer notify still must run (same as HTTP path) or responders
      // get Chat updates with no push notification.
      if (success && res.sosRequestId) {
        notifyOfficersInBackground(res.sosRequestId, {
          id: res.sosRequestId,
          sent_to_names: res.sentToNames,
        });
      }
      resolve({
        success,
        sosRequestId: res.sosRequestId,
        sentToNames: res.sentToNames,
        error: res.error,
      });
    });
  });
};

/**
 * Notify officers in the background (Teams/SMS/email/WhatsApp + FCM).
 * Must not block the chat UI — same pattern as the socket SOS path.
 */
const notifyOfficersInBackground = (sosRequestId, step1Data) => {
  void (async () => {
    const bgStart = Date.now();
    try {
      console.log('[SOS API] background notify - Step 2 (sendProactiveMessage) starting');
      await sendProactiveMessage(sosRequestId);
      console.log(
        '[SOS API] background notify - Step 2 done in',
        Date.now() - bgStart,
        'ms',
      );
    } catch (err) {
      console.warn(
        '[SOS API] background notify - Step 2 failed:',
        err?.message,
      );
    }
    try {
      const t3 = Date.now();
      console.log('[SOS API] background notify - Step 3 (sendNotificationsToAdmins) starting');
      await sendNotificationsToAdmins(sosRequestId, step1Data);
      console.log(
        '[SOS API] background notify - Step 3 done in',
        Date.now() - t3,
        'ms. Total background:',
        Date.now() - bgStart,
        'ms',
      );
    } catch (err) {
      console.warn(
        '[SOS API] background notify - Step 3 failed:',
        err?.message,
      );
    }
  })();
};

/**
 * Request SOS assistance via HTTP.
 * Completes as soon as Step 1 creates the assistance row (so chat can leave
 * the typing state). Officer notifications run in the background — waiting
 * for them previously hung the UI for ~60s+ and surfaced gateway/timeouts.
 * @returns {Promise<{ success: boolean, sosRequestId?: string, sentToNames?: string, error?: string }>}
 */
export const requestSosAssistance = async () => {
  const startMs = Date.now();
  console.log('[SOS API] requestSosAssistance - Starting at', new Date().toISOString());
  try {
    const t1 = Date.now();
    console.log('[SOS API] requestSosAssistance - Calling Step 1 (createSosRequest)');
    const step1Data = await createSosRequest();
    const sosRequestId = step1Data?.id;
    const sentToNames = step1Data?.sent_to_names;
    console.log(
      '[SOS API] requestSosAssistance - Step 1 done in',
      Date.now() - t1,
      'ms, sosRequestId:',
      sosRequestId,
      '; total to ack:',
      Date.now() - startMs,
      'ms',
    );

    notifyOfficersInBackground(sosRequestId, step1Data);

    return { success: true, sosRequestId, sentToNames };
  } catch (err) {
    console.log('[SOS API] requestSosAssistance - Error:', err?.message, err);
    return {
      success: false,
      error: err?.message || 'Something went wrong',
    };
  }
};

/**
 * Accept an SOS as a safety officer (same as Teams "Accept and respond").
 * GET {baseUrl}/acceptSOS?id={requestAssistanceid}&adminId={adminId}&format=json
 */
export const acceptSosAssistance = async ({
  requestAssistanceid,
  adminId,
} = {}) => {
  const config = getEffectiveConfig();
  const id = requestAssistanceid != null ? String(requestAssistanceid).trim() : '';
  const officerId = String(adminId || config.userId || '').trim();
  if (!id) {
    return { success: false, message: 'Missing requestAssistanceid' };
  }
  if (!officerId) {
    return { success: false, message: 'Missing adminId (not logged in?)' };
  }
  const base = (config.baseUrl || '').replace(/\/$/, '');
  const params = new URLSearchParams({
    id,
    adminId: officerId,
    format: 'json',
  });
  const url = `${base}/acceptSOS?${params.toString()}`;
  console.log('[SOS API] acceptSosAssistance URL:', url);
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const text = await response.text();
    const data = safeParseJson(text, 'acceptSosAssistance') || {};
    if (!response.ok && !data.message) {
      return {
        success: false,
        message: `Accept failed: ${response.status}`,
        ...data,
      };
    }
    return {
      success: !!data.success,
      alreadyAcceptedBySelf: !!data.alreadyAcceptedBySelf,
      alreadyAcceptedByOther: !!data.alreadyAcceptedByOther,
      message: data.message || '',
      acknowledgment: data.acknowledgment || null,
      ...data,
    };
  } catch (err) {
    console.warn('[SOS API] acceptSosAssistance error:', err?.message);
    return {
      success: false,
      message: err?.message || 'Accept request failed',
    };
  }
};
