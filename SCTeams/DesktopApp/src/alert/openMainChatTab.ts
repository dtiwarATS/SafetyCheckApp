import { emit } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";

import { setPendingHomeTab } from "../home/pendingHomeTab";
import { TRAY_NAVIGATE_EVENT } from "../tray";
import {
  setPendingChatFocus,
  type PendingChatFocus,
} from "./pendingChatFocus";
import { hideIncidentAlert } from "./showIncidentAlert";

/**
 * Show the main agent on the Chat tab (from alert toast or tray).
 * Sets pending tab for mount races, then emits navigate + shows main window.
 */
export async function openMainChatTab(options?: {
  /** Close the alert toast after opening Chat. Default true. */
  hideToast?: boolean;
  /** Scroll Chat to this Safety Check / officer SOS. */
  focus?: PendingChatFocus;
}): Promise<void> {
  const hideToast = options?.hideToast !== false;

  setPendingHomeTab("chat");
  if (options?.focus) {
    setPendingChatFocus(options.focus);
  }

  await emit(TRAY_NAVIGATE_EVENT, {
    route: "home",
    tab: "chat",
    focus: options?.focus ?? null,
  });

  await invoke("show_main_window_cmd");

  if (hideToast) {
    await hideIncidentAlert();
  }
}
