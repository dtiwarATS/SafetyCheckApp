# Firebase Cloud Messaging (FCM) Setup

## 1. Replace `google-services.json` (required for Android)

The file `android/app/google-services.json` is a **placeholder**. To enable push notifications:

1. Open [Firebase Console](https://console.firebase.google.com/) and select your project.
2. Go to **Project settings** (gear) → **Your apps**.
3. If you have not added an Android app for this package, click **Add app** → Android. Use package name **`com.safetycheckcompanion`** (must match `applicationId` in `android/app/build.gradle`).
4. Download **google-services.json** and **replace** `android/app/google-services.json` in this project.

If you previously registered **`com.mobileapp`**, add a **new** Android app with **`com.safetycheckcompanion`** and download a fresh `google-services.json` — do not reuse the old package’s config.

Until you replace it with your real Firebase config for `com.safetycheckcompanion`, FCM (token generation and receiving notifications) will not work correctly.

## 2. Backend: storing and sending notifications

### Receiving the token (Azure backend)

The app sends the **FCM token** (and `userId` from `sosConfig`) to:

- **URL**: `POST {baseUrl}/areyousafetabhandler/registerFcmToken` (baseUrl from `src/config/sosConfig.js`)
- **Body**: `{ userId, fcmToken, platform }`

Add an endpoint that accepts this payload and stores it (e.g. in a table like `user_fcm_tokens(user_id, fcm_token, platform, updated_at)`). Replace existing token for the same `userId` if you support one device per user, or append if multiple devices per user.

### Sending a notification (Firebase Admin SDK)

1. In Firebase Console: **Project settings** → **Service accounts** → **Generate new private key**. Save the JSON key securely (e.g. env var, secret manager).
2. In your Node.js backend (e.g. Azure Function or API): install `firebase-admin`, then:

```js
const admin = require('firebase-admin');
admin.initializeApp({ credential: admin.credential.cert(serviceAccountJson) });

async function sendPushNotification(fcmToken, title, body, data = {}) {
  await admin.messaging().send({
    token: fcmToken,
    notification: { title, body },
    data,
    android: { priority: 'high' },
  });
}
```

3. When you need to notify a user (e.g. SOS alert, reminder): look up their stored `fcm_token` and call `sendPushNotification(fcmToken, 'Title', 'Body', { screen: 'Chat', id: '...' })`.

No device number or phone number is required—only the FCM token and (optionally) `userId` to know which token belongs to whom.

### Reference backend in this repo

A **reference backend** is in the [backend/](backend/) folder. It implements the POST endpoint to store tokens and sends notifications via the Firebase Admin SDK. See [backend/README.md](backend/README.md) for:

- **Firebase service account key setup**: Firebase Console → Project settings → Service accounts → Generate new private key; then set `GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_SERVICE_ACCOUNT_JSON`.
- How to run it locally and test with the app.
- How to copy this logic into your Azure backend.
