/**
 * Reference backend: POST /areyousafetabhandler/registerFcmToken to store tokens,
 * and Firebase Admin SDK to send push notifications.
 * Run: npm install && GOOGLE_APPLICATION_CREDENTIALS=path/to/serviceAccountKey.json npm start
 */
const express = require('express');
const { saveToken, getToken, getTokens } = require('./store');
const { sendPushNotificationToTokens, initFirebase } = require('./fcm');
const { sendSosPushToAdmins } = require('./fcmService');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 7071;

initFirebase();

console.log('[server] Using in-memory token store (tokens reset on restart)');

app.post('/areyousafetabhandler/registerFcmToken', async (req, res) => {
  console.log('[registerFcmToken] REQUEST received, body:', JSON.stringify(req.body, null, 2));
  const { userId, fcmToken, platform, basicPhoneInfo, extra } = req.body || {};
  if (!userId || !fcmToken) {
    console.log('[registerFcmToken] REJECTED: userId or fcmToken missing');
    return res.status(400).json({ ok: false, error: 'userId and fcmToken required' });
  }
  const deviceInfo = {};
  if (basicPhoneInfo) {
    deviceInfo.osVersion = basicPhoneInfo.osVersion ?? null;
    const pc = basicPhoneInfo.platformConstants || {};
    deviceInfo.deviceBrand = pc.Brand ?? null;
    deviceInfo.deviceManufacturer = pc.Manufacturer ?? null;
    deviceInfo.deviceModel = pc.Model ?? null;
  }
  if (extra && typeof extra.authStatus === 'number') {
    deviceInfo.authStatus = extra.authStatus;
  }
  console.log('[registerFcmToken] Calling saveToken with:', { userId, fcmToken, platform: platform || 'android', deviceInfo });
  try {
    await saveToken(userId, fcmToken, platform || 'android', deviceInfo);
    console.log('[registerFcmToken] saveToken SUCCESS for userId:', userId);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[registerFcmToken] error:', e?.message);
    res.status(500).json({ ok: false, error: e?.message });
  }
});

app.post('/areyousafetabhandler/sendNotification', async (req, res) => {
  console.log('[sendNotification] REQUEST received, body:', JSON.stringify(req.body));
  const { userId, title, body, data } = req.body || {};
  if (!userId || !title) {
    console.log('[sendNotification] REJECTED: userId or title missing');
    return res.status(400).json({ ok: false, error: 'userId and title required' });
  }
  const tokens = await getTokens(userId);
  const fcmTokens = tokens.map(t => t.fcmToken).filter(Boolean);
  if (fcmTokens.length === 0) {
    console.log('[sendNotification] REJECTED: No FCM tokens for userId:', userId);
    return res.status(404).json({ ok: false, error: 'No FCM token for this userId' });
  }
  console.log('[sendNotification] Found', fcmTokens.length, 'token(s), sending via Firebase...');
  try {
    const { sent, failed } = await sendPushNotificationToTokens(fcmTokens, title, body || '', data || {});
    if (failed.length > 0) {
      console.warn('[sendNotification] Partial failure:', failed.length, 'failed:', failed.map(f => f.error));
    }
    if (sent.length > 0) {
      console.log('[sendNotification] SUCCESS - sent to', sent.length, 'device(s)');
      res.status(200).json({ ok: true, sent: sent.length, failed: failed.length });
    } else {
      res.status(500).json({ ok: false, error: failed[0]?.error || 'All sends failed' });
    }
  } catch (err) {
    console.error('[sendNotification] Firebase error:', err?.message);
    console.error('[sendNotification] Full error:', err);
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/areyousafetabhandler/sendSosPush', async (req, res) => {
  console.log('[sendSosPush] REQUEST received, body:', JSON.stringify(req.body));
  const { admins, user, userAadObjId, requestAssistanceid, baseUrl } = req.body || {};
  if (!admins || !Array.isArray(admins) || admins.length === 0) {
    return res.status(400).json({ ok: false, error: 'admins array required' });
  }
  if (!requestAssistanceid) {
    return res.status(400).json({ ok: false, error: 'requestAssistanceid required' });
  }
  const userObj = user && typeof user === 'object' ? user : { user_name: 'Someone' };
  const requesterAadId = userAadObjId || '';
  const url = baseUrl || '';
  try {
    const { sent } = await sendSosPushToAdmins(admins, userObj, requesterAadId, requestAssistanceid, url);
    console.log('[sendSosPush] SUCCESS - sent to', sent, 'admin device(s)');
    res.status(200).json({ ok: true, sent });
  } catch (err) {
    console.error('[sendSosPush] error:', err?.message);
    res.status(500).json({ ok: false, error: err?.message || 'SOS push failed' });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`FCM backend listening on port ${PORT} (all interfaces)`);
  console.log('POST /areyousafetabhandler/registerFcmToken to register tokens');
  console.log('POST /areyousafetabhandler/sendNotification to send a notification (body: userId, title, body?, data?)');
  console.log('POST /areyousafetabhandler/sendSosPush for SOS push to admins (body: admins, user?, userAadObjId?, requestAssistanceid, baseUrl?)');
});
