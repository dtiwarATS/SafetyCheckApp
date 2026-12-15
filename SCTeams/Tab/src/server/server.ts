import "./polyfillCrypto";
import * as path from "path";
import * as Express from "express";
import * as http from "http";
import * as https from "https";
import * as morgan from "morgan";
import { MsTeamsApiRouter, MsTeamsPageRouter } from "express-msteams-host";
import * as debug from "debug";
import * as compression from "compression";
import axios from "axios";
import { uploadBufferToBlob } from "./azureBlobUpload";
import { verifyEntraToken, issueSessionToken, isSessionToken, verifySessionToken } from "./teamsAuth";

// Initialize debug logging modules
const log = debug("msteams");

log("Initializing Microsoft Teams Express hosted App...");

// Initialize dotenv from project root .env (works when running dist/server.js)
require("dotenv").config({ path: path.join(__dirname, "../.env") });

// The import of components has to be done AFTER the dotenv config
// eslint-disable-next-line import/first
import * as allComponents from "./TeamsAppsComponents";

// Create the Express webserver
const express = Express();
const port = process.env.port || process.env.PORT || 3007;

// ---------------------------------------------------------------------------
// Safety Check API, as seen from this server. Always from settings, NEVER from a request
// (a client-chosen URL would let anyone point this server, and the tokens it fetches,
// at another host). SC_SERVICE_URL is the API's public base URL.
// ---------------------------------------------------------------------------
const API_UPSTREAM_URL = (
  process.env.SC_API_UPSTREAM_URL ||
  process.env.SC_SERVICE_URL ||
  process.env.serviceUrl ||
  "https://api-teams.safetycheck.in"
).replace(/\/+$/, "");
/** Used by the Graph / proxy routes below in place of any serviceUrl the client sends. */
const serviceUrl = API_UPSTREAM_URL;

// ---------------------------------------------------------------------------
// API proxy: the browser calls /sc-api/... on this host and this server forwards it to the
// API, so the API's address is not exposed in the browser. Mounted BEFORE the body parsers:
// the raw request is streamed through (large attachment bodies, any content type).
// SC_API_PROXY=false switches the browser back to calling the API directly (no redeploy).
// SC_API_SERVER_KEY, when set, is sent as x-sc-tab-key so the API can later require it.
// Next step: verify the user's identity here before forwarding.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Caller check (SC_API_AUTH): the tab signs the user in with Microsoft and sends the ID token
// as a Bearer token on every call to this server (client service/apiAuth.ts).
//   off     - no check (default; nothing changes)
//   log     - check and log failures, but let the call through (rollout / testing)
//   enforce - reject calls without a valid token (401)
// ---------------------------------------------------------------------------
const API_AUTH_MODE = ["log", "enforce"].includes(String(process.env.SC_API_AUTH || "").trim().toLowerCase())
  ? String(process.env.SC_API_AUTH).trim().toLowerCase()
  : "off";
console.log(`[auth] SC_API_AUTH=${API_AUTH_MODE}`);

/** Verified user of this request, or null. Returns false when the request was rejected (401 sent). */
// Tenants that skip the Microsoft sign-in (SC_AUTH_EXEMPT_TENANTS, comma-separated tenant ids).
// WARNING: the tenant of an unsigned call is only what the browser claims (x-sc-tenant), so this
// is a temporary exception, not a security control. Keep the list short and empty it when possible.
const AUTH_EXEMPT_TENANTS = new Set(
  String(process.env.SC_AUTH_EXEMPT_TENANTS || "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean),
);
if (AUTH_EXEMPT_TENANTS.size) console.warn(`[auth] sign-in exempt tenants: ${AUTH_EXEMPT_TENANTS.size}`);
const isExemptTenant = (tid: unknown): boolean =>
  typeof tid === "string" && AUTH_EXEMPT_TENANTS.has(tid.trim().toLowerCase());

async function checkCaller(
  req: Express.Request,
  res: Express.Response,
): Promise<{ oid: string; tid: string } | null | false> {
  if (API_AUTH_MODE === "off") return null;
  const header = String(req.headers.authorization || "");
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token && isExemptTenant(req.headers["x-sc-tenant"])) return null;
  const result = !token
    ? ({ ok: false, reason: "no_token" } as const)
    : isSessionToken(token)
      ? verifySessionToken(token, process.env.SC_SESSION_SECRET || "")
      : await verifyEntraToken(token, process.env.SC_CLIENT_ID || "");
  if (result.ok) return { oid: result.oid, tid: result.tid };
  console.warn(
    `[auth] ${API_AUTH_MODE === "enforce" ? "REJECTED" : "would reject"} ${req.method} ${req.originalUrl.split("?")[0]}: ${result.reason}`,
  );
  if (API_AUTH_MODE === "enforce") {
    res.status(401).json({ error: "unauthorized", reason: result.reason });
    return false;
  }
  return null;
}

const API_PROXY_PREFIX = "/sc-api";
const API_PROXY_ENABLED = String(process.env.SC_API_PROXY || "true").trim().toLowerCase() !== "false";
// Longer than Azure App Service's own 230 s request limit, so the proxy never cuts a slow
// API call shorter than a direct browser call would get.
const API_PROXY_TIMEOUT_MS = 240000;
const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

express.use(API_PROXY_PREFIX, async (req, res) => {
  const caller = await checkCaller(req, res);
  if (caller === false) return;

  let target: URL;
  try {
    // req.url is the path after /sc-api, including the query string.
    target = new URL(`${API_UPSTREAM_URL}${req.url}`);
  } catch {
    res.status(400).json({ error: "bad_request" });
    return;
  }

  const headers: http.OutgoingHttpHeaders = {};
  for (const [name, value] of Object.entries(req.headers)) {
    const key = name.toLowerCase();
    // Nothing browser-specific goes upstream: no cookies, origin or referrer of the tab.
    if (HOP_BY_HOP_HEADERS.has(key) || ["host", "cookie", "origin", "referer"].includes(key)) continue;
    if (value !== undefined) headers[name] = value;
  }
  headers.host = target.host;
  // Identity for the API: only from a verified token, never from the browser.
  delete headers["x-sc-tenant"];
  delete headers["x-sc-user-oid"];
  delete headers["x-sc-user-tid"];
  if (caller) {
    headers["x-sc-user-oid"] = caller.oid;
    headers["x-sc-user-tid"] = caller.tid;
  }
  const clientIp = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "");
  headers["x-forwarded-for"] = clientIp;
  headers["x-forwarded-proto"] = req.protocol;
  if (process.env.SC_API_SERVER_KEY) headers["x-sc-tab-key"] = process.env.SC_API_SERVER_KEY;

  const transport = target.protocol === "https:" ? https : http;
  const upstream = transport.request(
    target,
    { method: req.method, headers, timeout: API_PROXY_TIMEOUT_MS },
    (upstreamRes) => {
      const outHeaders: http.OutgoingHttpHeaders = {};
      for (const [name, value] of Object.entries(upstreamRes.headers)) {
        if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase()) && value !== undefined) outHeaders[name] = value;
      }
      res.writeHead(upstreamRes.statusCode || 502, outHeaders);
      upstreamRes.pipe(res);
    },
  );
  let timedOut = false;
  upstream.on("timeout", () => {
    timedOut = true;
    upstream.destroy(new Error(`upstream timeout after ${API_PROXY_TIMEOUT_MS / 1000}s`));
  });
  upstream.on("error", (err) => {
    console.error(`[sc-api] ${req.method} ${req.path} failed:`, err.message);
    if (!res.headersSent) {
      // 504 for a slow API, 502 when it could not be reached at all.
      res.status(timedOut ? 504 : 502).json({ error: timedOut ? "api_timeout" : "api_unreachable" });
    } else {
      res.destroy(err);
    }
  });
  req.on("aborted", () => upstream.destroy());
  req.pipe(upstream);
});

