const STORAGE_PREFIX = "safetyCheckGetStartedPanelClosed";
const PROGRESS_PREFIX = "safetyCheckOnboardingProgress";

const getStorageKey = (userId: string, teamId: string): string =>
  `${STORAGE_PREFIX}:${userId || "unknown-user"}:${teamId || "unknown-team"}`;

const getProgressStorageKey = (userId: string, teamId: string): string =>
  `${PROGRESS_PREFIX}:${userId || "unknown-user"}:${teamId || "unknown-team"}`;

export type SafetyCheckOnboardingProgress = {
  currentStep: 1 | 2 | 3;
  selectedResponse?: "I am safe" | "I need assistance" | null;
  commentSent?: boolean;
  commentText?: string;
  safetyCheckTitle?: string;
  /** Persisted once the first onboarding incident is created. */
  incidentId?: number | null;
};

export const isSafetyCheckGetStartedPanelClosed = (
  userId: string,
  teamId: string,
): boolean => {
  try {
    return localStorage.getItem(getStorageKey(userId, teamId)) === "true";
  } catch {
    return false;
  }
};

export const markSafetyCheckGetStartedPanelClosed = (
  userId: string,
  teamId: string,
): void => {
  try {
    localStorage.setItem(getStorageKey(userId, teamId), "true");
    clearSafetyCheckOnboardingProgress(userId, teamId);
  } catch {
    /* ignore */
  }
};

export const getSafetyCheckOnboardingProgress = (
  userId: string,
  teamId: string,
): SafetyCheckOnboardingProgress | null => {
  try {
    const raw = localStorage.getItem(getProgressStorageKey(userId, teamId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SafetyCheckOnboardingProgress;
    if (!parsed || typeof parsed.currentStep !== "number") return null;
    if (parsed.currentStep < 1 || parsed.currentStep > 3) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const saveSafetyCheckOnboardingProgress = (
  userId: string,
  teamId: string,
  progress: SafetyCheckOnboardingProgress,
): void => {
  try {
    localStorage.setItem(
      getProgressStorageKey(userId, teamId),
      JSON.stringify(progress),
    );
  } catch {
    /* ignore */
  }
};

export const clearSafetyCheckOnboardingProgress = (
  userId: string,
  teamId: string,
): void => {
  try {
    localStorage.removeItem(getProgressStorageKey(userId, teamId));
  } catch {
    /* ignore */
  }
};

/** Clears a stale "completed" flag left when incidents existed but onboarding was not finished. */
export const repairStaleOnboardingCompletionState = (
  userId: string,
  teamId: string,
): void => {
  try {
    if (!isSafetyCheckGetStartedPanelClosed(userId, teamId)) return;
    const progress = getSafetyCheckOnboardingProgress(userId, teamId);
    if (progress) {
      localStorage.removeItem(getStorageKey(userId, teamId));
    }
  } catch {
    /* ignore */
  }
};

export const hasOnboardingIncidentCreated = (
  userId: string,
  teamId: string,
): boolean => {
  const progress = getSafetyCheckOnboardingProgress(userId, teamId);
  return (progress?.currentStep ?? 1) >= 2;
};

export const shouldResumeSafetyCheckOnboarding = (
  userId: string,
  teamId: string,
  nonTemplateIncidentCount: number,
): boolean => {
  repairStaleOnboardingCompletionState(userId, teamId);
  if (isSafetyCheckGetStartedPanelClosed(userId, teamId)) return false;
  if (getSafetyCheckOnboardingProgress(userId, teamId)) return true;
  if (nonTemplateIncidentCount > 0) return false;
  return true;
};
