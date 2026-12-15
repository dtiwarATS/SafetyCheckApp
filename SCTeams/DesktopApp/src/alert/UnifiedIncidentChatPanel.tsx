import { useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";

import { CompanionHeader } from "../emergency/CompanionHeader";
import {
  renderInitialMessageBody,
  stripLegacyPlaceholders,
} from "./alertMessageHelpers";
import { IncidentChatTimeline } from "./IncidentChatTimeline";
import {
  LastReadDivider,
  OfficerSosChatCard,
} from "./OfficerSosChatCard";
import { SafetyCheckInitialCard } from "./SafetyCheckInitialCard";
import { openMainChatTab } from "./openMainChatTab";
import {
  queueIncidentResponseForChat,
  subscribePendingIncidentResponse,
  takePendingIncidentResponse,
  type PendingIncidentResponse,
} from "./pendingIncidentResponse";
import {
  ACTIVE_INCIDENTS_CHANGED_EVENT,
  resolveIncidentResponseOptions,
  type IncidentAlertShowPayload,
} from "./types";
import { useIncidentChatActions } from "./useIncidentChatActions";
import {
  deserializeTimeline,
  loadStoredIncidents,
} from "./incidentTimelineStore";
import type { ActiveIncidentRecord } from "./incidentTimelineTypes";
import {
  takePendingChatFocus,
  type PendingChatFocus,
} from "./pendingChatFocus";
import {
  loadOfficerSosRecords,
  markAllOfficerSosRead,
  OFFICER_SOS_CHANGED_EVENT,
  type OfficerSosRecord,
} from "./sosOfficerChatStore";
import { VictimSosChatBlock } from "./VictimSosChatBlock";
import {
  getVictimSosSession,
  subscribeVictimSos,
  type VictimSosSession,
} from "../emergency/victimSosStore";
import { TRAY_NAVIGATE_EVENT } from "../tray";
import { useIsMainWindowMaximized } from "../windows/useIsMainWindowMaximized";
import "../emergency/sosChat.css";
import "./alertChat.css";

interface IncidentChatSectionProps {
  record: ActiveIncidentRecord;
  onDismiss?: () => void;
  /** toast = compact card without BotBubble chrome. */
  cardVariant?: "chat" | "toast";
}

export function IncidentChatSection({
  record,
  cardVariant = "chat",
}: IncidentChatSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const pendingResponseStarted = useRef(false);
  const payload = {
    commandId: record.commandId,
    deviceId: record.deviceId,
    userAadObjectId: record.userAadObjectId,
    teamId: record.teamId,
    incId: record.incId,
    incTitle: record.incTitle,
    incTypeId: record.incTypeId,
    incGuidance: record.incGuidance,
    helloText: record.helloText,
    messageBody: record.messageBody,
    level: record.level,
    responseOptions: record.responseOptions,
    responseType: record.responseType,
    sentAt: record.sentAt,
    creator: record.creator,
  } satisfies IncidentAlertShowPayload;

  const initialState = deserializeTimeline(record.timeline);
  const helloText = payload.helloText?.trim() || "";
  const responseOptions = resolveIncidentResponseOptions(
    payload.responseOptions,
    payload.incTypeId,
  );
  const messageBodyText =
    payload.messageBody?.trim() ||
    stripLegacyPlaceholders(payload.incGuidance || "", payload.incTitle) ||
    (responseOptions.length > 0
      ? "Please select a response below to confirm your status."
      : "Please review this message.");

  const initialTimestamp =
    payload.sentAt?.trim() || record.receivedAt || new Date().toISOString();

  const {
    timeline,
    isSubmitting,
    errorMessage,
    creator,
    submittedCommentCards,
    handleResponse,
    handleCommentSubmit,
  } = useIncidentChatActions({
    payload,
    initialTimeline: initialState.timeline,
    initialSubmittedCommentCards: initialState.submittedCommentCards,
    initialCreator: record.creator ?? null,
  });

  const initialMessageBody = renderInitialMessageBody(
    messageBodyText,
    creator,
    payload.incTitle,
  );

  // Toast queued a response (cross-webview) — continue typing + follow-up in Chat.
  useEffect(() => {
    if (cardVariant === "toast") {
      return;
    }

    const startFromPending = (pending: PendingIncidentResponse) => {
      if (pending.incId !== record.incId || pendingResponseStarted.current) {
        return;
      }
      pendingResponseStarted.current = true;
      void handleResponse(pending.optionId, pending.optionLabel);
    };

    const queued = takePendingIncidentResponse(record.incId);
    if (queued) {
      startFromPending(queued);
    }

    const unsubscribe = subscribePendingIncidentResponse((pending) => {
      startFromPending(pending);
      takePendingIncidentResponse(record.incId);
    });

    return unsubscribe;
  }, [cardVariant, handleResponse, record.incId]);

  // Responding grows timeline without changing feed.length — scroll the chat scroller.
  useEffect(() => {
    const scrollToEnd = () => {
      const container = sectionRef.current?.closest(".sos-chat-messages");
      if (container instanceof HTMLElement) {
        container.scrollTop = container.scrollHeight;
      }
    };
    scrollToEnd();
    const frame = requestAnimationFrame(scrollToEnd);
    return () => cancelAnimationFrame(frame);
  }, [timeline]);

  async function handleCardResponse(
    optionId: number,
    optionLabel: string,
  ): Promise<void> {
    if (cardVariant === "toast") {
      await queueIncidentResponseForChat({
        incId: record.incId,
        optionId,
        optionLabel,
      });
      await openMainChatTab({
        hideToast: true,
        focus: { kind: "incident", id: record.incId },
      });
      return;
    }
    await handleResponse(optionId, optionLabel);
  }

  return (
    <section
      ref={sectionRef}
      className="alert-incident-section"
      aria-label={payload.incTitle}
      data-inc-id={payload.incId}
    >
      <SafetyCheckInitialCard
        helloText={helloText}
        messageBody={initialMessageBody}
                      responseOptions={responseOptions}
        timestamp={initialTimestamp}
        isSubmitting={cardVariant === "toast" ? false : isSubmitting}
        level={payload.level}
        variant={cardVariant}
        onResponse={(optionId, optionLabel) =>
          void handleCardResponse(optionId, optionLabel)
        }
      />

      {cardVariant === "toast" ? null : (
        <IncidentChatTimeline
          timeline={timeline}
          creator={creator}
          isSubmitting={isSubmitting}
          submittedCommentCards={submittedCommentCards}
          onCommentSubmit={(cardId, comment) =>
            void handleCommentSubmit(cardId, comment)
          }
        />
      )}

      {cardVariant !== "toast" && errorMessage ? (
        <p className="alert-chat-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </section>
  );
}

export type UnifiedIncidentChatVariant = "window" | "embedded";

interface UnifiedIncidentChatPanelProps {
  onDismiss?: () => void;
  variant?: UnifiedIncidentChatVariant;
  /** When true (Chat tab visible), clear SOS unread after paint. */
  markSosReadOnMount?: boolean;
  /**
   * When true, render the paired user's own SOS session in this feed.
   * HomePanel sets this only while the Chat tab is visible so Dashboard
   * and Chat do not mount two SosChatPanels at once.
   */
  showVictimSos?: boolean;
  /** Chat history: hide comment composer (Dashboard SOS panel owns input). */
  victimSosReadOnly?: boolean;
}

type ChatFeedItem =
  | { kind: "incident"; sortAt: number; key: string; record: ActiveIncidentRecord }
  | { kind: "sos"; sortAt: number; key: string; record: OfficerSosRecord }
  | {
      kind: "victim_sos";
      sortAt: number;
      key: string;
      session: VictimSosSession;
    };

export function UnifiedIncidentChatPanel({
  onDismiss,
  variant = "window",
  markSosReadOnMount = false,
  showVictimSos = false,
  victimSosReadOnly = false,
}: UnifiedIncidentChatPanelProps) {
  const [records, setRecords] = useState<ActiveIncidentRecord[]>([]);
  const [sosRecords, setSosRecords] = useState<OfficerSosRecord[]>([]);
  const [victimSos, setVictimSos] = useState<VictimSosSession>(() =>
    getVictimSosSession(),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [lastReadBeforeKey, setLastReadBeforeKey] = useState<string | null>(
    null,
  );
  const lastReadCaptured = useRef(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const suppressAutoScrollUntil = useRef(0);
  const isEmbedded = variant === "embedded";
  const isMaximized = useIsMainWindowMaximized();

  useEffect(() => {
    return subscribeVictimSos(setVictimSos);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadRecords() {
      setIsLoading(true);
      try {
        const incidents = await loadStoredIncidents();
        if (active) {
          setRecords(incidents);
          setSosRecords(loadOfficerSosRecords());
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadRecords();

    const changedListener = listen(ACTIVE_INCIDENTS_CHANGED_EVENT, () => {
      if (!active) {
        return;
      }
      void loadStoredIncidents().then((incidents) => {
        if (active) {
          setRecords(incidents);
          setIsLoading(false);
        }
      });
    });

    const sosListener = listen(OFFICER_SOS_CHANGED_EVENT, () => {
      if (active) {
        setSosRecords(loadOfficerSosRecords());
      }
    });

    return () => {
      active = false;
      void changedListener.then((unlisten) => unlisten());
      void sosListener.then((unlisten) => unlisten());
      if (markSosReadOnMount) {
        markAllOfficerSosRead();
      }
    };
  }, [markSosReadOnMount]);

  const feed = useMemo((): ChatFeedItem[] => {
    const items: ChatFeedItem[] = [
      ...records.map((record) => ({
        kind: "incident" as const,
        sortAt: new Date(record.receivedAt || 0).getTime() || 0,
        key: `inc-${record.incId}`,
        record,
      })),
      ...sosRecords.map((record) => ({
        kind: "sos" as const,
        sortAt: new Date(record.receivedAt || 0).getTime() || 0,
        key: `sos-${record.requestAssistanceid}`,
        record,
      })),
    ];

    // Chat history: place accepted victim SOS by start time (accept card only).
    if (
      showVictimSos &&
      victimSos.status === "active" &&
      victimSos.sosRequestId != null &&
      victimSos.acceptedAt
    ) {
      items.push({
        kind: "victim_sos",
        sortAt: new Date(victimSos.startedAt || 0).getTime() || 0,
        key: `victim-sos-${victimSos.sosRequestId}`,
        session: victimSos,
      });
    }

    items.sort((a, b) => {
      if (a.sortAt !== b.sortAt) {
        return a.sortAt - b.sortAt;
      }
      return a.key.localeCompare(b.key);
    });
    return items;
  }, [records, sosRecords, showVictimSos, victimSos]);

  const showEmpty = !isLoading && feed.length === 0;
  // Capture Last read once for this Chat visit so it stays while viewing.
  useEffect(() => {
    if (lastReadCaptured.current || isLoading) {
      return;
    }
    const unread = feed.find(
      (item) => item.kind === "sos" && item.record.unread,
    );
    if (unread) {
      setLastReadBeforeKey(unread.key);
      lastReadCaptured.current = true;
    }
  }, [feed, isLoading]);

  // New SOS while Chat is open: move Last read to the newest unread.
  useEffect(() => {
    const unread = feed.find(
      (item) => item.kind === "sos" && item.record.unread,
    );
    if (unread && lastReadCaptured.current) {
      setLastReadBeforeKey(unread.key);
    }
  }, [sosRecords, feed]);

  useEffect(() => {
    const container = messagesRef.current;
    const end = messagesEndRef.current;
    if (!container) {
      return;
    }

    const scrollToEnd = () => {
      if (Date.now() < suppressAutoScrollUntil.current) {
        return;
      }
      container.scrollTop = container.scrollHeight;
      end?.scrollIntoView({ block: "end", inline: "nearest" });
    };

    scrollToEnd();
    const frame1 = requestAnimationFrame(() => {
      scrollToEnd();
      requestAnimationFrame(scrollToEnd);
    });
    const t1 = window.setTimeout(scrollToEnd, 50);
    const t2 = window.setTimeout(scrollToEnd, 200);
    const t3 = window.setTimeout(scrollToEnd, 400);

    return () => {
      cancelAnimationFrame(frame1);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [
    feed.length,
    lastReadBeforeKey,
    isLoading,
    showVictimSos,
    victimSos.status,
    victimSos.sosRequestId,
  ]);

  // Keep pinned to bottom when SOS / SC content grows (confirmation, comments).
  useEffect(() => {
    const container = messagesRef.current;
    if (!container || typeof ResizeObserver === "undefined") {
      return;
    }

    const scrollToEnd = () => {
      if (Date.now() < suppressAutoScrollUntil.current) {
        return;
      }
      container.scrollTop = container.scrollHeight;
      messagesEndRef.current?.scrollIntoView({
        block: "end",
        inline: "nearest",
      });
    };

    const observer = new ResizeObserver(() => {
      scrollToEnd();
    });
    observer.observe(container);
    for (const child of Array.from(container.children)) {
      if (child instanceof Element) {
        observer.observe(child);
      }
    }

    return () => observer.disconnect();
  }, [feed.length]);

  function scrollToFocus(focus: PendingChatFocus): void {
    const container = messagesRef.current;
    if (!container) {
      return;
    }
    const attr = focus.kind === "incident" ? "data-inc-id" : "data-sos-id";
    const nodes = container.querySelectorAll(`[${attr}]`);
    let target: HTMLElement | null = null;
    for (const node of Array.from(nodes)) {
      if (
        node instanceof HTMLElement &&
        node.getAttribute(attr) === focus.id
      ) {
        target = node;
        break;
      }
    }
    if (target) {
      suppressAutoScrollUntil.current = Date.now() + 600;
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    container.scrollTop = container.scrollHeight;
    messagesEndRef.current?.scrollIntoView({
      block: "end",
      inline: "nearest",
    });
  }

  // Toast / navigate asked to focus a specific SC or officer SOS.
  useEffect(() => {
    if (isLoading) {
      return;
    }

    const applyFocus = (focus: PendingChatFocus | null) => {
      if (!focus) {
        return;
      }
      scrollToFocus(focus);
      const t1 = window.setTimeout(() => scrollToFocus(focus), 80);
      const t2 = window.setTimeout(() => scrollToFocus(focus), 250);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    };

    const pending = takePendingChatFocus();
    const clearPendingApply = applyFocus(pending);

    const navigateListener = listen<{
      tab?: string;
      focus?: PendingChatFocus | null;
    }>(TRAY_NAVIGATE_EVENT, (event) => {
      const tab = event.payload?.tab?.trim().toLowerCase();
      if (tab && tab !== "chat") {
        return;
      }
      const focus =
        event.payload?.focus && event.payload.focus.id
          ? event.payload.focus
          : takePendingChatFocus();
      applyFocus(focus);
    });

    return () => {
      clearPendingApply?.();
      void navigateListener.then((unlisten) => unlisten());
    };
    // Only re-bind when loading finishes / feed identity changes enough to mount nodes.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: avoid re-taking pending focus
  }, [isLoading, feed.length]);

  const emptyMessage = isEmbedded
    ? "No active safety checks or SOS alerts"
    : "No active incidents to show.";

  return (
    <div
      className={[
        "alert-chat-shell",
        isEmbedded ? "alert-chat-shell-embedded" : "",
        isMaximized ? "alert-chat-shell-maximized" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      aria-live="polite"
    >
      {!isEmbedded ? (
        <header className="alert-chat-header">
          <CompanionHeader />
          {onDismiss ? (
            <button
              type="button"
              className="alert-close-button"
              aria-label="Close"
              onClick={onDismiss}
            >
              ×
            </button>
          ) : null}
        </header>
      ) : null}

      <div
        ref={messagesRef}
        className="alert-chat-messages sos-chat-messages"
      >
        {isLoading ? (
          <p className="alert-unified-loading">Loading incidents...</p>
        ) : showEmpty ? (
          <p className="alert-unified-empty">{emptyMessage}</p>
        ) : (
          feed.map((item) => (
            <div
              key={item.key}
              {...(item.kind === "victim_sos"
                ? {
                    "data-sos-id":
                      item.session.sosRequestId != null
                        ? String(item.session.sosRequestId)
                        : undefined,
                  }
                : item.kind === "sos"
                  ? {
                      "data-sos-id": String(item.record.requestAssistanceid),
                    }
                  : item.kind === "incident"
                    ? { "data-inc-id": item.record.incId }
                    : {})}
            >
              {item.key === lastReadBeforeKey ? <LastReadDivider /> : null}
              {item.kind === "incident" ? (
                <IncidentChatSection record={item.record} />
              ) : item.kind === "sos" ? (
                <OfficerSosChatCard record={item.record} />
              ) : (
                <VictimSosChatBlock
                  session={item.session}
                  readOnly={victimSosReadOnly}
                  historyMode={victimSosReadOnly}
                />
              )}
            </div>
          ))
        )}

        {/* Headless: keep accept listeners while Chat is open before officer accepts. */}
        {showVictimSos &&
        victimSosReadOnly &&
        victimSos.status === "active" &&
        victimSos.sosRequestId != null &&
        !victimSos.acceptedAt ? (
          <div hidden aria-hidden>
            <VictimSosChatBlock
              session={victimSos}
              readOnly
              historyMode
            />
          </div>
        ) : null}

        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}
