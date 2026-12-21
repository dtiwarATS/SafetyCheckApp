/**
 * Twilio SIP calls through the customer's SBC (Cisco desk phones + IP Speakers).
 *
 *   to:   sip:<number or extension>@<sbc>;transport=tls
 *   auth: optional SBC username / password (SIP digest)
 *
 * Verify ("No phone will ring") calls a user that doesn't exist, sip:safetycheck-verify@<sbc>.
 * The SBC's SIP answer arrives in Twilio's status callback (SipResponseCode) at
 * POST /devices/sip-probe (devices/publicRoutes.js): 404/480/484/486/603 = reachable,
 * 401/407 = credentials rejected, 403 = refused, no answer = unreachable.
 *
 * Every call placed counts toward dbo.vw_LegacyInstallation.SENT_VOICE_CALL_COUNT.
 */
const { trimSlash } = require("./http");

let client = null;
const twilio = () => {
  if (client) return client;
  const sid = process.env.TWILIO_ACCOUNT_ID;
  const token = process.env.TWILIO_ACCOUNT_AUTH_TOKEN;
  if (!sid || !token) throw new Error("Twilio is not configured (TWILIO_ACCOUNT_ID / TWILIO_ACCOUNT_AUTH_TOKEN).");
  client = require("twilio")(sid, token);
  return client;
};

const FROM = () => process.env.TWILIO_VOICE_FROM || "+18023277232";
const apiBase = () => trimSlash(process.env.serviceUrl || "");

const escapeXml = (v) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Public URL of the generated alert tone (served by devices/publicRoutes.js). */
const toneUrl = () => apiBase() + "/devices/alert-tone.wav";

