import type { NotificationLevel } from "../types/notification";

/** command — server `showEmergencyOverlay` command popup. */
export type EmergencyOverlayMode = "command";

export interface EmergencyOverlayShowPayload {
  mode: EmergencyOverlayMode;
  incId?: string;
  incTitle?: string;
  incGuidance?: string;
  level?: NotificationLevel;
  commandId?: string;
}

export const EMERGENCY_OVERLAY_SHOW_EVENT = "emergency-overlay:show";
export const EMERGENCY_OVERLAY_HIDE_EVENT = "emergency-overlay:hide";
/** Main socket → SOS chat panel (main webview). */
export const EMERGENCY_OVERLAY_ASSISTANCE_UPDATE_EVENT =
  "emergency-overlay:assistance-update";

/** Rust → main webview: global SOS shortcut pressed (agent is paired). */
export const SOS_HOTKEY_PRESSED_EVENT = "sos-hotkey://pressed";

export type SosTriggerSource = "DesktopButton" | "DesktopHotkey";

export type { DesktopSosAcceptPayload } from "../registration/sosAssistanceApi";
