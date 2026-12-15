import { useState } from "react";

import { BotBubble } from "../shared/chatBubbles";
import { reconnectSocket } from "../socket";
import { hideIncidentAlert } from "./showIncidentAlert";

/**
 * Popup card when the agent has been paired but offline for 5+ minutes.
 */
export function ConnectivityOfflineCard() {
  const [isReconnecting, setIsReconnecting] = useState(false);

  function handleReconnect(): void {
    setIsReconnecting(true);
    reconnectSocket();
    // Give the reconnect a moment, then dismiss the toast so Chat/tray can show Online.
    window.setTimeout(() => {
      setIsReconnecting(false);
      void hideIncidentAlert();
    }, 1500);
  }

  return (
    <section
      className="alert-incident-section connectivity-offline-section"
      aria-label="Connection problem"
      data-connectivity-id="offline"
    >
      <BotBubble timestamp={new Date().toISOString()}>
        <div className="alert-adaptive-card connectivity-offline-card">
          <p className="alert-card-title">Unable to connect</p>
          <p className="alert-card-body">
            Safety Check could not reach the server. Alerts may not be delivered
            until you are online. Please click Reconnect, or use Reconnect from
            the tray icon.
          </p>
          <div className="alert-card-actions">
            <button
              type="button"
              className="alert-response-button"
              style={{ backgroundColor: "#2563eb" }}
              disabled={isReconnecting}
              aria-busy={isReconnecting}
              onClick={(event) => {
                event.stopPropagation();
                handleReconnect();
              }}
            >
              {isReconnecting ? "Reconnecting…" : "Reconnect"}
            </button>
          </div>
        </div>
      </BotBubble>
    </section>
  );
}
