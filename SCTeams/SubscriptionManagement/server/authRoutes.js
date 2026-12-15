/**
 * How a browser gets a portal session. Two ways to get a handoff key, one way to use it:
 *
 *  A) Teams tab:  tab server --POST /api/session/handoff-context (x-handoff-key, {teamId, userId})-->
 *                 portal checks the user is an admin of that team, returns a 60 s single-use key;
 *                 the tab opens /?code=<key>.
 *  B) Direct visit: GET /api/auth/login -> Microsoft sign-in -> GET /api/auth/callback
 *                 (code redeemed with APP_CLIENT_SECRET + PKCE, id_token verified, admin check)
 *                 -> redirect to /?code=<key>.
 *  Then:          POST /api/session/exchange {code} -> session (HS256 JWT, Bearer).
 */
const crypto = require("crypto");
const express = require("express");
const rateLimit = require("express-rate-limit");
const { auth } = require("./config");
const { verifyMicrosoftIdToken, handoffKeyMatches } = require("./auth");
const { createHandoff, consumeHandoff, issueSession } = require("./session");
const { getTenantForTeamAdmin, isTenantManager } = require("./accessService");

const router = express.Router();

// "organizations" = work or school accounts only (no personal Microsoft accounts).
const AUTHORITY = "https://login.microsoftonline.com/organizations/oauth2/v2.0";
const SIGNIN_COOKIE = "sc_signin";
const SIGNIN_COOKIE_MAX_AGE_MS = 10 * 60 * 1000;

const limiter = (limit) =>
  rateLimit({
    windowMs: 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please wait a minute and try again." },
  });

const randomToken = () => crypto.randomBytes(32).toString("base64url");
const redirectUri = () => auth.redirectUri || `${auth.baseUrl}/api/auth/callback`;
const sameText = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.length === b.length &&
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

const audit = (event, details) =>
  console.info(`[audit] ${new Date().toISOString()} ${event} ${JSON.stringify(details)}`);

// ---------- B) Microsoft sign-in ----------

