/**
 * Firebase Cloud Messaging (FCM) notification service.
 * - Requests notification permission (e.g. on first launch).
 * - Gets FCM token and sends it to the backend.
 * - Handles foreground messages and token refresh.
 * - Displays real system notifications when app is in foreground (via Notifee).
 */
import { Platform, PermissionsAndroid } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import messaging from '@react-native-firebase/messaging';
import notifee, { AndroidImportance } from '@notifee/react-native';
import { getEffectiveConfig } from './sessionService';
import { emitSosUpdate, SOS_UPDATE_TYPES } from './sosUpdateBus';
import {
  SAFETY_CHECK_TYPE,
  SAFETY_CHECK_PENDING_KEY,
  emitSafetyCheckOpen,
  normalizeSafetyCheckPayload,
} from './safetyCheckNavBus';
import {
  SOS_PENDING_KEY,
  emitSosOpen,
  normalizeSosPayload,
} from './sosNavBus';
import {
  displaySosNotification,
  handleSosNotifeeEvent,
} from './sosNotification';
import {
  displaySafetyCheckNotification,
  handleSafetyCheckNotifeeEvent,
} from './safetyCheckNotification';
import { upsertActiveIncident, upsertSosAlert } from './activeIncidentsStore';

console.log(
  '[notificationService] notifee loaded:',
  typeof notifee?.displayNotification,
  'AndroidImportance:',
  AndroidImportance,
);

const NOTIFICATION_CHANNEL_ID = 'safety_check_default';

async function displayForegroundNotification(title, body, data = {}) {
  console.log('[notificationService] displayForegroundNotification CALLED', { title, body, data });
  if (Platform.OS !== 'android') {
    console.log('[notificationService] displayForegroundNotification SKIP: not Android');
    return;
  }
  try {
    if (data?.type === SAFETY_CHECK_TYPE) {
      await displaySafetyCheckNotification(title, body, data);
      console.log('[notificationService] displayForegroundNotification SAFETY_CHECK with actions');
      return;
    }
    const sosPayload = normalizeSosPayload(data);
    if (sosPayload) {
      await displaySosNotification(title, body, sosPayload);
      console.log('[notificationService] displayForegroundNotification SOS');
      return;
    }
    console.log('[notificationService] displayForegroundNotification: creating channel...');
    await notifee.createChannel({
      id: NOTIFICATION_CHANNEL_ID,
      name: 'Safety Check',
      importance: (AndroidImportance && AndroidImportance.HIGH) ?? 4,
    });
    console.log('[notificationService] displayForegroundNotification: channel created, displaying...');
    await notifee.displayNotification({
      title,
      body: body || '',
      data: data || {},
      android: {
        channelId: NOTIFICATION_CHANNEL_ID,
        smallIcon: 'ic_notification',
        pressAction: { id: 'default', launchActivity: 'default' },
      },
    });
    console.log('[notificationService] displayForegroundNotification SUCCESS');
  } catch (e) {
    console.error('[notificationService] displayForegroundNotification ERROR:', e?.message);
    console.error('[notificationService] displayForegroundNotification full error:', e);
  }
}

