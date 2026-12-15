import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
  Keyboard,
  KeyboardAvoidingView,
  Image,
  Alert,
  Linking,
  Share,
} from 'react-native';
import TypingIndicator from '../components/TypingIndicator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addCommentToAssistance, requestSosAssistance, requestSosAssistanceViaSocket, acceptSosAssistance, formatEmergencyContactNames } from '../services/sosApi';
import { useSocket } from '../context/SocketContext';
import { getEffectiveConfig } from '../services/sessionService';
import {
  SOS_LAST_UPDATE_KEY,
  SOS_UPDATE_TYPES,
  subscribeToSosUpdates,
} from '../services/sosUpdateBus';

/** Show typing briefly, then confirm with local contacts — do not wait on slow Step 1 / socket ack. */
const SOS_OPTIMISTIC_TYPING_MS = 900;

const formatTime = (inputDate = new Date()) => {
  const now =
    inputDate instanceof Date ? inputDate : new Date(inputDate);
  const h = now.getHours();
  const min = now.getMinutes();
  const ampm = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
};

/**
 * Format timestamp similar to Teams format
 * Converts ISO timestamp to readable format
 */
const formatTeamsLike = (timestamp) => {
  if (!timestamp) return '';
  try {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;

    // Format as MM/dd/yyyy hh:mm AM/PM
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const y = date.getFullYear();
    const h = date.getHours();
    const min = String(date.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${m}/${d}/${y} ${h12}:${min} ${ampm}`;
  } catch (e) {
    console.log('[ChatScreen] formatTeamsLike - Error:', e);
    return '';
  }
};

/**
 * Wait for socket to connect, with timeout.
 * @param {object} socket - Socket.IO client
 * @param {number} ms - Max wait in milliseconds
 * @returns {Promise<boolean>} true if connected, false if timeout
 */
const waitForSocketConnected = (socket, ms = 2000) =>
  new Promise((resolve) => {
    if (socket?.connected) {
      resolve(true);
      return;
    }
    const onConnect = () => {
      socket.off('connect', onConnect);
      resolve(true);
    };
    socket.on('connect', onConnect);
    setTimeout(() => {
      socket.off('connect', onConnect);
      resolve(socket?.connected ?? false);
    }, ms);
  });

const ChatScreen = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const contactNamesParam = route?.params?.contactNames;
  const contactNameParam = route?.params?.contactName;
  const paramSentToNamesString = route?.params?.sentToNamesString;
  const contactNames =
    Array.isArray(contactNamesParam) && contactNamesParam.length > 0
      ? contactNamesParam
      : contactNameParam
      ? [contactNameParam]
      : ['your emergency contact'];
  const viewerRole = route?.params?.viewerRole || 'requester';
  const requesterName = route?.params?.requesterName;
  const otherNotifiedNames = route?.params?.otherNotifiedNames;
  const paramSosRequestId = route?.params?.sosRequestId ?? route?.params?.requestAssistanceid;
  const sendingSos = route?.params?.sendingSos === true;
  const incomingLocation = route?.params?.location || '';
  const incomingComment = route?.params?.comment || '';
  const incomingAdminId = route?.params?.adminId || '';
  const isResponderView =
    viewerRole === 'responder' ||
    viewerRole === 'first_responder' ||
    viewerRole === 'other_contact';

  // Viewer role can be refined from realtime payloads (respond_to_assistance) so the first-responder bubble
  // renders the correct branch even if navigation params were missing/incorrect.
  const [viewerRoleState, setViewerRoleState] = useState(viewerRole);

  const [resolvedSosRequestId, setResolvedSosRequestId] = useState(null);
  const [resolvedSentToNames, setResolvedSentToNames] = useState(null);
  const [sendingSosError, setSendingSosError] = useState(null);
  // Leave typing without waiting for network; real sosRequestId still arrives in background.
  const [sosConfirmVisible, setSosConfirmVisible] = useState(
    () => paramSosRequestId != null,
  );
  const [acceptingSos, setAcceptingSos] = useState(false);
  const [acceptError, setAcceptError] = useState(null);
  const [incomingAccepted, setIncomingAccepted] = useState(
    viewerRole === 'first_responder',
  );

  // When opened with sosRequestId in params (e.g. back stack), use params only. Otherwise use resolved state from in-chat SOS flow.
  const sosRequestId = paramSosRequestId ?? resolvedSosRequestId;
  const sentToNamesString =
    paramSentToNamesString ?? resolvedSentToNames ?? null;

  console.log('[ChatScreen] route params', {
    paramSentToNamesString,
    contactNames,
    viewerRole,
    requesterName,
    otherNotifiedNames,
    paramSosRequestId,
    sendingSos,
    sosRequestId,
    sentToNamesString,
    incomingLocation,
    incomingComment,
  });
  const screenStartMsRef = useRef(Date.now());
  const nextUserMessageOrderRef = useRef(1);
  const nextAckMessageOrderRef = useRef(2000);
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [userMessages, setUserMessages] = useState(() =>
    isResponderView
      ? []
      : [
          {
            id: 'initial-assistance',
            text: 'I need assistance',
            time: formatTime(),
            createdAtMs: screenStartMsRef.current,
            order: 0,
          },
        ],
  );
  const [commentAcks, setCommentAcks] = useState([]);
  const [firstResponderInfo, setFirstResponderInfo] = useState(null);
  const [requesterNameState, setRequesterNameState] = useState(
    requesterName || null,
  );
  const [otherNotifiedNamesState, setOtherNotifiedNamesState] = useState([]);
  const [acceptAck, setAcceptAck] = useState(null);
  const { socketRef } = useSocket();
  const firstResponderFoundRef = useRef(false);
  const pendingSosUpdateRef = useRef(null);
  const sosRequestIdRef = useRef(null);
  const [safetyMessageTimestamp, setSafetyMessageTimestamp] = useState(
    screenStartMsRef.current + 1
  );
  const safetyStatus =
    viewerRole === 'requester'
      ? sendingSos && !sosConfirmVisible && !sendingSosError
        ? 'sending'
        : sendingSosError
        ? 'error'
        : sosConfirmVisible || sosRequestId != null
        ? 'sent'
        : 'none'
      : 'none';
  const prevSafetyStatusRef = useRef(safetyStatus);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [hasCommentBeenSent, setHasCommentBeenSent] = useState(false);
  const scrollViewRef = useRef(null);

  const handleCopyComment = useCallback(async () => {
    const text = String(incomingComment || '').trim();
    if (!text) return;
    try {
      await Share.share({ message: text });
    } catch (e) {
      console.warn('[ChatScreen] copy/share comment failed:', e?.message);
    }
  }, [incomingComment]);

  const handleAcceptSos = useCallback(async () => {
    if (acceptingSos || incomingAccepted) return;
    if (!sosRequestId) {
      Alert.alert('Unable to accept', 'Missing SOS request id.');
      return;
    }
    setAcceptingSos(true);
    setAcceptError(null);
    try {
      const config = getEffectiveConfig();
      const adminId = incomingAdminId || config.userId;
      const result = await acceptSosAssistance({
        requestAssistanceid: sosRequestId,
        adminId,
      });
      if (result.alreadyAcceptedByOther) {
        setIncomingAccepted(true);
        setViewerRoleState('other_contact');
        setFirstResponderInfo({
          firstResponder: 'Another responder',
          respondedAt: new Date().toISOString(),
          receivedAtMs: Date.now(),
        });
        setAcceptError(result.message || 'Someone else has already responded.');
        Alert.alert(
          'SOS already accepted',
          result.message || 'Someone else has already responded to this SOS.',
        );
        return;
      }
      if (result.success || result.alreadyAcceptedBySelf) {
        setIncomingAccepted(true);
        setViewerRoleState('first_responder');
        setAcceptAck(result.acknowledgment || null);
        const ackName =
          result.acknowledgment?.requesterName ||
          requesterNameState ||
          requesterName ||
          'the requester';
        setRequesterNameState(ackName);
        const officerName = config.userName || 'You';
        setFirstResponderInfo({
          firstResponder: officerName,
          respondedAt: new Date().toISOString(),
          receivedAtMs: Date.now(),
        });
        if (Array.isArray(result.acknowledgment?.otherNotifiedNames)) {
          setOtherNotifiedNamesState(result.acknowledgment.otherNotifiedNames);
        }
        return;
      }
      setAcceptError(result.message || 'Failed to accept SOS');
      Alert.alert('Accept failed', result.message || 'Failed to accept SOS');
    } catch (err) {
      console.warn('[ChatScreen] handleAcceptSos error:', err?.message);
      setAcceptError(err?.message || 'Failed to accept SOS');
      Alert.alert('Accept failed', err?.message || 'Failed to accept SOS');
    } finally {
      setAcceptingSos(false);
    }
  }, [
    acceptingSos,
    incomingAccepted,
    sosRequestId,
    incomingAdminId,
    requesterNameState,
    requesterName,
  ]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const h = e?.endCoordinates?.height;
      setKeyboardHeight(typeof h === 'number' && h > 0 ? h : 0);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const handleSendAdditionalDetails = useCallback(async () => {
    const trimmedDetails = additionalDetails.trim();
    if (!trimmedDetails || hasCommentBeenSent) return;

    setHasCommentBeenSent(true);
    setUserMessages((prevMessages) => [
      ...prevMessages,
      {
        id: `comment-${Date.now()}-${prevMessages.length}`,
        text: trimmedDetails,
        time: formatTime(),
        createdAtMs: Date.now(),
        order: nextUserMessageOrderRef.current++,
      },
    ]);
    setAdditionalDetails('');

    if (!sosRequestId) {
      Alert.alert(
        'Comment not synced',
        'Your comment is shown in chat, but it could not be synced because no assistance request ID is available yet.'
      );
      return;
    }

    try {
      await addCommentToAssistance({
        assistId: sosRequestId,
        comment: trimmedDetails,
      });
      setCommentAcks((prevAcks) => [
        ...prevAcks,
        {
          id: `comment-ack-${Date.now()}-${prevAcks.length}`,
          text: "Got it! I've shared your details with the team",
          createdAtMs: Date.now(),
          order: nextAckMessageOrderRef.current++,
        },
      ]);
    } catch (err) {
      console.warn('[ChatScreen] addCommentToAssistance failed:', err?.message);
      Alert.alert(
        'Comment sync failed',
        'Your comment was added to chat, but syncing to server failed. Please try again.'
      );
    }
  }, [additionalDetails, hasCommentBeenSent, sosRequestId]);

  useEffect(() => {
    if (prevSafetyStatusRef.current !== safetyStatus) {
      prevSafetyStatusRef.current = safetyStatus;
      if (safetyStatus !== 'none') {
        setSafetyMessageTimestamp(Date.now());
      }
    }
  }, [safetyStatus]);

  useEffect(() => {
    sosRequestIdRef.current = sosRequestId ?? null;
  }, [sosRequestId]);

  const applyFirstResponderAssigned = useCallback((payload) => {
    try {
      if (!payload) return;

      // Allow a few possible field names depending on source (Socket.IO vs FCM vs HTTP API)
      const payloadRequestId =
        payload.sosRequestId ??
        payload.requestAssistance ??
        payload.request_assistance ??
        payload.requestAssistanceid ??
        payload.id;

      const currentSosRequestId = sosRequestIdRef.current;

      // If we already know our requestId, ignore events for other requests.
      if (currentSosRequestId != null && payloadRequestId != null) {
        if (String(payloadRequestId) !== String(currentSosRequestId)) {
          console.log('[ChatScreen] applyFirstResponderAssigned – ignored (requestId mismatch)', {
            payloadRequestId,
            currentSosRequestId,
          });
          return;
        }
      }

        const clickedByName =
          payload.clickedBy &&
          typeof payload.clickedBy === 'object' &&
          payload.clickedBy.name
            ? payload.clickedBy.name
            : typeof payload.clickedBy === 'string'
              ? payload.clickedBy
              : null;
        const firstResponderName =
          payload.firstResponderName ??
          payload.first_responder ??
          payload.firstResponder ??
          payload.firstResponderValue ??
          clickedByName;
        const respondedAt =
          payload.respondedAt ?? payload.responded_at ?? payload.respondedAtValue;

        if (!firstResponderName) return;

        if (payload.requesterName) {
          setRequesterNameState(payload.requesterName);
        }

        // If backend sends a list, prefer it. If it sends a string, try to parse JSON then fall back to splitting.
        if (Array.isArray(payload.otherNotifiedNames)) {
          setOtherNotifiedNamesState(payload.otherNotifiedNames);
        } else if (typeof payload.otherNotifiedNames === 'string') {
          try {
            const parsed = JSON.parse(payload.otherNotifiedNames);
            if (Array.isArray(parsed)) {
              setOtherNotifiedNamesState(parsed);
            }
          } catch (_) {
            const parts = payload.otherNotifiedNames
              .split(',')
              .map((p) => p.trim())
              .filter(Boolean);
            if (parts.length > 0) setOtherNotifiedNamesState(parts);
          }
        } else {
          const sentToNamesRaw = payload.sentToNames ?? payload.sent_to_names;
          if (typeof sentToNamesRaw === 'string' && sentToNamesRaw.trim()) {
            const raw = sentToNamesRaw;
            let parts = [];
            if (raw.includes(',')) {
              parts = raw.split(',').map((p) => p.trim());
            } else if (raw.toLowerCase().includes(' and ')) {
              parts = raw.split(/ and /i).map((p) => p.trim());
            } else {
              parts = [raw.trim()];
            }
            const cleaned = parts
              .map((p) => (p.toLowerCase().startsWith('and ') ? p.slice(4) : p))
              .map((p) => p.trim())
              .filter(Boolean);
            const others = cleaned.filter((name) => name !== firstResponderName);
            if (others.length > 0) {
              setOtherNotifiedNamesState(others);
            }
          }
        }

      setFirstResponderInfo({
        firstResponder: firstResponderName,
        respondedAt,
        receivedAtMs: Date.now(),
      });
      firstResponderFoundRef.current = true;
    } catch (e) {
      console.warn('[ChatScreen] applyFirstResponderAssigned error:', e?.message);
    }
  }, []);

  // Socket.IO: use pre-connected socket from SocketContext (connects when user logs in).
  // Only add Chat-specific listeners; do not disconnect on unmount (SocketContext owns lifecycle).
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) {
      if (__DEV__) {
        console.log('[ChatScreen] No socket from context (SOS will use HTTP fallback)');
      }
      return;
    }
    if (__DEV__) {
      console.log('[ChatScreen] Using pre-connected socket from context, adding respond_to_assistance listener');
    }

    const onRespondToAssistance = (payload) => {
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch (_) {
          console.warn('[ChatScreen] Socket – respond_to_assistance payload parse failed');
          return;
        }
      }
      if (__DEV__) {
        console.log('[ChatScreen] Socket event received: respond_to_assistance');
      }
      const mappedRequestId =
        payload?.requestAssistanceId ??
        payload?.requestAssistanceid ??
        payload?.requestAssistance ??
        payload?.id;
      console.log('[ChatScreen] Socket – respond_to_assistance', {
        requestAssistanceId: mappedRequestId,
        clickedBy: payload?.clickedBy,
        firstResponderName: payload?.firstResponderName,
        respondedAt: payload?.respondedAt,
      });
      try {
        console.log('[ChatScreen] Socket – engine transport (on event):', socket?.io?.engine?.transport?.name);
      } catch (_) {}

      try {
        const cfg = getEffectiveConfig();
        const normalizeId = (v) =>
          typeof v === 'string' ? v.trim().toLowerCase() : null;
        const myId = normalizeId(cfg.userId);

        const requesterKeys = [
          'userAadObjId',
          'user_aadobject_id',
          'requesterAadObjId',
          'requester_aadobject_id',
          'requesterId',
          'requestedByAadObjId',
          'requested_by_aadobject_id',
        ];
        const responderKeys = [
          'clickedByAadObjId',
          'clicked_by_aadobject_id',
          'firstResponderAadObjId',
          'first_responder_aadobject_id',
          'responderAadObjId',
          'responderId',
          'adminAadObjId',
          'admin_aadobject_id',
        ];

        const matchedRequesterKey =
          myId &&
          requesterKeys.find((k) => normalizeId(payload?.[k]) === myId);
        const matchedResponderKey =
          myId &&
          responderKeys.find((k) => normalizeId(payload?.[k]) === myId);
        const clickedByResponderMatch =
          myId &&
          payload?.clickedBy &&
          typeof payload.clickedBy === 'object' &&
          normalizeId(payload.clickedBy.aadObjectId) === myId;

        let computedRole = null;
        if (clickedByResponderMatch || matchedResponderKey) {
          computedRole = 'first_responder';
        } else if (matchedRequesterKey) {
          computedRole = 'requester';
        } else if (myId) {
          computedRole = 'other_contact';
        }

        if (computedRole) {
          setViewerRoleState(computedRole);
          console.log('[ChatScreen] viewerRoleState computed from websocket payload', {
            computedRole,
            matchedResponderKey,
            matchedRequesterKey,
            myUserId: cfg.userId,
          });
        } else {
          console.log('[ChatScreen] viewerRoleState unchanged (no id match / no userId)', {
            myUserId: cfg.userId,
            availableRequesterKeys: requesterKeys.filter((k) => payload?.[k] != null),
            availableResponderKeys: responderKeys.filter((k) => payload?.[k] != null),
          });
        }
      } catch (e) {
        console.warn('[ChatScreen] viewerRoleState compute error:', e?.message);
      }
      const resolvedFirstResponderName =
        payload?.clickedBy &&
        typeof payload.clickedBy === 'object' &&
        payload.clickedBy.name
          ? payload.clickedBy.name
          : payload?.firstResponderName ??
            (typeof payload?.clickedBy === 'string' ? payload.clickedBy : null);

      applyFirstResponderAssigned({
        type: SOS_UPDATE_TYPES.FIRST_RESPONDER_ASSIGNED,
        sosRequestId: mappedRequestId,
        firstResponderName: resolvedFirstResponderName,
        respondedAt: payload?.respondedAt,
        requesterName: payload?.requesterName,
        otherNotifiedNames: payload?.otherNotifiedNames,
        sent_to_names: payload?.sent_to_names,
        userAadObjId: payload?.userAadObjId ?? payload?.user_aadobject_id,
        requesterAadObjId:
          payload?.requesterAadObjId ?? payload?.requester_aadobject_id,
        clickedByAadObjId:
          payload?.clickedByAadObjId ??
          payload?.clicked_by_aadobject_id ??
          (payload?.clickedBy &&
          typeof payload.clickedBy === 'object'
            ? payload.clickedBy.aadObjectId
            : null),
        firstResponderAadObjId:
          payload?.firstResponderAadObjId ?? payload?.first_responder_aadobject_id,
        responderAadObjId:
          payload?.responderAadObjId ?? payload?.responderId,
        adminAadObjId: payload?.adminAadObjId ?? payload?.admin_aadobject_id,
      });
    };

    socket.on('respond_to_assistance', onRespondToAssistance);

    return () => {
      socket.off('respond_to_assistance', onRespondToAssistance);
      // Do NOT disconnect - SocketContext owns the socket lifecycle
    };
  }, [applyFirstResponderAssigned]);

  // Run SOS in background when opened with sendingSos and no sosRequestId in params (backward compat: if params have sosRequestId, we never run this)
  useEffect(() => {
    if (!sendingSos || paramSosRequestId != null || resolvedSosRequestId != null || sendingSosError != null) {
      return;
    }
    let cancelled = false;
    const sosStartMs = Date.now();
    const config = getEffectiveConfig();
    const localSentToNames = formatEmergencyContactNames(config?.adminlist);

    // Do not hold typing dots on slow socket/HTTP — confirm from local contacts ASAP.
    const optimisticTimer = setTimeout(() => {
      if (cancelled) return;
      console.log(
        '[ChatScreen] sendingSos - optimistic confirm after',
        Date.now() - sosStartMs,
        'ms',
      );
      setResolvedSentToNames((prev) => prev ?? localSentToNames);
      setSosConfirmVisible(true);
    }, SOS_OPTIMISTIC_TYPING_MS);

    (async () => {
      try {
        console.log('[ChatScreen] sendingSos - SOS effect started at', new Date().toISOString(), '(elapsed 0ms)');
        const socket = socketRef.current;
        let result = null;
        const hasAdminlist = Array.isArray(config?.adminlist) && config.adminlist.length > 0;

        if (socket && hasAdminlist) {
          console.log('[ChatScreen] sendingSos - Socket exists, connected:', socket.connected, '; waiting up to 500ms for connection...');
          const t0 = Date.now();
          const connected = await waitForSocketConnected(socket, 500);
          if (cancelled) return;
          console.log('[ChatScreen] sendingSos - Wait done in', Date.now() - t0, 'ms, connected:', connected);
          if (connected) {
            console.log('[ChatScreen] sendingSos - Trying WebSocket path...');
            const t1 = Date.now();
            result = await requestSosAssistanceViaSocket(socket);
            if (cancelled) return;
            console.log('[ChatScreen] sendingSos - WebSocket completed in', Date.now() - t1, 'ms, success:', result?.success);
            if (result.success) {
              console.log('[ChatScreen] sendingSos - Using WebSocket (fast path). Total elapsed:', Date.now() - sosStartMs, 'ms');
              clearTimeout(optimisticTimer);
              setResolvedSosRequestId(result.sosRequestId);
              setResolvedSentToNames(
                result.sentToNames ?? localSentToNames ?? null,
              );
              setSosConfirmVisible(true);
              return;
            }
            console.log('[ChatScreen] sendingSos - WebSocket failed, falling back to HTTP. Reason:', result?.error);
          } else {
            console.log('[ChatScreen] sendingSos - Socket not connected in time, falling back to HTTP');
          }
        } else {
          if (!socket) {
            console.log('[ChatScreen] sendingSos - No socket, using HTTP');
          } else {
            console.log('[ChatScreen] sendingSos - adminlist empty (WebSocket requires it), using HTTP');
          }
        }

        console.log('[ChatScreen] sendingSos - Using HTTP (elapsed so far:', Date.now() - sosStartMs, 'ms)');
        const t2 = Date.now();
        result = await requestSosAssistance();
        if (cancelled) return;
        console.log('[ChatScreen] sendingSos - HTTP completed in', Date.now() - t2, 'ms. Total elapsed:', Date.now() - sosStartMs, 'ms');
        if (result.success) {
          console.log('[ChatScreen] sendingSos - Success', { sosRequestId: result.sosRequestId, sentToNames: result.sentToNames });
          clearTimeout(optimisticTimer);
          setResolvedSosRequestId(result.sosRequestId);
          setResolvedSentToNames(
            result.sentToNames ?? localSentToNames ?? null,
          );
          setSosConfirmVisible(true);
        } else {
          throw new Error(result.error || 'SOS request failed');
        }
      } catch (err) {
        if (cancelled) return;
        console.error('[ChatScreen] sendingSos - Error after', Date.now() - sosStartMs, 'ms:', err?.message, err);
        clearTimeout(optimisticTimer);
        setSosConfirmVisible(false);
        setSendingSosError(err?.message || 'Failed to send SOS request');
        Alert.alert('Error', err?.message || 'Failed to send SOS request');
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(optimisticTimer);
    };
  }, [sendingSos, paramSosRequestId, resolvedSosRequestId, sendingSosError]);

  // Subscribe to in-app SOS updates (emitted by FCM foreground handler, etc.).
  useEffect(() => {
    const unsubscribe = subscribeToSosUpdates((update) => {
      if (!update) return;
      if (
        update.type &&
        update.type !== SOS_UPDATE_TYPES.FIRST_RESPONDER_ASSIGNED
      ) {
        return;
      }

      if (!sosRequestId) {
        pendingSosUpdateRef.current = update;
        return;
      }

      const updateRequestId =
        update.sosRequestId ?? update.requestAssistance ?? update.id;
      if (updateRequestId != null && String(updateRequestId) !== String(sosRequestId)) {
        return;
      }
      applyFirstResponderAssigned(update);
    });

    return unsubscribe;
  }, [sosRequestId, applyFirstResponderAssigned]);

  // If an update arrived before we had a sosRequestId, apply it once the id is available.
  useEffect(() => {
    if (!sosRequestId) return;
    const pending = pendingSosUpdateRef.current;
    if (!pending) return;
    pendingSosUpdateRef.current = null;
    applyFirstResponderAssigned(pending);
  }, [sosRequestId, applyFirstResponderAssigned]);

  // Consume last persisted SOS update when screen focuses (e.g. background FCM handler stored it).
  useEffect(() => {
    const onFocus = async () => {
      try {
        if (!sosRequestId) return;
        const raw = await AsyncStorage.getItem(SOS_LAST_UPDATE_KEY);
        if (!raw) return;
        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch (_) {
          return;
        }
        if (!parsed) return;
        if (
          parsed.type &&
          parsed.type !== SOS_UPDATE_TYPES.FIRST_RESPONDER_ASSIGNED
        ) {
          return;
        }
        const parsedRequestId =
          parsed.sosRequestId ?? parsed.requestAssistance ?? parsed.id;
        if (parsedRequestId != null && String(parsedRequestId) !== String(sosRequestId)) {
          return;
        }
        applyFirstResponderAssigned(parsed);
        await AsyncStorage.removeItem(SOS_LAST_UPDATE_KEY);
      } catch (e) {
        console.warn('[ChatScreen] focus consume SOS update error:', e?.message);
      }
    };

    const unsub = navigation?.addListener?.('focus', onFocus);
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [navigation, sosRequestId, applyFirstResponderAssigned]);

  // Helper function to render first responder message (variant by viewer role)
  const renderFirstResponderMessage = () => {
    if (!firstResponderInfo || !firstResponderInfo.firstResponder) return null;

    const firstResponderName = firstResponderInfo.firstResponder;
    const respondedAt = firstResponderInfo.respondedAt;
    const requesterDisplay =
      requesterNameState || requesterName || 'the requester';
    const otherNotifiedList =
      (Array.isArray(otherNotifiedNamesState) &&
        otherNotifiedNamesState.length > 0 &&
        otherNotifiedNamesState) ||
      (Array.isArray(otherNotifiedNames) && otherNotifiedNames.length > 0
        ? otherNotifiedNames
        : ['other emergency contacts']);

    console.log('[ChatScreen] renderFirstResponderMessage - inputs', {
      viewerRoleState,
      firstResponderName,
      requesterDisplay,
      otherNotifiedList,
    });

    const bubbleContent = () => {
      if (viewerRoleState === 'requester') {
        console.log(
          '[ChatScreen] bubbleContent - requester branch (first responder message)'
        );
        return (
          <Text style={styles.safetyMessageText}>
            <Text style={styles.contactNameBold}>{firstResponderName}</Text>{' '}
            is your first responder and is handling your SOS.
          </Text>
        );
      }
      if (viewerRoleState === 'first_responder') {
        console.log(
          '[ChatScreen] bubbleContent - first_responder branch (first responder message)'
        );
        const otherPart =
          otherNotifiedList.length === 1 ? (
            <Text style={styles.contactNameBold}>{otherNotifiedList[0]}</Text>
          ) : (
            otherNotifiedList.map((name, index) => (
              <React.Fragment key={name}>
                <Text style={styles.contactNameBold}>{name}</Text>
                {index < otherNotifiedList.length - 1 ? ', ' : ''}
              </React.Fragment>
            ))
          );
        return (
          <>
            <Text style={styles.safetyMessageText}>
              {acceptAck?.title || 'You are now the first responder.'}{' '}
              {acceptAck?.detailText ? (
                <Text>{acceptAck.detailText}</Text>
              ) : (
                <>
                  <Text style={styles.contactNameBold}>{requesterDisplay}</Text> and
                  the following emergency contacts have been notified: {otherPart}.
                </>
              )}
            </Text>
            <View style={styles.actionButtonsRow}>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => {
                  const url = acceptAck?.chatUrl;
                  if (url) Linking.openURL(url).catch(() => {});
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.actionButtonText}>
                  {acceptAck?.chatButtonLabel || `Chat with ${requesterDisplay}`}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.actionButtonSecondary]}
                onPress={() => {
                  const url = acceptAck?.callUrl;
                  if (url) Linking.openURL(url).catch(() => {});
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.actionButtonTextSecondary}>
                  {acceptAck?.callButtonLabel || `Call ${requesterDisplay}`}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        );
      }
      if (viewerRoleState === 'other_contact') {
        console.log(
          '[ChatScreen] bubbleContent - other_contact branch (first responder message)'
        );
        return (
          <Text style={styles.safetyMessageText}>
            <Text style={styles.contactNameBold}>{firstResponderName}</Text> is
            the first responder for the SOS request from{' '}
            <Text style={styles.contactNameBold}>{requesterDisplay}</Text>.
          </Text>
        );
      }
      console.log(
        '[ChatScreen] bubbleContent - no matching viewerRole branch, returning null'
      );
      return null;
    };

    return (
      <View key="first-responder" style={styles.messageRowLeft}>
        <Image
          source={require('../../assets/logo.png')}
          style={styles.safetyAvatar}
          resizeMode="contain"
        />
        <View style={styles.safetyMessageBubble}>
          <View style={styles.safetyMessageHeader}>
            <Text style={styles.safetySender}>Safety Check</Text>
            <Text style={styles.safetyMessageTime}>
              {respondedAt
                ? formatTeamsLike(respondedAt)
                : formatTime(new Date(firstResponderInfo.receivedAtMs ?? Date.now()))}
            </Text>
          </View>
          {bubbleContent()}
        </View>
      </View>
    );
  };

  const chatTimeline = useMemo(() => {
    const items = userMessages.map((message) => ({
      id: message.id,
      kind: 'user',
      timestamp: message.createdAtMs,
      order: message.order,
      message,
    }));

    commentAcks.forEach((ack) => {
      items.push({
        id: ack.id,
        kind: 'comment_ack',
        timestamp: ack.createdAtMs,
        order: ack.order,
        ack,
      });
    });

    if (safetyStatus !== 'none') {
      items.push({
        id: `safety-${safetyStatus}`,
        kind: 'safety',
        variant: safetyStatus,
        timestamp: safetyMessageTimestamp,
        order: 1000,
      });
    }

    // Incoming SOS card for safety officers (Teams Adaptive Card parity)
    if (
      (viewerRoleState === 'responder' ||
        (isResponderView && !incomingAccepted && !firstResponderInfo)) &&
      sosRequestId
    ) {
      items.push({
        id: 'incoming-sos-card',
        kind: 'incoming_sos',
        timestamp: screenStartMsRef.current,
        order: 500,
      });
    }

    if (firstResponderInfo?.firstResponder) {
      const respondedAtMs = firstResponderInfo.respondedAt
        ? Date.parse(firstResponderInfo.respondedAt)
        : NaN;
      items.push({
        id: 'first-responder',
        kind: 'first_responder',
        timestamp: Number.isFinite(respondedAtMs)
          ? respondedAtMs
          : firstResponderInfo.receivedAtMs ?? Date.now(),
        order: 1001,
      });
    }

    items.sort((a, b) => {
      if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
      return a.order - b.order;
    });

    return items;
  }, [
    commentAcks,
    firstResponderInfo,
    safetyMessageTimestamp,
    safetyStatus,
    userMessages,
    viewerRoleState,
    isResponderView,
    incomingAccepted,
    sosRequestId,
  ]);

  const renderIncomingSosCard = () => {
    const displayName =
      requesterNameState || requesterName || 'Someone';
    const commentText = String(incomingComment || '').trim();
    const locationText = String(incomingLocation || '').trim();

    return (
      <View key="incoming-sos-card" style={styles.messageRowLeft}>
        <Image
          source={require('../../assets/logo.png')}
          style={styles.safetyAvatar}
          resizeMode="contain"
        />
        <View style={styles.incomingSosCard}>
          <Text style={styles.incomingSosHeadline}>
            <Text style={styles.incomingSosName}>{displayName}</Text>
            {' needs assistance.'}
          </Text>

          {(commentText || locationText) ? (
            <View style={styles.incomingSosDetailsBox}>
              {!!commentText && (
                <View style={styles.incomingSosCommentRow}>
                  <Text style={styles.incomingSosCommentText} numberOfLines={4}>
                    {commentText}
                  </Text>
                  <TouchableOpacity
                    onPress={handleCopyComment}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityLabel="Copy comment"
                  >
                    <Text style={styles.incomingSosCopyIcon}>⧉</Text>
                  </TouchableOpacity>
                </View>
              )}
              {!!locationText && (
                <View
                  style={[
                    styles.incomingSosLocationRow,
                    commentText ? styles.incomingSosLocationBorder : null,
                  ]}
                >
                  <Text style={styles.incomingSosPin}>📍</Text>
                  <Text style={styles.incomingSosLocationText}>{locationText}</Text>
                </View>
              )}
            </View>
          ) : null}

          {!!acceptError && (
            <Text style={styles.incomingSosErrorText}>{acceptError}</Text>
          )}

          <TouchableOpacity
            style={[
              styles.acceptRespondButton,
              (acceptingSos || incomingAccepted) && styles.acceptRespondButtonDisabled,
            ]}
            onPress={handleAcceptSos}
            disabled={acceptingSos || incomingAccepted}
            activeOpacity={0.8}
          >
            <Text style={styles.acceptRespondButtonText}>
              {acceptingSos ? 'Accepting…' : 'Accept and respond'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingBottom: keyboardHeight }]}
      behavior={undefined}
    >
      {/* Header with back button */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.backButtonText}>Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chat</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.messagesContainer}
        contentContainerStyle={styles.messagesContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {chatTimeline.map((item) => {
          if (item.kind === 'user') {
            return (
              <View key={item.id} style={styles.messageRowRight}>
                <View style={styles.userMessageBubble}>
                  <Text style={styles.userMessageTime}>{item.message.time}</Text>
                  <Text style={styles.userMessageText}>{item.message.text}</Text>
                </View>
              </View>
            );
          }

          if (item.kind === 'safety') {
            if (item.variant === 'sending') {
              return (
                <View key={item.id} style={styles.messageRowLeft}>
                  <Image
                    source={require('../../assets/logo.png')}
                    style={styles.safetyAvatar}
                    resizeMode="contain"
                  />
                  <View style={styles.safetyMessageBubble}>
                    <View style={styles.safetyMessageHeader}>
                      <Text style={styles.safetySender}>Safety Check</Text>
                    </View>
                    <View style={styles.sendingSosRow}>
                      <Text style={styles.safetyMessageText}></Text>
                      <TypingIndicator color="#DC3545" />
                    </View>
                  </View>
                </View>
              );
            }

            if (item.variant === 'error') {
              return (
                <View key={item.id} style={styles.messageRowLeft}>
                  <Image
                    source={require('../../assets/logo.png')}
                    style={styles.safetyAvatar}
                    resizeMode="contain"
                  />
                  <View style={styles.safetyMessageBubble}>
                    <View style={styles.safetyMessageHeader}>
                      <Text style={styles.safetySender}>Safety Check</Text>
                    </View>
                    <Text
                      style={[styles.safetyMessageText, styles.sendingSosErrorText]}
                    >
                      {sendingSosError}
                    </Text>
                  </View>
                </View>
              );
            }

            return (
              <View key={item.id} style={styles.messageRowLeft}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={styles.safetyAvatar}
                  resizeMode="contain"
                />
                <View style={styles.safetyMessageBubble}>
                  <View style={styles.safetyMessageHeader}>
                    <Text style={styles.safetySender}>Safety Check</Text>
                    <Text style={styles.safetyMessageTime}>
                      {formatTime(item.timestamp)}
                    </Text>
                  </View>
                  <Text style={styles.safetyMessageText}>
                    Your request for assistance has been sent to{' '}
                    {sentToNamesString ? (
                      <Text style={styles.contactNameBold}>{sentToNamesString}</Text>
                    ) : contactNames.length === 1 ? (
                      <Text style={styles.contactNameBold}>{contactNames[0]}</Text>
                    ) : contactNames.length === 2 ? (
                      <>
                        <Text style={styles.contactNameBold}>{contactNames[0]}</Text>
                        {' and '}
                        <Text style={styles.contactNameBold}>{contactNames[1]}</Text>
                      </>
                    ) : (
                      contactNames.map((name, index) => (
                        <React.Fragment key={name}>
                          <Text style={styles.contactNameBold}>{name}</Text>
                          {index < contactNames.length - 1
                            ? index === contactNames.length - 2
                              ? ', and '
                              : ', '
                            : ''}
                        </React.Fragment>
                      ))
                    )}
                    .
                  </Text>
                  <Text style={styles.safetyMessageText}>
                    If this is an emergency, call your local emergency number.
                    Please do not wait for someone to reach out to you.
                  </Text>
                </View>
              </View>
            );
          }

          if (item.kind === 'comment_ack') {
            return (
              <View key={item.id} style={styles.messageRowLeft}>
                <Image
                  source={require('../../assets/logo.png')}
                  style={styles.safetyAvatar}
                  resizeMode="contain"
                />
                <View style={styles.safetyMessageBubble}>
                  <View style={styles.safetyMessageHeader}>
                    <Text style={styles.safetySender}>Safety Check</Text>
                    <Text style={styles.safetyMessageTime}>
                      {formatTime(item.timestamp)}
                    </Text>
                  </View>
                  <Text style={styles.safetyMessageText}>{item.ack.text}</Text>
                </View>
              </View>
            );
          }

          if (item.kind === 'incoming_sos') {
            return renderIncomingSosCard();
          }

          return renderFirstResponderMessage();
        })}
      </ScrollView>

      {/* Input field — requester only */}
      {!isResponderView ? (
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Type additional details here"
          placeholderTextColor="#9CA3AF"
          value={additionalDetails}
          onChangeText={setAdditionalDetails}
          onFocus={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
          multiline
          maxLength={500}
          editable={!hasCommentBeenSent}
        />
        <TouchableOpacity
          style={[
            styles.sendButton,
            (!additionalDetails.trim() || hasCommentBeenSent) && styles.sendButtonDisabled,
          ]}
          onPress={handleSendAdditionalDetails}
          disabled={!additionalDetails.trim() || hasCommentBeenSent}
          activeOpacity={(!additionalDetails.trim() || hasCommentBeenSent) ? 1 : 0.7}
        >
          <View style={styles.sendIconGlyph}>
            <View style={styles.sendTriangle} />
          </View>
        </TouchableOpacity>
      </View>
      ) : null}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    minHeight: 48,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backButton: {
    padding: 4,
  },
  backButtonText: {
    fontSize: 16,
    color: '#2563EB',
    fontWeight: '500',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  headerSpacer: {
    width: 50,
  },
  messagesContainer: {
    flex: 1,
  },
  messagesContent: {
    padding: 16,
    paddingBottom: 24,
  },
  messageRowRight: {
    alignItems: 'flex-end',
    marginBottom: 16,
  },
  userMessageBubble: {
    backgroundColor: '#2563EB',
    maxWidth: '80%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderTopRightRadius: 4,
  },
  userMessageTime: {
    fontSize: 11,
    color: 'rgba(255,255,255,0.8)',
    marginBottom: 4,
  },
  userMessageText: {
    fontSize: 16,
    color: '#FFFFFF',
  },
  messageRowLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  safetyAvatar: {
    width: 24,
    height: 24,
    marginRight: 8,
    marginTop: 4,
  },
  safetyMessageBubble: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderTopLeftRadius: 4,
  },
  safetyMessageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  safetySender: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginRight: 8,
  },
  safetyMessageTime: {
    fontSize: 11,
    color: '#6B7280',
  },
  safetyMessageText: {
    fontSize: 15,
    color: '#374151',
    lineHeight: 22,
    marginBottom: 4,
  },
  sendingSosRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sendingSosErrorText: {
    color: '#DC3545',
  },
  contactNameBold: {
    fontWeight: '700',
  },
  incomingSosCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  incomingSosHeadline: {
    fontSize: 16,
    color: '#111827',
    lineHeight: 22,
    marginBottom: 12,
  },
  incomingSosName: {
    fontWeight: '700',
    color: '#1D4ED8',
  },
  incomingSosDetailsBox: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    marginBottom: 14,
    overflow: 'hidden',
  },
  incomingSosCommentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  incomingSosCommentText: {
    flex: 1,
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
    marginRight: 8,
  },
  incomingSosCopyIcon: {
    fontSize: 16,
    color: '#6B7280',
    marginTop: 2,
  },
  incomingSosLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  incomingSosLocationBorder: {
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  incomingSosPin: {
    fontSize: 14,
    marginRight: 6,
  },
  incomingSosLocationText: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    fontWeight: '500',
  },
  incomingSosErrorText: {
    fontSize: 13,
    color: '#DC3545',
    marginBottom: 8,
  },
  acceptRespondButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  acceptRespondButtonDisabled: {
    opacity: 0.55,
  },
  acceptRespondButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 12,
  },
  actionButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    marginRight: 8,
    marginBottom: 8,
  },
  actionButtonSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#2563EB',
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  actionButtonTextSecondary: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563EB',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 100,
    backgroundColor: '#F3F4F6',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: '#111827',
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2563EB',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  sendButtonDisabled: {
    backgroundColor: '#9CA3AF',
    opacity: 0.7,
  },
  sendIconGlyph: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendTriangle: {
    width: 0,
    height: 0,
    marginLeft: 2,
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderLeftWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#FFFFFF',
  },
});

export default ChatScreen;
