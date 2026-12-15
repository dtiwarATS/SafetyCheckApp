use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, Runtime, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};

const BOTTOM_RIGHT_MARGIN_PX: i32 = 16;

/// Main window design size from tauri.conf.json (logical px).
const MAIN_WINDOW_FALLBACK_WIDTH: u32 = 560;
const MAIN_WINDOW_FALLBACK_HEIGHT: u32 = 560;

/// Place a window in the bottom-right of the primary (or current) monitor work area.
pub fn position_window_bottom_right<R: Runtime>(window: &WebviewWindow<R>) {
    position_window_primary_corner(window, Corner::BottomRight);
}

/// Place a window in the top-right of the primary monitor work area.
pub fn position_window_primary_top_right<R: Runtime>(window: &WebviewWindow<R>) {
    position_window_primary_corner(window, Corner::TopRight);
}

enum Corner {
    BottomRight,
    TopRight,
}

fn resolve_outer_size<R: Runtime>(
    window: &WebviewWindow<R>,
    scale_factor: f64,
) -> PhysicalSize<u32> {
    if let Ok(outer) = window.outer_size() {
        if outer.width >= 32 && outer.height >= 32 {
            return outer;
        }
    }

    // Hidden / first-paint windows on Windows often report 0 — use design size.
    let scale = if scale_factor > 0.0 { scale_factor } else { 1.0 };
    PhysicalSize::new(
        ((MAIN_WINDOW_FALLBACK_WIDTH as f64) * scale).round() as u32,
        ((MAIN_WINDOW_FALLBACK_HEIGHT as f64) * scale).round() as u32,
    )
}

fn position_window_primary_corner<R: Runtime>(window: &WebviewWindow<R>, corner: Corner) {
    let monitor = window
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| window.current_monitor().ok().flatten());

    let Some(monitor) = monitor else {
        let _ = window.center();
        return;
    };

    let scale_factor = monitor.scale_factor();
    let outer = resolve_outer_size(window, scale_factor);
    let work = monitor.work_area();
    let margin = BOTTOM_RIGHT_MARGIN_PX;

    let max_x = work.position.x + work.size.width as i32 - outer.width as i32 - margin;
    let max_y = work.position.y + work.size.height as i32 - outer.height as i32 - margin;

    let x = max_x.max(work.position.x);
    let y = match corner {
        Corner::BottomRight => max_y.max(work.position.y),
        Corner::TopRight => work.position.y + margin,
    };

    let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

/// Center a window on the primary monitor work area.
pub fn position_window_primary_center<R: Runtime>(window: &WebviewWindow<R>) {
    let Some(monitor) = window.primary_monitor().ok().flatten() else {
        let _ = window.center();
        return;
    };

    let Ok(outer) = window.outer_size() else {
        let _ = window.center();
        return;
    };

    let work = monitor.work_area();
    let x = work.position.x + (work.size.width as i32 - outer.width as i32) / 2;
    let y = work.position.y + (work.size.height as i32 - outer.height as i32) / 2;

    let _ = window.set_position(Position::Physical(PhysicalPosition::new(
        x.max(work.position.x),
        y.max(work.position.y),
    )));
}

/// Apply the configured Safety Check alert position on the primary monitor.
pub fn apply_alert_position<R: Runtime>(
    window: &WebviewWindow<R>,
    position: crate::prefs::AlertPosition,
) {
    match position {
        crate::prefs::AlertPosition::Center => position_window_primary_center(window),
        crate::prefs::AlertPosition::BottomRight => position_window_bottom_right(window),
        crate::prefs::AlertPosition::TopRight => position_window_primary_top_right(window),
    }
}

pub fn get_or_create_window(
    app: &AppHandle,
    label: &str,
    url: &str,
    title: &str,
    width: f64,
    height: f64,
    decorations: bool,
) -> Result<WebviewWindow, String> {
    if let Some(window) = app.get_webview_window(label) {
        return Ok(window);
    }

    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title(title)
        .inner_size(width, height)
        .resizable(false)
        .visible(false)
        .decorations(decorations)
        .always_on_top(true)
        .center()
        .skip_taskbar(false)
        .build()
        .map_err(|error| format!("Failed to create window '{label}': {error}"))
}
