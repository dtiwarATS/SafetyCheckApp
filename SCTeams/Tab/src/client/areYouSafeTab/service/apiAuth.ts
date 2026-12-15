/**
 * User sign-in for the tab (no Teams manifest change needed).
 *
 * Teams SSO (authentication.getAuthToken, needs manifest webApplicationInfo) is tried first and
 * is silent. If it is not available, the user signs in with Microsoft in a Teams popup
 * (authentication.authenticate -> /areYouSafeTab/auth-start.html -> Microsoft ->
 * /areYouSafeTab/auth-end.html). The popup returns an Entra ID token, cached in this
 * browser until it expires; later loads are silent. Every call to this tab's own server
 * (/sc-api/..., /areyousafetabhandler/...) then carries "Authorization: Bearer <token>",
 * which the server verifies (server.ts, SC_API_AUTH=log|enforce).
 *
 * Azure (app registration of SC_CLIENT_ID): Authentication > Web redirect URI
 * https://<tab host>/areYouSafeTab/auth-end.html, and "ID tokens" enabled.
 */
import axios from "axios";
import { app, authentication } from "@microsoft/teams-js";
import { tabConfig } from "../tabConfig";

const TOKEN_KEY = "sc_auth_id_token";
const STATE_KEY = "sc_auth_state";
const NONCE_KEY = "sc_auth_nonce";
const EXPIRY_SKEW_S = 120;

type Claims = { exp?: number; oid?: string; tid?: string; nonce?: string };

const decodeClaims = (token: string | null): Claims | null => {
  try {
    const part = (token || "").split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decodeURIComponent(escape(json)));
  } catch {
    return null;
  }
};

const isValid = (token: string | null): boolean => {
  const exp = decodeClaims(token)?.exp;
  return !!exp && exp - EXPIRY_SKEW_S > Date.now() / 1000;
};

const readToken = (): string | null => {
  try {
    const t = localStorage.getItem(TOKEN_KEY);
    return isValid(t) ? t : null;
  } catch {
    return null;
  }
};

/** A valid cached token, or null (no popup). */
export const getCachedToken = (): string | null => readToken();

const inTeams = (): boolean => {
  try {
    return app.isInitialized();
  } catch {
    return false;
  }
};

// Tenant from the Teams context, sent as x-sc-tenant. For a tenant the server exempts from
// sign-in (SC_AUTH_EXEMPT_TENANTS), calls go without a token and no popup is shown.
let tenantHint = "";
let tenantExempt = false;

/** Asks the server whether this tenant must sign in. Errors count as "required". */
export const checkSignInRequired = async (tid: string): Promise<boolean> => {
  tenantHint = tid || "";
  try {
    const res = await fetch(`/sc-auth/required?tid=${encodeURIComponent(tenantHint)}`);
    const body = await res.json();
    tenantExempt = res.ok && body?.required === false;
  } catch {
    tenantExempt = false;
  }
  return !tenantExempt;
};

let signingIn: Promise<string> | null = null;

/**
 * Opens the Microsoft sign-in popup (inside Teams). Call it from a click the first time:
 * browsers may block a popup that no click opened.
 */
export const signIn = async (): Promise<string> => {
  const cached = readToken();
  if (cached) return cached;
  if (signingIn) return signingIn;
  signingIn = (async () => {
    if (!inTeams()) await app.initialize();
    // 1) Teams SSO: silent, no popup. Works once the manifest has webApplicationInfo
    //    (and the tenant has consented); until then it fails and we use the popup.
    let token: string | null = null;
    try {
      const sso = await authentication.getAuthToken();
      if (isValid(sso)) token = sso;
    } catch (err) {
      console.warn("[auth] Teams SSO unavailable; using the sign-in popup", err);
    }
    // 2) Fallback: Microsoft sign-in popup.
    if (!token) {
      const ctx = await app.getContext();
      const params = new URLSearchParams({
        tid: ctx.user?.tenant?.id || "",
        loginHint: ctx.user?.loginHint || "",
      });
      token = await authentication.authenticate({
        url: `${window.location.origin}/areYouSafeTab/auth-start.html?${params}`,
        width: 600,
        height: 535,
      });
    }
    if (!isValid(token)) throw new Error("Sign-in returned no valid token");
    // Swap the 1-hour Microsoft token for this server's 30-day session token, so the user
    // is not asked again for 30 days. If sessions are not configured, keep the ID token.
    let stored = token;
    try {
      const res = await fetch("/sc-auth/session", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const body = await res.json();
        if (isValid(body?.sessionToken)) stored = body.sessionToken;
      }
    } catch (err) {
      console.warn("[auth] session exchange failed; using the Microsoft token", err);
    }
    localStorage.setItem(TOKEN_KEY, stored);
    return stored;
  })();
  try {
    return await signingIn;
  } finally {
    signingIn = null;
  }
};

