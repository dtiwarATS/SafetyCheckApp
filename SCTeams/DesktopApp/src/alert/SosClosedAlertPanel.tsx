import { CompanionHeader } from "../emergency/CompanionHeader";
import { hideIncidentAlert } from "./showIncidentAlert";
import type { SosClosedBannerPayload } from "./types";
import "../emergency/emergency.css";
import "./alertChat.css";
import "./sosClosedAlert.css";

interface SosClosedAlertPanelProps {
  payload: SosClosedBannerPayload;
}

function formatRaisedOnLocal(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function SosClosedAlertPanel({ payload }: SosClosedAlertPanelProps) {
  const title = payload.title?.trim() || "SOS Request Closed";
  const raisedOnLabel = formatRaisedOnLocal(payload.requestedAt);
  const closer = payload.closedByName?.trim() || "a safety officer";
  const message = raisedOnLabel
    ? `Your SOS request raised on ${raisedOnLabel} has been marked as closed by ${closer}.`
    : payload.message?.trim() ||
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
