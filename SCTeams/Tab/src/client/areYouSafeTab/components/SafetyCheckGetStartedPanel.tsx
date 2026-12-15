import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  tokens, Spinner } from "@fluentui/react-components";
import {
  ArrowCircleRight20Regular,
  ArrowRight20Regular,
  Checkmark16Filled,
  CheckmarkCircle20Filled,
  Dismiss24Regular,
  Send24Regular,
  ShieldCheckmark24Regular,
  Warning16Regular,
  CheckmarkCircle16Regular,
} from "@fluentui/react-icons";
import { submitSafetyCheckComment, trackSafetyCheckResponse } from "../service/botService";
import {
  getSafetyCheckOnboardingProgress,
  saveSafetyCheckOnboardingProgress,
  type SafetyCheckOnboardingProgress,
} from "../safetyCheckOnboarding";
import { useTranslation } from "../utils/translations";

export const FIRST_SAFETY_CHECK_TITLE = "Fire Drill";

interface SafetyCheckGetStartedPanelProps {
  open: boolean;
  userName: string;
  userAadObjId: string;
  teamId: string;
  hasCreatedIncident: boolean;
  incidentId: number | null;
  incidentTitle?: string;
  onClose: () => void;
  onCreateSafetyCheck: (title: string) => void;
  onGoToDashboard: () => void;
  /** When false, renders as a centered page card with no close button or backdrop dismiss. */
  dismissible?: boolean;
}

const PROGRESS_ACTIVE = "#4f35c6";
const PROGRESS_COMPLETE = "#107c10";
const BODY_BG = tokens.colorNeutralBackground3;

const STEPS = [
  { step: 1 as const, label: "Create a safety check", shortLabel: "Create" },
  { step: 2 as const, label: "Respond", shortLabel: "Respond" },
  { step: 3 as const, label: "Monitor", shortLabel: "Monitor" },
];

