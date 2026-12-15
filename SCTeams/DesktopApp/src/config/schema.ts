export type AppEnvironment = "development" | "staging" | "production";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface AppConfig {
  appEnv: AppEnvironment;
  apiBaseUrl: string;
  socketPath: string;
  socketNamespace: string;
  dashboardUrl: string;
  logLevel: LogLevel;
  agentVersion: string;
}

export interface AppConfigInput {
  appEnv?: string;
  apiBaseUrl?: string;
  socketPath?: string;
  socketNamespace?: string;
  dashboardUrl?: string;
  logLevel?: string;
  agentVersion?: string;
}

const APP_ENVS: AppEnvironment[] = ["development", "staging", "production"];
const LOG_LEVELS: LogLevel[] = ["debug", "info", "warn", "error"];

function isAppEnvironment(value: string): value is AppEnvironment {
  return APP_ENVS.includes(value as AppEnvironment);
}

function isLogLevel(value: string): value is LogLevel {
  return LOG_LEVELS.includes(value as LogLevel);
}

function requireNonEmpty(value: string | undefined, field: string, fallback: string): string {
  const resolved = value?.trim() || fallback;
  if (!resolved) {
    throw new Error(`Configuration field "${field}" must not be empty`);
  }
  return resolved;
}

export function validateAppConfig(input: AppConfigInput): AppConfig {
  const appEnvRaw = requireNonEmpty(input.appEnv, "appEnv", "development");
  if (!isAppEnvironment(appEnvRaw)) {
    throw new Error(`Invalid appEnv "${appEnvRaw}"`);
  }

  const logLevelRaw = requireNonEmpty(input.logLevel, "logLevel", "info");
  if (!isLogLevel(logLevelRaw)) {
    throw new Error(`Invalid logLevel "${logLevelRaw}"`);
  }

  return {
    appEnv: appEnvRaw,
    apiBaseUrl: requireNonEmpty(
      input.apiBaseUrl,
      "apiBaseUrl",
      "http://localhost:3978",
    ),
    socketPath: requireNonEmpty(input.socketPath, "socketPath", "/socket.io"),
    socketNamespace: requireNonEmpty(
      input.socketNamespace,
      "socketNamespace",
      "/desktop",
    ),
    dashboardUrl: requireNonEmpty(
      input.dashboardUrl,
      "dashboardUrl",
      "https://AreYouSafeTeamsTabApp.azurewebsites.net",
    ),
    logLevel: logLevelRaw,
    agentVersion: requireNonEmpty(input.agentVersion, "agentVersion", "0.1.0"),
  };
}