router.get("/auth/login", limiter(30), (req, res) => {
  const state = randomToken();
  const nonce = randomToken();
  const verifier = randomToken();
  const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");

  res.cookie(SIGNIN_COOKIE, JSON.stringify({ state, nonce, verifier }), {
    httpOnly: true,
    secure: redirectUri().startsWith("https://"),
    sameSite: "lax", // sent on Microsoft's top-level redirect back to /api/auth/callback
    signed: true,
    maxAge: SIGNIN_COOKIE_MAX_AGE_MS,
    path: "/api/auth",
  });

  const params = new URLSearchParams({
    client_id: auth.clientId,
    response_type: "code",
    response_mode: "query",
    redirect_uri: redirectUri(),
    scope: "openid profile email",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  res.redirect(`${AUTHORITY}/authorize?${params}`);
});

const redeemCode = async (code, verifier) => {
  const response = await fetch(`${AUTHORITY}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: auth.clientId,
      client_secret: auth.clientSecret,
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      code_verifier: verifier,
      scope: "openid profile email",
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.id_token) {
    // error_description is Microsoft's AADSTS text (no secrets), e.g. a wrong client secret.
    throw new Error(
      `Token request failed: ${response.status} ${body.error || ""} ${String(body.error_description || "").split("\r\n")[0]}`
    );
  }
  return body.id_token;
};

router.get("/auth/callback", limiter(30), async (req, res) => {
  let saved = null;
  try {
    saved = JSON.parse(req.signedCookies?.[SIGNIN_COOKIE] || "null");
  } catch (err) {
    saved = null;
  }
  res.clearCookie(SIGNIN_COOKIE, { path: "/api/auth" });

  if (req.query.error) {
    // e.g. the user closed or cancelled the Microsoft sign-in, or the app is misconfigured.
    console.warn(
      `Sign-in callback: Microsoft returned ${req.query.error}: ${String(req.query.error_description || "").slice(0, 300)}`
    );
    return res.redirect("/?error=signin_failed");
  }
  if (!saved || !sameText(String(req.query.state || ""), saved.state) || typeof req.query.code !== "string") {
    const signed = req.signedCookies?.[SIGNIN_COOKIE];
    const reason = saved
      ? "state mismatch"
      : signed === false
        ? "sign-in cookie signature invalid (SESSION_SECRET changed between login and callback?)"
        : req.cookies?.[SIGNIN_COOKIE] !== undefined || signed !== undefined
          ? "sign-in cookie unreadable"
          : `sign-in cookie not sent by the browser (host ${req.headers.host}, cookies: ${Object.keys(req.cookies || {}).concat(Object.keys(req.signedCookies || {})).join(",") || "none"})`;
    console.warn(`Sign-in callback: ${reason}`);
    return res.redirect("/?error=signin_failed");
  }

  try {
    const idToken = await redeemCode(req.query.code, saved.verifier);
    const user = await verifyMicrosoftIdToken(idToken, saved.nonce);
    if (!(await isTenantManager(user.tenantId, user.oid, user.email))) {
      audit("signin.denied", { tid: user.tenantId, oid: user.oid, email: user.email });
      // Display only, so the page can say which account was used; read once and deleted by the page.
      res.cookie("sc_denied_account", user.email.slice(0, 320), {
        secure: redirectUri().startsWith("https://"),
        sameSite: "lax",
        maxAge: 2 * 60 * 1000,
        path: "/",
      });
      return res.redirect("/?error=not_admin");
    }
    const code = await createHandoff({ ...user, src: "microsoft", verified: true });
    audit("signin.ok", { tid: user.tenantId, oid: user.oid, email: user.email });
    res.redirect(`/?code=${encodeURIComponent(code)}`);
  } catch (err) {
    console.error("Sign-in callback failed:", err.message);
    res.redirect("/?error=signin_failed");
  }
});

// ---------- A) Teams tab handoff (server to server, no CORS) ----------

router.post("/session/handoff-context", limiter(20), async (req, res) => {
  if (!handoffKeyMatches(req.headers["x-handoff-key"])) {
    return res.status(401).json({ error: "Unauthorized." });
  }
  const teamId = req.body?.teamId;
  const userId = req.body?.userId;
  if (typeof teamId !== "string" || typeof userId !== "string" || !teamId || !userId) {
    return res.status(400).json({ error: "teamId and userId are required." });
  }
  try {
    const match = await getTenantForTeamAdmin(teamId, userId);
    if (!match) {
      audit("handoff.denied", { teamId: teamId.slice(0, 200), oid: userId.slice(0, 100) });
      return res.status(403).json({
        error: "Only Safety Check admins can manage the subscription.",
        code: "not_admin",
      });
    }
    const code = await createHandoff({
      tenantId: match.tenantId,
      oid: userId.trim(),
      email: match.email,
      name: match.name,
      teamId,
      src: "tab",
      verified: false,
    });
    audit("handoff.issued", { tid: match.tenantId, oid: userId.trim(), teamId });
    res.json({ code, expiresInSeconds: auth.handoffTtlSeconds });
  } catch (err) {
    console.error("handoff-context failed:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// ---------- Key -> session ----------

router.post("/session/exchange", limiter(20), async (req, res) => {
  const code = req.body?.code;
  if (typeof code !== "string" || !code || code.length > 200) {
    return res.status(400).json({ error: "A valid link code is required." });
  }
  try {
    const user = await consumeHandoff(code);
    if (!user || !user.tenantId || !user.oid) {
      return res.status(401).json({
        error: "This link has expired or was already used.",
        code: "link_expired",
      });
    }
    const session = await issueSession(user);
    res.json({
      ...session,
      verified: user.verified === true,
      user: { email: user.email || "", name: user.name || "" },
    });
  } catch (err) {
    console.error("Session exchange failed:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

module.exports = router;
