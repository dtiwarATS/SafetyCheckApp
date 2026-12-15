import { tokens } from "@fluentui/react-components";
import React from "react";
import { getReportSectionsForIncident } from "../utils/summaryReportLayout";
import type {
  SummaryReportRow,
  DetailReportRow,
  TranslationFunction,
} from "../utils/reportExport";

const DATE_COLUMN_IDS = new Set([
  "dateTime", "respondedOn", "initiatedOn", "messageSentOn", "respondedAt", "closedOn",
]);

interface ColumnConfigLike {
  id: string;
  labelKey: string;
}

interface SummaryReportCardProps {
  row: SummaryReportRow | DetailReportRow;
  variant: "incident" | "incidentDetail";
  incTypeId?: number;
  visibleColumns?: ColumnConfigLike[];
  t: TranslationFunction;
}

const SECTION_SPACING = 20;
const LABEL_COLOR = "#374151";
const VALUE_COLOR = "#111827";

/** Strict field order: LEFT column then RIGHT column (user-specified layout) */
const LEFT_FIELD_IDS = [
  "status",
  "createdBy",
  "team",
  "frequency",
  "totalRecipients",
  "responseRate",
  "notDelivered",
  "delivered",
];
const RIGHT_FIELD_IDS = [
  "createdOn",
  "duration",
  "recurrencePattern",
  "deliveryRate",
  "followUps",
];

/** Strip HTML tags and fix entities for plain text display */
const stripHtml = (s: string): string => {
  if (!s || typeof s !== "string") return "";
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

/** Format date for display (matches ReportsTab formatLocalRespondedOn) */
const formatDateForDisplay = (value: string): string => {
  if (!value) return "";
  const match = value.match(
    /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})(?::\d{2})?$/
  );
  try {
    if (match) {
      const [, month, day, year, hours, minutes] = match;
      const utcDate = new Date(
        Date.UTC(
          parseInt(year, 10),
          parseInt(month, 10) - 1,
          parseInt(day, 10),
          parseInt(hours, 10),
          parseInt(minutes, 10)
        )
      );
      const local = new Date(utcDate.getTime());
      return local.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    }
    const date = new Date(value);
    if (isNaN(date.getTime())) return value;
    return date.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
};

/** Document-page style: no cards, shadows, or dashboard elements */
const documentPageStyle: React.CSSProperties = {
  backgroundColor: tokens.colorNeutralBackground1,
  padding: "24px 0",
  marginBottom: 0,
  pageBreakAfter: "always",
};

const formatDetailCellValue = (colId: string, value: any): string => {
  if (value == null) return "-";
  const str = String(value).trim();
  if (!str) return "-";
  if (str.toLowerCase() === "no") return "-";
  if (DATE_COLUMN_IDS.has(colId)) return formatDateForDisplay(str);
  return str;
};

