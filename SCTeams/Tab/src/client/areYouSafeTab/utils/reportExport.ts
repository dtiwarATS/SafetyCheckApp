import * as XLSX from "xlsx-js-style";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatedDate } from "../utility/utility";
import { formatDurationAbbreviation } from "./formatDuration";
import type { ColumnConfig } from "./reportConfig";
import {
  formatDateForDisplay as formatDateForLocale,
  formatDateTimeForLocale,
} from "./localeFormat";
import type { Language } from "./translations";

// Type for translation function
export type TranslationFunction = (key: string) => string;

/** Map English incident status from API to translated display label. */
export function translateIncidentStatus(
  status: string | null | undefined,
  t: TranslationFunction,
): string {
  const raw = String(status ?? "").trim();
  if (!raw) return "";
  const key = raw.toLowerCase().replace(/_/g, " ").replace(/-/g, " ");
  if (key === "in progress") return t("inProgress") || raw;
  if (key === "closed") return t("closed") || raw;
  if (key === "draft") return t("draft") || raw;
  return raw;
}

/** Map standard response option English labels to translated display labels. */
export function translateResponseOptionLabel(
  label: string | null | undefined,
  t: TranslationFunction,
): string {
  const raw = String(label ?? "").trim();
  if (!raw) return "";
  const l = raw.toLowerCase();
  if (l === "i am safe" || l.includes("am safe")) {
    return t("iAmSafe") || raw;
  }
  if (l === "i need assistance" || l.includes("need assistance")) {
    return t("iNeedAssistance") || raw;
  }
  if (l === "acknowledged") return t("acknowledged") || raw;
  if (l === "not responded" || l === "notresponded") {
    return t("notResponded") || raw;
  }
  return raw;
}

const getTranslation = (
  t: TranslationFunction,
  key: string,
  fallback: string,
): string => {
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
};

const formatDeliveryActionForDisplay = (
  value: string,
  t: TranslationFunction,
): string => {
  const normalized = String(value ?? "").trim();
  const followUpSuffix = " (Follow-up)";
  const isFollowUp = normalized.endsWith(followUpSuffix);
  const action = isFollowUp
    ? normalized.slice(0, -followUpSuffix.length)
    : normalized;

  const localizedAction =
    action === "Delivered"
      ? getTranslation(t, "delivered", action)
      : action === "Delivery Failed"
        ? getTranslation(t, "failed", action)
        : action === "Responded"
          ? getTranslation(t, "response", action)
          : action === "Comment Added"
            ? getTranslation(t, "comment", action)
            : action;

  return isFollowUp
    ? `${localizedAction} (${getTranslation(t, "followUp", "Follow-up")})`
    : localizedAction;
};

export const formatChannelForDisplay = (
  value: string,
  t: TranslationFunction,
): string => {
  const normalized = (value || "").trim().toUpperCase().replace(/_/g, " ");
  const channelKeyByValue: Record<string, string> = {
    "VOICE CALL": "voiceCall",
    VOICE: "voiceCall",
    TEAMS: "teams",
    SMS: "sms",
    WHATSAPP: "whatsapp",
    WHATAPP: "whatsapp",
    EMAIL: "email",
  };
  const key = channelKeyByValue[normalized];
  if (key) return getTranslation(t, key, normalized);
  return normalized
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
};

export interface ReportRow {
  user: string;
  channel: string;
  response: string;
  respondedOn: string;
}

export interface DetailReportRow extends ReportRow {
  incidentTitle?: string;
  incId?: number;
  userName?: string;
  dateTime?: string;
  action?: string;
  comment?: string;
}

export interface ResponseBreakdownItem {
  label: string;
  count: number;
}

export interface FollowUpActionItem {
  actionLogEntry: string;
  timestamp: string;
}

export interface SummaryReportRow {
  incidentTitle: string;
  createdOn: string;
  createdBy: string;
  status: string;
  // team?: string;
  duration: string;
  frequency: string;
  recurrencePattern: string;
  totalRecipients: number;
  deliveryRate: string;
  responseRate: string;
  safeCount: number;
  needHelpCount: number;
  notRespondedCount: number;
  message: string;
  followUps: string;
  responseBreakdown?: ResponseBreakdownItem[];
  incId?: number;
  followUpActions?: FollowUpActionItem[];
  [key: string]: any;
}

export interface MessageBlock {
  labelKey: string;
  value: string;
}

export interface ReportSectionField {
  labelKey: string;
  value: string | number;
}

export interface ReportSections {
  fieldsSection: ReportSectionField[];
  responseBreakdown: ResponseBreakdownItem[];
  textFieldsSection: MessageBlock[];
  incidentTitle: string;
}

const RESPONSE_COLUMN_IDS = new Set(["safeCount", "needHelpCount", "notRespondedCount"]);

/** Map response breakdown label to column id (for per-incident filtering) */
const responseLabelToColId = (label: string): string => {
  const lower = label.trim().toLowerCase();
  if (lower.includes("i am safe") || lower.includes("am safe")) return "safeCount";
  if (lower.includes("i need assistance") || lower.includes("need assistance")) return "needHelpCount";
  if (lower === "not responded" || lower === "notresponded") return "notRespondedCount";
  return `customResp:${label}`;
};

/**
 * Get structured report sections for an incident (document layout).
 * Same structure for UI and PDF.
 * When visibleColumns is provided, respects column selection and includes custom columns.
 */
export const getReportSectionsForIncident = (
  row: SummaryReportRow,
  incTypeId: number,
  t: TranslationFunction,
  visibleColumns?: ColumnConfig[]
): ReportSections => {
  const isSafetyCheck = incTypeId === 1;

  const buildResponseBreakdown = (): ResponseBreakdownItem[] => {
    let breakdown: ResponseBreakdownItem[] = row.responseBreakdown ?? [];

    for (const key of Object.keys(row)) {
      if (key.startsWith("customResp:")) {
        const label = key.slice("customResp:".length);
        if (!breakdown.some((rb) => rb.label === label)) {
          breakdown = [...breakdown, { label, count: row[key] ?? 0 }];
        }
      }
    }
    return breakdown;
  };

  const buildFromVisibleColumns = (): ReportSections => {
    if (!visibleColumns || visibleColumns.length === 0) return buildDefaultSections();

    const textFieldIds = new Set([
      "message", "guidance", "additionalInfo", "travelUpdate", "contactInfo", "situation",
    ]);
    const fieldsSection: ReportSectionField[] = [];

    for (const col of visibleColumns) {
      if (col.id === "incidentTitle") continue;
      if (textFieldIds.has(col.id)) continue;
      if (RESPONSE_COLUMN_IDS.has(col.id) || col.id.startsWith("customResp:")) continue;

      const val = row[col.id];
      fieldsSection.push({
        labelKey: col.labelKey,
        value: val != null ? val : "",
      });
    }

    const visibleColIds = new Set(visibleColumns.map((c) => c.id));
    const responseBreakdown: ResponseBreakdownItem[] = (row.responseBreakdown ?? [])
      .filter((item) => visibleColIds.has(responseLabelToColId(item.label)))
      .map((item) => ({ label: item.label, count: item.count }));
    const blockLabelToColId: Record<string, string> = {
      message: "message",
      guidance: "guidance",
      additionalInformation: "additionalInfo",
      travelUpdate: "travelUpdate",
      contactInformation: "contactInfo",
      situation: "situation",
    };
    const allTextBlocks = getMessageBlocksForIncidentType(row, incTypeId);
    const textFieldsSection = allTextBlocks.filter((block) => {
      const colId = blockLabelToColId[block.labelKey] ?? block.labelKey;
      return visibleColIds.has(colId);
    });
    return {
      fieldsSection,
      responseBreakdown,
      textFieldsSection,
      incidentTitle: row.incidentTitle ?? "",
    };
  };

  const buildDefaultSections = (): ReportSections => {
    const fieldsSection: ReportSectionField[] = [
      { labelKey: "status", value: row.status ?? "" },
      { labelKey: "createdOn", value: row.createdOn ?? "" },
      { labelKey: "createdBy", value: row.createdBy ?? "" },
      // { labelKey: "team", value: row.team ?? "" },
      { labelKey: "duration", value: row.duration ?? "" },
    ];

    if (isSafetyCheck) {
      fieldsSection.push(
        { labelKey: "frequency", value: row.frequency ?? "" },
        { labelKey: "recurrencePattern", value: row.recurrencePattern ?? "" },
        { labelKey: "followUps", value: row.followUps ?? "" }
      );
    }

    fieldsSection.push(
      { labelKey: "totalRecipients", value: row.totalRecipients ?? 0 },
      { labelKey: "deliveryRate", value: row.deliveryRate ?? "-" }
    );

    if (isSafetyCheck) {
      fieldsSection.push({ labelKey: "responseRate", value: row.responseRate ?? "-" });
    }

    if (!isSafetyCheck) {
      if (row.notDeliveredCount != null) {
        fieldsSection.push({ labelKey: "notDelivered", value: row.notDeliveredCount });
      }
      if (row.deliveredCount != null) {
        fieldsSection.push({ labelKey: "delivered", value: row.deliveredCount });
      }
    }

    const responseBreakdown = buildResponseBreakdown();
    const textFieldsSection = getMessageBlocksForIncidentType(row, incTypeId);
    return {
      fieldsSection,
      responseBreakdown,
      textFieldsSection,
      incidentTitle: row.incidentTitle ?? "",
    };
  };

  return visibleColumns && visibleColumns.length > 0
    ? buildFromVisibleColumns()
    : buildDefaultSections();
};

export interface MetricBlock {
  labelKey: string;
  value: string | number;
}

/** Normalize text field for display; empty/whitespace -> "-" */
const normalizeTextFieldValue = (val: unknown): string => {
  if (val == null) return "-";
  const s = String(val);
  return s.trim().length > 0 ? s : "-";
};

/**
 * Get message/guidance blocks for incident type (for Message Section)
 */
export const getMessageBlocksForIncidentType = (
  row: SummaryReportRow,
  incTypeId: number
): MessageBlock[] => {
  const blocks: MessageBlock[] = [];
  switch (incTypeId) {
    case 1:
      if (row.message) blocks.push({ labelKey: "message", value: row.message });
      break;
    case 2:
      blocks.push({ labelKey: "guidance", value: normalizeTextFieldValue(row.guidance) });
      break;
    case 3:
      blocks.push({ labelKey: "guidance", value: normalizeTextFieldValue(row.guidance) });
      blocks.push({ labelKey: "additionalInformation", value: normalizeTextFieldValue(row.additionalInfo) });
      break;
    case 4:
      blocks.push({ labelKey: "travelUpdate", value: normalizeTextFieldValue(row.travelUpdate) });
      blocks.push({ labelKey: "guidance", value: normalizeTextFieldValue(row.guidance) });
      blocks.push({ labelKey: "contactInformation", value: normalizeTextFieldValue(row.contactInfo) });
      break;
    case 5:
      blocks.push({ labelKey: "situation", value: normalizeTextFieldValue(row.situation) });
      blocks.push({ labelKey: "additionalInformation", value: normalizeTextFieldValue(row.additionalInfo) });
      break;
    default:
      if (row.message) blocks.push({ labelKey: "message", value: row.message });
  }
  return blocks;
};

/**
 * Get message/guidance blocks for detail report by incident type (for metadata section)
 */
export const getMessageBlocksForDetailReport = (
  meta: IncidentMetadata | undefined,
  incTypeId: number
): MessageBlock[] => {
  const blocks: MessageBlock[] = [];
  if (!meta) return blocks;
  switch (incTypeId) {
    case 1:
      if (meta.message) blocks.push({ labelKey: "message", value: meta.message });
      break;
    case 2:
      blocks.push({ labelKey: "guidance", value: normalizeTextFieldValue(meta.guidance) });
      break;
    case 3:
      blocks.push({ labelKey: "guidance", value: normalizeTextFieldValue(meta.guidance) });
      blocks.push({ labelKey: "additionalInformation", value: normalizeTextFieldValue(meta.additionalInfo) });
      break;
    case 4:
      blocks.push({ labelKey: "travelUpdate", value: normalizeTextFieldValue(meta.travelUpdate) });
      blocks.push({ labelKey: "guidance", value: normalizeTextFieldValue(meta.guidance) });
      blocks.push({ labelKey: "contactInformation", value: normalizeTextFieldValue(meta.contactInfo) });
      break;
    case 5:
      blocks.push({ labelKey: "situation", value: normalizeTextFieldValue(meta.situation) });
      blocks.push({ labelKey: "additionalInformation", value: normalizeTextFieldValue(meta.additionalInfo) });
      break;
    default:
      if (meta.message) blocks.push({ labelKey: "message", value: meta.message });
  }
  return blocks;
};

/**
 * Get metrics for incident (for Metrics Section)
 */
export const getMetricsForRow = (
  row: SummaryReportRow,
  incTypeId: number
): MetricBlock[] => {
  const metrics: MetricBlock[] = [
    { labelKey: "totalRecipients", value: row.totalRecipients ?? 0 },
    { labelKey: "deliveryRate", value: row.deliveryRate ?? "-" },
  ];
  if (incTypeId === 1) {
    metrics.push({ labelKey: "responseRate", value: row.responseRate ?? "-" });
    metrics.push({ labelKey: "safe", value: row.safeCount ?? 0 });
    metrics.push({ labelKey: "needHelp", value: row.needHelpCount ?? 0 });
    metrics.push({ labelKey: "notResponded", value: row.notRespondedCount ?? 0 });
    // Custom response columns
    for (const key of Object.keys(row)) {
      if (key.startsWith("customResp:")) {
        const label = key.slice("customResp:".length);
        metrics.push({ labelKey: label, value: row[key] ?? 0 });
      }
    }
  } else {
    if (row.notDeliveredCount != null) metrics.push({ labelKey: "notDelivered", value: row.notDeliveredCount });
    if (row.deliveredCount != null) metrics.push({ labelKey: "delivered", value: row.deliveredCount });
  }
  return metrics;
};

export interface SOSReportRow {
  initiatedBy?: string;
  initiatedOn?: string;
  country?: string;
  city?: string;
  department?: string;
  sentTo?: string;
  message?: string;
  messageSentOn?: string;
  firstResponder?: string;
  respondedAt?: string;
  closedStatus?: string;
  closedBy?: string;
  closedOn?: string;
  [key: string]: any;
}

/**
 * Helper function to get field from log entry (handles case sensitivity)
 */
