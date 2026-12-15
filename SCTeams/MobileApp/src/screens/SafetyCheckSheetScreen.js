import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { submitSafetyCheckResponse } from '../services/safetyCheckApi';
import { getEffectiveConfig } from '../services/sessionService';
import {
  upsertActiveIncident,
  getActiveIncident,
  createTimelineItemId,
  markIncidentDismissed,
  isIncidentUnanswered,
  updateIncidentTimeline,
  timelineToResponseEntries,
  responseEntriesToTimeline,
} from '../services/activeIncidentsStore';
import SafetyCheckIncidentCardGroup from '../components/SafetyCheckIncidentCardGroup';

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .toLowerCase();
}

function parseCard(card, cardJson) {
  if (card && typeof card === 'object') return card;
  if (typeof card === 'string') {
    try {
      return JSON.parse(card);
    } catch {
      return null;
    }
  }
  if (cardJson) {
    try {
      return typeof cardJson === 'string' ? JSON.parse(cardJson) : cardJson;
    } catch {
      return null;
    }
  }
  return null;
}

const SafetyCheckSheetScreen = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { userData } = useAuth();
  const {
    incId,
    teamId,
    incTitle = '',
    createdByName = 'your admin',
    incTypeId = '1',
    body: routeBody = '',
    card: routeCard = null,
    cardJson: routeCardJson = '',
  } = route.params || {};

  const [submitting, setSubmitting] = useState(false);
  const [submittingOption, setSubmittingOption] = useState(null);
  const [incident, setIncident] = useState({
    incId,
    teamId,
    incTitle,
    createdByName,
    incTypeId,
    body: routeBody || '',
    card: routeCard || null,
    receivedAt: new Date().toISOString(),
    dismissedAt: null,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!incId) return;
      try {
        await upsertActiveIncident({
          incId,
          teamId,
          incTitle,
          createdByName,
          incTypeId,
          body: routeBody,
          card: routeCard,
          cardJson: routeCardJson,
        });
        const stored = await getActiveIncident(incId);
        if (cancelled || !stored) return;
        setIncident({
          incId: stored.incId || incId,
          teamId: stored.teamId || teamId,
          incTitle: stored.incTitle || incTitle,
          createdByName: stored.createdByName || createdByName,
          incTypeId: stored.incTypeId || incTypeId,
          body: stored.body || routeBody || '',
          card: stored.card || routeCard || null,
          languageId: stored.languageId || stored.card?.languageId || '',
          receivedAt: stored.receivedAt || new Date().toISOString(),
          dismissedAt: stored.dismissedAt || null,
        });
        if (!isIncidentUnanswered(stored)) {
          // Already replied — show full chat history, not a single-incident view.
          navigation.navigate('MainTabs', { screen: 'Chat' });
        }
      } catch (e) {
        console.warn('[SafetyCheckSheetScreen] hydrate error:', e?.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    incId,
    teamId,
    incTitle,
    createdByName,
    incTypeId,
    routeBody,
    routeCard,
    routeCardJson,
    navigation,
  ]);

  const card = useMemo(
    () => parseCard(incident.card, routeCardJson),
    [incident.card, routeCardJson],
  );

  const resolveUserId = () =>
    userData?.aadObjectId ??
    userData?.userId ??
    getEffectiveConfig()?.userId ??
    '';

  const dismiss = useCallback(async () => {
    if (incId) {
      try {
        await markIncidentDismissed(incId);
      } catch (e) {
        console.warn('[SafetyCheckSheetScreen] dismiss error:', e?.message);
      }
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'Chat' });
    }
  }, [incId, navigation]);

  const onRespond = async (responseOption, opt) => {
    if (submitting) return;
    const userAadObjId = resolveUserId();
    if (!incId) {
      Alert.alert('Error', 'Missing safety check id.');
      return;
    }
    if (!userAadObjId) {
      Alert.alert('Error', 'You must be logged in to respond.');
      return;
    }

    const entryId = createTimelineItemId();
    const now = new Date().toISOString();
    const responseLabel = opt?.option || String(responseOption);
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
    };

    setSubmitting(true);
    setSubmittingOption(responseOption);

    try {
      const stored = await getActiveIncident(incId);
      const existing = timelineToResponseEntries(stored?.timeline || []);
      await updateIncidentTimeline(
        incId,
        responseEntriesToTimeline([...existing, optimisticEntry]),
      );
    } catch (e) {
      console.warn('[SafetyCheckSheetScreen] persist optimistic error:', e?.message);
    }

    // Open Chat tab so prior safety checks stay visible (not only this reply).
    navigation.navigate('MainTabs', { screen: 'Chat' });

    submitSafetyCheckResponse({
      incId,
      teamId: incident.teamId || teamId,
      userAadObjId,
      responseOption,
    }).catch(async (err) => {
      console.warn('[SafetyCheckSheetScreen] submit error:', err?.message);
      try {
        const stored = await getActiveIncident(incId);
        const existing = timelineToResponseEntries(stored?.timeline || []);
        const next = existing.filter((e) => e.id !== entryId);
        await updateIncidentTimeline(incId, responseEntriesToTimeline(next));
      } catch (revertErr) {
        console.warn(
          '[SafetyCheckSheetScreen] revert optimistic error:',
          revertErr?.message,
        );
      }
      Alert.alert('Could not submit', err?.message || 'Please try again.');
    });
  };

  return (
    <View style={styles.root}>
      <TouchableWithoutFeedback onPress={dismiss}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>

      <View
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom, 16) },
        ]}
      >
        <View style={styles.handle} />
        <TouchableOpacity
          style={styles.closeBtn}
          onPress={dismiss}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Close"
        >
          <Text style={styles.closeX}>✕</Text>
        </TouchableOpacity>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.metaRow}>
            <Text style={styles.timeText}>
              {formatTime(incident.receivedAt)}
            </Text>
          </View>

          {/* Same card as Chat tab: Hello, intro, section title, Guidance, buttons */}
          <SafetyCheckIncidentCardGroup
            createdByName={incident.createdByName || createdByName}
            incTitle={incident.incTitle || incTitle}
            incTypeId={incident.incTypeId || incTypeId}
            messageBody={incident.body || routeBody || ''}
            card={card}
            responseEntries={[]}
            submitting={submitting}
            submittingOption={submittingOption}
            onRespond={onRespond}
            languageId={
              incident.languageId || card?.languageId || null
            }
            chatEmbedded
          />
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingHorizontal: 16,
    maxHeight: '92%',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
      },
      android: {
        elevation: 16,
      },
    }),
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    marginBottom: 4,
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    zIndex: 2,
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeX: {
    fontSize: 18,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  scroll: {
    maxHeight: '100%',
  },
  scrollContent: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 4,
    paddingRight: 36,
  },
  timeText: {
    fontSize: 13,
    color: '#9CA3AF',
    fontWeight: '500',
  },
});

export default SafetyCheckSheetScreen;
