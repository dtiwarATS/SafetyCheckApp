export const DRILL_TITLE_PREFIX = "[DRILL] ";

const ENGLISH_DRILL_PREFIX_REGEX = /^\[DRILL\]\s*/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalize UI translation for use inside [brackets]. */
export function resolveDrillLabel(drillLabel?: string | null): string {
  const trimmed = String(drillLabel || "").trim();
  if (!trimmed || trimmed === "drill") return "DRILL";
  return trimmed;
}

export function getDrillTitlePrefix(drillLabel?: string | null): string {
  return `[${resolveDrillLabel(drillLabel)}] `;
}

/**
 * Remove English [DRILL] and any provided localized labels, e.g. [ડ્રિલ].
 * When `stripLeadingBracket` is true (mark-as-drill language switch), also
 * removes a single leading [Anything] token so the old-language prefix is replaced.
 */
export function stripDrillPrefix(
  title: string,
  drillLabel?: string | null,
  options?: { stripLeadingBracket?: boolean; extraLabels?: string[] },
): string {
  if (!title) return "";
  let out = String(title);

  out = out.replace(ENGLISH_DRILL_PREFIX_REGEX, "");

  const labels = [
    resolveDrillLabel(drillLabel),
    ...(options?.extraLabels || []),
  ].filter(Boolean);

  for (const label of labels) {
    if (!label || label.toUpperCase() === "DRILL") continue;
    const re = new RegExp(`^\\[${escapeRegExp(label)}\\]\\s*`, "i");
    out = out.replace(re, "");
  }

  if (options?.stripLeadingBracket) {
    out = out.replace(/^\[[^\]]+\]\s*/, "");
  }

  return out.trimStart();
}

export function applyDrillPrefix(
  title: string,
  drillLabel?: string | null,
): string {
  const base = stripDrillPrefix(title, drillLabel, {
    stripLeadingBracket: true,
  });
  const prefix = getDrillTitlePrefix(drillLabel);
  return base ? `${prefix}${base}` : prefix.trimEnd();
}

export function titleHasDrillPrefix(
  title: string,
  drillLabel?: string | null,
  extraLabels?: string[],
): boolean {
  const value = title || "";
  if (ENGLISH_DRILL_PREFIX_REGEX.test(value)) return true;

  const labels = [
    resolveDrillLabel(drillLabel),
    ...(extraLabels || []),
  ].filter(Boolean);

  for (const label of labels) {
    if (!label) continue;
    const re = new RegExp(`^\\[${escapeRegExp(label)}\\]\\s*`, "i");
    if (re.test(value)) return true;
  }
  return false;
}

export function isDrillIncident(inc: {
  isDrill?: boolean | number;
  title?: string;
  incTitle?: string;
}): boolean {
  if (inc.isDrill === true || inc.isDrill === 1) return true;
  const title = inc.title || inc.incTitle || "";
  // English prefix is enough for list cards; localized forms still match via \[DRILL\]
  // or any leading [label] when isDrill flag was not persisted — keep English check.
  return titleHasDrillPrefix(title);
}
