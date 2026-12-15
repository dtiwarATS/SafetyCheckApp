/**
 * Report configuration for Reports Tab
 * Defines report types, column configs, and mappings
 */

export type ReportVariant = "summary" | "detail" | "responses";

export interface ReportTypeConfig {
  id: string;
  labelKey: string;
  incTypeId: number | null; // 1-5 for incident types, null for SOS
  variant: ReportVariant;
  isSos: boolean;
  /** When true, omitted from Reports tab report dropdown (config row still used for lookups/exports). */
  hideFromReportPicker?: boolean;
}

export const REPORT_TYPES: ReportTypeConfig[] = [
  { id: "safetyCheckSummary", labelKey: "safetyCheckSummaryReport", incTypeId: 1, variant: "summary", isSos: false },
  { id: "safetyCheckDetail", labelKey: "safetyCheckDetailReport", incTypeId: 1, variant: "detail", isSos: false, hideFromReportPicker: false },
  { id: "safetyAlertSummary", labelKey: "safetyAlertSummaryReport", incTypeId: 2, variant: "summary", isSos: false },
  { id: "safetyAlertDetail", labelKey: "safetyAlertDetailReport", incTypeId: 2, variant: "detail", isSos: false, hideFromReportPicker: false },
  { id: "importantBulletinSummary", labelKey: "importantBulletinSummaryReport", incTypeId: 3, variant: "summary", isSos: false },
  { id: "importantBulletinDetail", labelKey: "importantBulletinDetailReport", incTypeId: 3, variant: "detail", isSos: false, hideFromReportPicker: false },
  { id: "travelAdvisorySummary", labelKey: "travelAdvisorySummaryReport", incTypeId: 4, variant: "summary", isSos: false },
  { id: "travelAdvisoryDetail", labelKey: "travelAdvisoryDetailReport", incTypeId: 4, variant: "detail", isSos: false, hideFromReportPicker: false },
  { id: "stakeholderNoticeSummary", labelKey: "stakeholderNoticeSummaryReport", incTypeId: 5, variant: "summary", isSos: false },
  { id: "stakeholderNoticeDetail", labelKey: "stakeholderNoticeDetailReport", incTypeId: 5, variant: "detail", isSos: false, hideFromReportPicker: false },
];

export const REPORT_TYPES_FOR_PICKER = REPORT_TYPES.filter((r) => !r.hideFromReportPicker);

export const DEFAULT_REPORT_TYPE = "safetyCheckSummary";

export interface ColumnConfig {
  id: string;
  labelKey: string;
  mandatory: boolean;
  defaultVisible: boolean;
}

export const SUMMARY_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "createdOn", labelKey: "createdOn", mandatory: true, defaultVisible: true },
  { id: "createdBy", labelKey: "createdBy", mandatory: true, defaultVisible: true },
  { id: "status", labelKey: "status", mandatory: true, defaultVisible: true },
  { id: "duration", labelKey: "duration", mandatory: false, defaultVisible: true },
  { id: "frequency", labelKey: "frequency", mandatory: false, defaultVisible: true },
  { id: "recurrencePattern", labelKey: "recurrencePattern", mandatory: false, defaultVisible: true },
  { id: "totalRecipients", labelKey: "totalRecipients", mandatory: false, defaultVisible: true },
  { id: "deliveryRate", labelKey: "deliveryRate", mandatory: false, defaultVisible: true },
  { id: "responseRate", labelKey: "responseRate", mandatory: false, defaultVisible: true },
  { id: "safeCount", labelKey: "safe", mandatory: false, defaultVisible: true },
  { id: "needHelpCount", labelKey: "needHelp", mandatory: false, defaultVisible: true },
  { id: "notRespondedCount", labelKey: "notResponded", mandatory: false, defaultVisible: true },
  { id: "message", labelKey: "message", mandatory: false, defaultVisible: true },
  { id: "followUps", labelKey: "followUps", mandatory: false, defaultVisible: true },
];

export const DETAIL_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "userName", labelKey: "name", mandatory: true, defaultVisible: true },
  { id: "action", labelKey: "action", mandatory: false, defaultVisible: true },
  { id: "channel", labelKey: "channel", mandatory: true, defaultVisible: true },
  { id: "response", labelKey: "response", mandatory: true, defaultVisible: true },
  { id: "comment", labelKey: "comment", mandatory: false, defaultVisible: true },
  { id: "dateTime", labelKey: "respondedOn", mandatory: true, defaultVisible: true },
];

