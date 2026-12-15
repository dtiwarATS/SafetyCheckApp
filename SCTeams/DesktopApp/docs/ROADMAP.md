# SOS Desktop Agent — Build Contract Roadmap

Incremental delivery sequence. Each BC must compile and run before the next begins.

---

## BC01 — Desktop Agent Foundation ✅

**Scope:** Architecture, folder structure, shared types, configuration, base Tauri setup, system tray shell, structured logging, command registry skeleton.

**Deliverable:** Compilable agent with tray menu (Exit, About, Settings, Logs, Open Dashboard).

---

## BC02 — Device Registration

**Scope:**
- Pairing UI (enter 6-digit code)
- `POST verify-desktop-pairing-code` API
- MSSQL `desktop_agent_devices` table
- Local pairing state persistence
- Tray status updates

**Touches:** SOSDesktopApp, BotandAPI

---

## BC03 — Realtime Connection

**Scope:**
- Socket.IO `/desktop` namespace on server
- Client connect, `register_device`, heartbeat
- Exponential backoff reconnect
- Presence / online-offline status

**Touches:** SOSDesktopApp, BotandAPI `socketService.js`

---

## BC04 — Command Framework

**Scope:**
- Wire socket `command` events to `CommandRegistry`
- `command_ack` emission
- Delivery status tracking

**Touches:** SOSDesktopApp

---

## BC05 — Notification Rendering

**Scope:**
- `showToast` — Windows native toast
- `showPopup` — branded popup
- `showModal` — modal dialog
- Incident `showPopup` handler for safety checks

**Touches:** SOSDesktopApp

---

## BC06 — Emergency Overlay & SOS

**Scope:**
- `showEmergencyOverlay` full-screen UI
- Tray Emergency SOS → `sos_request` socket event
- Sound + acknowledgement + countdown

**Touches:** SOSDesktopApp, BotandAPI socket

---

## BC07 — Offline Queue

**Scope:**
- SQLite command queue
- Replay on reconnect
- Deduplication + expiry enforcement

**Touches:** SOSDesktopApp

---

## BC08 — Auto Update & MSI

**Scope:**
- Tauri updater activation
- Silent download + install
- WiX MSI signing pipeline
- Rollback support

**Touches:** SOSDesktopApp, CI/CD

---

## BC09 — Dashboard Device Management

**Scope:**
- Tab: Devices tab (list online/offline)
- Generate desktop pairing code (reuse `generate-login-code`)
- `IntegrationConfigure.channels.desktop` toggle in Settings

**Touches:** Tab, BotandAPI

---

## BC10 — Incident Desktop Delivery

**Scope:**
- `sendSafetyCheckMsgViaDesktop()` in `bot.js`
- Hook in `NewsendSafetyCheckMessageAsync` alongside SMS/email
- Emit `command` to paired devices by `userAadObjId`

**Touches:** BotandAPI

---

## MVP Milestone

**BC02 + BC03 + BC05 + BC10**

Result: Pair device → connect socket → receive incident → show notification on desktop.

---

## Future Capabilities (post-MVP)

- Remote commands (diagnostics, app launch, file sync)
- JWT authentication layer
- Organization policy enforcement
- Device groups and broadcast commands
- Notification templates with branding
- Health monitoring dashboard
