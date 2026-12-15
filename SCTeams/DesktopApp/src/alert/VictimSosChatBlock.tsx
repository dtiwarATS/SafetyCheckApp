import { useState } from "react";

import { SosChatPanel } from "../emergency/SosChatPanel";
import type { VictimSosSession } from "../emergency/victimSosStore";
import { getCachedSosUiCopy } from "../registration/sosAvailability";
import { ChatTypingIndicator } from "../shared/ChatTypingIndicator";
import { UserBubble } from "../shared/chatBubbles";
import { useAppStore } from "../stores/appStore";
import "../emergency/sosChat.css";
import "./alertChat.css";

interface VictimSosChatBlockProps {
  session: VictimSosSession;
  /** Chat history view: hide comment composer (Dashboard SOS panel owns input). */
  readOnly?: boolean;
  /**
   * Chat history: hide pre-accept SOS bubbles; only show accept card.
   * Sending/error UI stays on Dashboard.
   */
  historyMode?: boolean;
}

export function VictimSosChatBlock({
  session,
  readOnly = false,
  historyMode = false,
}: VictimSosChatBlockProps) {
  const pairedDevice = useAppStore((state) => state.pairedDevice);
  const [isRetrying, setIsRetrying] = useState(false);

  if (session.status === "idle") {
    return null;
  }

  // Chat history does not show the outbound SOS send / error flow.
  if (historyMode && (session.status === "sending" || session.status === "error")) {
    return null;
  }

  if (session.status === "sending") {
    const now = session.startedAt || new Date().toISOString();
    const iNeedAssistance =
      getCachedSosUiCopy()?.iNeedAssistance?.trim() || "";
    return (
      <section className="victim-sos-block" aria-label="Sending SOS">
        {iNeedAssistance ? (
          <UserBubble timestamp={now}>{iNeedAssistance}</UserBubble>
        ) : null}
        <ChatTypingIndicator timestamp={now} />
      </section>
    );
  }

  if (session.status === "error") {
    if (readOnly) {
      return (
        <section className="victim-sos-block victim-sos-error" aria-label="SOS error">
          <p className="alert-chat-error" role="alert">
            {session.error || "Unable to send SOS"}
          </p>
        </section>
      );
    }
    return (
      <section className="victim-sos-block victim-sos-error" aria-label="SOS error">
        <p className="alert-chat-error" role="alert">
          {session.error || "Unable to send SOS"}
        </p>
        {session.retryable !== false ? (
          <button
            type="button"
            className="victim-sos-retry-btn"
            disabled={isRetrying}
            onClick={() => {
              setIsRetrying(true);
              void import("../emergency/triggerEmergencySos")
                .then(({ triggerEmergencySos }) => triggerEmergencySos({ retry: true }))
                .catch(() => undefined)
                .finally(() => setIsRetrying(false));
            }}
          >
            {isRetrying ? "Retrying…" : "Retry"}
          </button>
        ) : null}
      </section>
    );
  }

  if (
    session.status !== "active" ||
    session.sosRequestId == null ||
    !pairedDevice
  ) {
    return null;
  }

  return (
    <SosChatPanel
      embedded
      readOnly={readOnly}
      historyMode={historyMode}
      userAadObjectId={pairedDevice.userAadObjectId}
      userName={pairedDevice.userName}
      sosRequestId={session.sosRequestId}
      sentToNames={session.sentToNames}
      adminlist={session.adminlist}
      deviceId={pairedDevice.deviceId}
    />
  );
}
