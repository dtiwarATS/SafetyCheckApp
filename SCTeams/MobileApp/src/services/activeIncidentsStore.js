/**
 * Local persistence of Safety Check incidents received on this device.
 * AsyncStorage equivalent of desktop active_incidents.json — no GET API.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getEffectiveConfig } from './sessionService';

export const ACTIVE_INCIDENTS_KEY = '@active_safety_check_incidents';

let nextTimelineId = 1;

export function createTimelineItemId() {
  return `tl-${Date.now()}-${nextTimelineId++}`;
}

/** Resolve requester AAD from SOS payloads / stored records / API rows. */
export function resolveSosRequesterAad(payload = {}) {
  return String(
    payload.userAadObjId ??
      payload.user_aadobject_id ??
      payload.user?.user_aadobject_id ??
      payload.user?.aadObjectId ??
      payload.requesterAadObjId ??
      '',
  ).trim();
}

/** Resolve requester display name from SOS payloads / stored records / API rows. */
export function resolveSosRequesterName(payload = {}) {
  return String(
    payload.userName ??
      payload.requesterName ??
      payload.UserName ??
      payload.user_name ??
      payload.user?.user_name ??
      '',
  ).trim();
}

/**
 * True when this SOS belongs to the logged-in user (they are the requester).
 * Requesters must not see their own alert as an "Accept and respond" card.
 */
export function isOwnSosAlert(payload = {}) {
  try {
    const config = getEffectiveConfig();
    const myId = String(config?.userId || '').trim().toLowerCase();
    const requesterId = resolveSosRequesterAad(payload).toLowerCase();
    if (myId && requesterId && myId === requesterId) return true;

    const myName = String(config?.userName || '').trim().toLowerCase();
    const requesterName = resolveSosRequesterName(payload).toLowerCase();
    if (myName && requesterName && myName === requesterName) return true;
  } catch (e) {
    console.warn('[activeIncidentsStore] isOwnSosAlert error:', e?.message);
  }
  return false;
}

async function readAll() {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_INCIDENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn('[activeIncidentsStore] readAll error:', e?.message);
    return [];
  }
}

async function writeAll(records) {
  await AsyncStorage.setItem(ACTIVE_INCIDENTS_KEY, JSON.stringify(records || []));
}

/**
 * Upsert incident from FCM / route params. Keeps existing timeline if present.
 */
export async function upsertActiveIncident(payload = {}) {
  const incId = String(payload.incId ?? payload.eventId ?? '').trim();
  if (!incId) return null;

  const list = await readAll();
  const idx = list.findIndex((r) => String(r.incId) === incId);
  const now = new Date().toISOString();

  let card = payload.card ?? null;
  if (!card && payload.cardJson) {
    try {
      card =
        typeof payload.cardJson === 'string'
          ? JSON.parse(payload.cardJson)
          : payload.cardJson;
    } catch {
      card = null;
    }
  }

  const incomingLanguageId = String(
    payload.languageId ?? card?.languageId ?? '',
  ).trim();

  if (incomingLanguageId) {
    try {
      const { setPreferredLanguageId } = require('../utils/safetyCheckUiStrings');
      await setPreferredLanguageId(incomingLanguageId);
    } catch (e) {
      console.warn(
        '[activeIncidentsStore] setPreferredLanguageId error:',
        e?.message,
      );
    }
  }

  const cardFields = {
    card: card || undefined,
    languageId: incomingLanguageId || undefined,
    isDrill:
      payload.isDrill === true ||
      payload.isDrill === '1' ||
      payload.isDrill === 1,
  };

  if (idx >= 0) {
    const existing = list[idx];
    const existingLanguageId = String(
      existing.languageId ?? existing.card?.languageId ?? '',
    ).trim();
    const languageChanged =
      !!incomingLanguageId &&
      !!existingLanguageId &&
      incomingLanguageId !== existingLanguageId;

    // Always replace card when a new card snapshot arrives (esp. after language switch).
    const nextCard =
      cardFields.card != null ? cardFields.card : existing.card || null;

    list[idx] = {
      ...existing,
      incId,
      teamId: payload.teamId ?? existing.teamId ?? '',
      incTitle: payload.incTitle ?? existing.incTitle ?? '',
      createdByName:
        payload.createdByName ?? payload.createdBy ?? existing.createdByName ?? '',
      incTypeId: payload.incTypeId ?? existing.incTypeId ?? '1',
      title: payload.title ?? existing.title ?? '',
      body: payload.body ?? existing.body ?? '',
      languageId:
        incomingLanguageId || existing.languageId || '',
      isDrill: cardFields.isDrill || !!existing.isDrill,
      card: nextCard,
      timeline: Array.isArray(existing.timeline) ? existing.timeline : [],
      updatedAt: now,
    };

    // If language changed but payload had no card, drop baked uiStrings so
    // static languageId resolution can take over for thank-you/comments UI.
    if (
      languageChanged &&
      cardFields.card == null &&
      list[idx].card &&
      typeof list[idx].card === 'object'
    ) {
      const { uiStrings, ...restCard } = list[idx].card;
      list[idx].card = {
        ...restCard,
        languageId: incomingLanguageId || restCard.languageId,
      };
    }
  } else {
    list.push({
      incId,
      teamId: payload.teamId ?? '',
      incTitle: payload.incTitle ?? '',
      createdByName: payload.createdByName ?? payload.createdBy ?? '',
      incTypeId: payload.incTypeId ?? '1',
      title: payload.title ?? '',
      body: payload.body ?? '',
      languageId: incomingLanguageId || '',
      isDrill: !!cardFields.isDrill,
      card: cardFields.card || null,
      receivedAt: now,
      updatedAt: now,
      timeline: [],
    });
  }

  await writeAll(list);
  notifyIncidentsChanged();
  return list.find((r) => String(r.incId) === incId) || null;
}

