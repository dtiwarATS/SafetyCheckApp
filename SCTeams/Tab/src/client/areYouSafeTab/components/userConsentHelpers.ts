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

export const consentDateLines = (
  user: ConsentRecipient,
): Array<{ dateLabel: string; methodsLabel: string; sortValue: number }> => {
  const grouped: Record<string, ConsentRecipientChannel[]> = {};
  for (const ch of CONSENT_CHANNEL_ORDER) {
    const iso = user.consentDates?.[ch];
    if (!iso) continue;
    const label = formatConsentDateLabel(iso);
    if (!label) continue;
    if (!grouped[label]) grouped[label] = [];
    grouped[label].push(ch);
  }
  return Object.entries(grouped).map(([dateLabel, methods]) => ({
    dateLabel,
    methodsLabel:
      methods.length === CONSENT_CHANNEL_ORDER.length
        ? "All"
        : methods.map((ch) => CONSENT_CHANNEL_LABELS[ch]).join(", "),
    sortValue: Date.parse(dateLabel) || 0,
  }));
};

export const latestConsentSortValue = (user: ConsentRecipient): number => {
  const values = CONSENT_CHANNEL_ORDER.map((ch) => {
    const iso = user.consentDates?.[ch];
    if (!iso) return 0;
    const t = Date.parse(iso);
    return Number.isNaN(t) ? 0 : t;
  });
  return Math.max(0, ...values);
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

export const splitTeamNames = (team: string | null | undefined): string[] =>
  String(team || "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);

export const formatTeamColumn = (
  team: string | null | undefined,
): { display: string; title: string } => {
  const names = splitTeamNames(team);
  if (!names.length) return { display: "—", title: "" };
  const title = names.join(", ");
  if (names.length <= 2) return { display: title, title };
  return { display: `${names[0]}, ${names[1]}, ...`, title };
};
