import type { ConsentRecipient, ConsentRecipientChannel } from "../service/botService";

export const CONSENT_CHANNEL_ORDER: ConsentRecipientChannel[] = [
  "sms",
  "whatsapp",
  "voice",
  "email",
];

export const CONSENT_CHANNEL_LABELS: Record<ConsentRecipientChannel, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
  voice: "Voice Calls",
  email: "Email",
};

export const PHONE_CONSENT_CHANNELS: ConsentRecipientChannel[] = [
  "sms",
  "whatsapp",
  "voice",
];

export type ConsentChannelStats = {
  optedIn: number;
  pending: number;
  optedOut: number;
  total: number;
};

export const userCanUseChannel = (
  user: ConsentRecipient,
  channel: ConsentRecipientChannel,
): boolean => (channel === "email" ? !!user.hasEmail : !!user.hasPhone);

/**
 * Use the same phone-eligible users as the consent counts. The API builds that
 * list from the configured phone source (spreadsheet or Office 365).
 */
export const applyPhoneEligibility = (
  users: ConsentRecipient[],
  phoneEligibleIds: string[] | null,
): ConsentRecipient[] => {
  if (!phoneEligibleIds) return users;
  const eligible = new Set(phoneEligibleIds);
  return users.map((u) => {
    const hasPhone = eligible.has(u.userId);
    return hasPhone === !!u.hasPhone ? u : { ...u, hasPhone };
  });
};

export const userHasConsented = (
  user: ConsentRecipient,
  channel: ConsentRecipientChannel,
): boolean => !!user.consentDates?.[channel];

export const methodsUserCanUse = (
  user: ConsentRecipient,
  selected: ConsentRecipientChannel[],
): ConsentRecipientChannel[] =>
  selected.filter((ch) => userCanUseChannel(user, ch));

export const methodsUserStillNeeds = (
  user: ConsentRecipient,
  selected: ConsentRecipientChannel[],
): ConsentRecipientChannel[] =>
  methodsUserCanUse(user, selected).filter((ch) => !userHasConsented(user, ch));

export const userNeedsConsent = (
  user: ConsentRecipient,
  selected: ConsentRecipientChannel[],
): boolean => !!user.hasLicense && methodsUserStillNeeds(user, selected).length > 0;

export const userIsSelectedRecipient = (
  user: ConsentRecipient,
  selected: ConsentRecipientChannel[],
  excludedUserIds: Record<string, true>,
): boolean => userNeedsConsent(user, selected) && !excludedUserIds[user.userId];

export const defaultSelectedConsentChannels = (
  stats: Partial<Record<ConsentRecipientChannel, ConsentChannelStats>> | null,
  enabledByChannel: Partial<Record<ConsentRecipientChannel, boolean>>,
): ConsentRecipientChannel[] => {
  const available = CONSENT_CHANNEL_ORDER.filter(
    (id) => Number(stats?.[id]?.total || 0) > 0,
  );
  const enabled = available.filter((id) => !!enabledByChannel[id]);
  return enabled.length ? enabled : available;
};

export const formatConsentDateLabel = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

export type ConsentCellStatus =
  | "consented"
  | "pending"
  | "missing"
  | "not_requested";

/** Order used when sorting a contact-method column. */
export const CONSENT_CELL_STATUS_ORDER: ConsentCellStatus[] = [
  "consented",
  "pending",
  "missing",
  "not_requested",
];

/** Status of one contact method for one user, with the related date if any. */
export const consentCellStatus = (
  user: ConsentRecipient,
  channel: ConsentRecipientChannel,
): { status: ConsentCellStatus; date: string | null } => {
  const consentedOn = user.consentDates?.[channel];
  if (consentedOn) return { status: "consented", date: consentedOn };
  if (!userCanUseChannel(user, channel)) return { status: "missing", date: null };
  if ((user.requestedChannels || []).includes(channel)) {
    return { status: "pending", date: user.requestedDates?.[channel] || null };
  }
  return { status: "not_requested", date: null };
};

export type ConsentRecipientFilter =
  | "all"
  | "not_requested"
  | "not_consented"
  | "consented"
  | "missing"
  | "no_license";

export const missingFilterLabel = (
  selected: ConsentRecipientChannel[],
): string => {
  const phone = selected.some((ch) => PHONE_CONSENT_CHANNELS.includes(ch));
  const email = selected.includes("email");
  if (phone && email) return "Missing email or phone number";
  if (email) return "Missing email";
  return "Missing phone number";
};

export const recipientMatchesFilter = (
  user: ConsentRecipient,
  filter: ConsentRecipientFilter,
  selected: ConsentRecipientChannel[],
): boolean => {
  if (filter === "all") return true;
  if (filter === "no_license") return !user.hasLicense;
  if (filter === "missing") {
    if (!user.hasLicense) return false;
    return selected.some((ch) => !userCanUseChannel(user, ch));
  }
  if (filter === "not_consented") return userNeedsConsent(user, selected);
  if (filter === "consented") {
    return (
      !!user.hasLicense &&
      methodsUserCanUse(user, selected).length > 0 &&
      methodsUserStillNeeds(user, selected).length === 0
    );
  }
  if (filter === "not_requested") {
    if (!userNeedsConsent(user, selected)) return false;
    const remaining = methodsUserStillNeeds(user, selected);
    const requested = new Set(user.requestedChannels || []);
    return !remaining.some((ch) => requested.has(ch));
  }
  return true;
};
