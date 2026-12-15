import { commandRegistry } from "../registry";
import { showEmergencyOverlayHandler } from "./showEmergencyOverlay";
import { showPopupHandler } from "./showPopup";

let handlersRegistered = false;

export function registerCommandHandlers(): void {
  if (handlersRegistered) {
    return;
  }

  if (!commandRegistry.hasHandler("showPopup")) {
    commandRegistry.register(showPopupHandler);
  }
  if (!commandRegistry.hasHandler("showEmergencyOverlay")) {
    commandRegistry.register(showEmergencyOverlayHandler);
  }
  handlersRegistered = true;
}
