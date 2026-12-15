# REST Desktop Contracts

Contracts required by the SOS Desktop Agent. These extend the existing BotandAPI (`/areyousafetabhandler/*`) without redesigning the platform.

**Status:** Documented in BC01. Implemented in BC02 (pairing) and BC09/BC10 (dashboard + incident delivery).

---

## Base URL

| Environment | URL |
|-------------|-----|
| Production | `https://prodareyousafeteamsapi.azurewebsites.net` |
| Staging | `https://stagingareyousafeteam.azurewebsites.net` |
| Local | `http://localhost:3978` |

---

## Pair Device

Reuse dashboard code generation:

### `POST /areyousafetabhandler/generate-login-code`

**Exists today.** Called from Teams Tab for mobile; reused for desktop.

**Request:**
```json
{ "userId": "<AAD object id>" }
```

**Response:**
```json
{
  "success": true,
  "userId": "...",
  "code": "123456",
  "expiresInSeconds": 300,
  "expiresAtUtc": "2026-07-10T12:00:00.000Z"
}
```

---

## Verify Desktop Pairing (NEW — BC02)

### `POST /areyousafetabhandler/verify-desktop-pairing-code`

Desktop-specific pairing. Does **not** require FCM token.

**Request:**
```json
{
  "code": "123456",
  "deviceMetadata": {
    "machineName": "WORKSTATION-01",
    "osVersion": "Windows 10.0.19045",
    "agentVersion": "0.1.0",
    "currentUser": "DOMAIN\\user",
    "deviceFingerprint": "<stable machine id>"
  }
}
```

**Response (200):**
```json
{
  "success": true,
  "deviceId": "uuid",
  "userAadObjectId": "...",
  "userName": "...",
  "email": "...",
  "tenantId": "...",
  "teamId": "..."
}
```

**Errors:**
- `401` — invalid or expired code
- `400` — missing fields

---

## Unpair Device (NEW — BC02)

### `POST /areyousafetabhandler/unpair-desktop-device`

**Request:**
```json
{
  "deviceId": "uuid",
  "userAadObjectId": "..."
}
```

**Response:**
```json
{ "success": true }
```

---

## List Devices (NEW — BC09)

### `GET /areyousafetabhandler/desktop-devices`

**Query:** `tenantId`, `teamId`, `userAadObjId` (admin)

**Response:**
```json
{
  "devices": [
    {
      "deviceId": "uuid",
      "userAadObjectId": "...",
      "machineName": "WORKSTATION-01",
      "osVersion": "Windows 10",
      "agentVersion": "0.1.0",
      "currentUser": "DOMAIN\\user",
      "status": "online",
      "lastSeenAt": "2026-07-10T12:00:00.000Z",
      "restartRequired": false,
      "updateAvailable": false
    }
  ]
}
```

---

## Database Table (NEW — BC02)

### `desktop_agent_devices` (MSSQL)

| Column | Type | Notes |
|--------|------|-------|
| `device_id` | UNIQUEIDENTIFIER PK | Issued at pairing |
| `user_aadobject_id` | NVARCHAR(256) | |
| `tenant_id` | NVARCHAR(64) | |
| `team_id` | NVARCHAR(256) | |
| `machine_name` | NVARCHAR(128) | |
| `os_version` | NVARCHAR(64) | |
| `agent_version` | NVARCHAR(32) | |
| `[current_user]` | NVARCHAR(128) | Windows logged-in user |
| `device_fingerprint` | NVARCHAR(256) | |
| `paired_at` | DATETIME2 | UTC |
| `last_seen_at` | DATETIME2 | UTC |
| `revoked_at` | DATETIME2 NULL | |
| `socket_id` | NVARCHAR(128) NULL | |
| `status` | NVARCHAR(16) | online / offline / sleeping |

---

## Future Endpoints (post-MVP)

| Endpoint | Purpose |
|----------|---------|
| `GET /areyousafetabhandler/desktop-device-health` | Health metrics |
| `GET /areyousafetabhandler/desktop-device-logs` | Remote log retrieval |
| `POST /areyousafetabhandler/send-desktop-command` | Single device command |
| `POST /areyousafetabhandler/broadcast-desktop-command` | Group broadcast |
| `POST /areyousafetabhandler/restart-desktop-device` | Remote restart signal |
| `POST /areyousafetabhandler/revoke-desktop-device` | Admin revocation |