const getField = (log: any, fieldNames: string[]): string => {
  for (const name of fieldNames) {
    if (log[name] !== undefined) return log[name] || "";
  }
  return "";
};

/**
 * Format delivery status based on DeliveryCategory and FailureReason
 */
const formatDelivery = (log: any, t: TranslationFunction): string => {
  const deliveryCategory = getField(log, ["DeliveryCategory", "deliveryCategory", "Delivery_Status"]);
  const failureReason = getField(log, ["FailureReason", "failureReason", "Failure_Reason"]);
  
  if (!deliveryCategory) return "";
  
  // If delivered, return "Delivered"
  if (deliveryCategory.toLowerCase().includes("delivered") || 
      deliveryCategory.toLowerCase() === "delivered") {
    return t("delivered");
  }
  
  // If failed, format as "Failed – <reason>"
  if (deliveryCategory.toLowerCase().includes("failed") || 
      deliveryCategory.toLowerCase() === "failed") {
    const reason = failureReason || t("unknownReason");
    return `${t("failed")} – ${reason}`;
  }
  
  // Return the category as-is if it doesn't match delivered/failed
  return deliveryCategory;
};

/**
 * Map raw DeliveryStatus (detail logs) to the Action column value.
 * Output is constrained to: Delivered / Responded / Comment Added / Delivery Failed.
 *
 * Per requirements, unknown statuses default to Delivered.
 */
const mapDeliveryStatusToAction = (raw: unknown): string => {
  const status = String(raw ?? "").trim().toUpperCase();
  if (!status) return "Delivered";

  if (status === "TEAMS_COMMENT") return "Comment Added";

  if (
    status === "PHONE_NUM_NOT_FOUND" ||
    status === "EMAIL_NOT_FOUND" ||
    status === "SEND_FAILED" ||
    status === "FAILED"
  ) {
    return "Delivery Failed";
  }

  if (
    status === "SEND_SUCCESS" ||
    status === "CALL_CREATED" ||
    status === "CALL_CREATED_SUCCESS" ||
    status === "SENT_TO_WHATSAPP" ||
    status === "SEND_TO_CALL_INITIATED" ||
    status === "SENT_TO_EMAIL"
  ) {
    return "Delivered";
  }

  if (status === "BUTTON_CLICKED" || status === "LINK_CLICKED") return "Responded";

  return "Delivered";
};

/** Raw YES/NO from UserResponse for voice IVR keypress detection */
const isVoiceCallYesNoUserResponse = (rawUserResponse: string): boolean => {
  const u = String(rawUserResponse ?? "").trim().toUpperCase();
  return u === "YES" || u === "NO";
};

/**
 * Voice call logs may carry DeliveryStatus that maps to Delivered even after the user pressed YES/NO.
 * In that case Action should be Responded (same label as link/button clicks).
 */
const applyVoiceCallRespondedAction = (
  actionCategory: string,
  channelRaw: string,
  rawUserResponse: string
): string => {
  const channelUpper = String(channelRaw || "").trim().toUpperCase();
  if (channelUpper !== "VOICE_CALL") return actionCategory;
  if (actionCategory !== "Delivered") return actionCategory;
  if (!isVoiceCallYesNoUserResponse(rawUserResponse)) return actionCategory;
  return "Responded";
};

/**
 * Format date to DD-MM-YYYY HH:MM (24-11-2025 07:55)
 */
const formatDateOnly = (dateValue: any): string => {
  if (!dateValue) return "";
  
  try {
    // Convert to string and trim
    const dateStr = String(dateValue).trim();
    if (!dateStr || dateStr === "null" || dateStr === "undefined" || dateStr === "N/A") {
      return "";
    }
    
    // If the date string contains a space, extract date and time parts
    // Example: "24-11-2025 07:55:01" -> "11-24-2025 07:55" (MM-DD-YYYY)
    if (dateStr.includes(" ")) {
      const parts = dateStr.split(" ");
      const datePart = parts[0].trim();
      // time may include an AM/PM token, so re-join the remainder
      const timePart = parts.slice(1).join(" ").trim();
      
      // Check if date matches DD-MM-YYYY pattern and convert to MM-DD-YYYY
      const ddmmyyyyPattern = /^(\d{2})-(\d{2})-(\d{4})$/;
      const match = datePart.match(ddmmyyyyPattern);
      if (match) {
        const [, day, month, year] = match;
        const formattedDate = `${month}-${day}-${year}`; // MM-DD-YYYY
        // If time exists, format it to HH:MM (remove seconds)
        if (timePart) {
          // Supports:
          // - 24-hour: "07:55", "07:55:01"
          // - 12-hour: "4:29 AM", "04:29 PM", "4:29:30 am"
          const timeMatch = timePart.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
          if (timeMatch) {
            let hours = parseInt(timeMatch[1], 10);
            const minutes = timeMatch[2];
            const ampm = (timeMatch[4] || "").toUpperCase();

            if (ampm === "AM" || ampm === "PM") {
              if (ampm === "AM" && hours === 12) hours = 0;
              if (ampm === "PM" && hours < 12) hours += 12;
            }

            const hh = String(hours).padStart(2, "0");
            return `${formattedDate} ${hh}:${minutes}`;
          }
          return formattedDate; // Return date only if time format is invalid
        }
        return formattedDate; // Return date only if no time
      }
    }
    
    // If it's already a Date object
    if (dateValue instanceof Date) {
      if (isNaN(dateValue.getTime())) {
        return "";
      }
      const day = String(dateValue.getDate()).padStart(2, "0");
      const month = String(dateValue.getMonth() + 1).padStart(2, "0");
      const year = dateValue.getFullYear();
      const hours = String(dateValue.getHours()).padStart(2, "0");
      const minutes = String(dateValue.getMinutes()).padStart(2, "0");
      return `${month}-${day}-${year} ${hours}:${minutes}`; // MM-DD-YYYY
    }
    
    // Try parsing as Date from ISO or other standard formats
    const parsedDate = new Date(dateStr);
    if (!isNaN(parsedDate.getTime())) {
      const day = String(parsedDate.getDate()).padStart(2, "0");
      const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
      const year = parsedDate.getFullYear();
      const hours = String(parsedDate.getHours()).padStart(2, "0");
      const minutes = String(parsedDate.getMinutes()).padStart(2, "0");
      return `${month}-${day}-${year} ${hours}:${minutes}`; // MM-DD-YYYY
    }
    
    // If we get here, return empty string
    return "";
  } catch (error) {
    console.error("Error formatting date:", error, "dateValue:", dateValue);
    return "";
  }
};

/**
 * Transform message activity log data to report rows
 */
export const transformToReportRows = (messageActivityLog: any[], t: TranslationFunction): ReportRow[] => {
  if (!messageActivityLog || !Array.isArray(messageActivityLog)) {
    return [];
  }

  // First, transform all logs to rows with a temporary flag and timestamp for sorting
  type RowWithFlag = ReportRow & {
    hasResponded: boolean;
    timestamp: number;
    messageSentDateTime?: string;
    messageType?: string;
  };
  
  const allRows: RowWithFlag[] = messageActivityLog.map((log: any) => {
    const user = getField(log, ["user_name", "UserName", "userName"]);
    const channelRaw = getField(log, ["MessageSentVia", "messageSentVia", "Channel"]);
    const respondedOnRaw = getField(log, ["UserRespondAt", "userRespondAt", "RespondedAt"]);
    const messageType = getField(log, ["MessageType", "messageType", "message_type"]);
    const messageSentRaw = getField(log, [
      "MessageSendDateTime",
      "messageSentDateTime",
      "MessageSentDateTime",
      "MessageSentOn",
      "messageSentOn",
      "MessageSentAt",
      "messageSentAt",
    ]);
    let response = getField(log, ["UserResponse", "userResponse", "Response"]) || "";
    
    // Transform response for SMS, WhatsApp, and Email channels
    // If channel is SMS, WhatsApp, or Email and response is YES/NO, map to appropriate text
    const channelUpper = String(channelRaw || "").toUpperCase();
    const responseUpper = String(response || "").toUpperCase().trim();
    
    if (
      (channelUpper === "SMS" ||
        channelUpper === "WHATSAPP" ||
        channelUpper === "WHATAPP" ||
        channelUpper === "EMAIL" ||
        channelUpper === "VOICE_CALL") &&
      responseUpper
    ) {
      if (responseUpper === "YES") {
        response = t("iAmSafe");
      } else if (responseUpper === "NO") {
        response = t("iNeedAssistance");
      }
      // If response is neither YES nor NO, keep the original response
    }
    
    // Format the respondedOn date
    let respondedOn = "";
    const messageSentDateTime = messageSentRaw ? formatDateOnly(messageSentRaw) : "";
    let timestamp = 0;
    if (respondedOnRaw) {
      respondedOn = formatDateOnly(respondedOnRaw);
      // Parse timestamp for sorting (convert to Date and get time)
      try {
        const dateStr = String(respondedOnRaw).trim();
        const parsedDate = new Date(dateStr);
        if (!isNaN(parsedDate.getTime())) {
          timestamp = parsedDate.getTime();
        }
      } catch (e) {
        // If parsing fails, timestamp remains 0
      }
    }
    
    // Check if user has responded
    const hasResponded: boolean = !!(
      respondedOnRaw &&
      respondedOnRaw.toString().trim() !== "" &&
      response &&
      response.toLowerCase() !== "not responded"
    );
    
    // Channel should only show if user has responded
    const channel = hasResponded ? (channelRaw || "") : "";
    // Action: Delivery Status only (Delivered, Failed), NOT message type (Follow-up, onetime)
    const deliveryCategoryFormatted = formatDelivery(log, t);
    const deliveryStatus = deliveryCategoryFormatted || "";

    return {
      user: user || "",
      channel: channel=="Whatsapp"?"WhatsApp":channel,
      response: response || "",
      respondedOn: respondedOn,
      messageSentDateTime,
      messageType: messageType || "",
      deliveryStatus,
      hasResponded: hasResponded,
      timestamp: timestamp,
    };
  });

  // Group rows by user
  const userGroups = new Map<string, RowWithFlag[]>();
  
  allRows.forEach((row) => {
    if (!row.user) return;
    
    if (!userGroups.has(row.user)) {
      userGroups.set(row.user, []);
    }
    userGroups.get(row.user)!.push(row);
  });

  // For each user, keep only the latest responded row, or the latest row with a blank response when none exists
  const filteredRows: ReportRow[] = [];
  
  userGroups.forEach((rows) => {
    // Check if user has any responded rows
    const respondedRows = rows.filter(row => row.hasResponded);
    
    if (respondedRows.length > 0) {
      // User has responded - sort by timestamp (descending) and pick the latest one
      respondedRows.sort((a, b) => b.timestamp - a.timestamp);
      const latestResponse = respondedRows[0];
      const { hasResponded, timestamp, ...rowWithoutFlags } = latestResponse;
      filteredRows.push(rowWithoutFlags);
    } else {
      // User has not responded - include only one "Not responded" row
      const notRespondedRow = rows.find(row => !row.hasResponded);
      if (notRespondedRow) {
        const { hasResponded, timestamp, ...rowWithoutFlags } = notRespondedRow;
        filteredRows.push(rowWithoutFlags);
      }
    }
  });

  return filteredRows;
};

/**
 * Calculate statistics from report rows
 */
const calculateStatistics = (reportRows: ReportRow[]) => {
  const totalUsers = reportRows.length;
  let needHelp = 0;
  let safe = 0;
  let notResponded = 0;

  reportRows.forEach((row) => {
    const response = row.response.toLowerCase();
    if (response.includes("i need assistance") || response.includes("need assistance")) {
      needHelp++;
    } else if (response.includes("i am safe") || response.includes("am safe")) {
      safe++;
    } else if (response.includes("not responded") || response === "not responded") {
      notResponded++;
    }
  });

  return { totalUsers, needHelp, safe, notResponded };
};

/**
 * Export report data to Excel
 */
