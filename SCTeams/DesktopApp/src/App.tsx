import { useEffect, useRef, useState, type KeyboardEvent, type ClipboardEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { appConfig } from "./config";
import { logger } from "./logging";
import {
  pairWithCode,
  restorePairingFromDisk,
  syncTrayStatus,
  unpairCurrentDevice,
} from "./registration";
import { registerCommandHandlers } from "./commands";
import { HomePanel } from "./home";
import { startHotkeySosController } from "./emergency/hotkeySosController";
import { cancelSosCountdown } from "./emergency/sosCountdown";
import { playScAlertSound } from "./alert/playScAlertSound";
import { reconnectSocket, startConnectionWatchdog } from "./socket";
import { startSocketEventBridges } from "./socket/bridges";
import { startPendingIncidentResponseBridge } from "./alert/pendingIncidentResponse";
import { startPendingOfficerSosAcceptBridge } from "./alert/pendingOfficerSosAccept";
import {
  ensureNotificationPermission,
  startOsNotificationClickHandler,
} from "./notifications/osToast";
import { useAppStore, type AppView } from "./stores/appStore";
import {
  TRAY_NAVIGATE_EVENT,
  TRAY_PREVIEW_ALERT_SOUND_EVENT,
  TRAY_RECONNECT_EVENT,
  TRAY_UNPAIR_EVENT,
} from "./tray";
import "./App.css";
import "./home/home.css";

const PAIRING_CODE_LENGTH = 6;

function PairingPanel() {
  const setCurrentView = useAppStore((state) => state.setCurrentView);
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: PAIRING_CODE_LENGTH }, () => ""),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const code = digits.join("");

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  function updateDigits(next: string[]) {
    setDigits(next);
    setError(null);
  }

  function handleDigitChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, "");
    if (cleaned.length === 0) {
      const next = [...digits];
      next[index] = "";
      updateDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, PAIRING_CODE_LENGTH);
      const next = Array.from({ length: PAIRING_CODE_LENGTH }, (_, i) => pasted[i] ?? "");
      updateDigits(next);
      const focusAt = Math.min(pasted.length, PAIRING_CODE_LENGTH - 1);
      inputRefs.current[focusAt]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    updateDigits(next);
    if (index < PAIRING_CODE_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = "";
      updateDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, PAIRING_CODE_LENGTH);
    if (!pasted) {
      return;
    }
    event.preventDefault();
    const next = Array.from({ length: PAIRING_CODE_LENGTH }, (_, i) => pasted[i] ?? "");
    updateDigits(next);
    const focusAt = Math.min(pasted.length, PAIRING_CODE_LENGTH - 1);
    inputRefs.current[focusAt]?.focus();
  }

  async function handlePair() {
    if (code.length !== PAIRING_CODE_LENGTH) {
      setError("Enter the 6-digit code from the Safety Check dashboard.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await pairWithCode(code);
      setDigits(Array.from({ length: PAIRING_CODE_LENGTH }, () => ""));
      setCurrentView("home");
    } catch (pairError) {
      setError(pairError instanceof Error ? pairError.message : "Pairing failed");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="pairing-card">
      <header className="pairing-header">
        <h1 className="pairing-title">Connect to Safety Check</h1>
      </header>

      <div className="pairing-steps">
        <div className="pairing-step">
          <span className="pairing-step-badge" aria-hidden="true">
            1
          </span>
          <p>
            Open the <strong>Safety Check</strong> app in Microsoft Teams or Slack.
          </p>
        </div>
        <div className="pairing-step">
          <span className="pairing-step-badge" aria-hidden="true">
            2
          </span>
          <p>
            Select <strong>Help</strong> &gt; <strong>Get Desktop App</strong>.
          </p>
        </div>
        <div className="pairing-step">
          <span className="pairing-step-badge" aria-hidden="true">
            3
          </span>
          <p>
            Click <strong>Generate Code</strong>.
          </p>
        </div>
        <div className="pairing-step">
          <span className="pairing-step-badge" aria-hidden="true">
            4
          </span>
          <p>Enter the 6-digit code below.</p>
        </div>
      </div>

      <div className="pairing-code-block">
        <label className="pairing-code-label" htmlFor="pairing-digit-0">
          6-digit code
        </label>
        <div className="pairing-otp" role="group" aria-label="6-digit pairing code">
          {digits.map((digit, index) => (
            <input
              key={index}
              id={index === 0 ? "pairing-digit-0" : undefined}
              ref={(el) => {
                inputRefs.current[index] = el;
              }}
              className="pairing-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={1}
              value={digit}
              onChange={(event) => handleDigitChange(index, event.target.value)}
              onKeyDown={(event) => handleDigitKeyDown(index, event)}
              onPaste={handlePaste}
              disabled={isSubmitting}
              aria-label={`Digit ${index + 1} of ${PAIRING_CODE_LENGTH}`}
            />
          ))}
        </div>
      </div>

      <button
        type="button"
        className="pairing-connect-btn"
        onClick={() => void handlePair()}
        disabled={isSubmitting || code.length !== PAIRING_CODE_LENGTH}
      >
        {isSubmitting ? "Connecting..." : "Connect"}
      </button>

      {error && (
        <div className="pairing-error" role="alert">
          <svg
            className="pairing-error-icon"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}

function App() {
  const setCurrentView = useAppStore((state) => state.setCurrentView);
  const currentView = useAppStore((state) => state.currentView);
  const trayStatusLabel = useAppStore((state) => state.trayStatusLabel);
  const pairingStatus = useAppStore((state) => state.pairingStatus);
  const pairedDevice = useAppStore((state) => state.pairedDevice);
  const isPaired = pairingStatus === "paired" && pairedDevice != null;
  // Allow Connect when tray/nav explicitly asks for pairing (re-pair / stuck escape).
  const showPairing = currentView === "pairing" || !isPaired;

  useEffect(() => {
    let active = true;
    let stopPendingResponseBridge: (() => void) | undefined;
    let stopPendingSosAcceptBridge: (() => void) | undefined;
    let stopOsNotificationClicks: (() => void) | undefined;
    let stopWatchdog: (() => void) | undefined;

    async function bootstrap() {
      registerCommandHandlers();
      startSocketEventBridges();
      stopPendingResponseBridge = startPendingIncidentResponseBridge();
      stopPendingSosAcceptBridge = startPendingOfficerSosAcceptBridge();
      stopOsNotificationClicks = startOsNotificationClickHandler();
      // Paired+offline: keep auto-reconnecting; alert after 5 minutes if still offline.
      stopWatchdog = startConnectionWatchdog();
      await invoke("init_agent_config", { dashboardUrl: appConfig.dashboardUrl });

      if (!active) {
        return;
      }

      // Open Connect immediately when there is no pairing on disk (fresh install).
      // Do not wait on socket restore — Rust may also show; this is the reliable backup.
      // Paired restarts keep pairing.json → restore path below stays tray-only.
      const stored = await invoke<unknown | null>("load_pairing_state");
      if (!active) {
        return;
      }

      if (!stored) {
        useAppStore.getState().setCurrentView("pairing");
        await syncTrayStatus("Not paired");
        await invoke("show_pairing_window");
        await logger.info("system", "Safety Check frontend initialized", {
          appEnv: appConfig.appEnv,
          apiBaseUrl: appConfig.apiBaseUrl,
          paired: false,
        });
        return;
      }

      // Disk has pairing.json — restore keeps it and reconnects (even if offline).
      const restored = await restorePairingFromDisk();

      if (!active) {
        return;
      }

      if (restored) {
        useAppStore.getState().setCurrentView("home");
        // Register with Windows Notification Center early while paired.
        void ensureNotificationPermission();
      } else {
        useAppStore.getState().setCurrentView("pairing");
        await syncTrayStatus("Not paired");
        await invoke("show_pairing_window");
      }

      await logger.info("system", "Safety Check frontend initialized", {
        appEnv: appConfig.appEnv,
        apiBaseUrl: appConfig.apiBaseUrl,
        paired: Boolean(restored),
      });
    }

    void bootstrap();

    return () => {
      active = false;
      stopPendingResponseBridge?.();
      stopPendingSosAcceptBridge?.();
      stopOsNotificationClicks?.();
      stopWatchdog?.();
    };
  }, []);

  useEffect(() => {
    const label = trayStatusLabel;

    void (async () => {
      await invoke("set_tray_status", { status: label });
      // A slower prior invoke can finish after a newer label was set — always
      // reconcile to the store so tray never sticks on a stale "Not paired".
      const latest = useAppStore.getState().trayStatusLabel;
      if (latest !== label) {
        await invoke("set_tray_status", { status: latest });
      }
    })();
  }, [trayStatusLabel]);

  useEffect(() => {
    const unlistenPromise = listen<{ route?: AppView; tab?: string }>(
      TRAY_NAVIGATE_EVENT,
      (event) => {
        const route = event.payload?.route ?? "home";
        const paired =
          useAppStore.getState().pairingStatus === "paired" &&
          useAppStore.getState().pairedDevice != null;

        if (route === "pairing" || !paired) {
          setCurrentView("pairing");
          return;
        }
        setCurrentView("home");
      },
    );

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, [setCurrentView]);

  useEffect(() => {
    const unlistenPromise = listen(TRAY_RECONNECT_EVENT, () => {
      reconnectSocket();
    });

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    const unlistenPromise = listen(TRAY_UNPAIR_EVENT, () => {
      void (async () => {
        try {
          await unpairCurrentDevice();
          useAppStore.getState().setCurrentView("pairing");
          await invoke("show_pairing_window");
        } catch (error) {
          await logger.error("registration", "Unpair from tray failed", {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      })();
    });

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  useEffect(() => {
    const unlistenPromise = listen<{ sound?: string }>(
      TRAY_PREVIEW_ALERT_SOUND_EVENT,
      (event) => {
        void playScAlertSound(event.payload?.sound);
      },
    );

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  // Global SOS shortcut → countdown overlay → send (main webview owns the socket).
  useEffect(() => {
    startHotkeySosController();
  }, []);

  useEffect(() => {
    const window = getCurrentWindow();
    const unlistenPromise = window.onCloseRequested((event) => {
      event.preventDefault();
      // Closing the agent during the shortcut countdown means "never mind".
      cancelSosCountdown();
      void window.hide();
    });

    return () => {
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  if (!showPairing && isPaired) {
    return (
      <main className="home-shell">
        <HomePanel />
      </main>
    );
  }

  return (
    <main className="subview-shell pairing-shell">
      <PairingPanel />
    </main>
  );
}

export default App;
