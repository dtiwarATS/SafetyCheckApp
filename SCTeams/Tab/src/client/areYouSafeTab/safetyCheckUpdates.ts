/**
 * Safety Check in-app release notes for the updates banner / modal.
 * Maintain entries in reverse chronological order (latest first).
 * Bump SAFETY_CHECK_UPDATES_BANNER_VERSION when publishing a new wave so
 * "Don't show again" users see the banner again.
 */

export const SAFETY_CHECK_UPDATES_BANNER_VERSION = 2;

/** Versioned close (shows again when version changes). */
export const SAFETY_CHECK_UPDATES_BANNER_CLOSED_VERSION_STORAGE_KEY =
  "safetyCheck_updatesBannerClosedVersion";

/** Permanent dismissal (never shows again). */
export const SAFETY_CHECK_UPDATES_BANNER_PERMANENTLY_DISMISSED_STORAGE_KEY =
  "safetyCheck_updatesBannerDismissedPermanently";

export interface SafetyCheckUpdate {
  /** Database-backed translation key for the update description. */
  translationKey: string;
}

export const SAFETY_CHECK_UPDATES: SafetyCheckUpdate[] = [
  {
    translationKey: "safetyCheckUpdateVoiceCallSupport",
  },
  {
    translationKey: "safetyCheckUpdateAiMessageGeneration",
  },
  {
    translationKey: "safetyCheckUpdateIncidentReports",
  },
  {
    translationKey: "safetyCheckUpdateMultiChannelAlerts",
  },
  {
    translationKey: "safetyCheckUpdateTravelAndWeather",
  },
  {
    translationKey: "safetyCheckUpdateRecipientsByLocationOrDepartment",
  },
  {
    translationKey: "safetyCheckUpdateSosContactsByLocation",
  },
];

export function isSafetyCheckUpdatesBannerDismissedPermanently(): boolean {
  try {
    return (
      localStorage.getItem(
        SAFETY_CHECK_UPDATES_BANNER_PERMANENTLY_DISMISSED_STORAGE_KEY,
      ) === "true"
    );
  } catch {
    return false;
  }
}

export function getSafetyCheckUpdatesBannerClosedVersion(): number | null {
  try {
    const raw = localStorage.getItem(
      SAFETY_CHECK_UPDATES_BANNER_CLOSED_VERSION_STORAGE_KEY,
    );
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Vertical space (px) the banner row occupies including top margin; used to size the main card. */
export const SAFETY_CHECK_UPDATES_BANNER_LAYOUT_EXTRA_PX = 68;
