import { useEffect, useRef } from "react";

/**
 * Like setInterval, but it does not tick while the page is hidden (Teams minimised, another
 * Teams app or tab shown). When the page becomes visible again it runs the callback once at
 * once and then keeps the normal pace. Pass null as intervalMs to stop it.
 * The latest callback is always used, so it can change on every render.
 */
export function useVisibleInterval(
  callback: () => void,
  intervalMs: number | null,
): void {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (intervalMs == null) return undefined;
    let timerId: number | null = null;

    const start = () => {
      if (timerId == null) {
        timerId = window.setInterval(() => callbackRef.current(), intervalMs);
      }
    };
    const stop = () => {
      if (timerId != null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else if (timerId == null) {
        callbackRef.current();
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [intervalMs]);
}
