import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  listActiveIncidents,
  isIncidentUnanswered,
  subscribeIncidentsChanged,
} from '../services/activeIncidentsStore';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function snippetFor(incident) {
  const body = (incident?.body || '').trim();
  if (body) return body;
  const card = incident?.card;
  if (card && typeof card === 'object' && card.intro) return String(card.intro);
  if (incident?.incTitle) return String(incident.incTitle);
  return 'Safety check';
}

const NotificationsScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState([]);

  const refresh = useCallback(async () => {
    try {
      const list = await listActiveIncidents();
      const newestFirst = [...list].sort((a, b) => {
        const ta = a.updatedAt || a.receivedAt ? Date.parse(a.updatedAt || a.receivedAt) : 0;
        const tb = b.updatedAt || b.receivedAt ? Date.parse(b.updatedAt || b.receivedAt) : 0;
        return tb - ta;
      });
      setItems(newestFirst);
    } catch (e) {
      console.warn('[NotificationsScreen] refresh error:', e?.message);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
      const unsub = subscribeIncidentsChanged(refresh);
      return unsub;
    }, [refresh]),
  );

  const openIncident = (incident) => {
    if (!incident?.incId) return;
    const params = {
      incId: incident.incId,
      teamId: incident.teamId,
      incTitle: incident.incTitle || '',
      createdByName: incident.createdByName || 'your admin',
      incTypeId: incident.incTypeId || '1',
      body: incident.body || '',
      card: incident.card || null,
      cardJson: incident.card ? JSON.stringify(incident.card) : '',
    };
    if (isIncidentUnanswered(incident)) {
      navigation.navigate('SafetyCheckSheet', {
        ...params,
        missedWhileAway: true,
      });
      return;
    }
    // Answered — open full chat history (all prior safety checks).
    navigation.navigate('MainTabs', { screen: 'Chat' });
  };

  const renderItem = ({ item }) => {
    const unanswered = isIncidentUnanswered(item);
    const name = item.createdByName || 'Admin';
    return (
      <TouchableOpacity
        style={[styles.row, unanswered && styles.rowUnread]}
        onPress={() => openIncident(item)}
        activeOpacity={0.7}
      >
        <View style={styles.rowTop}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            Safety check from {name}
          </Text>
          <Text style={styles.rowTime}>
            {formatTime(item.receivedAt || item.updatedAt)}
          </Text>
        </View>
        <Text style={styles.rowSnippet} numberOfLines={2}>
          {snippetFor(item)}
        </Text>
        {unanswered ? (
          <View style={styles.unreadPill}>
            <Text style={styles.unreadPillText}>Needs response</Text>
          </View>
        ) : (
          <Text style={styles.answeredLabel}>Responded</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.incId)}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.listContent,
          items.length === 0 && styles.listEmpty,
          { paddingBottom: insets.bottom + 16 },
        ]}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No safety check notifications yet.</Text>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: '#111827',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 15,
    color: '#6B7280',
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  row: {
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#EEF0F3',
  },
  rowUnread: {
    backgroundColor: '#FFF8F8',
    borderColor: '#F5D0D0',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  rowTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginRight: 8,
  },
  rowTime: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  rowSnippet: {
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 20,
  },
  unreadPill: {
    alignSelf: 'flex-start',
    marginTop: 10,
    backgroundColor: '#FDE8E8',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  unreadPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#C03838',
  },
  answeredLabel: {
    marginTop: 8,
    fontSize: 12,
    color: '#6B7280',
    fontWeight: '500',
  },
});

export default NotificationsScreen;
