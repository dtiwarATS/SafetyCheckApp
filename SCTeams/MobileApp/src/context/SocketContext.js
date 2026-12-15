/**
 * Socket context: pre-connects the Socket.IO client when the user is logged in.
 * Listens for new_sos_teams so SOS appears in Chat even without tapping the push.
 */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { io } from 'socket.io-client';
import { getEffectiveConfig } from '../services/sessionService';
import {
  upsertSosAlert,
  isOwnSosAlert,
  resolveSosRequesterAad,
} from '../services/activeIncidentsStore';
import { syncOpenSosAlertsIntoChat } from '../services/sosApi';
import { displaySosNotification } from '../services/sosNotification';

export const SocketContext = createContext(null);

const EVENT_NEW_SOS_TEAMS = 'new_sos_teams';

function locationFromPayload(payload) {
  const fromUser = payload?.user?.DYNAMIC_LOCATION;
  if (fromUser) return String(fromUser);
  if (payload?.location) return String(payload.location);
  const ul = payload?.userlocation;
  if (!ul) return '';
  if (typeof ul === 'string') return ul;
  if (typeof ul === 'object') {
    if (ul.address) return String(ul.address);
    if (ul.lat != null && ul.lng != null) return `${ul.lat}, ${ul.lng}`;
    if (ul.latitude != null && ul.longitude != null) {
      return `${ul.latitude}, ${ul.longitude}`;
    }
  }
  return '';
}

async function upsertSosFromSocketPayload(payload) {
  const requestAssistanceid =
    payload?.requestAssistanceid ?? payload?.sosRequestId ?? payload?.id;
  if (!requestAssistanceid) return;
  const userName =
    payload?.user?.user_name ||
    payload?.userName ||
    payload?.requesterName ||
    'Someone';
  const userAadObjId = resolveSosRequesterAad(payload);
  const sosPayload = {
    type: 'SOS',
    requestAssistanceid: String(requestAssistanceid),
    userAadObjId,
    userName: String(userName),
    location: locationFromPayload(payload),
    comment: String(payload?.comment || payload?.user?.comments || ''),
    title: 'SOS Alert',
    body: `${userName} needs assistance`,
  };
  // Requester also receives new_sos_teams — do not show Accept card for own SOS.
  if (isOwnSosAlert(sosPayload)) {
    if (__DEV__) {
      console.log(
        '[SocketContext] skip own SOS from new_sos_teams',
        requestAssistanceid,
      );
    }
    return;
  }
  await upsertSosAlert(sosPayload);

  // Socket updates Chat but does not deliver FCM. Show a local tray alert so
  // responders still get notified while the app/JS is alive. Same Notifee id
  // as FCM path so a late push replaces instead of duplicating.
  try {
    await displaySosNotification(
      sosPayload.title,
      sosPayload.body,
      sosPayload,
    );
  } catch (e) {
    console.warn(
      '[SocketContext] displaySosNotification error:',
      e?.message,
    );
  }
}

export const SocketProvider = ({ children }) => {
  const socketRef = useRef(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const config = getEffectiveConfig();
    const socketUrl = (config.socketUrl || config.baseUrl || '').replace(/\/$/, '');
    if (!socketUrl) {
      if (__DEV__) {
        console.log('[SocketContext] No socketUrl configured, skipping');
      }
      setIsReady(true);
      return;
    }

    if (__DEV__) {
      console.log('[SocketContext] Pre-connecting socket', socketUrl);
    }
    const socket = io(socketUrl, { transports: ['websocket'] });
    socketRef.current = socket;

    const subscribeTenant = () => {
      const tenantId = config.tenantId;
      if (!tenantId || tenantId === 'YOUR_TEAMS_TENANT_ID') {
        if (__DEV__) {
          console.warn('[SocketContext] tenantId not configured; skipping subscribe_tenant');
        }
        return;
      }
      try {
        socket.emit('subscribe_tenant', { tenantId });
        if (__DEV__) {
          console.log('[SocketContext] subscribe_tenant emitted', { tenantId });
        }
      } catch (e) {
        console.warn('[SocketContext] subscribe_tenant emit failed:', e?.message);
      }
    };

    const onNewSosTeams = async (payload) => {
      try {
        console.log('[SocketContext] new_sos_teams received', payload);
        await upsertSosFromSocketPayload(payload);
      } catch (e) {
        console.warn('[SocketContext] new_sos_teams upsert error:', e?.message);
      }
    };

    socket.on('connect', () => {
      if (__DEV__) {
        console.log('[SocketContext] Connected', socket.id);
      }
      subscribeTenant();
      setIsReady(true);
      // Catch SOS that arrived while socket was down / app was killed.
      syncOpenSosAlertsIntoChat().catch((e) => {
        console.warn('[SocketContext] sync SOS on connect error:', e?.message);
      });
    });

    socket.on('connect_error', (err) => {
      console.warn('[SocketContext] connect_error', err?.message);
      setIsReady(true); // Still allow app to work; HTTP fallback will be used
    });

    socket.on(EVENT_NEW_SOS_TEAMS, onNewSosTeams);

    const onAppState = (next) => {
      if (next !== 'active') return;
      syncOpenSosAlertsIntoChat().catch((e) => {
        console.warn('[SocketContext] sync SOS on active error:', e?.message);
      });
    };
    const appSub = AppState.addEventListener('change', onAppState);

    return () => {
      appSub?.remove?.();
      socket.off('connect');
      socket.off('connect_error');
      socket.off(EVENT_NEW_SOS_TEAMS, onNewSosTeams);
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
      setIsReady(false);
      if (__DEV__) {
        console.log('[SocketContext] Socket disconnected');
      }
    };
  }, []);

  const value = {
    socketRef,
    isReady,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    return { socketRef: { current: null }, isReady: false };
  }
  return ctx;
};