async function handleSafetyCheckOpenFromData(data) {
  const payload = normalizeSafetyCheckPayload(data);
  if (!payload?.incId) return false;
  try {
    await AsyncStorage.setItem(SAFETY_CHECK_PENDING_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('[notificationService] persist SAFETY_CHECK pending failed:', e?.message);
  }
  emitSafetyCheckOpen(payload);
  return true;
}

async function handleSosOpenFromData(data) {
  const payload = normalizeSosPayload(data);
  if (!payload?.requestAssistanceid) return false;
  try {
    await upsertSosAlert(payload);
  } catch (e) {
    console.warn('[notificationService] upsertSosAlert failed:', e?.message);
  }
  try {
    await AsyncStorage.setItem(SOS_PENDING_KEY, JSON.stringify(payload));
  } catch (e) {
    console.warn('[notificationService] persist SOS pending failed:', e?.message);
  }
  emitSosOpen(payload);
  return true;
}

async function handleNotificationOpenFromData(data) {
  if (await handleSafetyCheckOpenFromData(data)) return true;
  if (await handleSosOpenFromData(data)) return true;
  return false;
}

const FCM_PERMISSION_ASKED_KEY = '@fcm_permission_asked';
const TEMP_DEVICE_ID_KEY = '@fcm_temp_device_id';
const REGISTER_FCM_PATH = '/areyousafetabhandler/registerFcmToken';

/**
 * Generate a UUID v4 (no external dependency).
 */
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Get or create a stable temporary device ID for FCM registration before login.
 */
async function getOrCreateTempDeviceId() {
  try {
    const stored = await AsyncStorage.getItem(TEMP_DEVICE_ID_KEY);
    if (stored) return stored;
    const id = generateUUID();
    await AsyncStorage.setItem(TEMP_DEVICE_ID_KEY, id);
    return id;
  } catch (e) {
    console.warn('[notificationService] getOrCreateTempDeviceId error:', e?.message);
    return generateUUID();
  }
}

/**
 * Basic device/app info available without extra libraries (not the user's phone number).
 */
function getBasicPhoneInfo() {
  const constants = Platform.constants || {};
  return {
    os: Platform.OS,
    osVersion: Platform.Version,
    platformConstants: constants,
  };
}

/**
 * Log all info we have after user taps Allow (for debugging).
 */
async function logInfoAfterAllow(source, extra = {}) {
  let fcmToken = null;
  try {
    fcmToken = await messaging().getToken();
  } catch (e) {
    // ignore token errors for logging
  }
  console.log('[notificationService] ALLOW clicked (' + source + ')');
  console.log('[notificationService] basicPhoneInfo =', getBasicPhoneInfo());
  console.log('[notificationService] fcmToken =', fcmToken);
  console.log('[notificationService] extra =', extra);
}

/**
 * Register the FCM token with the backend so the server can send push notifications to this device.
 * Includes device info when permission is granted (e.g. on Allow click).
 * Uses fcmRegisterBaseUrl first; on failure, falls back to baseUrl.
 * userId resolution: options.userId -> session userId -> getOrCreateTempDeviceId() (temp ID before login).
 */
async function registerFcmTokenWithBackend(fcmToken, options = {}) {
  const config = getEffectiveConfig();
  const primaryBase = config.fcmRegisterBaseUrl != null ? config.fcmRegisterBaseUrl : config.baseUrl;
  const fallbackBase = (config.baseUrl || '').replace(/\/$/, '');
  const primaryUrl = `${(primaryBase || '').replace(/\/$/, '')}${REGISTER_FCM_PATH}`;
  let userId = options.userId ?? config.userId;
  if (!userId) {
    userId = await getOrCreateTempDeviceId();
  }
  const payload = {
    userId,
    fcmToken,
    platform: Platform.OS,
  };
  if (options.basicPhoneInfo) payload.basicPhoneInfo = options.basicPhoneInfo;
  if (options.extra) payload.extra = options.extra;

  const prefix = (config.fcmRegisterPathPrefix ?? '').replace(/\/$/, '');
  const fallbackUrl = fallbackBase ? `${fallbackBase}${prefix}${REGISTER_FCM_PATH}` : null;
  const urlsToTry = [primaryUrl];
  if (fallbackUrl && fallbackUrl !== primaryUrl) urlsToTry.push(fallbackUrl);

  for (let i = 0; i < urlsToTry.length; i++) {
    const url = urlsToTry[i];
    const isRetry = i > 0;
    if (isRetry) {
      console.log('[notificationService] Retrying with baseUrl:', url);
    } else {
      console.log('[notificationService] SENDING to', url, 'payload:', JSON.stringify(payload, null, 2));
    }
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const text = await response.text();
        console.warn('[notificationService] registerFcmToken failed:', response.status, text, 'url:', url);
        if (isRetry || i >= urlsToTry.length - 1) return;
        continue;
      }
      const resBody = await response.text();
      console.log('[notificationService] FCM token registered with backend. Response:', response.status, resBody, 'url:', url);
      return;
    } catch (e) {
      console.warn('[notificationService] registerFcmToken error:', e?.message, 'url:', url);
      if (!isRetry) console.warn('[notificationService] (On real device, 10.0.2.2 is unreachable; retrying with baseUrl.)');
      if (i >= urlsToTry.length - 1) return;
      continue;
    }
  }
}

