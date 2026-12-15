import { CompanionHeader } from "../emergency/CompanionHeader";
import { hideIncidentAlert } from "./showIncidentAlert";
import type { SosClosedBannerPayload } from "./types";
import "../emergency/emergency.css";
import "./alertChat.css";
import "./sosClosedAlert.css";

interface SosClosedAlertPanelProps {
  payload: SosClosedBannerPayload;
}

export function SosClosedAlertPanel({ payload }: SosClosedAlertPanelProps) {
  const title = payload.title?.trim() || "SOS Request Closed";
  const message =
    payload.message?.trim() ||
    "Your SOS request has been marked as closed.";
  const comment = payload.comment?.trim() || "";
  const footer =
    payload.footerMessage?.trim() ||
    "If this was closed by mistake, please go to the Dashboard tab and click I Need Assistance again.";

  return (
    <div className="sos-closed-alert-shell" aria-live="polite">
      <header className="sos-closed-alert-header">
        <CompanionHeader />
        <button
          type="button"
          className="alert-close-button"
          aria-label="Close"
          onClick={() => void hideIncidentAlert()}
        >
          ×
        </button>
      </header>

      <div className="sos-closed-alert-body">
        <h1 className="sos-closed-alert-title">{title}</h1>
        <p className="sos-closed-alert-message">{message}</p>
        {comment ? (
          <p className="sos-closed-alert-comment">
            <strong>Message:</strong> {comment}
          </p>
        ) : null}
        <p className="sos-closed-alert-footer">{footer}</p>
      </div>
    </div>
  );
}
