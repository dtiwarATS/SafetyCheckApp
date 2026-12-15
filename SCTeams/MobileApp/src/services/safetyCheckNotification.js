/**
 * Safety Check system notifications with reply actions (Notifee).
 * Used from foreground + background so users can tap I am safe / I need assistance
 * directly on the Android notification.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance, EventType } from '@notifee/react-native';
import { getStoredAuth } from './authService';
import { getEffectiveConfig } from './sessionService';
import { submitSafetyCheckResponse } from './safetyCheckApi';
import {
  SAFETY_CHECK_TYPE,
  SAFETY_CHECK_PENDING_KEY,
  emitSafetyCheckOpen,
  normalizeSafetyCheckPayload,
} from './safetyCheckNavBus';
import {
  upsertActiveIncident,
  getActiveIncident,
  createTimelineItemId,
  updateIncidentTimeline,
  timelineToResponseEntries,
  responseEntriesToTimeline,
} from './activeIncidentsStore';

export const SAFETY_CHECK_CHANNEL_ID = 'safety_check_default';
export const ACTION_I_AM_SAFE = 'i_am_safe';
export const ACTION_NEED_ASSISTANCE = 'i_need_assistance';

function responseLabelForOption(responseOption, card) {
  const options = Array.isArray(card?.responseOptions) ? card.responseOptions : [];
  const match = options.find(
    (opt) => String(opt?.id) === String(responseOption),
  );
  if (match?.option) return String(match.option);
  if (String(responseOption) === '1') return 'I am safe';
  if (String(responseOption) === '2') return 'I need assistance';
  return String(responseOption);
}

async function ensureChannel() {
  await notifee.createChannel({
    id: SAFETY_CHECK_CHANNEL_ID,
    name: 'Safety Check',
    importance: (AndroidImportance && AndroidImportance.HIGH) ?? 4,
  });
}

/**
 * Show Safety Check notification.
 * Reply actions (I am safe / I need assistance) only when the Teams card
 * shows response actions for types 1 & 2 (or card options include those ids).
 */
export async function displaySafetyCheckNotification(title, body, data = {}) {
  if (Platform.OS !== 'android') return;
  const payload = {
    ...(data || {}),
    type: data?.type || SAFETY_CHECK_TYPE,
  };
  await ensureChannel();
  const incId = payload.incId || data?.incId || '';
  // Stable id so a second send for the same incident replaces the first
  // instead of showing two trays.
  const notificationId = incId
    ? `safety-check-${String(incId)}`
    : undefined;
  const typeId = Number(payload.incTypeId ?? data?.incTypeId) || 1;
  let card = null;
  if (payload.cardJson) {
    try {
      card = JSON.parse(payload.cardJson);
    } catch {
      card = null;
    }
  }
  const options = Array.isArray(card?.responseOptions)
    ? card.responseOptions
    : [];
  const showReplyActions =
    (typeId === 1 || typeId === 2) &&
    (card?.showResponseActions !== false);

  let actions = [];
  if (showReplyActions) {
    if (options.length > 0) {
      actions = options.slice(0, 2).map((opt) => ({
        title: String(opt.option || '').slice(0, 40) || 'Respond',
        pressAction: {
          id:
            Number(opt.id) === 1
              ? ACTION_I_AM_SAFE
              : Number(opt.id) === 2
                ? ACTION_NEED_ASSISTANCE
                : `option_${opt.id}`,
          launchActivity: 'default',
        },
      }));
    } else {
      actions = [
        {
          title: 'I am safe',
          pressAction: { id: ACTION_I_AM_SAFE, launchActivity: 'default' },
        },
        {
          title: 'I need assistance',
          pressAction: {
            id: ACTION_NEED_ASSISTANCE,
            launchActivity: 'default',
          },
        },
      ];
    }
  }

  await notifee.displayNotification({
    id: notificationId,
    title: title || payload.title || 'Safety Check',
    body: body || payload.body || '',
    data: Object.fromEntries(
      Object.entries(payload)
        .filter(([, v]) => v != null && typeof v !== 'object')
        .map(([k, v]) => [k, String(v ?? '')])
        .concat(
          payload.cardJson || payload.card
            ? [
                [
                  'cardJson',
                  String(
                    payload.cardJson ||
                      (typeof payload.card === 'string'
                        ? payload.card
                        : JSON.stringify(payload.card)),
                  ),
                ],
              ]
            : [],
        ),
    ),
    android: {
      channelId: SAFETY_CHECK_CHANNEL_ID,
      smallIcon: 'ic_notification',
      pressAction: { id: 'default', launchActivity: 'default' },
      ...(actions.length ? { actions } : {}),
    },
  });
}

async function resolveUserAadObjId() {
  try {
    const cfg = getEffectiveConfig();
    if (cfg?.userId) return cfg.userId;
  } catch {
    // ignore
  }
  try {
    const stored = await getStoredAuth();
    return (
      stored?.userData?.aadObjectId ??
      stored?.userData?.userId ??
      null
    );
  } catch {
    return null;
  }
}

/**
 * Handle Notifee PRESS / ACTION_PRESS for Safety Check notifications.
 * Action buttons submit the reply without requiring the full screen first.
 */
