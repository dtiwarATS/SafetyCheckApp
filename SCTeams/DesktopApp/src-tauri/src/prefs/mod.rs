use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Runtime};
use tauri_plugin_autostart::ManagerExt;

use crate::config;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum AlertPosition {
    #[default]
    Center,
    BottomRight,
    TopRight,
}

impl AlertPosition {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Center => "center",
            Self::BottomRight => "bottom_right",
            Self::TopRight => "top_right",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "center" => Some(Self::Center),
            "bottom_right" => Some(Self::BottomRight),
            "top_right" => Some(Self::TopRight),
            _ => None,
        }
    }
}

fn default_true() -> bool {
    true
}

fn default_alert_sound() -> String {
    "tone4".to_string()
}

/// "No sound" choice in the tray's Alert sound menu (listed first, never the default).
pub const ALERT_SOUND_NONE: &str = "none";

pub const ALERT_SOUNDS: [&str; 5] = [ALERT_SOUND_NONE, "tone1", "tone2", "tone3", "tone4"];

pub fn parse_alert_sound(value: &str) -> Option<&'static str> {
    ALERT_SOUNDS.iter().copied().find(|id| *id == value)
}

/// Preset SOS shortcuts offered in the tray (global-shortcut accelerator syntax).
/// First = default.
pub const SOS_HOTKEYS: [&str; 3] = ["Ctrl+Alt+Shift+S", "Ctrl+Alt+S", "Ctrl+Shift+F12"];

fn default_sos_hotkey() -> Option<String> {
    Some(SOS_HOTKEYS[0].to_string())
}

pub fn parse_sos_hotkey(value: &str) -> Option<&'static str> {
    SOS_HOTKEYS.iter().copied().find(|id| *id == value)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgentPrefs {
    /// Legacy "Play sound on Safety Check" toggle, now folded into `alert_sound` ("none").
    /// Only read, to migrate old files: false → alert_sound "none". Never written back.
    #[serde(default = "default_true", skip_serializing)]
    pub sound_enabled: bool,
    pub alert_position: AlertPosition,
    /// Launch agent when the user signs in to Windows. Defaults to true.
    #[serde(default = "default_true")]
    pub launch_on_startup: bool,
    /// Selected alert tone id, or "none" for no sound. Defaults to tone4.
    #[serde(default = "default_alert_sound")]
    pub alert_sound: String,
    /// Global SOS shortcut. Missing or no longer a preset → default; `null` → off.
    #[serde(default = "default_sos_hotkey")]
    pub sos_hotkey: Option<String>,
}

impl Default for AgentPrefs {
    fn default() -> Self {
        Self {
            sound_enabled: true,
            alert_position: AlertPosition::Center,
            launch_on_startup: true,
            alert_sound: default_alert_sound(),
            sos_hotkey: default_sos_hotkey(),
        }
    }
}

fn prefs_file_path() -> PathBuf {
    config::data_dir().join("agent_prefs.json")
}

pub fn load_agent_prefs() -> AgentPrefs {
    let path = prefs_file_path();
    if !path.exists() {
        return AgentPrefs::default();
    }

    let mut prefs = match fs::read_to_string(&path) {
        Ok(contents) if !contents.trim().is_empty() => {
            serde_json::from_str::<AgentPrefs>(&contents).unwrap_or_default()
        }
        _ => AgentPrefs::default(),
    };

    if parse_alert_sound(&prefs.alert_sound).is_none() {
        prefs.alert_sound = default_alert_sound();
    }

    // Old file with "Play sound on Safety Check" unticked → keep it silent as "None".
    if !prefs.sound_enabled {
        prefs.alert_sound = ALERT_SOUND_NONE.to_string();
        prefs.sound_enabled = true;
    }

    if let Some(hotkey) = prefs.sos_hotkey.as_deref() {
        if parse_sos_hotkey(hotkey).is_none() {
            prefs.sos_hotkey = default_sos_hotkey();
        }
    }

    prefs
}

