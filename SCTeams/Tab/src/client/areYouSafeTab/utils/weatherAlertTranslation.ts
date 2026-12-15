import {
  translateMessage,
  translateMessages,
  USER_CULTURE_CODE_STORAGE_KEY,
  isEnglishCultureCode,
} from "../service/botService";
import type {
  WeatherAlertArea,
  WeatherAlertResult,
} from "../service/weatherAlertService";
import { languageToLocale, localizeDigitsInText } from "./localeFormat";
import type { Language } from "./translations";

export type WeatherAlertTranslatedFieldKey =
  | "title"
  | "summary"
  | "details"
  | "status"
  | "category"
  | "level";

export type WeatherAlertTranslatedContent = Record<
  WeatherAlertTranslatedFieldKey,
  string
>;

export type WeatherAlertDisplayContent = {
  original: WeatherAlertTranslatedContent;
  translated: WeatherAlertTranslatedContent;
  hasTranslation: boolean;
  /** True when title/summary/status/category/level were also translated (not just details). */
  hasFullTranslation: boolean;
};

export type WeatherAlertTranslateMode = "details" | "full" | "quick";

type WeatherAlertCardLike = {
  result: WeatherAlertResult;
  area: WeatherAlertArea;
};

const translationCache = new Map<string, WeatherAlertDisplayContent>();
const cardSummaryCache = new Map<
  string,
  {
    original: { title: string; status: string };
    translated: { title: string; status: string };
  }
>();

const SESSION_CACHE_PREFIX = "weatherAlertMT:v2:";

const CARD_SUMMARY_FIELDS: WeatherAlertTranslatedFieldKey[] = [
  "title",
  "status",
];

/** Visible chrome fields — translate first so cards update quickly. */
const QUICK_FIELDS: WeatherAlertTranslatedFieldKey[] = [
  "title",
  "status",
  "category",
  "level",
];

const ALL_FIELDS: WeatherAlertTranslatedFieldKey[] = [
  "title",
  "summary",
  "details",
  "status",
  "category",
  "level",
];

function normalizeText(value?: string | null): string {
  const trimmed = String(value ?? "").trim();
  return trimmed || "-";
}

function textsEqual(a: string, b: string): boolean {
  return (
    normalizeText(a).replace(/\s+/g, " ") ===
    normalizeText(b).replace(/\s+/g, " ")
  );
}

function languagePrefix(value?: string | null): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .split("-")[0];
}

export function getUserTranslatorTarget(language: Language): string {
  const uiLocale = languageToLocale(language);
  try {
    const stored = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
    if (stored && stored.trim()) {
      const storedLocale = stored.trim();
      // Prefer stored culture when it matches the same language family as UI.
      if (languagePrefix(storedLocale) === languagePrefix(uiLocale)) {
        return storedLocale;
      }
      // UI language changed — use UI locale
      return uiLocale;
    }
  } catch {
    // ignore localStorage access issues and fall back to UI language
  }
  return uiLocale;
}

/** True when the UI language is English (no need to translate alerts into EN). */
export function isUiLanguageEnglish(language: Language): boolean {
  return isEnglishCultureCode(languageToLocale(language));
}

export function clearWeatherAlertTranslationCaches(): void {
  translationCache.clear();
  cardSummaryCache.clear();
}

/** Sync read of in-memory/session MT cache (for instant reload paint). */
export function getCachedWeatherAlertTranslation(
  card: WeatherAlertCardLike,
  targetCulture: string,
): WeatherAlertDisplayContent | null {
  const key = cacheKey(card, String(targetCulture || "").trim());
  const cached = translationCache.get(key) ?? readSessionCache(key);
  if (cached) translationCache.set(key, cached);
  return cached;
}

export function extractWeatherAlertTexts(
  card: WeatherAlertCardLike,
): WeatherAlertTranslatedContent {
  return {
    title: normalizeText(
      card.result.description?.localized || card.result.description?.english,
    ),
    summary: normalizeText(card.area.summary),
    details: normalizeText(card.area.alertDetails),
    status: normalizeText(
      card.area.latestStatus?.localized || card.area.latestStatus?.english,
    ),
    category: normalizeText(card.result.category),
    level: normalizeText(card.result.level),
  };
}

