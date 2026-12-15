import type { LanguageOption } from "../service/botService";
import { findLanguageOptionById } from "../service/botService";

export type MemberWithLanguage = {
  value: string;
  title: string;
  userAadObjId?: string;
  LANGUAGE_ID?: string | number;
  languageId?: string | number;
  Language?: string;
  language?: string;
};

export type TranslationEntry = {
  languageCode: string;
  languageLabel: string;
  languageId?: string | number;
  /** Canonical message with English placeholders (for send / replacement). */
  text: string;
  /**
   * Preview text with placeholder tags localized to the target language.
   * Falls back to `text` when omitted.
   */
  displayText?: string;
  error?: string;
};

export type FieldTranslationGroup = {
  fieldKey: string;
  fieldLabel: string;
  originalText: string;
  entries: TranslationEntry[];
};

export const TRANSLATABLE_FIELDS_BY_INC_TYPE: Record<number, string[]> = {
  1: ["guidance"],
  2: ["guidance"],
  3: ["guidance", "additionalInfo"],
  4: ["travelUpdate", "guidance", "contactInfo"],
  5: ["situation", "additionalInfo"],
};

export type ButtonTextTranslationGroup = {
  buttonText: string;
  entries: TranslationEntry[];
};

export function getTranslatableResponseOptionTexts(
  responseOptions: Array<{ option?: string }>,
): string[] {
  const seen = new Set<string>();
  const texts: string[] = [];
  for (const item of responseOptions) {
    const text = (item.option || "").trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    texts.push(text);
  }
  return texts;
}

export type TranslatableFieldDef = {
  key: string;
  label: string;
  text: string;
};

export function buildTranslatableFields(
  incTypeId: number,
  values: Record<string, string>,
  labels: Record<string, string>,
): TranslatableFieldDef[] {
  const keys = TRANSLATABLE_FIELDS_BY_INC_TYPE[incTypeId] || [];
  return keys
    .filter((key) => (values[key] || "").trim())
    .map((key) => ({
      key,
      label: labels[key] || key,
      text: values[key].trim(),
    }));
}

export type TranslatedMessagesPayload = Record<string, string>;

export type TargetLanguage = {
  id?: string | number;
  code: string;
  label: string;
};

const PLACEHOLDER_TOKENS = {
  "<IncidentCreator>": "{{INCIDENT_CREATOR}}",
  "<IncidentTitle>": "{{INCIDENT_TITLE}}",
} as const;

/** Canonical placeholder tags used in templates and replacement. */
export const MESSAGE_PLACEHOLDERS = [
  { canonical: "<IncidentCreator>", inner: "IncidentCreator" },
  { canonical: "<IncidentTitle>", inner: "IncidentTitle" },
] as const;

export type PlaceholderInner = (typeof MESSAGE_PLACEHOLDERS)[number]["inner"];

/** English inner labels sent to MT to produce localized tag text. */
export const PLACEHOLDER_INNER_LABELS: PlaceholderInner[] =
  MESSAGE_PLACEHOLDERS.map((p) => p.inner);

export type PlaceholderLabelMap = Partial<Record<PlaceholderInner, string>>;

/**
 * Replace English placeholder tags with localized `<...>` tags for display.
 * Does not change non-placeholder text. Skips a tag when the label is empty
 * or identical to English.
 */
export function localizePlaceholders(
  text: string,
  labels: PlaceholderLabelMap | null | undefined,
): string {
  if (!text || !labels) return text;
  let result = text;
  for (const { canonical, inner } of MESSAGE_PLACEHOLDERS) {
    const translated = String(labels[inner] || "").trim();
    if (!translated || translated === inner) continue;
    // Avoid breaking XML-ish tags if MT returns angle brackets.
    const safe = translated.replace(/[<>]/g, "").trim();
    if (!safe || safe === inner) continue;
    result = result.split(canonical).join(`<${safe}>`);
  }
  return result;
}

