import { WebviewWindow } from "@tauri-apps/api/webviewWindow";

const MAIN_WINDOW_LABEL = "main";

/**
 * True when the main agent window is on-screen (not tray-hidden / minimized).
 * On error, returns false so callers fall back to showing the toast.
 */
export async function isMainAgentOpen(): Promise<boolean> {
  try {
    const main = await WebviewWindow.getByLabel(MAIN_WINDOW_LABEL);
    if (!main) {
      return false;
    }

    const visible = await main.isVisible();
    if (!visible) {
      return false;
    }

    // Minimized: treat as not open so arrival toast still surfaces.
    if (typeof main.isMinimized === "function") {
      const minimized = await main.isMinimized();
      if (minimized) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}
