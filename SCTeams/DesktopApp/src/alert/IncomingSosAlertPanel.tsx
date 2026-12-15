import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";

import { CompanionHeader } from "../emergency/CompanionHeader";
import {
  LastReadDivider,
  OfficerSosChatCard,
} from "./OfficerSosChatCard";
import { hideIncidentAlert } from "./showIncidentAlert";
import {
  getOfficerSosRecord,
  markAllOfficerSosRead,
  OFFICER_SOS_CHANGED_EVENT,
  upsertIncomingOfficerSos,
  type OfficerSosRecord,
} from "./sosOfficerChatStore";
import type { IncomingSosAlertPayload } from "./types";
import "./alertChat.css";

interface IncomingSosAlertPanelProps {
  payload: IncomingSosAlertPayload;
}

function resolveSosId(payload: IncomingSosAlertPayload): string | null {
  if (payload.requestAssistanceid == null || payload.requestAssistanceid === "") {
    return null;
  }
  return String(payload.requestAssistanceid);
}

export function IncomingSosAlertPanel({ payload }: IncomingSosAlertPanelProps) {
  const sosId = resolveSosId(payload);
  const [record, setRecord] = useState<OfficerSosRecord | null>(() => {
    if (!sosId) {
      return null;
    }
    return getOfficerSosRecord(sosId) ?? upsertIncomingOfficerSos(payload);
  });

  useEffect(() => {
    if (!sosId) {
      return;
    }

    function refresh(): void {
      const next = getOfficerSosRecord(sosId!);
      if (next) {
        setRecord(next);
        return;
      }
      setRecord(upsertIncomingOfficerSos(payload));
    }

    refresh();

    const unlistenPromise = listen(OFFICER_SOS_CHANGED_EVENT, () => {
      refresh();
    });

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh from store by sosId
  }, [sosId]);

  const showLastRead = Boolean(record?.unread && record.status === "open");

  return (
    <div className="alert-chat-shell" aria-live="polite">
      <header className="alert-chat-header">
        <CompanionHeader />
        <button
          type="button"
          className="alert-close-button"
          aria-label="Close"
          onClick={() => {
            markAllOfficerSosRead();
            void hideIncidentAlert();
          }}
        >
          ×
        </button>
      </header>

      <div className="alert-chat-messages sos-chat-messages">
        {showLastRead ? <LastReadDivider /> : null}
        {record ? (
          <OfficerSosChatCard
            record={record}
            adminAadObjectIdFallback={payload.adminAadObjectId}
          />
        ) : (
          <p className="alert-unified-empty">SOS details unavailable.</p>
        )}
      </div>
    </div>
  );
}