const SafetyCheckGetStartedPanel: React.FC<SafetyCheckGetStartedPanelProps> = ({
  open,
  userName,
  userAadObjId,
  teamId,
  hasCreatedIncident,
  incidentId,
  incidentTitle,
  onClose,
  onCreateSafetyCheck,
  onGoToDashboard,
  dismissible = false,
}) => {
  const { t } = useTranslation();
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [step1Complete, setStep1Complete] = useState(false);
  const [step1Loading, setStep1Loading] = useState(false);
  const [showStep1SuccessText, setShowStep1SuccessText] = useState(false);

  const [selectedResponse, setSelectedResponse] = useState<
    "I am safe" | "I need assistance" | null
  >(null);
  const [commentText, setCommentText] = useState("");
  const [commentSent, setCommentSent] = useState(false);
  const [commentSending, setCommentSending] = useState(false);

  const [safetyCheckTitle, setSafetyCheckTitle] = useState(FIRST_SAFETY_CHECK_TITLE);
  const [titleRequiredError, setTitleRequiredError] = useState(false);
  const [safetyCounts, setSafetyCounts] = useState({
    notResponded: 0,
    safe: 0,
    needAssistance: 0,
  });
  /** Avoid double-posting while waiting for incidentId after create. */
  const trackedResponseKeyRef = useRef<string | null>(null);
  const pendingCommentRef = useRef<string | null>(null);

  const persistProgress = useCallback(
    (updates: Partial<SafetyCheckOnboardingProgress>) => {
      const saved = getSafetyCheckOnboardingProgress(userAadObjId, teamId);
      saveSafetyCheckOnboardingProgress(userAadObjId, teamId, {
        currentStep: updates.currentStep ?? saved?.currentStep ?? 1,
        selectedResponse:
          updates.selectedResponse !== undefined
            ? updates.selectedResponse
            : saved?.selectedResponse,
        commentSent:
          updates.commentSent !== undefined
            ? updates.commentSent
            : saved?.commentSent,
        commentText:
          updates.commentText !== undefined
            ? updates.commentText
            : saved?.commentText,
        safetyCheckTitle:
          updates.safetyCheckTitle !== undefined
            ? updates.safetyCheckTitle
            : saved?.safetyCheckTitle,
        incidentId:
          updates.incidentId !== undefined
            ? updates.incidentId
            : saved?.incidentId,
      });
    },
    [userAadObjId, teamId],
  );

  const resolvedIncidentId =
    incidentId ??
    getSafetyCheckOnboardingProgress(userAadObjId, teamId)?.incidentId ??
    null;

  const applySafetyCountsForResponse = (
    response: "I am safe" | "I need assistance" | null,
    step1Done: boolean,
  ) => {
    if (response === "I am safe") {
      return { notResponded: 0, safe: 1, needAssistance: 0 };
    }
    if (response === "I need assistance") {
      return { notResponded: 0, safe: 0, needAssistance: 1 };
    }
    if (step1Done) {
      return { notResponded: 1, safe: 0, needAssistance: 0 };
    }
    return { notResponded: 0, safe: 0, needAssistance: 0 };
  };

  useEffect(() => {
    if (!open) return;

    const saved = getSafetyCheckOnboardingProgress(userAadObjId, teamId);
    const savedStep = saved?.currentStep ?? 1;
    const step1Done = hasCreatedIncident || savedStep >= 2;
    const initialStep: 1 | 2 | 3 =
      hasCreatedIncident && savedStep < 2 ? 2 : savedStep;
    const restoredResponse = saved?.selectedResponse ?? null;

    setCurrentStep(initialStep);
    setStep1Complete(step1Done);
    setStep1Loading(false);
    setShowStep1SuccessText(step1Done);
    setSafetyCheckTitle(
      incidentTitle?.trim() ||
        saved?.safetyCheckTitle ||
        FIRST_SAFETY_CHECK_TITLE,
    );
    setTitleRequiredError(false);
    setSelectedResponse(restoredResponse);
    setCommentText(saved?.commentText ?? "");
    setCommentSent(saved?.commentSent ?? false);
    setCommentSending(false);
    setSafetyCounts(applySafetyCountsForResponse(restoredResponse, step1Done));
  }, [open, userAadObjId, teamId, incidentTitle]);

  useEffect(() => {
    if (!open || !incidentTitle?.trim()) return;
    setSafetyCheckTitle(incidentTitle.trim());
  }, [open, incidentTitle]);

  useEffect(() => {
    if (!open) return;

    const saved = getSafetyCheckOnboardingProgress(userAadObjId, teamId);
    const savedStep = saved?.currentStep ?? 1;
    const step1Done = hasCreatedIncident || savedStep >= 2;
    const initialStep: 1 | 2 | 3 =
      hasCreatedIncident && savedStep < 2 ? 2 : savedStep;

    setCurrentStep(initialStep);
    setStep1Complete(step1Done);
    setShowStep1SuccessText(step1Done);
    setSafetyCounts((prev) => {
      const restoredResponse = saved?.selectedResponse ?? null;
      if (hasCreatedIncident && savedStep < 2) {
        return {
          ...prev,
          notResponded: Math.max(prev.notResponded, 1),
        };
      }
      return applySafetyCountsForResponse(restoredResponse, step1Done);
    });
  }, [hasCreatedIncident, open, userAadObjId, teamId]);

  useEffect(() => {
    if (!open) return;
    if (!hasCreatedIncident) return;
    setStep1Loading(false);
    setStep1Complete(true);
    setShowStep1SuccessText(true);
    setSafetyCounts((prev) => ({
      ...prev,
      notResponded: Math.max(prev.notResponded, 1),
    }));
    setCurrentStep(2);
    persistProgress({
      currentStep: 2,
      safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
    });
  }, [hasCreatedIncident, open, persistProgress, safetyCheckTitle]);

  useEffect(() => {
    if (!step1Loading) return;
    const timer = window.setTimeout(() => {
      setStep1Loading(false);
    }, 90000);
    return () => window.clearTimeout(timer);
  }, [step1Loading]);

  // Persist ID as soon as create finishes (step 2 can open before this exists).
  useEffect(() => {
    if (!open || !incidentId) return;
    persistProgress({ incidentId });
  }, [open, incidentId, persistProgress]);

  // Flush response/comment once incidentId is available.
  useEffect(() => {
    if (!open || !resolvedIncidentId || !selectedResponse) return;

    const responseKey = `${resolvedIncidentId}:${selectedResponse}`;
    if (trackedResponseKeyRef.current !== responseKey) {
      trackedResponseKeyRef.current = responseKey;
      void trackSafetyCheckResponse({
        incId: resolvedIncidentId,
        teamId,
        userAadObjId,
        responseOption: selectedResponse,
      });
    }

    const pendingComment = pendingCommentRef.current;
    if (!pendingComment) return;

    pendingCommentRef.current = null;
    void submitSafetyCheckComment({
      incId: resolvedIncidentId,
      userAadObjId,
      comment: pendingComment,
    }).then((result) => {
      if (!result?.success) {
        pendingCommentRef.current = pendingComment;
        return;
      }
      setCommentSent(true);
      setCommentSending(false);
      persistProgress({
        currentStep: 2,
        selectedResponse,
        commentSent: true,
        commentText: pendingComment,
        safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
        incidentId: resolvedIncidentId,
      });
    });
  }, [
    open,
    resolvedIncidentId,
    selectedResponse,
    teamId,
    userAadObjId,
    persistProgress,
    safetyCheckTitle,
  ]);

  const handleSafetyCheckTitleChange = (value: string) => {
    setSafetyCheckTitle(value);
    if (value.trim()) setTitleRequiredError(false);
  };

  const handleCreateSafetyCheck = () => {
    const trimmedTitle = safetyCheckTitle.trim();
    if (step1Loading) return;
    if (hasCreatedIncident) return;
    if (!trimmedTitle) {
      setTitleRequiredError(true);
      window.requestAnimationFrame(() => {
        document.getElementById("safety-check-title-input")?.focus();
      });
      return;
    }
    setTitleRequiredError(false);
    persistProgress({
      currentStep: 1,
      safetyCheckTitle: trimmedTitle,
    });
    setStep1Loading(true);
    onCreateSafetyCheck(trimmedTitle);
  };

  const handleRecordResponse = (
    responseOption: "I am safe" | "I need assistance",
  ) => {
    if (selectedResponse) return;

    // Update the onboarding UI immediately; API flushes when incidentId arrives.
    setSelectedResponse(responseOption);
    if (responseOption === "I am safe") {
      setSafetyCounts({ notResponded: 0, safe: 1, needAssistance: 0 });
    } else {
      setSafetyCounts({ notResponded: 0, safe: 0, needAssistance: 1 });
    }
    persistProgress({
      currentStep: 2,
      selectedResponse: responseOption,
      safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
      incidentId: resolvedIncidentId,
    });
  };

  const handleSendComment = async () => {
    const trimmedComment = commentText.trim();
    if (!trimmedComment || commentSent || commentSending) return;
    if (!selectedResponse) return;

    setCommentSending(true);
    persistProgress({
      currentStep: 2,
      selectedResponse,
      commentText: trimmedComment,
      safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
      incidentId: resolvedIncidentId,
    });

    if (!resolvedIncidentId) {
      pendingCommentRef.current = trimmedComment;
      return;
    }

    const result = await submitSafetyCheckComment({
      incId: resolvedIncidentId,
      userAadObjId,
      comment: trimmedComment,
    });
    setCommentSending(false);

    if (!result?.success) return;
    setCommentSent(true);
    persistProgress({
      currentStep: 2,
      selectedResponse,
      commentSent: true,
      commentText: trimmedComment,
      safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
      incidentId: resolvedIncidentId,
    });
  };

  const handleGoToMonitor = () => {
    if (!selectedResponse) return;
    setCurrentStep(3);
    persistProgress({
      currentStep: 3,
      selectedResponse,
      commentSent,
      commentText: commentText.trim() || undefined,
      safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
    });
  };

  const handleGoBackToRespond = () => {
    setSelectedResponse(null);
    setCommentText("");
    setCommentSent(false);
    setCommentSending(false);
    trackedResponseKeyRef.current = null;
    pendingCommentRef.current = null;
    setSafetyCounts({ notResponded: 1, safe: 0, needAssistance: 0 });
    setCurrentStep(2);
    persistProgress({
      currentStep: 2,
      selectedResponse: null,
      commentSent: false,
      commentText: "",
      safetyCheckTitle: safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE,
      incidentId: resolvedIncidentId,
    });
  };

  if (!open) return null;

  const displayName = userName || "You";
  const greetingName = displayName.split(" ")[0] || displayName;

  const step1Done = step1Complete || hasCreatedIncident;
  const step2Done = selectedResponse !== null;

  const card = (
    <div
      style={{
        width: "100%",
        maxWidth: 720,
        maxHeight: dismissible ? "90vh" : undefined,
        borderRadius: 16,
        overflow: "hidden",
        boxShadow: "0 8px 32px rgba(0, 0, 0, 0.12)",
        backgroundColor: tokens.colorNeutralBackground1,
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Purple welcome header */}
      <div
        style={{
          backgroundColor: "#5B5FC7",
          padding: "28px 32px 24px",
          position: "relative",
        }}
      >
        {dismissible && (
          <button
            type="button"
            aria-label="Close get started panel"
            data-track-module="GetStarted"
            data-track-action="Close Get Started Panel"
            data-track-step={String(currentStep)}
            onClick={onClose}
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              border: 0,
              background: "transparent",
              cursor: "pointer",
              color: "rgba(255,255,255,0.85)",
              padding: 4,
              lineHeight: 1,
            }}
          >
            <Dismiss24Regular />
          </button>
        )}
        <h2
          style={{
            margin: "0 0 8px",
            fontSize: 28,
            fontWeight: 700,
            color: "#ffffff",
            lineHeight: 1.25,
          }}
        >
          Hi, {greetingName} 👋
        </h2>
        <p
          style={{
            margin: 0,
            fontSize: 15,
            color: "rgba(255,255,255,0.8)",
            lineHeight: 1.45,
          }}
        >
          Send a safety check to yourself to see how it works.
        </p>
      </div>

      {/* Horizontal stepper */}
      <HorizontalStepper
        currentStep={currentStep}
        step1Done={step1Done}
        step2Done={step2Done}
      />

      {/* Step content */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "24px 32px 32px",
          backgroundColor: BODY_BG,
        }}
      >
        {currentStep === 1 && (
          <StepCreate
            displayName={displayName}
            title={safetyCheckTitle}
            onTitleChange={handleSafetyCheckTitleChange}
            titleError={
              titleRequiredError
                ? t("titleIsRequired") || "* Title is required"
                : ""
            }
            step1Loading={step1Loading}
            step1Complete={step1Done}
            showStep1SuccessText={showStep1SuccessText}
            onCreate={handleCreateSafetyCheck}
            onGoToDashboard={onGoToDashboard}
          />
        )}
        {currentStep === 2 && (
          <StepRespond
            displayName={displayName}
            safetyCheckTitle={safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE}
            selectedResponse={selectedResponse}
                commentText={commentText}
                commentSent={commentSent}
                commentSending={commentSending}
                onCommentChange={setCommentText}
            onRecordResponse={handleRecordResponse}
            onSendComment={handleSendComment}
            onGoToMonitor={handleGoToMonitor}
          />
        )}
        {currentStep === 3 && (
          <StepMonitor
            displayName={displayName}
            safetyCheckTitle={safetyCheckTitle.trim() || FIRST_SAFETY_CHECK_TITLE}
            selectedResponse={selectedResponse}
            commentText={commentText}
            commentSent={commentSent}
            safetyCounts={safetyCounts}
            onGoToDashboard={onGoToDashboard}
            onGoBack={handleGoBackToRespond}
          />
        )}
      </div>
    </div>
  );

  if (!dismissible) {
    return (
      <div
        style={{
          minHeight: "98vh",
          backgroundColor: BODY_BG,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
          boxSizing: "border-box",
        }}
      >
        {card}
      </div>
    );
  }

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
        aria-label="Get started with Safety Check"
        aria-modal="true"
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
        <div style={{ pointerEvents: "auto", width: "100%", display: "flex", justifyContent: "center" }}>
          {card}
        </div>
      </div>
    </>
  );
};

