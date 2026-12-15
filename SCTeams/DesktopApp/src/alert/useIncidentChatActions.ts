import { useCallback, useState } from "react";

import { logger } from "../logging";
import {
  IncidentResponseApiError,
  submitDesktopIncidentComment,
  submitDesktopIncidentResponse,
  type DesktopResponseCreator,
} from "../registration/incidentResponseApi";
import {
  EMPTY_COMMENT_UI,
  TEST_COMMENT_UI,
  TYPING_ITEM_ID,
  type TimelineItem,
  createTimelineMessageId,
} from "./incidentTimelineTypes";
import { saveIncidentTimeline } from "./incidentTimelineStore";
import { notifyActiveIncidentsChanged } from "./showIncidentAlert";
import type { IncidentAlertShowPayload } from "./types";

interface UseIncidentChatActionsOptions {
  payload: IncidentAlertShowPayload;
  initialTimeline?: TimelineItem[];
  initialSubmittedCommentCards?: Map<string, string>;
  initialCreator?: DesktopResponseCreator | null;
  onTimelinePersisted?: () => void;
}

interface UseIncidentChatActionsResult {
  timeline: TimelineItem[];
  isSubmitting: boolean;
  errorMessage: string | null;
  creator: DesktopResponseCreator | null;
  submittedCommentCards: Map<string, string>;
  handleResponse: (optionId: number, optionLabel: string) => Promise<void>;
  handleCommentSubmit: (cardId: string, trimmed: string) => Promise<void>;
  persistTimeline: (
    nextTimeline: TimelineItem[],
    nextSubmittedCommentCards: Map<string, string>,
  ) => Promise<void>;
}

