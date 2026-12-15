import {
  tokens,
  Button,
} from "@fluentui/react-components";
import { Info16Regular, PersonAddRegular } from "@fluentui/react-icons";
import React, { useEffect, useRef, useState } from "react";
import { ADD_TO_TEAM_LINK } from "./AddToTeamModal";

// Shown in the personal tab when Safety Check is not installed in a team.
// Guides the user through the Teams "add to a team" dialogs.
// Arrow offsets match Team Board PersonalScopeNoTeamView: the Teams dialogs
// are the same size, so the measured positions stay unchanged.

const BRAND_COLOR = "#5B5FC7";
const GUIDE_COLOR = "#31af9c";
const APP_NAME = "Safety Check";

// Step 1 stays 7s (time to find and click Open); step 2 stays 8s more after that.
const GUIDE_STEP1_HIDE_MS = 7000;
const GUIDE_STEP2_HIDE_AFTER_STEP1_MS = 8000;

// Guides sit on the LEFT and point RIGHT at the Teams dialogs that open over the tab.
// This view only shows when the app is opened from the Teams left app bar, so the tab gets
// the full window width and Teams centres both dialogs in it: there is always room on the left.
// Each guide's right edge is placed just before its dialog's left edge, measured from the
// tab centre in CSS px (measured on Teams desktop at 125% display scaling):
// - Step 1 ("app details" dialog, ~900px wide, Open button near its top).
// - Step 2 ("Let's go" dialog, ~520px wide, channel list near its bottom).
const GUIDE_ARROW_STYLES = `
@keyframes personalScopeArrowMovement {
  from { transform: translateX(0); }
  to { transform: translateX(16px); }
}
.personalScope-clickGuide,
.personalScope-clickGuideDescription {
  position: absolute;
  pointer-events: none;
  display: flex;
}
.personalScope-clickGuide {
  z-index: 1000;
  /* Just left of the app dialog (its left edge is ~471px left of centre), but never
     closer than ~222px to the tab's right edge, so the guide (~214px wide) can't be clipped. */
  right: min(calc(50% + 487px), calc(100% - 222px));
  /* Level with the app dialog's Open button; never above the top of the tab. */
  top: max(8px, calc(50% - 348px));
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.personalScope-clickGuideDescription {
  z-index: 1001;
  /* Just left of the "Let's go" dialog (its left edge is ~279px left of centre). */
  right: calc(50% + 300px);
  top: calc(50% + 120px);
  flex-direction: row;
  align-items: center;
  gap: 8px;
}
.personalScope-guideLabel {
  background-color: ${GUIDE_COLOR};
  color: #fff;
  font-weight: 700;
  text-align: left;
  border-radius: 6px;
  box-shadow: 0 0 17px #a0a0a0e6;
}
.personalScope-clickGuide .personalScope-guideLabel {
  font-size: 16px;
  line-height: 22px;
  padding: 8px 12px;
  white-space: nowrap;
}
.personalScope-clickGuideDescription .personalScope-guideLabel {
  font-size: 16px;
  line-height: 22px;
  padding: 8px 12px;
  max-width: 190px;
}
.personalScope-pointingArrow {
  flex-shrink: 0;
  width: 46px;
  height: 36px;
  animation: personalScopeArrowMovement 0.8s ease-in-out 0s infinite alternate;
}
`;

/** Short, thick filled arrow pointer, pointing right (towards the Teams dialog). */
const PointingArrow = ({ title }: { title: string }) => (
  <svg
    className="personalScope-pointingArrow"
    viewBox="0 0 36 28"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label={title}
  >
    <title>{title}</title>
    <rect x="0" y="9" width="18" height="10" rx="2" fill={GUIDE_COLOR} />
    <polygon points="16,2 36,14 16,26" fill={GUIDE_COLOR} />
  </svg>
);

// Left of the app-details dialog, one line: text + arrow pointing right at its Open button.
const GuideStep1 = () => (
  <div className="personalScope-clickGuide" aria-hidden>
    <span className="personalScope-guideLabel">1) Click Open / Add</span>
    <PointingArrow title="First click Open" />
  </div>
);

// Left of the "Let's go" dialog, one line: text + arrow pointing right at the channel list.
const GuideStep2 = () => (
  <div className="personalScope-clickGuideDescription" aria-hidden>
    <span className="personalScope-guideLabel">
      2) Select a team and channel
    </span>
    <PointingArrow title="Then select a team and channel" />
  </div>
);