const HorizontalStepper: React.FC<{
  currentStep: 1 | 2 | 3;
  step1Done: boolean;
  step2Done: boolean;
}> = ({ currentStep, step1Done, step2Done }) => {
  const getStepStatus = (step: 1 | 2 | 3): "complete" | "active" | "upcoming" => {
    if (step === 1) {
      if (step1Done) return "complete";
      if (currentStep === 1) return "active";
      return "upcoming";
    }
    if (step === 2) {
      if (step2Done && currentStep > 2) return "complete";
      if (step2Done && currentStep === 2) return "active";
      if (currentStep === 2) return "active";
      if (step1Done && currentStep > 2) return "complete";
      return "upcoming";
    }
    if (step === 3) {
      if (currentStep === 3) return "active";
      return "upcoming";
    }
    return "upcoming";
  };

  return (
    <div
      style={{
        display: "flex",
        backgroundColor: tokens.colorNeutralBackground1,
        borderBottom: "1px solid " + tokens.colorNeutralStroke1,
      }}
    >
      {STEPS.map(({ step, label, shortLabel }) => {
        const status = getStepStatus(step);
        const isComplete = status === "complete";
        const isActive = status === "active";

        const circleBg = isComplete
          ? PROGRESS_COMPLETE
          : isActive
            ? PROGRESS_ACTIVE
            : tokens.colorNeutralBackground3;
        const circleColor = isComplete || isActive ? "#ffffff" : tokens.colorNeutralForeground2;
        const labelColor = isComplete
          ? PROGRESS_COMPLETE
          : isActive
            ? PROGRESS_ACTIVE
            : tokens.colorNeutralForeground2;

        return (
          <div
            key={step}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              padding: "16px 8px 0",
              position: "relative",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: "50%",
                  backgroundColor: circleBg,
                  color: circleColor,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  fontSize: 13,
                  flexShrink: 0,
                }}
              >
                {isComplete ? (
                  <Checkmark16Filled />
                ) : (
                  step
                )}
              </div>
              <span
                className="stepper-label-full"
                style={{
                  fontSize: 13,
                  fontWeight: isActive ? 600 : 500,
                  color: labelColor,
                  lineHeight: 1.3,
                  textAlign: "center",
                }}
              >
                {label}
              </span>
              <span
                className="stepper-label-short"
                style={{
                  fontSize: 13,
                  fontWeight: isActive ? 600 : 500,
                  color: labelColor,
                  lineHeight: 1.3,
                  display: "none",
                }}
              >
                {shortLabel}
              </span>
            </div>
            {isActive && (
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  left: "10%",
                  right: "10%",
                  height: 3,
                  backgroundColor: PROGRESS_ACTIVE,
                  borderRadius: "3px 3px 0 0",
                }}
              />
            )}
          </div>
        );
      })}
      <style>{`
        @media (max-width: 480px) {
          .stepper-label-full { display: none !important; }
          .stepper-label-short { display: inline !important; }
        }
      `}</style>
    </div>
  );
};

