import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";

import { UnifiedIncidentChatPanel } from "../alert";
import { VictimSosChatBlock } from "../alert/VictimSosChatBlock";
import {
  getVictimSosSession,
  subscribeVictimSos,
  type VictimSosSession,
} from "../emergency/victimSosStore";
import { useSosCountdown } from "../emergency/sosCountdown";
import { bootstrapSosAvailability } from "../registration/sosAvailability";
import { useAppStore } from "../stores/appStore";
import { TRAY_NAVIGATE_EVENT } from "../tray";
import { HomeBottomNav, type HomeTab } from "./HomeBottomNav";
import { SosButton } from "./SosButton";
import { ProfileHeader } from "./ProfileHeader";
import { takePendingHomeTab } from "./pendingHomeTab";
import "../alert/alertChat.css";
import "../emergency/sosChat.css";
import "./home.css";

export function HomePanel() {
  const pairedDevice = useAppStore((state) => state.pairedDevice);
  const sosReadiness = useAppStore((state) => state.sosReadiness);
  const [activeTab, setActiveTab] = useState<HomeTab>(
    () => takePendingHomeTab() ?? "dashboard",
  );
  const [victimSos, setVictimSos] = useState<VictimSosSession>(() =>
    getVictimSosSession(),
  );
  // Post-SOS Dashboard panel only while user stays on that flow (SOS send / Back).
  // Chat → Dashboard always returns to the SOS button.
  const [showDashboardSosFlow, setShowDashboardSosFlow] = useState(false);

  // If Chat was requested before HomePanel mounted (or while Dashboard was showing).
  useEffect(() => {
    const pending = takePendingHomeTab();
    if (pending) {
      setActiveTab(pending);
    }
  }, []);

  useEffect(() => {
    if (!pairedDevice || sosReadiness !== "loading") {
      return;
    }

    void bootstrapSosAvailability(pairedDevice);
  }, [pairedDevice, sosReadiness]);

  useEffect(() => {
    return subscribeVictimSos((session) => {
      setVictimSos(session);
      if (session.status === "sending") {
        // Stay on Dashboard — SOS panel with comment box lives here.
        setShowDashboardSosFlow(true);
        setActiveTab("dashboard");
      } else if (session.status === "idle") {
        setShowDashboardSosFlow(false);
      }
    });
  }, []);

  // SOS shortcut countdown runs on the SOS button — bring it on screen.
  const sosCountdown = useSosCountdown();
  useEffect(() => {
    if (sosCountdown.active) {
      setActiveTab("dashboard");
      setShowDashboardSosFlow(false);
    }
  }, [sosCountdown.active]);

  // Tray Open → Dashboard; SOS/alert navigate may target Chat via payload.tab.
  useEffect(() => {
    const navigateListener = listen<{
      route?: string;
      tab?: string;
      focus?: { kind?: string; id?: string } | null;
    }>(TRAY_NAVIGATE_EVENT, (event) => {
      const tab = event.payload?.tab?.trim().toLowerCase();
      if (tab === "chat") {
        takePendingHomeTab(); // clear mount-race pending once handled
        // Don't steal focus from Dashboard SOS panel for our own outbound SOS.
        const session = getVictimSosSession();
        const focus = event.payload?.focus;
        const focusSosId =
          focus?.kind === "sos" && focus.id != null ? String(focus.id) : null;
        const ownSending = session.status === "sending";
        const focusIsOwnActive =
          session.status === "active" &&
          session.sosRequestId != null &&
          focusSosId != null &&
          String(session.sosRequestId) === focusSosId;
        if (ownSending || focusIsOwnActive) {
          setActiveTab("dashboard");
          setShowDashboardSosFlow(true);
          return;
        }
        setActiveTab("chat");
        setShowDashboardSosFlow(false);
        return;
      }
      // Explicit home without tab → dashboard; ignore unrelated routes.
      if (!tab || tab === "dashboard" || tab === "home") {
        setActiveTab("dashboard");
      }
    });

    return () => {
      void navigateListener.then((unlisten) => unlisten());
    };
  }, []);

  function handleTabChange(tab: HomeTab): void {
    setActiveTab(tab);
    if (tab === "chat") {
      // Leave post-SOS panel; Dashboard return shows the SOS button.
      setShowDashboardSosFlow(false);
    }
  }

  // After Chat dismisses the flow, Dashboard shows SosButton (also while hidden on Chat).
  const shouldShowSosFlow =
    showDashboardSosFlow && victimSos.status !== "idle";

  return (
    <div className="home-panel">
      <div className="home-panel-content">
        <div
          className="home-dashboard"
          hidden={activeTab !== "dashboard"}
          aria-hidden={activeTab !== "dashboard"}
        >
          <ProfileHeader
            onBack={
              shouldShowSosFlow
                ? () => setShowDashboardSosFlow(false)
                : undefined
            }
          />
          {shouldShowSosFlow ? (
            <section
              className="dashboard-sos-flow"
              aria-label="SOS assistance"
            >
              <div className="dashboard-sos-body">
                <VictimSosChatBlock session={victimSos} />
              </div>
            </section>
          ) : (
            <SosButton readiness={sosReadiness} />
          )}
        </div>
        {/* Keep Chat mounted so SC / officer SOS updates still apply while on Dashboard. */}
        <div
          className="home-chat"
          hidden={activeTab !== "chat"}
          aria-hidden={activeTab !== "chat"}
        >
          <UnifiedIncidentChatPanel
            variant="embedded"
            markSosReadOnMount
            showVictimSos={activeTab === "chat"}
            victimSosReadOnly
          />
        </div>
      </div>

      <HomeBottomNav activeTab={activeTab} onTabChange={handleTabChange} />
    </div>
  );
}