/** Curved, dashed connector arrow between the illustration tiles. */
const ConnectorArrow = () => (
  <svg width="44" height="24" viewBox="0 0 44 24" aria-hidden>
    <path
      d="M2 16 C 14 2, 28 2, 36 12"
      fill="none"
      stroke="#9AA0E8"
      strokeWidth="2.5"
      strokeDasharray="4 4"
      strokeLinecap="round"
    />
    <polygon points="33,6 42,15 31,17" fill="#9AA0E8" />
  </svg>
);

/** Microsoft Teams logo: two people behind a "T" tile, in Teams purples. */
const TeamsLogo = () => (
  <svg width="70" height="66" viewBox="0 0 96 90" aria-hidden>
    <circle cx="79" cy="22" r="11" fill="#5059C9" />
    <rect x="62" y="37" width="32" height="36" rx="12" fill="#5059C9" />
    <circle cx="52" cy="17" r="15" fill="#7B83EB" />
    <rect x="30" y="36" width="46" height="48" rx="15" fill="#7B83EB" />
    <rect x="4" y="25" width="46" height="46" rx="7" fill="#4B53BC" />
    <rect x="14" y="35" width="26" height="7" rx="1" fill="#fff" />
    <rect x="23.5" y="35" width="7" height="27" rx="1" fill="#fff" />
  </svg>
);

/** Purple rounded mark: white shield with an exclamation. */
const SafetyCheckMark = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
    <rect width="40" height="40" rx="10" fill={BRAND_COLOR} />
    <path
      d="M20 9.2l9 3.4v7.1c0 5.6-3.8 9.4-9 11.5-5.2-2.1-9-5.9-9-11.5v-7.1l9-3.4z"
      fill="#fff"
    />
    <rect x="18.55" y="16.2" width="2.9" height="8.2" rx="1.2" fill={BRAND_COLOR} />
    <circle cx="20" cy="27.6" r="1.7" fill={BRAND_COLOR} />
  </svg>
);

