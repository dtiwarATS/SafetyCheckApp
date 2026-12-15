const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const missing = (keys) => keys.filter((key) => !process.env[key]);

const MARKETPLACE_ENV = ["MP_TENANT_ID", "MP_CLIENT_ID", "MP_CLIENT_SECRET"];
const SMTP_ENV = [
  "SC_HOST_NAME",
  "SC_PORTS",
  "SC_AUTH_USER",
  "SC_AUTH_PASS",
  "SC_ADMIN_EMAIL",
];

const getMissingMarketplaceEnv = () => missing(MARKETPLACE_ENV);
const getMissingSmtpEnv = () => missing(SMTP_ENV);

// Webhook test mode skips the Microsoft verification calls and trusts the posted
// body. It is only honoured on a database whose name matches the staging pattern,
// so a stray flag in production cannot let anyone post fake events.
// WEBHOOK_TEST_DB_PATTERN is a comma separated list, e.g. "staging,development".
const getWebhookTestMode = () => {
  const requested = process.env.WEBHOOK_TEST_MODE === "true";
  const patterns = (process.env.WEBHOOK_TEST_DB_PATTERN || "staging")
    .toLowerCase()
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const dbName = (process.env.DB_NAME || "").toLowerCase();
  const dbAllowed = !!dbName && patterns.some((p) => dbName.includes(p));
  return {
    requested,
    dbAllowed,
    enabled: requested && dbAllowed,
    refused: requested && !dbAllowed,
    patterns,
    pattern: patterns.join(", "),
  };
};

// Portal sign-in and sessions. All required: the server refuses to start without them,
// because without them the license APIs could not be protected.
const intEnv = (key, fallback) => {
  const value = parseInt(process.env[key] || "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

const auth = {
  // Entra app used for "Sign in with Microsoft" (separate from the MP_* publisher app).
  clientId: process.env.APP_CLIENT_ID || "",
  clientSecret: process.env.APP_CLIENT_SECRET || "",
  // Public address of this portal, e.g. https://subscription.safetycheck.in (no trailing slash).
  baseUrl: (process.env.PORTAL_BASE_URL || "").replace(/\/+$/, ""),
  // Optional: the exact redirect URI registered on the APP_CLIENT_ID app (e.g. an ngrok URL
  // while testing). Defaults to PORTAL_BASE_URL + /api/auth/callback.
  redirectUri: (process.env.APP_REDIRECT_URI || "").trim(),
  sessionSecret: process.env.SESSION_SECRET || "",
  sessionTtlSeconds: intEnv("SESSION_TTL_SECONDS", 3600),
  handoffTtlSeconds: intEnv("HANDOFF_TTL_SECONDS", 60),
  // Shared with the Safety Check tab server (server-to-server handoff-context call).
  handoffKey: process.env.PORTAL_HANDOFF_KEY || "",
};

const getAuthConfigProblems = () => {
  const problems = [];
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(auth.clientId)) {
    problems.push("APP_CLIENT_ID is missing or not an application (client) ID (a GUID)");
  }
  if (!auth.clientSecret) problems.push("APP_CLIENT_SECRET is missing");
  if (!/^https?:\/\/[^/]+/.test(auth.baseUrl)) problems.push("PORTAL_BASE_URL is missing or not a URL");
  if (auth.redirectUri && !/^https?:\/\/[^/]+\/.*api\/auth\/callback$/.test(auth.redirectUri)) {
    problems.push("APP_REDIRECT_URI must be a full URL ending in /api/auth/callback");
  }
  if (auth.sessionSecret.length < 32) problems.push("SESSION_SECRET must be at least 32 characters");
  if (auth.handoffKey.length < 32) problems.push("PORTAL_HANDOFF_KEY must be at least 32 characters");
  return problems;
};

module.exports = {
  auth,
  getAuthConfigProblems,
  getMissingMarketplaceEnv,
  getMissingSmtpEnv,
  getWebhookTestMode,
};
