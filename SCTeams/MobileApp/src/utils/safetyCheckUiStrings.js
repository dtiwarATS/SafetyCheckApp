import AsyncStorage from '@react-native-async-storage/async-storage';
import staticUi from '../locales/safetyCheckStaticUi.json';

export const DEFAULT_LANGUAGE_ID = '10000';
export const SAFETY_CHECK_LANGUAGE_KEY = '@safety_check_language_id';

let preferredLanguageCache = null;

function applyCreator(text, creatorName) {
  return String(text || '')
    .replace(/<\/?at>/gi, '')
    .replace(/<IncidentCreator>/g, creatorName)
    .replace(/\*\*/g, '')
    .replace(/^✔️\s*/u, '')
    .trim();
}

function lookupStatic(key, languageId, fallback) {
  const field = staticUi?.[key];
  if (!field) return fallback;
  const lang =
    languageId != null && languageId !== ''
      ? String(languageId)
      : DEFAULT_LANGUAGE_ID;
  const value = field[lang];
  if (value != null && value !== '') return value;
  const defaultValue = field[DEFAULT_LANGUAGE_ID];
  if (defaultValue != null && defaultValue !== '') return defaultValue;
  return fallback;
}

function defaultThankYou(creatorName) {
  return `Thank you for your response. Your status has been recorded and shared with ${creatorName}`;
}

function defaultCommentSentIntro(creatorName) {
  return `Your message has been sent to ${creatorName}. Someone will be in touch with you as soon as possible`;
}

export function getPreferredLanguageIdSync() {
  return preferredLanguageCache;
}

export async function getPreferredLanguageId() {
  if (preferredLanguageCache != null && preferredLanguageCache !== '') {
    return preferredLanguageCache;
  }
  try {
    const stored = await AsyncStorage.getItem(SAFETY_CHECK_LANGUAGE_KEY);
    if (stored != null && String(stored).trim() !== '') {
      preferredLanguageCache = String(stored).trim();
      return preferredLanguageCache;
    }
  } catch (e) {
    console.warn('[safetyCheckUiStrings] getPreferredLanguageId error:', e?.message);
  }
  return null;
}

export async function setPreferredLanguageId(languageId) {
  const next =
    languageId != null && String(languageId).trim() !== ''
      ? String(languageId).trim()
      : null;
  if (!next) return null;
  preferredLanguageCache = next;
  try {
    await AsyncStorage.setItem(SAFETY_CHECK_LANGUAGE_KEY, next);
  } catch (e) {
    console.warn('[safetyCheckUiStrings] setPreferredLanguageId error:', e?.message);
  }
  return next;
}

/**
 * Resolve localized Safety Check follow-up strings by languageId.
 * Prefer explicit languageId, then preferred language, then card.languageId, then English.
 * Baked card.uiStrings are fallback only when static lookup misses.
 */
export function resolveSafetyCheckUiStrings(
  card,
  creatorName = 'your admin',
  languageId = null,
) {
  const creator = creatorName || 'your admin';
  const resolvedLanguageId =
    (languageId != null && String(languageId).trim() !== ''
      ? String(languageId).trim()
      : null) ||
    preferredLanguageCache ||
    (card?.languageId != null && String(card.languageId).trim() !== ''
      ? String(card.languageId).trim()
      : null) ||
    DEFAULT_LANGUAGE_ID;

  const baked = card?.uiStrings || null;

  const thankYouTemplate = lookupStatic(
    'saferesponsebtntext1',
    resolvedLanguageId,
    baked?.thankYouText || defaultThankYou(creator),
  );
  const commentTemplate = lookupStatic(
    'submitCommentWithMessage',
    resolvedLanguageId,
    baked?.commentSentIntro
      ? `✔️ ${baked.commentSentIntro}`
      : `✔️ ${defaultCommentSentIntro(creator)}`,
  );

  return {
    thankYouText: applyCreator(thankYouTemplate, creator),
    additionalCommentsLabel: lookupStatic(
      'additionalComments',
      resolvedLanguageId,
      baked?.additionalCommentsLabel || 'Additional Comments',
    ),
    sendLabel: lookupStatic(
      'sendButton',
      resolvedLanguageId,
      baked?.sendLabel || 'Send',
    ),
    commentSentIntro: applyCreator(
      String(commentTemplate).split('\n\n')[0],
      creator,
    ),
    languageId: resolvedLanguageId,
  };
}

const DEFAULT_SAFE_LABELS = {
  10000: 'I am safe',
  10001: 'Je suis en sécurité',
  10002: 'I am safe',
  10014: 'Je suis en sécurité',
};

const DEFAULT_ASSIST_LABELS = {
  10000: 'I need assistance',
  10001: "J'ai besoin d'assistance",
  10002: 'I need assistance',
  10014: "J'ai besoin d'assistance",
};

function isDefaultSafeOption(opt) {
  const id = Number(opt?.id);
  const label = String(opt?.option || '').trim();
  return (
    id === 1 ||
    /^i am safe$/i.test(label) ||
    /^je suis en sécurité$/i.test(label)
  );
}

function isDefaultAssistOption(opt) {
  const id = Number(opt?.id);
  const label = String(opt?.option || '').trim();
  return (
    id === 2 ||
    /^i need assistance$/i.test(label) ||
    /^j'ai besoin d'assistance$/i.test(label)
  );
}

/**
 * Re-localize default safe/assist button labels when preferred language differs
 * from the card language. Custom options keep their card label.
 */
export function localizeResponseOptionLabel(
  opt,
  languageId,
  cardLanguageId = null,
) {
  const fallback = String(opt?.option || '').trim() || 'Response';
  const lang =
    languageId != null && String(languageId).trim() !== ''
      ? String(languageId).trim()
      : preferredLanguageCache || DEFAULT_LANGUAGE_ID;
  const cardLang =
    cardLanguageId != null && String(cardLanguageId).trim() !== ''
      ? String(cardLanguageId).trim()
      : null;

  // Same language as card snapshot — keep card text (includes custom + already translated).
  if (cardLang && cardLang === lang && fallback) {
    return fallback;
  }

  if (isDefaultSafeOption(opt)) {
    return (
      lookupStatic('iAmSafe', lang, null) ||
      DEFAULT_SAFE_LABELS[lang] ||
      DEFAULT_SAFE_LABELS[DEFAULT_LANGUAGE_ID] ||
      fallback
    );
  }
  if (isDefaultAssistOption(opt)) {
    return (
      lookupStatic('iNeedAssistance', lang, null) ||
      DEFAULT_ASSIST_LABELS[lang] ||
      DEFAULT_ASSIST_LABELS[DEFAULT_LANGUAGE_ID] ||
      fallback
    );
  }
  return fallback;
}