// Inject the raw request body onto the request object
express.use(
  Express.json({
    verify: (req, res, buf: Buffer, encoding: string): void => {
      (req as any).rawBody = buf.toString();
    },
  }),
);
express.use(Express.urlencoded({ extended: true }));

// Whether the tab must show the Microsoft sign-in for this tenant.
express.get("/sc-auth/required", (req, res) => {
  res.json({ required: API_AUTH_MODE !== "off" && !isExemptTenant(req.query.tid) });
});

// Exchange a Microsoft ID token (from the sign-in popup) for a 30-day tab session token.
express.post("/sc-auth/session", async (req, res) => {
  const header = String(req.headers.authorization || "");
  const idToken = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const secret = process.env.SC_SESSION_SECRET || "";
  if (!secret) return res.status(501).json({ error: "sessions_not_configured" });
  const result = idToken
    ? await verifyEntraToken(idToken, process.env.SC_CLIENT_ID || "")
    : ({ ok: false, reason: "no_token" } as const);
  if (!result.ok) {
    console.warn(`[auth] session refused: ${result.reason}`);
    return res.status(401).json({ error: "unauthorized", reason: result.reason });
  }
  const session = issueSessionToken(result, secret);
  return res.json({ sessionToken: session.token, expiresAt: session.expiresAt });
});

// Routes served by this tab server itself (Graph lookups, AI, uploads, portal link): same check.
express.use("/areyousafetabhandler", async (req, res, next) => {
  const caller = await checkCaller(req, res);
  if (caller !== false) next();
});

// Express configuration
express.set("views", path.join(__dirname, "/"));

// Add simple logging
express.use(morgan("tiny"));

// Add compression - uncomment to remove compression
express.use(compression());

// ---------------------------------------------------------------------------
// Runtime config for the browser, read from App Settings (Azure) / .env (local) on each
// request, so one run-from-package build works for every environment. Only the NON-SECRET
// values listed here reach the browser; keys and secrets stay in process.env on the server.
// The pages load /runtime-config.js before the bundle; tabConfig.tsx reads window.__SC_CONFIG__.
// ---------------------------------------------------------------------------
const envFlag = (value: string | undefined): boolean =>
  String(value || "").trim().toLowerCase() === "true";

const buildRuntimeConfig = (): Record<string, unknown> => {
  const config: Record<string, unknown> = {};
  const set = (key: string, value: string | undefined) => {
    if (value !== undefined && value.trim() !== "") config[key] = value.trim();
  };
  if (API_PROXY_ENABLED) {
    // The browser calls this server's /sc-api proxy; the API's address stays server-side.
    config.serviceUrl = API_PROXY_PREFIX;
  } else {
    set("serviceUrl", process.env.SC_SERVICE_URL);
  }
  // Admin-consent links: Microsoft redirects the browser to the API's own registered
  // callback (/areyousafetabhandler/AllAdminConsentInfo), so that one URL must be the API's.
  set("consentRedirectBaseUrl", process.env.SC_SERVICE_URL);
  set("client_id", process.env.SC_CLIENT_ID);
  set("tabURL", process.env.SC_TAB_URL);
  set("desktopMsiUrl", process.env.SC_DESKTOP_MSI_URL);
  set("subscriptionPortalUrl", process.env.SUBSCRIPTION_PORTAL_URL);
  config.authMode = API_AUTH_MODE;
  set("build", process.env.SC_BUILD_LABEL);
  if (process.env.SC_DISPLAY_STATUS_CODE !== undefined) {
    config.displayStatusCode = envFlag(process.env.SC_DISPLAY_STATUS_CODE);
  }
  // Local development only: open the tab outside Teams as a fixed team/user.
  if (envFlag(process.env.SC_DEV_MODE)) {
    config.isDevEnv = true;
    config.teamId = process.env.SC_DEV_TEAM_ID || null;
    config.userId = process.env.SC_DEV_USER_ID || "";
  }
  return config;
};

if (envFlag(process.env.SC_DEV_MODE)) {
  console.warn(
    "[config] SC_DEV_MODE=true: the tab opens as SC_DEV_USER_ID / SC_DEV_TEAM_ID. Never set this in Azure.",
  );
}

// Warn at startup about missing settings, so a gap shows up in the log, not as a broken feature.
const REQUIRED_SETTINGS: Array<[string, string]> = [
  ["SC_SERVICE_URL", "API base URL (falls back to prod)"],
  ["SC_TAB_URL", "this tab's public URL"],
  ["SC_CLIENT_ID", "bot / Entra app id (admin consent links)"],
  ["SUBSCRIPTION_PORTAL_URL", "license portal URL"],
  ["PORTAL_HANDOFF_KEY", "Manage Subscription handoff"],
  ["AZURE_OPENAI_API_KEY", "AI incident content + translation fallback"],
  ["MICROSOFT_TRANSLATOR_SUBSCRIPTION_KEY", "message translation"],
  ["AZURE_STORAGE_ACCOUNT_NAME", "attachment upload"],
  ["AZURE_STORAGE_ACCOUNT_KEY", "attachment upload"],
];
const missingSettings = REQUIRED_SETTINGS.filter(([name]) => {
  if (name === "MICROSOFT_TRANSLATOR_SUBSCRIPTION_KEY") {
    return !process.env.MICROSOFT_TRANSLATOR_SUBSCRIPTION_KEY && !process.env.TranslatorKey;
  }
  return !process.env[name];
});
if (missingSettings.length) {
  console.warn(
    `[config] Missing settings (add them in App Service > Configuration or .env):\n${missingSettings
      .map(([name, use]) => `  - ${name}: ${use}`)
      .join("\n")}`,
  );
}

