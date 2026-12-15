import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useFocusEffect } from '@react-navigation/native';
import HomeScreen from '../screens/HomeScreen';
// import NotificationsScreen from '../screens/NotificationsScreen';
import UnifiedSafetyCheckChatScreen from '../screens/UnifiedSafetyCheckChatScreen';
import {
  countUnansweredIncidents,
  subscribeIncidentsChanged,
} from '../services/activeIncidentsStore';

const Tab = createBottomTabNavigator();

/** Outline house — View-based (no native SVG module needed). */
function HomeTabIcon({ color }) {
  return (
    <View style={styles.homeWrap}>
      <View style={[styles.roofOuter, { borderBottomColor: color }]}>
        <View style={styles.roofInner} />
      </View>
      <View style={[styles.homeWalls, { borderColor: color }]}>
        <View style={styles.doorGap} />
      </View>
    </View>
  );
}

/** Outline chat bubble — View-based. */
function ChatTabIcon({ color, badgeCount = 0 }) {
  return (
    <View style={styles.chatIconWrap}>
      <View style={[styles.chatBubble, { borderColor: color }]} />
      <View style={[styles.chatTail, { borderTopColor: color }]} />
      {badgeCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {badgeCount > 99 ? '99+' : String(badgeCount)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const MainTabs = () => {
  const [unread, setUnread] = useState(0);

  const refreshBadge = useCallback(async () => {
    try {
      const n = await countUnansweredIncidents();
      setUnread(n);
    } catch (e) {
      console.warn('[MainTabs] badge error:', e?.message);
    }
  }, []);

  useEffect(() => {
    refreshBadge();
    return subscribeIncidentsChanged(refreshBadge);
  }, [refreshBadge]);

  useFocusEffect(
    useCallback(() => {
      refreshBadge();
    }, [refreshBadge]),
  );

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: '#6B7280',
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: 'Home',
          tabBarIcon: ({ color }) => <HomeTabIcon color={color} />,
        }}
      />
      <Tab.Screen
        name="Chat"
        component={UnifiedSafetyCheckChatScreen}
        options={{
          tabBarLabel: 'Chat',
          tabBarIcon: ({ color }) => (
            <ChatTabIcon color={color} badgeCount={unread} />
          ),
        }}
      />
      {/* Notifications tab — hidden for now */}
    </Tab.Navigator>
  );
};

const STROKE = 2.2;

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopColor: '#E5E7EB',
    borderTopWidth: StyleSheet.hairlineWidth,
    height: 64,
    paddingBottom: 8,
    paddingTop: 6,
  },
  tabLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  homeWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 1,
  },
  roofOuter: {
    width: 0,
    height: 0,
    borderLeftWidth: 12,
    borderRightWidth: 12,
    borderBottomWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: -1,
  },
  roofInner: {
    position: 'absolute',
    bottom: -10,
    width: 0,
    height: 0,
    borderLeftWidth: 8.5,
    borderRightWidth: 8.5,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#FFFFFF',
  },
  homeWalls: {
    width: 15,
    height: 12,
    borderWidth: STROKE,
    borderTopWidth: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  doorGap: {
    width: 5,
    height: STROKE + 1,
    marginBottom: -STROKE,
    backgroundColor: '#FFFFFF',
  },
  chatIconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBubble: {
    width: 20,
    height: 15,
    borderWidth: STROKE,
    borderRadius: 4,
  },
  chatTail: {
    position: 'absolute',
    left: 5,
    bottom: 2,
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 0,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    transform: [{ rotate: '15deg' }],
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -10,
    minWidth: 18,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E53935',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
});

export default MainTabs;