const OrSeparator: React.FC = () => (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      gap: 12,
      margin: "24px 0 20px",
    }}
  >
    <div style={{ flex: 1, height: 1, backgroundColor: tokens.colorNeutralStroke1 }} />
    <span style={{ fontSize: 13, color: tokens.colorNeutralForeground2 }}>or</span>
    <div style={{ flex: 1, height: 1, backgroundColor: tokens.colorNeutralStroke1 }} />
  </div>
);

const DashboardSkipLink: React.FC<{
  onClick: () => void;
  dataTrackStep: "1" | "2" | "3";
}> = ({ onClick, dataTrackStep }) => (
  <div style={{ textAlign: "center" }}>
    <button
      type="button"
      data-track-module="GetStarted"
      data-track-action="Take Me To Dashboard"
      data-track-step={dataTrackStep}
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        fontSize: 15,
        fontWeight: 600,
        color: "#5B5FC7",
        background: "none",
        border: "none",
        cursor: "pointer",
        padding: "4px 8px",
      }}
    >
      <ArrowCircleRight20Regular />
      Take me to the Dashboard
    </button>
    <p
      style={{
        margin: "8px 0 0",
        fontSize: 13,
        color: tokens.colorNeutralForeground2,
        lineHeight: 1.45,
      }}
    >
      You can create a safety check anytime from the Dashboard.
    </p>
  </div>
);

