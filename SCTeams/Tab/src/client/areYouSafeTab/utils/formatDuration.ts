import { localizeDigitsInText } from "./localeFormat";

type TranslateFn = (key: string) => string;

const UNIT_KEYS: Record<string, [string, string]> = {
  s: ["second", "seconds"],
  m: ["minute", "minutes"],
  h: ["hour", "hours"],
  d: ["day", "days"],
  w: ["week", "weeks"],
};

const FULL_WORD_TO_UNIT: Record<string, string> = {
  second: "s",
  seconds: "s",
  minute: "m",
  minutes: "m",
  hour: "h",
  hours: "h",
  day: "d",
  days: "d",
  week: "w",
  weeks: "w",
};

function getUnitLabel(unit: string, value: number, t?: TranslateFn): string {
  const keys = UNIT_KEYS[unit];
  if (!keys) return "";

  const key = value === 1 ? keys[0] : keys[1];
  if (t) {
    const translated = t(key);
    if (translated) return translated;
  }
  return key;
}

function formatDurationTokens(
  input: string,
  t?: TranslateFn,
): { formatted: string; matchedAny: boolean } {
  let matchedAny = false;

  const formatted = input.replace(
    /(\d+)\s*([shdmw])/gi,
    (_match, num: string, unit: string) => {
      matchedAny = true;
      const value = parseInt(num, 10);
      const label = getUnitLabel(String(unit).toLowerCase(), value, t);
      return `${value} ${label}`.trim();
    },
  );

  return { formatted, matchedAny };
}

function formatDurationFullWords(
  input: string,
  t?: TranslateFn,
): { formatted: string; matchedAny: boolean } {
  let matchedAny = false;

  const formatted = input.replace(
    /(\d+)\s*(second|seconds|minute|minutes|hour|hours|day|days|week|weeks)/gi,
    (_match, num: string, word: string) => {
      matchedAny = true;
      const value = parseInt(num, 10);
      const unit = FULL_WORD_TO_UNIT[word.toLowerCase()];
      const label = getUnitLabel(unit, value, t);
      return `${value} ${label}`.trim();
    },
  );

  return { formatted, matchedAny };
}

export function formatDurationAbbreviation(
  duration: string,
  t?: TranslateFn,
  language?: string,
): string {
  if (duration == null) return "";
  const input = String(duration).trim();
  if (!input) return "";

  const abbreviated = formatDurationTokens(input, t);
  let result = "";
  if (abbreviated.matchedAny) {
    result = abbreviated.formatted.replace(/\s+/g, " ").trim();
  } else {
    const fullWords = formatDurationFullWords(input, t);
    if (fullWords.matchedAny) {
      result = fullWords.formatted.replace(/\s+/g, " ").trim();
    } else {
      result = input;
    }
  }

  return language ? localizeDigitsInText(result, language) : result;
}
