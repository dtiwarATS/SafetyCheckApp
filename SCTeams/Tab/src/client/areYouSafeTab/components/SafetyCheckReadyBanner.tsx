import { tokens } from "@fluentui/react-components";
import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowDownload24Regular,
  Building24Regular,
  Dismiss24Regular,
  PeopleAdd24Regular,
  PersonAdd24Regular,
} from "@fluentui/react-icons";
import teamPng from "../img/team.png";
import { useTranslation } from "../utils/translations";
import AddToTeamModal, { ADD_TO_TEAM_LINK } from "./AddToTeamModal";
import InviteColleaguesModal from "./InviteColleaguesModal";

const DISMISSED_KEY_PREFIX = "safetyCheckReadyBannerDismissed";
const getDismissedKey = (userId: string): string =>
  `${DISMISSED_KEY_PREFIX}:${userId || "unknown-user"}`;

const DEPLOY_SELECTED_USERS_PDF =
  "http://safetycheck.in/Safety%20Check%20-%20Deploy%20to%20Selected%20Users.pdf";
const DEPLOY_EVERYONE_PDF =
  "https://safetycheck.in/Safety%20Check%20-%20Deploy%20to%20Everyone.pdf";

const openInNewWindow = (url: string): void => {
  window.open(url, "_blank", "noopener,noreferrer");
};

export interface SafetyCheckReadyBannerProps {
  userId: string;
}

const SafetyCheckReadyBanner: React.FC<SafetyCheckReadyBannerProps> = ({
  userId,
}) => {
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(false);
  const [addToTeamModalOpen, setAddToTeamModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [enterpriseModalOpen, setEnterpriseModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(getDismissedKey(userId)) === "true");
    } catch {
      setDismissed(false);
    }
  }, [userId]);

  const handleDismiss = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(getDismissedKey(userId), "true");
    } catch {
      /* ignore */
    }
  }, [userId]);

  const handleAddToTeam = useCallback(() => {
    setAddToTeamModalOpen(true);
  }, []);

  const handleAddToTeamContinue = useCallback(() => {
    setAddToTeamModalOpen(false);
    openInNewWindow(ADD_TO_TEAM_LINK);
  }, []);

  const handleInviteColleagues = useCallback(() => {
    setCopied(false);
    setInviteModalOpen(true);
  }, []);

  const handleEnterpriseSetup = useCallback(() => {
    setEnterpriseModalOpen(true);
  }, []);

  const copyToClipboard = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        ta.style.top = "-9999px";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
  }, []);

  const handleCopyInviteLink = useCallback(async () => {
    const ok = await copyToClipboard(ADD_TO_TEAM_LINK);
    setCopied(ok);
    if (ok) window.setTimeout(() => setCopied(false), 1500);
  }, [copyToClipboard]);

  if (dismissed) return null;

  return (
    <>
      <div
        className="safety-check-ready-banner"
        style={{
          border: "1px solid " + tokens.colorNeutralStroke1,
          borderRadius: 16,
          padding: "16px 22px",
          backgroundColor: tokens.colorNeutralBackground1,
          boxShadow: "0 2px 8px rgba(0,0,0,0.06)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 20,
          flexWrap: "wrap",
          boxSizing: "border-box",
        }}
      >
        <div
          className="safety-check-ready-banner__content"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            minWidth: 0,
            flex: "1 1 240px",
          }}
        >
          <div className="safety-check-ready-banner__illustration" style={{ flexShrink: 0 }}>
            <img
              src={teamPng}
              alt=""
              aria-hidden="true"
              style={{
                width: 85,
                height: 85,
                objectFit: "contain",
                display: "block",
              }}
            />
          </div>

          <div style={{ minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 2,
                flexWrap: "wrap",
              }}
            >
              <span aria-hidden="true" style={{ fontSize: 16 }}>
                🎉
              </span>
              <div style={{ fontSize: 14, fontWeight: 700, color: tokens.colorNeutralForeground1 }}>
                {t("youAreReadyToUseSafetyCheck")}
              </div>
            </div>
            <div style={{ fontSize: 13, color: "#6b6b80", lineHeight: 1.3 }}>
              {t("addYourColleaguesToStartSendingMoreSafetyChecks")}
            </div>
          </div>
        </div>

        <div
          className="safety-check-ready-banner__actions"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
            flex: "1 1 auto",
            justifyContent: "flex-end",
          }}
        >
          <PrimaryActionButton
            icon={<PeopleAdd24Regular />}
            label={t("addToATeam")}
            onClick={handleAddToTeam}
          />
          <SecondaryActionButton
            icon={<PersonAdd24Regular />}
            label={t("inviteColleagues")}
            onClick={handleInviteColleagues}
          />
          <SecondaryActionButton
            icon={<Building24Regular />}
            label={t("enterpriseSetup")}
            onClick={handleEnterpriseSetup}
          />
          <button
            type="button"
            className="safety-check-ready-banner__dismiss"
            aria-label={t("closeBanner")}
            onClick={handleDismiss}
            style={{
              border: 0,
              background: "transparent",
              cursor: "pointer",
              padding: 6,
              lineHeight: 1,
              color: "#6b6b80",
              flexShrink: 0,
            }}
          >
            <Dismiss24Regular />
          </button>
        </div>
      </div>

      <style>{`
        .safety-check-ready-banner {
          position: relative;
        }

        @media (max-width: 900px) {
          .safety-check-ready-banner__actions {
            flex-basis: 100%;
            justify-content: flex-start !important;
          }
        }

        @media (max-width: 640px) {
          .safety-check-ready-banner {
            padding: 14px 16px !important;
            align-items: flex-start !important;
          }

          .safety-check-ready-banner__content {
            flex-basis: 100%;
            padding-right: 36px;
          }

          .safety-check-ready-banner__illustration img {
            width: 64px !important;
            height: 64px !important;
          }

          .safety-check-ready-banner__actions {
            flex-direction: column;
            align-items: stretch !important;
            width: 100%;
          }

          .safety-check-ready-banner__actions > button:not(.safety-check-ready-banner__dismiss) {
            width: 100%;
          }

          .safety-check-ready-banner__dismiss {
            position: absolute;
            top: 10px;
            right: 10px;
          }
        }
      `}</style>

      {enterpriseModalOpen && (
        <EnterpriseSetupModal onClose={() => setEnterpriseModalOpen(false)} />
      )}

      {addToTeamModalOpen && (
        <AddToTeamModal
          onClose={() => setAddToTeamModalOpen(false)}
          onContinue={handleAddToTeamContinue}
        />
      )}

      {inviteModalOpen && (
        <InviteColleaguesModal
          inviteLink={ADD_TO_TEAM_LINK}
          copied={copied}
          onClose={() => setInviteModalOpen(false)}
          onCopy={handleCopyInviteLink}
        />
      )}
    </>
  );
};

const EnterpriseSetupModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { t } = useTranslation();
  const handleDownload = useCallback((url: string) => {
    openInNewWindow(url);
  }, []);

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
      aria-labelledby="enterprise-setup-title"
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
          maxWidth: 860,
          borderRadius: 16,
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
                color: "#5B5FC7",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Building24Regular />
            </div>
            <div style={{ minWidth: 0 }}>
              <div
                id="enterprise-setup-title"
                style={{ fontSize: 20, fontWeight: 700, color: tokens.colorNeutralForeground1, lineHeight: 1.25 }}
              >
                {t("enterpriseSetup")}
              </div>
              <div
                style={{
                  marginTop: 4,
                  fontSize: 14,
                  color: "#6b6b80",
                  lineHeight: 1.4,
                }}
              >
                {t("chooseHowYouWantToDeploySafetyCheckAcrossYourOrganization")}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label={t("closeEnterpriseSetup")}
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

        <div
          style={{
            padding: "8px 24px 24px",
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 16,
          }}
        >
          <EnterpriseDeployCard
            illustration={<DeploySelectedUsersIllustration />}
            title={t("deployToSelectedUsers")}
            description={t("startWithAPilotGroupAndExpandGradually")}
            downloadLabel={t("downloadInstructions")}
            downloadUrl={DEPLOY_SELECTED_USERS_PDF}
            onDownload={handleDownload}
          />
          <EnterpriseDeployCard
            illustration={<DeployEveryoneIllustration />}
            title={t("deployToEveryone")}
            description={t("makeSafetyCheckAvailableAcrossYourOrganization")}
            downloadLabel={t("downloadInstructions")}
            downloadUrl={DEPLOY_EVERYONE_PDF}
            onDownload={handleDownload}
          />
        </div>

       
      </div>
    </div>
  </>
  );
};