pub fn save_agent_prefs(prefs: &AgentPrefs) -> Result<(), String> {
    let path = prefs_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let json = serde_json::to_string_pretty(prefs).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())?;

    tracing::info!(
        target = "agent::system",
        alert_position = prefs.alert_position.as_str(),
        launch_on_startup = prefs.launch_on_startup,
        alert_sound = %prefs.alert_sound,
        sos_hotkey = ?prefs.sos_hotkey,
        "agent prefs saved"
    );

    Ok(())
}

/// Apply launch-on-startup preference to the OS autostart registration.
pub fn apply_launch_on_startup<R: Runtime>(
    app: &AppHandle<R>,
    enabled: bool,
) -> Result<(), String> {
    let autolaunch = app.autolaunch();
    if enabled {
        autolaunch
            .enable()
            .map_err(|error| format!("Failed to enable launch on startup: {error}"))?;
    } else {
        autolaunch
            .disable()
            .map_err(|error| format!("Failed to disable launch on startup: {error}"))?;
    }
    Ok(())
}

/// Sync OS autostart with saved prefs (call from app setup).
pub fn sync_launch_on_startup_from_prefs<R: Runtime>(app: &AppHandle<R>) {
    let prefs = load_agent_prefs();
    if let Err(error) = apply_launch_on_startup(app, prefs.launch_on_startup) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            launch_on_startup = prefs.launch_on_startup,
            "failed to sync launch-on-startup registration"
        );
    } else {
        tracing::info!(
            target = "agent::system",
            launch_on_startup = prefs.launch_on_startup,
            "launch-on-startup registration synced"
        );
    }
}

#[tauri::command]
pub fn get_agent_prefs() -> AgentPrefs {
    load_agent_prefs()
}

#[tauri::command]
pub fn set_alert_position(position: String, app: tauri::AppHandle) -> Result<AgentPrefs, String> {
    let parsed = AlertPosition::parse(&position)
        .ok_or_else(|| format!("Invalid alert position: {position}"))?;
    let mut prefs = load_agent_prefs();
    prefs.alert_position = parsed;
    save_agent_prefs(&prefs)?;
    crate::tray::refresh_tray_menu(&app)?;
    Ok(prefs)
}

#[tauri::command]
pub fn set_launch_on_startup(enabled: bool, app: tauri::AppHandle) -> Result<AgentPrefs, String> {
    let mut prefs = load_agent_prefs();
    prefs.launch_on_startup = enabled;
    save_agent_prefs(&prefs)?;
    apply_launch_on_startup(&app, enabled)?;
    crate::tray::refresh_tray_menu(&app)?;
    Ok(prefs)
}

#[tauri::command]
pub fn set_alert_sound(sound: String, app: tauri::AppHandle) -> Result<AgentPrefs, String> {
    let parsed = parse_alert_sound(&sound)
        .ok_or_else(|| format!("Invalid alert sound: {sound}"))?;
    let mut prefs = load_agent_prefs();
    prefs.alert_sound = parsed.to_string();
    save_agent_prefs(&prefs)?;
    crate::tray::refresh_tray_menu(&app)?;
    Ok(prefs)
}

/// `None` turns the SOS shortcut off.
#[tauri::command]
pub fn set_sos_hotkey(hotkey: Option<String>, app: tauri::AppHandle) -> Result<AgentPrefs, String> {
    let parsed = match hotkey.as_deref() {
        Some(value) => Some(
            parse_sos_hotkey(value)
                .ok_or_else(|| format!("Invalid SOS shortcut: {value}"))?
                .to_string(),
        ),
        None => None,
    };
    let mut prefs = load_agent_prefs();
    prefs.sos_hotkey = parsed;
    save_agent_prefs(&prefs)?;
    crate::hotkey::register_from_prefs(&app);
    crate::tray::refresh_tray_menu(&app)?;
    Ok(prefs)
}