export async function handleSafetyCheckNotifeeEvent({ type, detail }) {
  const data = detail?.notification?.data || {};
  const typeVal = String(data?.type || '').toUpperCase();
  if (typeVal && typeVal !== SAFETY_CHECK_TYPE) {
    return false;
  }
  // Body tap / action without type still OK if we have an incident id.
  if (!typeVal && !(data?.incId || data?.eventId)) {
    return false;
  }

  const payload = normalizeSafetyCheckPayload({
    ...data,
    type: SAFETY_CHECK_TYPE,
  });
  if (!payload?.incId) {
    console.warn('[safetyCheckNotification] PRESS ignored — missing incId', data);
    return false;
  }

  console.log('[safetyCheckNotification] event', type, 'incId=', payload.incId);

  try {
    await upsertActiveIncident({ ...data, ...payload });
  } catch (e) {
    console.warn('[safetyCheckNotification] upsertActiveIncident error:', e?.message);
  }

  if (type === EventType.ACTION_PRESS) {
    const actionId = detail?.pressAction?.id;
    let responseOption = null;
    if (actionId === ACTION_I_AM_SAFE) {
      responseOption = '1';
    } else if (actionId === ACTION_NEED_ASSISTANCE) {
      responseOption = '2';
    } else if (actionId && String(actionId).startsWith('option_')) {
      responseOption = String(actionId).replace(/^option_/, '');
    }
    if (!responseOption) return false;

    const userAadObjId = await resolveUserAadObjId();
    if (!userAadObjId) {
      // Not logged in — open the screen so user can sign in / reply
      await AsyncStorage.setItem(
        SAFETY_CHECK_PENDING_KEY,
        JSON.stringify(payload),
      );
      emitSafetyCheckOpen(payload);
      return true;
    }

    let card = null;
    if (payload.cardJson) {
      try {
        card = JSON.parse(payload.cardJson);
      } catch {
        card = null;
      }
    } else if (payload.card && typeof payload.card === 'object') {
      card = payload.card;
    }

    const entryId = createTimelineItemId();
    const now = new Date().toISOString();
    const responseLabel = responseLabelForOption(responseOption, card);
    const optimisticEntry = {
      id: entryId,
      responseOption,
      responseLabel,
      comment: '',
      sendingComment: false,
      commentSent: false,
      sentComment: '',
      at: now,
      justAdded: true,
      fromNotification: true,
    };

    try {
      const stored = await getActiveIncident(payload.incId);
      const existing = timelineToResponseEntries(stored?.timeline || []);
      await updateIncidentTimeline(
        payload.incId,
        responseEntriesToTimeline([...existing, optimisticEntry]),
      );
    } catch (storeErr) {
      console.warn(
        '[safetyCheckNotification] persist optimistic error:',
        storeErr?.message,
      );
    }

    if (detail?.notification?.id) {
      await notifee.cancelNotification(detail.notification.id);
    }

    const openPayload = {
      ...payload,
      optimisticResponse: {
        id: entryId,
        responseOption,
        responseLabel,
        at: now,
      },
      replyTs: String(Date.now()),
    };
    await AsyncStorage.setItem(
      SAFETY_CHECK_PENDING_KEY,
      JSON.stringify(openPayload),
    );
    emitSafetyCheckOpen(openPayload);

    submitSafetyCheckResponse({
      incId: payload.incId,
      teamId: payload.teamId,
      userAadObjId,
      responseOption,
    })
      .then(async () => {
        await ensureChannel();
        await notifee.displayNotification({
          title: 'Response recorded',
          body: `Thank you. Your status has been shared with ${
            payload.createdByName || 'your admin'
          }.`,
          android: {
            channelId: SAFETY_CHECK_CHANNEL_ID,
            smallIcon: 'ic_notification',
            pressAction: { id: 'default', launchActivity: 'default' },
          },
          data: {
            type: SAFETY_CHECK_TYPE,
            ...Object.fromEntries(
              Object.entries(payload)
                .filter(([, v]) => v != null && typeof v !== 'object')
                .map(([k, v]) => [k, String(v ?? '')]),
            ),
            repliedFromNotification: '1',
            responseOption: String(responseOption),
          },
        });
      })
      .catch(async (err) => {
        console.warn(
          '[safetyCheckNotification] reply from notification failed:',
          err?.message,
        );
        try {
          const stored = await getActiveIncident(payload.incId);
          const existing = timelineToResponseEntries(stored?.timeline || []);
          const next = existing.filter((entry) => entry.id !== entryId);
          await updateIncidentTimeline(
            payload.incId,
            responseEntriesToTimeline(next),
          );
        } catch (revertErr) {
          console.warn(
            '[safetyCheckNotification] revert optimistic error:',
            revertErr?.message,
          );
        }
        await ensureChannel();
        await notifee.displayNotification({
          title: 'Could not send response',
          body: err?.message || 'Open the app and try again.',
          android: {
            channelId: SAFETY_CHECK_CHANNEL_ID,
            smallIcon: 'ic_notification',
            pressAction: { id: 'default', launchActivity: 'default' },
          },
        });
      });
    return true;
  }

  if (type === EventType.PRESS) {
    await AsyncStorage.setItem(
      SAFETY_CHECK_PENDING_KEY,
      JSON.stringify({ ...payload, missedWhileAway: true }),
    );
    emitSafetyCheckOpen({ ...payload, missedWhileAway: true });
    return true;
  }

  return false;
}
