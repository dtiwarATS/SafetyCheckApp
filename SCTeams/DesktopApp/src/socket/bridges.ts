import { listen } from "@tauri-apps/api/event";
import { INCIDENT_ALERT_ACKNOWLEDGED_EVENT } from "../alert/types";
import type { CommandAckPayload } from "../types/socket";
import { socketClient } from "./client";

let acknowledgementListenerStarted = false;

export function startSocketEventBridges(): void {
  if (acknowledgementListenerStarted) {
    return;
  }

  acknowledgementListenerStarted = true;

  void listen<CommandAckPayload>(INCIDENT_ALERT_ACKNOWLEDGED_EVENT, (event) => {
    void socketClient.emitCommandAck(event.payload);
  });
}
