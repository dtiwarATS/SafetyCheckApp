/**
 * Verifies the Microsoft Entra ID token the tab sends as "Authorization: Bearer <token>"
 * (see client service/apiAuth.ts). No extra package: RS256 checked with Node's crypto
 * against Microsoft's published signing keys (JWKS, cached).
 *
 * Checks: signature, audience = SC_CLIENT_ID, issuer = https://login.microsoftonline.com/<tid>/v2.0,
 * expiry / not-before (5 min clock skew). Returns the user's oid / tid, or a reason it failed.
 */
import * as crypto from "crypto";
import axios from "axios";

const JWKS_URL = "https://login.microsoftonline.com/common/discovery/v2.0/keys";
const JWKS_TTL_MS = 12 * 60 * 60 * 1000;
const JWKS_MIN_REFETCH_MS = 5 * 60 * 1000;
const CLOCK_SKEW_S = 300;

type Jwk = { kid: string; kty: string; n: string; e: string };
let jwks: Map<string, crypto.KeyObject> = new Map();
let jwksFetchedAt = 0;

async function loadKeys(force = false): Promise<void> {
  const age = Date.now() - jwksFetchedAt;
  if (!force && jwks.size && age < JWKS_TTL_MS) return;
  if (force && age < JWKS_MIN_REFETCH_MS) return; // unknown kid: refetch at most every 5 min
  const res = await axios.get(JWKS_URL, { timeout: 10000 });
  const next = new Map<string, crypto.KeyObject>();
  for (const k of (res.data?.keys || []) as Jwk[]) {
    if (k.kty !== "RSA" || !k.kid) continue;
    next.set(k.kid, crypto.createPublicKey({ key: { kty: k.kty, n: k.n, e: k.e }, format: "jwk" }));
  }
  if (next.size) {
    jwks = next;
    jwksFetchedAt = Date.now();
  }
}

const b64urlJson = (part: string): any => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

export type VerifyResult =
  | { ok: true; oid: string; tid: string; name?: string; upn?: string }
  | { ok: false; reason: string };

export async function verifyEntraToken(token: string, clientId: string): Promise<VerifyResult> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return { ok: false, reason: "malformed" };
    const header = b64urlJson(parts[0]);
    const claims = b64urlJson(parts[1]);
    if (header.alg !== "RS256" || !header.kid) return { ok: false, reason: "bad_alg" };

    await loadKeys();
    let key = jwks.get(header.kid);
    if (!key) {
      await loadKeys(true);
      key = jwks.get(header.kid);
    }
    if (!key) return { ok: false, reason: "unknown_key" };

    const signedOk = crypto.verify(
      "RSA-SHA256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      key,
      Buffer.from(parts[2], "base64url"),
    );
    if (!signedOk) return { ok: false, reason: "bad_signature" };

    const now = Date.now() / 1000;
    if (typeof claims.exp !== "number" || claims.exp + CLOCK_SKEW_S < now) return { ok: false, reason: "expired" };
    if (typeof claims.nbf === "number" && claims.nbf - CLOCK_SKEW_S > now) return { ok: false, reason: "not_yet_valid" };
    if (!clientId || claims.aud !== clientId) return { ok: false, reason: "wrong_audience" };
    const tid = String(claims.tid || "");
    if (!tid || claims.iss !== `https://login.microsoftonline.com/${tid}/v2.0`) {
      return { ok: false, reason: "wrong_issuer" };
    }
    if (!claims.oid) return { ok: false, reason: "no_oid" };
    return { ok: true, oid: String(claims.oid), tid, name: claims.name, upn: claims.preferred_username };
  } catch (err: any) {
    return { ok: false, reason: `error:${err?.message || err}` };
  }
}

// ---------------------------------------------------------------------------
// Tab session token: issued by this server after one successful Microsoft sign-in, so the
// user is not asked again for SESSION_DAYS. Format "scs.<base64url payload>.<base64url HMAC>",
// signed with SC_SESSION_SECRET (server-only). Changing the secret ends every session.
// ---------------------------------------------------------------------------
const SESSION_PREFIX = "scs";
export const SESSION_DAYS = 30;

const sessionSig = (payload: string, secret: string): string =>
  crypto.createHmac("sha256", secret).update(`${SESSION_PREFIX}.${payload}`).digest("base64url");

export function issueSessionToken(
  user: { oid: string; tid: string; name?: string },
  secret: string,
): { token: string; expiresAt: number } {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + SESSION_DAYS * 24 * 60 * 60;
  const payload = Buffer.from(
    JSON.stringify({ v: 1, oid: user.oid, tid: user.tid, name: user.name || "", iat, exp }),
  ).toString("base64url");
  return { token: `${SESSION_PREFIX}.${payload}.${sessionSig(payload, secret)}`, expiresAt: exp };
}

export const isSessionToken = (token: string): boolean => token.startsWith(`${SESSION_PREFIX}.`);

export function verifySessionToken(token: string, secret: string): VerifyResult {
  try {
    if (!secret) return { ok: false, reason: "no_session_secret" };
    const [prefix, payload, sig] = token.split(".");
    if (prefix !== SESSION_PREFIX || !payload || !sig) return { ok: false, reason: "malformed" };
    const expected = Buffer.from(sessionSig(payload, secret));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
      return { ok: false, reason: "bad_signature" };
    }
    const claims = b64urlJson(payload);
    if (typeof claims.exp !== "number" || claims.exp < Date.now() / 1000) return { ok: false, reason: "expired" };
    if (!claims.oid || !claims.tid) return { ok: false, reason: "malformed" };
    return { ok: true, oid: String(claims.oid), tid: String(claims.tid), name: claims.name };
  } catch (err: any) {
    return { ok: false, reason: `error:${err?.message || err}` };
  }
}
