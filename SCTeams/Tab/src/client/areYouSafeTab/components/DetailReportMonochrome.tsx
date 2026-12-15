import { tokens } from "@fluentui/react-components";
import React from "react";
import type { DetailReportRow, TranslationFunction } from "../utils/reportExport";
import {
  formatChannelForDisplay,
  formatDetailTableTimestamp,
  getMessageBlocksForDetailReport,
  translateIncidentStatus,
} from "../utils/reportExport";
import type { ColumnConfig } from "../utils/reportConfig";
import type { Language } from "../utils/translations";
import {
  formatDateForDisplay,
  formatNumberForLocale,
} from "../utils/localeFormat";

const COL_ID_TO_HEADER_KEY: Record<string, string> = {
  userName: "name",
  channel: "method",
  action: "action",
  response: "response",
  comment: "commentsEscalationNotes",
  dateTime: "dateTime",
};

const stripHtml = (s: string): string => {
  if (!s || typeof s !== "string") return "";
  return s.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
};

const normalizeNewlines = (raw: string): string => {
  // Some payloads include escaped "\\n" sequences instead of real newlines.
  return (raw ?? "").replace(/\\n/g, "\n");
};

const wrapWordsPerLine = (raw: string, wordsPerLine: number): string => {
  const normalized = normalizeNewlines(raw);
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

export interface DetailReportIncidentMeta {
  createdBy?: string;
  startDate?: string;
  status?: string;
  message?: string;
  guidance?: string;
  additionalInfo?: string;
  travelUpdate?: string;
  contactInfo?: string;
  situation?: string;
  totalRecipients?: number;
}

export interface DetailReportMonochromeProps {
  rows: DetailReportRow[];
  incidentTitle: string;
  reportTitle: string;
  reportSubtitle?: string;
  incidentMeta?: DetailReportIncidentMeta;
  refId?: string;
  incTypeId?: number;
  t: TranslationFunction;
  visibleColumns?: ColumnConfig[];
  language?: Language;
}

const DETAIL_LABEL: React.CSSProperties = {
  fontSize: 9,
  fontWeight: 900,
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: tokens.colorNeutralForeground2,
  margin: 0,
};
const DETAIL_VALUE: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  color: tokens.colorNeutralForeground1,
  margin: 0,
};

const DEFAULT_DETAIL_TABLE_COLUMNS: { id: string; headerKey: string }[] = [
  { id: "userName", headerKey: "name" },
  { id: "action", headerKey: "action" },
  { id: "channel", headerKey: "method" },
  { id: "response", headerKey: "response" },
  { id: "dateTime", headerKey: "dateTime" },
];

