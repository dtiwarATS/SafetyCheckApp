# Safety Check desktop agent

Windows tray agent (Tauri 2 + React) for Safety Check. It pairs to a Teams user, receives Safety Check alerts sent from the Teams tab, and lets the user raise an SOS to their safety officers. It talks to BotandAPI over REST and the Socket.IO `/desktop` namespace.

## Lifecycle

- **Unpaired:** on install or Windows sign-in, the agent opens the pairing window. The user enters the 6-digit code from the Teams tab.
- **Paired:** the agent starts in the background and only the tray icon shows. The hidden main webview keeps the socket connected, so Safety Check alerts pop up and SOS works from the shortcut.
- **Single instance:** launching it again does not start a second copy. An unpaired agent re-opens pairing. A paired agent stays in the background.

## SOS

- **Dashboard button:** one click sends the SOS.
- **Global shortcut:** the default is `Ctrl+Alt+Shift+S`. The tray also offers `Ctrl+Alt+S` and `Ctrl+Shift+F12`.
  - Pressing it opens the agent and starts a 5-second countdown ring around the SOS button.
  - **Cancel**, `Esc` or closing the window aborts. Tapping SOS, or pressing the shortcut again, sends at once.
  - It behaves like the SOS button: it can start a new SOS while an earlier one is open. While a send is in progress it only brings the agent forward.
  - Change it or turn it off under tray → **SOS shortcut**. The choice is saved in `agent_prefs.json`.
  - If another app already owns the combination, the submenu shows it as unavailable; pick another preset.
  - Windows does not deliver the shortcut while an elevated (admin) window has focus, or on the lock screen.

Every SOS carries a `source` (`DesktopButton` / `DesktopHotkey`) and a `clientRequestId`. The API stores the source in `MSTeamsAssistance.trigger_source`. If a retry arrives with the same `clientRequestId`, the API replays the original ack instead of creating a second SOS.

## Develop

```sh
npm install
cp .env.example .env              # set VITE_API_BASE_URL etc.
npm run tauri dev
npm run dev:stop                  # free ports 1420/1421 if a dev server is stuck
```

`npm run tauri build` produces the MSI and NSIS installers. The build fails if `VITE_API_BASE_URL` is not set. `.env` is not committed.

## Local data

All local data lives in `%LOCALAPPDATA%\AIS\SOSDesktopAgent\`:
- `pairing.json`: paired user and device id.
- `agent_prefs.json`: alert sound (`none` or a tone, played natively by `src-tauri/src/sound`), alert position (Safety Check / SOS popups; other notices stay bottom-right), start with Windows, SOS shortcut.
- `active_incidents.json`: open Safety Check incidents.
- `logs\agent.log`: JSON log, rolled daily. Set the level with `RUST_LOG`.

More detail is in `docs/` (architecture, REST and socket contracts).
