/**
 * Portal sessions and one-time handoff keys.
 *
 * Every way into the portal ends the same way: the server creates a handoff key
 * (32 random bytes, valid 60 s, single use) only after it has verified who the user is,
 * and the browser trades that key for a session at POST /api/session/exchange.
 *  - Teams tab: the tab server proves itself with PORTAL_HANDOFF_KEY (src "tab", verified false)
 *  - Microsoft sign-in: id_token checked against Microsoft's keys (src "microsoft", verified true)
 *
 * A session is a short-lived HS256 JWT signed with SESSION_SECRET, sent as a Bearer token.
 * The tenant always comes from the session, never from the URL or the request body.
 */
const crypto = require("crypto");
const { SignJWT, jwtVerify } = require("jose");
const { sql, getPool } = require("./db");
const { auth } = require("./config");

const ISSUER = "sc-subscription-portal";
const AUDIENCE = "sc-portal-session";
const sessionKey = () => new TextEncoder().encode(auth.sessionSecret);

const hashCode = (code) => crypto.createHash("sha256").update(String(code)).digest("hex");

/**
 * @param {{tenantId:string, oid:string, email?:string, name?:string, src:string, verified:boolean}} user
 */
const issueSession = async (user) => {
  const exp = Math.floor(Date.now() / 1000) + auth.sessionTtlSeconds;
  const token = await new SignJWT({
    tid: user.tenantId,
    oid: user.oid,
    email: (user.email || "").toLowerCase(),
    name: user.name || "",
    src: user.src,
    ver: user.verified === true,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(sessionKey());
  return { sessionToken: token, expiresAt: new Date(exp * 1000).toISOString() };
};

const verifySession = async (token) => {
  const { payload } = await jwtVerify(token, sessionKey(), {
    issuer: ISSUER,
    audience: AUDIENCE,
    algorithms: ["HS256"],
  });
  if (!payload.tid || !payload.oid) throw new Error("Session is missing tid/oid.");
  return {
    tenantId: payload.tid,
    oid: payload.oid,
    email: payload.email || "",
    name: payload.name || "",
    src: payload.src || "",
    verified: payload.ver === true,
  };
};

/** Stores only the hash of the key, with its payload. Returns the key itself. */
const createHandoff = async (payload) => {
  const code = crypto.randomBytes(32).toString("base64url");
  const pool = await getPool();
  // Housekeeping: drop keys that expired more than a day ago.
  await pool
    .request()
    .query("DELETE FROM dbo.SC_PORTAL_HANDOFF WHERE EXPIRES_ON < DATEADD(DAY, -1, SYSUTCDATETIME())");
  await pool
    .request()
    .input("hash", sql.Char(64), hashCode(code))
    .input("payload", sql.NVarChar(2000), JSON.stringify(payload))
    .input("ttl", sql.Int, auth.handoffTtlSeconds).query(`
      INSERT INTO dbo.SC_PORTAL_HANDOFF (CODE_HASH, PAYLOAD, EXPIRES_ON)
      VALUES (@hash, @payload, DATEADD(SECOND, @ttl, SYSUTCDATETIME()))
    `);
  return code;
};

/** Marks the key used and returns its payload, or null if unknown, used or expired. Atomic. */
const consumeHandoff = async (code) => {
  const pool = await getPool();
  const result = await pool.request().input("hash", sql.Char(64), hashCode(code)).query(`
    UPDATE dbo.SC_PORTAL_HANDOFF
    SET USED_ON = SYSUTCDATETIME()
    OUTPUT inserted.PAYLOAD
    WHERE CODE_HASH = @hash AND USED_ON IS NULL AND EXPIRES_ON > SYSUTCDATETIME()
  `);
  const row = result.recordset[0];
  if (!row) return null;
  try {
    return JSON.parse(row.PAYLOAD);
  } catch (err) {
    return null;
  }
};

module.exports = { issueSession, verifySession, createHandoff, consumeHandoff };