/** Two-tone alert, 8 kHz mono 16-bit PCM WAV (~2 s). Built once, served from memory. */
let toneWav = null;
const alertToneWav = () => {
  if (toneWav) return toneWav;
  const rate = 8000;
  const n = rate * 2;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const freq = Math.floor(t * 4) % 2 === 0 ? 960 : 770; // alternate every 250 ms
    const env = Math.min(1, (n - i) / 400, i / 400);
    data.writeInt16LE(Math.round(Math.sin(2 * Math.PI * freq * t) * 0.6 * env * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  toneWav = Buffer.concat([h, data]);
  return toneWav;
};

/** Speakers: tone, then the message twice. */
const announcementTwiml = (spoken, repeat = 2) => {
  const parts = ["<Response>", '<Pause length="1"/>', `<Play>${escapeXml(toneUrl())}</Play>`];
  for (let i = 0; i < repeat; i++) {
    parts.push(`<Say voice="alice">${escapeXml(spoken)}</Say>`);
    if (i < repeat - 1) parts.push('<Pause length="1"/>');
  }
  parts.push("</Response>");
  return parts.join("");
};

const RECEIVER = () =>
  trimSlash(process.env.VOICE_RECEIVER_BASE_URL || "https://safetycheckreceiverapi.azurewebsites.net");

/**
 * Safety Check prompt ("press 1 safe / 2 help"), shared with bot.sendSafetyCheckMsgViaVoice so
 * desk-phone answers are recorded by the same receiver as phone calls.
 */
const safetyCheckTwiml = ({ incId, runAt, userId, createdByName, title }) => {
  const q = `incidentId=${incId}&amp;runAt=${encodeURIComponent(runAt)}&amp;userId=${encodeURIComponent(userId)}`;
  return `
<Response>
  <Gather numDigits="1" timeout="8" action="${RECEIVER()}/voicecall?${q}" method="POST">
    <Say voice="alice">
      Hello, this is a safety check from ${escapeXml(createdByName)}.
      We think you may be affected by "${escapeXml(title)}".
      Press 1 if you are safe. Press 2 if you need help.
    </Say>
  </Gather>
  <Say>No input received. Goodbye.</Say>
</Response>
`;
};

/** Status callback for a Safety Check call (same receiver + params as phone calls). */
const safetyCheckStatusCallback = ({ incId, runAt, userId }) =>
  `${RECEIVER()}/callstatus?incidentId=${incId}&runAt=${encodeURIComponent(runAt)}&userId=${encodeURIComponent(userId)}`;

const sipUri = (user, sbc) => `sip:${user}@${sbc};transport=tls`;

/** Optional hook set by the dispatcher to count billed calls. */
let onCallPlaced = null;
const setOnCallPlaced = (fn) => {
  onCallPlaced = fn;
};

/**
 * Place one call. cfg = { tenantId, values: { sbc, username }, secrets: { password } }.
 * extra = Twilio params (twiml, statusCallback …).
 */
const place = async (cfg, user, extra) => {
  const p = { to: sipUri(user, cfg.values.sbc), from: FROM(), ...extra };
  if (cfg.values.username) {
    p.sipAuthUsername = cfg.values.username;
    p.sipAuthPassword = cfg.secrets?.password || "";
  }
  const call = await twilio().calls.create(p);
  if (onCallPlaced) Promise.resolve(onCallPlaced(cfg.tenantId)).catch(() => {});
  return call;
};

/* --------------------------------- probe ---------------------------------- */

const PROBE_TTL_MS = 5 * 60 * 1000;
const probes = new Map(); // callSid → { created, code?, status? }

const cleanProbes = () => {
  const now = Date.now();
  for (const [sid, p] of probes) if (now - p.created > PROBE_TTL_MS) probes.delete(sid);
};

/** Start a probe; returns the CallSid to poll with probeResult(). */
const probe = async (cfg) => {
  cleanProbes();
  const call = await place({ ...cfg, tenantId: null }, "safetycheck-verify", {
    twiml: "<Response><Hangup/></Response>",
    timeout: 15,
    statusCallback: apiBase() + "/devices/sip-probe",
    statusCallbackMethod: "POST",
    statusCallbackEvent: ["completed"],
  });
  probes.set(call.sid, { created: Date.now() });
  return call.sid;
};

/**
 * Test call to one extension (Settings "Test" with a test extension): rings that phone / speaker
 * and plays `twiml`. Not billed (tenantId null). Poll with probeResult() like a probe.
 */
const testCall = async (cfg, ext, twiml) => {
  cleanProbes();
  const call = await place({ ...cfg, tenantId: null }, ext, {
    twiml,
    timeout: 30,
    statusCallback: apiBase() + "/devices/sip-probe",
    statusCallbackMethod: "POST",
    statusCallbackEvent: ["answered", "completed"],
  });
  probes.set(call.sid, { created: Date.now(), ext: String(ext) });
  return call.sid;
};

/** Twilio status callback (only CallSids we created are accepted). */
const recordProbe = (body) => {
  const p = probes.get(String(body?.CallSid || ""));
  if (!p) return false;
  const status = String(body.CallStatus || "");
  if (status === "in-progress") {
    // "answered" event of a test call: keep waiting for "completed".
    p.answered = true;
    return true;
  }
  p.code = body.SipResponseCode ? Number(body.SipResponseCode) : null;
  p.status = status;
  return true;
};

const REACHABLE = new Set([200, 404, 480, 484, 486, 487, 600, 603, 604]);

const describe = (code, status, p = {}) => {
  if (p.ext) {
    // Test call to an extension.
    if (p.answered || status === "completed") return { kind: "success", text: `Connected. Test call answered on ${p.ext}.` };
    if (code === 404 || code === 484 || code === 604)
      return { kind: "error", text: `Your phone system answered, but extension ${p.ext} wasn't found.` };
    if (REACHABLE.has(code) || status === "busy" || status === "no-answer")
      return { kind: "success", text: `Connected, but ${p.ext} didn't answer.` };
  }
  if (!p.ext && (REACHABLE.has(code) || status === "completed" || status === "busy"))
    return { kind: "success", text: "Connected. Your phone system answered." };
  if (code === 401 || code === 407)
    return { kind: "error", text: "The phone system rejected the username or password." };
  if (code === 403)
    return { kind: "error", text: "The phone system refused the call. Allow Twilio's SIP signalling addresses on your SBC." };
  return { kind: "error", text: "Can't reach the phone system. Check the address and that your SBC accepts calls from Twilio." };
};

/** { status: 'waiting' } or { kind, text, code } */
const probeResult = async (callSid) => {
  const p = probes.get(String(callSid || ""));
  if (!p) return { kind: "error", text: "This check has expired. Select Test again." };
  if (p.status) return { ...describe(p.code, p.status, p), code: p.code };
  // A test call that was answered is a success; no need to wait for the hang-up.
  if (p.ext && p.answered) return describe(null, "in-progress", p);
  // No callback yet: after 40 s fall back to the call's final status (callback may not reach this instance).
  if (Date.now() - p.created > 40000) {
    try {
      const c = await twilio().calls(callSid).fetch();
      if (p.ext && c.status === "in-progress") p.answered = true;
      if (["completed", "busy", "failed", "no-answer", "canceled"].includes(c.status)) {
        p.status = c.status;
        return describe(null, c.status, p);
      }
      if (p.answered) return describe(null, c.status, p);
    } catch (e) {
      /* keep waiting */
    }
    if (Date.now() - p.created > 90000) return describe(null, "failed", p);
  }
  return { status: "waiting" };
};

module.exports = {
  twilio,
  alertToneWav,
  announcementTwiml,
  safetyCheckTwiml,
  safetyCheckStatusCallback,
  place,
  probe,
  testCall,
  recordProbe,
  probeResult,
  setOnCallPlaced,
  escapeXml,
};
