import { emit } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { EmergencyOverlayShowPayload } from "./types";
import { EMERGENCY_OVERLAY_HIDE_EVENT } from "./types";

export async function showEmergencyOverlay(
  payload: EmergencyOverlayShowPayload,
): Promise<void> {
  await invoke("show_emergency_overlay", { payload });
}

export async function hideEmergencyOverlay(): Promise<void> {
  await emit(EMERGENCY_OVERLAY_HIDE_EVENT);
  await invoke("hide_emergency_overlay");
}