const EnterpriseDeployCard: React.FC<{
  illustration: React.ReactNode;
  title: string;
  description: string;
  downloadLabel: string;
  downloadUrl: string;
  onDownload: (url: string) => void;
}> = ({ illustration, title, description, downloadLabel, downloadUrl, onDownload }) => (
  <div
    style={{
      border: "1px solid " + tokens.colorNeutralStroke1,
      borderRadius: 14,
      padding: "18px 18px 16px",
      backgroundColor: tokens.colorNeutralBackground1,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      textAlign: "center",
      minHeight: 280,
    }}
  >
    <div
      style={{
        height: 120,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 14,
      }}
    >
      {illustration}
    </div>
    <div style={{ fontSize: 16, fontWeight: 700, color: tokens.colorNeutralForeground1, marginBottom: 6 }}>
      {title}
    </div>
    <div
      style={{
        fontSize: 13,
        color: "#6b6b80",
        lineHeight: 1.45,
        marginBottom: 18,
        maxWidth: 260,
      }}
    >
      {description}
    </div>
    <button
      type="button"
      onClick={() => onDownload(downloadUrl)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        padding: "10px 16px",
        fontSize: 13,
        fontWeight: 700,
        color: "#5B5FC7",
        backgroundColor: tokens.colorNeutralBackground1,
        border: "1.5px solid rgba(91, 95, 199, 0.55)",
        borderRadius: 10,
        cursor: "pointer",
        marginTop: "auto",
      }}
    >
      <ArrowDownload24Regular />
      {downloadLabel}
    </button>
  </div>
);

const DeploySelectedUsersIllustration: React.FC = () => (
  <img
    src={teamPng}
    alt=""
    aria-hidden="true"
    style={{ width: 140, height: 110, objectFit: "contain", display: "block" }}
  />
);

const DeployEveryoneIllustration: React.FC = () => (
  <svg
    width="150"
    height="110"
    viewBox="0 0 150 110"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <ellipse cx="34" cy="92" rx="16" ry="10" fill="#8fd18f" />
    <ellipse cx="116" cy="92" rx="16" ry="10" fill="#8fd18f" />
    <rect x="18" y="58" width="10" height="28" rx="2" fill="#5cb85c" />
    <rect x="122" y="58" width="10" height="28" rx="2" fill="#5cb85c" />
    <circle cx="23" cy="52" r="14" fill="#7ed37e" />
    <circle cx="127" cy="52" r="14" fill="#7ed37e" />
    <rect x="48" y="28" width="54" height="62" rx="6" fill="#5B5FC7" />
    <rect x="56" y="38" width="10" height="10" rx="2" fill="#ffffff" opacity="0.9" />
    <rect x="70" y="38" width="10" height="10" rx="2" fill="#ffffff" opacity="0.9" />
    <rect x="84" y="38" width="10" height="10" rx="2" fill="#ffffff" opacity="0.9" />
    <rect x="56" y="54" width="10" height="10" rx="2" fill="#ffffff" opacity="0.9" />
    <rect x="70" y="54" width="10" height="10" rx="2" fill="#ffffff" opacity="0.9" />
    <rect x="84" y="54" width="10" height="10" rx="2" fill="#ffffff" opacity="0.9" />
    <rect x="70" y="70" width="10" height="20" rx="2" fill="#ffffff" opacity="0.9" />
    <polygon points="75,12 42,30 108,30" fill="#4f35c6" />
  </svg>
);

const buttonBaseStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  padding: "10px 16px",
  fontSize: 13,
  fontWeight: 700,
  borderRadius: 10,
  cursor: "pointer",
  boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)",
  transition: "box-shadow 0.15s ease, border-color 0.15s ease",
  whiteSpace: "nowrap",
  height: 42,
};

const PrimaryActionButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ icon, label, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    style={{
      ...buttonBaseStyle,
      color: "white",
      backgroundColor: "#5B5FC7",
      border: "1.5px solid " + tokens.colorNeutralStroke1,
    }}
    onMouseEnter={(e) => {
      e.currentTarget.style.boxShadow = "0 4px 12px rgba(0, 0, 0, 0.1)";
      e.currentTarget.style.borderColor = "#a0a0ab";
    }}
    onMouseLeave={(e) => {
      e.currentTarget.style.boxShadow = "0 2px 8px rgba(0, 0, 0, 0.06)";
      e.currentTarget.style.borderColor = tokens.colorNeutralStroke1;
    }}
  >
    {icon}
    {label}
  </button>
);

const SecondaryActionButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}> = ({ icon, label, onClick, disabled = false }) => (
  <button
    type="button"
    onClick={disabled ? undefined : onClick}
    disabled={disabled}
    style={{
      ...buttonBaseStyle,
      color: "#5B5FC7",
      backgroundColor: tokens.colorNeutralBackground1,
      border: "1.5px solid rgba(91, 95, 199, 0.45)",
      boxShadow: "none",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.55 : 1,
    }}
    onMouseEnter={(e) => {
      if (disabled) return;
      e.currentTarget.style.borderColor = "#5B5FC7";
      e.currentTarget.style.boxShadow = "0 2px 8px rgba(0, 0, 0, 0.06)";
    }}
    onMouseLeave={(e) => {
      if (disabled) return;
      e.currentTarget.style.borderColor = "rgba(91, 95, 199, 0.45)";
      e.currentTarget.style.boxShadow = "none";
    }}
  >
    {icon}
    {label}
  </button>
);

export default SafetyCheckReadyBanner;

