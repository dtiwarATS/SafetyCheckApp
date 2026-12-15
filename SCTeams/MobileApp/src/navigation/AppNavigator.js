import React, { useCallback, useEffect } from 'react';
import { AppState, View, ActivityIndicator, StyleSheet } from 'react-native';
import { createStackNavigator } from '@react-navigation/stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { SocketProvider } from '../context/SocketContext';
import MainTabs from './MainTabs';
import ChatScreen from '../screens/ChatScreen';
import LoginScreen from '../screens/LoginScreen';
import SafetyCheckResponseScreen from '../screens/SafetyCheckResponseScreen';
import SafetyCheckSheetScreen from '../screens/SafetyCheckSheetScreen';
import UnifiedSafetyCheckChatScreen from '../screens/UnifiedSafetyCheckChatScreen';
import { navigate, flushNavigationQueue } from './navigationRef';
import {
  subscribeToSafetyCheckOpen,
  SAFETY_CHECK_PENDING_KEY,
  normalizeSafetyCheckPayload,
} from '../services/safetyCheckNavBus';
import {
  subscribeToSosOpen,
  SOS_PENDING_KEY,
  normalizeSosPayload,
} from '../services/sosNavBus';

const Stack = createStackNavigator();

let lastOpenKey = '';
let lastOpenAt = 0;
let lastSosOpenKey = '';
let lastSosOpenAt = 0;

function openSafetyCheck(payload, { missedWhileAway = false } = {}) {
  if (!payload?.incId) {
    console.warn('[AppNavigator] openSafetyCheck missing incId', payload);
    return;
  }

  const repliedFromNotification =
    payload.repliedFromNotification === true ||
    payload.repliedFromNotification === '1' ||
    payload.repliedFromNotification === 'true';

  const hasOptimisticResponse =
    payload.optimisticResponse &&
    typeof payload.optimisticResponse === 'object' &&
    payload.optimisticResponse.responseOption != null;

  const openKey = `${payload.incId}:${repliedFromNotification || hasOptimisticResponse ? '1' : '0'}`;
  const now = Date.now();
  if (openKey === lastOpenKey && now - lastOpenAt < 2500) {
    console.log('[AppNavigator] openSafetyCheck deduped', openKey);
    return;
  }
  lastOpenKey = openKey;
  lastOpenAt = now;

  const common = {
    incId: payload.incId,
    teamId: payload.teamId,
    incTitle: payload.incTitle,
    createdByName: payload.createdByName,
    incTypeId: payload.incTypeId,
    body: payload.body || '',
    card: payload.card || null,
    cardJson: payload.cardJson || '',
  };

  // Always open Chat tab so full safety-check history stays visible.
  // Sheet is still available from in-app entry points when needed.
  console.log('[AppNavigator] open Chat tab for safety check', common.incId);
  navigate('MainTabs', { screen: 'Chat' });
}

function openSosResponder(payload) {
  const requestAssistanceid = String(
    payload?.requestAssistanceid ?? payload?.sosRequestId ?? '',
  ).trim();
  if (!requestAssistanceid) {
    console.warn('[AppNavigator] openSosResponder missing requestAssistanceid', payload);
    return;
  }

  const openKey = requestAssistanceid;
  const now = Date.now();
  if (openKey === lastSosOpenKey && now - lastSosOpenAt < 2500) {
    console.log('[AppNavigator] openSosResponder deduped', openKey);
    return;
  }
  lastSosOpenKey = openKey;
  lastSosOpenAt = now;

  // Persist first so Chat load sees the SOS card, then open Chat tab.
  void (async () => {
    try {
      const { upsertSosAlert } = require('../services/activeIncidentsStore');
      await upsertSosAlert(payload);
      console.log('[AppNavigator] SOS saved to chat store', requestAssistanceid);
    } catch (e) {
      console.warn('[AppNavigator] upsertSosAlert error:', e?.message);
    }
    console.log('[AppNavigator] open Chat tab for SOS', requestAssistanceid);
    navigate('MainTabs', { screen: 'Chat' });
    setTimeout(() => flushNavigationQueue(), 50);
  })();
}

