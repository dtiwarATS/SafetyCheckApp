import React, { useEffect } from 'react';
import { Platform, InteractionManager } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StyleSheet } from 'react-native';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';
import { navigationRef, flushNavigationQueue } from './src/navigation/navigationRef';
import { initializeNotifications } from './src/services/notificationService';
import {
  consumeSosInitialNotification,
  getNotifeeInitialPressDetail,
} from './src/services/sosNotification';
import { handleSafetyCheckNotifeeEvent } from './src/services/safetyCheckNotification';
import { EventType } from '@notifee/react-native';

const App = () => {
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;

    // Consume Notifee cold-start tap ASAP (single-use API).
    (async () => {
      try {
        const initial = await getNotifeeInitialPressDetail();
        if (!initial) return;
        const openedSos = await consumeSosInitialNotification(initial);
        if (!openedSos) {
          await handleSafetyCheckNotifeeEvent({
            type: EventType.PRESS,
            detail: initial,
          });
        }
      } catch (e) {
        console.warn('[App] initial notification bootstrap error:', e?.message);
      }
    })();

    const task = InteractionManager.runAfterInteractions(() => {
      initializeNotifications();
    });
    return () => task.cancel();
  }, []);

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <AuthProvider>
          <NavigationContainer
            ref={navigationRef}
            onReady={() => {
              flushNavigationQueue();
            }}
          >
            <AppNavigator />
          </NavigationContainer>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});

export default App;
