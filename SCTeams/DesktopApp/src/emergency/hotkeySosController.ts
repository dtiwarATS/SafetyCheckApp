import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { logger } from "../logging";
import {
  isSosCountdownActive,
  sendSosCountdownNow,
  startSosCountdown,
} from "./sosCountdown";
import { isSosSendInFlight } from "./triggerEmergencySos";
import { SOS_HOTKEY_PRESSED_EVENT } from "./types";

const COUNTDOWN_SECONDS = 5;

let started = false;

/**
 * Shortcut = same as tapping SOS on the Dashboard, plus a cancellable countdown:
 * open the agent window and run the countdown on the SOS button. Pressing again
 * during the countdown sends immediately.
 */
async function handlePressed(): Promise<void> {
  if (isSosSendInFlight()) {
    // A send is already going — just show it; never double-send.
    await logger.info("sos", "SOS shortcut pressed while sending; showing agent");
    await invoke("show_main_window_cmd");
    return;
  }

  if (isSosCountdownActive()) {
    await logger.info("sos", "SOS shortcut pressed again during countdown; sending now");
    sendSosCountdownNow();
    return;
  }

  // Start first so HomePanel (subscribed to the countdown) switches to the SOS button
  // before the window paints.
  startSosCountdown(COUNTDOWN_SECONDS, "DesktopHotkey");
  await logger.info("sos", "SOS shortcut countdown started", {
    seconds: COUNTDOWN_SECONDS,
  });
  await invoke("show_main_window_cmd").catch(async (error) => {
    await logger.error("sos", "Failed to show agent for SOS countdown", {
      error: error instanceof Error ? error.message : String(error),
    });
  });
}

/**
 * Main webview only (owns the socket, pairing and recipient cache). Lives for the
 * whole app, like startSocketEventBridges — deliberately no unlisten: with
 * StrictMode's mount → cleanup → mount, an async unlisten from the first cleanup
 * would tear down the listeners the second mount reuses, silently dropping presses.
 */
export function startHotkeySosController(): void {
  if (started) {
    return;
  }
  started = true;

  void listen(SOS_HOTKEY_PRESSED_EVENT, () => void handlePressed());
}