express.get("/runtime-config.js", (req, res) => {
  res.set("Content-Type", "application/javascript; charset=utf-8");
  res.set("Cache-Control", "no-store");
  // JSON.stringify output is a valid JS literal; escape "<" so it can never close a <script> tag.
  const json = JSON.stringify(buildRuntimeConfig()).replace(/</g, "\\u003c");
  res.send(`window.__SC_CONFIG__ = Object.freeze(${json});\n`);
});

// Add /scripts and /assets as static folders
express.use("/scripts", Express.static(path.join(__dirname, "web/scripts")));
express.use("/assets", Express.static(path.join(__dirname, "web/assets")));

// routing for bots, connectors and incoming web hooks - based on the decorators
// For more information see: https://www.npmjs.com/package/express-msteams-host
express.use(MsTeamsApiRouter(allComponents));

// routing for pages for tabs and connector configuration
// For more information see: https://www.npmjs.com/package/express-msteams-host
express.use(
  MsTeamsPageRouter({
    root: path.join(__dirname, "web/"),
    components: allComponents,
  }),
);

// Travel advisory API (mounted at root, e.g. GET /advisories)
express.use(require("./travelServices/travel-advisory-routes"));
// Weather alerts API (mounted at root, GET /weather/alerts)
express.use(require("./travelServices/weather-alert-routes"));

// Helper function to get access token from separate service
// serviceUrl must be provided by the client (from tabConfig.serviceUrl)
async function getAccessTokenFromService(
  tenantId: string,
  serviceUrl: string,
): Promise<string> {
  if (!serviceUrl) {
    throw new Error("serviceUrl is required");
  }
  try {
    const response = await axios.get(
      `${serviceUrl}/areyousafetabhandler/getAccessToken/?tenantId=${tenantId}`,
    );
    if (response.data?.accessToken) {
      return response.data.accessToken;
    }
    if (response.data?.error) {
      throw new Error(response.data.error);
    }
    throw new Error("Failed to get access token: Invalid response");
  } catch (error: any) {
    const errorMessage =
      error.response?.data?.error || error.message || "Unknown error";
    throw new Error(`Error getting access token: ${errorMessage}`);
  }
}

// Helper function to decode JWT token and check for required scopes/roles
function validateTokenScopes(accessToken: string): {
  valid: boolean;
  missingScopes: string[];
} {
  const requiredScopes = [
    "Group.Read.All",
    "User.Read.All",
    "TeamsAppInstallation.ReadForUser.All",
  ];

  try {
    // JWT tokens have three parts: header.payload.signature
    const parts = accessToken.split(".");
    if (parts.length !== 3) {
      return { valid: false, missingScopes: requiredScopes };
    }

    // Decode the payload (second part)
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64").toString("utf-8"),
    );

    // For application permissions, check the 'roles' claim
    // For delegated permissions, check the 'scp' claim
    const roles = payload.roles || [];
    const scp =
      payload.scp ||
      (typeof payload.scp === "string" ? payload.scp.split(" ") : []);

    // Combine roles and scopes
    const allScopes = [...roles, ...scp];

    // Check which required scopes are missing
    const missingScopes = requiredScopes.filter(
      (scope) => !allScopes.includes(scope),
    );

    return {
      valid: missingScopes.length === 0,
      missingScopes: missingScopes,
    };
  } catch (error: any) {
    log("Error decoding token:", error);
    return { valid: false, missingScopes: requiredScopes };
  }
}