function cacheKey(card: WeatherAlertCardLike, targetCulture: string): string {
  return [
    String(card.result.alertId ?? ""),
    String(card.area.name ?? ""),
    String(targetCulture || "").toLowerCase(),
  ].join("::");
}

function readSessionCache(key: string): WeatherAlertDisplayContent | null {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherAlertDisplayContent;
    if (
      parsed &&
      parsed.original &&
      parsed.translated &&
      typeof parsed.hasTranslation === "boolean"
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeSessionCache(
  key: string,
  value: WeatherAlertDisplayContent,
): void {
  try {
    sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore quota / private mode
  }
}

function pickTranslatedText(
  result: Awaited<ReturnType<typeof translateMessages>>,
  targetCulture: string,
  index: number,
  fallback: string,
): string {
  const entry = result.translations?.[targetCulture];
  const fromTexts = entry?.texts?.[index];
  if (fromTexts?.trim()) return fromTexts.trim();
  if (index === 0 && entry?.text?.trim()) return entry.text.trim();

  const targetPrefix = languagePrefix(targetCulture);
  const fallbackEntry = Object.entries(result.translations || {}).find(
    ([key, item]) =>
      languagePrefix(key) === targetPrefix &&
      (String(item?.texts?.[index] || "").trim() ||
        (index === 0 && String(item?.text || "").trim())),
  )?.[1];
  const alt =
    fallbackEntry?.texts?.[index] ||
    (index === 0 ? fallbackEntry?.text : undefined);
  return normalizeText(alt || fallback);
}

async function translateFieldValue(
  value: string,
  targetCulture: string,
): Promise<string> {
  const result = await translateMessage(value, [targetCulture], {
    allowEnglishTarget: true,
  });
  return pickTranslatedText(result, targetCulture, 0, value);
}

/** Translate many strings in one API round-trip. */
async function translateFieldValues(
  values: string[],
  targetCulture: string,
): Promise<string[]> {
  if (values.length === 0) return [];
  if (values.length === 1) {
    return [await translateFieldValue(values[0], targetCulture)];
  }
  const result = await translateMessages(values, [targetCulture], {
    allowEnglishTarget: true,
  });
  return values.map((value, index) =>
    pickTranslatedText(result, targetCulture, index, value),
  );
}

async function applyBatchedFieldTranslations(
  original: WeatherAlertTranslatedContent,
  translated: WeatherAlertTranslatedContent,
  fields: WeatherAlertTranslatedFieldKey[],
  targetCulture: string,
  options?: {
    skipDetailsAlreadyInTarget?: boolean;
    detailSourcePrefix?: string;
  },
): Promise<boolean> {
  const targetPrefix = languagePrefix(targetCulture);
  const pendingKeys: WeatherAlertTranslatedFieldKey[] = [];
  const pendingValues: string[] = [];

  for (const fieldKey of fields) {
    const value = original[fieldKey];
    if (value === "-") continue;
    if (!textsEqual(translated[fieldKey], value)) continue; // already translated
    if (
      fieldKey === "details" &&
      options?.skipDetailsAlreadyInTarget &&
      options.detailSourcePrefix &&
      options.detailSourcePrefix === targetPrefix
    ) {
      continue;
    }
    pendingKeys.push(fieldKey);
    pendingValues.push(value);
  }

  if (pendingKeys.length === 0) {
    return fields.some(
      (fieldKey) =>
        original[fieldKey] !== "-" &&
        !textsEqual(translated[fieldKey], original[fieldKey]),
    );
  }

  try {
    const batch = await translateFieldValues(pendingValues, targetCulture);
    let changed = false;
    pendingKeys.forEach((fieldKey, index) => {
      const fieldTranslated = normalizeText(
        localizeDigitsInText(batch[index], targetCulture),
      );
      translated[fieldKey] = fieldTranslated;
      if (!textsEqual(fieldTranslated, original[fieldKey])) {
        changed = true;
      }
    });
    return changed;
  } catch {
    return false;
  }
}

/**
 * Translate weather alert text.
 * - mode "details": only Additional Information
 * - mode "quick": title/status/category/level (fast first paint)
 * - mode "full": all fields (auto/language-change for non-English UI)
 */
export async function translateWeatherAlertContent(
  card: WeatherAlertCardLike,
  targetCulture: string,
  options?: { mode?: WeatherAlertTranslateMode },
): Promise<WeatherAlertDisplayContent> {
  const mode: WeatherAlertTranslateMode = options?.mode ?? "details";
  const normalizedTarget = String(targetCulture || "").trim();
  const key = cacheKey(card, normalizedTarget);
  const cached = translationCache.get(key) ?? readSessionCache(key);

  if (cached) {
    translationCache.set(key, cached);
    if (cached.hasFullTranslation) return cached;
    if (mode === "details" && cached.hasTranslation) return cached;
    if (mode === "quick" && cached.hasTranslation) return cached;
  }

  const original = cached?.original ?? extractWeatherAlertTexts(card);
  const translated: WeatherAlertTranslatedContent = {
    ...(cached?.translated ?? original),
  };
  let hasTranslation = cached?.hasTranslation ?? false;
  let hasFullTranslation = cached?.hasFullTranslation ?? false;

  const detailSourcePrefix = languagePrefix(card.area.alertDetailsLanguageCode);

  if (mode === "details") {
    const changed = await applyBatchedFieldTranslations(
      original,
      translated,
      ["details"],
      normalizedTarget,
      {
        skipDetailsAlreadyInTarget: true,
        detailSourcePrefix,
      },
    );
    if (changed) hasTranslation = true;
  } else if (mode === "quick") {
    const changed = await applyBatchedFieldTranslations(
      original,
      translated,
      QUICK_FIELDS,
      normalizedTarget,
    );
    if (changed) hasTranslation = true;
  } else {
    // full — one batched request for all pending fields
    const changed = await applyBatchedFieldTranslations(
      original,
      translated,
      ALL_FIELDS,
      normalizedTarget,
      {
        skipDetailsAlreadyInTarget: true,
        detailSourcePrefix,
      },
    );
    if (changed) hasTranslation = true;
    hasFullTranslation = true;
  }

  const output: WeatherAlertDisplayContent = {
    original,
    translated,
    hasTranslation,
    hasFullTranslation,
  };
  translationCache.set(key, output);
  writeSessionCache(key, output);
  return output;
}

export async function translateWeatherAlertCardSummary(
  card: WeatherAlertCardLike,
  targetCulture: string,
): Promise<{
  original: { title: string; status: string };
  translated: { title: string; status: string };
}> {
  const normalizedTarget = String(targetCulture || "").trim();
  const fullKey = cacheKey(card, normalizedTarget);
  const fullCached = translationCache.get(fullKey) ?? readSessionCache(fullKey);
  if (fullCached) {
    translationCache.set(fullKey, fullCached);
    return {
      original: {
        title: fullCached.original.title,
        status: fullCached.original.status,
      },
      translated: {
        title: fullCached.translated.title,
        status: fullCached.translated.status,
      },
    };
  }

  const summaryKey = `${fullKey}::summary`;
  const summaryCached = cardSummaryCache.get(summaryKey);
  if (summaryCached) return summaryCached;

  const originalFull = extractWeatherAlertTexts(card);
  const original = { title: originalFull.title, status: originalFull.status };
  const values = CARD_SUMMARY_FIELDS.map((fieldKey) => original[fieldKey]);
  let translatedValues = values;
  try {
    translatedValues = await translateFieldValues(values, normalizedTarget);
  } catch {
    translatedValues = values;
  }

  const translated = {
    title: normalizeText(translatedValues[0]),
    status: normalizeText(translatedValues[1]),
  };

  const output = { original, translated };
  cardSummaryCache.set(summaryKey, output);
  return output;
}
