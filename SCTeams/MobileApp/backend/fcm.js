/**
 * Firebase Admin SDK: initialize with service account key and send messages.
 * Uses (in order): GOOGLE_APPLICATION_CREDENTIALS env, FIREBASE_SERVICE_ACCOUNT_JSON env,
 * or backend/serviceAccountKey.json file (no env needed).
 */
const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

let initialized = false;

const keyFilePath = path.join(__dirname, 'serviceAccountKey.json');

function fixPrivateKey(json) {
  if (!json.private_key || typeof json.private_key !== 'string') return;
  let pk = json.private_key.replace(/\\n/g, '\n');
  const match = pk.match(/-----BEGIN PRIVATE KEY-----([\s\S]+)-----END PRIVATE KEY-----/);
  if (match) {
    let b64 = match[1].replace(/\s/g, '');
    if (b64.length > 64 && !b64.includes('\n')) {
      pk = '-----BEGIN PRIVATE KEY-----\n' + b64.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----';
    }
  }
  json.private_key = pk;
}

function initFirebase() {
  if (initialized) return;
  try {
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      admin.initializeApp({ credential: admin.credential.applicationDefault() });
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
      let json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      if (Buffer.isBuffer(json)) json = json.toString('utf8');
      try {
        json = JSON.parse(json);
      } catch (_) {
        json = JSON.parse(Buffer.from(json, 'base64').toString('utf8'));
      }
      fixPrivateKey(json);
      admin.initializeApp({ credential: admin.credential.cert(json) });
    } else if (fs.existsSync(keyFilePath)) {
      const json = JSON.parse(fs.readFileSync(keyFilePath, 'utf8'));
      fixPrivateKey(json);
      admin.initializeApp({ credential: admin.credential.cert(json) });
    } else {
      console.warn('[fcm] No credentials: set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON, or place serviceAccountKey.json in the backend folder.');
    }
    initialized = true;
  } catch (e) {
    console.error('[fcm] init error:', e.message);
    console.error('[fcm] Fix: Re-download serviceAccountKey.json from Firebase Console > Project Settings > Service Accounts > Generate new private key');
  }
}

async function sendPushNotification(fcmToken, title, body, data = {}) {
  if (!admin.apps.length) initFirebase();
  await admin.messaging().send({
    token: fcmToken,
    notification: { title, body },
    data: typeof data === 'object' ? Object.fromEntries(
      Object.entries(data).map(([k, v]) => [k, String(v)])
    ) : {},
    android: { priority: 'high' },
  });
}

/**
 * Send push notification to multiple FCM tokens (for multi-device support).
 * Sends to each token; logs failures but does not throw.
 * @param {string[]} tokens - Array of FCM token strings
 * @param {string} title
 * @param {string} body
 * @param {object} data - optional data payload
 * @returns {{ sent: string[], failed: Array<{token: string, error: string}> }}
 */
async function sendPushNotificationToTokens(tokens, title, body, data = {}) {
  if (!admin.apps.length) initFirebase();
  const sent = [];
  const failed = [];
  const dataPayload = typeof data === 'object' ? Object.fromEntries(
    Object.entries(data).map(([k, v]) => [k, String(v)])
  ) : {};
  for (const token of tokens) {
    try {
      await admin.messaging().send({
        token,
        notification: { title, body },
        data: dataPayload,
        android: { priority: 'high' },
      });
      sent.push(token);
    } catch (err) {
      failed.push({ token, error: err?.message || String(err) });
    }
  }
  return { sent, failed };
}

module.exports = { initFirebase, sendPushNotification, sendPushNotificationToTokens };
