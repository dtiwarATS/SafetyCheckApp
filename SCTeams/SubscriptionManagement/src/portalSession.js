import { useEffect, useState } from "react";

// Portal session (issued by POST /api/session/exchange), kept for this browser tab only:
// { sessionToken, expiresAt, verified, user: { email, name } }
const KEY = "scPortalSession";
const EXPIRY_MARGIN_MS = 30 * 1000;

const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

export function getSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!session || !session.sessionToken) return null;
    if (new Date(session.expiresAt).getTime() - EXPIRY_MARGIN_MS < Date.now()) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return session;
  } catch (e) {
    return null;
  }
}

export function setSession(session) {
  sessionStorage.setItem(KEY, JSON.stringify(session));
  notify();
}

export function clearSession() {
  const had = sessionStorage.getItem(KEY) !== null;
  sessionStorage.removeItem(KEY);
  if (had) notify();
}

/** Called whenever the session is set or cleared. Returns an unsubscribe function. */
export function onSessionChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current session, re-rendering when it changes. */
export function useSession() {
  const [session, setState] = useState(getSession);
  useEffect(() => onSessionChange(() => setState(getSession())), []);
  return session;
}