const StepCreate: React.FC<{
  displayName: string;
  title: string;
  onTitleChange: (value: string) => void;
  titleError: string;
  step1Loading: boolean;
  step1Complete: boolean;
  showStep1SuccessText: boolean;
  onCreate: () => void;
  onGoToDashboard: () => void;
}> = ({
  displayName,
  title,
  onTitleChange,
  titleError,
  step1Loading,
  step1Complete,
  showStep1SuccessText,
  onCreate,
  onGoToDashboard,
}) => (
  <div>
    <h3 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 700, color: tokens.colorNeutralForeground1 }}>
      Create a safety check
    </h3>
    <p style={{ margin: "0 0 24px", fontSize: 14, color: "#6b6b80", lineHeight: 1.5 }}>
      Send one to yourself to experience the full workflow.
    </p>

    <EditableField
      label="TITLE"
      value={title}
      onChange={onTitleChange}
      disabled={step1Complete || step1Loading}
      required
      error={titleError}
    />
    <PreviewField label="RECIPIENT" value={displayName} />

    <button
      type="button"
      data-track-module="GetStarted"
      data-track-action="Create First Safety Check"
      data-track-step="1"
      onClick={onCreate}
      disabled={step1Complete || step1Loading}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        width: "100%",
        marginTop: 8,
        padding: "12px 20px",
        fontSize: 15,
        fontWeight: 600,
        color: "white",
        backgroundColor: "#5B5FC7",
        border: "1.5px solid " + tokens.colorNeutralStroke1,
        borderRadius: 10,
        cursor: step1Complete || step1Loading ? "not-allowed" : "pointer",
        opacity: step1Complete || step1Loading ? 0.65 : 1,
      }}
    >
      {step1Loading ? (
        <>
          <Spinner size="tiny" /> Sending...
        </>
      ) : (
        <>
          <Send24Regular /> Create safety check
        </>
      )}
    </button>

    {showStep1SuccessText && (
      <SuccessAlert message="Your safety check sent successfully" />
    )}

    <OrSeparator />
    <DashboardSkipLink onClick={onGoToDashboard} dataTrackStep="1" />
  </div>
);

