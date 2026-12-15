/**
 * Translation System — English UI from bundled locale/translations.json.
 * Other languages load from DB via SYS_ATTRIBUTE_DEF_TRANS (API + cache).
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from "react";
import {
  getSelectedLanguageData,
  USER_CULTURE_CODE_STORAGE_KEY,
  USER_LANGUAGE_ID_STORAGE_KEY,
} from "../service/botService";
import { localStorageCache } from "./localStorageCache";
import bundledEnglishTranslations from "../locale/translations.json";

/** Culture code string (e.g. "en-us", "fr-fr") — any SYS_LANGUAGE.CULTURE_CODE. */
export type Language = string;

export const DEFAULT_LANGUAGE: Language = "en-us";
export const DEFAULT_LANGUAGE_ID = 10000;

const LANGUAGE_STORAGE_KEY = "safetyBot_language";

interface TranslationEntry {
  AttributeName: string;
  TranslatedAttribute: string;
  Language: string;
  CULTURECODE?: string;
}

type TranslationData = Record<string, TranslationEntry>;
type KnownTranslationValues = Record<string, string[]>;

/** Bundled English UI dictionary — sole source for English (languageId 10000). */
const BUNDLED_ENGLISH = bundledEnglishTranslations as TranslationData;

function isEnglishLanguageId(id: number | string): boolean {
  return String(id) === String(DEFAULT_LANGUAGE_ID);
}

interface TranslationContextType {
  language: Language;
  languageId: number | string;
  setLanguage: (
    lang: Language,
    teamId?: string,
    languageId?: number | string | null,
  ) => void;
  t: (key: string) => string;
  isLoadingTranslations: boolean;
  /** English (or default) dictionary values for "is default template" checks. */
  getEnglishValue: (key: string) => string | null;
  getCachedValuesForKey: (key: string) => string[];
}

const TranslationContext = createContext<TranslationContextType | undefined>(
  undefined,
);

export const useTranslation = (): TranslationContextType => {
  const context = useContext(TranslationContext);
  if (!context) {
    throw new Error("useTranslation must be used within a TranslationProvider");
  }
  return context;
};

function readStoredLanguageId(): number {
  try {
    const raw = localStorage.getItem(USER_LANGUAGE_ID_STORAGE_KEY);
    if (raw != null && raw !== "") {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_LANGUAGE_ID;
}

function readStoredCultureCode(): Language {
  try {
    const culture = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
    if (culture && culture.trim()) return culture.trim();
    const legacy = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (legacy && legacy.trim()) {
      // Legacy short codes from older builds
      const map: Record<string, string> = {
        en: "en-us",
        fr: "fr-fr",
        es: "es-es",
        pt: "pt-br",
        de: "de-de",
        ko: "ko-kr",
      };
      return map[legacy] || legacy;
    }
  } catch {
    /* ignore */
  }
  return DEFAULT_LANGUAGE;
}

/** Sync read of a cached UI dictionary so first paint can use the preferred language. */
function readCachedDictionary(id: number | string): TranslationData | null {
  try {
    const cached = localStorageCache.get<TranslationData>("uiTranslations", {
      languageId: String(id),
    });
    if (cached && Object.keys(cached).length > 0) return cached;
  } catch {
    /* ignore */
  }
  return null;
}

function normalizeApiDictionary(apiData: any): {
  dict: TranslationData | null;
  languageId: number | null;
  cultureCode: string | null;
  languageName: string | null;
  visitorQuestionValues: KnownTranslationValues | null;
} {
  if (!apiData || typeof apiData !== "object") {
    return {
      dict: null,
      languageId: null,
      cultureCode: null,
      languageName: null,
      visitorQuestionValues: null,
    };
  }

  if (apiData.dictionary && typeof apiData.dictionary === "object") {
    return {
      dict: apiData.dictionary as TranslationData,
      languageId:
        apiData.languageId != null ? Number(apiData.languageId) : null,
      cultureCode: apiData.cultureCode || null,
      languageName: apiData.languageName || null,
      visitorQuestionValues:
        apiData.visitorQuestionValues &&
        typeof apiData.visitorQuestionValues === "object"
          ? (apiData.visitorQuestionValues as KnownTranslationValues)
          : null,
    };
  }

  // Legacy shape: { "French": { key: {...} } }
  const keys = Object.keys(apiData).filter(
    (k) =>
      k !== "languageId" &&
      k !== "languageName" &&
      k !== "cultureCode" &&
      k !== "dictionary",
  );
  if (keys.length === 1 && typeof apiData[keys[0]] === "object") {
    return {
      dict: apiData[keys[0]] as TranslationData,
      languageId: null,
      cultureCode: null,
      languageName: keys[0],
      visitorQuestionValues: null,
    };
  }

  return {
    dict: null,
    languageId: null,
    cultureCode: null,
    languageName: null,
    visitorQuestionValues: null,
  };
}

/** Detects text corrupted by non-Unicode SQL saves (e.g. "??? ???? ?????"). */
export function isCorruptedUnicodeText(value: string | null | undefined): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed) return false;
  const withoutWhitespace = trimmed.replace(/\s/g, "");
  if (!withoutWhitespace) return false;
  return withoutWhitespace.split("").every((ch) => ch === "?");
}