// Helper function to call Microsoft Graph API
async function callGraphAPI(
  endpoint: string,
  accessToken: string,
): Promise<any> {
  try {
    const response = await axios.get(
      `https://graph.microsoft.com/v1.0${endpoint}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      },
    );
    return response.data;
  } catch (error: any) {
    const errorMessage =
      error.response?.data?.error?.message || error.message || "Unknown error";
    throw new Error(`Graph API error: ${errorMessage}`);
  }
}

// Helper function to call Microsoft Graph API with pagination support
// Follows @odata.nextLink to fetch all pages and returns aggregated array
async function callGraphAPIWithPagination(
  endpoint: string,
  accessToken: string,
): Promise<any[]> {
  const allItems: any[] = [];
  let nextLink: string | null = `https://graph.microsoft.com/v1.0${endpoint}`;

  try {
    while (nextLink) {
      const response = await axios.get(nextLink, {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      });

      const data = response.data;
      if (data.value && Array.isArray(data.value)) {
        allItems.push(...data.value);
      }

      // Check for next page link
      nextLink = data["@odata.nextLink"] || null;

      // Log pagination progress if needed
      if (nextLink) {
        log(
          `Fetching next page for ${endpoint}, current items: ${allItems.length}`,
        );
      }
    }

    return allItems;
  } catch (error: any) {
    const errorMessage =
      error.response?.data?.error?.message || error.message || "Unknown error";
    log(`Error during pagination for ${endpoint}:`, errorMessage);
    // Return partial results if available, otherwise throw
    if (allItems.length > 0) {
      log(`Returning partial results: ${allItems.length} items`);
      return allItems;
    }
    throw new Error(`Graph API pagination error: ${errorMessage}`);
  }
}

// GET /areyousafetabhandler/getAzureADGroups/
express.get("/areyousafetabhandler/getAzureADGroups/", async (req, res) => {
  try {
    const { tenantId } = req.query;
    if (!tenantId) {
      return res.status(400).json({ error: "tenantId is required" });
    }
    if (!serviceUrl) {
      return res.status(400).json({ error: "serviceUrl is required" });
    }

    const accessToken = await getAccessTokenFromService(
      tenantId as string,
      serviceUrl as string,
    );

    // Validate that all required scopes are present in the token
    const scopeValidation = validateTokenScopes(accessToken);
    if (!scopeValidation.valid) {
      const missingScopesStr = scopeValidation.missingScopes.join(", ");
      return res.status(403).json({
        error: "Required permission not granted",
        message: `The following permissions are missing: ${missingScopesStr}. Please grant admin consent to proceed.`,
        missingScopes: scopeValidation.missingScopes,
        requiresConsent: true,
      });
    }

    const allGroups = await callGraphAPIWithPagination("/groups", accessToken);

    // Extract relevant fields
    const groups = allGroups.map((group: any) => ({
      id: group.id,
      displayName: group.displayName,
      description: group.description || "",
    }));

    res.json({ groups });
  } catch (error: any) {
    log("Error fetching groups:", error);
    res.status(500).json({ error: error.message || "Failed to fetch groups" });
  }
});

// GET /areyousafetabhandler/getGroupMembers/
express.get("/areyousafetabhandler/getGroupMembers/", async (req, res) => {
  try {
    const { groupId, tenantId } = req.query;
    if (!groupId || !tenantId) {
      return res
        .status(400)
        .json({ error: "groupId and tenantId are required" });
    }
    if (!serviceUrl) {
      return res.status(400).json({ error: "serviceUrl is required" });
    }

    const accessToken = await getAccessTokenFromService(
      tenantId as string,
      serviceUrl as string,
    );
    const allMembers = await callGraphAPIWithPagination(
      `/groups/${groupId}/members`,
      accessToken,
    );

    // Filter to only users and extract relevant fields
    const members = allMembers
      .filter(
        (member: any) => member["@odata.type"] === "#microsoft.graph.user",
      )
      .map((member: any) => ({
        id: member.id,
        displayName: member.displayName,
        userPrincipalName: member.userPrincipalName || member.mail || "",
      }));
    res.json({ members });
  } catch (error: any) {
    log("Error fetching group members:", error);
    res
      .status(500)
      .json({ error: error.message || "Failed to fetch group members" });
  }
});

// POST /areyousafetabhandler/checkUsersAppInstallation/
express.post(
  "/areyousafetabhandler/checkUsersAppInstallation/",
  async (req, res) => {
    try {
      const { userIds, tenantId, appId } = req.body;
      if (!userIds || !Array.isArray(userIds) || !tenantId || !appId) {
        return res
          .status(400)
          .json({ error: "userIds (array), tenantId, and appId are required" });
      }
      if (!serviceUrl) {
        return res.status(400).json({ error: "serviceUrl is required" });
      }
      console.log("POST /areyousafetabhandler/checkUserAppInstallation/", {
        userIds,
        tenantId,
        appId,
        serviceUrl,
      });
      const accessToken = await getAccessTokenFromService(tenantId, serviceUrl);

      // Check installations in parallel
      const checkPromises = userIds.map(async (userId: string) => {
        console.log("checkPromises", { userId });
        try {
          const installedApps = await callGraphAPIWithPagination(
            `/users/${userId}/teamwork/installedApps?$expand=teamsApp`,
            accessToken,
          );

          // Check for apps matching "Staging - Are You Safe?" or "Safety Check"
          const matchingApps = installedApps.filter((app: any) => {
            const displayName =
              app.teamsApp?.displayName || app.displayName || "";
            return (
              displayName === "Staging - Are You Safe?" ||
              displayName === "Safety Check" ||
              displayName.includes("Are You Safe") ||
              displayName.includes("Safety Check")
            );
          });

          const appInstalled = matchingApps.length > 0;
          const appNames = matchingApps.map(
            (app: any) =>
              app.teamsApp?.displayName || app.displayName || "Unknown",
          );
          return {
            userId,
            installed: appInstalled,
            appNames: appNames,
            appCount: matchingApps.length,
          };
        } catch (error: any) {
          log(`Error checking installation for user ${userId}:`, error);
          return {
            userId,
            installed: false,
            appNames: [],
            appCount: 0,
            error: error.message,
          };
        }
      });

      const results = await Promise.all(checkPromises);
      res.json({ results });
    } catch (error: any) {
      log("Error checking users app installation:", error);
      res.status(500).json({
        error: error.message || "Failed to check users app installation",
      });
    }
  },
);

// Field names to request from AI per incident type (for dynamic system prompt)
const FIELDS_BY_INCIDENT_TYPE: Record<number, string[]> = {
  1: ["title", "situation_message"], // Safety Check - situation_message is appended to existing message
  2: ["title", "guidance"], // Safety Alert
  3: ["title", "guidance", "additionalInfo"], // Important Bulletin
  4: ["title", "travelUpdate", "guidance", "contactInfo"], // Travel Advisory
  5: ["title", "situation", "additionalInfo"], // Stakeholder Notice
};

/** Azure OpenAI chat endpoint used by generateIncidentContent + translate fallback. */
const AZURE_OPENAI_CHAT_URL =
  process.env.AZURE_OPENAI_CHAT_URL ||
  "https://aicontentgenerator.openai.azure.com/openai/deployments/crisis-generator/chat/completions?api-version=2025-01-01-preview";
// Secret: App Settings / .env only. Routes return an error when it is missing.
const AZURE_OPENAI_API_KEY = process.env.AZURE_OPENAI_API_KEY || "";

// POST /areyousafetabhandler/generateIncidentContent/
express.post(
  "/areyousafetabhandler/generateIncidentContent/",
  async (req, res) => {
    try {
      const { description, incTypeId,userAadObjId } = req.body;
      if (typeof description !== "string" || !description.trim()) {
        return res
          .status(400)
          .json({ error: "description (non-empty string) is required" });
      }
      const typeId = Number(incTypeId);
      if (!Number.isInteger(typeId) || typeId < 1 || typeId > 5) {
        return res
          .status(400)
          .json({ error: "incTypeId must be an integer between 1 and 5" });
      }

      const fields = FIELDS_BY_INCIDENT_TYPE[typeId];
      if (!fields || fields.length === 0) {
        return res.status(400).json({ error: "Unsupported incTypeId" });
      }

      const fieldList = fields.join(", ");
      const systemContent = `You are an enterprise emergency communications assistant.
Your role is to generate structured, professional incident communication content.
CRITICAL RULES:
- Always respond ONLY in valid JSON.
- Always include a "status" field with value "valid" or "invalid".
- If the user input is NOT related to an emergency, safety incident, or crisis, set status to "invalid" and include ONLY: { "status": "invalid" }. Do NOT include title or message fields.
- If the user input IS related to an emergency/safety/crisis, set status to "valid" and include all required fields.
- When status is "valid", use exactly these fields (plus "status"): ${fieldList}.
- Do NOT include additional fields beyond those listed and "status".
- Do NOT include explanations, markdown, greetings, or commentary.
CONTENT REQUIREMENTS:
- Do NOT simply repeat or paraphrase the user’s description.
- Expand the situation into a clear, actionable communication.
- The Title must be concise and descriptive (5–10 words).
- Message fields must:
  - Clearly describe what is happening
  - Indicate who is affected (if known)
  - Provide recommended actions
  - Maintain a calm, professional tone`;

      const apiUrl = AZURE_OPENAI_CHAT_URL;
      const apiKey = AZURE_OPENAI_API_KEY;
      if (!apiUrl || !apiKey) {
        log("AZURE_OPENAI_CHAT_URL or AZURE_OPENAI_API_KEY not set");
        return res.status(503).json({
          error: "AI generation is not configured (missing env)",
        });
      }

      const response = await axios.post(
        apiUrl,
        {
          messages: [
            { role: "system", content: systemContent },
            { role: "user", content: description.trim() },
          ],
          temperature: 0.2,
          max_completion_tokens: 2000,
          response_format: { type: "json_object" },
          model: "crisis-generator",
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
        },
      );

      const content = response.data?.choices?.[0]?.message?.content;
      console.log(content);
      console.log("Full Azure OpenAI response:", response.data);
      console.log("API request tokens:", response.data?.usage?.total_tokens);
      if (typeof content !== "string") {
        log("Unexpected Azure OpenAI response shape:", response.data);
        return res.status(502).json({
          error: "Invalid response from AI service",
        });
      }

      let parsed: Record<string, string>;
      try {
        parsed = JSON.parse(content);
      } catch (parseError: any) {
        log("Failed to parse AI response as JSON:", content, parseError);
        return res.status(502).json({
          error: "AI response was not valid JSON",
        });
      }

      if (parsed.status === "invalid") {
        return res.json({
          status: "invalid",
          message:
            "Please describe an emergency, safety incident, or crisis situation so an appropriate communication can be generated.",
        });
      }
      res.json({ ...parsed, status: "valid",totalTokens: response.data?.usage?.total_tokens ?? 0 });
    } catch (error: any) {
      log("Error generating incident content:", error);
      const status = error.response?.status === 401 ? 502 : 500;
      res.status(status).json({
        error:
          error.response?.data?.error?.message ||
          error.message ||
          "Failed to generate incident content",
      });
    }
  },
);

function resolveTranslatorCredentials(): { apiKey: string; region: string } {
  return {
    // Secret: App Settings / .env only.
    apiKey:
      process.env.MICROSOFT_TRANSLATOR_SUBSCRIPTION_KEY ||
      process.env.TranslatorKey ||
      "",
    region:
      process.env.MICROSOFT_TRANSLATOR_REGION ||
      process.env.TranslatorRegion ||
      "centralus",
  };
}

/** Azure Translator expects ISO codes like "gu", not culture codes like "gu-IN". */
function toTranslatorLanguageCode(lang: string): string {
  const trimmed = String(lang || "").trim();
  if (!trimmed) return trimmed;
  return trimmed.split("-")[0].toLowerCase();
}

type TranslateLangResult = { text?: string; texts?: string[]; error?: string };
type TranslateFieldResult = Record<string, TranslateLangResult>;

/** After Translator 401/403, skip it for a while (avoids ~N failed round-trips). */
let translatorDisabledUntilMs = 0;
const TRANSLATOR_DISABLE_TTL_MS = 15 * 60 * 1000;

function isTranslatorTemporarilyDisabled(): boolean {
  return Date.now() < translatorDisabledUntilMs;
}

function disableTranslatorTemporarily(): void {
  translatorDisabledUntilMs = Date.now() + TRANSLATOR_DISABLE_TTL_MS;
  log(
    `Microsoft Translator disabled for ${TRANSLATOR_DISABLE_TTL_MS / 60000}m after auth failure`,
  );
}

function normalizeTranslateInput(body: {
  text?: unknown;
  texts?: unknown;
}): string[] {
  if (Array.isArray(body.texts)) {
    return body.texts.map((t) => String(t ?? ""));
  }
  if (typeof body.text === "string") {
    return [body.text];
  }
  return [];
}

async function translateViaMicrosoftTranslator(
  texts: string[],
  uniqueTargets: string[],
): Promise<TranslateFieldResult> {
  const { apiKey, region } = resolveTranslatorCredentials();
  if (!apiKey) {
    // Same path as an auth failure: callers fall back to Azure OpenAI.
    throw new Error("MICROSOFT_TRANSLATOR_SUBSCRIPTION_KEY is not configured");
  }
  const apiCodes = Array.from(
    new Set(uniqueTargets.map(toTranslatorLanguageCode).filter(Boolean)),
  );
  const toParams = apiCodes
    .map((lang) => `to=${encodeURIComponent(lang)}`)
    .join("&");
  // Omit "from" so Translator auto-detects source language.
  const translateUrl = `https://api.cognitive.microsofttranslator.com/translate?api-version=3.0&${toParams}`;

  const response = await axios.post(
    translateUrl,
    texts.map((t) => ({ Text: t })),
    {
      headers: {
        "Content-Type": "application/json",
        "Ocp-Apim-Subscription-Key": apiKey,
        "Ocp-Apim-Subscription-Region": region,
      },
    },
  );

  const translations: TranslateFieldResult = {};
  for (const lang of uniqueTargets) {
    translations[lang] = {
      texts: texts.map(() => ""),
      error: "Translation not available for this language",
    };
  }

  const resultItems = Array.isArray(response.data) ? response.data : [];
  for (let i = 0; i < texts.length; i++) {
    const translatedItems = resultItems[i]?.translations;
    if (!Array.isArray(translatedItems)) continue;
    for (const item of translatedItems) {
      const toLang = String(item?.to || "").trim();
      const translatedText = String(item?.text || "").trim();
      if (!toLang || !translatedText) continue;
      for (const requested of uniqueTargets) {
        if (
          requested.toLowerCase() === toLang.toLowerCase() ||
          toTranslatorLanguageCode(requested) ===
            toTranslatorLanguageCode(toLang)
        ) {
          const bucket = translations[requested] || { texts: [] };
          const list = Array.isArray(bucket.texts)
            ? bucket.texts
            : texts.map(() => "");
          list[i] = translatedText;
          translations[requested] = { texts: list };
        }
      }
    }
  }

  // Convenience for single-text callers
  for (const lang of uniqueTargets) {
    const list = translations[lang]?.texts;
    if (Array.isArray(list) && list.length === 1) {
      translations[lang] = {
        text: list[0],
        texts: list,
      };
    }
  }

  return translations;
}

function extractJsonArray(content: string): string[] | null {
  const trimmed = String(content || "").trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item ?? ""));
    }
  } catch {
    // try to find an array in the response
  }
  const start = trimmed.indexOf("[");
  const end = trimmed.lastIndexOf("]");
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1));
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item ?? ""));
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function translateViaAzureOpenAi(
  texts: string[],
  uniqueTargets: string[],
): Promise<TranslateFieldResult> {
  if (!AZURE_OPENAI_CHAT_URL || !AZURE_OPENAI_API_KEY) {
    throw new Error("Azure OpenAI translation is not configured");
  }

  const translations: TranslateFieldResult = {};
  const payloadJson = JSON.stringify(texts);

  for (const lang of uniqueTargets) {
    const targetCode = toTranslatorLanguageCode(lang) || lang;
    try {
      const response = await axios.post(
        AZURE_OPENAI_CHAT_URL,
        {
          messages: [
            {
              role: "system",
              content:
                'You are a professional translator for a safety/emergency product. Translate each string in the input JSON array into the target language. Return ONLY a JSON object of the form {"translations":["..."]} with the same length and order as the input. No markdown, no commentary. Preserve numbers, URLs, acronyms, and proper nouns when appropriate. Keep empty strings empty.',
            },
            {
              role: "user",
              content: `Target language code: ${targetCode}\n\nInput JSON array:\n${payloadJson}`,
            },
          ],
          temperature: 0.1,
          max_completion_tokens: 8000,
          model: "crisis-generator",
          response_format: { type: "json_object" },
        },
        {
          headers: {
            "Content-Type": "application/json",
            "api-key": AZURE_OPENAI_API_KEY,
          },
        },
      );

      const content = String(
        response.data?.choices?.[0]?.message?.content || "",
      ).trim();

      let list: string[] | null = null;
      try {
        const obj = JSON.parse(content);
        if (Array.isArray(obj?.translations)) {
          list = obj.translations.map((item: unknown) => String(item ?? ""));
        } else if (Array.isArray(obj?.texts)) {
          list = obj.texts.map((item: unknown) => String(item ?? ""));
        } else if (Array.isArray(obj)) {
          list = obj.map((item: unknown) => String(item ?? ""));
        }
      } catch {
        list = extractJsonArray(content);
      }

      if (!list || list.length !== texts.length) {
        translations[lang] = {
          texts: texts.map(() => ""),
          error: "Azure OpenAI returned unexpected translation shape",
        };
        continue;
      }

      translations[lang] = {
        text: list.length === 1 ? list[0] : undefined,
        texts: list,
      };
    } catch (err: any) {
      log(
        `Azure OpenAI translate failed for ${lang}:`,
        err?.response?.data || err?.message || err,
      );
      translations[lang] = {
        texts: texts.map(() => ""),
        error:
          err?.response?.data?.error?.message ||
          err?.message ||
          "Azure OpenAI translation failed",
      };
    }
  }
  return translations;
}