const DetailReportMonochrome: React.FC<DetailReportMonochromeProps> = ({
  rows,
  incidentTitle,
  reportTitle,
  reportSubtitle,
  incidentMeta,
  refId,
  incTypeId = 1,
  t,
  visibleColumns,
  language = "en-us",
}) => {
  const defaultTableColumns =
    incTypeId === 1
      ? [...DEFAULT_DETAIL_TABLE_COLUMNS, { id: "comment", headerKey: "commentsEscalationNotes" }]
      : DEFAULT_DETAIL_TABLE_COLUMNS;

  const tableColumns =
    visibleColumns && visibleColumns.length > 0
      ? visibleColumns
          .filter((c) => c.id !== "incidentTitle")
          .map((c) => ({
            id: c.id,
            headerKey: COL_ID_TO_HEADER_KEY[c.id] ?? c.labelKey,
          }))
      : defaultTableColumns;
  const totalRecipients = incidentMeta?.totalRecipients ?? rows.length;
  const messageBlocks = getMessageBlocksForDetailReport(incidentMeta as any, incTypeId);

  return (
    <div
      className="report-page detail-report-monochrome"
      style={{
        width: "100%",
        margin: "0 auto",
        backgroundColor: tokens.colorNeutralBackground1,
        padding: 40,
        boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
        border: "1px solid " + tokens.colorNeutralStroke1,
        marginBottom: 40,
        pageBreakAfter: "always",
        fontFamily: "system-ui, -apple-system, sans-serif",
        color: tokens.colorNeutralForeground1,
      }}
    >
      {/* Header: title and subtitle */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          borderBottom: "4px solid " + tokens.colorNeutralForeground2,
          paddingBottom: 24,
          marginBottom: 40,
        }}
      >
        <div>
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
      </div>

      {/* Incident Metadata Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "24px 24px",
          marginBottom: 40,
          paddingBottom: 40,
          borderBottom: "1px solid " + tokens.colorNeutralStroke1,
        }}
      >
        <div>
          <p style={DETAIL_LABEL}>{t("incidentName")}</p>
          <p style={DETAIL_VALUE}>{incidentTitle || "-"}</p>
        </div>
        <div>
          <p style={DETAIL_LABEL}>{t("createdOn")}</p>
          <p style={{ ...DETAIL_VALUE, fontVariantNumeric: "tabular-nums" }}>
            {formatDateForDisplay(incidentMeta?.startDate, language) || "-"}
          </p>
        </div>
        <div>
          <p style={DETAIL_LABEL}>{t("status")}</p>
          <p style={{ ...DETAIL_VALUE, textTransform: "uppercase" }}>
            {translateIncidentStatus(incidentMeta?.status, t) || "-"}
          </p>
        </div>
        <div>
          <p style={DETAIL_LABEL}>{t("createdBy")}</p>
          <p style={DETAIL_VALUE}>{incidentMeta?.createdBy || "-"}</p>
        </div>
        <div>
          <p style={DETAIL_LABEL}>{t("totalRecipients")}</p>
          <p style={{ ...DETAIL_VALUE, fontVariantNumeric: "tabular-nums" }}>
            {formatNumberForLocale(totalRecipients, language)}
          </p>
        </div>
        <div style={{ gridColumn: "span 3" }} />
        {messageBlocks.length > 0 && messageBlocks.map((block, blockIdx) => (
          <div key={block.labelKey} style={{ gridColumn: "1 / -1", marginTop: blockIdx > 0 ? 16 : 8 }}>
            <p style={DETAIL_LABEL}>{t(block.labelKey)}</p>
            <p
              style={{
                fontSize: 14,
                fontWeight: 500,
                lineHeight: 1.6,
                borderLeft: "2px solid " + tokens.colorNeutralForeground2,
                paddingLeft: 16,
                paddingTop: 4,
                paddingBottom: 4,
                color: tokens.colorNeutralForeground1,
                margin: 0,
                whiteSpace: "pre-wrap",
              }}
            >
              {block.value ? stripHtml(block.value) : "-"}
            </p>
          </div>
        ))}
      </div>

      {/* Recipient Data Table */}
      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            textAlign: "left",
            fontSize: 13,
            borderCollapse: "collapse",
          }}
        >
          <thead>
            <tr style={{ borderTop: "2px solid " + tokens.colorNeutralStroke1, borderBottom: "2px solid " + tokens.colorNeutralStroke1 }}>
              {tableColumns.map((col) => (
                <th
                  key={col.id}
                  style={{
                    padding: "16px 12px",
                    fontWeight: 900,
                    fontSize: 9,
                    textTransform: "uppercase",
                    letterSpacing: "0.1em",
                    color: tokens.colorNeutralForeground1,
                    textAlign: col.id === "dateTime" ? "right" : "left",
                  }}
                >
                  {t(col.headerKey)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody style={{ borderBottom: "1px solid " + tokens.colorNeutralStroke1 }}>
            {rows.map((row, idx) => {
              return (
                <tr
                  key={idx}
                  style={{
                    borderBottom: "1px solid " + tokens.colorNeutralStroke1,
                  }}
                >
                  {tableColumns.map((col) => {
                    let value: string;
                    if (col.id === "dateTime") {
                      value =
                        formatDetailTableTimestamp(
                          row.dateTime ?? row.respondedOn,
                          language,
                        ) ?? "";
                    } else {
                      const raw = (row as unknown as Record<string, unknown>)[col.id];
                      value = raw != null ? String(raw) : "";
                      if (col.id === "userName") {
                        value = (row.userName ?? row.user ?? value) || "";
                      }
                      if (col.id === "channel" && value) {
                        value = formatChannelForDisplay(value, t);
                      }
                    }
                    const baseStyle: React.CSSProperties = {
                      padding: "20px 12px",
                      fontWeight: 500,
                      color: tokens.colorNeutralForeground1,
                      fontSize: 13,
                    };
                    const isCommentCell = col.id === "comment";
                    const displayValue = isCommentCell ? wrapWordsPerLine(value, 4) : value;
                    return (
                      <td
                        key={col.id}
                        style={{
                          ...baseStyle,
                          textAlign: col.id === "dateTime" ? "right" : undefined,
                          fontVariantNumeric: col.id === "dateTime" ? "tabular-nums" : undefined,
                          whiteSpace: isCommentCell ? "pre-wrap" : undefined,
                          overflowWrap: isCommentCell ? "anywhere" : undefined,
                          wordBreak: isCommentCell ? "break-word" : undefined,
                        }}
                      >
                        {displayValue}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DetailReportMonochrome;
