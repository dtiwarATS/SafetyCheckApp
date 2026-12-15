import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";

import { hydratePairingFromDisk } from "../registration";
import { AlertSessionPanel } from "./AlertSessionPanel";
import { IncidentAlertPanel } from "./IncidentAlertPanel";
import { IncomingSosAlertPanel } from "./IncomingSosAlertPanel";
import { SosClosedAlertPanel } from "./SosClosedAlertPanel";
import { UnifiedIncidentChatPanel } from "./UnifiedIncidentChatPanel";
import { hideIncidentAlert } from "./showIncidentAlert";
import {
  INCIDENT_ALERT_HIDE_EVENT,
  INCIDENT_ALERT_SHOW_EVENT,
  INCIDENT_ALERT_SHOW_INCOMING_SOS_EVENT,
  INCIDENT_ALERT_SHOW_SESSION_EVENT,
  INCIDENT_ALERT_SHOW_SOS_CLOSED_EVENT,
  INCIDENT_ALERT_SHOW_UNIFIED_EVENT,
  type IncidentAlertShowPayload,
  type IncomingSosAlertPayload,
  type SosClosedBannerPayload,
} from "./types";
import "./alert.css";

type AlertView =
  | { mode: "single"; payload: IncidentAlertShowPayload }
  | { mode: "unified" }
  | { mode: "session" }
  | { mode: "sos-closed"; payload: SosClosedBannerPayload }
  | { mode: "incoming-sos"; payload: IncomingSosAlertPayload }
  | null;

export function IncidentAlertApp() {
  const [view, setView] = useState<AlertView>(null);
  const [pairingReady, setPairingReady] = useState(false);

  useEffect(() => {
    let active = true;
    void hydratePairingFromDisk().finally(() => {
      if (active) {
        setPairingReady(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const showListener = listen<IncidentAlertShowPayload>(
      INCIDENT_ALERT_SHOW_EVENT,
      (event) => {
        if (active) {
          setView({ mode: "single", payload: event.payload });
        }
      },
    );

    const showUnifiedListener = listen(
      INCIDENT_ALERT_SHOW_UNIFIED_EVENT,
      () => {
        if (active) {
          setView({ mode: "unified" });
        }
      },
    );

    const showSessionListener = listen(INCIDENT_ALERT_SHOW_SESSION_EVENT, () => {
      if (active) {
        setView({ mode: "session" });
      }
    });

    const showSosClosedListener = listen<SosClosedBannerPayload>(
      INCIDENT_ALERT_SHOW_SOS_CLOSED_EVENT,
      (event) => {
        if (active) {
          setView({ mode: "sos-closed", payload: event.payload });
        }
      },
    );

    const showIncomingSosListener = listen<IncomingSosAlertPayload>(
      INCIDENT_ALERT_SHOW_INCOMING_SOS_EVENT,
      (event) => {
        if (active) {
          setView({ mode: "incoming-sos", payload: event.payload });
        }
      },
    );

    const hideListener = listen(INCIDENT_ALERT_HIDE_EVENT, () => {
      if (active) {
        setView(null);
      }
    });

    return () => {
      active = false;
      void showListener.then((unlisten) => unlisten());
      void showUnifiedListener.then((unlisten) => unlisten());
      void showSessionListener.then((unlisten) => unlisten());
      void showSosClosedListener.then((unlisten) => unlisten());
      void showIncomingSosListener.then((unlisten) => unlisten());
      void hideListener.then((unlisten) => unlisten());
    };
  }, []);

  if (!view) {
    return (
      <div className="alert-waiting">
        <p>Waiting for safety check alert...</p>
      </div>
    );
  }

  if (view.mode === "session") {
    if (!pairingReady) {
      return (
        <div className="alert-waiting">
          <p>Loading…</p>
        </div>
      );
    }
    return <AlertSessionPanel />;
  }

  if (view.mode === "unified") {
    if (!pairingReady) {
      return (
        <div className="alert-waiting">
          <p>Loading…</p>
        </div>
      );
    }
    return (
      <UnifiedIncidentChatPanel
        onDismiss={() => void hideIncidentAlert()}
        markSosReadOnMount
      />
    );
  }

  if (view.mode === "sos-closed") {
    return <SosClosedAlertPanel payload={view.payload} />;
  }

  if (view.mode === "incoming-sos") {
    if (!pairingReady) {
      return (
        <div className="alert-waiting">
          <p>Loading…</p>
        </div>
      );
    }
    return (
      <IncomingSosAlertPanel
        key={`${view.payload.requestAssistanceid ?? "sos"}-${view.payload.status ?? "open"}-${view.payload.FIRST_RESPONDER ?? ""}`}
        payload={view.payload}
      />
    );
  }

  return (
    <IncidentAlertPanel key={view.payload.commandId} payload={view.payload} />
  );
}
