/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_ENV: string;
  readonly VITE_API_BASE_URL: string;
  readonly VITE_SOCKET_PATH: string;
  readonly VITE_SOCKET_NAMESPACE: string;
  readonly VITE_DASHBOARD_URL: string;
  readonly VITE_LOG_LEVEL: string;
  readonly VITE_AGENT_VERSION: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