/** Summary columns for Safety Alert (type 2): Guidance instead of Message. */
export const SAFETY_ALERT_SUMMARY_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "createdOn", labelKey: "createdOn", mandatory: true, defaultVisible: true },
  { id: "createdBy", labelKey: "createdBy", mandatory: true, defaultVisible: true },
  { id: "status", labelKey: "status", mandatory: true, defaultVisible: true },
  { id: "duration", labelKey: "duration", mandatory: false, defaultVisible: true },
  { id: "totalRecipients", labelKey: "totalRecipients", mandatory: false, defaultVisible: true },
  { id: "deliveryRate", labelKey: "deliveryRate", mandatory: false, defaultVisible: true },
  { id: "notDeliveredCount", labelKey: "notDelivered", mandatory: false, defaultVisible: true },
  { id: "deliveredCount", labelKey: "delivered", mandatory: false, defaultVisible: true },
  { id: "guidance", labelKey: "guidance", mandatory: false, defaultVisible: true },
];

/** Summary columns for Important Bulletin (type 3): Guidance, Additional Information. */
export const IMPORTANT_BULLETIN_SUMMARY_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "createdOn", labelKey: "createdOn", mandatory: true, defaultVisible: true },
  { id: "createdBy", labelKey: "createdBy", mandatory: true, defaultVisible: true },
  { id: "status", labelKey: "status", mandatory: true, defaultVisible: true },
  { id: "duration", labelKey: "duration", mandatory: false, defaultVisible: true },
  { id: "totalRecipients", labelKey: "totalRecipients", mandatory: false, defaultVisible: true },
  { id: "deliveryRate", labelKey: "deliveryRate", mandatory: false, defaultVisible: true },
  { id: "notDeliveredCount", labelKey: "notDelivered", mandatory: false, defaultVisible: true },
  { id: "deliveredCount", labelKey: "delivered", mandatory: false, defaultVisible: true },
  { id: "guidance", labelKey: "guidance", mandatory: false, defaultVisible: true },
  { id: "additionalInfo", labelKey: "additionalInformation", mandatory: false, defaultVisible: true },
];

/** Summary columns for Travel Advisory (type 4): Travel Update, Guidance, Contact Information. */
export const TRAVEL_ADVISORY_SUMMARY_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "createdOn", labelKey: "createdOn", mandatory: true, defaultVisible: true },
  { id: "createdBy", labelKey: "createdBy", mandatory: true, defaultVisible: true },
  { id: "status", labelKey: "status", mandatory: true, defaultVisible: true },
  { id: "duration", labelKey: "duration", mandatory: false, defaultVisible: true },
  { id: "totalRecipients", labelKey: "totalRecipients", mandatory: false, defaultVisible: true },
  { id: "deliveryRate", labelKey: "deliveryRate", mandatory: false, defaultVisible: true },
  { id: "notDeliveredCount", labelKey: "notDelivered", mandatory: false, defaultVisible: true },
  { id: "deliveredCount", labelKey: "delivered", mandatory: false, defaultVisible: true },
  { id: "travelUpdate", labelKey: "travelUpdate", mandatory: false, defaultVisible: true },
  { id: "guidance", labelKey: "guidance", mandatory: false, defaultVisible: true },
  { id: "contactInfo", labelKey: "contactInformation", mandatory: false, defaultVisible: true },
];

/** Summary columns for Stakeholder Notice (type 5): Situation, Additional Information. */
export const STAKEHOLDER_NOTICE_SUMMARY_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "createdOn", labelKey: "createdOn", mandatory: true, defaultVisible: true },
  { id: "createdBy", labelKey: "createdBy", mandatory: true, defaultVisible: true },
  { id: "status", labelKey: "status", mandatory: true, defaultVisible: true },
  { id: "duration", labelKey: "duration", mandatory: false, defaultVisible: true },
  { id: "totalRecipients", labelKey: "totalRecipients", mandatory: false, defaultVisible: true },
  { id: "deliveryRate", labelKey: "deliveryRate", mandatory: false, defaultVisible: true },
  { id: "notDeliveredCount", labelKey: "notDelivered", mandatory: false, defaultVisible: true },
  { id: "deliveredCount", labelKey: "delivered", mandatory: false, defaultVisible: true },
  { id: "situation", labelKey: "situation", mandatory: false, defaultVisible: true },
  { id: "additionalInfo", labelKey: "additionalInformation", mandatory: false, defaultVisible: true },
];

/** Detail columns for non-Safety Check types (2-5): no response/comment, only delivery status in action. */
export const NON_SAFETY_CHECK_DETAIL_COLUMNS: ColumnConfig[] = [
  { id: "incidentTitle", labelKey: "incidentTitle", mandatory: true, defaultVisible: true },
  { id: "userName", labelKey: "name", mandatory: true, defaultVisible: true },
  { id: "action", labelKey: "action", mandatory: true, defaultVisible: true },
  { id: "channel", labelKey: "channel", mandatory: true, defaultVisible: true },
  { id: "response", labelKey: "response", mandatory: true, defaultVisible: true },
  { id: "dateTime", labelKey: "respondedOn", mandatory: false, defaultVisible: true },
];

