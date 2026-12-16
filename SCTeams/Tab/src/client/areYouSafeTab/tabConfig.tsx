/**
 * Tab configuration. Do NOT edit per environment.
 *
 * Values come at runtime from the tab server's /runtime-config.js (window.__SC_CONFIG__), which
 * reads App Settings in Azure and .env locally (see .env.example). The defaults below are the
 * production values, used only for a setting that is not configured.
 *
 * Local development outside Teams: set SC_DEV_MODE=true, SC_DEV_TEAM_ID and SC_DEV_USER_ID in
 * .env. isDevEnv / teamId / userId can only be switched on that way, never by a code edit.
 */
export interface TabConfig {
  /** API base for calls: "/sc-api" (this tab server's proxy) unless the proxy is switched off. */
  serviceUrl: string;
  /** The API's public URL, only for admin-consent redirect_uri (registered in Entra). */
  consentRedirectBaseUrl: string;
  client_id: string;
  isDevEnv: boolean;
  teamId: string | null;
  userId: string;
  displayStatusCode: boolean;
  build: string;
  tabURL: string;
  desktopMsiUrl: string;
  subscriptionPortalUrl: string;
  /** SC_API_AUTH: off (no sign-in) | log | enforce. */
  authMode: string;
}

declare global {
  interface Window {
    __SC_CONFIG__?: Partial<TabConfig>;
  }
}

const PROD_DEFAULTS: TabConfig = {
  serviceUrl: "/sc-api",
  // From SC_SERVICE_URL at runtime; no default, so the API host is not in the bundle.
  consentRedirectBaseUrl: "",
  client_id: "f1739c01-2e62-404b-80d4-72f79582ba0f",
  isDevEnv: false,
  teamId: null,
  userId: "",
  displayStatusCode: false,
  build: "Prod",
  tabURL: "https://AreYouSafeTeamsTabApp.azurewebsites.net",
  desktopMsiUrl: "https://safetycheck.in/SafetyCheckDesktop.msi",
  subscriptionPortalUrl: "https://subscription.safetycheck.in/",
  authMode: "off",
};

const runtimeConfig: Partial<TabConfig> =
  (typeof window !== "undefined" && window.__SC_CONFIG__) || {};

if (typeof window !== "undefined" && !window.__SC_CONFIG__) {
  console.warn("[tabConfig] /runtime-config.js not loaded; using production defaults.");
}

export const tabConfig: TabConfig = { ...PROD_DEFAULTS, ...runtimeConfig };

export const incTypeObj: any = {
  "Safety Check": 1,
  "Safety Alert": 2,
  "Important Bulletin": 3,
  "Travel Advisory": 4,
  "Stakeholder Notice": 5,
};

export const incTypeIdObj: any = {
  "1": "Safety Check",
  "2": "Safety Alert",
  "3": "Important Bulletin",
  "4": "Travel Advisory",
  "5": "Stakeholder Notice",
};
