/**
 * In-app bus for navigating to Safety Check response UI when an FCM push is opened.
 */
import { setPreferredLanguageId } from '../utils/safetyCheckUiStrings';

export const SAFETY_CHECK_TYPE = 'SAFETY_CHECK';
export const SAFETY_CHECK_PENDING_KEY = '@safety_check_pending_open';

const listeners = new Set();

export function emitSafetyCheckOpen(payload) {
  if (!payload) return;
  const languageId = payload.languageId ?? payload.card?.languageId;
  if (languageId) {
    setPreferredLanguageId(languageId).catch(() => {});
  }
  listeners.forEach((fn) => {
    try {
      fn(payload);
    } catch (e) {
      console.warn('[safetyCheckNavBus] listener error:', e?.message);
    }
  });
}

export function subscribeToSafetyCheckOpen(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Normalize FCM / Notifee data into navigation params.
 */
export function normalizeSafetyCheckPayload(data = {}) {
  if (!data) return null;
  const typeVal = String(data.type || '').toUpperCase();
  // Allow missing type if we still have an incident id (Notifee taps).
  if (typeVal && typeVal !== SAFETY_CHECK_TYPE) return null;
  const incId = String(data.incId ?? data.eventId ?? '').trim();
  if (!incId && typeVal !== SAFETY_CHECK_TYPE) return null;

  let card = null;
  if (data.cardJson) {
    try {
      card =
        typeof data.cardJson === 'string'
          ? JSON.parse(data.cardJson)
          : data.cardJson;
    } catch {
      card = null;
    }
  } else if (data.card && typeof data.card === 'object') {
    card = data.card;
  } else if (typeof data.card === 'string' && data.card.startsWith('{')) {
    try {
      card = JSON.parse(data.card);
    } catch {
      card = null;
    }
  }
  return {
    type: SAFETY_CHECK_TYPE,
    incId: data.incId ?? data.eventId ?? '',
    teamId: data.teamId ?? '',
    // Prefer explicit incTitle — data.title is often "Safety Check - {title}"
    incTitle: data.incTitle ?? '',
    createdByName: data.createdByName ?? data.createdBy ?? '',
    incTypeId: data.incTypeId ?? '1',
    title: data.title ?? '',
    body: data.body ?? '',
    languageId: data.languageId ?? card?.languageId ?? '',
    isDrill: data.isDrill === '1' || data.isDrill === true || !!card?.isDrill,
    card,
    cardJson: data.cardJson ?? (card ? JSON.stringify(card) : ''),
  };
}
