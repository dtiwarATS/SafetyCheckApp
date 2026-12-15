/** Helpers for language-aware "Copy of " incident title prefixes. */

const ENGLISH_COPY_OF = "Copy of";

function normalizePrefix(prefix: string): string {
  return String(prefix || "").trim();
}

/** Localized "Copy of " prefix (always ends with a space). */
export function getCopyOfPrefix(t: (key: string) => string): string {
  const translated = String(t("copyOf") || "").trim();
  if (translated && translated !== "copyOf") {
    return translated.endsWith(" ") ? translated : `${translated} `;
  }
  return `${ENGLISH_COPY_OF} `;
}

/** Build the set of known copy-prefix strings (with trailing space) for detection. */
export function getKnownCopyOfPrefixes(
  t: (key: string) => string,
  getEnglishValue?: (key: string) => string | null,
  getCachedValuesForKey?: (key: string) => string[],
): string[] {
  const values = new Set<string>();
  const add = (raw: string | null | undefined) => {
    const base = normalizePrefix(raw || "");
    if (!base || base === "copyOf") return;
    values.add(`${base} `);
  };

  add(ENGLISH_COPY_OF);
  add(t("copyOf"));
  add(getEnglishValue?.("copyOf"));
  for (const value of getCachedValuesForKey?.("copyOf") || []) {
    add(value);
  }
  return Array.from(values);
}

export function titleHasCopyOfPrefix(
  title: string,
  knownPrefixes: string[],
): boolean {
  const value = String(title || "");
  return knownPrefixes.some(
    (prefix) => prefix && value.toLowerCase().startsWith(prefix.toLowerCase()),
  );
}

export function stripCopyOfPrefix(
  title: string,
  knownPrefixes: string[],
): string {
  const value = String(title || "");
  for (const prefix of knownPrefixes) {
    if (prefix && value.toLowerCase().startsWith(prefix.toLowerCase())) {
      return value.slice(prefix.length);
    }
  }
  return value;
}

/** Replace any known copy prefix with the current-language prefix. */
export function applyCopyOfPrefix(
  title: string,
  nextPrefix: string,
  knownPrefixes: string[],
): string {
  const rest = stripCopyOfPrefix(title, knownPrefixes);
  const prefix = nextPrefix.endsWith(" ") ? nextPrefix : `${nextPrefix} `;
  return `${prefix}${rest}`;
}