async function translateTextsWithFallback(
  texts: string[],
  uniqueTargets: string[],
): Promise<TranslateFieldResult> {
  const skipTranslator = isTranslatorTemporarilyDisabled();
  if (!skipTranslator) {
    try {
      return await translateViaMicrosoftTranslator(texts, uniqueTargets);
    } catch (translatorError: any) {
      const upstreamStatus = translatorError?.response?.status;
      log(
        "Microsoft Translator failed; attempting Azure OpenAI fallback:",
        translatorError?.response?.data || translatorError?.message,
      );
      if (upstreamStatus === 401 || upstreamStatus === 403) {
        disableTranslatorTemporarily();
      }
      if (
        upstreamStatus === 400 ||
        upstreamStatus === 401 ||
        upstreamStatus === 403 ||
        upstreamStatus === 429 ||
        upstreamStatus === 500 ||
        upstreamStatus === 502 ||
        upstreamStatus === 503 ||
        !upstreamStatus
      ) {
        return translateViaAzureOpenAi(texts, uniqueTargets);
      }
      throw translatorError;
    }
  }

  log("Skipping Microsoft Translator (recently disabled); using Azure OpenAI");
  return translateViaAzureOpenAi(texts, uniqueTargets);
}

// POST /areyousafetabhandler/translateMessage/
express.post(
  "/areyousafetabhandler/translateMessage/",
  async (req, res) => {
    try {
      const { targetLanguages, allowEnglishTarget } = req.body;
      const texts = normalizeTranslateInput(req.body);

      if (
        texts.length === 0 ||
        texts.every((t) => !String(t || "").trim())
      ) {
        return res
          .status(400)
          .json({ error: "text or texts (non-empty) is required" });
      }

      if (!Array.isArray(targetLanguages) || targetLanguages.length === 0) {
        return res
          .status(400)
          .json({ error: "targetLanguages (non-empty array) is required" });
      }

      const uniqueTargets = Array.from(
        new Set(
          targetLanguages
            .map((lang: unknown) => String(lang || "").trim())
            .filter((lang: string) => {
              if (!lang) return false;
              if (allowEnglishTarget === true) return true;
              const normalized = lang.toLowerCase();
              return (
                normalized !== "en" &&
                normalized !== "en-us" &&
                normalized !== "en-gb"
              );
            }),
        ),
      );

      if (uniqueTargets.length === 0) {
        return res.json({ translations: {} });
      }

      const translations = await translateTextsWithFallback(
        texts,
        uniqueTargets,
      );

      const anySuccess = Object.values(translations).some((item) => {
        if (item.text && item.text.trim()) return true;
        return Array.isArray(item.texts) && item.texts.some((t) => t && t.trim());
      });

      if (!anySuccess) {
        const firstError =
          Object.values(translations).find((item) => item.error)?.error ||
          "Failed to translate message";
        return res.status(502).json({ error: firstError, translations });
      }

      return res.json({ translations });
    } catch (error: any) {
      log("Error translating message:", error?.response?.data || error);
      const upstreamStatus = error.response?.status;
      const status = upstreamStatus === 401 ? 502 : 500;
      const upstreamMessage =
        error.response?.data?.error?.message ||
        error.response?.data?.message ||
        error.message;

      res.status(status).json({
        error: upstreamMessage || "Failed to translate message",
      });
    }
  },
);

