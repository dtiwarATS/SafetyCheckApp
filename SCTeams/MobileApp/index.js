/**
 * @format
 */

import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import notifee from '@notifee/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from './App';
import { name as appName } from './app.json';
import { SOS_LAST_UPDATE_KEY, SOS_UPDATE_TYPES } from './src/services/sosUpdateBus';
import {
  SAFETY_CHECK_TYPE,
  SAFETY_CHECK_PENDING_KEY,
  normalizeSafetyCheckPayload,
} from './src/services/safetyCheckNavBus';
import {
  SOS_PENDING_KEY,
  normalizeSosPayload,
} from './src/services/sosNavBus';
import {
  displaySosNotification,
  handleSosNotifeeEvent,
} from './src/services/sosNotification';
import {
  displaySafetyCheckNotification,
  handleSafetyCheckNotifeeEvent,
} from './src/services/safetyCheckNotification';
import { upsertActiveIncident, upsertSosAlert } from './src/services/activeIncidentsStore';

// Must register early so background notification taps work when app is killed.
notifee.onBackgroundEvent(async (event) => {
  try {
    const handledSos = await handleSosNotifeeEvent(event);
    if (!handledSos) {
      await handleSafetyCheckNotifeeEvent(event);
    }
  } catch (e) {
    console.warn('[FCM] notifee background event error:', e?.message);
  }
});

messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  console.log('[FCM] Background message:', remoteMessage);
  try {
    const data = remoteMessage?.data || {};
    if (data?.type === SOS_UPDATE_TYPES.FIRST_RESPONDER_ASSIGNED) {
      const normalized = {
        ...data,
        type: data.type,
        receivedAt: new Date().toISOString(),
        sosRequestId: data.sosRequestId ?? data.requestAssistance ?? data.id,
        firstResponderName: data.firstResponderName ?? data.first_responder ?? data.firstResponder,
        respondedAt: data.respondedAt ?? data.responded_at,
      };
      await AsyncStorage.setItem(SOS_LAST_UPDATE_KEY, JSON.stringify(normalized));
    } else if (data?.type === SAFETY_CHECK_TYPE) {
      const payload = normalizeSafetyCheckPayload(data);
      if (payload) {
        await AsyncStorage.setItem(SAFETY_CHECK_PENDING_KEY, JSON.stringify(payload));
        try {
          await upsertActiveIncident({ ...data, ...payload });
        } catch (storeErr) {
          console.warn('[FCM] upsertActiveIncident error:', storeErr?.message);
        }
      }
      // If FCM already showed a system notification, skip duplicate Notifee.
      if (!remoteMessage?.notification) {
        const title =
          remoteMessage?.notification?.title ?? data?.title ?? 'Safety Check';
        const body = remoteMessage?.notification?.body ?? data?.body ?? '';
        await displaySafetyCheckNotification(title, body, data);
      }
    } else {
      // SOS: may be notification+data (system tray) or data-only.
      // Always persist for Chat history; show Notifee when we can (foreground/background JS alive).
      const sosPayload = normalizeSosPayload(data);
      if (sosPayload) {
        try {
          await upsertSosAlert(sosPayload);
        } catch (storeErr) {
          console.warn('[FCM] upsertSosAlert error:', storeErr?.message);
        }
        await AsyncStorage.setItem(
          SOS_PENDING_KEY,
          JSON.stringify({ ...sosPayload, missedWhileAway: true }),
        );
        // If FCM already showed a system notification, skip duplicate Notifee.
        // Only display Notifee when this is data-only (no notification block).
        if (!remoteMessage?.notification) {
          const title = data?.title || 'SOS Alert';
          const body =
            data?.body || `${sosPayload.userName || 'Someone'} needs assistance`;
          await displaySosNotification(title, body, sosPayload);
        }
      }
    }
  } catch (e) {
    console.warn('[FCM] Background message store error:', e?.message);
  }
});

AppRegistry.registerComponent(appName, () => App);
