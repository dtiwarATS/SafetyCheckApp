import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent, ReactNode } from "react";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  fetchDesktopSosChat,
  formatTimestamp,
  submitAssistanceComment,
  type AssistanceRecord,
  type DesktopSosAcceptPayload,
  type DesktopSosFirstResponder,
  type DesktopSosUiCopy,
} from "../registration/sosAssistanceApi";
import type { SosAdminContact } from "../registration/sosApi";
import {
  getCachedSosInitiator,
  getCachedSosUiCopy,
  setCachedSosUiCopy,
} from "../registration/sosAvailability";
import {
  getVictimSosChatCache,
  setVictimSosChatCache,
  markVictimSosAccepted,
} from "./victimSosStore";
import { CompanionHeader } from "./CompanionHeader";
import { EMERGENCY_OVERLAY_ASSISTANCE_UPDATE_EVENT } from "./types";
import { logger } from "../logging";
import {
  assistanceTimestampMs,
  BotBubble,
  SendPlaneIcon,
  UserBubble,
} from "../shared/chatBubbles";
import { ChatTypingIndicator } from "../shared/ChatTypingIndicator";
import "./sosChat.css";

interface SosChatPanelProps {
  userAadObjectId: string;
  userName: string;
  sosRequestId: string | number;
  sentToNames?: string;
  adminlist?: SosAdminContact[];
  deviceId?: string;
  /** Hide CompanionHeader when shown inside main Chat tab. */
  embedded?: boolean;
  /** History-only: hide the additional-details composer (use Dashboard SOS panel to comment). */
  readOnly?: boolean;
  /**
   * Chat history: hide pre-accept bubbles (need assistance / sent-to / comment / Got it).
   * Still loads assist + listens for accept; renders only the accept card.
   */
  historyMode?: boolean;
}

async function openTeamsUrl(url: string): Promise<void> {
  try {
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function OfficerNameLink({
  name,
  chatUrl,
}: {
  name: string;
  chatUrl?: string | null;
}) {
  if (!chatUrl) {
    return <strong>{name}</strong>;
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>): void {
    event.preventDefault();
    if (chatUrl) {
      void openTeamsUrl(chatUrl);
    }
  }

  return (
    <strong>
      <a className="sos-officer-link" href={chatUrl} onClick={handleClick}>
        {name}
      </a>
    </strong>
  );
}

/** Parse assist timestamps for ordering (ISO or MM-dd-yyyy / MM/dd/yyyy with optional seconds). */
function parseSosTimestamp(value?: string | null): number {
  return assistanceTimestampMs(value);
}

function contactChatUrl(contact: SosAdminContact): string | null {
  const usersParam = contact.email?.trim() || contact.user_aadobject_id?.trim();
  if (!usersParam) {
    return null;
  }
  return `https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(usersParam)}`;
}

/**
 * Keep authoritative sent_to_names formatting (incl. team prefixes) but link
 * officer names that appear in adminlist to Teams chat.
 */
function linkNamesInSentToText(
  sentToText: string,
  contacts: SosAdminContact[] | undefined,
): ReactNode {
  if (!sentToText) {
    return sentToText;
  }
  if (!contacts?.length) {
    return sentToText;
  }

  const uniqueByName = new Map<string, SosAdminContact>();
  for (const contact of contacts) {
    const name = contact.user_name?.trim();
    if (!name) {
      continue;
    }
    const key = name.toLowerCase();
    if (!uniqueByName.has(key)) {
      uniqueByName.set(key, contact);
    }
  }

  const names = [...uniqueByName.values()].sort(
    (a, b) => b.user_name.trim().length - a.user_name.trim().length,
  );
  if (names.length === 0) {
    return sentToText;
  }

  type Segment = { start: number; end: number; contact: SosAdminContact };
  const matches: Segment[] = [];
  const lower = sentToText.toLowerCase();

  for (const contact of names) {
    const name = contact.user_name.trim();
    const needle = name.toLowerCase();
    let from = 0;
    while (from < lower.length) {
      const index = lower.indexOf(needle, from);
      if (index < 0) {
        break;
      }
      const end = index + name.length;
      const overlaps = matches.some(
        (existing) => index < existing.end && end > existing.start,
      );
      if (!overlaps) {
        matches.push({ start: index, end, contact });
      }
      from = end;
    }
  }

  if (matches.length === 0) {
    return sentToText;
  }

  matches.sort((a, b) => a.start - b.start);
  const nodes: ReactNode[] = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    if (match.start > cursor) {
      nodes.push(sentToText.slice(cursor, match.start));
    }
    const linkedName = sentToText.slice(match.start, match.end);
    nodes.push(
      <OfficerNameLink
        key={`${match.contact.user_aadobject_id}-${index}`}
        name={linkedName}
        chatUrl={contactChatUrl(match.contact)}
      />,
    );
    cursor = match.end;
  });
  if (cursor < sentToText.length) {
    nodes.push(sentToText.slice(cursor));
  }
  return nodes;
}