export function getReportTypeConfig(reportTypeId: string): ReportTypeConfig | undefined {
  return REPORT_TYPES.find((r) => r.id === reportTypeId);
}

export function getColumnsForReportType(reportTypeId: string): ColumnConfig[] {
  const config = getReportTypeConfig(reportTypeId);
  if (!config) return DETAIL_COLUMNS;
  const isSafetyCheck = config.incTypeId === 1;
  if (config.variant === "summary") {
    if (isSafetyCheck) return SUMMARY_COLUMNS;
    switch (config.incTypeId) {
      case 2: return SAFETY_ALERT_SUMMARY_COLUMNS;
      case 3: return IMPORTANT_BULLETIN_SUMMARY_COLUMNS;
      case 4: return TRAVEL_ADVISORY_SUMMARY_COLUMNS;
      case 5: return STAKEHOLDER_NOTICE_SUMMARY_COLUMNS;
      default: return SAFETY_ALERT_SUMMARY_COLUMNS;
    }
  }
  return isSafetyCheck ? DETAIL_COLUMNS : NON_SAFETY_CHECK_DETAIL_COLUMNS;
}

/**
 * Get column configs for custom response columns (manage responses).
 * Used to append dynamic columns to Safety Check Summary report.
 */
export function getCustomResponseColumns(customColumnIds: string[]): ColumnConfig[] {
  return customColumnIds.map((id) => {
    const label = id.startsWith("customResp:") ? id.slice("customResp:".length) : id;
    return {
      id,
      labelKey: label,
      mandatory: false,
      defaultVisible: true,
    };
  });
}

export function getInitialVisibleColumnIds(reportTypeId: string): Set<string> {
  const columns = getColumnsForReportType(reportTypeId);
  return new Set(columns.filter((c) => c.mandatory || c.defaultVisible).map((c) => c.id));
}

export type DateRangePreset =
  | "lastWeek"
  | "lastMonth"
  | "last3Months"
  | "last6Months"
  | "lastYear"
  | "custom";

export function getDateRangeBounds(
  preset: DateRangePreset,
  customStart?: Date | null,
  customEnd?: Date | null
): { startDate: Date; endDate: Date } {
  if (preset === "custom") {
    const hasValidStart = !!customStart && !isNaN(customStart.getTime());
    const hasValidEnd = !!customEnd && !isNaN(customEnd.getTime());

    // While user is picking custom dates (typically end date first/second),
    // we want an empty incident dropdown until both dates are present.
    if (!hasValidStart || !hasValidEnd) {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() - 1); // ensures start > end
      return { startDate: start, endDate: end };
    }

    const start = new Date(customStart!);
    start.setHours(0, 0, 0, 0);
    const end = new Date(customEnd!);
    end.setHours(23, 59, 59, 999);
    return { startDate: start, endDate: end };
  }

  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);

  const startDate = new Date(endDate);
  startDate.setHours(0, 0, 0, 0);

  switch (preset) {
    case "lastWeek":
      startDate.setDate(startDate.getDate() - 7);
      break;
    case "lastMonth":
      startDate.setMonth(startDate.getMonth() - 1);
      break;
    case "last3Months":
      startDate.setMonth(startDate.getMonth() - 3);
      break;
    case "last6Months":
      startDate.setMonth(startDate.getMonth() - 6);
      break;
    case "lastYear": {
      const prevYear = startDate.getFullYear() - 1;
      startDate.setFullYear(prevYear);
      startDate.setMonth(0);
      startDate.setDate(1);
      endDate.setFullYear(prevYear);
      endDate.setMonth(11);
      endDate.setDate(31);
      endDate.setHours(23, 59, 59, 999);
      break;
    }
    default:
      // Default to last 3 months
      startDate.setMonth(startDate.getMonth() - 3);
  }

  return { startDate, endDate };
}

export const DATE_RANGE_PRESETS: { value: DateRangePreset; labelKey: string }[] = [
  { value: "lastWeek", labelKey: "lastWeek" },
  { value: "lastMonth", labelKey: "lastMonth" },
  { value: "last3Months", labelKey: "last3Months" },
  { value: "last6Months", labelKey: "last6Months" },
  { value: "lastYear", labelKey: "lastYear" },
];

export const DEFAULT_DATE_RANGE: DateRangePreset = "lastWeek";
