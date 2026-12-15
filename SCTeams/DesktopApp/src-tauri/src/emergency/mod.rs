use crate::windows::{get_or_create_window, position_window_bottom_right};
use serde_json::Value;
use tauri::{AppHandle, Emitter, LogicalSize, Manager, Size, WebviewWindow};

const EMERGENCY_WINDOW_LABEL: &str = "emergency-overlay";
const EMERGENCY_WINDOW_URL: &str = "index.html?window=emergency";
const MAIN_WINDOW_LABEL: &str = "main";

/// Server `showEmergencyOverlay` command popup (the only overlay mode).
const SIZE_COMMAND: (f64, f64) = (520.0, 360.0);

fn get_emergency_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    get_or_create_window(
        app,
        EMERGENCY_WINDOW_LABEL,
        EMERGENCY_WINDOW_URL,
        "Safety Check",
        SIZE_COMMAND.0,
        SIZE_COMMAND.1,
        false,
    )
}

fn apply_window_size(window: &WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    window
        .set_size(Size::Logical(LogicalSize::new(width, height)))
        .map_err(|error| format!("Failed to resize emergency overlay: {error}"))
}

fn hide_main_window(app: &AppHandle) {
    if let Some(main) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main.hide();
    }
}

fn show_main_window(app: &AppHandle) {
    if let Some(main) = app.get_webview_window(MAIN_WINDOW_LABEL) {
        let _ = main.show();
        let _ = main.unminimize();
        position_window_bottom_right(&main);
        let _ = main.set_focus();
    }
}

#[tauri::command]
pub fn show_main_window_cmd(app: AppHandle) -> Result<(), String> {
    show_main_window(&app);
    Ok(())
}

#[tauri::command]
pub fn show_emergency_overlay(app: AppHandle, payload: Value) -> Result<(), String> {
    let window = get_emergency_window(&app)?;
    let (width, height) = SIZE_COMMAND;

    apply_window_size(&window, width, height)?;

    window
        .emit("emergency-overlay:show", payload)
        .map_err(|error| format!("Failed to emit emergency overlay payload: {error}"))?;
    window
        .center()
        .map_err(|error| format!("Failed to center emergency overlay: {error}"))?;
    window
        .show()
        .map_err(|error| format!("Failed to show emergency overlay: {error}"))?;
    window
        .set_focus()
        .map_err(|error| format!("Failed to focus emergency overlay: {error}"))?;

    hide_main_window(&app);

    tracing::info!(
        target = "agent::emergency",
        width,
        height,
        "Emergency overlay shown"
    );

    Ok(())
}

#[tauri::command]
pub fn hide_emergency_overlay(app: AppHandle) -> Result<(), String> {
    let window = get_emergency_window(&app)?;

    window
        .hide()
        .map_err(|error| format!("Failed to hide emergency overlay: {error}"))?;

    show_main_window(&app);

    tracing::info!(
        target = "agent::emergency",
        "Emergency overlay hidden"
    );

    Ok(())
}
