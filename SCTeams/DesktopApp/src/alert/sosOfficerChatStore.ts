import { emit, emitTo } from "@tauri-apps/api/event";

import type { OfficerAcceptAcknowledgment } from "../registration/acceptSosApi";
import type { IncomingSosAlertPayload, OfficerSosComment } from "./types";

export const OFFICER_SOS_CHANGED_EVENT = "officer-sos:changed";

export type OfficerSosStatus = "open" | "accepted" | "taken";

export interface OfficerSosRecord {
  requestAssistanceid: string;
  userAadObjId?: string;
  userName?: string;
  teamId?: string;
  messageBody: string;
  acceptButtonLabel: string;
  status: OfficerSosStatus;
  confirmationMessage?: string | null;
  acknowledgment?: OfficerAcceptAcknowledgment | null;
  firstResponderName?: string | null;
  ui?: IncomingSosAlertPayload["ui"];
  comments: OfficerSosComment[];
  receivedAt: string;
  updatedAt: string;
  unread: boolean;
}

const STORAGE_KEY = "safety-check-officer-sos-v1";

function notifyChanged(): void {
  void emit(OFFICER_SOS_CHANGED_EVENT);
  // Keep main Chat tab and alert modal in sync across webviews.
  void emitTo("main", OFFICER_SOS_CHANGED_EVENT).catch(() => undefined);
  void emitTo("incident-alert", OFFICER_SOS_CHANGED_EVENT).catch(
    () => undefined,
  );
}

function readAll(): OfficerSosRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as OfficerSosRecord[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map((row) => ({
      ...row,
      comments: Array.isArray(row.comments) ? row.comments : [],
    }));
  } catch {
    return [];
  }
}