export function useIncidentChatActions({
  payload,
  initialTimeline = [],
  initialSubmittedCommentCards = new Map(),
  initialCreator = null,
  onTimelinePersisted,
}: UseIncidentChatActionsOptions): UseIncidentChatActionsResult {
  const [timeline, setTimeline] = useState<TimelineItem[]>(initialTimeline);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [creator, setCreator] = useState<DesktopResponseCreator | null>(
    initialCreator?.name?.trim()
      ? initialCreator
      : payload.creator?.name?.trim()
        ? payload.creator
        : null,
  );
  const [submittedCommentCards, setSubmittedCommentCards] = useState<
    Map<string, string>
  >(initialSubmittedCommentCards);

  const persistTimeline = useCallback(
    async (
      nextTimeline: TimelineItem[],
      nextSubmittedCommentCards: Map<string, string>,
    ) => {
      if (payload.incId === "test") {
        return;
      }
      await saveIncidentTimeline(
        payload.incId,
        nextTimeline,
        nextSubmittedCommentCards,
      );
      await notifyActiveIncidentsChanged();
      onTimelinePersisted?.();
    },
    [onTimelinePersisted, payload.incId],
  );

  const appendClosedIncidentMessage = useCallback(
    async (message: string, baseTimeline: TimelineItem[]) => {
      const nextTimeline: TimelineItem[] = [
        ...baseTimeline.filter((item) => item.type !== "typing"),
        {
          id: createTimelineMessageId(),
          type: "bot-text",
          content: message,
          timestamp: new Date().toISOString(),
        },
      ];
      setTimeline(nextTimeline);
      await persistTimeline(nextTimeline, submittedCommentCards);
    },
    [persistTimeline, submittedCommentCards],
  );

  const handleResponse = useCallback(
    async (optionId: number, optionLabel: string) => {
      if (isSubmitting) {
        return;
      }

      setIsSubmitting(true);
      setErrorMessage(null);

      const now = new Date().toISOString();
      const withUserBubble: TimelineItem[] = [
        ...timeline,
        {
          id: createTimelineMessageId(),
          type: "user",
          content: optionLabel,
          timestamp: now,
        },
        {
          id: TYPING_ITEM_ID,
          type: "typing",
          timestamp: new Date().toISOString(),
        },
      ];
      setTimeline(withUserBubble);

      try {
        if (payload.incId === "test") {
          await logger.info("alert", "Incident response selected (test stub)", {
            commandId: payload.commandId,
            incId: payload.incId,
            optionId,
            optionLabel,
          });

          const confirmation =
            creator?.name
              ? `Thank you for your response. Your status has been recorded and shared with ${creator.name}`
              : "Thank you for your response. Your status has been recorded and shared with the safety team.";

          const nextTimeline: TimelineItem[] = [
            ...withUserBubble.filter((item) => item.type !== "typing"),
            {
              id: createTimelineMessageId(),
              type: "follow-up-card",
              confirmationText: confirmation,
              timestamp: new Date().toISOString(),
              uiCopy: TEST_COMMENT_UI,
            },
          ];
          setTimeline(nextTimeline);
          await persistTimeline(nextTimeline, submittedCommentCards);
          setIsSubmitting(false);
          return;
        }

        if (!payload.deviceId || !payload.userAadObjectId || !payload.teamId) {
          throw new Error("Device pairing context is missing for this alert.");
        }

        const result = await submitDesktopIncidentResponse({
          deviceId: payload.deviceId,
          userAadObjectId: payload.userAadObjectId,
          teamId: payload.teamId,
          incId: payload.incId,
          responseOptionId: optionId,
          commandId: payload.commandId,
        });

        await logger.info("alert", "Incident response submitted", {
          commandId: payload.commandId,
          incId: payload.incId,
          optionId,
          optionLabel: result.responseLabel || optionLabel,
        });

        if (result.creator?.name) {
          setCreator(result.creator);
        }

        const nextTimeline: TimelineItem[] = [
          ...withUserBubble.filter((item) => item.type !== "typing"),
          {
            id: createTimelineMessageId(),
            type: "follow-up-card",
            confirmationText: result.confirmationMessage?.trim() || null,
            timestamp: new Date().toISOString(),
            uiCopy: result.ui ?? EMPTY_COMMENT_UI,
          },
        ];
        setTimeline(nextTimeline);
        await persistTimeline(nextTimeline, submittedCommentCards);
        setIsSubmitting(false);
      } catch (error) {
        const withoutTyping = withUserBubble.filter((item) => item.type !== "typing");
        setTimeline(withoutTyping);

        if (error instanceof IncidentResponseApiError && error.isClosedIncident) {
          await appendClosedIncidentMessage(error.message, withoutTyping);
          setIsSubmitting(false);
          return;
        }

        const message =
          error instanceof Error ? error.message : "Failed to submit response";
        setErrorMessage(message);
        await logger.error("alert", "Incident response submission failed", {
          commandId: payload.commandId,
          incId: payload.incId,
          optionId,
          error: message,
        });
        setIsSubmitting(false);
      }
    },
    [
      appendClosedIncidentMessage,
      creator,
      isSubmitting,
      payload,
      persistTimeline,
      submittedCommentCards,
      timeline,
    ],
  );

  const handleCommentSubmit = useCallback(
    async (cardId: string, trimmed: string) => {
      if (isSubmitting || submittedCommentCards.has(cardId)) {
        return;
      }

      setIsSubmitting(true);
      setErrorMessage(null);

      const nextSubmittedCommentCards = new Map(submittedCommentCards);
      nextSubmittedCommentCards.set(cardId, trimmed);
      setSubmittedCommentCards(nextSubmittedCommentCards);

      const withTyping: TimelineItem[] = [
        ...timeline,
        {
          id: TYPING_ITEM_ID,
          type: "typing",
          timestamp: new Date().toISOString(),
        },
      ];
      setTimeline(withTyping);

      try {
        let confirmation: string | null = null;
        let additionalCommentsLabel: string | null = null;
        let additionalComment: string | null = null;

        if (
          payload.incId !== "test" &&
          payload.deviceId &&
          payload.userAadObjectId &&
          payload.teamId
        ) {
          const result = await submitDesktopIncidentComment({
            deviceId: payload.deviceId,
            userAadObjectId: payload.userAadObjectId,
            teamId: payload.teamId,
            incId: payload.incId,
            comment: trimmed,
            commandId: payload.commandId,
          });
          confirmation = result.confirmationMessage?.trim() || null;
          additionalCommentsLabel =
            result.additionalCommentsLabel?.trim() || null;
          additionalComment = result.additionalComment?.trim() || null;
          if (result.creator?.name) {
            setCreator(result.creator);
          }
        } else if (payload.incId === "test") {
          confirmation = creator?.name
            ? `Your message has been sent to ${creator.name}. Someone will be in touch with you as soon as possible`
            : "Your comment has been recorded.";
          additionalCommentsLabel = "Additional Comments";
          additionalComment = trimmed;
        }

        let nextTimeline = withTyping.filter((item) => item.type !== "typing");
        const nextSubmitted = new Map(nextSubmittedCommentCards);
        if (confirmation) {
          nextTimeline = nextTimeline.map((item) =>
            item.id === cardId
              ? {
                  id: cardId,
                  type: "bot-text" as const,
                  content: confirmation,
                  additionalCommentsLabel,
                  additionalComment,
                  timestamp: item.timestamp,
                }
              : item,
          );
          nextSubmitted.delete(cardId);
        }

        setSubmittedCommentCards(nextSubmitted);
        setTimeline(nextTimeline);
        await persistTimeline(nextTimeline, nextSubmitted);
        setIsSubmitting(false);
      } catch (error) {
        const revertedSubmitted = new Map(submittedCommentCards);
        revertedSubmitted.delete(cardId);
        setSubmittedCommentCards(revertedSubmitted);

        const withoutTyping = withTyping.filter((item) => item.type !== "typing");
        setTimeline(withoutTyping);

        if (error instanceof IncidentResponseApiError && error.isClosedIncident) {
          await appendClosedIncidentMessage(error.message, withoutTyping);
          setIsSubmitting(false);
          return;
        }

        const message =
          error instanceof Error ? error.message : "Failed to submit comment";
        setErrorMessage(message);
        setIsSubmitting(false);
      }
    },
    [
      appendClosedIncidentMessage,
      creator,
      isSubmitting,
      payload,
      persistTimeline,
      submittedCommentCards,
      timeline,
    ],
  );

  return {
    timeline,
    isSubmitting,
    errorMessage,
    creator,
    submittedCommentCards,
    handleResponse,
    handleCommentSubmit,
    persistTimeline,
  };
}
