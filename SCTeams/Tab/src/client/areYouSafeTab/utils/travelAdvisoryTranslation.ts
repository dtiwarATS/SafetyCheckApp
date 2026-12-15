/**
 * Travel advisory card field translation (mirrors Weather alert translation).
 * Uses shared translateMessage API; does not change Weather UI.
 */
import { translateMessage, translateMessages } from "../service/botService";
import type { UnifiedAlertCardModel } from "./travelAdvisoryCardModel";
import { getUserTranslatorTarget } from "./weatherAlertTranslation";
import { localizeDigitsInText } from "./localeFormat";

export type TravelAdvisoryTranslatedFieldKey =
  | "title"
  | "summary"
  | "details"
  | "category"
  | "level";

export type TravelAdvisoryTranslatedContent = Record<
  TravelAdvisoryTranslatedFieldKey,
  string
>;

export type TravelAdvisoryDisplayContent = {
  original: TravelAdvisoryTranslatedContent;
  translated: TravelAdvisoryTranslatedContent;
  hasTranslation: boolean;
  /** True when title/summary/category/level were also translated (not just details). */
  hasFullTranslation: boolean;
};

export type TravelAdvisoryTranslateMode = "details" | "full" | "quick";

const SESSION_CACHE_PREFIX = "travelAdvisoryMT:v2:";

const QUICK_FIELDS: TravelAdvisoryTranslatedFieldKey[] = [
  "title",
  "category",
  "level",
];

const ALL_FIELDS: TravelAdvisoryTranslatedFieldKey[] = [
  "title",
  "summary",
  "details",
  "category",
  "level",
];

const translationCache = new Map<string, TravelAdvisoryDisplayContent>();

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

export function clearTravelAdvisoryTranslationCaches(): void {
  translationCache.clear();
}

/** Sync read of in-memory/session MT cache (for instant reload paint). */
export function getCachedTravelAdvisoryTranslation(
  model: UnifiedAlertCardModel,
  targetCulture: string,
): TravelAdvisoryDisplayContent | null {
  const key = cacheKey(model, String(targetCulture || "").trim());
  const cached = translationCache.get(key) ?? readSessionCache(key);
  if (cached) translationCache.set(key, cached);
  return cached;
}

export function extractTravelAdvisoryTexts(
  model: UnifiedAlertCardModel,
): TravelAdvisoryTranslatedContent {
  return {
    title: normalizeText(model.title),
    summary: normalizeText(model.summary),
    details: normalizeText(model.additionalInformation),
    category: normalizeText(model.category),
    level: normalizeText(model.level),
  };
}

function cacheKey(model: UnifiedAlertCardModel, targetCulture: string): string {
  return [
    String(model.key || ""),
    String(targetCulture || "").toLowerCase(),
  ].join("::");
}

function readSessionCache(key: string): TravelAdvisoryDisplayContent | null {
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TravelAdvisoryDisplayContent;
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
  value: TravelAdvisoryDisplayContent,
): void {
  try {
    sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore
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
  original: TravelAdvisoryTranslatedContent,
  translated: TravelAdvisoryTranslatedContent,
  fields: TravelAdvisoryTranslatedFieldKey[],
  targetCulture: string,
): Promise<boolean> {
  const pendingKeys: TravelAdvisoryTranslatedFieldKey[] = [];
  const pendingValues: string[] = [];

  for (const fieldKey of fields) {
    const value = original[fieldKey];
    if (value === "-") continue;
    if (!textsEqual(translated[fieldKey], value)) continue;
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
 * Translate travel advisory text.
 * - mode "details": only Additional Information
 * - mode "quick": title/category/level (fast first paint)
 * - mode "full": all fields
 */
export async function translateTravelAdvisoryContent(
  model: UnifiedAlertCardModel,
  targetCulture: string,
  options?: { mode?: TravelAdvisoryTranslateMode },
): Promise<TravelAdvisoryDisplayContent> {
  const mode: TravelAdvisoryTranslateMode = options?.mode ?? "details";
  const normalizedTarget = String(targetCulture || "").trim();
  const key = cacheKey(model, normalizedTarget);
  const cached = translationCache.get(key) ?? readSessionCache(key);

  if (cached) {
    translationCache.set(key, cached);
    if (cached.hasFullTranslation) return cached;
    if (mode === "details" && cached.hasTranslation) return cached;
    if (mode === "quick" && cached.hasTranslation) return cached;
  }

  const original = cached?.original ?? extractTravelAdvisoryTexts(model);
  const translated: TravelAdvisoryTranslatedContent = {
    ...(cached?.translated ?? original),
  };
  let hasTranslation = cached?.hasTranslation ?? false;
  let hasFullTranslation = cached?.hasFullTranslation ?? false;

  if (mode === "details") {
    const changed = await applyBatchedFieldTranslations(
      original,
      translated,
      ["details"],
      normalizedTarget,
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
    const changed = await applyBatchedFieldTranslations(
      original,
      translated,
      ALL_FIELDS,
      normalizedTarget,
    );
    if (changed) hasTranslation = true;
    hasFullTranslation = true;
  }

  const output: TravelAdvisoryDisplayContent = {
    original,
    translated,
    hasTranslation,
    hasFullTranslation,
  };
  translationCache.set(key, output);
  writeSessionCache(key, output);
  return output;
}

export { getUserTranslatorTarget };