function renderMessageWithName(
  message: string,
  responder: DesktopSosFirstResponder | null,
): ReactNode {
  const name = responder?.name?.trim();
  if (!name) {
    return message;
  }

  const index = message.indexOf(name);
  if (index < 0) {
    return (
      <>
        <OfficerNameLink name={name} chatUrl={responder?.chatUrl} /> {message}
      </>
    );
  }

  return (
    <>
      {message.slice(0, index)}
      <OfficerNameLink name={name} chatUrl={responder?.chatUrl} />
      {message.slice(index + name.length)}
    </>
  );
}

function assistFromCache(
  sosRequestId: string | number,
): AssistanceRecord | null {
  const cached = getVictimSosChatCache(sosRequestId);
  if (!cached) {
    return null;
  }
  if (!cached.comments?.trim() && !cached.userId && !cached.sentToNames) {
    return null;
  }
  return {
    id: Number(sosRequestId),
    comments: cached.comments ?? undefined,
    comment_date: cached.commentDate ?? undefined,
    user_id: cached.userId ?? undefined,
    sent_to_names: cached.sentToNames ?? undefined,
  };
}

function uiCopyFromCache(
  sosRequestId: string | number,
): DesktopSosUiCopy | null {
  const cached = getVictimSosChatCache(sosRequestId);
  if (!cached) {
    return null;
  }
  if (
    !cached.gotItAck &&
    !cached.iNeedAssistance &&
    !cached.sentPrefix &&
    !cached.emergencyDisclaimer &&
    !cached.typeAdditionalDetailsHere
  ) {
    return null;
  }
  return {
    gotItIveSharedYourDetailsWithTheTeam: cached.gotItAck ?? "",
    iNeedAssistance: cached.iNeedAssistance ?? "",
    yourRequestForAssistanceHasBeenSentTo: cached.sentPrefix ?? "",
    emergencyDisclaimer: cached.emergencyDisclaimer ?? "",
    typeAdditionalDetailsHere: cached.typeAdditionalDetailsHere ?? "",
    isHandlingYourSOSRequest: "",
  };
}

