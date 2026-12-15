import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Alert,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import {
  submitSafetyCheckResponse,
  submitSafetyCheckComment,
} from '../services/safetyCheckApi';
import { getEffectiveConfig } from '../services/sessionService';
import SafetyCheckChatBubble from '../components/SafetyCheckChatBubble';
import {
  upsertActiveIncident,
  getActiveIncident,
  updateIncidentTimeline,
  timelineToResponseEntries,
  responseEntriesToTimeline,
  createTimelineItemId,
} from '../services/activeIncidentsStore';
import { getPreferredLanguageId } from '../utils/safetyCheckUiStrings';

let nextEntryId = 1;
const COMMENT_TYPING_MS = 1400;

const SafetyCheckResponseScreen = ({ navigation, route }) => {
  const insets = useSafeAreaInsets();
  const { userData } = useAuth();
  const scrollRef = useRef(null);
  const {
    incId,
    teamId,
    incTitle = '',
    createdByName = 'your admin',
    incTypeId = '1',
    repliedFromNotification = false,
    responseOption: initialResponseOption = null,
    replyTs = null,
    optimisticResponse = null,
    card: routeCard = null,
    body: routeBody = '',
    cardJson: routeCardJson = '',
  } = route.params || {};

  const lastHandledNotificationReplyRef = useRef(null);
  const lastHandledOptimisticRef = useRef(null);
  const hydratedRef = useRef(false);
  const respondingRef = useRef(false);

  const [submitting, setSubmitting] = useState(false);
  const [submittingOption, setSubmittingOption] = useState(null);
  const [responseEntries, setResponseEntries] = useState([]);
  const [preferredLanguageId, setPreferredLanguageId] = useState(null);
  const [incident, setIncident] = useState({
    incId,
    teamId,
    incTitle,
    createdByName,
    incTypeId,
    body: routeBody || '',
    card: routeCard || null,
    receivedAt: new Date().toISOString(),
  });

  const scrollToLatest = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd?.({ animated });
      }, 80);
    });
  }, []);

  // Ensure incident exists in local store; hydrate timeline + card from disk.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!incId) return;
      try {
        const preferred = await getPreferredLanguageId();
        if (!cancelled) setPreferredLanguageId(preferred);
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
        });
        // Always load stored timeline first so prior replies are not lost when
        // arriving with an optimistic / notification reply.
        if (!hydratedRef.current) {
          const fromStore = timelineToResponseEntries(stored.timeline || []);
          setResponseEntries((prev) => {
            const byId = new Map(
              fromStore.map((entry) => [String(entry.id), entry]),
            );
            for (const entry of prev) {
              const key = String(entry.id);
              if (!byId.has(key)) {
                byId.set(key, entry);
              } else if (entry.justAdded) {
                byId.set(key, { ...byId.get(key), ...entry, justAdded: true });
              }
            }
            return Array.from(byId.values());
          });
          hydratedRef.current = true;
        }
      } catch (e) {
        console.warn('[SafetyCheckResponseScreen] hydrate error:', e?.message);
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
  ]);

  useEffect(() => {
    if (!incId) return;
    // Wait until store hydrate finished so we never persist only the latest reply.
    if (!hydratedRef.current) return;
    const timeline = responseEntriesToTimeline(responseEntries);
    updateIncidentTimeline(incId, timeline).catch((e) =>
      console.warn('[SafetyCheckResponseScreen] save timeline error:', e?.message),
    );
  }, [incId, responseEntries]);

  // Seed reply immediately when navigating from sheet with optimistic response.
  useEffect(() => {
    if (!optimisticResponse?.responseOption) return;
    const key =
      optimisticResponse.id ||
      `${optimisticResponse.responseOption}:${optimisticResponse.at || 'init'}`;
    if (lastHandledOptimisticRef.current === key) return;
    lastHandledOptimisticRef.current = key;

    setResponseEntries((prev) => {
      const existingIdx = prev.findIndex((e) => e.id === optimisticResponse.id);
      if (existingIdx >= 0) {
        const next = [...prev];
        next[existingIdx] = {
          ...next[existingIdx],
          responseLabel:
            optimisticResponse.responseLabel ||
            next[existingIdx].responseLabel ||
            String(optimisticResponse.responseOption),
          justAdded: true,
        };
        return next;
      }
      return [
        ...prev,
        {
          id: optimisticResponse.id || createTimelineItemId(),
          responseOption: optimisticResponse.responseOption,
          responseLabel:
            optimisticResponse.responseLabel ||
            String(optimisticResponse.responseOption),
          comment: '',
          sendingComment: false,
          commentSent: false,
          sentComment: '',
          at: optimisticResponse.at || new Date().toISOString(),
          justAdded: true,
        },
      ];
    });
    scrollToLatest(true);
  }, [optimisticResponse, scrollToLatest]);

  // Seed thank-you when user replied from notification action buttons.
  useEffect(() => {
    if (!repliedFromNotification || !initialResponseOption) return;
    const key = `${replyTs || 'init'}:${initialResponseOption}`;
    if (lastHandledNotificationReplyRef.current === key) return;
    lastHandledNotificationReplyRef.current = key;

    setResponseEntries((prev) => {
      if (
        prev.some(
          (e) =>
            e.fromNotification &&
            String(e.responseOption) === String(initialResponseOption),
        )
      ) {
        return prev;
      }
      return [
        ...prev,
        {
          id: nextEntryId++,
          responseOption: initialResponseOption,
          responseLabel: String(initialResponseOption),
          fromNotification: true,
          comment: '',
          sendingComment: false,
          commentSent: false,
          sentComment: '',
          at: new Date().toISOString(),
          justAdded: true,
        },
      ];
    });
    scrollToLatest(true);
  }, [repliedFromNotification, initialResponseOption, replyTs, scrollToLatest]);

  useEffect(() => {
    if (responseEntries.length > 0) {
      scrollToLatest(true);
    }
  }, [responseEntries.length, scrollToLatest]);

  const resolveUserId = () =>
    userData?.aadObjectId ??
    userData?.userId ??
    getEffectiveConfig()?.userId ??
    '';

  const onRespond = async (responseOption, opt) => {
    if (respondingRef.current) return;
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
    const optimisticEntry = {
      id: entryId,
      responseOption,
      responseLabel: opt?.option || String(responseOption),
      comment: '',
      sendingComment: false,
      commentSent: false,
      sentComment: '',
      at: now,
      justAdded: true,
    };

    respondingRef.current = true;
    hydratedRef.current = true;
    setResponseEntries((prev) => [...prev, optimisticEntry]);
    scrollToLatest(true);
    setSubmitting(false);
    setSubmittingOption(null);

    try {
      await submitSafetyCheckResponse({
        incId,
        teamId: incident.teamId || teamId,
        userAadObjId,
        responseOption,
      });
    } catch (err) {
      console.warn('[SafetyCheckResponseScreen] submit error:', err?.message);
      setResponseEntries((prev) => prev.filter((e) => e.id !== entryId));
      Alert.alert(
        'Could not submit',
        err?.message || 'Please try again.',
      );
    } finally {
      respondingRef.current = false;
    }
  };

  const updateEntry = (entryId, patch) => {
    setResponseEntries((prev) =>
      prev.map((entry) =>
        entry.id === entryId ? { ...entry, ...patch } : entry,
      ),
    );
  };

  const onSendComment = async (entry) => {
    const trimmed = (entry.comment || '').trim();
    if (!trimmed || entry.sendingComment || entry.commentSent) return;
    const userAadObjId = resolveUserId();
    if (!incId || !userAadObjId) {
      Alert.alert('Error', 'Unable to send comment.');
      return;
    }

    const startedAt = Date.now();
    updateEntry(entry.id, { sendingComment: true });
    scrollToLatest(true);
    try {
      await submitSafetyCheckComment({
        incId,
        userAadObjId,
        comment: trimmed,
      });
      hydratedRef.current = true;

      // Ensure the user always sees the typing indicator for at least
      // COMMENT_TYPING_MS (similar to response UX), even if API responds fast.
      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, COMMENT_TYPING_MS - elapsed);
      if (remaining) {
        await new Promise((r) => setTimeout(r, remaining));
      }

      updateEntry(entry.id, {
        sendingComment: false,
        commentSent: true,
        sentComment: trimmed,
        comment: '',
        commentAt: new Date().toISOString(),
      });
      scrollToLatest(true);
    } catch (err) {
      console.warn('[SafetyCheckResponseScreen] comment error:', err?.message);
      updateEntry(entry.id, { sendingComment: false });
      Alert.alert('Could not send', err?.message || 'Please try again.');
    }
  };

  const chatIncident = useMemo(
    () => ({
      ...incident,
      incId: incident.incId || incId,
    }),
    [incident, incId],
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          style={styles.backBtn}
          accessibilityLabel="Back"
        >
          <Text style={styles.backIcon}>‹</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.chatScroll}
        contentContainerStyle={styles.scrollContent}
        onContentSizeChange={() => scrollToLatest(false)}
      >
        <SafetyCheckChatBubble
          incident={chatIncident}
          responseEntries={responseEntries}
          submitting={submitting}
          submittingOption={submittingOption}
          preferredLanguageId={preferredLanguageId}
          onRespond={onRespond}
          onUpdateEntry={updateEntry}
          onSendComment={onSendComment}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E1DFDD',
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    color: '#6264A7',
    fontSize: 40,
    fontWeight: '300',
    lineHeight: 44,
    marginTop: -2,
  },
  chatScroll: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 40,
  },
});

export default SafetyCheckResponseScreen;