const SummaryIncidentCard: React.FC<SummaryReportCardProps> = ({
  row,
  variant,
  incTypeId = 1,
  visibleColumns = [],
  t,
}) => {
  if (variant === "incidentDetail" && visibleColumns.length > 0) {
    const detailRow = row as DetailReportRow;
    const detailCols = visibleColumns.filter((c) => c.id !== "incidentTitle");
    return (
      <div className="summary-incident-card" style={documentPageStyle}>
        <div style={{ marginBottom: SECTION_SPACING }}>
          <h4
            style={{
              fontSize: "18px",
              fontWeight: 700,
              color: VALUE_COLOR,
              margin: "0 0 12px 0",
              lineHeight: 1.3,
            }}
          >
            {detailRow.incidentTitle || "-"}
          </h4>
        </div>
        <div>
          <div
            style={{
              fontSize: "13px",
              fontWeight: 600,
              color: VALUE_COLOR,
              marginBottom: "8px",
            }}
          >
            {t("incidentDetails")}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "8px 24px",
              fontSize: "14px",
            }}
          >
            {detailCols.map((col) => {
              const val = (detailRow as Record<string, unknown>)[col.id];
              const displayValue = formatDetailCellValue(col.id, val);
              return (
                <div key={col.id}>
                  <span style={{ color: LABEL_COLOR }}>{t(col.labelKey)}: </span>
                  <span style={{ color: VALUE_COLOR }}>{displayValue || "-"}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // Incident variant - document-page layout
  const incidentRow = row as SummaryReportRow;
  const sections = getReportSectionsForIncident(incidentRow, incTypeId, t, visibleColumns);

  const formatFieldValue = (labelKey: string, value: string | number): string => {
    if (value == null) return "-";
    if (typeof value === "number") return String(value);
    const str = String(value).trim();
    if (!str) return "-";
    if (str.toLowerCase() === "no") return "-";
    // createdOn is already locale-formatted in transformIncidentsToSummaryRows
    return str;
  };

  const fieldsByKey = new Map(sections.fieldsSection.map((f) => [f.labelKey, f]));
  const leftFields = LEFT_FIELD_IDS.map((id) => fieldsByKey.get(id)).filter(
    (f): f is NonNullable<typeof f> => f != null
  );
  const rightFields = RIGHT_FIELD_IDS.map((id) => fieldsByKey.get(id)).filter(
    (f): f is NonNullable<typeof f> => f != null
  );
  const maxRows = Math.max(leftFields.length, rightFields.length);

  const hasResponses = sections.responseBreakdown.length > 0;

  return (
    <div className="summary-incident-card" style={documentPageStyle}>
      {/* (B) Incident Title - bold, larger font, proper spacing below */}
      <div style={{ marginBottom: SECTION_SPACING }}>
        <h4
          style={{
            fontSize: "20px",
            fontWeight: 700,
            color: VALUE_COLOR,
            margin: 0,
            lineHeight: 1.3,
          }}
        >
          {sections.incidentTitle || "-"}
        </h4>
      </div>

      {/* (C) Field Block - strict 2-column grid: LEFT | RIGHT */}
      <div
        style={{
          marginBottom: SECTION_SPACING,
          paddingTop: SECTION_SPACING,
          borderTop: "1px solid #d1d5db",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "8px 32px",
            fontSize: "14px",
            lineHeight: 1.5,
          }}
        >
          {Array.from({ length: maxRows }, (_, i) => (
            <React.Fragment key={i}>
              <div>
                {leftFields[i] ? (
                  <>
                    <span style={{ color: LABEL_COLOR }}>{t(leftFields[i].labelKey)}: </span>
                    <span style={{ color: VALUE_COLOR }}>
                      {formatFieldValue(leftFields[i].labelKey, leftFields[i].value)}
                    </span>
                  </>
                ) : (
                  "\u00A0"
                )}
              </div>
              <div>
                {rightFields[i] ? (
                  <>
                    <span style={{ color: LABEL_COLOR }}>{t(rightFields[i].labelKey)}: </span>
                    <span style={{ color: VALUE_COLOR }}>
                      {formatFieldValue(rightFields[i].labelKey, rightFields[i].value)}
                    </span>
                  </>
                ) : (
                  "\u00A0"
                )}
              </div>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* (D) Responses Section - metric boxes: label on top, value below, centered */}
      {hasResponses && (
        <div
          style={{
            marginBottom: SECTION_SPACING,
            paddingTop: SECTION_SPACING,
           paddingBottom: "14px"
          }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
            }}
          >
            {sections.responseBreakdown.map(({ label, count }, idx) => (
              <div
                key={`${label}-${idx}`}
                className="summary-report-response-metric-box"
                style={{
                  padding: "8px",
                  backgroundColor: tokens.colorNeutralBackground3,
                  border: "1px solid #e5e7eb",
                  borderRadius: "6px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  textAlign: "center",
                }}
              >
                <div
                  style={{
                    fontSize: "16px",
                    color: LABEL_COLOR,
                    marginBottom: 4,
                    lineHeight: 1.2,
                  }}
                >
                  {label}
                </div>
                <div
                  style={{
                    fontSize: "18px",
                    fontWeight: 700,
                    color: VALUE_COLOR,
                  }}
                >
                  {count}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* (E) Text Section - single label, full width, proper spacing */}
      {sections.textFieldsSection.map(({ labelKey, value }, idx) =>
        value ? (
          <div
            key={labelKey}
            style={{
              marginBottom: SECTION_SPACING,
              paddingTop: SECTION_SPACING,
              borderTop: "1px solid #d1d5db",
            }}
          >
            <div
              style={{
                fontSize: "14px",
                fontWeight: 600,
                color: LABEL_COLOR,
                marginBottom: 6,
              }}
            >
              {t(labelKey)}:
            </div>
            <div
              style={{
                fontSize: "14px",
                color: VALUE_COLOR,
                lineHeight: 1.6,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {stripHtml(value)}
            </div>
          </div>
        ) : null
      )}
    </div>
  );
};

export default SummaryIncidentCard;
