//! Global SOS keyboard shortcut.
//!
//! Paired: the press is forwarded to the main webview (`sos-hotkey://pressed`), which owns
//! the SOS flow (countdown on the SOS button → socket `sos_request`). Unpaired: the press
//! just brings up the pairing window.

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Runtime};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutEvent, ShortcutState};

use crate::prefs::load_agent_prefs;

pub const SOS_HOTKEY_PRESSED_EVENT: &str = "sos-hotkey://pressed";

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HotkeyStatus {
    Off,
    Active(String),
    /// Another app owns the combination (or it failed to parse).
    Unavailable(String),
}

static STATUS: Mutex<HotkeyStatus> = Mutex::new(HotkeyStatus::Off);

pub fn current_status() -> HotkeyStatus {
    STATUS
        .lock()
        .map(|guard| guard.clone())
        .unwrap_or(HotkeyStatus::Off)
}

fn set_status(status: HotkeyStatus) {
    if let Ok(mut guard) = STATUS.lock() {
        *guard = status;
    }
}

/// Plugin with the single SOS handler. Register before `register_from_prefs`.
pub fn plugin<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _shortcut, event| handle_shortcut(app, event))
        .build()
}

fn handle_shortcut<R: Runtime>(app: &AppHandle<R>, event: ShortcutEvent) {
    if event.state() != ShortcutState::Pressed {
        return;
    }

    if !crate::pairing::is_paired() {
        tracing::info!(target = "agent::sos", "SOS shortcut pressed while unpaired; opening pairing");
        crate::tray::show_main_window(app, "pairing");
        return;
    }

    tracing::info!(target = "agent::sos", "SOS shortcut pressed");
    if let Err(error) = app.emit_to("main", SOS_HOTKEY_PRESSED_EVENT, ()) {
        tracing::warn!(
            target = "agent::sos",
            error = %error,
            "failed to forward SOS shortcut to main webview"
        );
    }
}

/// (Re)register the SOS shortcut from saved prefs. Never fails the caller —
/// a taken combination is reported through `current_status()` (shown in the tray).
pub fn register_from_prefs<R: Runtime>(app: &AppHandle<R>) {
    let shortcuts = app.global_shortcut();
    if let Err(error) = shortcuts.unregister_all() {
        tracing::warn!(target = "agent::sos", error = %error, "failed to clear SOS shortcut");
    }

    let Some(combo) = load_agent_prefs().sos_hotkey else {
        set_status(HotkeyStatus::Off);
        tracing::info!(target = "agent::sos", "SOS shortcut disabled");
        return;
    };

    let result = combo
        .parse::<Shortcut>()
        .map_err(|error| error.to_string())
        .and_then(|shortcut| shortcuts.register(shortcut).map_err(|error| error.to_string()));

    match result {
        Ok(()) => {
            tracing::info!(target = "agent::sos", shortcut = %combo, "SOS shortcut registered");
            set_status(HotkeyStatus::Active(combo));
        }
        Err(error) => {
            tracing::warn!(
                target = "agent::sos",
                shortcut = %combo,
                error = %error,
                "SOS shortcut unavailable"
            );
            set_status(HotkeyStatus::Unavailable(combo));
        }
    }
}
