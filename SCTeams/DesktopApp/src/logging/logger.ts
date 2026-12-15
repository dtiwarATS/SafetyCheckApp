import { invoke } from "@tauri-apps/api/core";
import { appConfig, type LogLevel } from "../config";

export type LogCategory =
  | "socket"
  | "command"
  | "registration"
  | "health"
  | "updater"
  | "sos"
  | "alert"
  | "system";

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function shouldLog(level: LogLevel): boolean {
  return LEVEL_RANK[level] >= LEVEL_RANK[appConfig.logLevel];
}

async function write(
  category: LogCategory,
  level: LogLevel,
  message: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  if (!shouldLog(level)) {
    return;
  }

  const payload = {
    category,
    level,
    message,
    metadata: metadata ?? null,
    timestamp: new Date().toISOString(),
  };

  if (import.meta.env.DEV) {
    const consoleMethod =
      level === "error"
        ? console.error
        : level === "warn"
          ? console.warn
          : level === "debug"
            ? console.debug
            : console.info;
    consoleMethod(`[${category}] ${message}`, payload.metadata ?? "");
  }

  try {
    await invoke("log_event", {
      category,
      level,
      message,
      metadata: metadata ?? null,
    });
  } catch {
    // Logging must never crash the agent if the bridge is unavailable.
  }
}

export const logger = {
  debug: (category: LogCategory, message: string, metadata?: Record<string, unknown>) =>
    write(category, "debug", message, metadata),
  info: (category: LogCategory, message: string, metadata?: Record<string, unknown>) =>
    write(category, "info", message, metadata),
  warn: (category: LogCategory, message: string, metadata?: Record<string, unknown>) =>
    write(category, "warn", message, metadata),
  error: (category: LogCategory, message: string, metadata?: Record<string, unknown>) =>
    write(category, "error", message, metadata),
};
