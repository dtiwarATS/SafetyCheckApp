use std::path::PathBuf;
use std::sync::Mutex;

pub const DEFAULT_DASHBOARD_URL: &str = "https://AreYouSafeTeamsTabApp.azurewebsites.net";

pub struct AgentRuntimeConfig {
    pub dashboard_url: Mutex<String>,
}

impl Default for AgentRuntimeConfig {
    fn default() -> Self {
        Self {
            dashboard_url: Mutex::new(DEFAULT_DASHBOARD_URL.to_string()),
        }
    }
}

/// Agent pairing, prefs, and logs.
///
/// Path is `%LOCALAPPDATA%\AIS\SOSDesktopAgent`, not the Tauri bundle id folder.
/// NSIS uninstall removes this via `windows/hooks.nsh` (POSTUNINSTALL). Tauri's
/// built-in "delete app data" option only clears `$LOCALAPPDATA\${BUNDLEID}`.
pub fn data_dir() -> PathBuf {
    dirs::data_local_dir()
        .unwrap_or_else(std::env::temp_dir)
        .join("AIS")
        .join("SOSDesktopAgent")
}

pub fn log_dir() -> PathBuf {
    data_dir().join("logs")
}

#[tauri::command]
pub fn init_agent_config(dashboard_url: String, state: tauri::State<'_, AgentRuntimeConfig>) {
    if let Ok(mut url) = state.dashboard_url.lock() {
        *url = dashboard_url;
    }
}

#[tauri::command]
pub fn get_data_dir() -> String {
    data_dir().to_string_lossy().to_string()
}