export function SosChatPanel({
  userAadObjectId,
  userName: _userName,
  sosRequestId,
  sentToNames: sentToNamesProp,
  adminlist,
  deviceId: _deviceId,
  embedded = false,
  readOnly = false,
  historyMode = false,
}: SosChatPanelProps) {
  const [assist, setAssist] = useState<AssistanceRecord | null>(() =>
    assistFromCache(sosRequestId),
  );
  const [uiCopy, setUiCopy] = useState<DesktopSosUiCopy | null>(() =>
    uiCopyFromCache(sosRequestId) ?? getCachedSosUiCopy(),
  );
  const [firstResponder, setFirstResponder] =
    useState<DesktopSosFirstResponder | null>(null);
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null,
  );
  const [chatButtonLabel, setChatButtonLabel] = useState<string | null>(null);
  const [callButtonLabel, setCallButtonLabel] = useState<string | null>(null);
  const [respondedAt, setRespondedAt] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(() => {
    const cached = getVictimSosChatCache(sosRequestId);
    const propNames = (sentToNamesProp || "").trim();
    const listNames = (adminlist || [])
      .map((c) => c.user_name?.trim())
      .some(Boolean);
    return !(cached?.sentToNames?.trim() || propNames || listNames);
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  /** Stable local wall-clock for confirmation bubbles (avoid Azure UTC requested_date). */
  const [localRequestedAt] = useState(() => formatTimestamp());
  const [optimisticComment, setOptimisticComment] = useState<{
    text: string;
    at: string;
  } | null>(() => {
    const cached = getVictimSosChatCache(sosRequestId);
    const text = cached?.comments?.trim();
    if (!text) {
      return null;
    }
    return { text, at: cached?.commentDate || formatTimestamp() };
  });
  const messagesRef = useRef<HTMLDivElement>(null);

  const writeChatCache = useCallback(
    (patch: {
      comments?: string | null;
      commentDate?: string | null;
      userId?: string | null;
      sentToNames?: string | null;
      ui?: DesktopSosUiCopy | null;
    }) => {
      setVictimSosChatCache({
        sosRequestId,
        ...(patch.comments !== undefined ? { comments: patch.comments } : {}),
        ...(patch.commentDate !== undefined
          ? { commentDate: patch.commentDate }
          : {}),
        ...(patch.userId !== undefined ? { userId: patch.userId } : {}),
        ...(patch.sentToNames !== undefined
          ? { sentToNames: patch.sentToNames }
          : {}),
        ...(patch.ui
          ? {
              gotItAck: patch.ui.gotItIveSharedYourDetailsWithTheTeam ?? null,
              iNeedAssistance: patch.ui.iNeedAssistance ?? null,
              sentPrefix: patch.ui.yourRequestForAssistanceHasBeenSentTo ?? null,
              emergencyDisclaimer: patch.ui.emergencyDisclaimer ?? null,
              typeAdditionalDetailsHere:
                patch.ui.typeAdditionalDetailsHere ?? null,
            }
          : {}),
      });
    },
    [sosRequestId],
  );

  const applyAcceptPayload = useCallback(
    (payload: DesktopSosAcceptPayload) => {
      void logger.info("sos", "Applying SOS accept payload to chat", {
        requestAssistanceid: payload?.requestAssistanceid,
        firstResponder: payload?.firstResponder?.name,
        hasConfirmationMessage: Boolean(payload?.confirmationMessage?.trim()),
      });

      if (payload.ui) {
        setUiCopy(payload.ui);
        setCachedSosUiCopy(payload.ui);
        writeChatCache({ ui: payload.ui });
      }
      if (payload.firstResponder?.name) {
        setFirstResponder(payload.firstResponder);
      }
      if (payload.confirmationMessage?.trim()) {
        setConfirmationMessage(payload.confirmationMessage.trim());
      }
      if (payload.chatButtonLabel) {
        setChatButtonLabel(payload.chatButtonLabel);
      }
      if (payload.callButtonLabel) {
        setCallButtonLabel(payload.callButtonLabel);
      }
      if (payload.FIRST_RESPONDER_RESPONDED_AT) {
        setRespondedAt(payload.FIRST_RESPONDER_RESPONDED_AT);
      }
      if (
        payload.firstResponder?.name ||
        payload.confirmationMessage?.trim() ||
        payload.FIRST_RESPONDER
      ) {
        markVictimSosAccepted(
          payload.FIRST_RESPONDER_RESPONDED_AT || new Date().toISOString(),
        );
      }
      if (payload.FIRST_RESPONDER || payload.firstResponder) {
        setAssist((prev) =>
          prev
            ? {
                ...prev,
                FIRST_RESPONDER:
                  payload.FIRST_RESPONDER ||
                  payload.firstResponder?.id ||
                  prev.FIRST_RESPONDER,
                FIRST_RESPONDER_RESPONDED_AT:
                  payload.FIRST_RESPONDER_RESPONDED_AT ||
                  prev.FIRST_RESPONDER_RESPONDED_AT,
              }
            : prev,
        );
      }
    },
    [writeChatCache],
  );

  const loadAssist = useCallback(async () => {
    try {
      const snapshot = await fetchDesktopSosChat(
        userAadObjectId,
        Number(sosRequestId),
      );
      if (snapshot.assist) {
        setAssist((prev) => {
          const incoming = snapshot.assist!;
          const mergedComments =
            incoming.comments?.trim() ||
            prev?.comments?.trim() ||
            getVictimSosChatCache(sosRequestId)?.comments ||
            null;
          const mergedCommentDate =
            (incoming.comments?.trim()
              ? incoming.comment_date
              : null) ||
            prev?.comment_date ||
            getVictimSosChatCache(sosRequestId)?.commentDate ||
            incoming.comment_date;
          const merged: AssistanceRecord = {
            ...prev,
            ...incoming,
            comments: mergedComments || incoming.comments,
            comment_date: mergedCommentDate || incoming.comment_date,
          };
          writeChatCache({
            comments: merged.comments ?? null,
            commentDate: merged.comment_date ?? null,
            userId: merged.user_id ?? null,
            sentToNames: merged.sent_to_names ?? null,
            ui: snapshot.ui ?? null,
          });
          return merged;
        });
        if (snapshot.assist.comments?.trim()) {
          setOptimisticComment(null);
        }
      }
      applyAcceptPayload(snapshot);
      setErrorMessage(null);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load SOS chat";
      setErrorMessage(message);
    } finally {
      setIsBootstrapping(false);
    }
  }, [applyAcceptPayload, sosRequestId, userAadObjectId, writeChatCache]);

  useEffect(() => {
    void loadAssist();
  }, [loadAssist]);

  // Seed cache from ack names so Chat remount can paint without waiting.
  useEffect(() => {
    const names = (sentToNamesProp || "").trim();
    if (!names) {
      return;
    }
    setVictimSosChatCache({
      sosRequestId,
      sentToNames: names,
    });
  }, [sentToNamesProp, sosRequestId]);

  // Handle an accept signal (from direct subscription or Tauri event).
  // Applies the payload immediately, then does one event-driven HTTP refresh
  // as a guaranteed backstop. A payload for a different request is ignored.
  const handleAssistanceSignal = useCallback(
    (payload: DesktopSosAcceptPayload) => {
      const isDifferentRequest =
        payload?.requestAssistanceid != null &&
        Number(payload.requestAssistanceid) !== Number(sosRequestId);
      if (isDifferentRequest) {
        return;
      }

      applyAcceptPayload(payload);
      // Backstop: reconcile with DB truth once, triggered by the socket event.
      void loadAssist();
    },
    [applyAcceptPayload, loadAssist, sosRequestId],
  );

  // Apply any accept payload buffered before this panel mounted.
  // Main socket (socket/client.ts) forwards sos_assistance_update via emitTo("main").
  useEffect(() => {
    const unlistenPromise = listen<DesktopSosAcceptPayload>(
      EMERGENCY_OVERLAY_ASSISTANCE_UPDATE_EVENT,
      (event) => {
        if (event.payload) {
          handleAssistanceSignal(event.payload);
        }
      },
    );

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, [handleAssistanceSignal]);

  useEffect(() => {
    const container = messagesRef.current;
    if (!container) {
      return;
    }

    // Don't fight the visible Chat scroller while this panel is in a hidden Dashboard pane.
    if (container.closest("[hidden]")) {
      return;
    }

    // Embedded in main Chat: scroll the parent feed, not a nested scroller.
    const parentScroller = embedded
      ? container.closest(".alert-chat-messages")
      : null;
    const target =
      parentScroller instanceof HTMLElement ? parentScroller : container;

    // Only nudge if the last row is clipped — avoid jump-scrolling that hides the
    // "sent to" bot bubble while the comment composer is still on screen.
    const scrollIfNeeded = () => {
      const last = target.querySelector(
        ".sos-chat-row:last-of-type, .sos-chat-error",
      );
      if (!(last instanceof HTMLElement)) {
        return;
      }
      const targetRect = target.getBoundingClientRect();
      const lastRect = last.getBoundingClientRect();
      if (lastRect.bottom <= targetRect.bottom + 8) {
        return;
      }
      last.scrollIntoView({ block: "nearest", behavior: "auto" });
    };

    scrollIfNeeded();
    const frame = requestAnimationFrame(scrollIfNeeded);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [
    assist,
    confirmationMessage,
    firstResponder,
    isBootstrapping,
    uiCopy,
    embedded,
    assist?.comments,
    isSending,
    optimisticComment,
  ]);

  async function handleSend(): Promise<void> {
    const trimmed = commentText.trim();
    if (!trimmed || isSending || readOnly) {
      return;
    }

    setIsSending(true);
    setErrorMessage(null);

    let userId = assist?.user_id;
    if (!userId) {
      try {
        const snapshot = await fetchDesktopSosChat(
          userAadObjectId,
          Number(sosRequestId),
        );
        if (snapshot.assist) {
          setAssist(snapshot.assist);
          userId = snapshot.assist.user_id;
        }
        applyAcceptPayload(snapshot);
      } catch {
        // fall through to userId check
      }
    }

    if (!userId) {
      setErrorMessage("Still loading chat. Please try again in a moment.");
      setIsSending(false);
      return;
    }

    const commentAt = formatTimestamp();
    // Hide textbox immediately — show comment + Got it while the API runs.
    setCommentText("");
    setOptimisticComment({ text: trimmed, at: commentAt });
    setAssist((prev) =>
      prev
        ? {
            ...prev,
            comments: trimmed,
            comment_date: commentAt,
          }
        : {
            id: Number(sosRequestId),
            comments: trimmed,
            comment_date: commentAt,
            user_id: userId,
          },
    );
    writeChatCache({
      comments: trimmed,
      commentDate: commentAt,
      userId,
    });

    const initiator = getCachedSosInitiator();
    const notifyAdminlist =
      adminlist && adminlist.length > 0 && initiator?.user_id
        ? ([adminlist, [initiator]] as [
            SosAdminContact[],
            Array<{ user_id: string; user_name?: string; user_aadobject_id?: string; team_id?: string }>,
          ])
        : undefined;

    const success = await submitAssistanceComment({
      userAadObjectId,
      assistId: Number(sosRequestId),
      userId,
      comment: trimmed,
      ...(notifyAdminlist ? { adminlist: notifyAdminlist } : {}),
    });

    if (success) {
      void loadAssist();
    } else {
      setOptimisticComment(null);
      setAssist((prev) =>
        prev
          ? {
              ...prev,
              comments: undefined,
              comment_date: undefined,
            }
          : prev,
      );
      writeChatCache({
        comments: null,
        commentDate: null,
        userId,
      });
      setCommentText(trimmed);
      setErrorMessage("Failed to send comment. Please try again.");
    }

    setIsSending(false);
  }

  const requestedDate = localRequestedAt;
  const hasComment = Boolean(
    assist?.comments?.trim() || optimisticComment?.text?.trim(),
  );
  // Prefer ack / DB names; interim from adminlist so boot typing does not linger.
  const interimSentToNames = (adminlist || [])
    .map((c) => c.user_name?.trim())
    .filter((n): n is string => Boolean(n))
    .filter((n, i, arr) => arr.indexOf(n) === i)
    .join(", ");
  const sentToFallback =
    (assist?.sent_to_names || sentToNamesProp || interimSentToNames || "").trim();
  const hasAckSentNames = Boolean(sentToFallback);

  const iNeedAssistance = uiCopy?.iNeedAssistance?.trim() || "";
  const sentPrefix =
    uiCopy?.yourRequestForAssistanceHasBeenSentTo?.trim() || "";
  const emergencyDisclaimer = uiCopy?.emergencyDisclaimer?.trim() || "";
  const commentAck =
    uiCopy?.gotItIveSharedYourDetailsWithTheTeam?.trim() || "";
  const commentPlaceholder =
    uiCopy?.typeAdditionalDetailsHere?.trim() || "";
  // Wait for translated UI (and names) — never paint English fallbacks.
  const canShowSentTo = Boolean(sentPrefix && hasAckSentNames);
  const showBootTyping =
    !canShowSentTo &&
    (isBootstrapping || (hasAckSentNames && !sentPrefix));
  // Typing while waiting only before optimistic comment lands.
  const showCommentTyping = isSending && !hasComment;
  const showComposer =
    !historyMode && !readOnly && Boolean(commentPlaceholder) && !hasComment;
  const linkedSentToNames = linkNamesInSentToText(sentToFallback, adminlist);
  const showAcceptCard = Boolean(
    confirmationMessage || firstResponder?.name,
  );
  const acceptTimestamp =
    respondedAt || assist?.FIRST_RESPONDER_RESPONDED_AT || null;
  /** Live socket accept uses real UTC Instant; DB-only field needs SQL-Z normalize. */
  const acceptUsesAssistanceTs = !respondedAt;
  const commentTimestamp =
    assist?.comment_date || optimisticComment?.at || null;
  const commentTextDisplay =
    assist?.comments?.trim() || optimisticComment?.text || "";

  // Mirror Teams NeedAssistance: order accept vs comment by real timestamps.
  let firstResponderBeforeComment = false;
  if (showAcceptCard) {
    if (!hasComment) {
      firstResponderBeforeComment = true;
    } else {
      const acceptMs = parseSosTimestamp(acceptTimestamp);
      const commentMs = parseSosTimestamp(commentTimestamp);
      if (acceptMs > 0 && commentMs > 0) {
        firstResponderBeforeComment = acceptMs < commentMs;
      }
      // If times missing/equal: keep comment before accept (comment usually first).
    }
  }

  const acceptCard = showAcceptCard ? (
    <BotBubble
      timestamp={acceptTimestamp}
      assistanceTimestamp={acceptUsesAssistanceTs}
    >
      <div className="sos-accept-card">
        <p className="sos-accept-message">
          {confirmationMessage
            ? renderMessageWithName(confirmationMessage, firstResponder)
            : (
                <>
                  {firstResponder ? (
                    <OfficerNameLink
                      name={firstResponder.name}
                      chatUrl={firstResponder.chatUrl}
                    />
                  ) : null}{" "}
                  {uiCopy?.isHandlingYourSOSRequest || ""}
                </>
              )}
        </p>
        {(firstResponder?.chatUrl || firstResponder?.callUrl) &&
        (chatButtonLabel || callButtonLabel) ? (
          <div className="sos-accept-actions">
            {firstResponder?.chatUrl && chatButtonLabel ? (
              <button
                type="button"
                className="sos-accept-button"
                onClick={() => void openTeamsUrl(firstResponder.chatUrl!)}
              >
                {chatButtonLabel}
              </button>
            ) : null}
            {firstResponder?.callUrl && callButtonLabel ? (
              <button
                type="button"
                className="sos-accept-button"
                onClick={() => void openTeamsUrl(firstResponder.callUrl!)}
              >
                {callButtonLabel}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </BotBubble>
  ) : null;

  const commentBubbles =
    !historyMode && hasComment ? (
    <>
      <UserBubble timestamp={commentTimestamp} assistanceTimestamp>
        {commentTextDisplay}
      </UserBubble>
      {commentAck ? (
        <BotBubble timestamp={commentTimestamp} assistanceTimestamp>
          {commentAck}
        </BotBubble>
      ) : null}
    </>
  ) : null;

  // Chat history: only post-accept content (Dashboard owns pre-accept flow).
  if (historyMode) {
    if (!showAcceptCard) {
      return (
        <div
          className="sos-chat-panel sos-chat-panel-embedded sos-chat-panel-history-pending"
          aria-hidden
          hidden
        />
      );
    }
    return (
      <div className="sos-chat-panel sos-chat-panel-embedded">
        <div className="sos-chat-messages" ref={messagesRef}>
          {acceptCard}
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        embedded ? "sos-chat-panel sos-chat-panel-embedded" : "sos-chat-panel"
      }
    >
      {!embedded ? (
        <div className="emergency-chat-header">
          <CompanionHeader />
        </div>
      ) : null}

      <div className="sos-chat-messages" ref={messagesRef}>
        {iNeedAssistance ? (
          <UserBubble timestamp={requestedDate}>{iNeedAssistance}</UserBubble>
        ) : null}

        {showBootTyping ? (
          <ChatTypingIndicator timestamp={requestedDate} />
        ) : null}

        {canShowSentTo ? (
          <BotBubble timestamp={requestedDate}>
            {sentPrefix} {linkedSentToNames}.
            {emergencyDisclaimer ? (
              <>
                <br />
                <br />
                {emergencyDisclaimer}
              </>
            ) : null}
          </BotBubble>
        ) : null}

        {firstResponderBeforeComment ? acceptCard : null}
        {commentBubbles}
        {!firstResponderBeforeComment ? acceptCard : null}

        {showCommentTyping ? (
          <ChatTypingIndicator timestamp={localRequestedAt} />
        ) : null}

        {errorMessage ? <p className="sos-chat-error">{errorMessage}</p> : null}
      </div>

      {showComposer ? (
        <div className="sos-chat-input-bar">
          <div className="sos-chat-composer">
            <input
              className="sos-chat-input"
              type="text"
              value={commentText}
              onChange={(event) => setCommentText(event.target.value)}
              placeholder={commentPlaceholder}
              disabled={isSending}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void handleSend();
                }
              }}
            />
            <button
              type="button"
              className="sos-chat-send-icon-btn"
              aria-label="Send"
              disabled={isSending || !commentText.trim()}
              onClick={() => void handleSend()}
            >
              <SendPlaneIcon />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
