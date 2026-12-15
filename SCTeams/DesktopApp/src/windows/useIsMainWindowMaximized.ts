import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";

/**
 * True while the current (main) window is maximized.
 * Used to cap bot message width only in maximized layout.
 */
export function useIsMainWindowMaximized(): boolean {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const current = getCurrentWindow();
    let active = true;

    async function refresh(): Promise<void> {
      try {
        const next = await current.isMaximized();
        if (active) {
          setMaximized(next);
        }
      } catch {
        if (active) {
          setMaximized(false);
        }
      }
    }

    void refresh();

    const unlistenPromise = current.onResized(() => {
      void refresh();
    });

    return () => {
      active = false;
      void unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  return maximized;
}
