/**
 * Teams-style SOS messages in the shared Chat tab.
 * Card and accept threads are rendered separately so the parent can sort
 * replies to the bottom of the chat by timestamp (same as Safety Checks).
 */
import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Linking,
  Share,
} from 'react-native';
import SafetyCheckBotAvatar from './SafetyCheckBotAvatar';
import TypingIndicator from './TypingIndicator';
import { createTimelineItemId } from '../services/activeIncidentsStore';

const APP_NAME = 'Safety Check';
export const SOS_TYPING_MS = 1400;

export function formatSosReceivedAt(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function seedSosResponsesFromIncident(incident) {
  const stored = Array.isArray(incident?.sosResponses)
    ? incident.sosResponses
    : [];
  if (stored.length > 0) return stored;

  const status = String(incident?.sosStatus || '').toLowerCase();
  if (status !== 'accepted' && status !== 'taken_by_other') return [];

  const ack = incident?.acknowledgment || null;
  const userName = incident?.userName || incident?.requesterName || 'Someone';
  const at =
    incident?.acceptedAt ||
    incident?.updatedAt ||
    new Date().toISOString();

  if (status === 'taken_by_other') {
    return [
      {
        id: createTimelineItemId(),
        kind: 'taken_by_other',
        title: 'Someone else has already responded to this SOS.',
        detailText: `Another responder is handling the request from ${userName}.`,
        acknowledgment: null,
        at,
      },
    ];
  }

  return [
    {
      id: createTimelineItemId(),
      kind: 'accepted',
      title: ack?.title || 'You are now the first responder.',
      detailText:
        ack?.detailText || `${userName} has been notified.`,
      acknowledgment: ack,
      at,
    },
  ];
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
      <SafetyCheckBotAvatar size={32} />
      <View style={styles.typingDotsWrap}>
        <TypingIndicator color="#6264A7" />
      </View>
    </View>
  );
}

function openUrl(url) {
  if (!url) return;
  Linking.openURL(url).catch(() => {});
}

/**
 * Collect names that should render bold in the ack body
 * (requester + emergency contacts), matching Teams Adaptive Card.
 */
function collectNamesToBold(detail, ack, fallbackUserName) {
  const names = [];
  const push = (n) => {
    const s = n != null ? String(n).trim() : '';
    if (s) names.push(s);
  };
  push(ack?.requesterName);
  push(fallbackUserName);
  if (Array.isArray(ack?.otherNotifiedNames)) {
    ack.otherNotifiedNames.forEach(push);
  }

  // Fallback: parse "Name and the following emergency contacts have been notified: A, B, and C."
  const text = String(detail || '');
  const multi = text.match(
    /^(.+?)\s+and the following emergency contacts have been notified:\s*(.+?)\.?$/i,
  );
  if (multi) {
    push(multi[1]);
    String(multi[2])
      .split(/,|\band\b/i)
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach(push);
  } else {
    const single = text.match(/^(.+?)\s+has been notified\.?$/i);
    if (single) push(single[1]);
  }

  // Longest first so "Neha Pingale" wins over "Neha"
  return [...new Set(names)].sort((a, b) => b.length - a.length);
}

