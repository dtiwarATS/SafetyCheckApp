import React from "react";
import { tokens, Checkbox } from "@fluentui/react-components";
import { Info16Regular } from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import type { ConsentRecipient, ConsentRecipientChannel } from "../service/botService";
import {
  CONSENT_CHANNEL_ORDER,
  PHONE_CONSENT_CHANNELS,
  userIsSelectedRecipient,
  userNeedsConsent,
  type ConsentChannelStats,
} from "./userConsentHelpers";

type ChannelRow = {
  id: ConsentRecipientChannel;
  label: string;
  iconUrl: string;
};

type UserConsentPanelProps = {
  channelRows: ChannelRow[];
  stats: Partial<Record<ConsentRecipientChannel, ConsentChannelStats>> | null;
  statsLoading: boolean;
  selectedChannels: ConsentRecipientChannel[];
  onToggleChannel: (channel: ConsentRecipientChannel, checked: boolean) => void;
  message: string;
  maxLength: number;
  onMessageChange: (value: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  recipients: ConsentRecipient[];
  recipientsLoading: boolean;
  recipientsError?: boolean;
  excludedUserIds: Record<string, true>;
  onOpenRecipients: () => void;
};

const UserConsentPanel: React.FC<UserConsentPanelProps> = ({
  channelRows,
  stats,
  statsLoading,
  selectedChannels,
  onToggleChannel,
  message,
  maxLength,
  onMessageChange,
  textareaRef,
  recipients,
  recipientsLoading,
  recipientsError,
  excludedUserIds,
  onOpenRecipients,
}) => {
  const { t } = useTranslation();
  const anyPhoneEligible = CONSENT_CHANNEL_ORDER.some(
    (id) =>
      PHONE_CONSENT_CHANNELS.includes(id) && Number(stats?.[id]?.total || 0) > 0,
  );
  const needingCount = recipients.filter((u) =>
    userNeedsConsent(u, selectedChannels),
  ).length;
  const selectedCount = recipients.filter((u) =>
    userIsSelectedRecipient(u, selectedChannels, excludedUserIds),
  ).length;
  const anyEligibleForSelected = recipients.some(
    (u) =>
      u.hasLicense &&
      selectedChannels.some((ch) =>
        ch === "email" ? u.hasEmail : u.hasPhone,
      ),
  );

  const bannerText = (() => {
    if (!selectedChannels.length) {
      return t("selectAtLeastOneContactMethod") || "Select at least one contact method.";
    }
    if (recipientsLoading || statsLoading) {
      return t("loading") || "Loading...";
    }
    if (recipientsError) {
      return (
        t("consentRecipientsLoadError") ||
        "Unable to load recipients. Please try again."
      );
    }
    if (!needingCount) {
      return anyEligibleForSelected
        ? t("allUsersHaveConsented") || "All users have consented."
        : t("noUsersToAskYet") || "There are no users to ask yet.";
    }
    if (!selectedCount) {
      return t("noRecipientsSelected") || "No recipients selected.";
    }
    const template =
      t("consentWillBeSentToUsersWhoHaveNotConsented") ||
      "This will be sent to {count} users who have not consented.";
    return template.replace("{count}", String(selectedCount));
  })();

  return (
    <div style={{ minWidth: 0, width: "100%", boxSizing: "border-box" }}>
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: tokens.colorNeutralForeground1,
            lineHeight: "20px",
            marginBottom: 4,
          }}
        >
          {t("contactMethods") || "Contact methods"}
        </div>
        <div
          style={{
            fontSize: 12,
            color: tokens.colorNeutralForeground2,
            lineHeight: "16px",
            marginBottom: 7,
          }}
        >
          {t("selectContactMethodsForConsent") ||
            "Select the contact methods you want to request consent for."}
        </div>

        <div
          style={{
            border: "1px solid " + tokens.colorNeutralStroke1,
            borderRadius: 12,
            overflow: "hidden",
            background: tokens.colorNeutralBackground1,
          }}
        >
          {channelRows.map(({ id, label, iconUrl }, index) => {
            const channelStats = stats?.[id];
            const totalCount = channelStats?.total ?? 0;
            const optedInCount = channelStats?.optedIn ?? 0;
            const unavailable = !statsLoading && totalCount === 0;
            const consentedTpl = (() => {
              const tpl = t("usersConsentedCount");
              return !tpl || tpl === "usersConsentedCount"
                ? "{optedIn} of {total} users consented"
                : tpl;
            })();
            const statusLabel = unavailable
              ? id === "email"
                ? t("noEmailsAdded") || "No emails added"
                : t("noPhoneNumbersAdded") || "No phone numbers added"
              : consentedTpl
                  .replace("{optedIn}", String(optedInCount))
                  .replace("{total}", String(totalCount));
            return (
              <label
                key={id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  minHeight: 44,
                  padding: "8px 12px",
                  boxSizing: "border-box",
                  width: "100%",
                  borderTop:
                    index === 0
                      ? "none"
                      : "1px solid " + tokens.colorNeutralStroke1,
                  cursor: unavailable ? "default" : "pointer",
                }}
              >
                <Checkbox
                  checked={selectedChannels.includes(id)}
                  disabled={unavailable || statsLoading}
                  onChange={(_, d) => onToggleChannel(id, !!d.checked)}
                />
                <img
                  src={iconUrl}
                  alt=""
                  aria-hidden="true"
                  style={{
                    width: 20,
                    height: 20,
                    objectFit: "contain",
                    flexShrink: 0,
                  }}
                />
                <span
                  style={{
                    flex: 1,
                    fontSize: 14,
                    fontWeight: 500,
                    color: tokens.colorNeutralForeground1,
                    minWidth: 0,
                  }}
                >
                  {label}
                </span>
                <span
                  style={{
                    color: tokens.colorNeutralForeground2,
                    fontSize: 12,
                    whiteSpace: "nowrap",
                  }}
                >
                  {statsLoading ? "…" : statusLabel}
                </span>
              </label>
            );
          })}
        </div>
        {!statsLoading && !anyPhoneEligible ? (
          <p
            style={{
              margin: "8px 0 0",
              fontSize: 12,
              color: tokens.colorNeutralForeground2,
            }}
          >
            {t("addPhoneNumbersForConsentChannels") ||
              "To use SMS, WhatsApp, and Voice Calls, add phone numbers in Settings > Phone Numbers."}
          </p>
        ) : null}
      </div>

      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: tokens.colorNeutralForeground1,
            lineHeight: "20px",
            marginBottom: 4,
          }}
        >
          {t("messageSectionTitle") && t("messageSectionTitle") !== "messageSectionTitle"
            ? String(t("messageSectionTitle")).replace(/^\d+\.\s*/, "")
            : "Message"}
        </div>
        <div
          style={{
            fontSize: 12,
            color: tokens.colorNeutralForeground2,
            lineHeight: "16px",
          }}
        >
          {t("usersWillReceiveConsentMessage") ||
            "Users will receive this message in the Safety Check chat."}
        </div>
        <textarea
          ref={textareaRef as React.RefObject<HTMLTextAreaElement>}
          aria-label={t("message") || "Message"}
          value={message}
          maxLength={maxLength}
          onChange={(e) => onMessageChange(e.target.value.slice(0, maxLength))}
          rows={3}
          style={{
            width: "100%",
            maxWidth: "100%",
            minHeight: 83,
            marginTop: 7,
            padding: "12px 14px",
            borderRadius: 8,
            border: "1px solid " + tokens.colorNeutralStroke1,
            background: tokens.colorNeutralBackground1,
            fontSize: 14,
            lineHeight: "20px",
            color: tokens.colorNeutralForeground1,
            resize: "none",
            boxSizing: "border-box",
            fontFamily: "inherit",
            outline: "none",
          }}
        />
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginTop: 6,
            marginBottom: 4,
            fontSize: 12,
            color: tokens.colorNeutralForeground2,
          }}
        >
          {message.length} / {maxLength}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          background: tokens.colorStatusWarningBackground1,
          color: tokens.colorNeutralForeground1,
          borderRadius: 4,
          border: "1px solid " + tokens.colorNeutralStroke1,
          padding: "10px 12px",
          marginTop: 8,
          fontSize: 13,
          lineHeight: "18px",
        }}
      >
        <Info16Regular style={{ flexShrink: 0 }} />
        <span style={{ flex: 1 }}>{bannerText}</span>
        {selectedChannels.length ? (
          <button
            type="button"
            onClick={onOpenRecipients}
            style={{
              border: 0,
              background: "none",
              color: tokens.colorBrandForeground1,
              fontWeight: 600,
              cursor: "pointer",
              padding: 0,
            }}
          >
            {t("viewEditRecipients") || "View/Edit recipients"}
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default UserConsentPanel;
