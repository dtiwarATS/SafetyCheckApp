import { logger } from "../logging";
import { CompanionHeader } from "./CompanionHeader";
import { hideEmergencyOverlay } from "./showEmergencyOverlay";
import type { EmergencyOverlayShowPayload } from "./types";
import "./emergency.css";

interface EmergencyOverlayPanelProps {
  payload: EmergencyOverlayShowPayload;
}

/** Server `showEmergencyOverlay` command popup. */
export function EmergencyOverlayPanel({ payload }: EmergencyOverlayPanelProps) {
  async function handleClose(): Promise<void> {
    await logger.info("sos", "Emergency overlay closed");
    await hideEmergencyOverlay();
  }

  return (
    <div className="emergency-shell">
      <button
        type="button"
        className="emergency-close-button"
        aria-label="Close"
        onClick={() => void handleClose()}
      >
        ×
      </button>
      <section className="emergency-card companion-card command-mode">
        <div className="companion-accent companion-accent-warning" />
        <div className="companion-card-body">
          <CompanionHeader />
          <h1 className="emergency-title">
            {payload.incTitle || "Emergency Alert"}
          </h1>
          <p className="emergency-guidance">
            {payload.incGuidance ||
              "A critical safety alert has been issued for your organization."}
          </p>
          <div className="emergency-actions">
            <button
              type="button"
              className="emergency-button secondary"
              onClick={() => void handleClose()}
            >
              Dismiss
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
