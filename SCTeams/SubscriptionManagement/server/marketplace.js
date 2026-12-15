const { getMissingMarketplaceEnv } = require("./config");

const MARKETPLACE_URL = "https://marketplaceapi.microsoft.com/api/saas/subscriptions";
const API_VERSION = "api-version=2018-08-31";
const DEFAULT_RESOURCE = "20e940b3-4c77-4b0b-9a53-9e16a1b010a7";
const REQUEST_TIMEOUT_MS = 30000;

class MarketplaceError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let cachedToken = null; // { value, expiresAt }

const timeoutSignal = () => AbortSignal.timeout(REQUEST_TIMEOUT_MS);

const readJson = async (response) => {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
};

// Azure AD client-credentials token for the marketplace API. Cached until just
// before it expires so each landing page visit does not need a new one.
const getMarketplaceToken = async () => {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60000) {
    return cachedToken.value;
  }
  const missing = getMissingMarketplaceEnv();
  if (missing.length) {
    throw new MarketplaceError(
      `Marketplace is not configured. Missing: ${missing.join(", ")}`
    );
  }
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: process.env.MP_CLIENT_ID,
    client_secret: process.env.MP_CLIENT_SECRET,
    resource: process.env.MP_RESOURCE || DEFAULT_RESOURCE,
  });
  const response = await fetch(
    `https://login.microsoftonline.com/${process.env.MP_TENANT_ID}/oauth2/token`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: timeoutSignal(),
    }
  );
  const data = await readJson(response);
  if (!response.ok || !data?.access_token) {
    throw new MarketplaceError("Could not get a marketplace access token.", {
      status: response.status,
    });
  }
  const expiresInSeconds = parseInt(data.expires_in, 10) || 3000;
  cachedToken = {
    value: data.access_token,
    expiresAt: Date.now() + expiresInSeconds * 1000,
  };
  return cachedToken.value;
};

const marketplaceRequest = async (url, { method = "GET", marketplaceToken, json } = {}) => {
  const accessToken = await getMarketplaceToken();
  const headers = { Authorization: `Bearer ${accessToken}` };
  if (json !== undefined) headers["Content-Type"] = "application/json";
  if (marketplaceToken) headers["x-ms-marketplace-token"] = marketplaceToken;
  const response = await fetch(url, {
    method,
    headers,
    body: json !== undefined ? JSON.stringify(json) : undefined,
    signal: timeoutSignal(),
  });
  return { response, data: await readJson(response) };
};

// Resolves the one-time token from the landing page URL into a subscription.
// Returns { expired: true } when Microsoft says the token is invalid or used.
const resolve = async (marketplaceToken) => {
  const { response, data } = await marketplaceRequest(
    `${MARKETPLACE_URL}/resolve?${API_VERSION}`,
    { method: "POST", marketplaceToken }
  );
  if (data?.code === "InvalidValue") return { expired: true };
  if (!response.ok || !data) {
    throw new MarketplaceError("Could not resolve the marketplace token.", {
      status: response.status,
      code: data?.code,
    });
  }
  return { expired: false, resolved: data };
};

const activate = async (subscriptionId, planId, quantity) => {
  const { response, data } = await marketplaceRequest(
    `${MARKETPLACE_URL}/${encodeURIComponent(subscriptionId)}/activate?${API_VERSION}`,
    { method: "POST", json: { planId, quantity } }
  );
  if (!response.ok) {
    throw new MarketplaceError("Could not activate the subscription.", {
      status: response.status,
      code: data?.code,
    });
  }
};

const getSubscription = async (subscriptionId) => {
  const { response, data } = await marketplaceRequest(
    `${MARKETPLACE_URL}/${encodeURIComponent(subscriptionId)}?${API_VERSION}`
  );
  if (!response.ok || !data) {
    throw new MarketplaceError("Could not read the subscription.", {
      status: response.status,
      code: data?.code,
    });
  }
  return data;
};

const cancel = async (subscriptionId) => {
  const { response, data } = await marketplaceRequest(
    `${MARKETPLACE_URL}/${encodeURIComponent(subscriptionId)}?${API_VERSION}`,
    { method: "DELETE" }
  );
  if (!response.ok) {
    throw new MarketplaceError("Could not cancel the subscription.", {
      status: response.status,
      code: data?.code,
    });
  }
};

// Used by the webhook to confirm that an event really came from Microsoft.
const getOperation = async (subscriptionId, operationId) => {
  const { response, data } = await marketplaceRequest(
    `${MARKETPLACE_URL}/${encodeURIComponent(subscriptionId)}/operations/${encodeURIComponent(operationId)}?${API_VERSION}`
  );
  if (!response.ok || !data) {
    throw new MarketplaceError("Could not read the operation.", {
      status: response.status,
      code: data?.code,
    });
  }
  return data;
};

// Acknowledges an operation (ChangePlan / ChangeQuantity) as "Success" or "Failure".
const updateOperation = async (subscriptionId, operationId, status) => {
  const { response, data } = await marketplaceRequest(
    `${MARKETPLACE_URL}/${encodeURIComponent(subscriptionId)}/operations/${encodeURIComponent(operationId)}?${API_VERSION}`,
    { method: "PATCH", json: { status } }
  );
  if (!response.ok) {
    throw new MarketplaceError("Could not update the operation status.", {
      status: response.status,
      code: data?.code,
    });
  }
};

module.exports = {
  MarketplaceError,
  resolve,
  activate,
  getSubscription,
  cancel,
  getOperation,
  updateOperation,
};
