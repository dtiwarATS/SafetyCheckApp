/**
 * Device integrations API, v4 (server/devices/deviceRoutes.js).
 * Every call sends userId + teamId; Settings calls require an admin of the team.
 */
import axios from "axios";
import { tabConfig } from "../../../tabConfig";

const base = () => `${tabConfig.serviceUrl}/areyousafetabhandler/devices`;

export type DeviceType = "cisco" | "speakers" | "signage" | "alarms";

export interface DeviceConfig {
  type: DeviceType;
  saved: boolean;
  values: { sbc?: string; username?: string; url?: string };
  notify: { safetyCheck?: boolean; followUps?: boolean; safetyAlert?: boolean };
  hasPassword: boolean;
  verifiedAt: string | null;
  lastVerifyResult: string | null;
  updatedAt: string | null;
  configured: boolean;
  speakerCount?: number;
  alertUrl?: string | null;
  hasSharedSecret?: boolean;
  lastTestAlertAt?: string | null;
}

export interface ConfigsData {
  enabled: Record<DeviceType, boolean>;
  configs: Record<DeviceType, DeviceConfig>;
  deskPhones: { total: number; withPhone: number };
}

export interface VerifyResult {
  kind?: "success" | "error";
  status?: "waiting";
  text?: string;
  callSid?: string;
  errors?: Record<string, string>;
}

export interface ImportError {
  line: number;
  email?: string;
  name?: string;
  reason: string;
}

export interface Ctx {
  userId: string;
  teamId: string;
}

/** Throws Error(message) with `.errors` (field errors) when the API returns them. */
const unwrap = async <T>(p: Promise<{ data: T }>): Promise<T> => {
  try {
    return (await p).data;
  } catch (err: any) {
    const data = err?.response?.data || {};
    const e: any = new Error(data.error || err?.message || "Something went wrong. Try again.");
    e.errors = data.errors;
    e.status = err?.response?.status;
    throw e;
  }
};

export const getConfigs = (c: Ctx) => unwrap<ConfigsData>(axios.get(`${base()}/config`, { params: c }));

export interface SaveBody {
  values?: DeviceConfig["values"];
  notify?: DeviceConfig["notify"];
  password?: string;
  clearPassword?: boolean;
  sharedSecret?: string;
  clearSharedSecret?: boolean;
  /** Cisco / Speakers Test: ring this extension (not saved). */
  testExtension?: string;
}

export const saveConfig = (c: Ctx, type: DeviceType, body: SaveBody) =>
  unwrap<DeviceConfig>(axios.put(`${base()}/config/${type}`, { ...c, ...body }));

export const setIntegrationEnabled = (c: Ctx, type: DeviceType, enabled: boolean) =>
  unwrap<{ type: DeviceType; enabled: boolean }>(axios.put(`${base()}/integrations/${type}`, { ...c, enabled }));

export const verifyConfig = (c: Ctx, type: DeviceType, body: SaveBody) =>
  unwrap<VerifyResult>(axios.post(`${base()}/config/${type}/verify`, { ...c, ...body }, { timeout: 60000 }));

export const getVerifyStatus = (c: Ctx, type: DeviceType, callSid: string) =>
  unwrap<VerifyResult>(axios.get(`${base()}/config/${type}/verify-status`, { params: { ...c, callSid } }));

export interface LastAlarmAlert {
  status: "none" | "test" | "sos_started" | "duplicate" | "auth_failed" | "rejected" | "error";
  kind: "success" | "error" | "info";
  text: string;
  at?: string;
  source?: string | null;
  sourceName?: string | null;
}

/** Alarms "Test": the latest alert that reached the alert URL (time + source). */
export const getLastAlarmAlert = (c: Ctx) => unwrap<LastAlarmAlert>(axios.get(`${base()}/alarm-last`, { params: c }));

export const regenerateAlarmUrl = (c: Ctx) =>
  unwrap<{ alertUrl: string }>(axios.post(`${base()}/alarms/regenerate`, { ...c }));

export const importDeskPhones = (c: Ctx, rows: { line: number; email: string; phone: string }[]) =>
  unwrap<{
    updated: number;
    cleared: number;
    skipped: number;
    errors: ImportError[];
    stats: { total: number; withPhone: number };
  }>(axios.post(`${base()}/desk-phones/import`, { ...c, rows }, { timeout: 120000 }));

export const getSpeakers = (c: Ctx) =>
  unwrap<{ rows: { name: string; extension: string }[] }>(axios.get(`${base()}/speakers`, { params: c }));

export type SpeakerRow = { name: string; extension: string };

/** "+ Add" in the speaker list (saved straight away). */
export const addSpeaker = (c: Ctx, speaker: SpeakerRow) =>
  unwrap<{ rows: SpeakerRow[]; count: number }>(axios.post(`${base()}/speakers`, { ...c, ...speaker }));

/** Delete icon in the speaker list (saved straight away). */
export const deleteSpeaker = (c: Ctx, extension: string) =>
  unwrap<{ rows: SpeakerRow[]; count: number }>(axios.post(`${base()}/speakers/delete`, { ...c, extension }));

export const importSpeakers = (c: Ctx, rows: { line: number; name: string; extension: string }[]) =>
  unwrap<{ count: number; skipped: number; errors: ImportError[] }>(axios.post(`${base()}/speakers/import`, { ...c, rows }));

/* ---- New Incident ---- */

export interface IncidentDevicePreview {
  deskPhones: number;
  speakers: number;
  signage: boolean;
  total: number;
}

export const getIncidentDevicePreview = (c: Ctx, incTypeId: number, userIds: string[]) =>
  unwrap<IncidentDevicePreview>(axios.post(`${base()}/incident-preview`, { ...c, incTypeId, userIds }));

/* ---- Incident list › device delivery ---- */

export interface DeliverySummary {
  total: number;
  sent: number;
  failed: number;
  pending: number;
}

export interface DeliveryDevice {
  ref: string;
  name: string;
  group: string;
  meta: string;
  status: "sent" | "failed" | "sending";
  reason: string;
  sentAt: string | null;
}

export interface DeliveryDetails {
  total: number;
  sent: number;
  failed: number;
  sending: number;
  devices: DeliveryDevice[];
}

/** Device counts for many incidents in one call: { [incId]: summary } (incidents without devices are absent). */
export const getDeliverySummaries = (userId: string, incIds: number[]) =>
  unwrap<{ summaries: Record<string, DeliverySummary> }>(
    axios.post(`${base()}/delivery-summaries`, { userId, incIds }),
  ).then((r) => r.summaries || {});

export const getDeliveryDetails = (userId: string, incId: number) =>
  unwrap<DeliveryDetails>(axios.get(`${base()}/delivery`, { params: { userId, incId } }));