/**
 * Map localized placeholder tags back to canonical English tags so
 * `.replace(/<IncidentCreator>/g, ...)` and friends keep working.
 */
export function canonicalizePlaceholders(
  text: string,
  labels?: PlaceholderLabelMap | null,
): string {
  if (!text) return text;
  let result = text;
  if (labels) {
    for (const { canonical, inner } of MESSAGE_PLACEHOLDERS) {
      const translated = String(labels[inner] || "")
        .trim()
        .replace(/[<>]/g, "")
        .trim();
      if (!translated || translated === inner) continue;
      result = result.split(`<${translated}>`).join(canonical);
    }
  }
  return result;
}

/** Build a label map from parallel MT results for PLACEHOLDER_INNER_LABELS. */
export function buildPlaceholderLabelMap(
  translatedInners: Array<string | null | undefined> | null | undefined,
): PlaceholderLabelMap {
  const map: PlaceholderLabelMap = {};
  PLACEHOLDER_INNER_LABELS.forEach((inner, index) => {
    const value = String(translatedInners?.[index] ?? "").trim();
    if (value) map[inner] = value;
  });
  return map;
}

/**
 * Resolve placeholder labels from the UI translation dictionary (`t`).
 * Falls back to English inner text when the key is missing.
 */
export function placeholderLabelsFromTranslator(
  t: (key: string) => string,
): PlaceholderLabelMap {
  const map: PlaceholderLabelMap = {};
  for (const { inner } of MESSAGE_PLACEHOLDERS) {
    const key = `placeholder${inner}`;
    const value = String(t(key) || "").trim();
    map[inner] =
      value && value !== key ? value.replace(/[<>]/g, "").trim() : inner;
  }
  return map;
}

const LANGUAGE_NAME_TO_CODE: Record<string, string> = {
  // Common DB values (display names) mapped to supported locale codes
  "english (united states)": "en-US",
  "english (united kingdom)": "en-GB",
  english: "en-US",
  arabic: "ar-SA",
  bulgarian: "bg-BG",
  catalan: "ca-ES",
  "chinese (simplified)": "zh-CN",
  "chinese (traditional)": "zh-TW",
  croatian: "hr-HR",
  czech: "cs-CZ",
  danish: "da-DK",
  dutch: "nl-NL",
  estonian: "et-EE",
  finnish: "fi-FI",
  french: "fr-FR",
  "french (canada)": "fr-CA",
  german: "de-DE",
  greek: "el-GR",
  hebrew: "he-IL",
  hindi: "hi-IN",
  hungarian: "hu-HU",
  indonesian: "id-ID",
  italian: "it-IT",
  japanese: "ja-JP",
  korean: "ko-KR",
  latvian: "lv-LV",
  lithuanian: "lt-LT",
  malay: "ms-MY",
  "norwegian (bokmål)": "nb-NO",
  polish: "pl-PL",
  "portuguese (brazil)": "pt-BR",
  "portuguese (portugal)": "pt-PT",
  romanian: "ro-RO",
  russian: "ru-RU",
  "serbian (latin)": "sr-Latn-RS",
  slovak: "sk-SK",
  slovenian: "sl-SI",
  "spanish (spain)": "es-ES",
  "spanish (mexico)": "es-MX",
  swedish: "sv-SE",
  thai: "th-TH",
  turkish: "tr-TR",
  ukrainian: "uk-UA",
  vietnamese: "vi-VN",
  welsh: "cy-GB",
  basque: "eu-ES",
  galician: "gl-ES",
  afrikaans: "af-ZA",
  albanian: "sq-AL",
  armenian: "hy-AM",
  azerbaijani: "az-Latn-AZ",
  belarusian: "be-BY",
  bosnian: "bs-Latn-BA",
  filipino: "fil-PH",
  georgian: "ka-GE",
  icelandic: "is-IS",
  irish: "ga-IE",
  kazakh: "kk-KZ",
  macedonian: "mk-MK",
  mongolian: "mn-MN",
  persian: "fa-IR",
  swahili: "sw-KE",
  tamil: "ta-IN",
  telugu: "te-IN",
  urdu: "ur-PK",
  uzbek: "uz-Latn-UZ",

  // Back-compat and aliases
  chinese: "zh-CN",
  portuguese: "pt-PT",
  norwegian: "nb-NO",
  spanish: "es-ES",
};

