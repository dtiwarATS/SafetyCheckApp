import React, { useCallback, useState, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Alert,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import {
  submitSafetyCheckResponse,
  submitSafetyCheckComment,
} from '../services/safetyCheckApi';
import { getEffectiveConfig } from '../services/sessionService';
import SafetyCheckChatBubble from '../components/SafetyCheckChatBubble';
import SosChatBubble, {
  seedSosResponsesFromIncident,
  SOS_TYPING_MS,
} from '../components/SosChatBubble';
import {
  listActiveIncidents,
  updateIncidentTimeline,
  timelineToResponseEntries,
  responseEntriesToTimeline,
  createTimelineItemId,
  subscribeIncidentsChanged,
  upsertSosAlert,
  appendSosResponse,
  purgeOwnSosAlerts,
  isOwnSosAlert,
} from '../services/activeIncidentsStore';
import { getPreferredLanguageId } from '../utils/safetyCheckUiStrings';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  SOS_PENDING_KEY,
  normalizeSosPayload,
} from '../services/sosNavBus';
import { syncOpenSosAlertsIntoChat, acceptSosAssistance } from '../services/sosApi';

/**
 * Teams-style chat: each stored Safety Check as a bot avatar + white message bubble.
 */
const UnifiedSafetyCheckChatScreen = ({ navigation, route }) => {
  const COMMENT_TYPING_MS = 1400;
  const insets = useSafeAreaInsets();
  const { userData } = useAuth();
  const scrollRef = useRef(null);
  const stickToBottomRef = useRef(true);
  const scrollTimersRef = useRef([]);
  const respondingByIncRef = useRef({});
  const acceptingSosRef = useRef({});
  const sosTypingTimersRef = useRef({});
  const [loading, setLoading] = useState(true);
  const [incidents, setIncidents] = useState([]);
  const [entriesByInc, setEntriesByInc] = useState({});
  const [sosEntriesByInc, setSosEntriesByInc] = useState({});
  const [sosTypingId, setSosTypingId] = useState(null);
  const [acceptingSosId, setAcceptingSosId] = useState(null);
  const [preferredLanguageId, setPreferredLanguageId] = useState(null);
  // Tab Chat has no stack back; stack route still shows Back.
  const showBack = route?.name !== 'Chat';

  const clearScrollTimers = useCallback(() => {
    scrollTimersRef.current.forEach(clearTimeout);
    scrollTimersRef.current = [];
  }, []);

  const scrollToLatest = useCallback((animated = true) => {
    const run = () => {
      scrollRef.current?.scrollToEnd?.({ animated });
    };
    requestAnimationFrame(() => {
      run();
      // Layout can lag (user bubble → typing → thank-you / comments).
      [50, 200, 450, 900, 1500, 1800].forEach((ms) => {
        const t = setTimeout(run, ms);
        scrollTimersRef.current.push(t);
      });
    });
  }, []);

  const stickAndScroll = useCallback(
    (animated = true) => {
      stickToBottomRef.current = true;
      clearScrollTimers();
      scrollToLatest(animated);
    },
    [clearScrollTimers, scrollToLatest],
  );

  const resolveUserId = () =>
    userData?.aadObjectId ??
    userData?.userId ??
    getEffectiveConfig()?.userId ??
    '';

  const load = useCallback(async (opts = {}) => {
    const { silent = false, syncRemoteSos = !silent } = opts;
    if (!silent) {
      setLoading(true);
    }
    stickToBottomRef.current = true;
    try {
      // Drop any previously stored own-SOS Accept cards.
      try {
        await purgeOwnSosAlerts();
      } catch (purgeErr) {
        console.warn(
          '[UnifiedSafetyCheckChat] purge own SOS error:',
          purgeErr?.message,
        );
      }

      // If a notification left a pending SOS, merge it into chat history first.
      try {
        const raw = await AsyncStorage.getItem(SOS_PENDING_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const sos = normalizeSosPayload(parsed) || parsed;
          if (sos?.requestAssistanceid || sos?.sosRequestId) {
            await upsertSosAlert(sos);
            await AsyncStorage.removeItem(SOS_PENDING_KEY);
          }
        }
      } catch (pendingErr) {
        console.warn(
          '[UnifiedSafetyCheckChat] pending SOS merge error:',
          pendingErr?.message,
        );
      }

      // Paint local history first — do not block spinner on remote SOS sync.
      const preferred = await getPreferredLanguageId();
      setPreferredLanguageId(preferred);
      const list = (await listActiveIncidents()).filter(
        (inc) =>
          String(inc?.kind || inc?.type || '').toUpperCase() !== 'SOS' ||
          !isOwnSosAlert(inc),
      );
      const sosCount = list.filter(
        (i) => String(i?.kind || '').toUpperCase() === 'SOS',
      ).length;
      console.log(
        '[UnifiedSafetyCheckChat] loaded',
        list.length,
        'items, sos=',
        sosCount,
      );
      setIncidents(list);
      setEntriesByInc((prev) => {
        const map = {};
        list.forEach((inc) => {
          const fromStorage = timelineToResponseEntries(inc.timeline || []);
          const existing = prev[inc.incId] || [];
          const optimisticOnly = existing.filter(
            (entry) =>
              entry.justAdded &&
              !fromStorage.some((stored) => stored.id === entry.id),
          );
          map[inc.incId] = [...fromStorage, ...optimisticOnly];
        });
        return map;
      });
      setSosEntriesByInc((prev) => {
        const map = {};
        list.forEach((inc) => {
          if (String(inc?.kind || '').toUpperCase() !== 'SOS') return;
          const fromStorage = seedSosResponsesFromIncident(inc);
          const existing = prev[inc.incId] || [];
          const optimisticOnly = existing.filter(
            (entry) =>
              (entry.kind === 'pending' || entry.justAdded) &&
              !fromStorage.some((stored) => stored.id === entry.id),
          );
          map[inc.incId] = [...fromStorage, ...optimisticOnly];
        });
        return map;
      });
      // SOS is newest — force scroll to bottom so the card is visible.
      if (sosCount > 0) {
        stickToBottomRef.current = true;
        clearScrollTimers();
        // Defer until after setState paints the SOS bubble.
        setTimeout(() => scrollToLatest(true), 100);
      }
    } catch (e) {
      console.warn('[UnifiedSafetyCheckChat] load error:', e?.message);
      if (!silent) {
        Alert.alert('Error', 'Could not load local safety check history.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }

    // Background sync for responder SOS (own SOS is filtered out).
    if (syncRemoteSos) {
      syncOpenSosAlertsIntoChat().catch((syncErr) => {
        console.warn(
          '[UnifiedSafetyCheckChat] SOS sync error:',
          syncErr?.message,
        );
      });
    }
  }, [clearScrollTimers, scrollToLatest]);

  useFocusEffect(
    useCallback(() => {
      stickToBottomRef.current = true;
      load({ silent: false, syncRemoteSos: true });
      const unsub = subscribeIncidentsChanged(() => {
        stickToBottomRef.current = true;
        // Silent refresh keeps SOS typing / reply bubbles mounted.
        load({ silent: true, syncRemoteSos: false });
      });
      return () => {
        unsub();
        clearScrollTimers();
        Object.values(sosTypingTimersRef.current).forEach(clearTimeout);
        sosTypingTimersRef.current = {};
      };
    }, [load, clearScrollTimers]),
  );

  useEffect(() => {
    if (loading || incidents.length === 0) return;
    stickAndScroll(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, incidents]);

  // When replies / comments / SOS accepts update, keep pinned to bottom.
  useEffect(() => {
    if (loading || incidents.length === 0) return;
    if (!stickToBottomRef.current) return;
    clearScrollTimers();
    scrollToLatest(true);
  }, [
    entriesByInc,
    sosEntriesByInc,
    sosTypingId,
    loading,
    incidents.length,
    clearScrollTimers,
    scrollToLatest,
  ]);

  const persistEntries = async (incId, entries) => {
    try {
      await updateIncidentTimeline(incId, responseEntriesToTimeline(entries));
    } catch (e) {
      console.warn('[UnifiedSafetyCheckChat] persist error:', e?.message);
    }
  };

  const setEntriesFor = (incId, updater, { persist = true } = {}) => {
    setEntriesByInc((prev) => {
      const current = prev[incId] || [];
      const next = typeof updater === 'function' ? updater(current) : updater;
      if (persist) {
        persistEntries(incId, next);
      }
      return { ...prev, [incId]: next };
    });
  };

  const setSosEntriesFor = (incId, updater) => {
    setSosEntriesByInc((prev) => {
      const current = prev[incId] || [];
      const next = typeof updater === 'function' ? updater(current) : updater;
      return { ...prev, [incId]: next };
    });
  };

  const onRespond = async (incident, responseOption, opt) => {
    const incId = incident.incId;
    if (respondingByIncRef.current[incId]) return;
    const userAadObjId = resolveUserId();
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

    respondingByIncRef.current[incId] = true;

    // Show reply + typing immediately; submit in background
    setEntriesFor(incId, (prev) => [...prev, optimisticEntry]);
    stickAndScroll(true);

    try {
      await submitSafetyCheckResponse({
        incId,
        teamId: incident.teamId,
        userAadObjId,
        responseOption,
      });
    } catch (err) {
      setEntriesFor(incId, (prev) => prev.filter((e) => e.id !== entryId));
      Alert.alert('Could not submit', err?.message || 'Please try again.');
    } finally {
      delete respondingByIncRef.current[incId];
    }
  };

  const onAcceptSos = async (incident) => {
    const incId = incident?.incId;
    const requestAssistanceid =
      incident?.requestAssistanceid || incident?.sosRequestId;
    if (!incId || !requestAssistanceid) {
      Alert.alert('Unable to accept', 'Missing SOS request id.');
      return;
    }
    if (acceptingSosRef.current[incId]) return;

    const entryId = createTimelineItemId();
    const at = new Date().toISOString();
    const userName =
      incident?.userName || incident?.requesterName || 'Someone';

    acceptingSosRef.current[incId] = true;
    setAcceptingSosId(incId);
    setSosEntriesFor(incId, (prev) => [
      ...prev,
      {
        id: entryId,
        kind: 'pending',
        title: '',
        detailText: '',
        acknowledgment: null,
        at,
        justAdded: true,
      },
    ]);
    setSosTypingId(entryId);
    stickAndScroll(true);

    try {
      const config = getEffectiveConfig();
      const result = await acceptSosAssistance({
        requestAssistanceid,
        adminId: incident?.adminId || config.userId,
      });

      let finalized;
      if (result.alreadyAcceptedByOther) {
        finalized = {
          id: entryId,
          kind: 'taken_by_other',
          title: 'Someone else has already responded to this SOS.',
          detailText: `Another responder is handling the request from ${userName}.`,
          acknowledgment: null,
          otherResponderName: 'Another responder',
          at,
        };
      } else if (result.alreadyAcceptedBySelf) {
        const ack = result.acknowledgment || null;
        finalized = {
          id: entryId,
          kind: 'already_self',
          title:
            ack?.title ||
            result.message ||
            'You are already the first responder for this SOS.',
          detailText: '',
          acknowledgment: ack,
          at,
        };
      } else if (result.success) {
        const ack = result.acknowledgment || null;
        finalized = {
          id: entryId,
          kind: 'accepted',
          title: ack?.title || 'You are now the first responder.',
          detailText:
            ack?.detailText ||
            `${userName} and the following emergency contacts have been notified.`,
          acknowledgment: ack,
          at,
        };
      } else {
        setSosEntriesFor(incId, (prev) =>
          prev.filter((r) => r.id !== entryId),
        );
        setSosTypingId(null);
        Alert.alert(
          'Accept failed',
          result.message || 'Failed to accept SOS. Please try again.',
        );
        return;
      }

      setSosEntriesFor(incId, (prev) =>
        prev.map((r) => (r.id === entryId ? finalized : r)),
      );
      await appendSosResponse(requestAssistanceid, finalized);

      if (sosTypingTimersRef.current[entryId]) {
        clearTimeout(sosTypingTimersRef.current[entryId]);
      }
      sosTypingTimersRef.current[entryId] = setTimeout(() => {
        setSosTypingId((cur) => (cur === entryId ? null : cur));
        delete sosTypingTimersRef.current[entryId];
        stickAndScroll(true);
      }, SOS_TYPING_MS);
    } catch (err) {
      setSosEntriesFor(incId, (prev) => prev.filter((r) => r.id !== entryId));
      setSosTypingId(null);
      Alert.alert('Accept failed', err?.message || 'Please try again.');
    } finally {
      delete acceptingSosRef.current[incId];
      setAcceptingSosId(null);
    }
  };

  const onUpdateEntry = (incId, entryId, patch, persist = false) => {
    setEntriesFor(
      incId,
      (prev) => prev.map((e) => (e.id === entryId ? { ...e, ...patch } : e)),
      { persist },
    );
  };

  const onSendComment = async (incident, entry) => {
    const trimmed = (entry.comment || '').trim();
    if (!trimmed || entry.sendingComment || entry.commentSent) return;
    const userAadObjId = resolveUserId();
    const incId = incident.incId;
    if (!userAadObjId) {
      Alert.alert('Error', 'Unable to send comment.');
      return;
    }

    const startedAt = Date.now();
    onUpdateEntry(incId, entry.id, { sendingComment: true }, false);
    stickAndScroll(true);
    try {
      await submitSafetyCheckComment({
        incId,
        userAadObjId,
        comment: trimmed,
      });

      const elapsed = Date.now() - startedAt;
      const remaining = Math.max(0, COMMENT_TYPING_MS - elapsed);
      if (remaining) {
        await new Promise((r) => setTimeout(r, remaining));
      }

      onUpdateEntry(
        incId,
        entry.id,
        {
          sendingComment: false,
          commentSent: true,
          sentComment: trimmed,
          comment: '',
          commentAt: new Date().toISOString(),
        },
        true,
      );
    } catch (err) {
      onUpdateEntry(incId, entry.id, { sendingComment: false }, false);
      Alert.alert('Could not send', err?.message || 'Please try again.');
    }
  };

  // Flatten into a real chat timeline: cards keep received time;
  // SC/SOS replies sort by their own timestamp → bottom-right when new.
  const chatItems = useMemo(() => {
    const items = [];
    (incidents || []).forEach((incident) => {
      const isSos =
        String(incident?.kind || incident?.type || '').toUpperCase() === 'SOS';
      const receivedMs = incident?.receivedAt
        ? Date.parse(incident.receivedAt)
        : 0;
      const receivedSort = Number.isFinite(receivedMs) ? receivedMs : 0;

      if (isSos) {
        // Never render Accept card for the requester's own SOS.
        if (isOwnSosAlert(incident)) return;
        items.push({
          key: `sos-card-${incident.incId}`,
          sortAt: receivedSort,
          type: 'sos_card',
          incident,
        });
        const sosEntries = sosEntriesByInc[incident.incId] || [];
        sosEntries.forEach((entry, index) => {
          const atMs = entry?.at ? Date.parse(entry.at) : NaN;
          items.push({
            key: `sos-resp-${entry.id || `${incident.incId}-${index}`}`,
            sortAt: Number.isFinite(atMs) ? atMs : Date.now(),
            type: 'sos_response',
            incident,
            entry,
          });
        });
        return;
      }

      items.push({
        key: `sc-card-${incident.incId}`,
        sortAt: receivedSort,
        type: 'sc_card',
        incident,
      });

      const entries = entriesByInc[incident.incId] || [];
      entries.forEach((entry, index) => {
        const atMs = entry?.at ? Date.parse(entry.at) : NaN;
        items.push({
          key: `sc-resp-${entry.id || `${incident.incId}-${index}`}`,
          sortAt: Number.isFinite(atMs) ? atMs : Date.now(),
          type: 'sc_response',
          incident,
          entry,
        });
      });
    });

    return items.sort((a, b) => {
      if (a.sortAt !== b.sortAt) return a.sortAt - b.sortAt;
      return String(a.key).localeCompare(String(b.key));
    });
  }, [incidents, entriesByInc, sosEntriesByInc]);

  return (
    <View style={[styles.container, { paddingTop: insets.top + 8 }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F5F5F5" />

      {showBack ? (
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <View style={styles.backPlaceholder} />
        </View>
      ) : null}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#6264A7" />
        </View>
      ) : incidents.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.emptyTitle}>No messages yet</Text>
          <Text style={styles.emptyBody}>
            When you receive a Safety Check or SOS alert, it will appear here
            as a chat message.
          </Text>
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.chatScroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={() => {
            stickToBottomRef.current = false;
          }}
          onContentSizeChange={() => {
            if (!loading && incidents.length > 0 && stickToBottomRef.current) {
              scrollRef.current?.scrollToEnd?.({ animated: true });
            }
          }}
        >
          {chatItems.map((item) => {
            if (item.type === 'sos_card') {
              return (
                <SosChatBubble
                  key={item.key}
                  incident={item.incident}
                  showIncidentCard
                  responses={[]}
                  accepting={acceptingSosId === item.incident.incId}
                  onAccept={() => onAcceptSos(item.incident)}
                />
              );
            }

            if (item.type === 'sos_response') {
              return (
                <SosChatBubble
                  key={item.key}
                  incident={item.incident}
                  showIncidentCard={false}
                  responses={[item.entry]}
                  typingId={sosTypingId}
                />
              );
            }

            if (item.type === 'sc_card') {
              return (
                <SafetyCheckChatBubble
                  key={item.key}
                  incident={item.incident}
                  responseEntries={[]}
                  showIncidentCard
                  submitting={false}
                  submittingOption={null}
                  preferredLanguageId={preferredLanguageId}
                  onRespond={(opt, optObj) =>
                    onRespond(item.incident, opt, optObj)
                  }
                  onUpdateEntry={(entryId, patch) =>
                    onUpdateEntry(item.incident.incId, entryId, patch, false)
                  }
                  onSendComment={(entry) => onSendComment(item.incident, entry)}
                />
              );
            }

            // sc_response — sits at reply time (bottom when newly sent)
            return (
              <SafetyCheckChatBubble
                key={item.key}
                incident={item.incident}
                responseEntries={[item.entry]}
                showIncidentCard={false}
                submitting={false}
                submittingOption={null}
                preferredLanguageId={preferredLanguageId}
                onRespond={(opt, optObj) =>
                  onRespond(item.incident, opt, optObj)
                }
                onUpdateEntry={(entryId, patch) =>
                  onUpdateEntry(item.incident.incId, entryId, patch, false)
                }
                onSendComment={(entry) => onSendComment(item.incident, entry)}
              />
            );
          })}
        </ScrollView>
      )}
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E1DFDD',
    backgroundColor: '#FFFFFF',
  },
  backText: {
    color: '#6264A7',
    fontSize: 16,
    fontWeight: '600',
    width: 56,
  },
  backPlaceholder: {
    width: 56,
  },
  topTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#252424',
  },
  chatScroll: {
    flex: 1,
    backgroundColor: '#F5F5F5',
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 16,
    paddingBottom: 96,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#252424',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 22,
    color: '#605E5C',
    textAlign: 'center',
  },
});

export default UnifiedSafetyCheckChatScreen;