export const exportToExcel = (
  reportRows: ReportRow[],
  incidentTitle: string,
  incident: any | undefined,
  t: TranslationFunction
): void => {
  try {
    // Calculate statistics
    const stats = calculateStatistics(reportRows);

    // Create workbook
    const workbook = XLSX.utils.book_new();

    // Sheet 1: Summary - Title and subtitle start from column 3 (C) for left spacing
    const summaryData: any[] = [
      [null, null, incidentTitle || t("safetyCheckReport")], // Start from column 3
    ];

    // Add subtitle if available (no gap between title and subtitle)
    if (incident?.createdBy || incident?.startDate) {
      let subtitle = "";
      if (incident.createdBy) {
        subtitle = `${t("initiatedBy")} ${incident.createdBy}`;
      }
      if (incident.startDate) {
        try {
          const startDate = new Date(incident.startDate);
          const formattedDate = formatedDate("mmm dd, yyyy", startDate as any, false);
          subtitle += subtitle ? ` ${t("on")} ${formattedDate}` : `${t("initiatedOn")} ${formattedDate}`;
        } catch (e) {
          // If date parsing fails, skip date
        }
      }
      if (subtitle) {
        summaryData.push([null, null, subtitle]); // Start from column 3
      }
      summaryData.push([]); // Empty row before statistics table
    } else {
      summaryData.push([]); // Empty row before statistics table if no subtitle
    }

    // Add statistics (starting from column 1)
    summaryData.push([`${t("totalUsersNotified")}:`, stats.totalUsers]);
    summaryData.push([`${t("needHelp")}:`, stats.needHelp]);
    summaryData.push([`${t("notResponded")}:`, stats.notResponded]);
    summaryData.push([`${t("safe")}:`, stats.safe]);

    const summaryWorksheet = XLSX.utils.aoa_to_sheet(summaryData);
    summaryWorksheet["!cols"] = [{ wch: 25 }, { wch: 15 }];
    
    // Set compact row heights and styling to match PDF
    summaryWorksheet["!rows"] = [];
    const statsStartRow = summaryData.length - 4; // Statistics start 4 rows from the end
    
    for (let i = 0; i < summaryData.length; i++) {
      // Set row height
      summaryWorksheet["!rows"][i] = {
        hpt: i >= statsStartRow ? 15 : 20, // Compact for statistics rows
      };
      
      // Apply styling for title row (row 0) - light grey background like PDF header, starting from column 3
      if (i === 0 && summaryData[i] && summaryData[i][2]) {
        const cellC = XLSX.utils.encode_cell({ r: i, c: 2 }); // Column 3 (index 2)
        if (summaryWorksheet[cellC]) {
          summaryWorksheet[cellC].s = {
            fill: { fgColor: { rgb: "F0F0F0" } }, // Light grey background
            font: { bold: true, sz: 14 }, // Bold and larger font
            alignment: { horizontal: "left", vertical: "center" },
          };
        }
        // Apply grey background starting from column 3 (text column) and extending 2 more columns after
        for (let col = 2; col <= 4; col++) { // Columns C, D, E (index 2, 3, 4)
          const cell = XLSX.utils.encode_cell({ r: i, c: col });
          if (!summaryWorksheet[cell]) {
            summaryWorksheet[cell] = { t: "s", v: "" };
          }
          if (!summaryWorksheet[cell].s) {
            summaryWorksheet[cell].s = {};
          }
          summaryWorksheet[cell].s.fill = { fgColor: { rgb: "F0F0F0" } };
        }
      }
      
      // Apply styling for subtitle row - light grey background like PDF header, starting from column 3
      const subtitleRowIndex = summaryData.findIndex((row, idx) => 
        idx > 0 && row && row[2] && typeof row[2] === "string" && row[2].includes("Initiated by")
      );
      if (i === subtitleRowIndex && subtitleRowIndex > 0) {
        const cellC = XLSX.utils.encode_cell({ r: i, c: 2 }); // Column 3 (index 2)
        if (summaryWorksheet[cellC]) {
          summaryWorksheet[cellC].s = {
            fill: { fgColor: { rgb: "F0F0F0" } }, // Light grey background
            font: { bold: false, sz: 11 }, // Regular font, smaller size
            alignment: { horizontal: "left", vertical: "center" },
          };
        }
        // Apply grey background starting from column 3 (text column) and extending 2 more columns after
        for (let col = 2; col <= 4; col++) { // Columns C, D, E (index 2, 3, 4)
          const cell = XLSX.utils.encode_cell({ r: i, c: col });
          if (!summaryWorksheet[cell]) {
            summaryWorksheet[cell] = { t: "s", v: "" };
          }
          if (!summaryWorksheet[cell].s) {
            summaryWorksheet[cell].s = {};
          }
          summaryWorksheet[cell].s.fill = { fgColor: { rgb: "F0F0F0" } };
        }
      }
      
      // Apply styling for statistics rows to match PDF (light grey left column, white right column)
      if (i >= statsStartRow) {
        const cellA = XLSX.utils.encode_cell({ r: i, c: 0 }); // Column A (labels)
        const cellB = XLSX.utils.encode_cell({ r: i, c: 1 }); // Column B (values)
        
        // Ensure cells exist, then apply styles
        if (!summaryWorksheet[cellA]) {
          summaryWorksheet[cellA] = { t: "s", v: summaryData[i][0] };
        }
        if (!summaryWorksheet[cellB]) {
          summaryWorksheet[cellB] = { t: typeof summaryData[i][1] === "number" ? "n" : "s", v: summaryData[i][1] };
        }
        
        // Left column (labels): Light grey background (#F0F0F0 = RGB 240,240,240), bold, left-aligned, with borders
        summaryWorksheet[cellA].s = {
          fill: { fgColor: { rgb: "F0F0F0" } },
          font: { bold: true },
          alignment: { horizontal: "left", vertical: "center" },
          border: {
            top: { style: "thin", color: { rgb: "C8C8C8" } },
            bottom: { style: "thin", color: { rgb: "C8C8C8" } },
            left: { style: "thin", color: { rgb: "C8C8C8" } },
            right: { style: "thin", color: { rgb: "C8C8C8" } },
          },
        };
        
        // Right column (values): White background, right-aligned, with borders
        summaryWorksheet[cellB].s = {
          fill: { fgColor: { rgb: "FFFFFF" } },
          font: { bold: false },
          alignment: { horizontal: "right", vertical: "center" },
          border: {
            top: { style: "thin", color: { rgb: "C8C8C8" } },
            bottom: { style: "thin", color: { rgb: "C8C8C8" } },
            left: { style: "thin", color: { rgb: "C8C8C8" } },
            right: { style: "thin", color: { rgb: "C8C8C8" } },
          },
        };
      }
    }
    
    XLSX.utils.book_append_sheet(workbook, summaryWorksheet, t("summary"));

    // Sheet 2: Detailed Report
    const headers = [t("name"), t("channel"), t("response"), t("respondedOn")];
    const rows = reportRows.map((row) => [
      row.user,
      row.channel,
      row.response,
      row.respondedOn,
    ]);

    const detailsWorksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    detailsWorksheet["!cols"] = [
      { wch: 30 }, // User
      { wch: 20 }, // Channel
      { wch: 35 }, // Response
      { wch: 20 }, // Responded On
    ];
    XLSX.utils.book_append_sheet(workbook, detailsWorksheet, t("detailedReport"));

    // Generate filename
    const safeFileName = (incidentTitle || t("report")).replace(/[\\/:*?"<>|]/g, "_");
    
    // Download file
    XLSX.writeFile(workbook, `${safeFileName}.xlsx`);
  } catch (error) {
    console.error("Error exporting to Excel:", error);
    throw error;
  }
};



 const formatLocalRespondedOn = (value: string): string => {
    if (!value) return "";

    // Handle formatted string from report rows: "MM-DD-YYYY HH:MM"
    const match = value.match(
      /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})$/
    );

    try {
      if (match) {
        const [, month, day, year, hours, minutes] = match;
        // Treat this time as UTC
        const utcDate = new Date(
          Date.UTC(
            parseInt(year, 10),
            parseInt(month, 10) - 1,
            parseInt(day, 10),
            parseInt(hours, 10),
            parseInt(minutes, 10)
          )
        );

        // Convert to local time and format as "MM-DD-YYYY h:mm AM/PM"
        const local = new Date(utcDate.getTime());
        const mm = String(local.getMonth() + 1).padStart(2, "0");
        const dd = String(local.getDate()).padStart(2, "0");
        const yyyy = local.getFullYear();
        let hrs = local.getHours();
        const mins = String(local.getMinutes()).padStart(2, "0");
        const ampm = hrs >= 12 ? "PM" : "AM";
        hrs = hrs % 12;
        if (hrs === 0) hrs = 12;
        return `${mm}-${dd}-${yyyy} ${hrs}:${mins} ${ampm}`;
      }

      // Fallback: let JS parse (handles ISO strings with timezone/Z correctly)
      const date = new Date(value);
      if (isNaN(date.getTime())) {
        return value;
      }

      const mm = String(date.getMonth() + 1).padStart(2, "0");
      const dd = String(date.getDate()).padStart(2, "0");
      const yyyy = date.getFullYear();
      let hrs = date.getHours();
      const mins = String(date.getMinutes()).padStart(2, "0");
      const ampm = hrs >= 12 ? "PM" : "AM";
      hrs = hrs % 12;
      if (hrs === 0) hrs = 12;
      return `${mm}-${dd}-${yyyy} ${hrs}:${mins} ${ampm}`;
    } catch {
      return value;
    }
  };

/**
 * Export report data to PDF
 */