const CODE_TO_LABEL: Record<string, string> = {
  en: "ENGLISH",
  fr: "FRENCH",
  de: "GERMAN",
  "de-DE": "GERMAN",
  it: "ITALIAN",
  es: "SPANISH",
  pt: "PORTUGUESE",
  nl: "DUTCH",
  pl: "POLISH",
  ru: "RUSSIAN",
  "zh-Hans": "CHINESE",
  ja: "JAPANESE",
  ko: "KOREAN",
  ar: "ARABIC",
  hi: "HINDI",
  tr: "TURKISH",
  sv: "SWEDISH",
  no: "NORWEGIAN",
  da: "DANISH",
  fi: "FINNISH",
  cs: "CZECH",
  hu: "HUNGARIAN",
  ro: "ROMANIAN",
  el: "GREEK",
  he: "HEBREW",
  th: "THAI",
  vi: "VIETNAMESE",
  uk: "UKRAINIAN",
};

function getMemberLanguageId(member: MemberWithLanguage): string | number | null {
  const raw =
    member.LANGUAGE_ID ??
    member.languageId ??
    (member as { LanguageId?: string | number }).LanguageId;
  if (raw == null || raw === "") return null;
  return raw;
}

function getMemberCultureCode(
  member: MemberWithLanguage,
  languageOptions: LanguageOption[],
): string {
  const languageId = getMemberLanguageId(member);
  if (languageId != null && languageOptions.length > 0) {
    const option = findLanguageOptionById(languageId, languageOptions);
    if (option?.value) return option.value;
  }

  const rawLang = getMemberLanguage(member);
  return mapLanguageToTranslatorCode(rawLang);
}

function getMemberLanguageLabel(
  member: MemberWithLanguage,
  cultureCode: string,
  languageOptions: LanguageOption[],
): string {
  const languageId = getMemberLanguageId(member);
  if (languageId != null && languageOptions.length > 0) {
    const option = findLanguageOptionById(languageId, languageOptions);
    if (option?.label) return option.label.toUpperCase();
  }
  return getLanguageLabel(cultureCode);
}

function getMemberLanguage(member: MemberWithLanguage): string {
  const lang =
    member.Language ??
    (member as { language?: string }).language ??
    "English";
  return String(lang).trim() || "English";
}

function isEnglishLanguage(lang: string): boolean {
  const normalized = lang.trim().toLowerCase();
  return (
    normalized === "english" ||
    normalized === "en" ||
    normalized === "en-us" ||
    normalized === "en-gb"
  );
}

export function mapLanguageToTranslatorCode(language: string): string {
  const trimmed = language.trim();
  if (!trimmed) return "en";

  // Already a locale code (e.g. de-DE, fr-FR, en-US)
  if (/^[a-z]{2}(-[A-Za-z]{2,8})?$/i.test(trimmed)) {
    return trimmed;
  }

  const mapped = LANGUAGE_NAME_TO_CODE[trimmed.toLowerCase()];
  return mapped ?? trimmed;
}

export function getLanguageLabel(languageCode: string): string {
  const code = languageCode.trim();
  if (CODE_TO_LABEL[code]) return CODE_TO_LABEL[code];

  const base = code.split("-")[0].toLowerCase();
  if (CODE_TO_LABEL[base]) return CODE_TO_LABEL[base];

  return code.toUpperCase();
}

export function getTargetMembers(
  members: MemberWithLanguage[],
  selectedMemberIds: string[],
): MemberWithLanguage[] {
  if (!selectedMemberIds || selectedMemberIds.length === 0) {
    return members;
  }

  const selectedSet = new Set(
    selectedMemberIds.map((id) => String(id || "").trim()).filter(Boolean),
  );

  return members.filter((member) => {
    const aadId = String(member.userAadObjId ?? "").trim();
    const value = String(member.value ?? "").trim();
    return selectedSet.has(aadId) || selectedSet.has(value);
  });
}