const illustrationTile: React.CSSProperties = {
  width: 72,
  height: 72,
  borderRadius: 16,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

/** Decorative graphic: Microsoft Teams -> Safety Check -> your team. */
const SetupIllustration = () => (
  <div
    aria-hidden
    style={{
      width: "100%",
      maxWidth: 400,
      backgroundColor: "#FAFAFC",
      borderRadius: 8,
      padding: "28px 12px",
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 10,
    }}
  >
    <div style={illustrationTile}>
      <TeamsLogo />
    </div>
    <ConnectorArrow />
    <div
      style={{
        position: "relative",
        width: 88,
        height: 72,
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 14,
          width: 56,
          height: 44,
          borderRadius: 10,
          backgroundColor: tokens.colorNeutralBackground1,
          border: "1px solid #E3E5F4",
          boxShadow: "0 4px 12px rgba(91, 95, 199, 0.12)",
          padding: "10px 8px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            height: 4,
            width: 28,
            borderRadius: 2,
            backgroundColor: "#E3E5F4",
            marginBottom: 6,
          }}
        />
        <div
          style={{
            height: 4,
            width: 18,
            borderRadius: 2,
            backgroundColor: "#E3E5F4",
          }}
        />
      </div>
      <div
        style={{
          position: "absolute",
          right: 0,
          top: 8,
          width: 48,
          height: 48,
          borderRadius: 12,
          backgroundColor: tokens.colorNeutralBackground1,
          border: "1px solid #E3E5F4",
          boxShadow: "0 4px 12px rgba(91, 95, 199, 0.18)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <SafetyCheckMark size={36} />
      </div>
    </div>
    <ConnectorArrow />
    <div
      style={{
        ...illustrationTile,
        borderRadius: "50%",
        backgroundColor: "#E8EBFA",
      }}
    >
      <svg width="44" height="30" viewBox="0 0 44 30" aria-hidden>
        <circle cx="22" cy="8" r="7" fill={BRAND_COLOR} />
        <rect x="11" y="16" width="22" height="13" rx="6.5" fill={BRAND_COLOR} />
        <circle cx="7" cy="12" r="5" fill={BRAND_COLOR} />
        <rect x="0" y="19" width="14" height="10" rx="5" fill={BRAND_COLOR} />
        <circle cx="37" cy="12" r="5" fill={BRAND_COLOR} />
        <rect x="30" y="19" width="14" height="10" rx="5" fill={BRAND_COLOR} />
      </svg>
    </div>
  </div>
);

interface PersonalScopeInstallWelcomeProps {
  teamsApp?: { openLink?: (link: string) => void };
}

const PersonalScopeInstallWelcome: React.FC<PersonalScopeInstallWelcomeProps> = ({
  teamsApp,
}) => {
  const [showGuideStep1, setShowGuideStep1] = useState(false);
  const [showGuideStep2, setShowGuideStep2] = useState(false);
  const guideTimersRef = useRef<{
    step1?: ReturnType<typeof setTimeout>;
    step2?: ReturnType<typeof setTimeout>;
  }>({});

  const clearGuideTimers = () => {
    const { step1, step2 } = guideTimersRef.current;
    if (step1) clearTimeout(step1);
    if (step2) clearTimeout(step2);
    guideTimersRef.current = {};
  };

  useEffect(() => {
    return () => {
      const { step1, step2 } = guideTimersRef.current;
      if (step1) clearTimeout(step1);
      if (step2) clearTimeout(step2);
    };
  }, []);

  const handleAddToTeam = () => {
    clearGuideTimers();
    setShowGuideStep1(true);
    setShowGuideStep2(true);

    guideTimersRef.current.step1 = setTimeout(() => {
      setShowGuideStep1(false);
      guideTimersRef.current.step2 = setTimeout(() => {
        setShowGuideStep2(false);
      }, GUIDE_STEP2_HIDE_AFTER_STEP1_MS);
    }, GUIDE_STEP1_HIDE_MS);

    try {
      if (typeof teamsApp?.openLink === "function") {
        teamsApp.openLink(ADD_TO_TEAM_LINK);
      } else {
        window.open(ADD_TO_TEAM_LINK, "_blank", "noopener,noreferrer");
      }
    } catch {
      window.open(ADD_TO_TEAM_LINK, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        minHeight: "98vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tokens.colorNeutralBackground3,
        padding: "32px 24px",
        boxSizing: "border-box",
      }}
    >
      <style>{GUIDE_ARROW_STYLES}</style>

      {showGuideStep1 && <GuideStep1 />}
      {showGuideStep2 && <GuideStep2 />}

      <div
        style={{
          width: "100%",
          maxWidth: "520px",
          backgroundColor: tokens.colorNeutralBackground1,
          border: "1px solid #E1E1E1",
          borderRadius: "12px",
          boxShadow: "0 4px 16px rgba(0, 0, 0, 0.08)",
          padding: "28px 28px 24px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            paddingBottom: "16px",
          }}
        >
          <SafetyCheckMark size={40} />
          <span
            style={{
              fontSize: "16px",
              fontWeight: 700,
              color: "#1a1a1a",
              lineHeight: "22px",
            }}
          >
            {APP_NAME}
          </span>
        </div>

        <div style={{ borderTop: "1px solid #E1E1E1", margin: "0 0 24px" }} />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: "16px",
            marginBottom: "24px",
          }}
        >
          <SetupIllustration />
          <h2
            style={{
              margin: 0,
              fontSize: "20px",
              fontWeight: 700,
              color: "#1a1a1a",
              lineHeight: "26px",
            }}
          >
            Add Safety Check to a team
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: "14px",
              lineHeight: "20px",
              color: "#616161",
              maxWidth: "360px",
            }}
          >
            Send safety checks and emergency alerts to your team.
          </p>
        </div>

        <Button
          appearance="primary"
          icon={<PersonAddRegular style={{ color: "#fff" }} />}
          onClick={handleAddToTeam}
          data-track-module="GetStarted"
          data-track-action="Add to a Team"
          style={{
            width: "100%",
            minHeight: "44px",
            backgroundColor: BRAND_COLOR,
            borderColor: BRAND_COLOR,
            color: "#fff",
            borderRadius: "8px",
            fontWeight: 600,
            fontSize: "15px",
            marginBottom: "16px",
          }}
        >
          Add to a team
        </Button>

        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "10px",
            backgroundColor: "#EEF0FA",
            borderRadius: "8px",
            padding: "12px 14px",
          }}
        >
          <Info16Regular
            style={{ color: BRAND_COLOR, flexShrink: 0, marginTop: "2px" }}
            aria-hidden
          />
          <span
            style={{
              fontSize: "13px",
              lineHeight: "18px",
              color: "#424242",
              textAlign: "left",
            }}
          >
            Next, click <strong>Open</strong> and select a team and channel.
          </span>
        </div>
      </div>
    </div>
  );
};

export default PersonalScopeInstallWelcome;