// POST /areyousafetabhandler/sendInstalledUserIds/
express.post(
  "/areyousafetabhandler/sendInstalledUserIds/",
  async (req, res) => {
    try {
      const { userIds, tenantId, teamId } = req.body;
      if (!userIds || !Array.isArray(userIds)) {
        return res.status(400).json({ error: "userIds (array) is required" });
      }
      if (!tenantId) {
        return res.status(400).json({ error: "tenantId is required" });
      }
      if (!teamId) {
        return res.status(400).json({ error: "teamId is required" });
      }
      if (!serviceUrl) {
        return res.status(400).json({ error: "serviceUrl is required" });
      }

      log(`Received ${userIds.length} installed user IDs:`, userIds);

      const accessToken = await getAccessTokenFromService(
        tenantId as string,
        serviceUrl as string,
      );

      // Fetch user details for each installed user ID (batch size kept small by the client)
      const userDetailsPromises = userIds.map(async (userId: string) => {
        try {
          const userData = await callGraphAPI(
            `/users/${userId}?$select=id,displayName,givenName,surname,mail,userPrincipalName,jobTitle,department,officeLocation,mobilePhone,businessPhones,userType,accountEnabled`,
            accessToken,
          );

          // Extract relevant user information
          return {
            userId: userData.id,
            aadUserId: userData.id, // Azure AD User ID (same as userId)
            email: userData.mail || userData.userPrincipalName || "",
            username: userData.displayName || userData.userPrincipalName || "",
            userPrincipalName: userData.userPrincipalName || "",
            displayName: userData.displayName || "",
            givenName: userData.givenName || "",
            surname: userData.surname || "",
            jobTitle: userData.jobTitle || "",
            department: userData.department || "",
            officeLocation: userData.officeLocation || "",
            mobilePhone: userData.mobilePhone || "",
            businessPhones: userData.businessPhones || [],
            userType: userData.userType || "",
            accountEnabled: userData.accountEnabled || false,
            mail: userData.mail || "",
          };
        } catch (error: any) {
          log(`Error fetching user details for ${userId}:`, error);
          return {
            userId,
            aadUserId: userId,
            error: error.message || "Failed to fetch user details",
          };
        }
      });

      const userDetails = await Promise.all(userDetailsPromises);

      log(`Fetched details for ${userDetails.length} users`);
      console.log(`Total users: ${userDetails.length}`, userDetails);

      res.json({
        success: true,
        message: `Received ${userIds.length} installed user IDs and fetched their details`,
        userCount: userDetails.length,
        userDetails,
      });
    } catch (error: any) {
      log("Error processing installed user IDs:", error);
      res.status(500).json({
        error: error.message || "Failed to process installed user IDs",
      });
    }
  },
);

