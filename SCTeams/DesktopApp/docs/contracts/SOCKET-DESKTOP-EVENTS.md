# Socket.IO Desktop Events

Namespace: `/desktop`

**Status:** Documented in BC01. Implemented in BC03 (agent client) and BC10 (server incident push).

---

## Connection

```
wss://<api-host>/desktop
```

Path: `/socket.io` (default Socket.IO path)

**Auth (MVP):** Device registers with `deviceId` issued at pairing. JWT layer can be added later without changing event shapes.

---

## Client → Server

### `register_device`

Sent immediately after connect.

```json
{
  "deviceId": "uuid",
  "machineName": "WORKSTATION-01",
  "agentVersion": "0.1.0",
  "metadata": {
    "osVersion": "Windows 10.0.19045",
    "currentUser": "DOMAIN\\user"
  }
}
```

Server joins socket to room: `device_{deviceId}`

---

### `heartbeat`

Every 30 seconds.

```json
{
  "deviceId": "uuid",
  "timestamp": "2026-07-10T12:00:00.000Z"
}
```

Server updates `last_seen_at` and `status = online`.

---

### `command_ack`

After command display/ack/expiry.

```json
{
  "commandId": "uuid",
  "deviceId": "uuid",
  "status": "displayed",
  "timestamp": "2026-07-10T12:00:00.000Z"
}
```

`status` values: `pending` | `delivered` | `displayed` | `clicked` | `acknowledged` | `expired` | `failed`

---

## Server → Client

### `command`

```json
{
  "protocolVersion": 1,
  "commandId": "uuid",
  "organizationId": "tenant-id",
  "deviceId": "uuid",
  "type": "showPopup",
  "priority": "high",
  "requiresAck": true,
  "expiresAt": "2026-07-10T12:05:00.000Z",
  "payload": {
    "incId": "123",
    "incTitle": "Fire Drill",
    "incGuidance": "Proceed to nearest exit",
    "level": "warning"
  },
  "timestamp": "2026-07-10T12:00:00.000Z"
}
```

### Incident → command mapping (BC10)

| Incident type | Command type | Level |
|---------------|--------------|-------|
| Standard safety check | `showPopup` | `warning` |
| Drill | `showPopup` | `reminder` |
| Critical alert | `showModal` | `critical` |
| Emergency | `showEmergencyOverlay` | `critical` |

---

### `presence_update`

Optional server broadcast to dashboard admins.

```json
{
  "deviceId": "uuid",
  "status": "online",
  "timestamp": "2026-07-10T12:00:00.000Z"
}
```

---

## Reconnection

Agent implements:

- Exponential backoff (1s → 2s → 4s → … max 60s)
- Offline detection after 3 missed heartbeats
- Re-register on reconnect
- Replay queued commands from SQLite (BC07)

---

## Sequence: Incident Delivery

```mermaid
sequenceDiagram
  participant Tab as TeamsTab
  participant API as BotandAPI
  participant Socket as SocketDesktop
  participant Agent as DesktopAgent

  Tab->>API: NewsendSafetyCheckMessage
  API->>API: sendProactiveMessage Teams SMS etc
  API->>Socket: emit command to device room
  Socket->>Agent: command
  Agent->>Agent: CommandRegistry dispatch
  Agent->>Socket: command_ack displayed
```