export const exportToPDF = (
  reportRows: ReportRow[],
  incidentTitle: string,
  incident: any | undefined,
  t: TranslationFunction
): void => {
  try {
    // Calculate statistics
    const stats = calculateStatistics(reportRows);

    // Create PDF document (portrait for first page)
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    // Function to draw header on any page
    const drawHeader = (pdfDoc: any) => {
      const pageWidth = pdfDoc.internal.pageSize.getWidth();
      const pageHeight = pdfDoc.internal.pageSize.getHeight();
      
      // Header background
      pdfDoc.setFillColor(240, 240, 240);
      pdfDoc.rect(0, 0, pageWidth, 40, "F");

      // Title - centered in grey header
      pdfDoc.setFontSize(20);
      pdfDoc.setFont("helvetica", "bold");
      const titleText = incidentTitle || t("safetyCheckReport");
      const titleWidth = pdfDoc.getTextWidth(titleText);
      pdfDoc.text(titleText, (pageWidth - titleWidth) / 2, 20); // Centered

      // Subtitle (Initiated by and date) - centered in grey header
      if (incident?.createdBy || incident?.startDate) {
        pdfDoc.setFontSize(12);
        pdfDoc.setFont("helvetica", "normal");
        let subtitle = "";
        if (incident.createdBy) {
          subtitle = `${t("initiatedBy")} ${incident.createdBy}`;
        }
        if (incident.startDate) {
          try {
            const startDate = new Date(incident.startDate);
            const formattedDate = formatedDate("mmm dd, yyyy", startDate as any, false);
            subtitle += subtitle ? ` ${t("on")} ${formattedDate}` : `${t("initiatedOn")} ${formattedDate}`;
          } catch (e) {
            // If date parsing fails, skip date
          }
        }
        if (subtitle) {
          const subtitleWidth = pdfDoc.getTextWidth(subtitle);
          pdfDoc.text(subtitle, (pageWidth - subtitleWidth) / 2, 30); // Centered
        }
      }
    };

    // ===== FIRST PAGE: SUMMARY =====
    drawHeader(doc);

    // Summary table - matching reference style: light grey left column, white right column
    const summaryTableData = [
      [t("totalUsersNotified"), stats.totalUsers.toString()],
      [t("needHelp"), stats.needHelp.toString()],
      [t("notResponded"), stats.notResponded.toString()],
      [t("safe"), stats.safe.toString()],
    ];

    autoTable(doc, {
      startY: 50,
      body: summaryTableData,
      styles: {
        fontSize: 12,
        cellPadding: 5, // Padding for proper spacing
        lineColor: [200, 200, 200], // Light grey borders
        lineWidth: 0.1,
        textColor: [0, 0, 0],
      },
      columnStyles: {
        0: { 
          cellWidth: 50, 
          fontStyle: "bold", 
          halign: "left",
          fillColor: [240, 240, 240], // Light grey background for ALL cells in left column
        },
        1: { 
          //cellWidth: 50, 
          halign: "right",
          fillColor: [255, 255, 255], // White background for ALL cells in right column
        },
      },
      margin: { left: 14, right: 14 }, // Centered table with equal margins
      showHead: false,
      theme: "grid", // Grid theme shows horizontal and vertical borders
      tableLineColor: [200, 200, 200],
      tableLineWidth: 0.1,
    });

    // ===== SECOND PAGE: DETAILED TABLE =====
    doc.addPage("a4", "landscape");

    // Draw header on second page
    drawHeader(doc);

    // Define column headers in the specified order
    const headers = [[t("name"), t("channel"), t("response"), t("respondedOn")]];
    
    // Transform rows to array format
    const rows = reportRows.map((row) => [
      row.user,
      row.channel,
      row.response,
      formatLocalRespondedOn(row.respondedOn),
    ]);

    // Add detailed table with light grey header (matching the image)
    autoTable(doc, {
      head: headers,
      body: rows,
      startY: 45,
      styles: {
        fontSize: 9,
        cellPadding: 5,
        overflow: "linebreak", // Allow text wrapping instead of truncation
        lineColor: [200, 200, 200], // Light grey grid lines
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [240, 240, 240], // Light grey background like the image
        textColor: [0, 0, 0], // Black text
        fontStyle: "bold",
        fontSize: 9, // Same font size as body rows
        cellPadding: 5, // Same padding as body rows
        lineColor: [200, 200, 200],
        lineWidth: 0.1,
      },
      columnStyles: {
        0: { cellWidth: 50 }, // User - needs space for names
        1: { cellWidth: 35 }, // Channel - like "TEAMS", "SMS"
        2: { cellWidth: 40 }, // Response - longer text like "I need assistance"
        3: { cellWidth: 50 }, // Responded On - date only (DD-MM-YYYY)
      },
      margin: { top: 45, left: 14, right: 14 },
      alternateRowStyles: {
        fillColor: [255, 255, 255], // White rows
      },
      theme: "grid", // Add grid lines
      didDrawPage: (data: any) => {
        // Draw header on every new page (including auto-generated pages)
        drawHeader(data.doc);
      },
    });

    // Generate filename
    const safeFileName = (incidentTitle || t("report")).replace(/[\\/:*?"<>|]/g, "_");
    
    // Save PDF
    doc.save(`${safeFileName}.pdf`);
  } catch (error) {
    console.error("Error exporting to PDF:", error);
    throw error;
  }
};

const STANDARD_RESPONSE_TEXTS = new Set([
  "i am safe",
  "i need assistance",
  "need assistance",
  "not responded",
]);

const isCustomResponse = (text: string): boolean => {
  if (!text || typeof text !== "string") return false;
  const normalized = text.trim().toLowerCase();
  return !STANDARD_RESPONSE_TEXTS.has(normalized);
};

/**
 * Build recurring description (matches ExportIncComp / Incident tab export)
 */
const buildRecurrencePattern = (
  inc: any,
  t: TranslationFunction,
  language: Language,
): string => {
  const isRecurring =
    String(inc.incType || inc.incSubType || "")
      .toLowerCase()
      .indexOf("recurring") > -1;
  if (!isRecurring) return t("no") || "No";
  const occursEveryStr = String(
    inc.occursEvery ?? inc.incData?.occursEvery ?? ""
  ).trim();
  if (!occursEveryStr) return inc.recurrencePattern || t("recurring") || "Recurring";
  const dayMap: Record<string, string> = {
    "1": t("monday") || "Monday",
    "2": t("tuesday") || "Tuesday",
    "3": t("wednesday") || "Wednesday",
    "4": t("thursday") || "Thursday",
    "5": t("friday") || "Friday",
    "6": t("saturday") || "Saturday",
    "7": t("sunday") || "Sunday",
  };
  const occursEveryList = occursEveryStr
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean)
    .map((d) => dayMap[d] || d);
  const endDateRaw = inc.endDate ?? inc.incData?.endDate ?? "";
  const endDateFormatted = endDateRaw
    ? formatDateForLocale(endDateRaw, language)
    : "";
  return `${t("repeatEvery") || "Repeat every"} ${occursEveryList.join(", ")}${
    endDateFormatted ? ` ${t("until") || "until"} ${endDateFormatted}` : ""
  }`;
};

/**
 * Build follow-up summary (matches ExportIncComp / Incident tab export)
 */
const buildFollowUpSummary = (inc: any, t: TranslationFunction): string => {
  const enabled =
    inc.EnableSendReminders === true ||
    inc.EnableSendReminders === 1 ||
    inc.incData?.EnableSendReminders === true ||
    inc.incData?.EnableSendReminders === 1;
  if (!enabled) return "-";
  const count = inc.SendRemindersCount ?? inc.incData?.SendRemindersCount;
  const time = inc.SendRemindersTime ?? inc.incData?.SendRemindersTime;
  if (count != null && time != null) {
    const safeT = (key: string): string | undefined => {
      const v = t(key);
      if (!v || typeof v !== "string") return undefined;
      const trimmed = v.trim();
      if (!trimmed || trimmed === key) return undefined;
      return trimmed;
    };

    const followUpLabel =
      Number(count) === 1
        ? safeT("followUpMessage") || "follow-up message"
        : safeT("followUpMessages") || "follow-up messages";
    const minuteLabel =
      Number(time) === 1
        ? safeT("minute") || "minute"
        : safeT("minutes") || "minutes";
    const everyLabel = safeT("every") || "every";

    return `${count} ${followUpLabel} ${everyLabel.toLowerCase()} ${time} ${minuteLabel}`;
  }
  return "-";
};

/** Get content fields from incident, matching ExportIncComp / getIncDataToCopyInc structure. */
const getIncContentFields = (inc: any) => {
  const incData = inc?.incData ?? {};
  return {
    guidance: (incData.guidance ?? incData.incGuidance ?? inc.guidance ?? inc.incGuidance ?? "").replace(/\\n/g, "\n"),
    additionalInfo: (incData.additionalInfo ?? inc.additionalInfo ?? "").replace(/\\n/g, "\n"),
    travelUpdate: incData.travelUpdate ?? inc.travelUpdate ?? "",
    contactInfo: (incData.contactInfo ?? inc.contactInfo ?? "").replace(/\\n/g, "\n"),
    situation: (incData.situation ?? inc.situation ?? "").replace(/\\n/g, "\n"),
  };
};

/**
 * Transform incidents to summary report rows
 * @param incTypeId - When 1 (Safety Check): includes message, responseRate, safeCount, needHelpCount, notRespondedCount, followUps, custom responses.
 *                    When 2-5: type-specific columns - SAS: guidance; IBS: guidance, additionalInfo; TAS: travelUpdate, guidance, contactInfo; SNS: situation, additionalInfo.
 */
export const transformIncidentsToSummaryRows = (
  incidents: any[],
  t: TranslationFunction,
  incTypeId: number = 1,
  language: string = "en-us",
): SummaryReportRow[] => {
  if (!incidents || !Array.isArray(incidents)) return [];
  const isSafetyCheck = incTypeId === 1;
  const localeLang = language as Language;
  return incidents.map((inc) => {
    // Use the same base as dashboard "Not responded" derivation:
    // dashboard/polling prefer `selectedMembersCount` when available.
    const totalSelected = inc.selectedMembersCount ?? inc.membersCount ?? 0;
    const totalRecipients = totalSelected;
    const deliveredCount = inc.messageDeliveredCount ?? inc.deliveredCount ?? 0;
    const notDeliveredCount = inc.notDeliveredCount ?? 0;
    const deliveryRate =
      totalRecipients > 0
        ? `${Math.floor((deliveredCount / totalRecipients) * 100)}%`
        : "-";
    const frequency =
      inc.incType === "recurringIncident" || inc.incType === "recurring"
        ? t("recurring") || "Recurring"
        : t("oneTime") || "One time";
    let createdOn = "";
    if (inc.startDate) {
      try {
        const d = new Date(inc.startDate);
        if (isNaN(d.getTime())) {
          createdOn = String(inc.startDate);
        } else {
          createdOn = formatDateForLocale(d, localeLang);
        }
      } catch {
        createdOn = String(inc.startDate);
      }
    }
    const recurrencePattern = buildRecurrencePattern(inc, t, localeLang);
    const followUps = buildFollowUpSummary(inc, t);
    const content = getIncContentFields(inc);
    // Safety Check: replace placeholders in message like Excel export
    let messageValue = content.guidance;
    if (isSafetyCheck && messageValue) {
      const creatorName = inc.incData?.incCreatedByName ?? inc.createdBy ?? "";
      const incTitle = inc.incData?.incTitle ?? inc.title ?? "";
      messageValue = messageValue
        .replace(/<IncidentCreator>/g, String(creatorName))
        .replace(/<IncidentTitle>/g, String(incTitle));
    }

    const incIdVal = inc.incId != null ? Number(inc.incId) : undefined;
    const followUpActionsVal: FollowUpActionItem[] | undefined = isSafetyCheck && followUps
      ? [{ actionLogEntry: followUps, timestamp: "-" }]
      : undefined;

    const row: SummaryReportRow = {
      incidentTitle: inc.title || "",
      createdOn,
      createdBy: inc.createdBy || "",
      status: translateIncidentStatus(inc.status || "", t),
      // team: inc.teamName || "",
      duration: formatDurationAbbreviation(inc.duration || "", t, language),
      frequency,
      recurrencePattern,
      totalRecipients: Number(totalRecipients) || 0,
      deliveryRate,
      // Safety Check: message from guidance with placeholders replaced (matches Excel)
      message: isSafetyCheck ? messageValue : "",
      // Safety Check specific
      responseRate: isSafetyCheck ? (inc.responsePercentage || "") : "",
      // For Safety Check, we will overwrite these from `responses[].users.length`
      // (dashboard logic) once responses are normalized below.
      safeCount: isSafetyCheck ? 0 : 0,
      needHelpCount: isSafetyCheck ? 0 : 0,
      notRespondedCount: isSafetyCheck ? Math.max(0, Number(totalSelected) || 0) : 0,
      followUps: isSafetyCheck ? followUps : "",
      incId: incIdVal,
      followUpActions: followUpActionsVal,
      // Non-Safety Check: delivery counts
      notDeliveredCount: isSafetyCheck ? 0 : notDeliveredCount,
      deliveredCount: isSafetyCheck ? 0 : deliveredCount,
      // Type-specific content (matches Excel export per type)
      guidance: content.guidance,
      additionalInfo: content.additionalInfo,
      travelUpdate: content.travelUpdate,
      contactInfo: content.contactInfo,
      situation: content.situation,
    };
    // Add custom response columns and responseBreakdown (from manage responses) - Safety Check only
    if (isSafetyCheck) {
      let responses = inc.responses;
      if ((!responses || !Array.isArray(responses) || responses.length === 0) && (inc.responseOptions || inc.incData?.responseOptions)) {
        try {
          const optsRaw = inc.responseOptions ?? inc.incData?.responseOptions;
          const opts = typeof optsRaw === "string" ? JSON.parse(optsRaw) : Array.isArray(optsRaw) ? optsRaw : [];
          responses = (opts || []).map((o: any) => ({
            responseText: o.option ?? o.responseText ?? "",
            responseCount: 0,
          })).filter((r: any) => r.responseText);
        } catch {
          responses = [];
        }
      }

      // Derive counts from `responses[].users.length` (dashboard logic),
      // falling back to `responseCount` when `users` is missing.
      const getRespCount = (resp: any): number => {
        if (resp && Array.isArray(resp.users)) return resp.users.length;
        return typeof resp?.responseCount === "number" ? resp.responseCount : 0;
      };
      const isSafeLabel = (label: string): boolean => {
        const l = label.trim().toLowerCase();
        return l.includes("i am safe") || l.includes("am safe");
      };
      const isNeedHelpLabel = (label: string): boolean => {
        const l = label.trim().toLowerCase();
        return l.includes("i need assistance") || l.includes("need assistance");
      };

      let derivedSafeCount = 0;
      let derivedNeedHelpCount = 0;
      if (responses && Array.isArray(responses)) {
        for (const resp of responses) {
          const text = resp?.responseText;
          if (!text || typeof text !== "string") continue;
          const c = getRespCount(resp);
          if (isSafeLabel(text)) derivedSafeCount += c;
          else if (isNeedHelpLabel(text)) derivedNeedHelpCount += c;
        }
      }
      const derivedNotRespondedCount = Math.max(
        0,
        (Number(totalSelected) || 0) - derivedSafeCount - derivedNeedHelpCount
      );

      row.safeCount = derivedSafeCount;
      row.needHelpCount = derivedNeedHelpCount;
      row.notRespondedCount = derivedNotRespondedCount;

      const responseBreakdown: { label: string; count: number }[] = [];
      const notRespondedVariants = ["not responded", "notresponded"];
      let hasNotResponded = false;

      if (responses && Array.isArray(responses)) {
        for (const resp of responses) {
          const text = resp?.responseText;
          if (text && typeof text === "string") {
            const normalized = text.trim().toLowerCase();
            const isNotRespondedVariant = notRespondedVariants.includes(normalized);
            if (isNotRespondedVariant) {
              hasNotResponded = true;
            }
            responseBreakdown.push({
              label: translateResponseOptionLabel(text, t),
              // Match dashboard: standard buckets come from derived counts
              count: isNotRespondedVariant
                ? derivedNotRespondedCount
                : isSafeLabel(text)
                  ? derivedSafeCount
                  : isNeedHelpLabel(text)
                    ? derivedNeedHelpCount
                    : typeof resp.responseCount === "number"
                      ? resp.responseCount
                      : 0,
            });
            if (text && isCustomResponse(text)) {
              const colId = `customResp:${text}`;
              row[colId] = typeof resp.responseCount === "number" ? resp.responseCount : 0;
            }
          }
        }
      }
      if (!hasNotResponded) {
        responseBreakdown.push({
          label: t("notResponded") || "Not responded",
          count: derivedNotRespondedCount,
        });
      }
      row.responseBreakdown = responseBreakdown;
    } else {
      // Types 2-5: build response breakdown (Acknowledged, Prepared, etc.) - matches IncidentCardFluent
      let responses = inc.responses;
      if ((!responses || !Array.isArray(responses) || responses.length === 0) && (inc.responseOptions || inc.incData?.responseOptions)) {
        try {
          const optsRaw = inc.responseOptions ?? inc.incData?.responseOptions;
          const opts = typeof optsRaw === "string" ? JSON.parse(optsRaw) : Array.isArray(optsRaw) ? optsRaw : [];
          responses = (opts || []).map((o: any) => ({
            responseText: o.option ?? o.responseText ?? "",
            responseCount: 0,
          })).filter((r: any) => r.responseText);
        } catch {
          responses = [];
        }
      }
      if (!responses || responses.length === 0) {
        responses = [{ responseText: "Acknowledged", responseCount: 0 }];
      }
      const responseBreakdown: { label: string; count: number }[] = [];
      for (const resp of responses) {
        const text = resp?.responseText;
        if (text && typeof text === "string") {
          responseBreakdown.push({
            label: translateResponseOptionLabel(text, t),
            count: typeof resp.responseCount === "number" ? resp.responseCount : 0,
          });
          row[`customResp:${text}`] = typeof resp.responseCount === "number" ? resp.responseCount : 0;
        }
      }
      row.responseBreakdown = responseBreakdown;
    }
    return row;
  });
};

/**
 * Collect unique custom response column ids from summary rows
 */
export const getCustomResponseColumnIds = (
  rows: SummaryReportRow[]
): string[] => {
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (key.startsWith("customResp:")) {
        seen.add(key);
      }
    }
  }
  return Array.from(seen);
};

/**
 * Get Action value (Delivery Status only) from any log entry for a user.
 * Action State = delivery status (Delivered, Failed), NOT message type (Follow-up, onetime).
 * Uses flexible name matching (exact or one contains the other) for API truncation differences.
 */
const getActionFromLogsForUser = (
  messageActivityLog: any[],
  userName: string,
  t: TranslationFunction
): string => {
  if (!messageActivityLog?.length || !userName) return "";
  const u = String(userName || "").trim();
  for (const log of messageActivityLog) {
    const logUser = String(getField(log, ["user_name", "UserName", "userName"]) || "").trim();
    if (!logUser || (logUser !== u && !u.startsWith(logUser) && !logUser.startsWith(u))) continue;
    const rawDeliveryStatus = getField(log, ["DeliveryStatus", "deliveryStatus"]);
    if (rawDeliveryStatus) return mapDeliveryStatusToAction(rawDeliveryStatus);
  }
  return "";
};

/**
 * Map full UserResponse text to the standardized option they clicked ("I am safe" or "I need assistance").
 */
const getClickedResponseOption = (responseText: string, t: TranslationFunction): string => {
  const rawUpper = String(responseText ?? "").trim().toUpperCase();
  if (rawUpper === "YES") return t("iAmSafe");
  if (rawUpper === "NO") return t("iNeedAssistance");
  if (!responseText || responseText.toLowerCase() === "not responded") {
    return t("notResponded");
  }
  const lower = responseText.toLowerCase();
  if (
    lower.includes("i need assistance") ||
    lower.includes("need assistance") ||
    (lower.includes("help") && lower.includes("need")) ||
    lower.includes("asap help")
  ) {
    return t("iNeedAssistance");
  }
  if (lower.includes("i am safe") || lower.includes("am safe")) {
    return t("iAmSafe");
  }
  return t("notResponded");
};

/**
 * Transform message activity log to report rows using Excel format (1:1 mapping, no user grouping).
 * Matches ExportIncComp field extraction for consistency with incident tab Excel export.
 */
const transformToReportRowsExcelFormat = (
  messageActivityLog: any[],
  t: TranslationFunction
): (ReportRow & {
  deliveryStatus?: string;
  rawDeliveryStatus?: string;
  rawChannel?: string;
  rawUserResponse?: string;
  messageSentDateTime?: string;
  messageType?: string;
})[] => {
  if (!messageActivityLog || !Array.isArray(messageActivityLog)) {
    return [];
  }
  return messageActivityLog.map((log: any) => {
    const user = getField(log, ["user_name", "UserName", "userName"]);
    const channelRaw = getField(log, ["MessageSentVia", "messageSentVia", "Channel"]);
    const respondedOnRaw = getField(log, ["UserRespondAt", "userRespondAt", "RespondedAt"]);
    const messageType = getField(log, ["MessageType", "messageType", "message_type"]);
    const messageSentRaw = getField(log, [
      "MessageSendDateTime",
      "messageSentDateTime",
      "MessageSentDateTime",
      "MessageSentOn",
      "messageSentOn",
      "MessageSentAt",
      "messageSentAt",
    ]);
    const rawUserResponse = getField(log, ["UserResponse", "userResponse", "Response"]);
    const rawDeliveryStatus = getField(log, ["DeliveryStatus", "deliveryStatus"]);
    const rawChannel = channelRaw;
    let response = rawUserResponse || "";

    const channelUpper = String(channelRaw || "").toUpperCase();
    const responseUpper = String(response || "").toUpperCase().trim();
    if (
      (channelUpper === "SMS" ||
        channelUpper === "WHATSAPP" ||
        channelUpper === "WHATAPP" ||
        channelUpper === "EMAIL" ||
        channelUpper === "VOICE_CALL") &&
      responseUpper
    ) {
      if (responseUpper === "YES") response = t("iAmSafe");
      else if (responseUpper === "NO") response = t("iNeedAssistance");
    }

    const respondedOn = respondedOnRaw ? formatDateOnly(respondedOnRaw) : "";
    const messageSentDateTime = messageSentRaw ? formatDateOnly(messageSentRaw) : "";
    const deliveryCategoryFormatted = formatDelivery(log, t);
    const deliveryStatus = deliveryCategoryFormatted || "";

    return {
      user: user || "",
      channel: channelRaw === "Whatsapp" ? "WhatsApp" : (channelRaw || ""),
      response: response || "",
      respondedOn,
      messageSentDateTime,
      messageType: messageType || "",
      deliveryStatus,
      rawDeliveryStatus,
      rawChannel,
      rawUserResponse,
    };
  });
};