export async function updateIncidentTimeline(incId, timeline) {
  const key = String(incId ?? '').trim();
  if (!key) return null;
  const list = await readAll();
  const idx = list.findIndex((r) => String(r.incId) === key);
  if (idx < 0) return null;
  list[idx] = {
    ...list[idx],
    timeline: Array.isArray(timeline) ? timeline : [],
    updatedAt: new Date().toISOString(),
  };
  await writeAll(list);
  notifyIncidentsChanged();
  return list[idx];
}

export async function appendTimelineItem(incId, item) {
  const key = String(incId ?? '').trim();
  if (!key || !item) return null;
  const list = await readAll();
  let idx = list.findIndex((r) => String(r.incId) === key);
  if (idx < 0) {
    await upsertActiveIncident({ incId: key });
    const refreshed = await readAll();
    idx = refreshed.findIndex((r) => String(r.incId) === key);
    if (idx < 0) return null;
    list.length = 0;
    list.push(...refreshed);
  }
  const timeline = Array.isArray(list[idx].timeline) ? [...list[idx].timeline] : [];
  timeline.push({
    id: item.id || createTimelineItemId(),
    itemType: item.itemType || 'thank_you',
    responseOption: item.responseOption || null,
    responseLabel: item.responseLabel || null,
    sentComment: item.sentComment || null,
    commentSent: !!item.commentSent,
    at: item.at || new Date().toISOString(),
  });
  list[idx] = {
    ...list[idx],
    timeline,
    updatedAt: new Date().toISOString(),
  };
  await writeAll(list);
  notifyIncidentsChanged();
  return list[idx];
}

/**
 * Convert stored timeline → UI responseEntries shape used by screens.
 */
export function timelineToResponseEntries(timeline = []) {
  return (timeline || []).map((item) => ({
    id: item.id || createTimelineItemId(),
    responseOption: item.responseOption || null,
    responseLabel: item.responseLabel || null,
    comment: '',
    sendingComment: false,
    commentSent: !!item.commentSent || item.itemType === 'comment_confirm',
    sentComment: item.sentComment || '',
    fromNotification: !!item.fromNotification,
    at: item.at || null,
    commentAt: item.commentAt || null,
    justAdded: false,
  }));
}

/**
 * Convert UI responseEntries → stored timeline (serializable).
 */
export function responseEntriesToTimeline(entries = []) {
  return (entries || []).map((entry) => ({
    id: String(entry.id),
    itemType: entry.commentSent ? 'comment_confirm' : 'thank_you',
    responseOption: entry.responseOption || null,
    responseLabel: entry.responseLabel || null,
    sentComment: entry.sentComment || null,
    commentSent: !!entry.commentSent,
    fromNotification: !!entry.fromNotification,
    at: entry.at || new Date().toISOString(),
    commentAt: entry.commentAt || null,
  }));
}

export async function listActiveIncidents() {
  const list = await readAll();
  return [...list].sort((a, b) => {
    const ta = a.receivedAt ? Date.parse(a.receivedAt) : 0;
    const tb = b.receivedAt ? Date.parse(b.receivedAt) : 0;
    return ta - tb;
  });
}

