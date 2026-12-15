import { getSession, clearSession } from "./portalSession";

// Same-origin API served by server/ in this repo. Override for local setups
// where the API runs somewhere else, e.g. REACT_APP_API_BASE=http://localhost:3001
const apiBase = process.env.REACT_APP_API_BASE || "";

/** Full-page navigation that starts "Sign in with Microsoft". */
export const SIGN_IN_URL = `${apiBase}/api/auth/login`;

// Listeners are told when the session is gone (401), so the page can show sign-in.
const signedOutListeners = new Set();
export function onSignedOut(listener) {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

async function readApiResponse(response) {
  let body = null;
  try {
    body = await response.json();
  } catch (e) {
    body = null;
  }
  if (!response.ok) {
    const error = new Error(
      (body && body.error) || "Something went wrong. Please try again."
    );
    error.status = response.status;
    error.code = body && body.code;
    error.details = body && body.details;
    throw error;
  }
  return body;
}

async function apiFetch(path, { method = "GET", body } = {}) {
  const session = getSession();
  const headers = { Accept: "application/json" };
  if (session) headers.Authorization = `Bearer ${session.sessionToken}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) {
    clearSession();
    signedOutListeners.forEach((listener) => listener());
  }
  return readApiResponse(response);
}

/** Trades a one-time handoff key (?code=) for a portal session. */
export async function exchangeHandoffCode(code) {
  const response = await fetch(`${apiBase}/api/session/exchange`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  return readApiResponse(response);
}

/**
 * The signed-in organization's view: subscription details, distinct users across
 * all of its teams and license counts. The tenant comes from the session.
 */
export async function getTenantLicenses() {
  return apiFetch("/api/me/licenses");
}

/**
 * Assign / remove licenses. Only the users whose license changed need to be sent.
 * Resolves with the refreshed data.
 */
export async function updateTenantLicenses(changedUsers) {
  return apiFetch("/api/me/licenses", {
    method: "POST",
    body: {
      userList: changedUsers.map((user) => ({
        aadObjectId: user.aadObjectId,
        hasLicense: !!user.hasLicense,
      })),
    },
  });
}

/** Cancels the subscription. Needs a session from Microsoft sign-in. */
export async function cancelTenantSubscription() {
  return apiFetch("/api/me/cancel", { method: "POST" });
}

/**
 * Landing page opened from the marketplace: the server resolves the one-time token,
 * activates and saves the subscription. Resolves with
 * { status: "activated" | "expired" | "unsubscribed" } and nothing else.
 */
export async function activateFromMarketplace(marketplaceToken) {
  const response = await fetch(`${apiBase}/api/marketplace/activate`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ marketplaceToken }),
  });
  return readApiResponse(response);
}
