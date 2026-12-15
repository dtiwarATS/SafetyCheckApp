import { useState } from "react";
import { BotBubble } from "../shared/chatBubbles";
import type { DesktopResponseUiCopy } from "../registration/incidentResponseApi";

interface SafetyCheckCommentCardProps {
  cardId: string;
  timestamp: string;
  uiCopy: DesktopResponseUiCopy;
  isSubmitting: boolean;
  submittedText?: string;
  onSubmit: (cardId: string, comment: string) => void;
}

export function SafetyCheckCommentCard({
  cardId,
  timestamp,
  uiCopy,
  isSubmitting,
  submittedText,
  onSubmit,
}: SafetyCheckCommentCardProps) {
  const [commentText, setCommentText] = useState("");
  const isSubmitted = Boolean(submittedText?.trim());

  const additionalCommentsLabel = uiCopy.additionalCommentsLabel?.trim() || "";
  const sendButtonLabel = uiCopy.sendButtonLabel?.trim() || "";
  const displayText = isSubmitted ? submittedText! : commentText;

  function handleSubmit(): void {
    const trimmed = commentText.trim();
    if (!trimmed || isSubmitting || isSubmitted) {
      return;
    }
    onSubmit(cardId, trimmed);
  }

  return (
    <BotBubble timestamp={timestamp}>
      <div className="alert-comment-card">
        {additionalCommentsLabel ? (
          <p className="alert-comment-card-label">{additionalCommentsLabel}</p>
        ) : null}
        <textarea
          className="alert-comment-card-textarea"
          value={displayText}
          onChange={(event) => setCommentText(event.target.value)}
          disabled={isSubmitting || isSubmitted}
          readOnly={isSubmitted}
        />
        {!isSubmitted ? (
          <button
            type="button"
            className="alert-comment-card-send"
            disabled={isSubmitting || !commentText.trim()}
            onClick={handleSubmit}
          >
            {sendButtonLabel}
          </button>
        ) : null}
      </div>
    </BotBubble>
  );
}