const StepRespond: React.FC<{
  displayName: string;
  safetyCheckTitle: string;
  selectedResponse: "I am safe" | "I need assistance" | null;
  commentText: string;
  commentSent: boolean;
  commentSending: boolean;
  onCommentChange: (value: string) => void;
  onRecordResponse: (option: "I am safe" | "I need assistance") => void;
  onSendComment: () => void;
  onGoToMonitor: () => void;
}> = ({
  displayName,
  safetyCheckTitle,
  selectedResponse,
  commentText,
  commentSent,
  commentSending,
  onCommentChange,
  onRecordResponse,
  onSendComment,
  onGoToMonitor,
}) => (
  <div>
    <h3 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 700, color: tokens.colorNeutralForeground1 }}>
      Respond to your safety check
    </h3>
    <p style={{ margin: "0 0 20px", fontSize: 14, color: "#6b6b80", lineHeight: 1.5 }}>
      This is how the safety check message appears to your recipients in chat. Tap
      either button to respond.
    </p>

    <div
      style={{
        border: "1px solid " + tokens.colorNeutralStroke1,
        borderRadius: 10,
        padding: 16,
        backgroundColor: tokens.colorNeutralBackground3,
        marginBottom: 16,
      }}
    >
      <p style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700, color: tokens.colorNeutralForeground1 }}>
        Hello!
      </p>
      <p style={{ margin: "0 0 16px", fontSize: 14, color: "#4b5563", lineHeight: 1.55 }}>
        This is a safety check from{" "}
        <strong style={{ color: PROGRESS_ACTIVE }}>{displayName}</strong>. We think
        you may be affected by{" "}
        <strong style={{ color: PROGRESS_ACTIVE }}>{safetyCheckTitle}</strong>.
        Mark yourself as safe, or ask for assistance.
      </p>

      <div style={{ display: "flex", gap: 10 }}>
        <OutlineActionButton
          icon={<CheckmarkCircle16Regular />}
          label="I am safe"
          disabled={selectedResponse !== null}
          dataTrackAction="I Am Safe"
          dataTrackStep="2"
          backgroundColor="#25a55f"
          textColor="#ffffff"
          borderColor="#25a55f"
          onClick={() => onRecordResponse("I am safe")}
        />
        <OutlineActionButton
          icon={<Warning16Regular />}
          label="I need assistance"
          disabled={selectedResponse !== null}
          dataTrackAction="I Need Assistance"
          dataTrackStep="2"
          backgroundColor="#d13438"
          textColor="#ffffff"
          borderColor="#d13438"
          onClick={() => onRecordResponse("I need assistance")}
        />
      </div>

      {selectedResponse !== null && (
        <div style={{ marginTop: 16 }}>
          <label
            style={{
              display: "block",
              fontSize: 11,
              fontWeight: 600,
              color: tokens.colorNeutralForeground2,
              letterSpacing: "0.04em",
              marginBottom: 6,
            }}
          >
            ADDITIONAL COMMENTS — optional
          </label>
          <textarea
            value={commentText}
            onChange={(e) => onCommentChange(e.target.value)}
            disabled={commentSent || commentSending}
            placeholder="e.g. need help with safe transport"
            rows={3}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "10px 12px",
              fontSize: 14,
              border: "1px solid " + tokens.colorNeutralStroke1,
              borderRadius: 8,
              resize: "vertical",
              fontFamily: "inherit",
              backgroundColor: commentSent ? tokens.colorNeutralBackground3 : tokens.colorNeutralBackground1,
            }}
          />
          <button
            type="button"
            data-track-module="GetStarted"
            data-track-action="Send Comment"
            data-track-step="2"
            onClick={onSendComment}
            disabled={commentSent || commentSending || !commentText.trim()}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              marginTop: 10,
              padding: "8px 16px",
              fontSize: 14,
              fontWeight: 600,
              color: tokens.colorNeutralForeground1,
              backgroundColor: tokens.colorNeutralBackground1,
              border: "1.5px solid " + tokens.colorNeutralStroke1,
              borderRadius: 8,
              cursor:
                commentSent || commentSending || !commentText.trim()
                  ? "not-allowed"
                  : "pointer",
              opacity:
                commentSent || commentSending || !commentText.trim() ? 0.6 : 1,
            }}
          >
            {commentSending ? (
              <>
                <Spinner size="tiny" /> Sending...
              </>
            ) : (
              <>
                <Send24Regular style={{ fontSize: 16 }} /> Send
              </>
            )}
          </button>
          {commentSent && <SuccessAlert message="Comment sent" />}
        </div>
      )}
    </div>

    <button
      type="button"
      data-track-module="GetStarted"
      data-track-action="See How Responses Are Tracked"
      data-track-step="2"
      onClick={onGoToMonitor}
      disabled={selectedResponse === null}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        width: "100%",
        padding: "12px 20px",
        fontSize: 15,
        fontWeight: 600,
        color: "white",
        backgroundColor: "#5B5FC7",
        border: "1.5px solid " + tokens.colorNeutralStroke1,
        borderRadius: 10,
        cursor: selectedResponse === null ? "not-allowed" : "pointer",
        opacity: selectedResponse === null ? 0.55 : 1,
      }}
    >
      <ArrowRight20Regular /> See how responses are tracked
    </button>
  </div>
);

