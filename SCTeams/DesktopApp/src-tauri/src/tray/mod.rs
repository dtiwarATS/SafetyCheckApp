use std::sync::Mutex;

use tauri::{
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, Runtime,
};

use crate::hotkey::HotkeyStatus;
use crate::prefs::{load_agent_prefs, save_agent_prefs, AlertPosition, SOS_HOTKEYS};
use crate::windows::position_window_bottom_right;

pub const MENU_STATUS: &str = "status";
pub const MENU_OPEN_AGENT: &str = "open_agent";
pub const MENU_PAIR_OR_RECONNECT: &str = "pair_or_reconnect";
pub const MENU_UNPAIR: &str = "unpair";
pub const MENU_SOUND: &str = "play_sound_on_safety_check";
pub const MENU_LAUNCH_ON_STARTUP: &str = "launch_on_startup";
pub const MENU_TONE_1: &str = "alert_sound_tone1";
pub const MENU_TONE_2: &str = "alert_sound_tone2";
pub const MENU_TONE_3: &str = "alert_sound_tone3";
pub const MENU_TONE_4: &str = "alert_sound_tone4";
pub const MENU_POS_CENTER: &str = "alert_position_center";
pub const MENU_POS_BOTTOM_RIGHT: &str = "alert_position_bottom_right";
pub const MENU_POS_TOP_RIGHT: &str = "alert_position_top_right";
pub const MENU_EXIT: &str = "exit";
/// Preset items are `sos_hotkey:<index into SOS_HOTKEYS>`.
const MENU_SOS_HOTKEY_PREFIX: &str = "sos_hotkey:";
const MENU_SOS_HOTKEY_OFF: &str = "sos_hotkey_off";
const MENU_SOS_HOTKEY_STATUS: &str = "sos_hotkey_status";

pub const TRAY_NAVIGATE_EVENT: &str = "tray://navigate";
pub const TRAY_RECONNECT_EVENT: &str = "tray://reconnect";
pub const TRAY_UNPAIR_EVENT: &str = "tray://unpair";
pub const TRAY_PREVIEW_ALERT_SOUND_EVENT: &str = "tray://preview-alert-sound";

static LAST_STATUS: Mutex<String> = Mutex::new(String::new());

fn current_status_text() -> String {
    LAST_STATUS
        .lock()
        .map(|guard| {
            if guard.is_empty() {
                "Not paired".to_string()
            } else {
                guard.clone()
            }
        })
        .unwrap_or_else(|_| "Not paired".to_string())
}

fn is_paired_status(status_text: &str) -> bool {
    status_text.starts_with("Paired as")
}

fn set_last_status(status: &str) {
    if let Ok(mut guard) = LAST_STATUS.lock() {
        *guard = status.to_string();
    }
}

