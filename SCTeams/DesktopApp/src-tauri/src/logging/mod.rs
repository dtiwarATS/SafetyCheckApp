use std::path::PathBuf;
use std::sync::OnceLock;

use tracing_subscriber::{fmt, layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

static LOG_GUARD: OnceLock<tracing_appender::non_blocking::WorkerGuard> = OnceLock::new();

pub fn init() -> PathBuf {
    let log_dir = crate::config::log_dir();
    if let Err(error) = std::fs::create_dir_all(&log_dir) {
        // Don't take the agent (and SOS) down because logs can't be written.
        tracing_subscriber::registry()
            .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
            .with(fmt::layer().json().with_writer(std::io::stderr))
            .init();
        tracing::warn!(
            target = "agent::system",
            log_dir = %log_dir.display(),
            error = %error,
            "failed to create log directory; logging to stderr"
        );
        return log_dir;
    }

    let file_appender = tracing_appender::rolling::daily(&log_dir, "agent.log");
    let (non_blocking, guard) = tracing_appender::non_blocking(file_appender);
    let _ = LOG_GUARD.set(guard);

    tracing_subscriber::registry()
        .with(EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")))
        .with(
            fmt::layer()
                .json()
                .with_writer(non_blocking)
                .with_current_span(false),
        )
        .init();

    tracing::info!(
        target = "agent::system",
        log_dir = %log_dir.display(),
        "structured logging initialized"
    );

    log_dir
}

#[tauri::command]
pub fn log_event(
    category: String,
    level: String,
    message: String,
    metadata: Option<serde_json::Value>,
) {
    let target = format!("agent::{}", category);
    match level.as_str() {
        "error" => tracing::error!(target = %target, ?metadata, "{}", message),
        "warn" => tracing::warn!(target = %target, ?metadata, "{}", message),
        "debug" => tracing::debug!(target = %target, ?metadata, "{}", message),
        _ => tracing::info!(target = %target, ?metadata, "{}", message),
    }
}

#[tauri::command]
pub fn get_log_dir() -> String {
    crate::config::log_dir().to_string_lossy().to_string()
}

#[tauri::command]
pub fn open_log_folder() {
    let log_dir = crate::config::log_dir();
    let _ = std::fs::create_dir_all(&log_dir);
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer").arg(log_dir).spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        tracing::warn!(
            target = "agent::system",
            path = %log_dir.display(),
            "open_log_folder is only implemented for Windows"
        );
    }
}
