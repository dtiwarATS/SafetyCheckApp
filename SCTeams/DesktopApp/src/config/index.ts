import { validateAppConfig, type AppConfig } from "./schema";

function readEnvConfig() {
  return validateAppConfig({
    appEnv: import.meta.env.VITE_APP_ENV,
    apiBaseUrl: import.meta.env.VITE_API_BASE_URL,
    socketPath: import.meta.env.VITE_SOCKET_PATH,
    socketNamespace: import.meta.env.VITE_SOCKET_NAMESPACE,
    dashboardUrl: import.meta.env.VITE_DASHBOARD_URL,
    logLevel: import.meta.env.VITE_LOG_LEVEL,
    agentVersion: import.meta.env.VITE_AGENT_VERSION,
  });
}

export const appConfig: AppConfig = readEnvConfig();

export { validateAppConfig };
export type { AppConfig, AppConfigInput, AppEnvironment, LogLevel } from "./schema";