/**
 * Request notification permission (Android 13+ shows system prompt).
 * Only prompts once per install by default (gate with AsyncStorage).
 * When user taps Allow, logs all device info we can access (for debugging).
 */
async function requestNotificationPermission() {
  if (Platform.OS !== 'android') {
    return true;
  }
  const apiLevel = Platform.Version;
  const willRequestPostNotifications = apiLevel >= 33 && PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  console.log('[notificationService] requestNotificationPermission: API level=', apiLevel, 'willRequestPostNotifications=', willRequestPostNotifications);
  try {
    if (willRequestPostNotifications) {
      console.log('[notificationService] Requesting POST_NOTIFICATIONS (system prompt will show on Android 13+)...');
      const result = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      console.log('[notificationService] POST_NOTIFICATIONS result =', result);
      if (result === PermissionsAndroid.RESULTS.GRANTED) {
        await logInfoAfterAllow('POST_NOTIFICATIONS_GRANTED');
      }
      if (result !== PermissionsAndroid.RESULTS.GRANTED) {
        console.log('[notificationService] POST_NOTIFICATIONS not granted, result=', result);
        return false;
      }
    } else if (apiLevel < 33) {
      console.log('[notificationService] Skipping POST_NOTIFICATIONS: device is Android 12 or lower (API < 33), no runtime prompt by design');
    }
    const authStatus = await messaging().requestPermission();
    const enabled =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    console.log('[notificationService] messaging().requestPermission authStatus =', authStatus);
    if (enabled) {
      await logInfoAfterAllow('FCM_PERMISSION_ENABLED', { authStatus });
    }
    return enabled;
  } catch (e) {
    console.warn('[notificationService] requestPermission error:', e?.message);
    console.warn('[notificationService] requestPermission full error:', e);
    return false;
  }
}

/**
 * Re-register the FCM token with the backend using the real user ID (call after login).
 */
export async function reRegisterFcmForUser(userId) {
  if (!userId) {
    console.warn('[notificationService] reRegisterFcmForUser: no userId provided');
    return;
  }
  try {
    const token = await messaging().getToken();
    if (!token) {
      console.warn('[notificationService] reRegisterFcmForUser: no FCM token');
      return;
    }
    await registerFcmTokenWithBackend(token, {
      userId,
      basicPhoneInfo: getBasicPhoneInfo(),
      extra: { authStatus: 1 },
    });
    console.log('[notificationService] reRegisterFcmForUser: done for userId:', userId);
  } catch (e) {
    console.warn('[notificationService] reRegisterFcmForUser error:', e?.message);
  }
}

/**
 * Get FCM token and register it with the backend. Call after permission is granted (e.g. on Allow click).
 * Uses temp ID when no userId; sends device info so it can be saved to the database.
 */
async function getTokenAndRegister() {
  try {
    console.log('[notificationService] getTokenAndRegister: fetching token...');
    const token = await messaging().getToken();
    if (token) {
      console.log('[notificationService] getTokenAndRegister: got token, registering with temp ID...');
      const basicPhoneInfo = getBasicPhoneInfo();
      await registerFcmTokenWithBackend(token, {
        userId: await getOrCreateTempDeviceId(),
        basicPhoneInfo,
        extra: { authStatus: 1 },
      });
      console.log('[notificationService] getTokenAndRegister: done');
    } else {
      console.log('[notificationService] getTokenAndRegister: no token received');
    }
  } catch (e) {
    console.warn('[notificationService] getToken error:', e?.message);
  }
}