const StepMonitor: React.FC<{
  displayName: string;
  safetyCheckTitle: string;
  selectedResponse: "I am safe" | "I need assistance" | null;
  commentText: string;
  commentSent: boolean;
  safetyCounts: { notResponded: number; safe: number; needAssistance: number };
  onGoToDashboard: () => void;
  onGoBack: () => void;
}> = ({
  displayName,
  safetyCheckTitle,
  selectedResponse,
  commentText,
  commentSent,
  safetyCounts,
  onGoToDashboard,
  onGoBack,
}) => (
  <div>
    <h3 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 700, color: tokens.colorNeutralForeground1 }}>
      Monitor safety check responses
    </h3>
    <p style={{ margin: "0 0 20px", fontSize: 14, color: "#6b6b80", lineHeight: 1.5 }}>
      Live response counts update as people reply. Comments appear as notifications
      in your chat.
    </p>

    <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
      <CountTile
        label="Not responded"
        count={safetyCounts.notResponded}
        backgroundColor="#fff8e1"
        borderColor="#f5d77a"
      />
      <CountTile
        label="I am safe"
        count={safetyCounts.safe}
        backgroundColor="#e6f4ea"
        borderColor="#9fd4a8"
      />
      <CountTile
        label="Need assistance"
        count={safetyCounts.needAssistance}
        backgroundColor="#fde7e9"
        borderColor="#f5a8ad"
      />
    </div>

    <div
      style={{
        border: "1px solid " + tokens.colorNeutralStroke1,
        borderRadius: 10,
        padding: 16,
        backgroundColor: tokens.colorNeutralBackground3,
        marginBottom: 20,
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: tokens.colorNeutralForeground2,
          letterSpacing: "0.04em",
          marginBottom: 12,
        }}
      >
        HOW THIS APPEARS IN YOUR CHAT
      </div>

      {selectedResponse && (
        <ChatNotificationRow
          text={
            <>
              User <strong style={{ color: "#8b2942" }}>{displayName}</strong>{" "}
              responded{" "}
              <strong style={{ color: "#8b2942" }}>{selectedResponse}</strong> for
              incident:{" "}
              <strong style={{ color: "#8b2942" }}>{safetyCheckTitle}</strong>
            </>
          }
        />
      )}

      {commentSent && commentText.trim() && (
        <ChatNotificationRow
          text={
            <>
              User <strong style={{ color: "#8b2942" }}>{displayName}</strong> has
              commented:{" "}
              <strong style={{ color: "#8b2942" }}>{commentText.trim()}</strong>
            </>
          }
          showDivider={!!selectedResponse}
        />
      )}
    </div>

    <button
      type="button"
      data-track-module="GetStarted"
      data-track-action="Got It - Ready to Use Safety Check"
      data-track-step="3"
      onClick={onGoToDashboard}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        width: "100%",
        padding: "14px 20px",
        fontSize: 15,
        fontWeight: 600,
        color: "white",
        backgroundColor: "#5B5FC7",
        border: "1.5px solid " + tokens.colorNeutralStroke1,
        borderRadius: 10,
        cursor: "pointer",
        marginBottom: 12,
      }}
    >
      <ShieldCheckmark24Regular /> Got it — I&apos;m ready to use Safety Check
    </button>

    <button
      type="button"
      data-track-module="GetStarted"
      data-track-action="Go Back Change Response"
      data-track-step="3"
      onClick={onGoBack}
      style={{
        display: "block",
        width: "100%",
        textAlign: "center",
        fontSize: 14,
        color: "#0078d4",
        background: "none",
        border: "none",
        cursor: "pointer",
        textDecoration: "underline",
        padding: 4,
      }}
    >
      ← Go back and change response
    </button>
  </div>
);