export function getRecipientTargetLanguages(
  members: MemberWithLanguage[],
  selectedMemberIds: string[],
  languageOptions: LanguageOption[] = [],
): TargetLanguage[] {
  const targetMembers = getTargetMembers(members, selectedMemberIds);
  const seen = new Set<string>();
  const targets: TargetLanguage[] = [];

  for (const member of targetMembers) {
    const code = getMemberCultureCode(member, languageOptions);
    if (isEnglishLanguage(code)) continue;

    const normalizedKey = code.toLowerCase();
    if (seen.has(normalizedKey)) continue;

    seen.add(normalizedKey);
    const languageId = getMemberLanguageId(member);
    targets.push({
      id: languageId ?? undefined,
      code,
      label: getMemberLanguageLabel(member, code, languageOptions),
    });
  }

  return targets;
}

export function protectPlaceholders(text: string): string {
  let result = text;
  for (const [placeholder, token] of Object.entries(PLACEHOLDER_TOKENS)) {
    result = result.split(placeholder).join(token);
  }
  return result;
}

export function restorePlaceholders(text: string): string {
  let result = text;
  for (const [placeholder, token] of Object.entries(PLACEHOLDER_TOKENS)) {
    result = result.split(token).join(placeholder);
  }
  return result;
}

export function buildTranslatedMessagesIdTextJson(
  entries: TranslationEntry[],
): string {
  const list = entries
    .filter(
      (entry) =>
        !entry.error &&
        entry.text &&
        entry.languageId != null &&
        entry.languageId !== "",
    )
    .map((entry) => ({
      id: entry.languageId,
      text: entry.text,
    }));
  return JSON.stringify(list);
}

/** JSON: { fieldKey|buttonText: { languageId: translatedText } } */
export function buildTranslatedMessagesByFieldJson(
  fieldGroups: FieldTranslationGroup[],
  responseOptionGroups: ButtonTextTranslationGroup[] = [],
): string {
  const result: Record<string, Record<string, string>> = {};

  const addEntries = (key: string, entries: TranslationEntry[]) => {
    const valueMap: Record<string, string> = {};
    for (const entry of entries) {
      if (
        !entry.error &&
        entry.text &&
        entry.languageId != null &&
        entry.languageId !== ""
      ) {
        valueMap[String(entry.languageId)] = entry.text;
      }
    }
    if (Object.keys(valueMap).length > 0) {
      result[key] = valueMap;
    }
  };

  for (const group of fieldGroups) {
    addEntries(group.fieldKey, group.entries);
  }
  for (const group of responseOptionGroups) {
    addEntries(group.buttonText, group.entries);
  }

  return JSON.stringify(result);
}

export function collectTranslationFailures(
  fieldGroups: FieldTranslationGroup[],
): Array<{
  fieldKey: string;
  fieldLabel: string;
  languageCode: string;
  languageLabel: string;
  languageId?: string | number;
}> {
  const failures: Array<{
    fieldKey: string;
    fieldLabel: string;
    languageCode: string;
    languageLabel: string;
    languageId?: string | number;
  }> = [];

  for (const group of fieldGroups) {
    for (const entry of group.entries) {
      if (entry.error) {
        failures.push({
          fieldKey: group.fieldKey,
          fieldLabel: group.fieldLabel,
          languageCode: entry.languageCode,
          languageLabel: entry.languageLabel,
          languageId: entry.languageId,
        });
      }
    }
  }

  return failures;
}

export function buildTranslatedMessagesPayload(
  entries: TranslationEntry[],
): TranslatedMessagesPayload {
  return Object.fromEntries(
    entries
      .filter((entry) => !entry.error && entry.text)
      .map((entry) => [entry.languageCode, entry.text]),
  );
}
