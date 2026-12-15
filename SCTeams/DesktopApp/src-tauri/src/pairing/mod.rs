use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::config;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PairingState {
    pub device_id: String,
    pub user_aad_object_id: String,
    pub user_name: String,
    pub email: String,
    pub tenant_id: String,
    pub team_id: String,
    pub paired_at: String,
}

fn pairing_file_path() -> PathBuf {
    config::data_dir().join("pairing.json")
}

#[tauri::command]
pub fn save_pairing_state(state: PairingState) -> Result<(), String> {
    let path = pairing_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let json = serde_json::to_string_pretty(&state).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())?;

    tracing::info!(
        target = "agent::registration",
        device_id = %state.device_id,
        user = %state.user_name,
        "pairing state saved"
    );

    Ok(())
}

/// Returns true when a valid pairing.json is present on disk.
pub fn is_paired() -> bool {
    matches!(load_pairing_state(), Ok(Some(_)))
}

#[tauri::command]
pub fn load_pairing_state() -> Result<Option<PairingState>, String> {
    let path = pairing_file_path();
    if !path.exists() {
        return Ok(None);
    }

    let contents = fs::read_to_string(path).map_err(|e| e.to_string())?;
    if contents.trim().is_empty() {
        return Ok(None);
    }

    let state = serde_json::from_str::<PairingState>(&contents).map_err(|e| e.to_string())?;
    Ok(Some(state))
}

#[tauri::command]
pub fn clear_pairing_state() -> Result<(), String> {
    let path = pairing_file_path();
    if path.exists() {
        fs::remove_file(path).map_err(|e| e.to_string())?;
    }

    tracing::info!(target = "agent::registration", "pairing state cleared");
    Ok(())
}