export async function getActiveIncident(incId) {
  const key = String(incId ?? '').trim();
  if (!key) return null;
  const list = await readAll();
  return list.find((r) => String(r.incId) === key) || null;
}

export async function removeActiveIncident(incId) {
  const key = String(incId ?? '').trim();
  if (!key) return;
  const list = await readAll();
  await writeAll(list.filter((r) => String(r.incId) !== key));
  notifyIncidentsChanged();
}

/** True when timeline has no response yet (user has not marked safe / need assistance). */
export function isIncidentUnanswered(incident) {
  if (!incident) return false;
  const timeline = Array.isArray(incident.timeline) ? incident.timeline : [];
  return !timeline.some(
    (item) =>
      item?.responseOption != null &&
      String(item.responseOption).trim() !== '',
  );
}

export async function countUnansweredIncidents() {
  const list = await readAll();
  // Badge only counts unanswered Safety Checks (not SOS alerts).
  return list.filter(
    (inc) => String(inc?.kind || '').toUpperCase() !== 'SOS' && isIncidentUnanswered(inc),
  ).length;
}

/**
 * Persist an incoming SOS alert in the same chat history as Safety Checks.
 * Uses incId = sos_{requestAssistanceid} so it sorts with SC messages.
 * Skips the requester's own SOS — that belongs on SosChat, not the Accept card.
 */
export async function upsertSosAlert(payload = {}) {
  const requestAssistanceid = String(
    payload.requestAssistanceid ?? payload.sosRequestId ?? payload.id ?? '',
  ).trim();
  if (!requestAssistanceid) return null;

  const userAadObjId = resolveSosRequesterAad(payload);
  const userName = resolveSosRequesterName(payload) || 'Someone';
  const enriched = {
    ...payload,
    userAadObjId,
    userName,
    requesterName: userName,
  };
  if (isOwnSosAlert(enriched)) {
    if (__DEV__) {
      console.log(
        '[activeIncidentsStore] skip upsert — own SOS',
        requestAssistanceid,
      );
    }
    return null;
  }

  const incId = `sos_${requestAssistanceid}`;
  const list = await readAll();
  const idx = list.findIndex((r) => String(r.incId) === incId);
  const now = new Date().toISOString();
  const location = String(payload.location ?? '').trim();
  const comment = String(payload.comment ?? payload.text ?? '').trim();
  const adminId = String(payload.adminId ?? '').trim();
  const acceptLink = String(payload.acceptLink ?? '').trim();

  const base = {
    kind: 'SOS',
    type: 'SOS',
    incId,
    requestAssistanceid,
    sosRequestId: requestAssistanceid,
    userName,
    requesterName: userName,
    location,
    comment,
    adminId,
    userAadObjId,
    acceptLink,
    title: payload.title || 'SOS Alert',
    body: payload.body || `${userName} needs assistance`,
    updatedAt: now,
  };

  if (idx >= 0) {
    const existing = list[idx];
    const next = {
      ...existing,
      ...base,
      // Preserve accept state if already claimed
      sosStatus: existing.sosStatus || 'pending',
      acknowledgment: existing.acknowledgment || null,
      acceptedAt: existing.acceptedAt || null,
      receivedAt: existing.receivedAt || now,
      timeline: Array.isArray(existing.timeline) ? existing.timeline : [],
      sosResponses: Array.isArray(existing.sosResponses)
        ? existing.sosResponses
        : [],
    };
    const unchanged =
      existing.userName === next.userName &&
      existing.location === next.location &&
      existing.comment === next.comment &&
      existing.sosStatus === next.sosStatus &&
      existing.body === next.body;
    if (unchanged) {
      return existing;
    }
    list[idx] = next;
  } else {
    list.push({
      ...base,
      sosStatus: 'pending',
      acknowledgment: null,
      acceptedAt: null,
      receivedAt: now,
      timeline: [],
      sosResponses: [],
    });
  }

  await writeAll(list);
  notifyIncidentsChanged();
  return list.find((r) => String(r.incId) === incId) || null;
}

/**
 * Remove previously stored own-SOS Accept cards (e.g. from before the self-filter).
 */
export async function purgeOwnSosAlerts() {
  const list = await readAll();
  const kept = list.filter((inc) => {
    if (String(inc?.kind || inc?.type || '').toUpperCase() !== 'SOS') {
      return true;
    }
    return !isOwnSosAlert(inc);
  });
  if (kept.length === list.length) return 0;
  await writeAll(kept);
  notifyIncidentsChanged();
  return list.length - kept.length;
}

