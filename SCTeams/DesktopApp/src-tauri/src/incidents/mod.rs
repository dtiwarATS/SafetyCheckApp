use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::config;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResponseOption {
    pub id: i64,
    pub option: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncidentCreator {
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub email: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UiCopy {
    pub additional_comments_label: String,
    pub send_button_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoredTimelineItem {
    pub id: String,
    pub item_type: String,
    pub timestamp: String,
    #[serde(default)]
    pub content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ui_copy: Option<UiCopy>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub submitted_comment: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveIncidentRecord {
    pub inc_id: String,
    pub command_id: String,
    #[serde(default)]
    pub device_id: String,
    #[serde(default)]
    pub user_aad_object_id: String,
    #[serde(default)]
    pub team_id: String,
    pub inc_title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inc_guidance: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hello_text: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message_body: Option<String>,
    pub level: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub inc_type_id: Option<i64>,
    #[serde(default)]
    pub response_options: Vec<ResponseOption>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub response_type: Option<String>,
    #[serde(default)]
    pub sent_at: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub creator: Option<IncidentCreator>,
    pub received_at: String,
    #[serde(default)]
    pub timeline: Vec<StoredTimelineItem>,
    /// True after the user closed the center alert without sending a response.
    #[serde(default)]
    pub dismissed_unanswered: bool,
}

fn incidents_file_path() -> PathBuf {
    config::data_dir().join("active_incidents.json")
}

fn read_incidents() -> Result<Vec<ActiveIncidentRecord>, String> {
    let path = incidents_file_path();
    if !path.exists() {
        return Ok(Vec::new());
    }

    let contents = fs::read_to_string(path).map_err(|e| e.to_string())?;
    if contents.trim().is_empty() {
        return Ok(Vec::new());
    }

    serde_json::from_str(&contents).map_err(|e| e.to_string())
}

fn write_incidents(incidents: &[ActiveIncidentRecord]) -> Result<(), String> {
    let path = incidents_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let json = serde_json::to_string_pretty(incidents).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn upsert_active_incident(record: ActiveIncidentRecord) -> Result<(), String> {
    let mut incidents = read_incidents()?;
    let existing = incidents
        .iter()
        .find(|item| item.inc_id == record.inc_id)
        .cloned();

    let mut next_record = record;
    if let Some(existing) = existing {
        if next_record.timeline.is_empty() && !existing.timeline.is_empty() {
            next_record.timeline = existing.timeline;
        }
        // Preserve first-seen arrival time so re-upserts do not jump in Chat order.
        if !existing.received_at.trim().is_empty() {
            next_record.received_at = existing.received_at;
        }
        // Preserve badge flag across re-upserts (e.g. duplicate showPopup).
        if existing.dismissed_unanswered {
            next_record.dismissed_unanswered = true;
        }
    }

    if let Some(index) = incidents.iter().position(|item| item.inc_id == next_record.inc_id) {
        incidents[index] = next_record;
    } else {
        incidents.push(next_record);
    }

    incidents.sort_by(|a, b| a.received_at.cmp(&b.received_at));
    write_incidents(&incidents)?;

    tracing::info!(
        target = "agent::incidents",
        count = incidents.len(),
        "active incident upserted"
    );

    Ok(())
}

#[tauri::command]
pub fn update_incident_timeline(
    inc_id: String,
    timeline: Vec<StoredTimelineItem>,
) -> Result<(), String> {
    let mut incidents = read_incidents()?;
    let index = incidents
        .iter()
        .position(|item| item.inc_id == inc_id)
        .ok_or_else(|| format!("Incident {inc_id} not found"))?;

    let has_user_response = timeline.iter().any(|item| item.item_type == "user");
    incidents[index].timeline = timeline;
    if has_user_response {
        incidents[index].dismissed_unanswered = false;
    }
    write_incidents(&incidents)?;

    tracing::info!(
        target = "agent::incidents",
        inc_id = %inc_id,
        timeline_len = incidents[index].timeline.len(),
        "incident timeline updated"
    );

    Ok(())
}

#[tauri::command]
pub fn set_incident_dismissed_unanswered(
    inc_id: String,
    dismissed_unanswered: bool,
) -> Result<(), String> {
    let mut incidents = read_incidents()?;
    let index = incidents
        .iter()
        .position(|item| item.inc_id == inc_id)
        .ok_or_else(|| format!("Incident {inc_id} not found"))?;

    incidents[index].dismissed_unanswered = dismissed_unanswered;
    write_incidents(&incidents)?;

    tracing::info!(
        target = "agent::incidents",
        inc_id = %inc_id,
        dismissed_unanswered,
        "incident dismissed_unanswered updated"
    );

    Ok(())
}

#[tauri::command]
pub fn list_active_incidents() -> Result<Vec<ActiveIncidentRecord>, String> {
    let mut incidents = read_incidents()?;
    incidents.sort_by(|a, b| a.received_at.cmp(&b.received_at));
    Ok(incidents)
}

#[tauri::command]
pub fn remove_active_incident(inc_id: String) -> Result<(), String> {
    let mut incidents = read_incidents()?;
    let original_len = incidents.len();
    incidents.retain(|item| item.inc_id != inc_id);

    if incidents.len() == original_len {
        return Err(format!("Incident {inc_id} not found"));
    }

    write_incidents(&incidents)?;
    Ok(())
}

/// Wipe all stored Safety Checks (used on unpair / fresh pair after reinstall).
#[tauri::command]
pub fn clear_all_active_incidents() -> Result<(), String> {
    write_incidents(&[])?;
    tracing::info!(
        target = "agent::incidents",
        "cleared all active incidents"
    );
    Ok(())
}