function writeAll(records: OfficerSosRecord[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  notifyChanged();
}

function sosKey(id: string | number | undefined): string | null {
  if (id == null || id === "") {
    return null;
  }
  return String(id);
}

function defaultMessageBody(payload: IncomingSosAlertPayload): string {
  const fromServer = payload.messageBody?.trim();
  if (fromServer) {
    return fromServer;
  }
  const name = payload.userName?.trim();
  return name ? `${name} needs assistance.` : "Someone needs assistance.";
}

function composeTakenMessage(payload: IncomingSosAlertPayload): string | null {
  const direct = payload.confirmationMessage?.trim();
  if (direct) {
    return direct;
  }
  const name = payload.firstResponder?.name?.trim() || "";
  const handling = payload.ui?.isHandlingYourSOSRequest?.trim() || "";
  const composed = [name, handling].filter(Boolean).join(" ").trim();
  return composed || null;
}

export function loadOfficerSosRecords(): OfficerSosRecord[] {
  return readAll().sort(
    (a, b) =>
      new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime(),
  );
}

export function getOfficerSosRecord(
  requestAssistanceid: string | number,
): OfficerSosRecord | null {
  const id = sosKey(requestAssistanceid);
  if (!id) {
    return null;
  }
  return readAll().find((r) => r.requestAssistanceid === id) ?? null;
}

export function countUnreadOfficerSos(): number {
  return readAll().filter((r) => r.unread && r.status === "open").length;
}

export function upsertIncomingOfficerSos(
  payload: IncomingSosAlertPayload,
): OfficerSosRecord | null {
  const id = sosKey(payload.requestAssistanceid);
  if (!id) {
    return null;
  }

  const now = new Date().toISOString();
  const existing = readAll();
  const index = existing.findIndex((r) => r.requestAssistanceid === id);
  const base: OfficerSosRecord = {
    requestAssistanceid: id,
    userAadObjId: payload.userAadObjId,
    userName: payload.userName,
    teamId: payload.teamId,
    messageBody: defaultMessageBody(payload),
    acceptButtonLabel:
      payload.acceptButtonLabel?.trim() || "Accept and respond",
    status: "open",
    confirmationMessage: null,
    firstResponderName: null,
    ui: payload.ui ?? null,
    comments: Array.isArray(payload.comments) ? payload.comments : [],
    receivedAt: now,
    updatedAt: now,
    unread: true,
  };

  if (index >= 0) {
    const prev = existing[index];
    existing[index] = {
      ...prev,
      ...base,
      comments: prev.comments?.length ? prev.comments : base.comments,
      receivedAt: prev.receivedAt,
      status: prev.status === "accepted" ? "accepted" : "open",
      unread: prev.status === "open" ? true : prev.unread,
    };
  } else {
    existing.push(base);
  }

  writeAll(existing);
  return existing.find((r) => r.requestAssistanceid === id) ?? null;
}

export function applyOfficerSosTaken(
  payload: IncomingSosAlertPayload,
): OfficerSosRecord | null {
  const id = sosKey(payload.requestAssistanceid);
  if (!id) {
    return null;
  }

  const now = new Date().toISOString();
  const existing = readAll();
  const index = existing.findIndex((r) => r.requestAssistanceid === id);
  const takenMessage = composeTakenMessage(payload);
  const patch: Partial<OfficerSosRecord> = {
    status: "taken",
    confirmationMessage: takenMessage,
    firstResponderName:
      payload.firstResponder?.name?.trim() ||
      payload.FIRST_RESPONDER ||
      null,
    updatedAt: now,
    unread: true,
    messageBody: defaultMessageBody(payload),
    acceptButtonLabel:
      payload.acceptButtonLabel?.trim() || "Accept and respond",
    ui: payload.ui ?? undefined,
    userName: payload.userName ?? undefined,
    userAadObjId: payload.userAadObjId ?? undefined,
  };

  if (index >= 0) {
    existing[index] = { ...existing[index], ...patch };
  } else {
    existing.push({
      requestAssistanceid: id,
      userAadObjId: payload.userAadObjId,
      userName: payload.userName,
      teamId: payload.teamId,
      messageBody: defaultMessageBody(payload),
      acceptButtonLabel:
        payload.acceptButtonLabel?.trim() || "Accept and respond",
      status: "taken",
      confirmationMessage: takenMessage,
      firstResponderName:
        payload.firstResponder?.name?.trim() ||
        payload.FIRST_RESPONDER ||
        null,
      ui: payload.ui ?? null,
      comments: Array.isArray(payload.comments) ? payload.comments : [],
      receivedAt: now,
      updatedAt: now,
      unread: true,
    });
  }

  writeAll(existing);
  return existing.find((r) => r.requestAssistanceid === id) ?? null;
}

/**
 * Append a victim SOS comment for officers. Creates a minimal open record if needed.
 */
export function appendOfficerSosComment(
  payload: IncomingSosAlertPayload,
): OfficerSosRecord | null {
  const id = sosKey(payload.requestAssistanceid);
  const text =
    (typeof payload.comment === "string" && payload.comment.trim()) ||
    payload.comments?.[0]?.text?.trim() ||
    "";
  if (!id || !text) {
    return null;
  }

  const at =
    (typeof payload.commentDate === "string" && payload.commentDate.trim()) ||
    payload.comments?.[0]?.at ||
    new Date().toISOString();
  const now = new Date().toISOString();
  const existing = readAll();
  const index = existing.findIndex((r) => r.requestAssistanceid === id);
  const nextComment: OfficerSosComment = { text, at };

  if (index >= 0) {
    const prev = existing[index];
    const comments = [...(prev.comments || [])];
    const duplicate = comments.some(
      (c) => c.text === text && c.at === at,
    );
    if (!duplicate) {
      comments.push(nextComment);
    }
    existing[index] = {
      ...prev,
      userAadObjId: payload.userAadObjId ?? prev.userAadObjId,
      userName: payload.userName ?? prev.userName,
      teamId: payload.teamId ?? prev.teamId,
      comments,
      updatedAt: now,
      unread: true,
    };
  } else {
    existing.push({
      requestAssistanceid: id,
      userAadObjId: payload.userAadObjId,
      userName: payload.userName,
      teamId: payload.teamId,
      messageBody: defaultMessageBody(payload),
      acceptButtonLabel:
        payload.acceptButtonLabel?.trim() || "Accept and respond",
      status: "open",
      confirmationMessage: null,
      firstResponderName: null,
      ui: payload.ui ?? null,
      comments: [nextComment],
      receivedAt: now,
      updatedAt: now,
      unread: true,
    });
  }

  writeAll(existing);
  return existing.find((r) => r.requestAssistanceid === id) ?? null;
}

export function markOfficerSosAccepted(
  requestAssistanceid: string | number,
  confirmationMessage?: string | null,
  acknowledgment?: OfficerAcceptAcknowledgment | null,
): void {
  const id = sosKey(requestAssistanceid);
  if (!id) {
    return;
  }

  const existing = readAll();
  const index = existing.findIndex((r) => r.requestAssistanceid === id);
  if (index < 0) {
    return;
  }

  existing[index] = {
    ...existing[index],
    status: "accepted",
    confirmationMessage:
      confirmationMessage?.trim() || existing[index].confirmationMessage,
    acknowledgment: acknowledgment ?? existing[index].acknowledgment ?? null,
    updatedAt: new Date().toISOString(),
    unread: false,
  };
  writeAll(existing);
}

export function markOfficerSosTakenFromAccept(
  requestAssistanceid: string | number,
  confirmationMessage?: string | null,
): void {
  const id = sosKey(requestAssistanceid);
  if (!id) {
    return;
  }

  const existing = readAll();
  const index = existing.findIndex((r) => r.requestAssistanceid === id);
  if (index < 0) {
    return;
  }

  existing[index] = {
    ...existing[index],
    status: "taken",
    confirmationMessage:
      confirmationMessage?.trim() || existing[index].confirmationMessage,
    updatedAt: new Date().toISOString(),
    unread: false,
  };
  writeAll(existing);
}

export function markAllOfficerSosRead(): void {
  const existing = readAll();
  let changed = false;
  for (let i = 0; i < existing.length; i += 1) {
    if (existing[i].unread) {
      existing[i] = { ...existing[i], unread: false };
      changed = true;
    }
  }
  if (changed) {
    writeAll(existing);
  }
}

/** Drop all officer SOS chat rows (unpair / reinstall / fresh pair). */
export function clearAllOfficerSosRecords(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  notifyChanged();
}