/**
 * Transform message activity log to detail rows with incident title
 * @param applyDetailReportLogic - When true (all detail reports): Response = clicked option or delivery status, Comment = full UserResponse text (Safety Check only)
 * @param incTypeId - When 1 (Safety Check): Response = I am safe/I need assistance/Not responded, Comment = full UserResponse. When 2-5: Response = delivery status (Delivered/Not Delivered), Comment = empty
 * @param useExcelFormat - When true: 1:1 mapping from log to rows (no user grouping), matches ExportIncComp/Excel structure
 */
export const transformToDetailRowsWithIncidentTitle = (
  messageActivityLog: any[],
  incidentTitle: string,
  incId: number,
  t: TranslationFunction,
  applyDetailReportLogic?: boolean,
  incTypeId: number = 1,
  useExcelFormat?: boolean,
): DetailReportRow[] => {
  const rows = useExcelFormat
    ? transformToReportRowsExcelFormat(messageActivityLog, t)
    : transformToReportRows(messageActivityLog, t);
  const isSafetyCheck = incTypeId === 1;
  return rows.map((r) => {
    const rowWithExtras = r as ReportRow & {
      deliveryStatus?: string;
      rawDeliveryStatus?: string;
      rawChannel?: string;
      rawUserResponse?: string;
      messageSentDateTime?: string;
      messageType?: string;
    };
    const actionFromRowRaw = rowWithExtras.rawDeliveryStatus ?? "";
    const actionFromRow = mapDeliveryStatusToAction(actionFromRowRaw);
    const actionFromAllLogs = getActionFromLogsForUser(messageActivityLog, r.user, t);
    const channelForAction = String(
      rowWithExtras.rawChannel ?? rowWithExtras.channel ?? ""
    );
    const rawUserResponseForAction = String(rowWithExtras.rawUserResponse ?? "");
    let actionCategory = actionFromRow || actionFromAllLogs || "Delivered";
    actionCategory = applyVoiceCallRespondedAction(
      actionCategory,
      channelForAction,
      rawUserResponseForAction
    );
    const isFollowUp = String(rowWithExtras.messageType ?? "").trim().toLowerCase() === "follow-up";
    const action = formatDeliveryActionForDisplay(
      isFollowUp ? `${actionCategory} (Follow-up)` : actionCategory,
      t,
    );
    const messageSentDateTime = String(rowWithExtras.messageSentDateTime ?? "").trim();
    const dateTime =
      actionCategory === "Delivered"
        ? messageSentDateTime
        : actionCategory === "Delivery Failed"
          ? ""
          : (r.respondedOn ?? "");

    const base = {
      ...r,
      userName: r.user,
      incidentTitle,
      incId,
      dateTime,
      action,
    };
    if (applyDetailReportLogic) {
      const rawDeliveryStatusUpper = String(rowWithExtras.rawDeliveryStatus || "")
        .trim()
        .toUpperCase();
      const rawChannelUpper = String(rowWithExtras.rawChannel || rowWithExtras.channel || "")
        .trim()
        .toUpperCase();
      const rawUserResponse = String(rowWithExtras.rawUserResponse ?? "").trim();
      const isTeamsComment = rawDeliveryStatusUpper === "TEAMS_COMMENT";
      const shouldOverrideResponseWithRawUserResponse =
        !!rawUserResponse &&
        ((rawDeliveryStatusUpper === "BUTTON_CLICKED" &&
          (rawChannelUpper === "TEAMS" || rawChannelUpper === "WHATSAPP")) ||
          ((rawDeliveryStatusUpper === "LINK_CLICK" || rawDeliveryStatusUpper === "LINK_CLICKED") &&
            (rawChannelUpper === "SMS" || rawChannelUpper === "EMAIL")));
      const isLinkClickedSmsOrEmail =
        rawDeliveryStatusUpper === "LINK_CLICKED" &&
        (rawChannelUpper === "SMS" || rawChannelUpper === "EMAIL");
      const mapYesNoForLinkClicks = (text: string): string => {
        if (!isLinkClickedSmsOrEmail) return text;
        const u = String(text || "").trim().toUpperCase();
        if (u === "YES") return t("iAmSafe");
        if (u === "NO") return t("iNeedAssistance");
        return text;
      };

      if (isSafetyCheck) {
        const fullUserResponse = (rowWithExtras.rawUserResponse ?? r.response) || "";
        const isNotResponded =
          fullUserResponse.toLowerCase() === "not responded" || !fullUserResponse.trim();
        const hasNonEmptyCommentText = !!fullUserResponse.trim() && !isNotResponded;
        const comment = isTeamsComment && hasNonEmptyCommentText ? fullUserResponse : "";
        return {
          ...base,
          // TEAMS_COMMENT is free-text; never coerce to "Not responded"
          response: isTeamsComment && hasNonEmptyCommentText
            ? ""
            : (!fullUserResponse.trim()
                ? ""
                : (shouldOverrideResponseWithRawUserResponse
                    ? mapYesNoForLinkClicks(fullUserResponse)
                    : getClickedResponseOption(fullUserResponse, t))),
          comment,
        };
      }
      // Non-Safety Check: use delivery status as response, no comment
      return {
        ...base,
        response: rawUserResponse.trim()
          ? (shouldOverrideResponseWithRawUserResponse
              ? mapYesNoForLinkClicks(rawUserResponse)
              : rawUserResponse)
          : "",
        comment: "",
      };
    }
    return base;
  });
};

export interface IncidentMetadata {
  createdBy?: string;
  startDate?: string;
  status?: string;
  location?: string;
  message?: string;
  guidance?: string;
  additionalInfo?: string;
  travelUpdate?: string;
  contactInfo?: string;
  situation?: string;
  totalRecipients?: number;
}

export interface ExportReportOptions {
  reportName: string;
  dateRangeLabel: string;
  /** Selected UI language used for all date/time values in the export. */
  language?: Language;
  selectedIncidentTitles?: string[];
  visibleColumns: ColumnConfig[];
  reportDataType: "summary" | "detail" | "sos";
  /** Incident type ID (1-5) for summary reports */
  incTypeId?: number;
  /** Incident metadata keyed by incId for detail report PDF header (createdBy, startDate, status, location) */
  incidentMap?: Map<number, IncidentMetadata>;
  /** Generated date/time for report header (e.g. "03-23-2026 2:30 PM") */
  generatedOn?: string;
  /** Report date for monochrome header (e.g. "Mar 23, 2026") */
  reportDate?: string;
}

/**
 * Export report to Excel with visible columns only
 */