async function consumePendingSafetyCheck(forceMissed = false) {
  try {
    const raw = await AsyncStorage.getItem(SAFETY_CHECK_PENDING_KEY);
    if (!raw) return;
    await AsyncStorage.removeItem(SAFETY_CHECK_PENDING_KEY);
    const parsed = JSON.parse(raw);
    const normalized = {
      ...(normalizeSafetyCheckPayload(parsed) || {}),
      ...parsed,
    };
    if (!normalized?.incId) return;
    flushNavigationQueue();
    openSafetyCheck(normalized, {
      missedWhileAway: forceMissed || !!normalized.missedWhileAway,
    });
  } catch (e) {
    console.warn('[AppNavigator] pending safety check open error:', e?.message);
  }
}

async function consumePendingSos() {
  try {
    const raw = await AsyncStorage.getItem(SOS_PENDING_KEY);
    if (!raw) return;
    await AsyncStorage.removeItem(SOS_PENDING_KEY);
    const parsed = JSON.parse(raw);
    const normalized = {
      ...(normalizeSosPayload(parsed) || {}),
      ...parsed,
    };
    if (!normalized?.requestAssistanceid && !normalized?.sosRequestId) return;
    flushNavigationQueue();
    openSosResponder(normalized);
  } catch (e) {
    console.warn('[AppNavigator] pending SOS open error:', e?.message);
  }
}

const AppNavigator = () => {
  const { isLoggedIn, isLoading } = useAuth();

  const onSafetyCheckOpen = useCallback((payload) => {
    openSafetyCheck(payload);
    // Ensure queued nav runs if container was not ready at emit time.
    setTimeout(() => flushNavigationQueue(), 50);
  }, []);

  const onSosOpen = useCallback((payload) => {
    openSosResponder(payload);
    setTimeout(() => flushNavigationQueue(), 50);
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return undefined;

    const unsubscribeSc = subscribeToSafetyCheckOpen(onSafetyCheckOpen);
    const unsubscribeSos = subscribeToSosOpen(onSosOpen);

    // Cold start / after login — retry a few times so pending survives auth/nav ready race
    const t1 = setTimeout(() => {
      consumePendingSafetyCheck(true);
      consumePendingSos();
    }, 400);
    const t2 = setTimeout(() => {
      consumePendingSos();
      flushNavigationQueue();
    }, 1200);
    const t3 = setTimeout(() => {
      consumePendingSos();
      flushNavigationQueue();
    }, 2500);

    // Notification tap often brings app from background — flush pending then.
    const appSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        flushNavigationQueue();
        setTimeout(() => {
          consumePendingSafetyCheck(true);
          consumePendingSos();
        }, 300);
      }
    });

    return () => {
      unsubscribeSc();
      unsubscribeSos();
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      appSub.remove();
    };
  }, [isLoggedIn, onSafetyCheckOpen, onSosOpen]);

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
      </View>
    );
  }

  if (!isLoggedIn) {
    return <LoginScreen />;
  }

  return (
    <SocketProvider>
      <Stack.Navigator
        initialRouteName="MainTabs"
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="SosChat" component={ChatScreen} />
        <Stack.Screen
          name="SafetyCheckSheet"
          component={SafetyCheckSheetScreen}
          options={{
            presentation: 'transparentModal',
            animationEnabled: true,
            cardStyle: { backgroundColor: 'transparent' },
            cardOverlayEnabled: true,
          }}
        />
        <Stack.Screen
          name="SafetyCheckResponse"
          component={SafetyCheckResponseScreen}
        />
        <Stack.Screen
          name="UnifiedSafetyCheckChat"
          component={UnifiedSafetyCheckChatScreen}
        />
      </Stack.Navigator>
    </SocketProvider>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
});

export default AppNavigator;
