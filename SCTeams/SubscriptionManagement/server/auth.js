/**
 * Request authentication for the portal API.
 *  - verifyMicrosoftIdToken: checks an Entra id_token from the sign-in flow against Microsoft's keys
 *  - requireSession: every /api/me route; the tenant comes from the session only
 *  - requireVerified: actions that need a Microsoft sign-in (cancel subscription)
 *  - handoffKeyMatches: the shared PORTAL_HANDOFF_KEY sent by the Safety Check tab server
 */
const crypto = require("crypto");
const { createRemoteJWKSet, jwtVerify } = require("jose");
const { auth } = require("./config");
const { verifySession } = require("./session");

const microsoftKeys = createRemoteJWKSet(
  new URL("https://login.microsoftonline.com/common/discovery/v2.0/keys")
);

/** Returns { tenantId, oid, email, name } from a verified id_token, or throws. */
const verifyMicrosoftIdToken = async (idToken, expectedNonce) => {
  const { payload } = await jwtVerify(idToken, microsoftKeys, {
    audience: auth.clientId,
    algorithms: ["RS256"],
    clockTolerance: 60,
  });
  const tid = typeof payload.tid === "string" ? payload.tid : "";
  if (!tid || !payload.oid) throw new Error("id_token has no tid/oid.");
  // Multi-tenant app: the issuer must be the tenant the token claims to be from.
  if (payload.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) {
    throw new Error("id_token issuer does not match its tenant.");
  }
  if (!expectedNonce || payload.nonce !== expectedNonce) {
    throw new Error("id_token nonce mismatch.");
  }
  return {
    tenantId: tid,
    oid: String(payload.oid),
    email: String(payload.email || payload.preferred_username || ""),
    name: String(payload.name || ""),
  };
};

const bearerToken = (req) => {
  const header = req.headers.authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : "";
};

const requireSession = async (req, res, next) => {
  const token = bearerToken(req);
  if (!token) {
    return res.status(401).json({ error: "Please sign in.", code: "signin_required" });
  }
  try {
    req.user = await verifySession(token);
    next();
  } catch (err) {
    res.status(401).json({ error: "Your session has expired. Please sign in again.", code: "signin_required" });
  }
};

const requireVerified = (req, res, next) => {
  if (req.user?.verified) return next();
  res.status(403).json({
    error: "Please confirm with Microsoft sign-in to do this.",
    code: "verification_required",
  });
};

/** Constant-time comparison of the x-handoff-key header with PORTAL_HANDOFF_KEY. */
const handoffKeyMatches = (given) => {
  if (!auth.handoffKey || typeof given !== "string" || !given) return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(auth.handoffKey).digest();
  return crypto.timingSafeEqual(a, b);
};

module.exports = { verifyMicrosoftIdToken, requireSession, requireVerified, handoffKeyMatches };
