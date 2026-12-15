# FCM reference backend

This folder is a **reference implementation** of the backend steps from the [Backend FCM plan](../.cursor/plans/backend_fcm_steps_explained_3fa06a92.plan.md): store FCM tokens when the app registers, and send push notifications via the Firebase Admin SDK.

You can run it locally for testing, or copy this logic into your real Azure backend.

## Part 1: Store the token

- **Endpoint**: `POST /areyousafetabhandler/registerFcmToken`
- **Body**: `{ "userId": "...", "fcmToken": "...", "platform": "android" }`
- **Behavior**: Saves the token in memory (see `store.js`). For production, replace with a database table keyed by `userId`.

## Part 2: Send a notification

- **HTTP endpoint**: `POST /areyousafetabhandler/sendNotification` with body `{ "userId": "...", "title": "...", "body": "...", "data": {} }`. Token is looked up from the database.
- **CLI test**: `npm run send` or `node send-notification.js [userId] "Title" "Body"` (requires backend running).

## Firebase service account key (required for sending)

1. Open [Firebase Console](https://console.firebase.google.com/) and select your project (**safetycheckmobileapp**).
2. Go to **Project settings** (gear) → **Service accounts**.
3. Click **Generate new private key** and download the JSON file.
4. Keep this file secret (do not commit it). Use it in one of these ways:

### No env (easiest)

- Save the downloaded JSON as **`backend/serviceAccountKey.json`** (this path is in `.gitignore`, so it will not be committed).
- Then run the server; no environment variables needed.

### With environment variables

- **Option A**: Set env var `GOOGLE_APPLICATION_CREDENTIALS` to the **absolute path** of the JSON file.
- **Option B**: Put the JSON contents in env `FIREBASE_SERVICE_ACCOUNT_JSON` (as string or base64).

## Run locally

**No env:** place `serviceAccountKey.json` in the `backend` folder, then:

```bash
cd backend
npm install
npm start
```

**With env (Windows):** `set GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\your\serviceAccountKey.json` before `npm start`.

Server listens on port 7071 (or `PORT` env). To test:

1. Point the mobile app at this server: in `src/config/sosConfig.js` set `baseUrl` to `http://YOUR_PC_IP:7071` (and ensure the device and PC are on the same network, or use a tunnel).
2. Open the app, allow notifications; the app will POST the token to `/areyousafetabhandler/registerFcmToken`.
3. Send a test notification:  
   `POST http://localhost:7071/areyousafetabhandler/sendNotification`  
   Body: `{ "userId": "0b68ac36-17fb-49f4-bf21-04d10f5f6a75", "title": "Test", "body": "Hello" }`  
   Or run: `node send-notification.js 0b68ac36-17fb-49f4-bf21-04d10f5f6a75 "Test" "Hello"` (after the app has registered that user’s token).

## Deploy to your Azure backend

Copy the behavior into your existing API:

1. Add a **POST** route that accepts `userId`, `fcmToken`, `platform` and stores them in your database (e.g. table `UserFcmTokens`).
2. When you need to send a notification (e.g. on SOS created), load the `fcm_token` for that `userId`, then use the Firebase Admin SDK as in `fcm.js` (`admin.messaging().send({ token, notification: { title, body }, data, android: { priority: 'high' } })`).
3. Store the service account JSON in Azure Key Vault or app settings and initialize the Admin SDK with it at startup.
