import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { listen } from "@tauri-apps/api/event";

import { CompanionHeader } from "../emergency/CompanionHeader";
import { ConnectivityOfflineCard } from "./ConnectivityOfflineCard";
import { OfficerSosChatCard } from "./OfficerSosChatCard";
import { IncidentChatSection } from "./UnifiedIncidentChatPanel";
import {
  ALERT_SESSION_CHANGED_EVENT,
  loadAlertSessionItems,
  type AlertSessionItem,
} from "./alertSessionStore";
import { loadStoredIncidents } from "./incidentTimelineStore";
import type { ActiveIncidentRecord } from "./incidentTimelineTypes";
import {
  getOfficerSosRecord,
  OFFICER_SOS_CHANGED_EVENT,
  type OfficerSosRecord,
} from "./sosOfficerChatStore";
import { ACTIVE_INCIDENTS_CHANGED_EVENT } from "./types";
import { hideIncidentAlert } from "./showIncidentAlert";
import { openMainChatTab } from "./openMainChatTab";
import type { PendingChatFocus } from "./pendingChatFocus";
import "./alertChat.css";

/**
 * Popup feed for the current alert session only — newly arrived SC/SOS stacked
 * in one window, not the full Home Chat history.
 */
export function AlertSessionPanel() {
  const [sessionItems, setSessionItems] = useState<AlertSessionItem[]>(() =>
    loadAlertSessionItems(),
  );
  const [incidents, setIncidents] = useState<ActiveIncidentRecord[]>([]);
  const [sosById, setSosById] = useState<Record<string, OfficerSosRecord>>({});
  const messagesRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    async function refresh(): Promise<void> {
      const items = loadAlertSessionItems();
      const allIncidents = await loadStoredIncidents();
      if (!active) {
        return;
      }

      setSessionItems(items);
      setIncidents(allIncidents);

      const nextSos: Record<string, OfficerSosRecord> = {};
      for (const item of items) {
        if (item.kind !== "sos") {
          continue;
        }
        const record = getOfficerSosRecord(item.id);
        if (record) {
          nextSos[item.id] = record;
        }
      }
      setSosById(nextSos);
    }

    void refresh();

    const sessionListener = listen(ALERT_SESSION_CHANGED_EVENT, () => {
      void refresh();
    });
    const incidentsListener = listen(ACTIVE_INCIDENTS_CHANGED_EVENT, () => {
      void refresh();
    });
    const sosListener = listen(OFFICER_SOS_CHANGED_EVENT, () => {
      void refresh();
    });

    return () => {
      active = false;
      void sessionListener.then((unlisten) => unlisten());
      void incidentsListener.then((unlisten) => unlisten());
      void sosListener.then((unlisten) => unlisten());
    };
  }, []);

  const feed = useMemo(() => {
    return sessionItems.map((item) => {
      if (item.kind === "incident") {
        const record = incidents.find((inc) => inc.incId === item.id) ?? null;
        return {
          item,
          record,
          sos: null as OfficerSosRecord | null,
        };
      }
      if (item.kind === "connectivity") {
        return {
          item,
          record: null as ActiveIncidentRecord | null,
          sos: null as OfficerSosRecord | null,
        };
      }
      return {
        item,
        record: null as ActiveIncidentRecord | null,
        sos: sosById[item.id] ?? getOfficerSosRecord(item.id),
      };
    });
  }, [sessionItems, incidents, sosById]);

  function latestFocus(): PendingChatFocus | undefined {
    const last = sessionItems[sessionItems.length - 1];
    if (!last) {
      return undefined;
    }
    if (last.kind === "incident") {
      return { kind: "incident", id: last.id };
    }
    if (last.kind === "sos") {
      return { kind: "sos", id: last.id };
    }
    return undefined;
  }

  function focusFromClickTarget(target: Element): PendingChatFocus | undefined {
    const section = target.closest(
      "[data-inc-id], [data-sos-id], [data-connectivity-id]",
    );
    if (!(section instanceof HTMLElement)) {
      return latestFocus();
    }
    const incId = section.getAttribute("data-inc-id")?.trim();
    if (incId) {
      return { kind: "incident", id: incId };
    }
    const sosId = section.getAttribute("data-sos-id")?.trim();
    if (sosId) {
      return { kind: "sos", id: sosId };
    }
    return latestFocus();
  }

  function handleShellClick(event: MouseEvent<HTMLElement>): void {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    // Keep respond / close / form controls on the toast.
    if (
      target.closest(".alert-close-button") ||
      target.closest(".alert-response-button") ||
      target.closest(".alert-card-actions") ||
      target.closest(".officer-sos-accept-button") ||
      target.closest(".officer-sos-ack-actions") ||
      target.closest("button") ||
      target.closest("input") ||
      target.closest("textarea") ||
      target.closest("select") ||
      target.closest("a")
    ) {
      return;
    }
    // Connectivity alert stays on the toast (Reconnect button); don't jump to Chat.
    if (target.closest("[data-connectivity-id]")) {
      return;
    }
    void openMainChatTab({
      hideToast: true,
      focus: focusFromClickTarget(target),
    });
  }

  return (
    <div
      className="alert-chat-shell alert-chat-shell-clickable alert-chat-shell-toast"
      aria-live="polite"
      onClick={handleShellClick}
      title="Click to open Chat"
    >
      <header className="alert-chat-header">
        <CompanionHeader />
        <button
          type="button"
          className="alert-close-button"
          aria-label="Close"
          onClick={(event) => {
            event.stopPropagation();
            void hideIncidentAlert();
          }}
        >
          ×
        </button>
      </header>

      <div
        ref={messagesRef}
        className="alert-chat-messages sos-chat-messages"
      >
        {feed.length === 0 ? (
          <p className="alert-unified-empty">No alerts in this session.</p>
        ) : (
          feed.map(({ item, record, sos }) => {
            if (item.kind === "connectivity") {
              return (
                <ConnectivityOfflineCard key={`connectivity-${item.id}`} />
              );
            }
            if (item.kind === "incident") {
              if (!record) {
                return null;
              }
              return (
                <IncidentChatSection
                  key={`inc-${item.id}`}
                  record={record}
                  cardVariant="toast"
                />
              );
            }
            if (!sos) {
              return null;
            }
            return (
              <OfficerSosChatCard
                key={`sos-${item.id}`}
                record={sos}
                variant="toast"
              />
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>
    </div>
  );
}
