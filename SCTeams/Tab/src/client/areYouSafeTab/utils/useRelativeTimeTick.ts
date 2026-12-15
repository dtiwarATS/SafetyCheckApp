import { useEffect, useState } from "react";

/**
 * Returns a ticking "now" timestamp so relative labels (e.g. "5 minutes ago")
 * refresh while the tab stays open. Default tick: 30s.
 */
export function useRelativeTimeTick(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return now;
}
