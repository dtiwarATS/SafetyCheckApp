# Azure backend: FCM checklist (Option 1)

The app keeps **baseUrl** as `https://api-teams.safetycheck.in`. To support push notifications, add the following to your **Azure** backend.

## 1. Endpoint: store FCM token

- **Path**: `POST /areyousafetabhandler/registerFcmToken` (same host as baseUrl).
- **Body** (JSON): `{ "userId": "...", "fcmToken": "...", "platform": "android" }`.
- **Action**: Save to a table (e.g. `UserFcmTokens`: `user_id`, `fcm_token`, `platform`, `updated_at`). Overwrite token for the same `userId` if one device per user.
- **Response**: 200 with `{ "ok": true }` (or any 2xx).

Reference: [backend/server.js](../backend/server.js) (registerFcmToken handler) and [backend/store.js](../backend/store.js).

## 2. Firebase Admin SDK: send notification

- **Service account key**: Firebase Console → Project settings → Service accounts → Generate new private key. Store the JSON in Azure (e.g. Key Vault or app settings).
- **In your backend**: Install `firebase-admin`, initialize with that JSON at startup, then when you need to send a notification:
  - Look up `fcm_token` for the target `userId` from your table.
  - Call `admin.messaging().send({ token: fcm_token, notification: { title, body }, data: { ... }, android: { priority: 'high' } })`.

Reference: [backend/fcm.js](../backend/fcm.js) (`initFirebase`, `sendPushNotification`).

## 3. When to send

Call the send logic whenever a user should get a push (e.g. new SOS request, someone responded to their request). Use the stored token for that user’s `userId`.

---

## 4. Mobile app config (if Azure uses path prefix)

If your Azure API exposes FCM routes under a path prefix (e.g. `/api`), set in [src/config/sosConfig.js](../src/config/sosConfig.js):

```js
sendNotificationPathPrefix: '/api',
```

If routes are at the root, omit or leave undefined.

---

## 5. Troubleshooting: admins not getting notifications

1. **Empty adminlist fallback**: If `getEmergencyContactUsers` returns empty, the app uses `sent_to_ids` from the `requestAssistance` (Step 1) response. Those IDs may be in Teams format (`29:1xxx`). The Azure backend must look up FCM tokens by that ID format, or store tokens keyed by Teams ID when admins register.

2. **Admins must register tokens**: Each admin must open the app, log in, and grant notification permission. Only then is their FCM token stored. Without this, the backend has no token to send to.

3. **Verify `userId` match**: `sendNotification` looks up tokens by admin ID. Token registration uses the logged-in user's ID. These must match (same format: AAD Object ID or Teams ID).

4. **Run logcat when SOS is tapped** (requester device):
   ```bash
   adb logcat -s "ReactNativeJS:*" | grep -E "SOS API|sendNotification"
   ```
   Look for: `adminlist length:` (must be > 0), `POST URL:`, `Response status:` (200 = success, 404 = endpoint missing), `SENT to admin` vs `FAILED for`.

5. **Verify Azure endpoints**: Call `POST .../areyousafetabhandler/registerFcmToken` and `POST .../areyousafetabhandler/sendNotification` directly (Postman/curl) to confirm they exist and respond.

---

No other changes are required in the mobile app or **baseUrl** in [src/config/sosConfig.js](../src/config/sosConfig.js).
