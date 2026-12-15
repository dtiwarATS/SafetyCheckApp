import { tokens } from "@fluentui/react-components";
import React from "react";
import { Dismiss24Regular, PeopleAdd24Regular } from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";

export const ADD_TO_TEAM_LINK =
  "https://teams.microsoft.com/l/app/884e521a-dadc-41e9-a8af-fcaa907e783e?source=app-details-dialog";

const ACCENT_COLOR = "#5B5FC7";

interface AddToTeamModalProps {
  onClose: () => void;
  onContinue: () => void;
}

const AccentStrong: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <strong style={{ color: ACCENT_COLOR, fontWeight: 700 }}>{children}</strong>
);

const AddToTeamModal: React.FC<AddToTeamModalProps> = ({ onClose, onContinue }) => {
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
      aria-labelledby="add-to-team-title"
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
              <PeopleAdd24Regular />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2
                id="add-to-team-title"
                style={{
                  margin: 0,
                  fontSize: 20,
                  fontWeight: 700,
                  lineHeight: 1.3,
                  color: tokens.colorNeutralForeground1,
                }}
              >
                {t("addSafetyCheckToATeam")}
              </h2>
              <p
                style={{
                  margin: "0px 0 0",
                  fontSize: 14,
                  lineHeight: 1.5,
                  color: "#6b6b80",
                }}
              >
                {t("fewClicksAwayFromGettingTeamStarted")}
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
          <p
            style={{
              margin: "0 0 12px",
              fontSize: 14,
              lineHeight: 1.5,
              color: tokens.colorNeutralForeground1,
            }}
          >
            {t("onceYouClick")} <AccentStrong>{t("continue")}</AccentStrong>:
          </p>

          <ol
            style={{
              margin: "0 0 20px",
              paddingLeft: 20,
              fontSize: 14,
              lineHeight: 1.7,
              color: tokens.colorNeutralForeground1,
            }}
          >
            <li>
              {t("select")} <AccentStrong>{t("open")}</AccentStrong>
            </li>
            <li>
              {t("chooseA")} <AccentStrong>{t("team")}</AccentStrong>
            </li>
            <li>
              {t("select")} <AccentStrong>{t("go")}</AccentStrong>
            </li>
            <li>
              {t("save")} <AccentStrong>{t("save")}</AccentStrong>
            </li>
          </ol>

          <p
            style={{
              margin: 0,
              fontSize: 14,
              lineHeight: 1.5,
              color: "#6b6b80",
            }}
          >
            {t("safetyCheckAvailableToEveryoneInSelectedTeam")}
          </p>
        </div>

        <div
          style={{
            padding: "16px 24px 20px",
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 10,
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
            {t("cancel")}
          </button>
          <button
            type="button"
            onClick={onContinue}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "10px 20px",
              fontSize: 14,
              fontWeight: 600,
              color: "#ffffff",
              backgroundColor: ACCENT_COLOR,
              border: `1.5px solid ${ACCENT_COLOR}`,
              borderRadius: 10,
              cursor: "pointer",
            }}
          >
            {t("continue")}
          </button>
        </div>
      </div>
    </div>
  </>
  );
};

export default AddToTeamModal;