// POST /areyousafetabhandler/saveInstalledUsersToDB/
express.post(
  "/areyousafetabhandler/saveInstalledUsersToDB/",
  async (req, res) => {
    try {
      const { users, tenantId, teamId } = req.body;
      if (!users || !Array.isArray(users)) {
        return res.status(400).json({ error: "users (array) is required" });
      }
      if (!tenantId) {
        return res.status(400).json({ error: "tenantId is required" });
      }
      if (!teamId) {
        return res.status(400).json({ error: "teamId is required" });
      }
      if (!serviceUrl) {
        return res.status(400).json({ error: "serviceUrl is required" });
      }

      log(
        `Received ${users.length} users to save to database for teamId: ${teamId}`,
      );

      // Forward the request to the main service for database operations
      // Similar to how getAccessToken works - call the separate service
      try {
        const response = await axios.post(
          `${serviceUrl}/areyousafetabhandler/saveInstalledUsersToDB/`,
          {
            users,
            tenantId,
            teamId,
          },
        );

        log(`Successfully saved ${users.length} users to database`);
        res.json({
          success: true,
          message: `Successfully saved ${users.length} users to database`,
          savedCount: users.length,
          data: response.data,
        });
      } catch (error: any) {
        const errorMessage =
          error.response?.data?.error || error.message || "Unknown error";
        log(`Error saving users to database: ${errorMessage}`);
        throw new Error(`Error saving users to database: ${errorMessage}`);
      }
    } catch (error: any) {
      log("Error processing save users request:", error);
      res
        .status(500)
        .json({ error: error.message || "Failed to save users to database" });
    }
  },
);

// POST /areyousafetabhandler/saveTravelAdvisorySelection/
express.post(
  "/areyousafetabhandler/saveTravelAdvisorySelection/",
  async (req, res) => {
    try {
      const { tenantId, userId, countryCodes, type, coords } =
        req.body;
      if (!tenantId) {
        return res.status(400).json({ error: "tenantId is required" });
      }
      if (!userId) {
        return res.status(400).json({ error: "userId is required" });
      }
      if (!Array.isArray(countryCodes)) {
        return res
          .status(400)
          .json({ error: "countryCodes (array) is required" });
      }
      const targetUrl = serviceUrl || process.env.SC_SERVICE_URL || process.env.serviceUrl;
      if (!targetUrl) {
        return res.status(400).json({ error: "serviceUrl is required" });
      }

      log(
        `Forwarding travel advisory selection for tenantId: ${tenantId}, ${countryCodes.length} countries`,
      );

      try {
        const response = await axios.post(
          `${targetUrl}/areyousafetabhandler/saveTravelAdvisorySelection/`,
          {
            tenantId,
            userId,
            countryCodes,
            type: type || "travel",
            coords: coords ?? "",
          },
        );

        log("Travel advisory selection saved successfully");
        res.json(response.data);
      } catch (error: any) {
        const errorMessage =
          error.response?.data?.error || error.message || "Unknown error";
        log(`Error saving travel advisory selection: ${errorMessage}`);
        res.status(error.response?.status || 500).json({
          error: errorMessage,
          ...(error.response?.data &&
            typeof error.response.data === "object" && {
              ...error.response.data,
            }),
        });
      }
    } catch (error: any) {
      log("Error processing save travel advisory selection:", error);
      res.status(500).json({
        error: error.message || "Failed to save travel advisory selection",
      });
    }
  },
);

// POST /areyousafetabhandler/manageColumns/ - save user's column preferences (shared across all cards)
express.post("/areyousafetabhandler/manageColumns/", async (req, res) => {
  try {
    const { teamId, userId, selectedColumns } = req.body;
    if (!teamId) {
      return res.status(400).json({ error: "teamId is required" });
    }
    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }
    if (!Array.isArray(selectedColumns)) {
      return res
        .status(400)
        .json({ error: "selectedColumns (array) is required" });
    }
    const targetUrl = serviceUrl || process.env.SC_SERVICE_URL || process.env.serviceUrl;
    if (!targetUrl) {
      return res.status(400).json({ error: "serviceUrl is required" });
    }

    log(
      `Forwarding manage columns save for teamId: ${teamId}, userId: ${userId}`,
    );

    try {
      const response = await axios.post(
        `${targetUrl.replace(/\/$/, "")}/areyousafetabhandler/manageColumns/`,
        { teamId, userId, selectedColumns },
      );

      log("Manage columns saved successfully");
      res.json(response.data);
    } catch (error: any) {
      const errorMessage =
        error.response?.data?.error || error.message || "Unknown error";
      log(`Error saving manage columns: ${errorMessage}`);
      res.status(error.response?.status || 500).json({
        error: errorMessage,
        ...(error.response?.data &&
          typeof error.response.data === "object" && {
            ...error.response.data,
          }),
      });
    }
  } catch (error: any) {
    log("Error processing save manage columns:", error);
    res.status(500).json({
      error: error.message || "Failed to save manage columns",
    });
  }
});