/**
 * Initialize FCM: ask permission once, get token, register with backend, and set up listeners.
 * Call from App.js on mount (or first screen).
 */
export async function initializeNotifications() {
  const apiLevel = Platform.Version;
  console.log('[notificationService] initializeNotifications START, Platform.OS=', Platform.OS, 'API level=', apiLevel);
  if (Platform.OS !== 'android') {
    console.log('[notificationService] initializeNotifications SKIP: not Android');
    return;
  }
  try {
    const alreadyAsked = await AsyncStorage.getItem(FCM_PERMISSION_ASKED_KEY);
    let authStatus = await messaging().hasPermission();
    let hasPermission =
      authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
      authStatus === messaging.AuthorizationStatus.PROVISIONAL;
    console.log('[notificationService] alreadyAsked=', alreadyAsked, 'hasPermission=', hasPermission, 'authStatus=', authStatus);

    if (!hasPermission) {
      hasPermission = await requestNotificationPermission();
      await AsyncStorage.setItem(FCM_PERMISSION_ASKED_KEY, 'true');
      if (hasPermission) {
        console.log('[notificationService] initializeNotifications: user just granted permission, calling getTokenAndRegister');
        await getTokenAndRegister();
      } else {
        console.log('[notificationService] initializeNotifications: permission denied, skipping getTokenAndRegister');
      }
    } else {
      // Permission already granted — refresh token registration (fixes stale/NotRegistered tokens).
      // Prefer session AAD userId; never overwrite a real user mapping with a temp UUID.
      console.log('[notificationService] permission already granted, refreshing FCM token registration');
      try {
        const config = getEffectiveConfig();
        const token = await messaging().getToken();
        if (token) {
          const userId = config.userId || null;
          if (userId) {
            await registerFcmTokenWithBackend(token, {
              userId,
              basicPhoneInfo: getBasicPhoneInfo(),
              extra: { authStatus: 1 },
            });
          } else {
            console.log(
              '[notificationService] skip token refresh — session userId not ready yet (avoid temp UUID overwrite)',
            );
          }
        }
      } catch (regErr) {
        console.warn('[notificationService] token refresh register error:', regErr?.message);
      }
    }

    // Ensure notification channels exist for FCM system notifications
    try {
      await notifee.createChannel({
        id: 'sos_alert_default',
        name: 'SOS Alerts',
        importance: (AndroidImportance && AndroidImportance.HIGH) ?? 4,
      });
    } catch (chErr) {
      console.warn('[notificationService] create SOS channel error:', chErr?.message);
    }
    try {
      await notifee.createChannel({
        id: 'safety_check_default',
        name: 'Safety Check',
        importance: (AndroidImportance && AndroidImportance.HIGH) ?? 4,
      });
    } catch (chErr) {
      console.warn('[notificationService] create SC channel error:', chErr?.message);
    }

    messaging().onTokenRefresh(async (newToken) => {
      const config = getEffectiveConfig();
      if (!config.userId) {
        console.log(
          '[notificationService] onTokenRefresh skipped — no session userId yet',
        );
        return;
      }
      await registerFcmTokenWithBackend(newToken, {
        userId: config.userId,
        basicPhoneInfo: getBasicPhoneInfo(),
        extra: { authStatus: 1 },
      });
    });

    messaging().onMessage(async (remoteMessage) => {
      console.log('[notificationService] onMessage RECEIVED (foreground)');
      console.log('[notificationService] Foreground message:', JSON.stringify(remoteMessage, null, 2));
      try {
        const data = remoteMessage?.data || {};
        console.log('[notificationService] onMessage data.type=', data?.type, 'FIRST_RESPONDER?=', data?.type === SOS_UPDATE_TYPES.FIRST_RESPONDER_ASSIGNED);
        if (data?.type === SOS_UPDATE_TYPES.FIRST_RESPONDER_ASSIGNED) {
          // FCM data payload values are strings; normalize minimal fields here.
          const normalized = {
            ...data,
            type: data.type,
            sosRequestId: data.sosRequestId ?? data.requestAssistance ?? data.id,
            firstResponderName: data.firstResponderName ?? data.first_responder ?? data.firstResponder,
            respondedAt: data.respondedAt ?? data.responded_at,
          };
          emitSosUpdate(normalized);
        } else if (data?.type === SAFETY_CHECK_TYPE) {
          const payload = normalizeSafetyCheckPayload(data);
          if (payload) {
            try {
              await upsertActiveIncident({ ...data, ...payload });
            } catch (storeErr) {
              console.warn(
                '[notificationService] upsertActiveIncident error:',
                storeErr?.message,
              );
            }
          }
          const title =
            remoteMessage?.notification?.title ?? data?.title ?? 'Safety Check';
          const body = remoteMessage?.notification?.body ?? data?.body ?? '';
          // Foreground: always show Notifee (system tray is suppressed while app is open).
          await displaySafetyCheckNotification(title, body, data);
          // App is open — auto-show the in-app Safety Check sheet (screenshot 1).
          await handleSafetyCheckOpenFromData(data);
        } else {
          // SOS or generic — data-only FCM displayed via Notifee (tap opens Chat tab)
          const sosPayload = normalizeSosPayload(data);
          if (sosPayload) {
            try {
              await upsertSosAlert(sosPayload);
            } catch (storeErr) {
              console.warn(
                '[notificationService] upsertSosAlert error:',
                storeErr?.message,
              );
            }
          }
          const title =
            remoteMessage?.notification?.title ??
            data?.title ??
            (sosPayload ? 'SOS Alert' : 'Notification');
          const body =
            remoteMessage?.notification?.body ??
            data?.body ??
            (sosPayload
              ? `${sosPayload.userName} needs assistance`
              : '');
          console.log('[notificationService] onMessage: calling displayForegroundNotification', { title, body });
          await displayForegroundNotification(title, body, sosPayload || data);
        }
      } catch (e) {
        console.warn('[notificationService] onMessage parse error:', e?.message);
      }
    });

    // Cold-start Notifee tap is handled early in App.js (getInitialNotification is single-consume).
    // Keep FCM system-notification tap fallbacks below for legacy notification+data payloads.

    // Tap from background / quit (legacy FCM system notification fallback)
    messaging().onNotificationOpenedApp(async (remoteMessage) => {
      console.log('[notificationService] onNotificationOpenedApp', remoteMessage?.data);
      await handleNotificationOpenFromData(remoteMessage?.data || {});
    });

    messaging()
      .getInitialNotification()
      .then(async (remoteMessage) => {
        if (!remoteMessage) return;
        console.log('[notificationService] getInitialNotification', remoteMessage?.data);
        await handleNotificationOpenFromData(remoteMessage?.data || {});
      })
      .catch((e) => {
        console.warn('[notificationService] getInitialNotification error:', e?.message);
      });

    // Tap / action buttons when Notifee displayed the notification (foreground)
    notifee.onForegroundEvent(async (event) => {
      const handledSos = await handleSosNotifeeEvent(event);
      if (!handledSos) {
        await handleSafetyCheckNotifeeEvent(event);
      }
    });
    // Background Notifee events are registered once in index.js
  } catch (e) {
    console.warn('[notificationService] initialize error:', e?.message);
  }
}

export default {
  initializeNotifications,
  registerFcmTokenWithBackend,
  reRegisterFcmForUser,
  requestNotificationPermission,
  getTokenAndRegister,
};
