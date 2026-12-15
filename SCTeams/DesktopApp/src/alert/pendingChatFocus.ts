export type PendingChatFocus =
  | { kind: "incident"; id: string }
  | { kind: "sos"; id: string };

/** Survives race when Chat mounts / becomes visible after toast click. */
let pendingChatFocus: PendingChatFocus | null = null;

export function setPendingChatFocus(focus: PendingChatFocus): void {
  pendingChatFocus = focus;
}

export function takePendingChatFocus(): PendingChatFocus | null {
  const focus = pendingChatFocus;
  pendingChatFocus = null;
  return focus;
}

export function peekPendingChatFocus(): PendingChatFocus | null {
  return pendingChatFocus;
}
