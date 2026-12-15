import { tokens } from "@fluentui/react-components";
import React from "react";
import { Copy24Regular, Dismiss24Regular, Send24Regular } from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";

const ACCENT_COLOR = "#5B5FC7";

interface InviteColleaguesModalProps {
  inviteLink: string;
  copied: boolean;
  onClose: () => void;
  onCopy: () => void;
}

const AccentStrong: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong style={{ color: ACCENT_COLOR, fontWeight: 700 }}>{children}</strong>
);

const InviteColleaguesModal: React.FC<InviteColleaguesModalProps> = ({
  inviteLink,
  copied,
  onClose,
  onCopy,
}) => {
  const { t } = useTranslation();

  return (
  <>
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(32, 31, 30, 0.55)",
        zIndex: 1000,
      }}
    />
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-colleagues-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1001,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px 16px",
        boxSizing: "border-box",
        pointerEvents: "none",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 600,
          borderRadius: 14,
          backgroundColor: tokens.colorNeutralBackground1,
          boxShadow: "0 10px 32px rgba(0, 0, 0, 0.2)",
          overflow: "hidden",
          pointerEvents: "auto",
        }}
      >
        <div
          style={{
            padding: "20px 24px 16px",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "space-between",
            gap: 16,
            borderBottom: "1px solid " + tokens.colorNeutralStroke1,
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14, minWidth: 0 }}>
            <div
              aria-hidden="true"
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                backgroundColor: "#eef0fb",
                color: ACCENT_COLOR,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Send24Regular />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2
                id="invite-colleagues-title"
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 700,
                  lineHeight: 1.3,
                  color: tokens.colorNeutralForeground1,
                }}
              >
                {t("inviteColleagues")}
              </h2>
              <p
                style={{
                  margin: "0px 0 0",
                  fontSize: 14,
                  lineHeight: 1.5,
                  color: "#6b6b80",
                }}
              >
                {t("copyAndShareThisLinkWithYourColleagues")}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t("close")}
            onClick={onClose}
            style={{
              border: 0,
              background: "transparent",
              cursor: "pointer",
              padding: 4,
              lineHeight: 1,
              color: "#6b6b80",
              flexShrink: 0,
            }}
          >
            <Dismiss24Regular />
          </button>
        </div>

        <div style={{ padding: "20px 24px" }}>
          <label
            htmlFor="invite-link-input"
            style={{
              display: "block",
              fontSize: 12,
              fontWeight: 600,
              color: tokens.colorNeutralForeground1,
              marginBottom: 8,
            }}
          >
            {t("invitationLink")}
          </label>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              border: "1px solid " + tokens.colorNeutralStroke1,
              borderRadius: 10,
              backgroundColor: tokens.colorNeutralBackground1,
              overflow: "hidden",
              marginBottom: 20,
            }}
          >
            <div
              id="invite-link-input"
              style={{
                flex: 1,
                padding: "12px 14px",
                fontSize: 13,
                color: tokens.colorNeutralForeground1,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                minWidth: 0,
              }}
              title={inviteLink}
            >
              {inviteLink}
            </div>
            <button
              type="button"
              onClick={onCopy}
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                padding: "12px 16px",
                border: 0,
                borderLeft: "1px solid " + tokens.colorNeutralStroke1,
                backgroundColor: tokens.colorNeutralBackground1,
                fontSize: 14,
                fontWeight: 600,
                color: ACCENT_COLOR,
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              <Copy24Regular />
              {copied ? t("copied") : t("copy")}
            </button>
          </div>

          <p
            style={{
              margin: "0 0 8px",
              fontSize: 14,
              lineHeight: 1.5,
              color: tokens.colorNeutralForeground1,
            }}
          >
            {t("afterOpeningTheLinkTheyNeedTo")}{" "}
            <AccentStrong>{t("add")}</AccentStrong> {t("andThen")}{" "}
            <AccentStrong>{t("open")}</AccentStrong>.
          </p>
          <p
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: 1.5,
              color: "#6b6b80",
            }}
          >
            {t("theyllBeReadyToUseSafetyCheck")}
          </p>
        </div>

        <div
          style={{
            padding: "16px 24px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            borderTop: "1px solid " + tokens.colorNeutralStroke1,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "10px 20px",
              fontSize: 14,
              fontWeight: 600,
              color: ACCENT_COLOR,
              backgroundColor: tokens.colorNeutralBackground1,
              border: "1.5px solid rgba(91, 95, 199, 0.55)",
              borderRadius: 10,
              cursor: "pointer",
            }}
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  </>
  );
};

export default InviteColleaguesModal;