export const exportReportToExcel = (
  data: SummaryReportRow[] | DetailReportRow[] | SOSReportRow[],
  options: ExportReportOptions,
  t: TranslationFunction
): void => {
  const {
    reportName,
    dateRangeLabel,
    selectedIncidentTitles,
    visibleColumns,
    language = "en-us",
  } = options;
  const headers = visibleColumns.map((c) => t(c.labelKey));
  const rows = data.map((row) =>
    visibleColumns.map((col) => {
      const val = (row as any)[col.id];
      if (col.id.startsWith("customResp:") && val == null) return "-";
      if (col.id === "channel") {
        return val != null ? formatChannelForDisplay(String(val), t) : "";
      }
      if (col.id === "action") {
        return val != null ? formatDeliveryActionForDisplay(String(val), t) : "";
      }
      if (col.id === "dateTime" || col.id === "respondedOn") {
        return val != null
          ? formatDetailTableTimestamp(String(val), language)
          : "";
      }
      return val != null ? String(val) : "";
    })
  );
  const workbook = XLSX.utils.book_new();
  const meta: string[] = [reportName, `${t("dateRange")}: ${dateRangeLabel}`];
  if (selectedIncidentTitles && selectedIncidentTitles.length > 0) {
    meta.push(`${t("selectIncidents")}: ${selectedIncidentTitles.join(", ")}`);
  }
  const sheetData = [meta, [], headers, ...rows];
  const worksheet = XLSX.utils.aoa_to_sheet(sheetData);
  worksheet["!cols"] = visibleColumns.map(() => ({ wch: 20 }));
  XLSX.utils.book_append_sheet(workbook, worksheet, t("report"));
  const safeFileName = reportName.replace(/[\\/:*?"<>|]/g, "_");
  XLSX.writeFile(workbook, `${safeFileName}.xlsx`);
};

/** Decode HTML entities and strip corrupt/incomplete entities (e.g. &#p, trailing &#) */
const decodeHtmlEntities = (s: string): string => {
  if (!s || typeof s !== "string") return s;
  let out = s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => {
      const code = parseInt(n, 10);
      return code >= 0 && code <= 0x10FFFF ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return code >= 0 && code <= 0x10FFFF ? String.fromCharCode(code) : "";
    })
    .replace(/&#(\d{1,7})(?![0-9;])/g, (_, n) => {
      const code = parseInt(n, 10);
      return code >= 0 && code <= 0x10FFFF ? String.fromCharCode(code) : "";
    })
    .replace(/&#[^0-9x;][^;]*;?/g, "")
    .replace(/&#(?![0-9x])[^;]*;?/g, "")
    .replace(/&#[^;]*$/g, "")
    .replace(/&#$/g, "")
    .replace(/&#[a-zA-Z]+/g, "")
    .replace(/&#\s*/g, "");
  return out;
};

const CARD_SPACING = 6;
const LINE_HEIGHT = 5;
const MARGIN = 14;
const START_Y = 46;
const BOTTOM_MARGIN = 25;

const PDF_MARGIN = 20;
const PDF_LINE_HEIGHT = 5;
const PDF_DETAIL_COL_GAP = 6; // gap between 2-column grid
const PDF_HEADER_BOTTOM = 28; // Y position where header ends; content starts below
const PDF_CONTENT_PADDING = 8;

/** Strip HTML and clean text for PDF (run after decodeHtmlEntities) */
const stripHtmlForPdf = (s: string): string => {
  if (!s || typeof s !== "string") return "";
  return s
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
};

/** Parse numeric percentage from responseRate string (e.g. "85%" -> 85) */
const parseResponseRatePercent = (val: string | undefined): number => {
  if (!val || typeof val !== "string") return 0;
  const m = val.match(/(\d+)/);
  return m ? Math.min(100, Math.max(0, parseInt(m[1], 10))) : 0;
};

/**
 * Export incident Summary report to PDF - matches SummaryReportMonochrome UI layout exactly
 */
export const exportSummaryReportToPDF = (
  data: SummaryReportRow[],
  options: ExportReportOptions,
  incTypeId: number,
  t: TranslationFunction
): void => {
  const { reportName, visibleColumns } = options;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PDF_MARGIN * 2;
  const colGap = 16;
  const leftColW = (contentWidth - colGap) / 2;
  const rightColX = PDF_MARGIN + leftColW + colGap;

  const cleanReportName = decodeHtmlEntities(reportName);

  const formatVal = (value: string | number | null | undefined): string => {
    if (value == null) return "-";
    if (typeof value === "number") return String(value);
    const str = String(value).trim();
    if (!str || str.toLowerCase() === "no") return "-";
    return stripHtmlForPdf(decodeHtmlEntities(str));
  };

  /** Recurrence Pattern has a value = non-empty and not "No" (case-insensitive) */
  const hasRecurrencePattern = (val: string | undefined): boolean => {
    const s = String(val ?? "").trim();
    return s.length > 0 && s.toLowerCase() !== "no";
  };

  // Emoji-safe wrapped rendering for jsPDF:
  // jsPDF default fonts can produce mojibake for many emoji/unicode characters,
  // so we render the text to a canvas first and embed it as a PNG.
  const PX_PER_MM = 96 / 25.4;
  const mmToPx = (mm: number): number => mm * PX_PER_MM;
  const renderWrappedTextToImage = (params: {
    text: string;
    maxWidthMm: number;
    font: string; // canvas font string
    fillStyle: string; // canvas fillStyle
    lineHeightMm: number; // PDF units
  }): { dataUrl: string; lines: string[]; heightMm: number } | null => {
    if (typeof document === "undefined") return null;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const maxWidthPx = Math.max(1, Math.floor(mmToPx(params.maxWidthMm)));
    const lineHeightPx = Math.max(1, Math.round(mmToPx(params.lineHeightMm)));

    ctx.font = params.font;

    // Wrap by code points (not JS string chars) to better support emoji.
    const tokens = Array.from(params.text ?? "");
    const lines: string[] = [];
    let current = "";
    for (const tok of tokens) {
      if (tok === "\n") {
        lines.push(current);
        current = "";
        continue;
      }
      const candidate = current + tok;
      const candidateWidth = ctx.measureText(candidate).width;
      if (current === "" || candidateWidth <= maxWidthPx) {
        current = candidate;
      } else {
        lines.push(current);
        current = tok;
      }
    }
    if (current !== "") lines.push(current);
    if (lines.length === 0) lines.push("");

    const heightPx = Math.max(1, lines.length * lineHeightPx);
    canvas.width = maxWidthPx;
    canvas.height = heightPx;

    ctx.font = params.font;
    ctx.fillStyle = params.fillStyle;
    ctx.textBaseline = "top";
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 0, i * lineHeightPx);
    }

    return {
      dataUrl: canvas.toDataURL("image/png"),
      lines,
      heightMm: lines.length * params.lineHeightMm,
    };
  };

  const renderIncidentOnPage = (row: SummaryReportRow, addNewPage: boolean, isFirst: boolean) => {
    if (addNewPage) doc.addPage("a4", "portrait");
    let y = PDF_MARGIN;

    const isSafetyCheck = incTypeId === 1;
    const responseBreakdown = row.responseBreakdown ?? (
      isSafetyCheck
        ? [
            { label: t("safe"), count: row.safeCount ?? 0 },
            { label: t("needHelp"), count: row.needHelpCount ?? 0 },
            { label: t("notResponded"), count: row.notRespondedCount ?? 0 },
          ]
        : []
    );
    const textBlocks = getMessageBlocksForIncidentType(row, incTypeId);
    const showFrequency = isSafetyCheck && !hasRecurrencePattern(row.recurrencePattern);
    const responseRatePercent = parseResponseRatePercent(row.responseRate);

    // Header: emoji-safe report title (match Detail report styling)
    const headerText = cleanReportName.toUpperCase();
    const headerFontSizePx = 30;
    const headerLineHeightMm = 36 / PX_PER_MM; // UI line-height: 36px
    const headerRender = renderWrappedTextToImage({
      text: headerText,
      maxWidthMm: contentWidth,
      font: '900 30px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(17,24,39)",
      lineHeightMm: headerLineHeightMm,
    });
    if (headerRender) {
      doc.addImage(headerRender.dataUrl, "PNG", PDF_MARGIN, y, contentWidth, headerRender.heightMm);
      y += headerRender.heightMm + 2;
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(headerFontSizePx);
      doc.setTextColor(17, 24, 39);
      doc.text(headerText, PDF_MARGIN, y);
      y += 12;
    }
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(1.2);
    doc.line(PDF_MARGIN, y, pageWidth - PDF_MARGIN, y);
    y += 14;

    // Two-column: Left = Core Data, Right = Performance Metrics box
    const labelBlockH = 5;
    const rowH = 8;

    const writeLabel = (x: number, label: string) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(17, 24, 39);
      doc.text(label.toUpperCase(), x, y);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.2);
      // UI-like "field underline": extend to end of left column
      doc.line(x, y + 1, x + leftColW - 2, y + 1);
      // Tighten label->value spacing (TITLE block)
      const isTitle = label === t("incidentTitle");
      y += isTitle ? 2 : labelBlockH;
    };
    const writeValue = (x: number, val: string, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(bold ? 11 : 10);
      doc.text(val, x, y);
      y += rowH;
    };

    const gridStartY = y;
    const rightColY = y;

    // Left column: Incident Title, then 2x2 grid for Created On/By, Status/Duration, Frequency/Follow Ups
    let x = PDF_MARGIN;
    writeLabel(x, t("incidentTitle"));
    // Emoji-safe incident title value rendering
    const incidentTitleValue = formatVal(row.incidentTitle);
    const incidentTitleFontSizePx = 11;
    const incidentTitleLineHeightMm =
      (incidentTitleFontSizePx * 1.6) / PX_PER_MM;
    const incidentTitleMaxWidthMm = leftColW - 2;
    const incidentTitleRender = renderWrappedTextToImage({
      text: incidentTitleValue,
      maxWidthMm: incidentTitleMaxWidthMm,
      font: 'bold 11px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(17,24,39)",
      lineHeightMm: incidentTitleLineHeightMm,
    });

    if (incidentTitleRender) {
      doc.addImage(
        incidentTitleRender.dataUrl,
        "PNG",
        x,
        y,
        incidentTitleMaxWidthMm,
        incidentTitleRender.heightMm
      );
      y += incidentTitleRender.heightMm;
    } else {
      writeValue(x, incidentTitleValue, true);
    }
    y += 4;

    const halfLeft = leftColW / 2;
    const pairs: [string, string | number, string, string | number][] = [
      [t("createdOn"), row.createdOn ?? "", t("createdBy"), row.createdBy ?? ""],
      [t("status"), row.status ?? "", t("duration"), row.duration ?? ""],
      ...(isSafetyCheck
        ? [
            showFrequency
              ? ([t("frequency"), row.frequency ?? "", t("followUp"), row.followUps ?? ""] as [string, string, string, string])
              : ([t("frequency"), row.recurrencePattern ?? "", t("followUp"), row.followUps ?? ""] as [string, string, string, string]),
          ]
        : []),
    ];
    const labelH = 6;
    const valH = 6;
    for (const [l1, v1, l2, v2] of pairs) {
      const rowY = y;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(17, 24, 39);
      doc.text(l1.toUpperCase(), x, rowY);
      // UI-like "field underline": extend to end of the left cell
      doc.line(x, rowY + 1, x + halfLeft - 2, rowY + 1);
      doc.text(l2.toUpperCase(), x + halfLeft, rowY);
      // UI-like "field underline": extend to end of the right cell
      doc.line(x + halfLeft, rowY + 1, x + leftColW - 2, rowY + 1);

      const leftMaxW = Math.max(1, halfLeft - 2);
      const rightMaxW = Math.max(1, halfLeft - 2);
      const isStatus = l1 === t("status");
      const leftText = isStatus ? formatVal(v1).toUpperCase() : formatVal(v1);
      const rightText = formatVal(v2);

      doc.setFont("helvetica", isStatus ? "bold" : "normal");
      doc.setFontSize(10);
      const leftLines = doc.splitTextToSize(leftText, leftMaxW) as string[];

      doc.setFont("helvetica", "normal");
      const rightLines = doc.splitTextToSize(rightText, rightMaxW) as string[];

      const valLineH = valH;
      const maxLines = Math.max(leftLines.length || 1, rightLines.length || 1);

      // Render left value (preserve existing bold for STATUS only)
      doc.setFont("helvetica", isStatus ? "bold" : "normal");
      doc.setFontSize(10);
      for (let i = 0; i < leftLines.length; i++) {
        doc.text(leftLines[i] ?? "", x, rowY + labelH + i * valLineH);
      }

      // Render right value
      doc.setFont("helvetica", "normal");
      for (let i = 0; i < rightLines.length; i++) {
        doc.text(rightLines[i] ?? "", x + halfLeft, rowY + labelH + i * valLineH);
      }

      y = rowY + labelH + maxLines * valLineH + 2;
    }
    const leftColBottom = y + 4;

    // Right column: Performance Metrics box (bordered, grey bg)
    y = rightColY;
    x = rightColX;
    const boxW = leftColW;
    const boxH = leftColBottom - rightColY + 4;
    doc.setFillColor(249, 250, 251);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.6);
    doc.rect(x, y - 4, boxW, boxH, "FD");
    // Keep small, UI-like top padding inside the box
    y += 5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setFontSize(22);
    doc.text(String(row.totalRecipients ?? 0), x + 4, y);
    doc.setFontSize(9);
    doc.text(t("totalRecipients").toUpperCase(), x + 4, y + 6);
    doc.setFontSize(22);
    doc.text(formatVal(row.deliveryRate), x + boxW / 2 + 4, y);
    doc.setFontSize(9);
    doc.text(t("deliveryRate").toUpperCase(), x + boxW / 2 + 4, y + 6);
    y += 14;
    if (isSafetyCheck) {
      doc.setDrawColor(209, 213, 219);
      doc.setLineWidth(0.2);
      doc.line(x + 4, y, x + boxW - 4, y);
      y += 6;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(t("responseRate").toUpperCase(), x + 4, y);
      doc.setFontSize(14);
      doc.text(formatVal(row.responseRate), x + boxW - 4, y, { align: "right" });
      y += 6;
      doc.setFillColor(209, 213, 219);
      doc.rect(x + 4, y - 2, boxW - 8, 4, "FD");
      doc.setDrawColor(0, 0, 0);
      doc.rect(x + 4, y - 2, boxW - 8, 4, "S");
      if (responseRatePercent > 0) {
        doc.setFillColor(0, 0, 0);
        doc.rect(x + 4, y - 2, ((boxW - 8) * responseRatePercent) / 100, 4, "F");
      }
    } else {
      // Types 2-5: show Not delivered / Delivered counts in metrics box (match UI)
      const leftMetricX = x + 4;
      const rightMetricX = x + boxW / 2 + 4;
      const notDeliveredVal =
        (row as any).notDeliveredCount != null ? String((row as any).notDeliveredCount) : "0";
      const deliveredVal =
        (row as any).deliveredCount != null ? String((row as any).deliveredCount) : "0";

      // Row: values
      doc.setFont("helvetica", "bold");
      doc.setFontSize(22);
      doc.text(notDeliveredVal, leftMetricX, y);
      doc.text(deliveredVal, rightMetricX, y);

      // Row: labels
      doc.setFontSize(9);
      doc.text(t("notDelivered").toUpperCase(), leftMetricX, y + 6);
      doc.text(t("delivered").toUpperCase(), rightMetricX, y + 6);
    }

    y = leftColBottom + 12;

    // Response Breakdown: 3+ bordered boxes (only when breakdown has items)
    if (responseBreakdown.length > 0) {
    const respCount = responseBreakdown.length;
    const respBoxW = (contentWidth) / respCount;
    for (let i = 0; i < respCount; i++) {
      const rx = PDF_MARGIN + i * respBoxW;
      if (i === 1) doc.setFillColor(243, 244, 246);
      else doc.setFillColor(255, 255, 255);
      doc.rect(rx, y - 4, respBoxW, 24, "FD");
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.6);
      doc.rect(rx, y - 4, respBoxW, 24, "S");
      if (i > 0) doc.line(rx, y - 4, rx, y + 20);
      const item = responseBreakdown[i];
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(item.label.toUpperCase(), rx + respBoxW / 2, y + 2, { align: "center" });
      doc.setFontSize(22);
      doc.text(String(item.count), rx + respBoxW / 2, y + 16, { align: "center" });
      doc.setFont("helvetica", "bold");
    }
    y += 24 + 12;
    }

    // Message / Guidance / type-specific blocks (each with own label)
    for (const block of textBlocks) {
      const content = stripHtmlForPdf(decodeHtmlEntities(block.value));
      if (!content) continue;
      const msgMaxWidthMm = contentWidth - 12;
      // Match Detail PDF message styling: 14px, weight 500, line-height ~1.6
      const msgFontSizePx = 14;
      const msgLineHeightMm = (msgFontSizePx * 1.6) / PX_PER_MM;
      const msgLines = doc.splitTextToSize(content, msgMaxWidthMm);
      const msgRender = renderWrappedTextToImage({
        text: content,
        maxWidthMm: msgMaxWidthMm,
        font: '500 14px "Segoe UI", Helvetica, Arial, sans-serif',
        fillStyle: "rgb(0,0,0)",
        lineHeightMm: msgLineHeightMm,
      });
      const msgH = Math.max(28, msgRender ? 16 + msgRender.heightMm : msgLines.length * msgLineHeightMm + 16);
      doc.setFillColor(0, 0, 0);
      doc.rect(PDF_MARGIN, y - 4, 2.5, msgH, "F");
      doc.setDrawColor(156, 163, 175);
      doc.setLineWidth(0.3);
      doc.rect(PDF_MARGIN, y - 4, contentWidth, msgH, "S");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(17, 24, 39);
      doc.text(t(block.labelKey).toUpperCase(), PDF_MARGIN + 8, y + 4);
      if (msgRender) {
        doc.addImage(
          msgRender.dataUrl,
          "PNG",
          PDF_MARGIN + 8,
          y + 12,
          msgMaxWidthMm,
          msgRender.heightMm
        );
      } else {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(14);
        doc.setTextColor(0, 0, 0);
        doc.text(msgLines, PDF_MARGIN + 8, y + 12);
      }
      y += msgH + 4;
    }
  };

  for (let i = 0; i < data.length; i++) {
    renderIncidentOnPage(data[i], i > 0, i === 0);
  }

  const safeFileName = reportName.replace(/[\\/:*?"<>|]/g, "_");
  doc.save(`${safeFileName}.pdf`);
};

const DETAIL_REPORT_MIN_SPACE = 60;

/** Group DetailReportRow by incId, preserving order by first occurrence */
const groupDetailRowsByIncident = (rows: DetailReportRow[]): Map<number, DetailReportRow[]> => {
  const map = new Map<number, DetailReportRow[]>();
  const order: number[] = [];
  for (const row of rows) {
    const id = row.incId ?? 0;
    if (!map.has(id)) {
      map.set(id, []);
      order.push(id);
    }
    map.get(id)!.push(row);
  }
  const result = new Map<number, DetailReportRow[]>();
  for (const id of order) {
    result.set(id, map.get(id)!);
  }
  return result;
};

/** Detail table response timestamp using the selected UI locale. */
export const formatDetailTableTimestamp = (
  value: string | undefined,
  language: Language = "en-us",
): string => {
  if (!value) return "";
  const withTime = value.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/);
  const dateOnly = value.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  try {
    if (withTime) {
      const [, month, day, year, hours, minutes, seconds] = withTime;
      const utcDate = new Date(
        Date.UTC(
          parseInt(year, 10),
          parseInt(month, 10) - 1,
          parseInt(day, 10),
          parseInt(hours, 10),
          parseInt(minutes, 10),
          parseInt(seconds || "0", 10)
        )
      );
      return formatDateTimeForLocale(utcDate, language);
    }
    if (dateOnly) {
      const [, month, day, year] = dateOnly;
      // Keep date-only values as date-only.
      const utcDate = new Date(
        Date.UTC(
          parseInt(year, 10),
          parseInt(month, 10) - 1,
          parseInt(day, 10),
          0,
          0,
          0
        )
      );
      if (isNaN(utcDate.getTime())) return value;
      return formatDateForLocale(utcDate, language);
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) return value;
    // If the input includes a time component (e.g. ISO), include time; otherwise show date only.
    const hasTime =
      /T\d{2}:\d{2}/.test(value) ||
      /\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(value) ||
      /\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/.test(value);
    return hasTime
      ? formatDateTimeForLocale(date, language)
      : formatDateForLocale(date, language);
  } catch {
    return value;
  }
};

/** Format created-on date for PDF metadata (MM-DD-YYYY only, no time) */
const formatInitiationTimeForPdf = (
  value: string | undefined,
  language: Language,
): string => {
  if (!value) return "";
  try {
    const date = new Date(value);
    if (isNaN(date.getTime())) return value;
    return formatDateForLocale(date, language);
  } catch {
    return value;
  }
};

/**
 * Export incident Detail report to PDF - matches DetailReportMonochrome UI layout
 * Header with CONFIDENTIAL badge, metadata grid, recipient table with Need Help highlighting, audit footer
 */
export const exportDetailReportToPDF = (
  data: DetailReportRow[],
  options: ExportReportOptions,
  t: TranslationFunction
): void => {
  const { reportName, incidentMap, incTypeId = 1, language = "en-us" } = options;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PDF_MARGIN * 2;

  const cleanReportName = decodeHtmlEntities(reportName);
  const groups = groupDetailRowsByIncident(data);
  const order = Array.from(groups.keys());
  const totalPages = order.length;
  if (order.length === 0) {
    doc.setFontSize(12);
    doc.text(t("noData") || "No data", PDF_MARGIN, PDF_MARGIN);
    doc.save(reportName.replace(/[\\/:*?"<>|]/g, "_") + ".pdf");
    return;
  }

  const includeComment = incTypeId === 1;
  const tableHeaders = includeComment
    ? [t("name"), t("action"), t("method"), t("response"), t("commentsEscalationNotes"), t("dateTime")]
    : [t("name"), t("action"), t("method"), t("response"), t("dateTime")];

  const PX_PER_MM = 96 / 25.4;
  const mmToPx = (mm: number): number => mm * PX_PER_MM;

  /**
   * Render text (including emoji) to a PNG via <canvas> so it doesn't mojibake in jsPDF default fonts.
   * Returns line count + an image dataURL sized to `maxWidthMm` and `lineHeightMm`.
   */
  const renderWrappedTextToImage = (params: {
    text: string;
    maxWidthMm: number;
    font: string; // canvas font string
    fillStyle: string; // canvas fillStyle
    lineHeightMm: number; // PDF units
    fallbackLines?: string[]; // used only for safer bar calculations
  }): { dataUrl: string; lines: string[]; heightMm: number } | null => {
    // If we don't have a DOM (e.g., server-side), fall back to jsPDF text rendering.
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const maxWidthPx = Math.max(1, Math.floor(mmToPx(params.maxWidthMm)));
    const lineHeightPx = Math.max(1, Math.round(mmToPx(params.lineHeightMm)));
    ctx.font = params.font;

    const tokens = Array.from(params.text ?? "");
    const lines: string[] = [];
    let current = "";

    for (const tok of tokens) {
      if (tok === "\n") {
        lines.push(current);
        current = "";
        continue;
      }

      const candidate = current + tok;
      const candidateWidth = ctx.measureText(candidate).width;
      if (current === "" || candidateWidth <= maxWidthPx) {
        current = candidate;
      } else {
        lines.push(current);
        current = tok;
      }
    }

    if (current !== "") lines.push(current);
    if (lines.length === 0) lines.push("");

    const heightPx = Math.max(1, lines.length * lineHeightPx);
    canvas.width = maxWidthPx;
    canvas.height = heightPx;

    ctx.font = params.font;
    ctx.fillStyle = params.fillStyle;
    ctx.textBaseline = "top";

    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], 0, i * lineHeightPx);
    }

    return {
      dataUrl: canvas.toDataURL("image/png"),
      lines,
      heightMm: lines.length * params.lineHeightMm,
    };
  };

  const renderIncidentPage = (rows: DetailReportRow[], incId: number, pageIdx: number) => {
    const firstRow = rows[0];
    const meta = incidentMap?.get(incId);
    const incidentTitle = stripHtmlForPdf(decodeHtmlEntities(firstRow.incidentTitle ?? ""));
    const uniqueRecipientCount = (() => {
      const s = new Set<string>();
      for (const r of rows) {
        const key = String(r.userName || r.user || "")
          .trim()
          .toLowerCase();
        if (key) s.add(key);
      }
      return s.size;
    })();
    const totalRecipients = meta?.totalRecipients ?? uniqueRecipientCount;
    const messageBlocks = getMessageBlocksForDetailReport(meta, incTypeId);

    let y = PDF_MARGIN;

    // Header: title (render via canvas to match UI font-family more closely)
    const titleText = cleanReportName.toUpperCase();
    const titleFontSizePx = 30;
    const titleLineHeightMm = 36 / PX_PER_MM; // UI line-height: 36px
    const titleRender = renderWrappedTextToImage({
      text: titleText,
      maxWidthMm: contentWidth,
      font: '900 30px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(17,24,39)",
      lineHeightMm: titleLineHeightMm,
    });

    if (titleRender) {
      doc.addImage(titleRender.dataUrl, "PNG", PDF_MARGIN, y, contentWidth, titleRender.heightMm);
      y += titleRender.heightMm + 2;
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(30);
      doc.setTextColor(17, 24, 39);
      doc.text(titleText, PDF_MARGIN, y);
      y += 12;
    }

    doc.setFont("helvetica", "normal");
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(1.2);
    doc.line(PDF_MARGIN, y, pageWidth - PDF_MARGIN, y);
    y += 16;

    // Metadata layout: Row 1 (incident title + status), Row 2 (createdOn + createdBy + totalRecipients)
    const labelH = 5;
    // Match UI metadata value line-height (20px) converted to PDF mm units
    const metaLineHeight = 20 / PX_PER_MM;
    const row1LeftW = Math.floor(contentWidth * 0.68);
    const row1RightW = contentWidth - row1LeftW;
    const row2W = contentWidth / 3;

    // Row 1: incident name (left) + status (right)
    const incidentTitleMaxWidthMm = row1LeftW - 2;
    const incidentTitleRender = renderWrappedTextToImage({
      text: incidentTitle || "",
      maxWidthMm: incidentTitleMaxWidthMm,
      font: 'bold 14px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(0,0,0)",
      lineHeightMm: metaLineHeight,
    });

    const incidentTitleLines = incidentTitleRender?.lines ?? doc.splitTextToSize(incidentTitle || "", incidentTitleMaxWidthMm);

    const statusText = translateIncidentStatus(meta?.status, t).toUpperCase();
    const statusRender = renderWrappedTextToImage({
      text: statusText,
      maxWidthMm: row1RightW - 2,
      font: 'bold 14px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(0,0,0)",
      lineHeightMm: metaLineHeight,
    });
    const statusLines = statusRender?.lines ?? doc.splitTextToSize(statusText, row1RightW - 2);

    const row1Height = Math.max(
      labelH + incidentTitleLines.length * metaLineHeight + 4,
      labelH + statusLines.length * metaLineHeight + 4
    );

    // Incident name
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(t("incidentName").toUpperCase(), PDF_MARGIN, y);

    // Incident title value (emoji-safe)
    if (incidentTitleRender) {
      doc.addImage(
        incidentTitleRender.dataUrl,
        "PNG",
        PDF_MARGIN,
        y + labelH,
        incidentTitleMaxWidthMm,
        incidentTitleRender.heightMm
      );
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(incidentTitleLines, PDF_MARGIN, y + labelH);
    }

    // Status
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    const statusX = PDF_MARGIN + row1LeftW;
    doc.text(t("status").toUpperCase(), statusX, y);
    if (statusRender) {
      doc.addImage(statusRender.dataUrl, "PNG", statusX, y + labelH, row1RightW - 2, statusRender.heightMm);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(statusLines, statusX, y + labelH);
    }

    y += row1Height + 8;

    // Row 2: createdOn + createdBy + totalRecipients
    const createdOnVal = formatInitiationTimeForPdf(meta?.startDate, language) || "";
    const createdByVal = meta?.createdBy ?? "";
    const totalRecipientsVal = String(totalRecipients);

    const createdOnRender = renderWrappedTextToImage({
      text: createdOnVal,
      maxWidthMm: row2W - 2,
      font: 'bold 14px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(0,0,0)",
      lineHeightMm: metaLineHeight,
    });
    const createdOnLines = createdOnRender?.lines ?? doc.splitTextToSize(createdOnVal, row2W - 2);

    const createdByRender = renderWrappedTextToImage({
      text: createdByVal,
      maxWidthMm: row2W - 2,
      font: 'bold 14px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(0,0,0)",
      lineHeightMm: metaLineHeight,
    });
    const createdByLines = createdByRender?.lines ?? doc.splitTextToSize(createdByVal, row2W - 2);

    const totalRecipientsRender = renderWrappedTextToImage({
      text: totalRecipientsVal,
      maxWidthMm: row2W - 2,
      font: 'bold 14px "Segoe UI", Helvetica, Arial, sans-serif',
      fillStyle: "rgb(0,0,0)",
      lineHeightMm: metaLineHeight,
    });
    const totalRecipientsLines = totalRecipientsRender?.lines ?? doc.splitTextToSize(totalRecipientsVal, row2W - 2);

    const row2Height = Math.max(
      labelH + createdOnLines.length * metaLineHeight + 4,
      labelH + createdByLines.length * metaLineHeight + 4,
      labelH + totalRecipientsLines.length * metaLineHeight + 4
    );

    // createdOn
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(t("createdOn").toUpperCase(), PDF_MARGIN, y);
    if (createdOnRender) {
      doc.addImage(createdOnRender.dataUrl, "PNG", PDF_MARGIN, y + labelH, row2W - 2, createdOnRender.heightMm);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(createdOnLines, PDF_MARGIN, y + labelH);
    }

    // createdBy
    const createdByX = PDF_MARGIN + row2W;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(t("createdBy").toUpperCase(), createdByX, y);
    if (createdByRender) {
      doc.addImage(createdByRender.dataUrl, "PNG", createdByX, y + labelH, row2W - 2, createdByRender.heightMm);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(createdByLines, createdByX, y + labelH);
    }

    // totalRecipients
    const totalRecipientsX = PDF_MARGIN + row2W * 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(107, 114, 128);
    doc.text(t("totalRecipients").toUpperCase(), totalRecipientsX, y);
    if (totalRecipientsRender) {
      doc.addImage(totalRecipientsRender.dataUrl, "PNG", totalRecipientsX, y + labelH, row2W - 2, totalRecipientsRender.heightMm);
    } else {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text(totalRecipientsLines, totalRecipientsX, y + labelH);
    }

    y += row2Height + 8;

    // UI-like MESSAGE styling: compact spacing + vertical bar height matching wrapped content
    const MESSAGE_EXTRA_MM = 4;
    const MESSAGE_BAR_X_MM = PDF_MARGIN + 2;
    const MESSAGE_TEXT_X_MM = PDF_MARGIN + 4;
    const messageSidePaddingMm = MESSAGE_TEXT_X_MM - PDF_MARGIN;

    for (const block of messageBlocks) {
      const content = block.value ? stripHtmlForPdf(decodeHtmlEntities(block.value)) : "";
      if (!content) continue;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(107, 114, 128);
      doc.text(t(block.labelKey).toUpperCase(), PDF_MARGIN, y);
      y += labelH;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(14);
      doc.setTextColor(55, 65, 81);

      const messageText = content;
      const messageMaxWidthMm = contentWidth - messageSidePaddingMm * 2;
      const messageFontSizePx = 14;
      const messageLineHeightMm = (messageFontSizePx * 1.6) / PX_PER_MM;
      const msgRender = renderWrappedTextToImage({
        text: messageText,
        maxWidthMm: messageMaxWidthMm,
        font: '500 14px "Segoe UI", Helvetica, Arial, sans-serif',
        fillStyle: "rgb(55,65,81)",
        lineHeightMm: messageLineHeightMm,
      });
      const msgLines = msgRender?.lines ?? doc.splitTextToSize(messageText, messageMaxWidthMm);
      const messageHeightMm = msgRender?.heightMm ?? msgLines.length * messageLineHeightMm;

      // UI parity: vertical separator to the left of message content
      doc.setDrawColor(0, 0, 0);
      // Thinner bar to match UI paragraph styling visually
      doc.setLineWidth(1);
      // Span full message block height (including extra padding we account for in y increment).
      doc.line(MESSAGE_BAR_X_MM, y, MESSAGE_BAR_X_MM, y + messageHeightMm + MESSAGE_EXTRA_MM);
      doc.setLineWidth(0.6);

      // Message content (emoji-safe)
      if (msgRender) {
        doc.addImage(msgRender.dataUrl, "PNG", MESSAGE_TEXT_X_MM, y, messageMaxWidthMm, msgRender.heightMm);
      } else {
        doc.text(msgLines, MESSAGE_TEXT_X_MM, y);
      }
      y += messageHeightMm + MESSAGE_EXTRA_MM;
    }
    if (messageBlocks.length > 0) y += 4;

    // Table - column widths must sum exactly to contentWidth for alignment
    const colWidths = (() => {
      const w1 = Math.floor(contentWidth * 0.20); // Name
      const w2 = Math.floor(contentWidth * 0.13); // Action
      const w3 = Math.floor(contentWidth * 0.12); // Channel
      const w4 = Math.floor(contentWidth * 0.17); // Response
      if (includeComment) {
        const w5 = Math.floor(contentWidth * 0.24); // Comments
        const w6 = contentWidth - (w1 + w2 + w3 + w4 + w5); // Date/time (remainder)
        return [w1, w2, w3, w4, w5, w6];
      }
      const w5 = contentWidth - (w1 + w2 + w3 + w4); // Date/time (remainder)
      return [w1, w2, w3, w4, w5];
    })();
    const colBoundaries: number[] = [];
    let xAcc = PDF_MARGIN;
    for (const w of colWidths) {
      xAcc += w;
      colBoundaries.push(xAcc);
    }
    // Match UI row heights:
    // th height: 50px; td height ~61.2px (padding 20px top/bottom, line-height 20px)
    const headerH = 50 / PX_PER_MM;
    const cellH = 61.2 / PX_PER_MM;

    const drawTableHeader = (startY: number) => {
      // UI-like table header rules (top + bottom only, no vertical borders)
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.6);
      doc.line(PDF_MARGIN, startY, PDF_MARGIN + contentWidth, startY);
      doc.line(PDF_MARGIN, startY + headerH, PDF_MARGIN + contentWidth, startY + headerH);

      let colXLocal = PDF_MARGIN;
      doc.setFont("Segoe UI,Helvetica,Arial,sans-serif", "normal");
      doc.setFontSize(9);
      doc.setTextColor(17, 24, 39);
      for (let c = 0; c < tableHeaders.length; c++) {
        const align = c === tableHeaders.length - 1 ? "right" : "left";
        const textX = align === "right" ? colBoundaries[c] - 2 : colXLocal + 2;
        // Vertically center header text within the header row.
        doc.text(tableHeaders[c].toUpperCase(), textX, startY + headerH / 2, { align, baseline: "middle" });
        colXLocal = colBoundaries[c];
      }

      return startY + headerH;
    };

    y = drawTableHeader(y);

    const needHelpIndicators = rows.map((r) => {
      const resp = (r.response ?? "").toLowerCase();
      return resp.includes("need") && (resp.includes("help") || resp.includes("assistance"));
    });

    const wrapTextStrict = (text: string, maxW: number): string[] => {
      const input = String(text ?? "");
      if (!input) return [];
      if (!Number.isFinite(maxW) || maxW <= 0) return [input];

      const linesOut: string[] = [];
      const hardLines = input.split(/\r?\n/);

      const fits = (s: string) => doc.getTextWidth(s) <= maxW;

      const splitTokenByChars = (token: string): string[] => {
        if (!token) return [""];
        // If even a single char doesn't fit (extremely small maxW), just return token as-is.
        if (!fits(token[0])) return [token];

        const chunks: string[] = [];
        let cur = "";
        for (const ch of token) {
          const next = cur + ch;
          if (cur && !fits(next)) {
            chunks.push(cur);
            cur = ch;
          } else {
            cur = next;
          }
        }
        if (cur) chunks.push(cur);
        return chunks;
      };

      for (const hardLine of hardLines) {
        const parts = hardLine.split(/(\s+)/).filter((p) => p !== "");
        let cur = "";

        for (const part of parts) {
          const isWs = /^\s+$/.test(part);
          if (isWs) {
            // Keep a single space if it fits; otherwise start next line.
            const next = cur + " ";
            if (cur && !fits(next)) {
              linesOut.push(cur.trimEnd());
              cur = "";
            } else {
              cur = next;
            }
            continue;
          }

          if (!cur) {
            if (fits(part)) {
              cur = part;
            } else {
              const chunks = splitTokenByChars(part);
              linesOut.push(...chunks.slice(0, -1));
              cur = chunks[chunks.length - 1] ?? "";
            }
            continue;
          }

          const candidate = cur + part;
          if (fits(candidate)) {
            cur = candidate;
          } else {
            linesOut.push(cur.trimEnd());
            if (fits(part)) {
              cur = part;
            } else {
              const chunks = splitTokenByChars(part);
              linesOut.push(...chunks.slice(0, -1));
              cur = chunks[chunks.length - 1] ?? "";
            }
          }
        }

        if (cur) linesOut.push(cur.trimEnd());
        // Preserve explicit newlines as a blank line break (except after last hard line).
        if (hardLines.length > 1 && hardLine !== hardLines[hardLines.length - 1]) {
          linesOut.push("");
        }
      }

      return linesOut;
    };

    const normalizePdfNewlines = (raw: string): string => {
      // Some payloads include escaped "\\n" sequences instead of real newlines.
      return String(raw ?? "").replace(/\\n/g, "\n");
    };

    const wrapWordsPerLinePreserveNewlines = (raw: string, wordsPerLine: number): string => {
      const normalized = normalizePdfNewlines(raw);
      const lines = normalized.split(/\r?\n/);

      const allWordsCount = lines.reduce((count, line) => {
        const words = line.trim() ? line.trim().split(/\s+/) : [];
        return count + words.length;
      }, 0);

      if (allWordsCount <= wordsPerLine) return normalized;

      const wrappedLines: string[] = [];
      for (const line of lines) {
        if (!line.trim()) {
          wrappedLines.push("");
          continue;
        }
        const words = line.trim().split(/\s+/);
        for (let i = 0; i < words.length; i += wordsPerLine) {
          wrappedLines.push(words.slice(i, i + wordsPerLine).join(" "));
        }
      }
      return wrappedLines.join("\n");
    };

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const isNeedHelp = needHelpIndicators[r];

      if (isNeedHelp) {
        // No left border bar in PDF (matches updated requirement).
      }

      const TABLE_FONT_SIZE_PT = 9;
      const ptToMm = (pt: number) => pt * 0.352778;
      const tableLineH = ptToMm(TABLE_FONT_SIZE_PT) * 1.25;
      const cellPadY = 2;

      // Pagination: keep table rows fully visible.
      // If next row doesn't fit, start a new page and continue rendering rows (do NOT redraw header).
      const channelVal = row.channel ?? "";
      const rowData = includeComment
        ? [
            row.userName ?? row.user ?? "",
            row.action ?? "",
            channelVal ? formatChannelForDisplay(channelVal, t) : "",
            row.response ?? "",
            row.comment ?? "",
            formatDetailTableTimestamp(row.dateTime ?? row.respondedOn, language) ?? "",
          ]
        : [
            row.userName ?? row.user ?? "",
            row.action ?? "",
            channelVal ? formatChannelForDisplay(channelVal, t) : "",
            row.response ?? "",
            formatDetailTableTimestamp(row.dateTime ?? row.respondedOn, language) ?? "",
          ];

      // Set table font metrics BEFORE measuring wrapping.
      doc.setFont("Segoe UI,Helvetica,Arial,sans-serif", "normal");
      doc.setFontSize(TABLE_FONT_SIZE_PT);

      const commentColIdx = includeComment ? 4 : -1;
      const commentText =
        includeComment && commentColIdx >= 0 ? String(rowData[commentColIdx] ?? "") : "";
      const commentMaxW = includeComment && commentColIdx >= 0 ? colWidths[commentColIdx] - 4 : 0;
      const formattedCommentText =
        includeComment && commentColIdx >= 0
          ? wrapWordsPerLinePreserveNewlines(commentText, 3)
          : "";
      const commentLines =
        includeComment && commentColIdx >= 0
          ? wrapTextStrict(formattedCommentText, Math.max(1, commentMaxW))
          : [];
      const actionColIdx = 1;
      const actionMaxW = Math.max(1, colWidths[actionColIdx] - 4);
      let actionLines = doc.splitTextToSize(
        String(rowData[actionColIdx] ?? ""),
        actionMaxW
      );
      if (!actionLines || actionLines.length === 0) {
        actionLines = [""];
      }
      const actionBlockH = cellPadY + actionLines.length * tableLineH + cellPadY;
      let rowH =
        includeComment && commentColIdx >= 0
          ? Math.max(cellH, cellPadY + commentLines.length * tableLineH + cellPadY)
          : cellH;
      rowH = Math.max(rowH, actionBlockH);

      if (y + rowH > pageHeight - BOTTOM_MARGIN) {
        doc.addPage("a4", "portrait");
        y = PDF_MARGIN;
      }

      let colX = PDF_MARGIN;
      // Font already set above for accurate measurement; keep it consistent for rendering.
      doc.setTextColor(0, 0, 0);
      for (let c = 0; c < rowData.length; c++) {
        const isDateTimeCol = c === rowData.length - 1;
        const val = String(rowData[c] ?? "");
        const maxW = colWidths[c] - 4;
        const displayVal = isDateTimeCol ? val.replace(/ /g, "\u00A0") : val;
        const align = c === rowData.length - 1 ? "right" : "left";
        const textX = align === "right" ? colBoundaries[c] - 2 : colX + 2;

        if (includeComment && c === commentColIdx) {
          // Comments: allow wrapping; grow row height to fit.
          const safeLines = commentLines.length > 0 ? commentLines : [""];
          doc.text(safeLines, textX, y + cellPadY + tableLineH * 0.85, { align, baseline: "alphabetic" });
        } else if (c === actionColIdx) {
          if (actionLines.length === 1) {
            doc.text(actionLines[0] ?? "", textX, y + rowH / 2, {
              align: "left",
              baseline: "middle",
            });
          } else {
            const actionStartY =
              y + (rowH - actionLines.length * tableLineH) / 2 + tableLineH * 0.85;
            doc.text(actionLines, textX, actionStartY, {
              align: "left",
              baseline: "alphabetic",
            });
          }
        } else {
          // Other columns: keep single-line rendering for UI parity.
          const lines = isDateTimeCol ? [displayVal] : doc.splitTextToSize(displayVal, Math.max(1, maxW));
          doc.text(lines[0] ?? "", textX, y + rowH / 2, { align, baseline: "middle" });
        }
        colX = colBoundaries[c];
      }
      doc.setTextColor(0, 0, 0);
      // UI-like row separator only (no vertical borders)
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.2);
      doc.line(PDF_MARGIN, y + rowH, PDF_MARGIN + contentWidth, y + rowH);
      doc.setLineWidth(0.6);
      y += rowH;
    }

  };

  order.forEach((incId, idx) => {
    if (idx > 0) doc.addPage("a4", "portrait");
    const rows = groups.get(incId)!;
    renderIncidentPage(rows, incId, idx);
  });

  // Footer: page X of Y for the entire PDF
  const totalPdfPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPdfPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(128, 128, 128);
    const footerText = `${t("page") || "Page"} ${p} ${t("of") || "of"} ${totalPdfPages}`;
    const footerWidth = doc.getTextWidth(footerText);
    doc.text(footerText, (pageWidth - footerWidth) / 2, pageHeight - 10);
  }

  const safeFileName = reportName.replace(/[\\/:*?"<>|]/g, "_");
  doc.save(`${safeFileName}.pdf`);
};

/**
 * Export report to PDF with metadata, pagination, repeated headers, landscape
 */
export const exportReportToPDF = (
  data: SummaryReportRow[] | DetailReportRow[] | SOSReportRow[],
  options: ExportReportOptions,
  t: TranslationFunction
): void => {
  const { reportName, dateRangeLabel, selectedIncidentTitles, visibleColumns, reportDataType, incTypeId } = options;

  // Summary incident reports (not SOS): use card layout, 1 incident per page, A4 portrait
  const isIncidentSummary =
    reportDataType === "summary" &&
    data.length > 0 &&
    (data[0] as SummaryReportRow).incidentTitle !== undefined;
  if (isIncidentSummary) {
    exportSummaryReportToPDF(data as SummaryReportRow[], options, incTypeId ?? 1, t);
    return;
  }

  // Incident detail reports (not SOS): grouped layout with incident header + details table
  const isIncidentDetail =
    reportDataType === "detail" &&
    data.length > 0 &&
    (data[0] as DetailReportRow).incId !== undefined;
  if (isIncidentDetail) {
    exportDetailReportToPDF(data as DetailReportRow[], options, t);
    return;
  }
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const omitIncidentTitle =
    reportDataType === "summary" &&
    selectedIncidentTitles &&
    selectedIncidentTitles.length === 1;
  const pdfColumns = omitIncidentTitle
    ? visibleColumns.filter((c) => c.id !== "incidentTitle")
    : visibleColumns;

  const cleanReportName = decodeHtmlEntities(reportName);
  const cleanDateRange = decodeHtmlEntities(dateRangeLabel);
  const cleanIncidentTitles = selectedIncidentTitles?.map((title) => decodeHtmlEntities(title)) ?? [];

  const drawHeader = (pdfDoc: any) => {
    pdfDoc.setFontSize(16);
    pdfDoc.setFont("helvetica", "bold");
    const titleWidth = pdfDoc.getTextWidth(cleanReportName);
    pdfDoc.text(cleanReportName, (pageWidth - titleWidth) / 2, 14);
    pdfDoc.setDrawColor(200, 200, 200);
    pdfDoc.setLineWidth(0.5);
    pdfDoc.line(MARGIN, 20, pageWidth - MARGIN, 20);
    pdfDoc.setFontSize(10);
    pdfDoc.setFont("helvetica", "normal");
    pdfDoc.text(`${t("dateRange")}: ${cleanDateRange}`, MARGIN, 26);
    if (cleanIncidentTitles.length > 0) {
      const incidentsText = `${t("selectIncidents")}: ${cleanIncidentTitles.slice(0, 3).join(", ")}${cleanIncidentTitles.length > 3 ? "..." : ""}`;
      const metaMaxWidth = pageWidth - MARGIN * 2;
      const incidentLines = pdfDoc.splitTextToSize(incidentsText, metaMaxWidth);
      pdfDoc.text(incidentLines, MARGIN, 32);
    }
  };

  const drawFooter = (pdfDoc: any, pageNum: number) => {
    pdfDoc.setFontSize(9);
    pdfDoc.setFont("helvetica", "normal");
    pdfDoc.setTextColor(128, 128, 128);
    const footerText = `${t("page") || "Page"} ${pageNum}`;
    const footerWidth = pdfDoc.getTextWidth(footerText);
    pdfDoc.text(footerText, (pageWidth - footerWidth) / 2, pageHeight - 10);
    pdfDoc.setTextColor(0, 0, 0);
  };

  const maxWidth = pageWidth - MARGIN * 2;
  let y = START_Y;

  const addNewPage = () => {
    doc.addPage("a4", "landscape");
    drawHeader(doc);
    y = START_Y;
  };

  const ensureSpace = (neededLines: number) => {
    const spaceNeeded = neededLines * LINE_HEIGHT;
    if (y + spaceNeeded > pageHeight - BOTTOM_MARGIN) {
      addNewPage();
    }
  };

  const renderRecordAsCard = (row: Record<string, unknown>) => {
    let prevIncidentTitle = "";
    for (const col of pdfColumns) {
      const val = row[col.id];
      let str = val != null ? String(val) : "";
      str = decodeHtmlEntities(str);
      if (col.id === "incidentTitle" && str === prevIncidentTitle) {
        continue;
      }
      if (col.id === "incidentTitle") {
        prevIncidentTitle = str;
      }
      const displayValue = str || "-";
      const label = `${t(col.labelKey)}: `;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      const labelWidth = doc.getTextWidth(label);
      const valueMaxWidth = Math.max(20, maxWidth - labelWidth);
      const lines = doc.splitTextToSize(displayValue, valueMaxWidth);
      ensureSpace(lines.length);
      doc.text(label, MARGIN, y);
      doc.setFont("helvetica", "normal");
      const valueX = MARGIN + labelWidth;
      doc.text(lines, valueX, y);
      y += lines.length * LINE_HEIGHT;
      if (y > pageHeight - BOTTOM_MARGIN) {
        addNewPage();
      }
    }
    y += CARD_SPACING;
  };

  drawHeader(doc);
  for (let i = 0; i < data.length; i++) {
    if (i > 0) {
      addNewPage();
    }
    ensureSpace(2);
    renderRecordAsCard(data[i] as Record<string, unknown>);
  }

  for (let p = 1; p <= doc.getNumberOfPages(); p++) {
    doc.setPage(p);
    drawHeader(doc);
    drawFooter(doc, p);
  }

  const safeFileName = reportName.replace(/[\\/:*?"<>|]/g, "_");
  doc.save(`${safeFileName}.pdf`);
};