/**
 * Update SOS accept / taken-by-other state after officer taps Accept.
 */
export async function updateSosAlertStatus(
  requestAssistanceid,
  {
    sosStatus = 'accepted',
    acknowledgment = null,
    otherResponderName = null,
  } = {},
) {
  const id = String(requestAssistanceid ?? '').trim();
  if (!id) return null;
  const incId = `sos_${id}`;
  const list = await readAll();
  const idx = list.findIndex((r) => String(r.incId) === incId);
  if (idx < 0) return null;
  const now = new Date().toISOString();
  list[idx] = {
    ...list[idx],
    sosStatus,
    acknowledgment: acknowledgment || list[idx].acknowledgment || null,
    otherResponderName:
      otherResponderName || list[idx].otherResponderName || null,
    acceptedAt: list[idx].acceptedAt || now,
    updatedAt: now,
  };
  await writeAll(list);
  notifyIncidentsChanged();
  return list[idx];
}

/**
 * Append one Accept-and-respond thread entry (Teams allows multiple clicks).
 * Each click stores: user reply + bot acknowledgment card.
 */
export async function appendSosResponse(
  requestAssistanceid,
  {
    id: responseId = null,
    kind = 'accepted',
    acknowledgment = null,
    title = '',
    detailText = '',
    otherResponderName = null,
    at = null,
  } = {},
) {
  const id = String(requestAssistanceid ?? '').trim();
  if (!id) return null;
  const incId = `sos_${id}`;
  const list = await readAll();
  const idx = list.findIndex((r) => String(r.incId) === incId);
  if (idx < 0) return null;
  const now = at || new Date().toISOString();
  const prev = list[idx];
  const responses = Array.isArray(prev.sosResponses)
    ? [...prev.sosResponses]
    : [];
  const entryId = responseId || createTimelineItemId();
  // Idempotent: skip if this click was already persisted.
  if (responses.some((r) => String(r?.id) === String(entryId))) {
    return prev;
  }
  const entry = {
    id: entryId,
    kind,
    title: title || '',
    detailText: detailText || '',
    acknowledgment: acknowledgment || null,
    otherResponderName: otherResponderName || null,
    at: now,
  };
  responses.push(entry);

  let sosStatus = prev.sosStatus || 'pending';
  if (kind === 'accepted' || kind === 'already_self') {
    sosStatus = 'accepted';
  } else if (kind === 'taken_by_other') {
    sosStatus = 'taken_by_other';
  }

  list[idx] = {
    ...prev,
    sosStatus,
    acknowledgment:
      acknowledgment || prev.acknowledgment || null,
    otherResponderName:
      otherResponderName || prev.otherResponderName || null,
    acceptedAt: prev.acceptedAt || now,
    sosResponses: responses,
    updatedAt: now,
  };
  await writeAll(list);
  notifyIncidentsChanged();
  return list[idx];
}

/** Mark sheet closed without responding — keeps incident for Notifications tab. */
export async function markIncidentDismissed(incId) {
  const key = String(incId ?? '').trim();
  if (!key) return null;
  const list = await readAll();
  const idx = list.findIndex((r) => String(r.incId) === key);
  if (idx < 0) return null;
  const now = new Date().toISOString();
  list[idx] = {
    ...list[idx],
    dismissedAt: now,
    updatedAt: now,
  };
  await writeAll(list);
  notifyIncidentsChanged();
  return list[idx];
}

const changeListeners = new Set();

export function subscribeIncidentsChanged(listener) {
  if (typeof listener !== 'function') return () => {};
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

export function notifyIncidentsChanged() {
  changeListeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.warn('[activeIncidentsStore] listener error:', e?.message);
    }
  });
}

export default {
  upsertActiveIncident,
  upsertSosAlert,
  purgeOwnSosAlerts,
  isOwnSosAlert,
  updateSosAlertStatus,
  appendSosResponse,
  updateIncidentTimeline,
  appendTimelineItem,
  listActiveIncidents,
  getActiveIncident,
  removeActiveIncident,
  isIncidentUnanswered,
  countUnansweredIncidents,
  markIncidentDismissed,
  subscribeIncidentsChanged,
  notifyIncidentsChanged,
  timelineToResponseEntries,
  responseEntriesToTimeline,
  createTimelineItemId,
};