const OutlineActionButton: React.FC<{
  icon: React.ReactNode;
  label: string;
  disabled: boolean;
  dataTrackAction: string;
  dataTrackStep: "1" | "2" | "3";
  backgroundColor?: string;
  textColor?: string;
  borderColor?: string;
  onClick: () => void;
}> = ({
  icon,
  label,
  disabled,
  dataTrackAction,
  dataTrackStep,
  backgroundColor = tokens.colorNeutralBackground1,
  textColor = tokens.colorNeutralForeground1,
  borderColor = tokens.colorNeutralStroke1,
  onClick,
}) => (
  <button
    type="button"
    data-track-module="GetStarted"
    data-track-action={dataTrackAction}
    data-track-step={dataTrackStep}
    onClick={onClick}
    disabled={disabled}
    style={{
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      padding: "10px 12px",
      fontSize: 13,
      fontWeight: 600,
      color: textColor,
      backgroundColor,
      border: `1.5px solid ${borderColor}`,
      borderRadius: 8,
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.55 : 1,
    }}
  >
    {icon} {label}
  </button>
);

const fieldLabelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  color: tokens.colorNeutralForeground2,
  letterSpacing: "0.04em",
  marginBottom: 6,
};

const fieldBoxStyle: React.CSSProperties = {
  border: "1px solid " + tokens.colorNeutralStroke1,
  borderRadius: 8,
  padding: "10px 12px",
  color: tokens.colorNeutralForeground1,
  fontSize: 14,
  backgroundColor: tokens.colorNeutralBackground1,
  width: "100%",
  boxSizing: "border-box",
  fontFamily: "inherit",
};

const PreviewField: React.FC<{ label: string; value: string }> = ({
  label,
  value,
}) => (
  <div style={{ marginBottom: 16 }}>
    <div style={fieldLabelStyle}>{label}</div>
    <div style={fieldBoxStyle}>{value}</div>
  </div>
);

const EditableField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  error?: string;
}> = ({ label, value, onChange, disabled = false, required = false, error = "" }) => (
  <div style={{ marginBottom: 16 }}>
    <label
      style={{
        ...fieldLabelStyle,
        color: error ? "#c4314b" : fieldLabelStyle.color,
      }}
      htmlFor="safety-check-title-input"
    >
      {label}
      {required && (
        <span aria-hidden="true" style={{ color: "#c4314b", marginLeft: 2 }}>
          *
        </span>
      )}
    </label>
    <input
      id="safety-check-title-input"
      type="text"
      value={value}
      required={required}
      aria-required={required || undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? "safety-check-title-error" : undefined}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      style={{
        ...fieldBoxStyle,
        border: error ? "1px solid #c4314b" : fieldBoxStyle.border,
        cursor: disabled ? "not-allowed" : "text",
        opacity: disabled ? 0.65 : 1,
      }}
    />
    {error ? (
      <p
        id="safety-check-title-error"
        role="alert"
        style={{
          margin: "6px 0 0",
          fontSize: 12,
          fontWeight: 600,
          color: "#c4314b",
          lineHeight: 1.4,
        }}
      >
        {error}
      </p>
    ) : null}
  </div>
);

const SuccessAlert: React.FC<{ message: string }> = ({ message }) => (
  <div
    role="status"
    aria-live="polite"
    style={{
      marginTop: 12,
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "10px 12px",
      borderRadius: 8,
      border: "1px solid #b7dfc1",
      backgroundColor: "#e6f4ea",
      color: "#0f5132",
      fontSize: 13,
      fontWeight: 600,
      lineHeight: 1.35,
    }}
  >
    <CheckmarkCircle20Filled color="#107c10" />
    {message}
  </div>
);

const CountTile: React.FC<{
  label: string;
  count: number;
  backgroundColor: string;
  borderColor: string;
}> = ({ label, count, backgroundColor, borderColor }) => (
  <div
    style={{
      flex: 1,
      border: `1px solid ${borderColor}`,
      borderRadius: 10,
      padding: "14px 8px",
      textAlign: "center",
      backgroundColor,
    }}
  >
    <div style={{ fontSize: 28, fontWeight: 700, color: tokens.colorNeutralForeground1, lineHeight: 1 }}>
      {count}
    </div>
    <div style={{ fontSize: 12, color: "#6b6b80", fontWeight: 500, marginTop: 6 }}>
      {label}
    </div>
  </div>
);

const ChatNotificationRow: React.FC<{
  text: React.ReactNode;
  showDivider?: boolean;
}> = ({ text, showDivider = false }) => (
  <>
    {showDivider && (
      <div style={{ borderTop: "1px solid " + tokens.colorNeutralStroke1, margin: "12px 0" }} />
    )}
    <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          backgroundColor: PROGRESS_ACTIVE,
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 13,
          fontWeight: 700,
          flexShrink: 0,
        }}
      >
        @
      </div>
      <p style={{ margin: 0, fontSize: 13, color: "#4b5563", lineHeight: 1.5 }}>
        {text}
      </p>
    </div>
  </>
);

export default SafetyCheckGetStartedPanel;
