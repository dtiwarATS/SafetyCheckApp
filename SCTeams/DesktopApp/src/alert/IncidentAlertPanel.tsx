import { useEffect, useRef, useState } from "react";
import { emit } from "@tauri-apps/api/event";

import { CompanionHeader } from "../emergency/CompanionHeader";
import {
  renderInitialMessageBody,
  stripLegacyPlaceholders,
} from "./alertMessageHelpers";
import { IncidentChatTimeline } from "./IncidentChatTimeline";
import {
  loadStoredIncidentState,
  markIncidentDismissedUnanswered,
} from "./incidentTimelineStore";
import { SafetyCheckInitialCard } from "./SafetyCheckInitialCard";
import {
  INCIDENT_ALERT_ACKNOWLEDGED_EVENT,
  resolveIncidentResponseOptions,
  type IncidentAlertShowPayload,
} from "./types";
import { useIncidentChatActions } from "./useIncidentChatActions";
import { hideIncidentAlert, notifyActiveIncidentsChanged } from "./showIncidentAlert";
import "../emergency/emergency.css";
import "./alertChat.css";

interface IncidentAlertPanelProps {
  payload: IncidentAlertShowPayload;
}

interface LoadedIncidentState {
  timeline: ReturnType<typeof useIncidentChatActions>["timeline"];
  submittedCommentCards: Map<string, string>;
}

function IncidentAlertPanelContent({
  payload,
  loadedState,
}: {
  payload: IncidentAlertShowPayload;
  loadedState: LoadedIncidentState;
}) {
  const helloText = payload.helloText?.trim() || "";
  const messageBodyText =
    payload.messageBody?.trim() ||
    stripLegacyPlaceholders(payload.incGuidance || "", payload.incTitle) ||
    (resolveIncidentResponseOptions(payload.responseOptions, payload.incTypeId)
      .length > 0
      ? "Please select a response below to confirm your status."
      : "Please review this message.");

  const responseOptions = resolveIncidentResponseOptions(
    payload.responseOptions,
    payload.incTypeId,
  );

  const initialTimestamp =
    payload.sentAt?.trim() || new Date().toISOString();

  const ackSentRef = useRef(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const {
    timeline,
    isSubmitting,
    errorMessage,
    creator,
    submittedCommentCards,
    handleResponse,
    handleCommentSubmit,
    persistTimeline,
  } = useIncidentChatActions({
    payload,
    initialTimeline: loadedState.timeline,
    initialSubmittedCommentCards: loadedState.submittedCommentCards,
    initialCreator: payload.creator ?? null,
  });

  const initialMessageBody = renderInitialMessageBody(
    messageBodyText,
    creator,
    payload.incTitle,
  );

  useEffect(() => {
    const scrollToEnd = () => {
      const container = messagesRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    };
    scrollToEnd();
    const frame = requestAnimationFrame(scrollToEnd);
    return () => cancelAnimationFrame(frame);
  }, [timeline]);

  async function handleDismiss(): Promise<void> {
    await persistTimeline(timeline, submittedCommentCards);

    const hasUserResponse = timeline.some((item) => item.type === "user");
    if (!hasUserResponse) {
      await markIncidentDismissedUnanswered(payload.incId, true);
    }

    await notifyActiveIncidentsChanged();

    if (payload.deviceId && !ackSentRef.current) {
      ackSentRef.current = true;
      await emit(INCIDENT_ALERT_ACKNOWLEDGED_EVENT, {
        commandId: payload.commandId,
        deviceId: payload.deviceId,
        status: "acknowledged",
        timestamp: new Date().toISOString(),
      });
    }

    await hideIncidentAlert();
  }

  return (
    <div className="alert-chat-shell" aria-live="polite">
      <header className="alert-chat-header">
        <CompanionHeader />
        <button
          type="button"
          className="alert-close-button"
          aria-label="Close"
          onClick={() => void handleDismiss()}
        >
          ×
        </button>
      </header>

      <div
        ref={messagesRef}
        className="alert-chat-messages sos-chat-messages"
      >
        <SafetyCheckInitialCard
          helloText={helloText}
          messageBody={initialMessageBody}
          responseOptions={responseOptions}
          timestamp={initialTimestamp}
          isSubmitting={isSubmitting}
          level={payload.level}
          onResponse={(optionId, optionLabel) =>
            void handleResponse(optionId, optionLabel)
          }
        />

        <IncidentChatTimeline
          timeline={timeline}
          creator={creator}
          isSubmitting={isSubmitting}
          submittedCommentCards={submittedCommentCards}
          onCommentSubmit={(cardId, comment) =>
            void handleCommentSubmit(cardId, comment)
          }
        />

        <div ref={messagesEndRef} />
      </div>

      {errorMessage ? (
        <p className="alert-chat-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

export function IncidentAlertPanel({ payload }: IncidentAlertPanelProps) {
  const [loadedState, setLoadedState] = useState<LoadedIncidentState | null>(
    null,
  );

  useEffect(() => {
    let active = true;

    async function hydrateFromStore() {
      const stored = await loadStoredIncidentState(payload.incId);
      if (!active) {
        return;
      }

      setLoadedState(
        stored ?? {
          timeline: [],
          submittedCommentCards: new Map(),
        },
      );
    }

    void hydrateFromStore();

    return () => {
      active = false;
    };
  }, [payload.incId, payload.commandId]);

  if (!loadedState) {
    return (
      <div className="alert-chat-shell">
        <header className="alert-chat-header">
          <CompanionHeader />
        </header>
        <p className="alert-unified-loading">Loading safety check...</p>
      </div>
    );
  }

  return (
    <IncidentAlertPanelContent payload={payload} loadedState={loadedState} />
  );
}