fn build_tray_menu<R: Runtime>(app: &AppHandle<R>, status_text: &str) -> tauri::Result<Menu<R>> {
    let prefs = load_agent_prefs();
    let paired_by_status = is_paired_status(status_text);
    // Leftover pairing.json after MSI can disagree with a raced "Not paired" status —
    // still show Unpair so the user can clear the old identity and re-pair.
    let has_disk_pairing = crate::pairing::is_paired();
    let show_unpair = paired_by_status || has_disk_pairing;
    let paired_menu = paired_by_status;

    let status = MenuItem::with_id(
        app,
        MENU_STATUS,
        format!("Status: {status_text}"),
        false,
        None::<&str>,
    )?;
    status.set_enabled(false)?;

    let open_agent =
        MenuItem::with_id(app, MENU_OPEN_AGENT, "Open Safety Check", true, None::<&str>)?;

    let pair_or_reconnect = MenuItem::with_id(
        app,
        MENU_PAIR_OR_RECONNECT,
        if paired_by_status { "Reconnect" } else { "Pair" },
        true,
        None::<&str>,
    )?;

    let unpair = MenuItem::with_id(app, MENU_UNPAIR, "Unpair", true, None::<&str>)?;

    let sound = CheckMenuItem::with_id(
        app,
        MENU_SOUND,
        "Play sound on Safety Check",
        true,
        prefs.sound_enabled,
        None::<&str>,
    )?;

    let selected_sound = prefs.alert_sound.as_str();
    let tone_1 = CheckMenuItem::with_id(
        app,
        MENU_TONE_1,
        "Tone 1",
        true,
        selected_sound == "tone1",
        None::<&str>,
    )?;
    let tone_2 = CheckMenuItem::with_id(
        app,
        MENU_TONE_2,
        "Tone 2",
        true,
        selected_sound == "tone2",
        None::<&str>,
    )?;
    let tone_3 = CheckMenuItem::with_id(
        app,
        MENU_TONE_3,
        "Tone 3",
        true,
        selected_sound == "tone3",
        None::<&str>,
    )?;
    let tone_4 = CheckMenuItem::with_id(
        app,
        MENU_TONE_4,
        "Tone 4",
        true,
        selected_sound == "tone4",
        None::<&str>,
    )?;
    let alert_tone = Submenu::with_items(
        app,
        "Alert tone",
        true,
        &[&tone_1, &tone_2, &tone_3, &tone_4],
    )?;

    let launch_on_startup = CheckMenuItem::with_id(
        app,
        MENU_LAUNCH_ON_STARTUP,
        "Start with Windows",
        true,
        prefs.launch_on_startup,
        None::<&str>,
    )?;

    let pos_center = CheckMenuItem::with_id(
        app,
        MENU_POS_CENTER,
        "Center",
        true,
        prefs.alert_position == AlertPosition::Center,
        None::<&str>,
    )?;
    let pos_bottom_right = CheckMenuItem::with_id(
        app,
        MENU_POS_BOTTOM_RIGHT,
        "Bottom-right",
        true,
        prefs.alert_position == AlertPosition::BottomRight,
        None::<&str>,
    )?;
    let pos_top_right = CheckMenuItem::with_id(
        app,
        MENU_POS_TOP_RIGHT,
        "Top-right",
        true,
        prefs.alert_position == AlertPosition::TopRight,
        None::<&str>,
    )?;

    let alert_position = Submenu::with_items(
        app,
        "Alert position",
        true,
        &[&pos_center, &pos_bottom_right, &pos_top_right],
    )?;

    let sos_hotkey = build_sos_hotkey_submenu(app, prefs.sos_hotkey.as_deref())?;

    let exit = MenuItem::with_id(app, MENU_EXIT, "Exit", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let separator2 = PredefinedMenuItem::separator(app)?;

    let mut items: Vec<&dyn IsMenuItem<R>> =
        vec![&status, &separator, &open_agent, &pair_or_reconnect];
    // Paired status: Reconnect + Unpair.
    // Disk pairing with raced "Not paired" status: Pair + Unpair escape hatch.
    if paired_menu || show_unpair {
        items.push(&unpair);
    }
    items.extend_from_slice(&[
        &sound as &dyn IsMenuItem<R>,
        &alert_tone,
        &sos_hotkey,
        &launch_on_startup,
        &alert_position,
        &separator2,
        &exit,
    ]);
    Menu::with_items(app, &items)
}

fn build_sos_hotkey_submenu<R: Runtime>(
    app: &AppHandle<R>,
    selected: Option<&str>,
) -> tauri::Result<Submenu<R>> {
    let status_text = match crate::hotkey::current_status() {
        HotkeyStatus::Off => "Off".to_string(),
        HotkeyStatus::Active(combo) => format!("Active: {combo}"),
        HotkeyStatus::Unavailable(combo) => format!("{combo} unavailable (in use)"),
    };
    let status = MenuItem::with_id(app, MENU_SOS_HOTKEY_STATUS, status_text, false, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;

    let presets = SOS_HOTKEYS
        .iter()
        .enumerate()
        .map(|(index, combo)| {
            CheckMenuItem::with_id(
                app,
                format!("{MENU_SOS_HOTKEY_PREFIX}{index}"),
                *combo,
                true,
                selected == Some(*combo),
                None::<&str>,
            )
        })
        .collect::<tauri::Result<Vec<_>>>()?;
    let off = CheckMenuItem::with_id(
        app,
        MENU_SOS_HOTKEY_OFF,
        "Off",
        true,
        selected.is_none(),
        None::<&str>,
    )?;

    let mut items: Vec<&dyn IsMenuItem<R>> = vec![&status, &separator];
    items.extend(presets.iter().map(|item| item as &dyn IsMenuItem<R>));
    items.push(&off);
    Submenu::with_items(app, "SOS shortcut", true, &items)
}

pub fn refresh_tray_menu<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let tray = app
        .tray_by_id("main-tray")
        .ok_or_else(|| "tray not found".to_string())?;
    let status = current_status_text();
    let menu = build_tray_menu(app, &status).map_err(|e| e.to_string())?;
    tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    Ok(())
}

pub fn setup_tray<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    set_last_status("Not paired");
    let tray_menu = build_tray_menu(app, "Not paired")?;

    let icon = app.default_window_icon().cloned().ok_or_else(|| {
        tauri::Error::AssetNotFound("default window icon (tauri.conf.json bundle.icon)".into())
    })?;

    let _tray = TrayIconBuilder::with_id("main-tray")
        .icon(icon)
        .menu(&tray_menu)
        .show_menu_on_left_click(false)
        .tooltip("Safety Check — Not paired")
        .on_menu_event(|app, event| {
            handle_menu_event(app, event.id().as_ref());
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if is_paired_status(&current_status_text()) {
                    show_main_window(app, "home");
                } else {
                    show_main_window(app, "pairing");
                }
            }
        })
        .build(app)?;

    tracing::info!(target = "agent::system", "system tray initialized");
    Ok(())
}

