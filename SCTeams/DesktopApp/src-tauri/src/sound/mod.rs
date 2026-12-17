//! Alert tones played natively (Windows PlaySound), independent of any webview.
//!
//! The hidden main webview could not play audio reliably (WebView2 can block audio started
//! without a user gesture, and failures were silent), so tones are compiled into the exe
//! and played from Rust.

use crate::prefs::{load_agent_prefs, parse_alert_sound, ALERT_SOUND_NONE};

static TONE_1: &[u8] = include_bytes!("../../../public/sounds/tone-1.wav");
static TONE_2: &[u8] = include_bytes!("../../../public/sounds/tone-2.wav");
static TONE_3: &[u8] = include_bytes!("../../../public/sounds/tone-3.wav");
static TONE_4: &[u8] = include_bytes!("../../../public/sounds/tone-4.wav");

fn tone_bytes(sound: &str) -> Option<&'static [u8]> {
    match sound {
        "tone1" => Some(TONE_1),
        "tone2" => Some(TONE_2),
        "tone3" => Some(TONE_3),
        "tone4" => Some(TONE_4),
        _ => None,
    }
}

/// Play `sound` once (a tone id, or "none" for silence). Asynchronous: returns at once,
/// and a new tone replaces one that is still playing.
pub fn play(sound: &str) {
    if sound == ALERT_SOUND_NONE {
        tracing::info!(target = "agent::alert", "alert sound is None; not playing");
        return;
    }
    let Some(bytes) = tone_bytes(sound) else {
        tracing::warn!(target = "agent::alert", sound, "unknown alert sound; not playing");
        return;
    };
    match play_wav(bytes) {
        Ok(()) => tracing::info!(target = "agent::alert", sound, "alert sound played"),
        Err(error) => tracing::warn!(
            target = "agent::alert",
            sound,
            error = %error,
            "failed to play alert sound"
        ),
    }
}

/// Play the tone chosen in the tray (nothing when it is None).
pub fn play_selected() {
    play(&load_agent_prefs().alert_sound);
}

#[cfg(windows)]
fn play_wav(bytes: &'static [u8]) -> Result<(), String> {
    use windows_sys::Win32::Media::Audio::{PlaySoundW, SND_ASYNC, SND_MEMORY, SND_NODEFAULT};

    // SND_MEMORY: the first argument points at the in-memory WAV. The bytes are 'static,
    // so they stay valid for the whole asynchronous playback.
    let ok = unsafe {
        PlaySoundW(
            bytes.as_ptr() as *const u16,
            std::ptr::null_mut(),
            SND_MEMORY | SND_ASYNC | SND_NODEFAULT,
        )
    };
    if ok != 0 {
        Ok(())
    } else {
        Err("PlaySoundW returned FALSE (no audio device?)".to_string())
    }
}

#[cfg(not(windows))]
fn play_wav(_bytes: &'static [u8]) -> Result<(), String> {
    Err("native alert sound is only implemented on Windows".to_string())
}

/// Frontend entry: play `sound` if given and valid, otherwise the tone chosen in the tray.
#[tauri::command]
pub fn play_alert_sound(sound: Option<String>) {
    match sound.as_deref().and_then(parse_alert_sound) {
        Some(id) => play(id),
        None => play_selected(),
    }
}