/**
 * True if `value` matches the English (default) DB text for `key`, or is corrupted.
 * Pass englishValue from provider when available; otherwise compares only corruption.
 */
export function isDefaultTranslationValue(
  key: string,
  value: string | null | undefined,
  englishValue?: string | null,
  otherKnownValues?: string[],
): boolean {
  if (isCorruptedUnicodeText(value)) return true;
  const normalized = (value || "").trim();
  if (!normalized) return false;
  if (englishValue && englishValue.trim() === normalized) return true;
  if (otherKnownValues?.some((v) => v.trim() === normalized)) return true;
  return false;
}

export const TranslationProvider: React.FC<{
  children: ReactNode;
  teamId?: string;
}> = ({ children, teamId }) => {
  const initialLanguageId = readStoredLanguageId();
  const initialCulture = readStoredCultureCode();
  // English always from bundled JSON — never DB or localStorage cache.
  const initialSelectedDict = isEnglishLanguageId(initialLanguageId)
    ? BUNDLED_ENGLISH
    : readCachedDictionary(initialLanguageId);

  const [language, setLanguageState] = useState<Language>(initialCulture);
  const [languageId, setLanguageIdState] = useState<number | string>(
    initialLanguageId,
  );
  const [selectedDict, setSelectedDict] =
    useState<TranslationData | null>(initialSelectedDict);
  const [visitorQuestionValues, setVisitorQuestionValues] =
    useState<KnownTranslationValues>({});
  const [isLoadingTranslations, setIsLoadingTranslations] = useState(
    !initialSelectedDict,
  );
  const loadedIdRef = useRef<string | null>(
    initialSelectedDict ? String(initialLanguageId) : null,
  );
  const languageIdRef = useRef(languageId);
  const selectedDictRef = useRef(selectedDict);
  /** Bumped on every language change so in-flight fetches cannot apply stale results. */
  const fetchGenerationRef = useRef(0);
  /** Culture requested with the latest languageId (avoids stale cultureHint in effects). */
  const pendingCultureRef = useRef<string>(initialCulture);
  languageIdRef.current = languageId;
  selectedDictRef.current = selectedDict;

  const persistPreference = useCallback(
    (culture: string, id: number | string) => {
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, culture);
        localStorage.setItem(USER_CULTURE_CODE_STORAGE_KEY, culture);
        localStorage.setItem(USER_LANGUAGE_ID_STORAGE_KEY, String(id));
      } catch (e) {
        console.warn("Failed to persist language preference", e);
      }
    },
    [],
  );

  const isCurrentLanguageRequest = useCallback(
    (id: number | string, generation: number) => {
      return (
        generation === fetchGenerationRef.current &&
        String(id) === String(languageIdRef.current)
      );
    },
    [],
  );

  const applyDictionary = useCallback(
    (
      dict: TranslationData,
      id: number | string,
      culture: string,
      generation: number,
    ) => {
      if (!isCurrentLanguageRequest(id, generation)) {
        return false;
      }
      setSelectedDict(dict);
      setLanguageIdState(id);
      setLanguageState(culture);
      persistPreference(culture, id);
      // Do not cache English — it always comes from bundled JSON.
      if (!isEnglishLanguageId(id)) {
        localStorageCache.set("uiTranslations", dict, {
          languageId: String(id),
        });
      }
      loadedIdRef.current = String(id);
      setIsLoadingTranslations(false);
      return true;
    },
    [isCurrentLanguageRequest, persistPreference],
  );

  const fetchAndCache = useCallback(
    async (
      id: number | string,
      opts?: { refresh?: boolean; cultureHint?: string; generation?: number },
    ) => {
      const generation =
        opts?.generation != null
          ? opts.generation
          : fetchGenerationRef.current;
      const cacheParams = { languageId: String(id) };
      const cultureHint =
        opts?.cultureHint ||
        pendingCultureRef.current ||
        readStoredCultureCode();

      // English UI text is always from bundled JSON — skip DB/API entirely.
      if (isEnglishLanguageId(id)) {
        if (!isCurrentLanguageRequest(id, generation)) return;
        applyDictionary(
          BUNDLED_ENGLISH,
          id,
          cultureHint || DEFAULT_LANGUAGE,
          generation,
        );
        return;
      }

      if (!opts?.refresh) {
        const cached = localStorageCache.get<TranslationData>(
          "uiTranslations",
          cacheParams,
        );
        if (cached && Object.keys(cached).length > 0) {
          if (!isCurrentLanguageRequest(id, generation)) return;
          const culture =
            cultureHint ||
            cached.Language?.CULTURECODE ||
            readStoredCultureCode();
          applyDictionary(cached, id, culture, generation);
          // Refresh in background — still guarded by generation/id.
          void getSelectedLanguageData(undefined, id, true)
            .then((apiData) => {
              if (!isCurrentLanguageRequest(id, generation)) return;
              const parsed = normalizeApiDictionary(apiData);
              if (parsed.dict) {
                if (parsed.visitorQuestionValues) {
                  setVisitorQuestionValues(parsed.visitorQuestionValues);
                }
                const nextCulture =
                  parsed.cultureCode ||
                  parsed.dict.Language?.CULTURECODE ||
                  culture;
                applyDictionary(
                  parsed.dict,
                  parsed.languageId ?? id,
                  nextCulture,
                  generation,
                );
              }
            })
            .catch(() => undefined);
          return;
        }
      }

      if (!isCurrentLanguageRequest(id, generation)) return;
      setIsLoadingTranslations(true);
      try {
        const apiData = await getSelectedLanguageData(
          undefined,
          id,
          !!opts?.refresh,
        );
        if (!isCurrentLanguageRequest(id, generation)) return;
        const parsed = normalizeApiDictionary(apiData);
        if (parsed.dict) {
          if (parsed.visitorQuestionValues) {
            setVisitorQuestionValues(parsed.visitorQuestionValues);
          }
          const culture =
            parsed.cultureCode ||
            parsed.dict.Language?.CULTURECODE ||
            cultureHint ||
            readStoredCultureCode();
          applyDictionary(parsed.dict, parsed.languageId ?? id, culture, generation);
        } else if (isCurrentLanguageRequest(id, generation)) {
          // Keep previous dict to avoid blank/mixed UI; mark loading done.
          setIsLoadingTranslations(false);
        }
      } catch (err) {
        if (!isCurrentLanguageRequest(id, generation)) return;
        console.error(`Failed to fetch translations for languageId=${id}:`, err);
        setIsLoadingTranslations(false);
      }
    },
    [applyDictionary, isCurrentLanguageRequest],
  );

  // Single fetch path: load when languageId changes (setLanguage only updates state).
  useEffect(() => {
    const id = languageId || DEFAULT_LANGUAGE_ID;
    const generation = fetchGenerationRef.current;
    void fetchAndCache(id, {
      refresh: false,
      cultureHint: pendingCultureRef.current,
      generation,
    });
  }, [languageId, fetchAndCache]);

  const setLanguage = (
    lang: Language,
    _currentTeamId?: string,
    nextLanguageId?: number | string | null,
  ) => {
    const currentId = languageIdRef.current;
    const id =
      nextLanguageId != null && nextLanguageId !== ""
        ? nextLanguageId
        : currentId;

    const sameId = String(id) === String(currentId);

    // Startup re-apply of the same preference must not wipe cache / force refresh —
    // that was causing English to flash while the preferred dict re-fetched.
    if (
      sameId &&
      loadedIdRef.current === String(id) &&
      selectedDictRef.current
    ) {
      pendingCultureRef.current = lang;
      setLanguageState(lang);
      persistPreference(lang, id);
      return;
    }

    pendingCultureRef.current = lang;
    persistPreference(lang, id);
    languageIdRef.current = id;
    fetchGenerationRef.current += 1;
    const generation = fetchGenerationRef.current;

    if (isEnglishLanguageId(id)) {
      setLanguageIdState(id);
      setLanguageState(lang);
      setSelectedDict(BUNDLED_ENGLISH);
      loadedIdRef.current = String(id);
      setIsLoadingTranslations(false);
      return;
    }

    if (!sameId) {
      // Keep previous dict+culture until the new dictionary arrives so labels
      // and date locale stay atomic (avoids Spanish labels + Turkish "Temmuz").
      setLanguageIdState(id);
      return;
    }

    // Same id but dictionary not loaded yet — fetch without wiping current UI.
    setLanguageState(lang);
    setLanguageIdState(id);
    void fetchAndCache(id, {
      refresh: false,
      cultureHint: lang,
      generation,
    });
  };

  const t = (key: string): string => {
    if (isEnglishLanguageId(languageId)) {
      const fromJson = BUNDLED_ENGLISH[key]?.TranslatedAttribute;
      if (fromJson) return fromJson;
      console.warn(`Translation key not found: ${key}`);
      return key;
    }

    const fromSelected = selectedDict?.[key]?.TranslatedAttribute;
    if (fromSelected) return fromSelected;

    // While a non-English preference is still loading, do not fall back to English
    // (avoids a flash of English on cold cache / slow network).
    if (selectedDict == null) {
      return "";
    }

    const fromEnglish = BUNDLED_ENGLISH[key]?.TranslatedAttribute;
    if (fromEnglish) return fromEnglish;

    console.warn(`Translation key not found: ${key}`);
    return key;
  };

  const getEnglishValue = useCallback((key: string): string | null => {
    const v = BUNDLED_ENGLISH[key]?.TranslatedAttribute;
    return v != null && v !== "" ? v : null;
  }, []);

  const getCachedValuesForKey = useCallback((key: string): string[] => {
    const values = new Set<string>();
    const a = selectedDict?.[key]?.TranslatedAttribute?.trim();
    const b = BUNDLED_ENGLISH[key]?.TranslatedAttribute?.trim();
    if (a) values.add(a);
    if (b) values.add(b);
    for (const value of visitorQuestionValues[key] || []) {
      const trimmed = value.trim();
      if (trimmed) values.add(trimmed);
    }
    return Array.from(values);
  }, [selectedDict, visitorQuestionValues]);

  return (
    <TranslationContext.Provider
      value={{
        language,
        languageId,
        setLanguage,
        t,
        isLoadingTranslations,
        getEnglishValue,
        getCachedValuesForKey,
      }}
    >
      {children}
    </TranslationContext.Provider>
  );
};

/** @deprecated Prefer getCachedValuesForKey from useTranslation — kept for Settings helpers. */
export function getAllLocaleValuesForKey(_key: string): string[] {
  return [];
}
