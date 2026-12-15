import { useSyncExternalStore } from "react";
import { logger } from "../logging";
import { triggerEmergencySos } from "./triggerEmergencySos";
import type { SosTriggerSource } from "./types";

/**
 * Cancellable "SOS sends in N seconds" countdown shown on the Dashboard SOS button
 * (SOS shortcut path). Main webview only.
 */
export interface SosCountdownState {
  active: boolean;
  /** Total countdown length (ms). */
  durationMs: number;
  /** Time left (ms), updated every TICK_MS. */
  remainingMs: number;
}

const TICK_MS = 100;

const idle: SosCountdownState = { active: false, durationMs: 0, remainingMs: 0 };

let state: SosCountdownState = idle;
let timer: ReturnType<typeof setInterval> | null = null;
let endsAt = 0;
let pendingSource: SosTriggerSource = "DesktopHotkey";
const listeners = new Set<() => void>();

function setState(next: SosCountdownState): void {
  state = next;
  listeners.forEach((listener) => listener());
}

function stopTimer(): void {
  if (timer != null) {
    clearInterval(timer);
    timer = null;
  }
}

function fire(): void {
  stopTimer();
  setState(idle);
  void logger.info("sos", "SOS countdown finished; sending", { source: pendingSource });
  triggerEmergencySos({ source: pendingSource }).catch(() => {
    // triggerEmergencySos logs and shows the error (with Retry) on the Dashboard.
  });
}

export function isSosCountdownActive(): boolean {
  return state.active;
}

export function startSosCountdown(seconds: number, source: SosTriggerSource): void {
  if (state.active) {
    return;
  }
  pendingSource = source;
  const durationMs = seconds * 1000;
  endsAt = Date.now() + durationMs;
  setState({ active: true, durationMs, remainingMs: durationMs });

  // Deadline-based so a throttled tick can't stretch the countdown.
  timer = setInterval(() => {
    const remainingMs = Math.max(0, endsAt - Date.now());
    if (remainingMs === 0) {
      fire();
      return;
    }
    setState({ ...state, remainingMs });
  }, TICK_MS);
}

/** Skip the rest of the countdown (tap SOS / press the shortcut again). */
export function sendSosCountdownNow(): void {
  if (!state.active) {
    return;
  }
  void logger.info("sos", "SOS countdown skipped; sending now");
  fire();
}

export function cancelSosCountdown(): void {
  if (!state.active) {
    return;
  }
  stopTimer();
  setState(idle);
  void logger.info("sos", "SOS countdown cancelled");
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSosCountdown(): SosCountdownState {
  return useSyncExternalStore(subscribe, () => state);
}
