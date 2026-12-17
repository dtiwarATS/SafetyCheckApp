use std::sync::atomic::{AtomicU64, Ordering};

use tauri::{
    AppHandle, Manager, PhysicalPosition, PhysicalSize, Position, Runtime, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};

use crate::prefs::AlertPosition;

const BOTTOM_RIGHT_MARGIN_PX: i32 = 16;

/// Main window design size from tauri.conf.json (logical px).
const MAIN_WINDOW_FALLBACK_WIDTH: u32 = 560;
const MAIN_WINDOW_FALLBACK_HEIGHT: u32 = 560;

/// Bumped by every place_alert_window call, so a deferred re-position from an older popup
/// never moves a newer one (the alert window is reused for every popup kind).
static ALERT_PLACEMENT_GENERATION: AtomicU64 = AtomicU64::new(0);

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

/// Top-left corner for a window of `width` x `height` (physical px) at `position` inside a
/// monitor work area, kept inside the work area.
fn compute_position(
    position: AlertPosition,
    work_x: i32,
    work_y: i32,
    work_width: i32,
    work_height: i32,
    width: i32,
    height: i32,
) -> (i32, i32) {
    let margin = BOTTOM_RIGHT_MARGIN_PX;
    let right_x = work_x + work_width - width - margin;
    let (x, y) = match position {
        AlertPosition::Center => (
            work_x + (work_width - width) / 2,
            work_y + (work_height - height) / 2,
        ),
        AlertPosition::BottomRight => (right_x, work_y + work_height - height - margin),
        AlertPosition::TopRight => (right_x, work_y + margin),
    };
    (x.max(work_x), y.max(work_y))
}

/// Place the main window in the bottom-right of the primary (or current) monitor work area.
pub fn position_window_bottom_right<R: Runtime>(window: &WebviewWindow<R>) {
    let monitor = window
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| window.current_monitor().ok().flatten());

    let Some(monitor) = monitor else {
        let _ = window.center();
        return;
    };

    let outer = resolve_outer_size(window, monitor.scale_factor());
    let work = monitor.work_area();
    let (x, y) = compute_position(
        AlertPosition::BottomRight,
        work.position.x,
        work.position.y,
        work.size.width as i32,
        work.size.height as i32,
        outer.width as i32,
        outer.height as i32,
    );
    let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

/// Move an alert popup of logical size `width` x `height` to `position` on the primary
/// monitor. Uses the popup's own size: a hidden window on Windows often reports 0.
fn position_alert_now<R: Runtime>(
    window: &WebviewWindow<R>,
    position: AlertPosition,
    width: f64,
    height: f64,
) {
    let monitor = window
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| window.current_monitor().ok().flatten());

    let Some(monitor) = monitor else {
        let _ = window.center();
        return;
    };

    let scale = monitor.scale_factor();
    let scale = if scale > 0.0 { scale } else { 1.0 };
    let work = monitor.work_area();
    let (x, y) = compute_position(
        position,
        work.position.x,
        work.position.y,
        work.size.width as i32,
        work.size.height as i32,
        (width * scale).round() as i32,
        (height * scale).round() as i32,
    );
    let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

/// Show an alert popup (already resized to `width` x `height`) at `position` and focus it.
/// Positions before and after show, then again at 100 and 400 ms: Windows often ignores
/// set_position on a hidden or just-shown window.
pub fn show_alert_window_at<R: Runtime>(
    window: &WebviewWindow<R>,
    position: AlertPosition,
    width: f64,
    height: f64,
) -> Result<(), String> {
    let generation = ALERT_PLACEMENT_GENERATION.fetch_add(1, Ordering::SeqCst) + 1;

    position_alert_now(window, position, width, height);
    window
        .show()
        .map_err(|error| format!("Failed to show alert window: {error}"))?;
    position_alert_now(window, position, width, height);
    window
        .set_focus()
        .map_err(|error| format!("Failed to focus alert window: {error}"))?;

    let delayed = window.clone();
    std::thread::spawn(move || {
        let mut elapsed_ms = 0u64;
        for target_ms in [100u64, 400] {
            std::thread::sleep(std::time::Duration::from_millis(
                target_ms.saturating_sub(elapsed_ms),
            ));
            elapsed_ms = target_ms;
            if ALERT_PLACEMENT_GENERATION.load(Ordering::SeqCst) != generation {
                return;
            }
            position_alert_now(&delayed, position, width, height);
        }
    });

    Ok(())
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
