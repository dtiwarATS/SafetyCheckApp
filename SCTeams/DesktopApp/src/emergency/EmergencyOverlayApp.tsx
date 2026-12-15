import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { EmergencyOverlayPanel } from "./EmergencyOverlayPanel";
import {
  EMERGENCY_OVERLAY_HIDE_EVENT,
  EMERGENCY_OVERLAY_SHOW_EVENT,
  type EmergencyOverlayShowPayload,
} from "./types";
import "./emergency.css";

export function EmergencyOverlayApp() {
  const [payload, setPayload] = useState<EmergencyOverlayShowPayload | null>(
    null,
  );

  useEffect(() => {
    let active = true;

    const showListener = listen<EmergencyOverlayShowPayload>(
      EMERGENCY_OVERLAY_SHOW_EVENT,
      (event) => {
        if (active) {
          setPayload(event.payload);
        }
      },
    );

    const hideListener = listen(EMERGENCY_OVERLAY_HIDE_EVENT, () => {
      if (active) {
        setPayload(null);
      }
    });

    return () => {
      active = false;
      void showListener.then((unlisten) => unlisten());
      void hideListener.then((unlisten) => unlisten());
    };
  }, []);

  if (!payload) {
    return (
      <div className="emergency-waiting">
        <p>Waiting for emergency overlay...</p>
      </div>
    );
  }

  return (
    <EmergencyOverlayPanel key={payload.commandId || "command"} payload={payload} />
  );
}
