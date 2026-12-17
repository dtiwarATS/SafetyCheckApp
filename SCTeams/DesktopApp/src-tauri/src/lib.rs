mod alert;
mod config;
mod device;
mod emergency;
mod hotkey;
mod incidents;
mod logging;
mod pairing;
mod prefs;
mod sound;
mod tray;
mod windows;

use std::time::Duration;

use config::AgentRuntimeConfig;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let log_dir = logging::init();

    let log_dir_display = log_dir.display().to_string();

    let app = tauri::Builder::default()
        // Must be first: a second launch (MSI autolaunch + Run key) exits here instead of
        // starting a second tray / socket / shortcut owner.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            on_second_instance(app);
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(hotkey::plugin())
        .manage(AgentRuntimeConfig::default())
        .setup(move |app| {
            prefs::sync_launch_on_startup_from_prefs(app.handle());
            // Before the tray so its "SOS shortcut" submenu shows the real status.
            hotkey::register_from_prefs(app.handle());
            tray::setup_tray(app.handle())?;

            // Paired: tray-only. Unpaired open is deferred to RunEvent::Ready —
            // window.show() during setup is often ignored on Windows.
            let paired = pairing::is_paired();
            if paired {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
            }

            tracing::info!(
                target = "agent::system",
                version = env!("CARGO_PKG_VERSION"),
                log_dir = %log_dir_display,
                paired,
                "Safety Check started"
            );

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            config::init_agent_config,
            config::get_data_dir,
            logging::log_event,
            logging::get_log_dir,
            logging::open_log_folder,
            tray::set_tray_status,
            prefs::get_agent_prefs,
            sound::play_alert_sound,
            prefs::set_alert_position,
            prefs::set_launch_on_startup,
            prefs::set_alert_sound,
            prefs::set_sos_hotkey,
            device::get_device_metadata,
            pairing::save_pairing_state,
            pairing::load_pairing_state,
            pairing::clear_pairing_state,
            alert::show_incident_alert,
            alert::hide_incident_alert,
            alert::show_unified_incident_alert,
            alert::show_alert_session,
            alert::show_sos_closed_alert,
            alert::show_incoming_sos_alert,
            incidents::upsert_active_incident,
            incidents::update_incident_timeline,
            incidents::set_incident_dismissed_unanswered,
            incidents::list_active_incidents,
            incidents::remove_active_incident,
            incidents::clear_all_active_incidents,
            emergency::show_emergency_overlay,
            emergency::hide_emergency_overlay,
            emergency::show_main_window_cmd,
            tray::show_pairing_window,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if let tauri::RunEvent::Ready = event {
            if pairing::is_paired() {
                return;
            }

            // Open Connect on first paint when unpaired (fresh install / cleared data).
            tray::show_main_window(app_handle, "pairing");

            // Retry series — Windows often ignores show() at Ready / first paint.
            let handle = app_handle.clone();
            std::thread::spawn(move || {
                let mut elapsed_ms = 0u64;
                for target_ms in [600u64, 1500, 3000] {
                    std::thread::sleep(Duration::from_millis(target_ms.saturating_sub(elapsed_ms)));
                    elapsed_ms = target_ms;
                    if pairing::is_paired() {
                        return;
                    }
                    tray::show_main_window(&handle, "pairing");
                }
            });
        }
    });
}

/// Unpaired → pairing window (same as a fresh start). Paired → stay in the
/// background; only re-focus the window if the user already has it open.
fn on_second_instance(app: &tauri::AppHandle) {
    tracing::info!(target = "agent::system", "second launch redirected to running instance");
    if !pairing::is_paired() {
        tray::show_main_window(app, "pairing");
        return;
    }
    if let Some(window) = app.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }
}
