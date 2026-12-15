import { invoke } from "@tauri-apps/api/core";

export type AlertSoundId = "tone1" | "tone2" | "tone3" | "tone4";

const ALERT_SOUND_FILES: Record<AlertSoundId, string> = {
  tone1: "/sounds/tone-1.wav",
  tone2: "/sounds/tone-2.wav",
  tone3: "/sounds/tone-3.wav",
  tone4: "/sounds/tone-4.wav",
};

function isAlertSoundId(value: unknown): value is AlertSoundId {
  return (
    value === "tone1" ||
    value === "tone2" ||
    value === "tone3" ||
    value === "tone4"
  );
}

async function resolveAlertSoundId(soundId?: string): Promise<AlertSoundId> {
  if (isAlertSoundId(soundId)) {
    return soundId;
  }

  try {
    const prefs = await invoke<{ alertSound?: string }>("get_agent_prefs");
    if (isAlertSoundId(prefs.alertSound)) {
      return prefs.alertSound;
    }
  } catch {
    // Fall through to default.
  }

  return "tone4";
}

/**
 * Play the selected Safety Check alert tone once (no loop).
 * Failures are swallowed so alert UI still opens.
 */
export async function playScAlertSound(soundId?: string): Promise<void> {
  try {
    const id = await resolveAlertSoundId(soundId);
    const audio = new Audio(ALERT_SOUND_FILES[id]);
    audio.loop = false;
    void audio.play().catch(() => {
      // Ignore autoplay / decode failures.
    });
  } catch {
    // Ignore Audio constructor failures.
  }
}
