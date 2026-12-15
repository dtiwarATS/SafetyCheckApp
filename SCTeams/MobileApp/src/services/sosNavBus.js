/**
 * In-app bus for navigating to SOS responder chat when an SOS FCM push is opened.
 */

export const SOS_TYPE = 'SOS';
export const SOS_PENDING_KEY = '@sos_pending_open';

const listeners = new Set();

export function emitSosOpen(payload) {
  if (!payload) return;
  listeners.forEach((fn) => {
    try {
      fn(payload);
    } catch (e) {
      console.warn('[sosNavBus] listener error:', e?.message);
    }
  });
}

export function subscribeToSosOpen(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Normalize FCM / Notifee data into SOS navigation params.
 * Accepts type=SOS or presence of requestAssistanceid without a Safety Check incId.
 */
export function normalizeSosPayload(data = {}) {
  if (!data || typeof data !== 'object') return null;

  const typeVal = String(data.type || '').toUpperCase();
  const requestAssistanceid = String(
    data.requestAssistanceid ??
      data.sosRequestId ??
      data.requestAssistance ??
      data.id ??
      '',
  ).trim();
  const hasIncId = !!(data.incId || data.eventId);

  if (typeVal === 'SAFETY_CHECK' || hasIncId) return null;
  if (typeVal && typeVal !== SOS_TYPE) return null;
  if (!requestAssistanceid) return null;

  const userName = String(
    data.userName ?? data.requesterName ?? data.user_name ?? '',
  ).trim();
  const location = String(
    data.location ?? data.DYNAMIC_LOCATION ?? data.dynamicLocation ?? '',
  ).trim();
  const comment = String(data.comment ?? data.text ?? '').trim();
  const adminId = String(data.adminId ?? '').trim();
  const userAadObjId = String(data.userAadObjId ?? '').trim();
  const acceptLink = String(data.acceptLink ?? '').trim();

  return {
    type: SOS_TYPE,
    requestAssistanceid,
    sosRequestId: requestAssistanceid,
    userAadObjId,
    adminId,
    acceptLink,
    userName: userName || 'Someone',
    location,
    comment,
    title: data.title ?? 'SOS Alert',
    body: data.body ?? (userName ? `${userName} needs assistance` : ''),
  };
}
