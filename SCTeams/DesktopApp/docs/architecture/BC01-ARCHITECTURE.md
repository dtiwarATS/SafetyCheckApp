# SOS Desktop Agent — Architecture (BC01)

## Purpose

SOS Desktop Agent is an enterprise Windows desktop agent for the Safety Check platform. It receives incident notifications and future remote commands from the existing BotandAPI backend and Teams Tab dashboard.

BC01 establishes the modular foundation. Pairing, Socket.IO delivery, and notification rendering are implemented in later build contracts.

## High-Level Architecture

```mermaid
flowchart LR
  subgraph tab [Teams Tab]
    Dashboard[Dashboard]
    PairCode[generate-login-code]
  end

  subgraph api [BotandAPI]
    REST[REST APIs]
    SocketIO[Socket.IO /desktop]
    IncidentHook[Incident dispatch hook]
  end

  subgraph agent [SOSDesktopApp]
    Tray[System Tray]
    UI[React UI]
    Registry[Command Registry]
    Config[Config]
    Logs[Structured Logs]
  end

  Dashboard --> REST
  PairCode --> REST
  IncidentHook --> SocketIO
  SocketIO --> Registry
  Registry --> UI
  Tray --> UI
  Config --> UI
  Logs --> Tray
```

## Module Boundaries

| Module | Responsibility | BC01 state |
|--------|----------------|------------|
| `config` | Environment validation, API URLs | Complete |
| `types` | Shared contracts (commands, devices, socket) | Complete |
| `commands` | Plugin registry with dedup/expiry | Skeleton |
| `logging` | Structured logs → rolling files | Complete |
| `tray` | Menu IDs + navigation events | Rust shell complete |
| `stores` | Zustand app state | Complete |
| `socket` | Socket.IO client | Types only |
| `registration` | Device pairing | Types only |
| `notifications` | Renderers by level | Types only |
| `overlay` | Emergency overlay | Stub |
| `health` | Agent health model | Stub |
| `security` | URL allowlist helpers | Stub |
| `updater` | Auto-update | Config stub |

## Data Flow (Target MVP)

1. Admin creates incident in Teams Tab.
2. Tab calls `NewsendSafetyCheckMessage` on BotandAPI.
3. BotandAPI sends Teams/SMS/email/voice **and** emits Socket.IO `command` to paired desktop devices (BC10).
4. Agent `CommandRegistry` dispatches to notification handlers (BC05).
5. Agent sends `command_ack` with delivery status (BC04).

## Security Principles

- TLS for all API and socket traffic.
- No plain-text secrets in config files.
- Pairing via short-lived codes (no manual JWT entry in MVP).
- Command allowlist via typed handlers — no arbitrary execution.
- URL opening restricted by allowlist (`security` module).
- Windows Credential Manager for tokens in BC02+.

## Window Strategy

- Main window hidden on startup.
- Shown for About, Settings, and Pairing flows.
- Close button hides to tray (does not exit).
- Exit only via tray menu.

## Logging

- Rust: `tracing` + daily rolling `agent.log` under `%LOCALAPPDATA%\AIS\SOSDesktopAgent\logs\`
- Frontend: `logger` invokes `log_event` Tauri command
- Categories: `socket`, `command`, `registration`, `health`, `updater`, `sos`, `system`

## Build Contracts

See [ROADMAP.md](../ROADMAP.md) for the full incremental delivery sequence.
