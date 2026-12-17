import { invoke } from "@tauri-apps/api/core";

export type AlertSoundId = "none" | "tone1" | "tone2" | "tone3" | "tone4";

/**
 * Play the alert tone chosen in the tray ("Alert sound"), or `soundId` if given, once.
 * Played natively by the Rust side (src-tauri/src/sound): the hidden webview could not
 * play audio reliably. "None" plays nothing. Failures are swallowed so the alert UI still
 * opens (the Rust side logs them).
 */
export async function playScAlertSound(soundId?: AlertSoundId): Promise<void> {
  try {
    await invoke("play_alert_sound", { sound: soundId ?? null });
  } catch {
    // Ignore: sound must never block the alert.
  }
}
