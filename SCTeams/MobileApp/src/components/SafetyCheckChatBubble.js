import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import SafetyCheckBotAvatar from './SafetyCheckBotAvatar';
import SafetyCheckIncidentCardGroup from './SafetyCheckIncidentCardGroup';
import TypingIndicator from './TypingIndicator';
import {
  resolveSafetyCheckUiStrings,
  getPreferredLanguageId,
  getPreferredLanguageIdSync,
  localizeResponseOptionLabel,
} from '../utils/safetyCheckUiStrings';

const APP_NAME = 'Safety Check';
const TYPING_MS = 1400;

/**
 * Chat thread matching desktop Companion:
 * Bot card → user reply (right) → typing dots → thank-you message → comments message.
 *
 * showIncidentCard: when false, only response/follow-up messages render (used so
 * replies can sit at the bottom of the unified chat by timestamp).
 */
export default function SafetyCheckChatBubble({
  incident,
  responseEntries = [],
  submitting = false,
  submittingOption = null,
  onRespond,
  onUpdateEntry,
  onSendComment,
  preferredLanguageId = null,
  showIncidentCard = true,
}) {
  const creatorLabel = incident?.createdByName || 'your admin';
  const receivedLabel = formatReceivedAt(incident?.receivedAt);
  const [resolvedPreferredLanguageId, setResolvedPreferredLanguageId] =
    useState(
      () =>
        preferredLanguageId ||
        getPreferredLanguageIdSync() ||
        incident?.languageId ||
        incident?.card?.languageId ||
        null,
    );

  useEffect(() => {
    if (preferredLanguageId) {
      setResolvedPreferredLanguageId(preferredLanguageId);
      return;
    }
    let cancelled = false;
    getPreferredLanguageId().then((id) => {
      if (cancelled) return;
      setResolvedPreferredLanguageId(
        id ||
          incident?.languageId ||
          incident?.card?.languageId ||
          null,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [
    preferredLanguageId,
    incident?.languageId,
    incident?.card?.languageId,
  ]);

  const activeLanguageId =
    resolvedPreferredLanguageId ||
    incident?.languageId ||
    incident?.card?.languageId ||
    null;

  const uiStrings = useMemo(
    () =>
      resolveSafetyCheckUiStrings(
        incident?.card,
        creatorLabel,
        activeLanguageId,
      ),
    [incident?.card, creatorLabel, activeLanguageId],
  );
  const [typingIds, setTypingIds] = useState(() => new Set());
  const seenIdsRef = useRef(new Set());
  const typingTimersRef = useRef([]);

  const optionLabelById = useMemo(() => {
    const map = new Map();
    const opts = incident?.card?.responseOptions;
    const cardLang = incident?.card?.languageId || incident?.languageId;
    if (Array.isArray(opts)) {
      opts.forEach((o) => {
        const localized = localizeResponseOptionLabel(
          o,
          activeLanguageId,
          cardLang,
        );
        if (o?.id != null) map.set(String(o.id), localized);
        if (o?.option) map.set(String(o.option).toLowerCase(), localized);
      });
    }
    map.set(
      '1',
      localizeResponseOptionLabel(
        { id: 1, option: 'I am safe' },
        activeLanguageId,
        cardLang,
      ),
    );
    map.set(
      '2',
      localizeResponseOptionLabel(
        { id: 2, option: 'I need assistance' },
        activeLanguageId,
        cardLang,
      ),
    );
    map.set('i am safe', map.get('1'));
    map.set('i need assistance', map.get('2'));
    return map;
  }, [incident?.card, incident?.languageId, activeLanguageId]);

  const resolveLabel = (entry) => {
    if (entry?.responseLabel) {
      // Re-localize known default replies when preferred language changed.
      const localized = localizeResponseOptionLabel(
        {
          id: entry.responseOption,
          option: entry.responseLabel,
        },
        activeLanguageId,
        incident?.card?.languageId || incident?.languageId,
      );
      return localized || entry.responseLabel;
    }
    const raw = entry?.responseOption;
    if (raw == null) return 'Response';
    const key = String(raw);
    return (
      optionLabelById.get(key) ||
      optionLabelById.get(key.toLowerCase()) ||
      key
    );
  };

  // Fresh replies: show typing, then reveal bot follow-up.
  // Timers must survive responseEntries refreshes (persist → store notify → silent reload).
  // Clearing them on each entries change left typingIds stuck forever.
  useEffect(() => {
    (responseEntries || []).forEach((entry) => {
      if (!entry?.id || seenIdsRef.current.has(entry.id)) return;
      seenIdsRef.current.add(entry.id);
      const fresh =
        entry.justAdded === true ||
        (entry.at && Date.now() - Date.parse(entry.at) < 4000);
      if (!fresh) return;
      setTypingIds((prev) => {
        const next = new Set(prev);
        next.add(entry.id);
        return next;
      });
      const timer = setTimeout(() => {
        setTypingIds((prev) => {
          const next = new Set(prev);
          next.delete(entry.id);
          return next;
        });
      }, TYPING_MS);
      typingTimersRef.current.push(timer);
    });
  }, [responseEntries]);

  useEffect(() => {
    return () => {
      typingTimersRef.current.forEach(clearTimeout);
      typingTimersRef.current = [];
    };
  }, []);

  const messages = useMemo(() => {
    const list = [];
    if (showIncidentCard) {
      list.push({
        key: `inc-${incident.incId}`,
        kind: 'incident',
        timeLabel: receivedLabel,
        side: 'bot',
      });
    }

    (responseEntries || []).forEach((entry) => {
      list.push({
        key: `user-${entry.id}`,
        kind: 'user_reply',
        entry,
        label: resolveLabel(entry),
        timeLabel: formatReceivedAt(entry.at) || receivedLabel,
        side: 'user',
      });

      if (typingIds.has(entry.id)) {
        list.push({
          key: `typing-${entry.id}`,
          kind: 'typing',
          side: 'bot',
        });
      } else {
        const replyTime =
          formatReceivedAt(entry.at) ||
          receivedLabel ||
          formatReceivedAt(new Date().toISOString());
        const commentTime =
          formatReceivedAt(entry.commentAt) ||
          formatReceivedAt(new Date().toISOString()) ||
          replyTime;
        // Thank-you is its own chat message (with time next to Safety Check)
        list.push({
          key: `thanks-${entry.id}`,
          kind: 'bot_thanks',
          entry,
          timeLabel: replyTime,
          side: 'bot',
        });

        if (!entry.sendingComment && !entry.commentSent) {
          // Show the compose card until the user sends a comment.
          list.push({
            key: `comments-${entry.id}`,
            kind: 'bot_comment_compose',
            entry,
            timeLabel: replyTime,
            side: 'bot',
          });
        }

        if (entry.sendingComment || entry.commentSent) {
          list.push({
            key: `user-comment-${entry.id}`,
            kind: 'user_comment',
            entry,
            label: entry.sentComment || entry.comment || '',
            timeLabel: commentTime,
            side: 'user',
          });
        }

        if (entry.sendingComment) {
          list.push({
            key: `comment-typing-${entry.id}`,
            kind: 'typing',
            side: 'bot',
          });
        } else if (entry.commentSent) {
          list.push({
            key: `comment-sent-${entry.id}`,
            kind: 'bot_comment_sent',
            entry,
            timeLabel: commentTime,
            side: 'bot',
          });
        }
      }
    });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    incident.incId,
    receivedLabel,
    responseEntries,
    typingIds,
    optionLabelById,
    showIncidentCard,
  ]);

  return (
    <View style={styles.thread}>
      {messages.map((msg) => {
        if (msg.kind === 'user_reply' || msg.kind === 'user_comment') {
          return (
            <UserReplyBubble
              key={msg.key}
              label={msg.label}
              timeLabel={msg.timeLabel}
            />
          );
        }

        if (msg.kind === 'typing') {
          return <TypingRow key={msg.key} />;
        }

        return (
          <BotMessageRow
            key={msg.key}
            botLabel={APP_NAME}
            timeLabel={msg.timeLabel}
            bubbleStyle={
              msg.kind === 'bot_thanks' ? styles.bubbleThanks : null
            }
          >
            {msg.kind === 'incident' ? (
              <SafetyCheckIncidentCardGroup
                createdByName={incident.createdByName}
                incTitle={incident.incTitle}
                incTypeId={incident.incTypeId}
                messageBody={incident.body || ''}
                card={incident.card}
                responseEntries={[]}
                submitting={submitting}
                submittingOption={submittingOption}
                onRespond={onRespond}
                onUpdateEntry={onUpdateEntry}
                onSendComment={onSendComment}
                languageId={activeLanguageId}
                chatEmbedded
              />
            ) : null}

            {msg.kind === 'bot_thanks' ? (
              <View style={styles.thankYouBanner}>
                <Text style={styles.thankYouBannerText}>
                  {uiStrings.thankYouText}
                </Text>
              </View>
            ) : null}

            {msg.kind === 'bot_comment_compose' ? (
              <View style={styles.pad}>
                <Text style={styles.commentsLabel}>
                  {uiStrings.additionalCommentsLabel}
                </Text>
                <TextInput
                  style={styles.commentInput}
                  multiline
                  value={msg.entry.comment}
                  onChangeText={(text) =>
                    onUpdateEntry?.(msg.entry.id, { comment: text })
                  }
                  editable={!msg.entry.sendingComment}
                  textAlignVertical="top"
                />
                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    (!msg.entry.comment?.trim() ||
                      msg.entry.sendingComment) &&
                      styles.sendBtnDisabled,
                  ]}
                  onPress={() => onSendComment?.(msg.entry)}
                  disabled={
                    !msg.entry.comment?.trim() || msg.entry.sendingComment
                  }
                  activeOpacity={0.85}
                >
                  {msg.entry.sendingComment ? (
                    <ActivityIndicator color="#1A1A1A" />
                  ) : (
                    <Text style={styles.sendBtnText}>{uiStrings.sendLabel}</Text>
                  )}
                </TouchableOpacity>
              </View>
            ) : null}

            {msg.kind === 'bot_comment_sent' ? (
              <View style={styles.pad}>
                <Text style={styles.bodyText}>
                  <Text style={styles.checkMark}>✓ </Text>
                  {uiStrings.commentSentIntro}
                </Text>
                {msg.entry.sentComment ? (
                  <Text style={styles.commentRecap}>
                    <Text style={styles.commentRecapLabel}>
                      {uiStrings.additionalCommentsLabel}:{' '}
                    </Text>
                    {msg.entry.sentComment}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </BotMessageRow>
        );
      })}
    </View>
  );
}

function UserReplyBubble({ label, timeLabel }) {
  return (
    <View style={styles.userRow}>
      {timeLabel ? <Text style={styles.userTime}>{timeLabel}</Text> : null}
      <View style={styles.userBubble}>
        <Text style={styles.userBubbleText}>{label}</Text>
      </View>
    </View>
  );
}

function TypingRow() {
  return (
    <View style={styles.typingRow}>
      <SafetyCheckBotAvatar size={28} />
      <View style={styles.typingDotsWrap}>
        <TypingIndicator color="#6264A7" />
      </View>
    </View>
  );
}

function BotMessageRow({ botLabel, timeLabel, children, bubbleStyle }) {
  return (
    <View style={styles.row}>
      <View style={styles.avatarCol}>
        <SafetyCheckBotAvatar size={40} />
      </View>
      <View style={styles.bubbleCol}>
        <View style={styles.metaRow}>
          <Text style={styles.botName}>{botLabel}</Text>
          {timeLabel ? <Text style={styles.timeText}>{timeLabel}</Text> : null}
        </View>
        <View style={[styles.bubble, bubbleStyle]}>{children}</View>
      </View>
    </View>
  );
}

function formatReceivedAt(iso) {
  if (!iso) return '';
  const d = typeof iso === 'string' || typeof iso === 'number' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const styles = StyleSheet.create({
  thread: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
    paddingRight: 8,
  },
  avatarCol: {
    marginRight: 8,
    width: 40,
  },
  bubbleCol: {
    flex: 1,
    minWidth: 0,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
    gap: 8,
  },
  botName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#252424',
  },
  timeText: {
    fontSize: 12,
    color: '#8A8886',
  },
  bubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E1DFDD',
    overflow: 'hidden',
  },
  bubbleThanks: {
    backgroundColor: '#DEECF9',
    borderColor: '#C7E0F4',
  },
  thankYouBanner: {
    backgroundColor: 'transparent',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  userRow: {
    alignItems: 'flex-end',
    marginBottom: 14,
    paddingLeft: 48,
  },
  userTime: {
    fontSize: 12,
    color: '#8A8886',
    marginBottom: 4,
    marginRight: 4,
  },
  userBubble: {
    backgroundColor: '#E8EAF6',
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: '90%',
  },
  userBubbleText: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 21,
    color: '#252424',
    includeFontPadding: false,
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingLeft: 0,
    gap: 10,
  },
  typingDotsWrap: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E1DFDD',
  },
  thankYouBannerText: {
    fontSize: 16,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  pad: {
    padding: 14,
  },
  bodyText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  mention: {
    color: '#6264A7',
    fontWeight: '600',
  },
  checkMark: {
    color: '#107C10',
    fontWeight: '700',
  },
  commentsLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#252424',
    marginBottom: 10,
  },
  commentInput: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: '#8A8886',
    borderRadius: 4,
    padding: 12,
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    backgroundColor: '#FFFFFF',
    marginBottom: 12,
  },
  sendBtn: {
    alignSelf: 'flex-start',
    minWidth: 72,
    minHeight: 36,
    paddingHorizontal: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#8A8886',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  sendBtnText: {
    color: '#252424',
    fontSize: 14,
    fontWeight: '600',
  },
  commentRecap: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
  },
  commentRecapLabel: {
    fontWeight: '700',
    color: '#252424',
  },
});