fn handle_menu_event<R: Runtime>(app: &AppHandle<R>, menu_id: &str) {
    match menu_id {
        MENU_OPEN_AGENT => {
            if is_paired_status(&current_status_text()) {
                show_main_window(app, "home");
            } else {
                show_main_window(app, "pairing");
            }
        }
        MENU_PAIR_OR_RECONNECT => {
            if is_paired_status(&current_status_text()) {
                let _ = app.emit(TRAY_RECONNECT_EVENT, serde_json::json!({}));
            } else {
                show_main_window(app, "pairing");
            }
        }
        MENU_UNPAIR => {
            let _ = app.emit(TRAY_UNPAIR_EVENT, serde_json::json!({}));
        }
        MENU_SOUND => {
            let mut prefs = load_agent_prefs();
            prefs.sound_enabled = !prefs.sound_enabled;
            if let Err(error) = save_agent_prefs(&prefs) {
                tracing::warn!(
                    target = "agent::system",
                    error = %error,
                    "failed to save sound preference"
                );
                return;
            }
            if let Err(error) = refresh_tray_menu(app) {
                tracing::warn!(
                    target = "agent::system",
                    error = %error,
                    "failed to refresh tray after sound toggle"
                );
            }
        }
        MENU_TONE_1 => set_alert_sound_from_tray(app, "tone1"),
        MENU_TONE_2 => set_alert_sound_from_tray(app, "tone2"),
        MENU_TONE_3 => set_alert_sound_from_tray(app, "tone3"),
        MENU_TONE_4 => set_alert_sound_from_tray(app, "tone4"),
        MENU_LAUNCH_ON_STARTUP => {
            let mut prefs = load_agent_prefs();
            prefs.launch_on_startup = !prefs.launch_on_startup;
            if let Err(error) = save_agent_prefs(&prefs) {
                tracing::warn!(
                    target = "agent::system",
                    error = %error,
                    "failed to save launch-on-startup preference"
                );
                return;
            }
            if let Err(error) =
                crate::prefs::apply_launch_on_startup(app, prefs.launch_on_startup)
            {
                tracing::warn!(
                    target = "agent::system",
                    error = %error,
                    "failed to apply launch-on-startup registration"
                );
            }
            if let Err(error) = refresh_tray_menu(app) {
                tracing::warn!(
                    target = "agent::system",
                    error = %error,
                    "failed to refresh tray after launch-on-startup toggle"
                );
            }
        }
        MENU_POS_CENTER => set_position_from_tray(app, AlertPosition::Center),
        MENU_POS_BOTTOM_RIGHT => set_position_from_tray(app, AlertPosition::BottomRight),
        MENU_POS_TOP_RIGHT => set_position_from_tray(app, AlertPosition::TopRight),
        MENU_SOS_HOTKEY_OFF => set_sos_hotkey_from_tray(app, None),
        MENU_EXIT => {
            tracing::info!(target = "agent::system", "exit requested from tray");
            app.exit(0);
        }
        other => {
            if let Some(combo) = other
                .strip_prefix(MENU_SOS_HOTKEY_PREFIX)
                .and_then(|index| index.parse::<usize>().ok())
                .and_then(|index| SOS_HOTKEYS.get(index))
            {
                set_sos_hotkey_from_tray(app, Some(*combo));
            }
        }
    }
}