function DetailWithBoldNames({ detail, namesToBold }) {
  if (!detail) return null;
  if (!namesToBold?.length) {
    return <Text style={styles.ackBody}>{detail}</Text>;
  }
  const escaped = namesToBold.map((n) =>
    n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  const re = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = String(detail).split(re);
  const nameSet = new Set(namesToBold);
  return (
    <Text style={styles.ackBody}>
      {parts.map((part, i) =>
        nameSet.has(part) ? (
          <Text key={`n-${i}`} style={styles.ackNameBold}>
            {part}
          </Text>
        ) : (
          <Text key={`t-${i}`}>{part}</Text>
        ),
      )}
    </Text>
  );
}

function AckCard({ userName, response, showActions }) {
  const ack = response?.acknowledgment || null;
  const timeLabel = formatSosReceivedAt(response?.at);
  const title =
    response?.title ||
    ack?.title ||
    'You are now the first responder.';
  const detail = response?.detailText || ack?.detailText || '';
  const namesToBold = collectNamesToBold(detail, ack, userName);

  return (
    <View style={styles.row}>
      <SafetyCheckBotAvatar />
      <View style={styles.column}>
        <View style={styles.metaRow}>
          <Text style={styles.appName}>{APP_NAME}</Text>
          {!!timeLabel && <Text style={styles.time}>{timeLabel}</Text>}
        </View>
        <View style={styles.card}>
          <Text style={styles.ackTitle}>{title}</Text>
          {!!detail && (
            <DetailWithBoldNames detail={detail} namesToBold={namesToBold} />
          )}
          {showActions ? (
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => openUrl(ack?.chatUrl)}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>
                  {ack?.chatButtonLabel || `Chat with ${userName}`}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => openUrl(ack?.callUrl)}
                activeOpacity={0.85}
              >
                <Text style={styles.secondaryBtnText}>
                  {ack?.callButtonLabel || `Call ${userName}`}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/**
 * @param {object} props
 * @param {boolean} [props.showIncidentCard=true] — render the SOS request card
 * @param {Array} [props.responses=[]] — accept threads to render (one or many)
 * @param {string|null} [props.typingId] — response id currently showing typing
 * @param {boolean} [props.accepting]
 * @param {function} [props.onAccept] — Accept button handler (card only)
 */
export default function SosChatBubble({
  incident,
  showIncidentCard = true,
  responses = [],
  typingId = null,
  accepting = false,
  onAccept,
}) {
  const userName =
    incident?.userName || incident?.requesterName || 'Someone';
  const location = String(incident?.location || '').trim();
  const comment = String(incident?.comment || '').trim();
  const receivedLabel = formatSosReceivedAt(incident?.receivedAt);

  const handleCopyComment = useCallback(async () => {
    if (!comment) return;
    try {
      await Share.share({ message: comment });
    } catch (e) {
      console.warn('[SosChatBubble] share failed:', e?.message);
    }
  }, [comment]);

  const visibleResponses = (responses || []).filter(
    (r) => !!r && (r.kind !== 'pending' || typingId === r.id),
  );

  return (
    <View style={styles.thread}>
      {showIncidentCard ? (
        <View style={styles.row}>
          <SafetyCheckBotAvatar />
          <View style={styles.column}>
            <View style={styles.metaRow}>
              <Text style={styles.appName}>{APP_NAME}</Text>
              {!!receivedLabel && (
                <Text style={styles.time}>{receivedLabel}</Text>
              )}
            </View>
            <View style={styles.card}>
              <Text style={styles.headline}>
                <Text style={styles.name}>{userName}</Text>
                {' needs assistance.'}
              </Text>

              {(comment || location) ? (
                <View style={styles.detailsBox}>
                  {!!comment && (
                    <View style={styles.commentRow}>
                      <Text style={styles.commentText} numberOfLines={4}>
                        {comment}
                      </Text>
                      <TouchableOpacity
                        onPress={handleCopyComment}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Text style={styles.copyIcon}>⧉</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {!!location && (
                    <View
                      style={[
                        styles.locationRow,
                        comment ? styles.locationBorder : null,
                      ]}
                    >
                      <Text style={styles.pin}>📍</Text>
                      <Text style={styles.locationText}>{location}</Text>
                    </View>
                  )}
                </View>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.acceptBtn,
                  accepting && styles.acceptBtnDisabled,
                ]}
                onPress={onAccept}
                disabled={accepting || !onAccept}
                activeOpacity={0.85}
              >
                <Text style={styles.acceptBtnText}>Accept and respond</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}

      {visibleResponses.map((response) => {
        const isTyping = typingId === response.id;
        const showAck = !isTyping && response.kind !== 'pending';
        const showActions = response.kind === 'accepted';
        return (
          <View key={response.id}>
            <UserReplyBubble
              label="Accept and respond"
              timeLabel={formatSosReceivedAt(response.at)}
            />
            {isTyping ? <TypingRow /> : null}
            {showAck ? (
              <AckCard
                userName={userName}
                response={response}
                showActions={showActions}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  thread: {
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  column: {
    flex: 1,
    marginLeft: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  appName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#252424',
    marginRight: 8,
  },
  time: {
    fontSize: 11,
    color: '#605E5C',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E1DFDD',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  headline: {
    fontSize: 16,
    color: '#252424',
    lineHeight: 22,
    marginBottom: 12,
  },
  name: {
    fontWeight: '700',
    color: '#5B5FC7',
  },
  detailsBox: {
    borderWidth: 1,
    borderColor: '#E1DFDD',
    backgroundColor: '#F5F5F5',
    borderRadius: 6,
    marginBottom: 14,
    overflow: 'hidden',
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  commentText: {
    flex: 1,
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
    marginRight: 8,
  },
  copyIcon: {
    fontSize: 16,
    color: '#6B7280',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  locationBorder: {
    borderTopWidth: 1,
    borderTopColor: '#E1DFDD',
  },
  pin: {
    fontSize: 14,
    marginRight: 6,
  },
  locationText: {
    flex: 1,
    fontSize: 14,
    color: '#252424',
    fontWeight: '500',
  },
  acceptBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C8C6C4',
    borderRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minWidth: 140,
    alignItems: 'center',
  },
  acceptBtnDisabled: {
    opacity: 0.6,
  },
  acceptBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#252424',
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
  },
  typingDotsWrap: {
    marginLeft: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E1DFDD',
  },
  ackTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#252424',
    marginBottom: 8,
  },
  ackBody: {
    fontSize: 14,
    color: '#374151',
    lineHeight: 20,
    marginBottom: 12,
  },
  ackNameBold: {
    fontSize: 14,
    color: '#252424',
    fontWeight: '700',
    lineHeight: 20,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  primaryBtn: {
    backgroundColor: '#5B5FC7',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginRight: 8,
    marginBottom: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#5B5FC7',
    borderRadius: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
  },
  secondaryBtnText: {
    color: '#5B5FC7',
    fontSize: 13,
    fontWeight: '600',
  },
});
