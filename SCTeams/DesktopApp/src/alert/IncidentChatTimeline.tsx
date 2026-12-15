import type { DesktopResponseCreator } from "../registration/incidentResponseApi";
import { BotBubble, UserBubble } from "../shared/chatBubbles";
import { ChatTypingIndicator } from "../shared/ChatTypingIndicator";
import { renderMessageWithCreator } from "./alertMessageHelpers";
import { SafetyCheckFollowUpCard } from "./SafetyCheckFollowUpCard";
import type { TimelineItem } from "./incidentTimelineTypes";

interface IncidentChatTimelineProps {
  timeline: TimelineItem[];
  creator: DesktopResponseCreator | null;
  isSubmitting: boolean;
  submittedCommentCards: Map<string, string>;
  onCommentSubmit: (cardId: string, comment: string) => void;
}

export function IncidentChatTimeline({
  timeline,
  creator,
  isSubmitting,
  submittedCommentCards,
  onCommentSubmit,
}: IncidentChatTimelineProps) {
  return (
    <>
      {timeline.map((item) => {
        if (item.type === "user") {
          return (
            <UserBubble key={item.id} timestamp={item.timestamp}>
              {item.content}
            </UserBubble>
          );
        }

        if (item.type === "bot-text") {
          const label = item.additionalCommentsLabel?.trim();
          const comment = item.additionalComment?.trim();
          return (
            <BotBubble key={item.id} timestamp={item.timestamp}>
              <div className="alert-bot-text-block">
                {renderMessageWithCreator(item.content, creator)}
                {label && comment ? (
                  <p className="alert-additional-comments">
                    <strong>{label}</strong>: {comment}
                  </p>
                ) : null}
              </div>
            </BotBubble>
          );
        }

        if (item.type === "typing") {
          return (
            <ChatTypingIndicator key={item.id} timestamp={item.timestamp} />
          );
        }

        return (
          <SafetyCheckFollowUpCard
            key={item.id}
            cardId={item.id}
            timestamp={item.timestamp}
            confirmation={
              item.confirmationText
                ? renderMessageWithCreator(item.confirmationText, creator)
                : null
            }
            uiCopy={item.uiCopy}
            isSubmitting={isSubmitting && !submittedCommentCards.has(item.id)}
            submittedText={submittedCommentCards.get(item.id)}
            onSubmit={onCommentSubmit}
          />
        );
      })}
    </>
  );
}