fn set_sos_hotkey_from_tray<R: Runtime>(app: &AppHandle<R>, combo: Option<&str>) {
    let mut prefs = load_agent_prefs();
    prefs.sos_hotkey = combo.map(str::to_string);
    if let Err(error) = save_agent_prefs(&prefs) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            "failed to save SOS shortcut preference"
        );
        return;
    }
    crate::hotkey::register_from_prefs(app);
    if let Err(error) = refresh_tray_menu(app) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            "failed to refresh tray after SOS shortcut change"
        );
    }
}

fn set_alert_sound_from_tray<R: Runtime>(app: &AppHandle<R>, sound: &str) {
    let mut prefs = load_agent_prefs();
    prefs.alert_sound = sound.to_string();
    if let Err(error) = save_agent_prefs(&prefs) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            "failed to save alert sound preference"
        );
        return;
    }
    if let Err(error) = refresh_tray_menu(app) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            "failed to refresh tray after alert sound change"
        );
    }

    // Preview once so the user hears the selected tone.
    let _ = app.emit(
        TRAY_PREVIEW_ALERT_SOUND_EVENT,
        serde_json::json!({ "sound": sound }),
    );
}

fn set_position_from_tray<R: Runtime>(app: &AppHandle<R>, position: AlertPosition) {
    let mut prefs = load_agent_prefs();
    prefs.alert_position = position;
    if let Err(error) = save_agent_prefs(&prefs) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            "failed to save alert position preference"
        );
        return;
    }
    if let Err(error) = refresh_tray_menu(app) {
        tracing::warn!(
            target = "agent::system",
            error = %error,
            "failed to refresh tray after position change"
        );
    }
}

pub(crate) fn show_main_window<R: Runtime>(app: &AppHandle<R>, route: &str) {
    if let Some(window) = app.get_webview_window("main") {
        // Show first — positioning a hidden window often fails on Windows (outer_size=0).
        let _ = window.show();
        let _ = window.unminimize();
        position_window_bottom_right(&window);
        // Second show — Windows often ignores the first show at Ready / first paint.
        let _ = window.show();
        let _ = window.set_focus();

        // Deferred re-position: Windows often ignores the first set_position at Ready.
        let delayed = window.clone();
        std::thread::spawn(move || {
            let mut elapsed_ms = 0u64;
            for target_ms in [100u64, 400] {
                std::thread::sleep(std::time::Duration::from_millis(
                    target_ms.saturating_sub(elapsed_ms),
                ));
                elapsed_ms = target_ms;
                position_window_bottom_right(&delayed);
            }
        });
    }

    // App-level emit so the frontend `listen` handler always receives navigate.
    let _ = app.emit(
        TRAY_NAVIGATE_EVENT,
        serde_json::json!({ "route": route }),
    );
}

/// Force Connect (pairing) UI: bottom-right, focused. Used when unpaired so the
/// user sees they are not paired and Safety Check will not be delivered.
#[tauri::command]
pub fn show_pairing_window(app: AppHandle) -> Result<(), String> {
    show_main_window(&app, "pairing");
    Ok(())
}

#[tauri::command]
pub fn set_tray_status(status: String, app: AppHandle) -> Result<(), String> {
    set_last_status(&status);
    let tray = app
        .tray_by_id("main-tray")
        .ok_or_else(|| "tray not found".to_string())?;

    let menu = build_tray_menu(&app, &status).map_err(|e| e.to_string())?;
    tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    tray.set_tooltip(Some(format!("Safety Check — {status}")))
        .map_err(|e| e.to_string())?;

    Ok(())
}