/** Token for an API call: cached, or a renewal popup when it expired (Teams only). */
const tokenForRequest = async (): Promise<string | null> => {
  const cached = readToken();
  if (cached || tenantExempt || tabConfig.isDevEnv || !inTeams()) return cached;
  try {
    return await signIn();
  } catch (err) {
    console.warn("[auth] could not renew sign-in", err);
    return null;
  }
};

/** Only our own server's routes get the token (never third-party URLs). */
const isOwnServer = (url: string): boolean => {
  try {
    const u = new URL(url, window.location.origin);
    return (
      u.origin === window.location.origin &&
      (u.pathname.startsWith("/sc-api/") || u.pathname.startsWith("/areyousafetabhandler/"))
    );
  } catch {
    return false;
  }
};

let installed = false;
/** Adds the Bearer token to axios and fetch calls to this tab's server. Call once. */
export const installAuthHeaders = (): void => {
  if (installed) return;
  installed = true;

  axios.interceptors.request.use(async (config) => {
    const url = `${config.baseURL || ""}${config.url || ""}`;
    if (isOwnServer(url)) {
      const token = await tokenForRequest();
      config.headers = config.headers || {};
      if (token) (config.headers as any).Authorization = `Bearer ${token}`;
      if (tenantHint) (config.headers as any)["x-sc-tenant"] = tenantHint;
    }
    return config;
  });

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!isOwnServer(url)) return nativeFetch(input, init);
    const token = await tokenForRequest();
    if (!token && !tenantHint) return nativeFetch(input, init);
    const headers = new Headers(
      init?.headers || (input instanceof Request ? input.headers : undefined),
    );
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (tenantHint) headers.set("x-sc-tenant", tenantHint);
    return nativeFetch(input, { ...init, headers });
  };
};

const randomString = (): string => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

/** auth-start.html: redirect the popup to Microsoft sign-in. */
export const authStart = async (): Promise<void> => {
  try {
    await app.initialize();
  } catch {
    /* the popup still works without Teams context */
  }
  const q = new URLSearchParams(window.location.search);
  const state = randomString();
  const nonce = randomString();
  localStorage.setItem(STATE_KEY, state);
  localStorage.setItem(NONCE_KEY, nonce);
  const tenant = q.get("tid") || "organizations";
  const params = new URLSearchParams({
    client_id: tabConfig.client_id,
    response_type: "id_token",
    response_mode: "fragment",
    redirect_uri: `${window.location.origin}/areYouSafeTab/auth-end.html`,
    scope: "openid profile",
    state,
    nonce,
  });
  if (q.get("loginHint")) params.set("login_hint", q.get("loginHint") as string);
  window.location.assign(
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize?${params}`,
  );
};

/** auth-end.html: hand the ID token back to the tab (or the error). */
export const authEnd = async (): Promise<void> => {
  await app.initialize();
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const expectedState = localStorage.getItem(STATE_KEY);
  const expectedNonce = localStorage.getItem(NONCE_KEY);
  localStorage.removeItem(STATE_KEY);
  localStorage.removeItem(NONCE_KEY);
  const token = h.get("id_token");
  if (h.get("error")) {
    authentication.notifyFailure(h.get("error_description") || (h.get("error") as string));
  } else if (!token || h.get("state") !== expectedState) {
    authentication.notifyFailure("Sign-in failed (state mismatch). Please try again.");
  } else if (decodeClaims(token)?.nonce !== expectedNonce) {
    authentication.notifyFailure("Sign-in failed (nonce mismatch). Please try again.");
  } else {
    authentication.notifySuccess(token);
  }
};
