/**
 * SOS system notifications via Notifee (data-only FCM + local display).
 * Mirrors Safety Check so notification taps reliably open SosChat.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee, { AndroidImportance, EventType } from '@notifee/react-native';
import {
  SOS_TYPE,
  SOS_PENDING_KEY,
  emitSosOpen,
  normalizeSosPayload,
} from './sosNavBus';
import { upsertSosAlert } from './activeIncidentsStore';

export const SOS_CHANNEL_ID = 'sos_alert_default';

function toNotifeeData(payload) {
  return Object.fromEntries(
    Object.entries(payload || {})
      .filter(([, v]) => v != null && typeof v !== 'object')
      .map(([k, v]) => [k, String(v ?? '')]),
  );
}

/**
 * Display an SOS tray notification with full data for tap navigation.
 */
export async function displaySosNotification(title, body, data = {}) {
  if (Platform.OS !== 'android') return;

  const payload = normalizeSosPayload(data) || normalizeSosPayload({
    ...data,
    type: SOS_TYPE,
  });
  if (!payload?.requestAssistanceid) {
    console.warn('[sosNotification] display skipped — missing requestAssistanceid', data);
    return;
  }

  try {
    await upsertSosAlert(payload);
  } catch (e) {
    console.warn('[sosNotification] upsertSosAlert error:', e?.message);
  }

  await notifee.createChannel({
    id: SOS_CHANNEL_ID,
    name: 'SOS Alerts',
    importance: (AndroidImportance && AndroidImportance.HIGH) ?? 4,
  });

  const notificationId = `sos_${payload.requestAssistanceid}`;
  await notifee.displayNotification({
    id: notificationId,
    title: title || payload.title || 'SOS Alert',
    body:
      body ||
      payload.body ||
      `${payload.userName || 'Someone'} needs assistance`,
    data: toNotifeeData(payload),
    android: {
      channelId: SOS_CHANNEL_ID,
      smallIcon: 'ic_notification',
      pressAction: { id: 'default', launchActivity: 'default' },
      importance: (AndroidImportance && AndroidImportance.HIGH) ?? 4,
    },
  });
}

/**
 * Handle Notifee PRESS for SOS notifications (foreground / background / cold start).
 * Opens the shared Chat tab (SC + SOS history).
 */
export async function handleSosNotifeeEvent({ type, detail }) {
  if (type !== EventType.PRESS && type !== EventType.ACTION_PRESS) {
    return false;
  }
  const data = detail?.notification?.data || {};
  const payload = normalizeSosPayload(data);
  if (!payload?.requestAssistanceid) return false;

  try {
    await upsertSosAlert(payload);
  } catch (e) {
    console.warn('[sosNotification] upsertSosAlert on press failed:', e?.message);
  }

  const openPayload = { ...payload, missedWhileAway: true };
  try {
    await AsyncStorage.setItem(SOS_PENDING_KEY, JSON.stringify(openPayload));
  } catch (e) {
    console.warn('[sosNotification] persist pending failed:', e?.message);
  }
  emitSosOpen(openPayload);
  console.log(
    '[sosNotification] opened Chat tab from Notifee press',
    payload.requestAssistanceid,
  );
  return true;
}

/**
 * Cold start: app opened by tapping a Notifee notification (SOS or other).
 * Returns { handled: boolean, detail } so callers can try other handlers
 * without calling getInitialNotification twice (it is single-consume).
 */
export async function getNotifeeInitialPressDetail() {
  try {
    return await notifee.getInitialNotification();
  } catch (e) {
    console.warn('[sosNotification] getInitialNotification error:', e?.message);
    return null;
  }
}

/**
 * Cold start: app opened by tapping a Notifee SOS notification.
 */
export async function consumeSosInitialNotification(initialDetail = null) {
  try {
    const initial =
      initialDetail || (await notifee.getInitialNotification());
    if (!initial?.notification) return false;
    return handleSosNotifeeEvent({
      type: EventType.PRESS,
      detail: initial,
    });
  } catch (e) {
    console.warn('[sosNotification] consumeSosInitialNotification error:', e?.message);
    return false;
  }
}
