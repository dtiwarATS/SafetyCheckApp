import { emit, emitTo } from "@tauri-apps/api/event";

/** Alerts shown in the current popup session only (not full Chat history). */
export const ALERT_SESSION_CHANGED_EVENT = "alert-session:changed";

export type AlertSessionItem =
  | { kind: "incident"; id: string; sortAt: string }
  | { kind: "sos"; id: string; sortAt: string }
  | { kind: "connectivity"; id: string; sortAt: string };

interface AlertSessionState {
  /** True while the alert window is showing this session. */
  open: boolean;
  items: AlertSessionItem[];
}

const STORAGE_KEY = "safety-check-alert-session-v1";

const EMPTY: AlertSessionState = { open: false, items: [] };

function notifyChanged(): void {
  void emit(ALERT_SESSION_CHANGED_EVENT);
  void emitTo("main", ALERT_SESSION_CHANGED_EVENT).catch(() => undefined);
  void emitTo("incident-alert", ALERT_SESSION_CHANGED_EVENT).catch(
    () => undefined,
  );
}

function read(): AlertSessionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { ...EMPTY, items: [] };
    }
    const parsed = JSON.parse(raw) as AlertSessionState;
    return {
      open: Boolean(parsed.open),
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch {
    return { ...EMPTY, items: [] };
  }
}

function write(state: AlertSessionState): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  notifyChanged();
}

export function loadAlertSession(): AlertSessionState {
  return read();
}

export function loadAlertSessionItems(): AlertSessionItem[] {
  return read().items;
}

/**
 * Append an alert to the current popup session.
 * If the session is closed (window was dismissed), starts a fresh session with only this item.
 */
export function appendAlertSessionItem(
  item: AlertSessionItem,
): AlertSessionItem[] {
  const current = read();
  const baseItems = current.open ? current.items : [];
  const key = `${item.kind}:${item.id}`;
  const exists = baseItems.some((entry) => `${entry.kind}:${entry.id}` === key);
  const items = exists
    ? baseItems
    : [...baseItems, { ...item, sortAt: item.sortAt || new Date().toISOString() }];

  write({ open: true, items });
  return items;
}

export function clearAlertSession(): void {
  write({ open: false, items: [] });
}
