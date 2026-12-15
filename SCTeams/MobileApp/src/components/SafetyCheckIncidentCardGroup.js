import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import TypingIndicator from './TypingIndicator';
import {
  resolveSafetyCheckUiStrings,
  localizeResponseOptionLabel,
} from '../utils/safetyCheckUiStrings';

/**
 * One incident card group mirroring Teams SafetyCheckCard layout:
 * Hello → intro → optional title → labeled sections → response options → thank-you timeline.
 */
export default function SafetyCheckIncidentCardGroup({
  createdByName = 'your admin',
  incTitle = '',
  incTypeId = '1',
  messageBody = '',
  card = null,
  responseEntries = [],
  submitting = false,
  submittingOption = null,
  onRespond,
  onUpdateEntry,
  onSendComment,
  hideResponseButtons = false,
  languageId = null,
  /** When true, omit outer card chrome (used inside Teams-style chat bubble). */
  chatEmbedded = false,
}) {
  const creatorLabel = createdByName || 'your admin';
  const typeId = Number(incTypeId) || 1;

  const parsedCard = useMemo(() => {
    if (!card) return null;
    if (typeof card === 'string') {
      try {
        return JSON.parse(card);
      } catch {
        return null;
      }
    }
    return typeof card === 'object' ? card : null;
  }, [card]);

  const activeLanguageId =
    languageId || parsedCard?.languageId || null;

  const hello = parsedCard?.hello || 'Hello!';
  const intro =
    parsedCard?.intro ||
    messageBody ||
    null;
  const sectionTitle = parsedCard?.sectionTitle || '';
  const sections = Array.isArray(parsedCard?.sections)
    ? parsedCard.sections
    : [];
  const responseOptions = Array.isArray(parsedCard?.responseOptions)
    ? parsedCard.responseOptions
        .filter((o) => o?.option)
        .map((o, index) => {
          const parsedId = Number.parseInt(String(o.id), 10);
          const base = {
            ...o,
            // Always guarantee a numeric id (Teams / API response_value)
            id: Number.isFinite(parsedId) && parsedId >= 1 ? parsedId : index + 1,
            option: String(o.option),
          };
          return {
            ...base,
            option: localizeResponseOptionLabel(
              base,
              activeLanguageId,
              parsedCard?.languageId,
            ),
          };
        })
    : [];

  const defaultOptions =
    typeId === 1 || typeId === 2
      ? [
          {
            id: 1,
            option: localizeResponseOptionLabel(
              { id: 1, option: 'I am safe' },
              activeLanguageId,
              parsedCard?.languageId,
            ),
            color: 'rgb(37, 165, 95)',
          },
          {
            id: 2,
            option: localizeResponseOptionLabel(
              { id: 2, option: 'I need assistance' },
              activeLanguageId,
              parsedCard?.languageId,
            ),
            color: 'rgb(209, 52, 56)',
          },
        ]
      : [];

  const options = responseOptions.length > 0 ? responseOptions : defaultOptions;

  const uiStrings = useMemo(
    () =>
      resolveSafetyCheckUiStrings(
        parsedCard,
        creatorLabel,
        activeLanguageId,
      ),
    [parsedCard, creatorLabel, activeLanguageId],
  );

  const showResponseButtons =
    !hideResponseButtons &&
    (parsedCard?.showResponseActions !== false) &&
    options.length > 0 &&
    (typeId === 1 ||
      typeId === 2 ||
      responseOptions.length > 0 ||
      parsedCard?.showResponseActions === true);

  /** Highlight creator name (Teams blue) and incident title (bold) in intro text. */
  const renderTextWithMentions = (text) => {
    if (!text) return null;
    const remaining = String(text);
    const highlights = [];

    const name = creatorLabel?.trim();
    if (name) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(escaped, 'gi');
      let match;
      while ((match = re.exec(remaining)) !== null) {
        highlights.push({
          start: match.index,
          end: match.index + match[0].length,
          value: match[0],
          style: styles.sender,
        });
      }
    }

    const title = String(incTitle || '').trim();
    if (title) {
      const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const titleRe = new RegExp(escapedTitle, 'gi');
      let match;
      while ((match = titleRe.exec(remaining)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        const overlaps = highlights.some((h) => start < h.end && end > h.start);
        if (!overlaps) {
          highlights.push({
            start,
            end,
            value: match[0],
            style: styles.incident,
          });
        }
      }
    }

    if (highlights.length === 0) {
      return <Text style={styles.body}>{text}</Text>;
    }

    highlights.sort((a, b) => a.start - b.start);

    const parts = [];
    let lastIndex = 0;
    let key = 0;
    highlights.forEach((h) => {
      if (h.start < lastIndex) return;
      if (h.start > lastIndex) {
        parts.push(
          <Text key={`t-${key++}`}>{remaining.slice(lastIndex, h.start)}</Text>,
        );
      }
      parts.push(
        <Text key={`h-${key++}`} style={h.style}>
          {h.value}
        </Text>,
      );
      lastIndex = h.end;
    });
    if (lastIndex < remaining.length) {
      parts.push(<Text key={`t-${key++}`}>{remaining.slice(lastIndex)}</Text>);
    }
    return <Text style={styles.body}>{parts}</Text>;
  };

  const renderFallbackBody = () => {
    if (intro) {
      return renderTextWithMentions(intro);
    }
    if (typeId === 2) {
      return (
        <Text style={styles.body}>
          This is a safety alert from{' '}
          <Text style={styles.sender}>{creatorLabel}</Text>
          . We think you may be affected by{' '}
          <Text style={styles.incident}>{incTitle || 'this event'}</Text>.
        </Text>
      );
    }
    if (typeId === 3) {
      return (
        <Text style={styles.body}>
          This is an important bulletin from{' '}
          <Text style={styles.sender}>{creatorLabel}</Text>
        </Text>
      );
    }
    if (typeId === 4) {
      return (
        <Text style={styles.body}>
          This is a travel advisory from{' '}
          <Text style={styles.sender}>{creatorLabel}</Text>
        </Text>
      );
    }
    if (typeId === 5) {
      return (
        <Text style={styles.body}>
          This is a stakeholder notice from{' '}
          <Text style={styles.sender}>{creatorLabel}</Text>
        </Text>
      );
    }
    return (
      <Text style={styles.body}>
        This is a safety check from{' '}
        <Text style={styles.sender}>{creatorLabel}</Text>
        . We think you may be affected by{' '}
        <Text style={styles.incident}>{incTitle || 'this event'}</Text>
        . Mark yourself as safe, or ask for assistance.
      </Text>
    );
  };

  const hasSelectedColor = (opt) => {
    const color = String(opt?.color || '').trim();
    return color.length > 0;
  };

  const isDefaultSafeOption = (opt) =>
    /^i am safe$/i.test(String(opt?.option || '').trim());

  const isDefaultAssistOption = (opt) =>
    /^i need assistance$/i.test(String(opt?.option || '').trim());

  const buttonStyleForOption = (opt) => {
    if (hasSelectedColor(opt)) {
      const color = String(opt.color).trim();
      return { backgroundColor: color, borderColor: color };
    }
    if (isDefaultSafeOption(opt)) {
      return styles.btnSafe;
    }
    if (isDefaultAssistOption(opt)) {
      return styles.btnAssist;
    }
    return styles.btnNeutral;
  };

  const buttonTextStyleForOption = (opt) => {
    if (
      hasSelectedColor(opt) ||
      isDefaultSafeOption(opt) ||
      isDefaultAssistOption(opt)
    ) {
      return [styles.btnText, styles.btnTextLight];
    }
    return styles.btnText;
  };

  const buttonSpinnerColorForOption = (opt) =>
    hasSelectedColor(opt) ||
    isDefaultSafeOption(opt) ||
    isDefaultAssistOption(opt)
      ? '#FFFFFF'
      : '#252424';

  /** Always send numeric option id to trackSafetyCheckResponse (never label text). */
  const respondValue = (opt, index) => {
    const parsedId = Number.parseInt(String(opt?.id), 10);
    if (Number.isFinite(parsedId) && parsedId >= 1) return parsedId;
    return index + 1;
  };

  return (
    <View>
      <View style={chatEmbedded ? styles.cardEmbedded : styles.card}>
        {parsedCard?.isDrill ? (
          <View style={styles.drillBanner}>
            <Text style={styles.drillText}>
              THIS IS A DRILL. Please respond as you would in a real event.
            </Text>
          </View>
        ) : null}

        <Text style={styles.hello}>{hello}</Text>
        <View style={styles.divider} />

        {renderFallbackBody()}

        {sectionTitle ? (
          <Text style={styles.sectionTitle}>{sectionTitle}</Text>
        ) : null}

        {sections.map((section, idx) =>
          section?.text ? (
            <View key={`${section.label || 'sec'}-${idx}`} style={styles.sectionBlock}>
              <Text style={styles.sectionLabel}>{section.label}</Text>
              <Text style={styles.sectionText}>{section.text}</Text>
            </View>
          ) : null,
        )}

        {showResponseButtons ? (
          <View
            style={[
              styles.actions,
              options.length > 2 ? styles.actionsWrap : null,
            ]}
          >
            {options.map((opt, index) => {
              const value = respondValue(opt, index);
              const isBusy =
                submitting &&
                String(submittingOption) === String(value);
              return (
                <TouchableOpacity
                  key={`${opt.id}-${opt.option}-${index}`}
                  style={[
                    styles.btn,
                    options.length > 2 ? styles.btnFlexWrap : null,
                    buttonStyleForOption(opt, index),
                  ]}
                  disabled={submitting}
                  onPress={() => onRespond?.(value, opt)}
                  activeOpacity={0.85}
                >
                  {isBusy ? (
                    <ActivityIndicator
                      color={buttonSpinnerColorForOption(opt)}
                    />
                  ) : (
                    <Text style={buttonTextStyleForOption(opt)}>
                      {opt.option}
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}
      </View>

      {showResponseButtons
        ? responseEntries.map((entry) => (
            <View key={entry.id}>
              <View
                style={
                  chatEmbedded ? styles.thankYouBarEmbedded : styles.thankYouBar
                }
              >
                <Text style={styles.thankYouText}>
                  {uiStrings.thankYouText}
                </Text>
              </View>

              <View
                style={
                  chatEmbedded
                    ? styles.commentsCardEmbedded
                    : styles.commentsCard
                }
              >
                {entry.commentSent ? (
                  <View>
                    <Text style={styles.commentConfirmText}>
                      <Text style={styles.checkMark}>✓ </Text>
                      {uiStrings.commentSentIntro}
                    </Text>
                    <Text style={styles.commentRecap}>
                      <Text style={styles.commentRecapLabel}>
                        {uiStrings.additionalCommentsLabel}:{' '}
                      </Text>
                      {entry.sentComment}
                    </Text>
                  </View>
                ) : (
                  <>
                    <Text style={styles.commentsLabel}>
                      {uiStrings.additionalCommentsLabel}
                    </Text>
                    <TextInput
                      style={styles.commentInput}
                      multiline
                      placeholder=""
                      value={entry.comment}
                      onChangeText={(text) =>
                        onUpdateEntry?.(entry.id, { comment: text })
                      }
                      editable={!entry.sendingComment}
                      textAlignVertical="top"
                    />
                    <TouchableOpacity
                      style={[styles.btn, styles.sendBtn]}
                      onPress={() => onSendComment?.(entry)}
                      disabled={!entry.comment?.trim() || entry.sendingComment}
                      activeOpacity={0.85}
                    >
                      {entry.sendingComment ? (
                        <ActivityIndicator color="#1A1A1A" />
                      ) : (
                        <Text style={styles.btnText}>{uiStrings.sendLabel}</Text>
                      )}
                    </TouchableOpacity>

                    {entry.sendingComment ? (
                      <View style={styles.commentTypingRow}>
                        <TypingIndicator color="#6264A7" />
                      </View>
                    ) : null}
                  </>
                )}
              </View>
            </View>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E1DFDD',
    padding: 20,
  },
  cardEmbedded: {
    backgroundColor: 'transparent',
    padding: 16,
  },
  drillBanner: {
    backgroundColor: '#FFF4CE',
    borderRadius: 4,
    padding: 10,
    marginBottom: 12,
  },
  drillText: {
    color: '#835C00',
    fontWeight: '700',
    fontSize: 13,
  },
  hello: {
    fontSize: 20,
    fontWeight: '700',
    color: '#252424',
    marginBottom: 6,
    lineHeight: 26,
    includeFontPadding: false,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E1DFDD',
    marginBottom: 10,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  sender: {
    color: '#6264A7',
    fontWeight: '600',
  },
  incident: {
    fontWeight: '700',
    color: '#252424',
  },
  sectionTitle: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '600',
    color: '#252424',
  },
  sectionBlock: {
    marginTop: 14,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#252424',
    marginBottom: 4,
  },
  sectionText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 24,
  },
  actionsWrap: {
    flexWrap: 'wrap',
  },
  btn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#8A8886',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  btnFlexWrap: {
    minWidth: '46%',
    flexGrow: 1,
  },
  btnText: {
    color: '#252424',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  btnTextLight: {
    color: '#FFFFFF',
  },
  btnSafe: {
    backgroundColor: 'rgb(37, 165, 95)',
    borderColor: 'rgb(37, 165, 95)',
  },
  btnAssist: {
    backgroundColor: 'rgb(209, 52, 56)',
    borderColor: 'rgb(209, 52, 56)',
  },
  btnNeutral: {
    backgroundColor: '#FFFFFF',
    borderColor: '#C8C6C4',
  },
  thankYouBar: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E1DFDD',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  thankYouBarEmbedded: {
    marginTop: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E1DFDD',
    backgroundColor: '#FFFFFF',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  thankYouText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  creatorName: {
    color: '#6264A7',
    fontWeight: '600',
  },
  commentsCard: {
    marginTop: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E1DFDD',
    padding: 16,
  },
  commentsCardEmbedded: {
    marginTop: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E1DFDD',
    backgroundColor: '#FFFFFF',
    padding: 16,
  },
  commentsLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#252424',
    marginBottom: 10,
  },
  commentInput: {
    minHeight: 100,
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
  commentTypingRow: {
    marginTop: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#E1DFDD',
  },
  sendBtn: {
    alignSelf: 'flex-start',
    flex: 0,
    minWidth: 72,
    paddingHorizontal: 16,
  },
  checkMark: {
    color: '#107C10',
    fontWeight: '700',
  },
  commentConfirmText: {
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  commentRecap: {
    marginTop: 12,
    fontSize: 15,
    lineHeight: 22,
    color: '#252424',
    includeFontPadding: false,
  },
  commentRecapLabel: {
    fontWeight: '700',
    color: '#252424',
  },
});
