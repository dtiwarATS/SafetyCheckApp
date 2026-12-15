import { useEffect, useState } from "react";
import {
  cancelSosCountdown,
  sendSosCountdownNow,
  useSosCountdown,
} from "../emergency/sosCountdown";
import { triggerEmergencySos } from "../emergency/triggerEmergencySos";
import type { SosReadiness } from "../stores/appStore";

interface SosButtonProps {
  readiness?: SosReadiness;
}

/** Ring geometry (viewBox units) — sits just outside the 168px button in the 190px wrapper. */
const RING_RADIUS = 90;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function labelForReadiness(readiness: SosReadiness, isSending: boolean): string {
  if (isSending) {
    return "Sending SOS...";
  }
  if (readiness === "loading") {
    return "Setting up...";
  }
  if (readiness === "unavailable") {
    return "SOS unavailable — no safety officers configured";
  }
  return "Tap to send SOS";
}

export function SosButton({ readiness = "loading" }: SosButtonProps) {
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const countdown = useSosCountdown();

  // Esc cancels the shortcut countdown.
  useEffect(() => {
    if (!countdown.active) {
      return;
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === "Escape") {
        cancelSosCountdown();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [countdown.active]);

  // Allow tap while loading/unavailable so we can live-resolve like Tab SOS.
  // Only block while a send is already in flight. During a countdown, tap = send now.
  const disabled = !countdown.active && (isSending || readiness === "loading");

  async function handleClick(): Promise<void> {
    if (countdown.active) {
      sendSosCountdownNow();
      return;
    }
    if (isSending || readiness === "loading") {
      return;
    }

    setIsSending(true);
    setErrorMessage(null);

    try {
      await triggerEmergencySos({ source: "DesktopButton" });
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "Failed to send SOS",
      );
    } finally {
      setIsSending(false);
    }
  }

  const secondsLeft = Math.ceil(countdown.remainingMs / 1000);
  const elapsedFraction = countdown.active
    ? 1 - countdown.remainingMs / countdown.durationMs
    : 0;

  return (
    <section className="hold-sos-section" aria-label="Emergency SOS">
      <div className="hold-sos-wrapper">
        {countdown.active ? (
          <svg className="sos-countdown-ring" viewBox="0 0 190 190" aria-hidden="true">
            <circle className="sos-countdown-ring-track" cx="95" cy="95" r={RING_RADIUS} />
            <circle
              className="sos-countdown-ring-progress"
              cx="95"
              cy="95"
              r={RING_RADIUS}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - elapsedFraction)}
            />
          </svg>
        ) : null}
        <button
          type="button"
          className="hold-sos-button"
          disabled={disabled}
          aria-label={countdown.active ? "Send SOS now" : "Send SOS"}
          onClick={() => void handleClick()}
        >
          {countdown.active ? (
            <span className="sos-countdown-content">
              <span className="sos-countdown-seconds">{secondsLeft}</span>
              <span className="sos-countdown-caption">SOS</span>
            </span>
          ) : isSending ? (
            "..."
          ) : (
            "SOS"
          )}
        </button>
      </div>
      {countdown.active ? (
        <>
          <p className="hold-sos-label sos-countdown-label" aria-live="assertive">
            Sending SOS in {secondsLeft}s — tap to send now
          </p>
          <button
            type="button"
            className="sos-countdown-cancel"
            onClick={() => cancelSosCountdown()}
            autoFocus
          >
            Cancel (Esc)
          </button>
        </>
      ) : (
        <p
          className={
            readiness === "loading"
              ? "hold-sos-label hold-sos-label-loading"
              : readiness === "unavailable"
                ? "hold-sos-label hold-sos-label-unavailable"
                : "hold-sos-label"
          }
        >
          {labelForReadiness(readiness, isSending)}
        </p>
      )}
      {errorMessage && !countdown.active ? (
        <p className="hold-sos-error">{errorMessage}</p>
      ) : null}
    </section>
  );
}
