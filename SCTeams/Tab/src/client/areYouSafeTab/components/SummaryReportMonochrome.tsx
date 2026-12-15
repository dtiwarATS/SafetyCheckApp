import { tokens } from "@fluentui/react-components";
import React from "react";
import {
  getReportSectionsForIncident,
  getMessageBlocksForIncidentType,
} from "../utils/reportExport";
import type {
  SummaryReportRow,
  TranslationFunction,
} from "../utils/reportExport";
import type { ColumnConfig } from "../utils/reportConfig";

/** Strip HTML tags and fix entities for plain text display */
const stripHtml = (s: string): string => {
  if (!s || typeof s !== "string") return "";
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

/** Parse numeric percentage from responseRate string (e.g. "85%" -> 85) */
const parseResponseRatePercent = (val: string | undefined): number => {
  if (!val || typeof val !== "string") return 0;
  const m = val.match(/(\d+)/);
  return m ? Math.min(100, Math.max(0, parseInt(m[1], 10))) : 0;
};

/** Recurrence Pattern has a value = non-empty and not "No" (case-insensitive) */
const hasRecurrencePattern = (val: string | undefined): boolean => {
  const s = String(val ?? "").trim();
  return s.length > 0 && s.toLowerCase() !== "no";
};

/** Format field value for display: "No" or empty -> "-" */
const formatFieldValue = (val: string | undefined): string => {
  if (val == null) return "-";
  const s = String(val).trim();
  if (!s || s.toLowerCase() === "no") return "-";
  return s;
};

export interface SummaryReportMonochromeProps {
  row: SummaryReportRow;
  reportDate: string;
  reportTitle: string;
  reportSubtitle?: string;
  incTypeId: number;
  t: TranslationFunction;
  visibleColumns?: ColumnConfig[];
}

const LABEL_STYLE: React.CSSProperties = {
  fontSize: "10px",
  fontWeight: 900,
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  borderBottom: "1px solid " + tokens.colorNeutralStroke1,
  display: "block",
  marginBottom: 4,
  color: tokens.colorNeutralForeground1,
};

const SummaryReportMonochrome: React.FC<SummaryReportMonochromeProps> = ({
  row,
  reportTitle,
  incTypeId,
  t,
  visibleColumns,
  reportDate: _reportDate,
  reportSubtitle: _reportSubtitle,
}) => {
  const isSafetyCheck = incTypeId === 1;
  const sections =
    visibleColumns && visibleColumns.length > 0
      ? getReportSectionsForIncident(row, incTypeId, t, visibleColumns)
      : null;
  const responseRatePercent = parseResponseRatePercent(row.responseRate);
  const textBlocks = sections
    ? sections.textFieldsSection
    : getMessageBlocksForIncidentType(row, incTypeId);
  const showFrequency = isSafetyCheck && !hasRecurrencePattern(row.recurrencePattern);
  const responseBreakdown = sections
    ? sections.responseBreakdown
    : row.responseBreakdown ??
      (isSafetyCheck
        ? [
            { label: t("iAmSafe"), count: row.safeCount ?? 0 },
            { label: t("iNeedAssistance"), count: row.needHelpCount ?? 0 },
            { label: t("notResponded"), count: row.notRespondedCount ?? 0 },
          ]
        : []);

  const fieldsByKey = sections
    ? new Map(sections.fieldsSection.map((f) => [f.labelKey, f]))
    : null;
  const hasField = (labelKey: string) =>
    !fieldsByKey || fieldsByKey.has(labelKey);
  const labelKeyToRowKey: Record<string, string> = {
    notDelivered: "notDeliveredCount",
    delivered: "deliveredCount",
  };
  const getFieldValue = (labelKey: string): string | number => {
    if (fieldsByKey) {
      const f = fieldsByKey.get(labelKey);
      return f != null ? f.value : "";
    }
    const rowKey = labelKeyToRowKey[labelKey] ?? labelKey;
    const v = (row as Record<string, unknown>)[rowKey];
    if (v == null) return "";
    if (typeof v === "string" || typeof v === "number") return v;
    // Defensive: some fields may come through as objects; convert them safely.
    return String(v);
  };

  return (
    <div
      className="report-page summary-report-monochrome"
      style={{
        width: "95%",
        maxWidth: "100%",
        margin: "0 auto",
        backgroundColor: tokens.colorNeutralBackground1,
        boxSizing: "border-box",
        padding: 40,
        boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
        border: "1px solid " + tokens.colorNeutralStroke1,
        marginTop:"5px",
        marginLeft:"2.5%",
        marginRight:"5px",
        marginBottom:"5px",
        pageBreakAfter: "always",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: tokens.colorNeutralForeground1,
      }}
    >
      {/* Header */}
      <div
        style={{
          borderBottom: "4px solid " + tokens.colorNeutralForeground2,
          paddingBottom: 16,
          marginBottom: 32,
        }}
      >
        <h1
          style={{
            fontSize: "1.875rem",
            fontWeight: 900,
            textTransform: "uppercase",
            letterSpacing: "-0.025em",
            margin: 0,
            lineHeight: 1.2,
            color: tokens.colorNeutralForeground1,
          }}
        >
          {reportTitle}
        </h1>
      </div>

      {/* Two-column grid: Core Data | Performance Metrics (original layout, filtered by visibleColumns) */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 48,
          marginBottom: 40,
        }}
      >
        {/* Left: Core Data */}
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          {/* Incident Title - always shown, most important identifier */}
          <div>
            <label style={LABEL_STYLE}>{t("incidentTitle")}</label>
            <p style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: tokens.colorNeutralForeground1 }}>
              {(sections?.incidentTitle ?? row.incidentTitle) || "-"}
            </p>
          </div>
          {(hasField("createdOn") || hasField("createdBy")) && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {hasField("createdOn") && (
                <div>
                  <label style={LABEL_STYLE}>{t("createdOn")}</label>
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {String(getFieldValue("createdOn") || "-")}
                  </p>
                </div>
              )}
              {hasField("createdBy") && (
                <div>
                  <label style={LABEL_STYLE}>{t("createdBy")}</label>
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {String(getFieldValue("createdBy") || "-")}
                  </p>
                </div>
              )}
            </div>
          )}
          {(hasField("status") || hasField("duration")) && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {hasField("status") && (
                <div>
                  <label style={LABEL_STYLE}>{t("status")}</label>
                  <p style={{ fontSize: 14, fontWeight: 700, margin: 0, textTransform: "uppercase", color: tokens.colorNeutralForeground1 }}>
                    {String(getFieldValue("status") || "-")}
                  </p>
                </div>
              )}
              {hasField("duration") && (
                <div>
                  <label style={LABEL_STYLE}>{t("duration")}</label>
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {String(getFieldValue("duration") || "-")}
                  </p>
                </div>
              )}
            </div>
          )}
          {isSafetyCheck && (hasField("frequency") || hasField("recurrencePattern") || hasField("followUps")) && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              {(hasField("frequency") || hasField("recurrencePattern")) && (
                <div>
                  {(showFrequency && hasField("frequency")) ||
                  (hasRecurrencePattern(String(getFieldValue("recurrencePattern") ?? row.recurrencePattern)) &&
                    hasField("recurrencePattern")) ? (
                    <>
                      <label style={LABEL_STYLE}>{t("frequency")}</label>
                      <p style={{ fontSize: 14, fontWeight: 500, margin: 0, color: tokens.colorNeutralForeground1 }}>
                        {showFrequency
                          ? String(getFieldValue("frequency") || "-")
                          : String(getFieldValue("recurrencePattern") || "-")}
                      </p>
                    </>
                  ) : null}
                </div>
              )}
              {hasField("followUps") && (
                <div>
                  <label style={LABEL_STYLE}>{t("followUp")}</label>
                  <p style={{ fontSize: 14, fontWeight: 500, margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {formatFieldValue(String(getFieldValue("followUps")))}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Performance Metrics box */}
        {(hasField("totalRecipients") || hasField("deliveryRate") || hasField("responseRate") || hasField("notDelivered") || hasField("delivered")) && (
          <div
            style={{
              border: "2px solid " + tokens.colorNeutralStroke1,
              padding: 24,
              backgroundColor: tokens.colorNeutralBackground3,
            }}
          >
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 32 }}>
              {hasField("totalRecipients") && (
                <div>
                  <p style={{ fontSize: "2.25rem", fontWeight: 900, margin: "0 0 4px 0", color: tokens.colorNeutralForeground1 }}>
                    {getFieldValue("totalRecipients") ?? 0}
                  </p>
                  <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {t("totalRecipients")}
                  </p>
                </div>
              )}
              {hasField("deliveryRate") && (
                <div>
                  <p style={{ fontSize: "2.25rem", fontWeight: 900, margin: "0 0 4px 0", color: tokens.colorNeutralForeground1 }}>
                    {getFieldValue("deliveryRate") ?? "-"}
                  </p>
                  <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {t("deliveryRate")}
                  </p>
                </div>
              )}
              {isSafetyCheck && hasField("responseRate") && (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    paddingTop: 16,
                    borderTop: "1px solid " + tokens.colorNeutralStroke1,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                      marginBottom: 8,
                    }}
                  >
                    <span style={{ ...LABEL_STYLE, marginBottom: 0, borderBottom: "none" }}>{t("responseRate")}</span>
                    <span style={{ fontSize: "1.5rem", fontWeight: 900, color: tokens.colorNeutralForeground1 }}>
                      {String(getFieldValue("responseRate") ?? "-")}
                    </span>
                  </div>
                  <div
                    style={{
                      width: "100%",
                      height: 16,
                      backgroundColor: tokens.colorNeutralStroke1,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${responseRatePercent}%`,
                        height: "100%",
                        backgroundColor: tokens.colorNeutralForeground1,
                      }}
                    />
                  </div>
                </div>
              )}
              {!isSafetyCheck && hasField("notDelivered") && (
                <div>
                  <p style={{ fontSize: "2.25rem", fontWeight: 900, margin: "0 0 4px 0", color: tokens.colorNeutralForeground1 }}>
                    {getFieldValue("notDelivered") ?? 0}
                  </p>
                  <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {t("notDelivered")}
                  </p>
                </div>
              )}
              {!isSafetyCheck && hasField("delivered") && (
                <div>
                  <p style={{ fontSize: "2.25rem", fontWeight: 900, margin: "0 0 4px 0", color: tokens.colorNeutralForeground1 }}>
                    {getFieldValue("delivered") ?? 0}
                  </p>
                  <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", margin: 0, color: tokens.colorNeutralForeground1 }}>
                    {t("delivered")}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Response Breakdown (only for Safety Check type 1) */}
      {responseBreakdown.length > 0 && (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${responseBreakdown.length}, 1fr)`,
          gap: 0,
          border: "2px solid " + tokens.colorNeutralStroke1,
          marginBottom: 40,
        }}
      >
        {responseBreakdown.map((item, idx) => {
          const isNeedHelp = item.label.toLowerCase().includes("need") && item.label.toLowerCase().includes("help");
          return (
            <div
              key={`${item.label}-${idx}`}
              style={{
                padding: 24,
                textAlign: "center",
                borderRight: idx < responseBreakdown.length - 1 ? "2px solid " + tokens.colorNeutralStroke1 : "none",
                backgroundColor: idx === 1 ? tokens.colorNeutralBackground3 : "transparent",
              }}
            >
              <p
                style={{
                  fontSize: 10,
                  fontWeight: 900,
                  textTransform: "uppercase",
                  margin: "0 0 4px 0",
                  color: tokens.colorNeutralForeground1,
                  textDecoration: isNeedHelp ? "underline" : "none",
                }}
              >
                {item.label}
              </p>
              <p style={{ fontSize: "2.25rem", fontWeight: 900, margin: 0, color: tokens.colorNeutralForeground1 }}>{item.count}</p>
            </div>
          );
        })}
      </div>
      )}

      {/* Message / Guidance / Additional fields per incident type */}
      {textBlocks.length > 0 && textBlocks.map((block) => (
        <div
          key={block.labelKey}
          style={{
            marginBottom: 24,
            padding: 24,
            border: "1px solid " + tokens.colorNeutralStroke1,
            borderLeft: "8px solid " + tokens.colorNeutralForeground2,
          }}
        >
          <h4 style={{ ...LABEL_STYLE, marginBottom: 8, borderBottom: "none" }}>
            {t(block.labelKey)}
          </h4>
          <p
            style={{
              fontSize: 14,
              fontWeight: 500,
              lineHeight: 1.6,
              margin: 0,
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              color: tokens.colorNeutralForeground1,
            }}
          >
            {stripHtml(block.value)}
          </p>
        </div>
      ))}
    </div>
  );
};

export default SummaryReportMonochrome;