// POST /areyousafetabhandler/manageColumns/ - save user's column preferences (shared across all cards)
express.post("/areyousafetabhandler/manageColumns/", async (req, res) => {
  try {
    const { teamId, userId, selectedColumns } = req.body;
    if (!teamId) {
      return res.status(400).json({ error: "teamId is required" });
    }
    if (!userId) {
      return res.status(400).json({ error: "userId is required" });
    }
    if (!Array.isArray(selectedColumns)) {
      return res
        .status(400)
        .json({ error: "selectedColumns (array) is required" });
    }
    const targetUrl = serviceUrl || process.env.SC_SERVICE_URL || process.env.serviceUrl;
    if (!targetUrl) {
      return res.status(400).json({ error: "serviceUrl is required" });
    }

    log(
      `Forwarding manage columns save for teamId: ${teamId}, userId: ${userId}`,
    );

    try {
      const response = await axios.post(
        `${targetUrl.replace(/\/$/, "")}/areyousafetabhandler/manageColumns/`,
        { teamId, userId, selectedColumns },
      );

      log("Manage columns saved successfully");
      res.json(response.data);
    } catch (error: any) {
      const errorMessage =
        error.response?.data?.error || error.message || "Unknown error";
      log(`Error saving manage columns: ${errorMessage}`);
      res.status(error.response?.status || 500).json({
        error: errorMessage,
        ...(error.response?.data &&
          typeof error.response.data === "object" && {
            ...error.response.data,
          }),
      });
    }
  } catch (error: any) {
    log("Error processing save manage columns:", error);
    res.status(500).json({
      error: error.message || "Failed to save manage columns",
    });
  }
});

const ATTACHMENT_MAX_BYTES = 5_990_000;
const ALLOWED_DOCUMENT_MIMES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const ALLOWED_DOCUMENT_EXTENSIONS = [".pdf", ".doc", ".docx"];

const getFileExtension = (name: string): string => {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
};

const isAllowedDocumentUpload = (
  contentType: string,
  originalName: string,
): boolean => {
  const mime = (contentType || "").toLowerCase();
  const extension = getFileExtension(originalName);

  if (mime && ALLOWED_DOCUMENT_MIMES.includes(mime)) return true;
  return ALLOWED_DOCUMENT_EXTENSIONS.includes(extension);
};

// POST /areyousafetabhandler/uploadAttachmentToBlob/
express.post(
  "/areyousafetabhandler/uploadAttachmentToBlob/",
  Express.json({ limit: "10mb" }),
  async (req, res) => {
    try {
      const { fileBase64, contentType, originalName } = req.body;

      if (!fileBase64 || typeof fileBase64 !== "string") {
        return res.status(400).json({ error: "fileBase64 is required" });
      }

      if (!originalName || typeof originalName !== "string") {
        return res.status(400).json({ error: "originalName is required" });
      }

      if (!isAllowedDocumentUpload(contentType || "", originalName)) {
        return res.status(400).json({ error: "Document type not supported" });
      }

      const buffer = Buffer.from(fileBase64, "base64");

      if (buffer.length > ATTACHMENT_MAX_BYTES) {
        return res.status(400).json({ error: "File exceeds maximum size of 5MB" });
      }

      const result = await uploadBufferToBlob({
        buffer,
        contentType: contentType || "application/octet-stream",
        originalName,
      });

      return res.json(result);
    } catch (error: any) {
      console.log("Error uploading attachment to blob:", error);
      return res.status(500).json({
        error: error.message || "Failed to upload attachment",
      });
    }
  },
);

// GET /areyousafetabhandler/getTravelAdvisoryByTeam/ - advisory + selected countries by tenantId only

// ---------------------------------------------------------------------------
// POST /areyousafetabhandler/subscriptionPortalLink/
// Gets a one-time handoff key (60 s, single use) from the subscription portal, so the
// license portal opens without anything identifying in its URL. Server to server:
// PORTAL_HANDOFF_KEY never reaches the browser. The portal itself checks that userId is
// an admin of teamId and looks the tenant up from the team; nothing else is sent.
// ---------------------------------------------------------------------------
const SUBSCRIPTION_PORTAL_URL = (
  process.env.SUBSCRIPTION_PORTAL_URL || "https://subscription.safetycheck.in"
).replace(/\/+$/, "");

// Small per-IP limit so the route can't be used to probe teamId/userId pairs quickly.
const portalLinkHits = new Map<string, { count: number; resetAt: number }>();
const PORTAL_LINK_LIMIT = 10;
const PORTAL_LINK_WINDOW_MS = 60 * 1000;
const portalLinkAllowed = (ip: string): boolean => {
  const now = Date.now();
  if (portalLinkHits.size > 10000) {
    portalLinkHits.forEach((v, k) => {
      if (v.resetAt < now) portalLinkHits.delete(k);
    });
  }
  const entry = portalLinkHits.get(ip);
  if (!entry || entry.resetAt < now) {
    portalLinkHits.set(ip, { count: 1, resetAt: now + PORTAL_LINK_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= PORTAL_LINK_LIMIT;
};

express.post("/areyousafetabhandler/subscriptionPortalLink/", async (req, res) => {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  if (!portalLinkAllowed(ip)) {
    return res.status(429).json({ success: false, error: "too_many_requests" });
  }
  const teamId = typeof req.body?.teamId === "string" ? req.body.teamId.trim() : "";
  const userId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
  if (!teamId || !userId || teamId.length > 500 || userId.length > 100) {
    return res.status(400).json({ success: false, error: "missing_params" });
  }
  const handoffKey = process.env.PORTAL_HANDOFF_KEY;
  if (!handoffKey) {
    console.error("subscriptionPortalLink: PORTAL_HANDOFF_KEY is not configured");
    return res.status(500).json({ success: false, error: "not_configured" });
  }
  try {
    const response = await axios.post(
      `${SUBSCRIPTION_PORTAL_URL}/api/session/handoff-context`,
      { teamId, userId },
      { headers: { "x-handoff-key": handoffKey }, timeout: 15000 },
    );
    const code = response.data?.code;
    if (typeof code !== "string" || !code) {
      return res.status(502).json({ success: false, error: "portal_error" });
    }
    return res.json({
      success: true,
      url: `${SUBSCRIPTION_PORTAL_URL}/?code=${encodeURIComponent(code)}`,
    });
  } catch (error: any) {
    const status = error?.response?.status;
    if (status === 403) {
      return res.status(403).json({ success: false, error: "not_admin" });
    }
    console.error("subscriptionPortalLink failed:", status || error?.message);
    return res.status(502).json({ success: false, error: "portal_error" });
  }
});

// Set default web page
express.use(
  "/",
  Express.static(path.join(__dirname, "web/"), {
    index: "index.html",
  }),
);

// Set the port
express.set("port", port);

// Start the webserver
express.listen(port, () => {
  log(`Server running on ${port}`);
});
