use crate::prefs::{load_agent_prefs, AlertPosition};
use crate::windows::{get_or_create_window, show_alert_window_at};
use serde_json::Value;
use tauri::{AppHandle, Emitter, LogicalSize, Size, WebviewWindow};

const ALERT_WINDOW_LABEL: &str = "incident-alert";
const ALERT_WINDOW_URL: &str = "index.html?window=alert";
const ALERT_WINDOW_WIDTH: f64 = 760.0;
const ALERT_WINDOW_HEIGHT: f64 = 620.0;
const INCOMING_SOS_WINDOW_WIDTH: f64 = 530.0;
const INCOMING_SOS_WINDOW_HEIGHT: f64 = 440.0;
/// Compact session popup for newly arrived SC/SOS (and the offline notice).
const ALERT_SESSION_WINDOW_WIDTH: f64 = 530.0;
const ALERT_SESSION_WINDOW_HEIGHT: f64 = 260.0;
const SOS_CLOSED_WINDOW_WIDTH: f64 = 440.0;
const SOS_CLOSED_WINDOW_HEIGHT: f64 = 300.0;

fn get_alert_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    get_or_create_window(
        app,
        ALERT_WINDOW_LABEL,
        ALERT_WINDOW_URL,
        "Safety Check",
        ALERT_WINDOW_WIDTH,
        ALERT_WINDOW_HEIGHT,
        false,
    )
}

fn apply_window_size(window: &WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(width, height)))
        .map_err(|error| format!("Failed to resize incident alert: {error}"))
}

fn apply_sc_window_size(window: &WebviewWindow) -> Result<(), String> {
    apply_window_size(window, ALERT_WINDOW_WIDTH, ALERT_WINDOW_HEIGHT)
}

#[tauri::command]
pub fn show_incident_alert(app: AppHandle, payload: Value) -> Result<(), String> {
    let window = get_alert_window(&app)?;

    apply_sc_window_size(&window)?;

    window
        .emit("incident-alert:show", payload)
        .map_err(|error| format!("Failed to emit incident alert payload: {error}"))?;
    show_alert_window_at(
        &window,
        load_agent_prefs().alert_position,
        ALERT_WINDOW_WIDTH,
        ALERT_WINDOW_HEIGHT,
    )?;

    tracing::info!(
        target = "agent::alert",
        width = ALERT_WINDOW_WIDTH,
        height = ALERT_WINDOW_HEIGHT,
        "Incident alert window shown"
    );

    Ok(())
}

#[tauri::command]
pub fn show_unified_incident_alert(app: AppHandle) -> Result<(), String> {
    let window = get_alert_window(&app)?;

    apply_sc_window_size(&window)?;

    window
        .emit("incident-alert:show-unified", ())
        .map_err(|error| format!("Failed to emit unified incident alert: {error}"))?;
    show_alert_window_at(
        &window,
        load_agent_prefs().alert_position,
        ALERT_WINDOW_WIDTH,
        ALERT_WINDOW_HEIGHT,
    )?;

    tracing::info!(
        target = "agent::alert",
        "Unified incident alert window shown"
    );

    Ok(())
}

/// Session popup: only newly arrived SC/SOS stacked in one window (not full Chat history).
/// `follow_alert_position`: true for Safety Check / SOS popups (tray "Alert position"),
/// false or missing for other notices (offline), which stay bottom-right.
#[tauri::command]
pub fn show_alert_session(
    app: AppHandle,
    follow_alert_position: Option<bool>,
) -> Result<(), String> {
    let window = get_alert_window(&app)?;

    apply_window_size(
        &window,
        ALERT_SESSION_WINDOW_WIDTH,
        ALERT_SESSION_WINDOW_HEIGHT,
    )?;

    window
        .emit("incident-alert:show-session", ())
        .map_err(|error| format!("Failed to emit alert session: {error}"))?;
    let position = if follow_alert_position.unwrap_or(false) {
        load_agent_prefs().alert_position
    } else {
        AlertPosition::BottomRight
    };
    show_alert_window_at(
        &window,
        position,
        ALERT_SESSION_WINDOW_WIDTH,
        ALERT_SESSION_WINDOW_HEIGHT,
    )?;

    tracing::info!(
        target = "agent::alert",
        width = ALERT_SESSION_WINDOW_WIDTH,
        height = ALERT_SESSION_WINDOW_HEIGHT,
        position = position.as_str(),
        "Alert session window shown"
    );

    Ok(())
}

#[tauri::command]
pub fn show_sos_closed_alert(app: AppHandle, payload: Value) -> Result<(), String> {
    let window = get_alert_window(&app)?;

    apply_window_size(&window, SOS_CLOSED_WINDOW_WIDTH, SOS_CLOSED_WINDOW_HEIGHT)?;

    window
        .emit("incident-alert:show-sos-closed", payload)
        .map_err(|error| format!("Failed to emit SOS closed alert: {error}"))?;

    // Informational notice: always bottom-right (tray "Alert position" is for SC/SOS only).
    show_alert_window_at(
        &window,
        AlertPosition::BottomRight,
        SOS_CLOSED_WINDOW_WIDTH,
        SOS_CLOSED_WINDOW_HEIGHT,
    )?;

    tracing::info!(
        target = "agent::alert",
        width = SOS_CLOSED_WINDOW_WIDTH,
        height = SOS_CLOSED_WINDOW_HEIGHT,
        "SOS closed alert window shown"
    );

    Ok(())
}

#[tauri::command]
pub fn show_incoming_sos_alert(app: AppHandle, payload: Value) -> Result<(), String> {
    let window = get_alert_window(&app)?;

    apply_window_size(&window, INCOMING_SOS_WINDOW_WIDTH, INCOMING_SOS_WINDOW_HEIGHT)?;

    window
        .emit("incident-alert:show-incoming-sos", payload)
        .map_err(|error| format!("Failed to emit incoming SOS alert: {error}"))?;

    show_alert_window_at(
        &window,
        load_agent_prefs().alert_position,
        INCOMING_SOS_WINDOW_WIDTH,
        INCOMING_SOS_WINDOW_HEIGHT,
    )?;

    tracing::info!(
        target = "agent::alert",
        width = INCOMING_SOS_WINDOW_WIDTH,
        height = INCOMING_SOS_WINDOW_HEIGHT,
        "Incoming SOS alert window shown"
    );

    Ok(())
}

#[tauri::command]
pub fn hide_incident_alert(app: AppHandle) -> Result<(), String> {
    let window = get_alert_window(&app)?;

    window
        .hide()
        .map_err(|error| format!("Failed to hide incident alert: {error}"))?;

    tracing::info!(
        target = "agent::alert",
        "Incident alert window hidden"
    );

    Ok(())
}
