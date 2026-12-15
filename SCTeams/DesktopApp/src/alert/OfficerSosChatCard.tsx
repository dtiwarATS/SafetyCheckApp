import { useEffect, useRef, useState, type MouseEvent } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";

import {
  acceptSosRequest,
  type OfficerAcceptAcknowledgment,
} from "../registration/acceptSosApi";
import { BotBubble } from "../shared/chatBubbles";
import { useAppStore } from "../stores/appStore";
import { logger } from "../logging";
import { openMainChatTab } from "./openMainChatTab";
import {
  queueOfficerSosAcceptForChat,
  subscribePendingOfficerSosAccept,
  takePendingOfficerSosAccept,
} from "./pendingOfficerSosAccept";
import {
  markOfficerSosAccepted,
  markOfficerSosTakenFromAccept,
  type OfficerSosRecord,
} from "./sosOfficerChatStore";

interface OfficerSosChatCardProps {
  record: OfficerSosRecord;
  /** From alert payload when pairing hydrate is still in flight. */
  adminAadObjectIdFallback?: string;
  /** Toast queues accept to Chat; Chat runs the API + shows ack. */
  variant?: "chat" | "toast";
}

async function openTeamsUrl(url: string): Promise<void> {
  try {
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function renderMessageBody(record: OfficerSosRecord) {
  const name = record.userName?.trim();
  const body = record.messageBody?.trim() || "";
  if (name && body.toLowerCase().startsWith(name.toLowerCase())) {
    const rest = body.slice(name.length);
    return (
      <>
        <strong className="officer-sos-name">{name}</strong>
        {rest}
      </>
    );
  }
  return body || (name ? `${name} needs assistance.` : "Someone needs assistance.");
}

function renderDetailWithNameLink(
  detailText: string,
  requesterName: string | null | undefined,
  chatUrl: string | null | undefined,
) {
  const name = requesterName?.trim();
  if (!name || !detailText.includes(name)) {
    return detailText;
  }

  const index = detailText.indexOf(name);
  const before = detailText.slice(0, index);
  const after = detailText.slice(index + name.length);

  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    event.preventDefault();
    if (chatUrl) {
      void openTeamsUrl(chatUrl);
    }
  }

  return (
    <>
      {before}
      {chatUrl ? (
        <strong>
          <a
            className="officer-sos-name-link"
            href={chatUrl}
            onClick={handleClick}
          >
            {name}
          </a>
        </strong>
      ) : (
        <strong className="officer-sos-name">{name}</strong>
      )}
      {after}
    </>
  );
}

function AcceptanceAckCard({
  acknowledgment,
  fallbackMessage,
}: {
  acknowledgment?: OfficerAcceptAcknowledgment | null;
  fallbackMessage?: string | null;
}) {
  const title =
    acknowledgment?.title?.trim() ||
    "You are now the first responder.";
  const detail =
    acknowledgment?.detailText?.trim() ||
    fallbackMessage?.replace(/^You are now the first responder\.\s*/i, "").trim() ||
    null;
  const chatUrl = acknowledgment?.chatUrl?.trim() || null;
  const callUrl = acknowledgment?.callUrl?.trim() || null;
  const chatLabel =
    acknowledgment?.chatButtonLabel?.trim() || "Chat";
  const callLabel =
    acknowledgment?.callButtonLabel?.trim() || "Call";

  return (
    <div className="alert-adaptive-card officer-sos-ack-card">
      <p className="officer-sos-ack-title">{title}</p>
      {detail ? (
        <p className="officer-sos-ack-detail">
          {renderDetailWithNameLink(
            detail,
            acknowledgment?.requesterName,
            chatUrl,
          )}
        </p>
      ) : null}
      {(chatUrl || callUrl) ? (
        <div className="alert-card-actions officer-sos-ack-actions">
          {chatUrl ? (
            <button
              type="button"
              className="officer-sos-accept-button"
              onClick={() => void openTeamsUrl(chatUrl)}
            >
              {chatLabel}
            </button>
          ) : null}
          {callUrl ? (
            <button
              type="button"
              className="officer-sos-accept-button"
              onClick={() => void openTeamsUrl(callUrl)}
            >
              {callLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function OfficerSosChatCard({
  record,
  adminAadObjectIdFallback,
  variant = "chat",
}: OfficerSosChatCardProps) {
  const pairedDevice = useAppStore((state) => state.pairedDevice);
  const [isAccepting, setIsAccepting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const pendingAcceptStarted = useRef(false);

  const showAccept = record.status === "open";
  const acceptDisabled = isAccepting;
  const showAcceptanceAck = variant === "chat" && record.status === "accepted";
  const takenStatusText =
    record.status === "taken"
      ? record.confirmationMessage?.trim() ||
        [record.firstResponderName, record.ui?.isHandlingYourSOSRequest]
          .filter(Boolean)
          .join(" ")
          .trim() ||
        null
      : null;

  async function handleAccept() {
    if (acceptDisabled) {
      return;
    }
    const adminId =
      pairedDevice?.userAadObjectId?.trim() ||
      adminAadObjectIdFallback?.trim();
    if (!adminId) {
      setErrorMessage("Not paired — reopen Safety Check and try again.");
      return;
    }

    setIsAccepting(true);
    setErrorMessage(null);

    try {
      const result = await acceptSosRequest(
        record.requestAssistanceid,
        adminId,
      );
      if (result.success || result.alreadyAcceptedBySelf) {
        markOfficerSosAccepted(
          record.requestAssistanceid,
          result.message,
          result.acknowledgment,
        );
      } else if (result.alreadyAcceptedByOther) {
        markOfficerSosTakenFromAccept(
          record.requestAssistanceid,
          result.message,
        );
      } else {
        setErrorMessage(
          result.message?.trim() || "Could not accept this SOS.",
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not accept this SOS.";
      setErrorMessage(message);
      void logger.error("sos", "Accept SOS from Chat failed", {
        error: message,
        requestAssistanceid: record.requestAssistanceid,
      });
    } finally {
      setIsAccepting(false);
    }
  }

  async function handleCardAccept(): Promise<void> {
    if (variant === "toast") {
      await queueOfficerSosAcceptForChat({
        requestAssistanceid: record.requestAssistanceid,
      });
      await openMainChatTab({
        hideToast: true,
        focus: { kind: "sos", id: record.requestAssistanceid },
      });
      return;
    }
    await handleAccept();
  }

  // Toast queued Accept — continue API + first-responder card in Chat.
  useEffect(() => {
    if (variant === "toast" || record.status !== "open") {
      return;
    }

    const startFromPending = () => {
      if (pendingAcceptStarted.current) {
        return;
      }
      const queued = takePendingOfficerSosAccept(record.requestAssistanceid);
      if (!queued) {
        return;
      }
      pendingAcceptStarted.current = true;
      void handleAccept();
    };

    startFromPending();

    const unsubscribe = subscribePendingOfficerSosAccept((pending) => {
      if (pending.requestAssistanceid !== record.requestAssistanceid) {
        return;
      }
      startFromPending();
    });

    return unsubscribe;
    // handleAccept closes over latest record/admin; re-run when open status/id changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variant, record.requestAssistanceid, record.status]);

  return (
    <section
      className="alert-incident-section officer-sos-section"
      aria-label="SOS assistance request"
      data-sos-id={record.requestAssistanceid}
    >
      <BotBubble timestamp={record.receivedAt}>
        <div className="alert-adaptive-card officer-sos-card">
          <p className="alert-card-body">{renderMessageBody(record)}</p>

          {takenStatusText ? (
            <p className="officer-sos-status officer-sos-status-warn" role="status">
              {takenStatusText}
            </p>
          ) : null}

          {showAccept ? (
            <div className="alert-card-actions officer-sos-card-actions">
              <button
                type="button"
                className="officer-sos-accept-button"
                disabled={acceptDisabled}
                aria-busy={isAccepting}
                onClick={() => void handleCardAccept()}
              >
                {isAccepting ? (
                  <span className="officer-sos-accept-loading">
                    <span className="officer-sos-accept-spinner" aria-hidden="true" />
                    Accept and respond
                  </span>
                ) : (
                  record.acceptButtonLabel || "Accept and respond"
                )}
              </button>
            </div>
          ) : null}

          {errorMessage ? (
            <p className="alert-chat-error" role="alert">
              {errorMessage}
            </p>
          ) : null}
        </div>
      </BotBubble>

      {showAcceptanceAck ? (
        <BotBubble timestamp={record.updatedAt || record.receivedAt}>
          <AcceptanceAckCard
            acknowledgment={record.acknowledgment}
            fallbackMessage={record.confirmationMessage}
          />
        </BotBubble>
      ) : null}

      {(record.comments || []).map((comment, index) => {
        const name = record.userName?.trim() || "";
        return (
          <BotBubble
            key={`${record.requestAssistanceid}-comment-${comment.at}-${index}`}
            timestamp={comment.at}
            assistanceTimestamp
          >
            <div className="alert-adaptive-card officer-sos-comment-card">
              <p className="alert-card-body">
                {name ? (
                  <>
                    User{" "}
                    <strong className="officer-sos-name">{name}</strong>
                    {" has commented : "}
                    {comment.text}
                  </>
                ) : (
                  <>Someone has commented : {comment.text}</>
                )}
              </p>
            </div>
          </BotBubble>
        );
      })}
    </section>
  );
}

export function LastReadDivider() {
  return (
    <div className="chat-last-read" role="separator" aria-label="Last read">
      <div className="chat-last-read-line" />
      <div className="chat-last-read-label">
        <span className="chat-last-read-title">Last read</span>
        <span className="chat-last-read-day">Today</span>
      </div>
      <div className="chat-last-read-line" />
    </div>
  );
}
