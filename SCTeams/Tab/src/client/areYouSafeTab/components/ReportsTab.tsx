import React, { useState, useMemo, useEffect } from "react";
import {
  tokens,
  Button,
  FluentProvider,
  Dropdown,
  Option,
  Spinner,
  Tooltip,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
} from "@fluentui/react-components";

import { MultiSelect } from "react-multi-select-component";
import SummaryIncidentCard from "./SummaryIncidentCard";
import SummaryReportMonochrome from "./SummaryReportMonochrome";
import DetailReportMonochrome from "./DetailReportMonochrome";

import {
  getDetailReportData,
  getIncDataToCopyInc,
} from "../service/botService";
import { useAppContext } from "../context/AppContext";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import {
  exportToPDF,
  transformIncidentsToSummaryRows,
  transformToDetailRowsWithIncidentTitle,
  exportReportToExcel,
  exportReportToPDF,
  getCustomResponseColumnIds,
  type DetailReportRow,
  type SummaryReportRow,
  type IncidentMetadata,
} from "../utils/reportExport";
import {
  REPORT_TYPES_FOR_PICKER,
  DEFAULT_REPORT_TYPE,
  DATE_RANGE_PRESETS,
  DEFAULT_DATE_RANGE,
  getDateRangeBounds,
  getReportTypeConfig,
  getColumnsForReportType,
  getInitialVisibleColumnIds,
  getCustomResponseColumns,
  type DateRangePreset,
} from "../utils/reportConfig";
import { Incident } from "./Incident";
import { useTranslation } from "../utils/translations";
import { useErrorHandler } from "../hooks/useErrorHandler";
import { formatedDate } from "../utility/utility";
import { DatePicker } from "@fluentui/react-datepicker-compat";
import {
  formatDateForDisplay,
  getLocalizedDatePickerStrings,
} from "../utils/localeFormat";

const formatDateToYyyyMmDd = (date: Date | null | undefined): string =>
  date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : "";

const getIncidentStartMs = (inc: Pick<Incident, "startDate">): number => {
  if (!inc?.startDate) return Number.NEGATIVE_INFINITY;
  const d = new Date(inc.startDate);
  return isNaN(d.getTime()) ? Number.NEGATIVE_INFINITY : d.getTime();
};

const compareIncidentsByStartDateDesc = (
  a: Pick<Incident, "startDate" | "incId">,
  b: Pick<Incident, "startDate" | "incId">
): number => {
  const aMs = getIncidentStartMs(a);
  const bMs = getIncidentStartMs(b);
  if (aMs !== bMs) return bMs - aMs;
  return (Number(b.incId) || 0) - (Number(a.incId) || 0);
};

const truncateDropdownValue = (value: string, maxLength = 28): string => {
  const characters = Array.from(value);
  return characters.length > maxLength
    ? `${characters.slice(0, maxLength - 1).join("")}…`
    : value;
};

interface ReportsTabProps {
  incidentData: Incident[];
  userId: string;
}

type ReportDataType = SummaryReportRow | DetailReportRow;

const ReportsTab: React.FC<ReportsTabProps> = ({ incidentData, userId }) => {
  const userTheme = useTeamsFluentTheme();
  const { state } = useAppContext();
  const { t, language } = useTranslation();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: state?.botUserInfo?.team_id,
    userName: state?.botUserInfo?.user_name,
    userAadObjId: state?.botUserInfo?.user_aadobject_id,
  });

  const [selectedReportType, setSelectedReportType] = useState<string>(DEFAULT_REPORT_TYPE);
  const [dateRangePreset, setDateRangePreset] = useState<DateRangePreset>(DEFAULT_DATE_RANGE);
  const [customDateStart, setCustomDateStart] = useState<string>("");
  const [customDateEnd, setCustomDateEnd] = useState<string>("");
  const [selectedIncidentIds, setSelectedIncidentIds] = useState<string[]>([]);
  const [visibleColumnIds, setVisibleColumnIds] = useState<Set<string>>(() =>
    getInitialVisibleColumnIds(DEFAULT_REPORT_TYPE)
  );
  const [reportData, setReportData] = useState<ReportDataType[]>([]);
  const [reportDataType, setReportDataType] = useState<"summary" | "detail" | "sos">("detail");
  const [detailIncidentMeta, setDetailIncidentMeta] = useState<Map<number, IncidentMetadata> | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [hasGeneratedReport, setHasGeneratedReport] = useState<boolean>(false);

  const reportConfig = getReportTypeConfig(selectedReportType);
  const datePickerStrings = useMemo(
    () => getLocalizedDatePickerStrings(language),
    [language]
  );
  const formatCustomDate = (date?: Date): string =>
    formatDateForDisplay(date, language);

  // When no report is generated yet, avoid the reports tab pane becoming a scroll container
  // (it can clip the MultiSelect dropdown). Once the user generates a report, we restore
  // the normal tab-pane scrolling behavior.
  useEffect(() => {
    if (typeof document === "undefined") return;

    const pane = document.getElementById("incTab-tabpane-reports");
    if (!pane) return;

    if (!hasGeneratedReport) {
      pane.style.setProperty("max-height", "none", "important");
      pane.style.setProperty("overflow-y", "visible", "important");
    } else {
      pane.style.setProperty("max-height", "77vh", "important");
      pane.style.setProperty("overflow-y", "auto", "important");
    }

    return () => {
      pane.style.removeProperty("max-height");
      pane.style.removeProperty("overflow-y");
    };
  }, [hasGeneratedReport]);

  const { startDate: rangeStart, endDate: rangeEnd } = useMemo(
    () =>
      getDateRangeBounds(
        dateRangePreset,
        customDateStart ? new Date(customDateStart) : null,
        customDateEnd ? new Date(customDateEnd) : null
      ),
    [dateRangePreset, customDateStart, customDateEnd]
  );

  const filteredIncidents = useMemo(() => {
    if (!incidentData) return [];
    let list = incidentData.filter(
      (inc) => !inc.isSavedAsDraft && !inc.isSaveAsTemplate
    );
    if (reportConfig && reportConfig.incTypeId != null) {
      list = list.filter((inc) => inc.incTypeId === reportConfig.incTypeId);
    }
    list = list.filter((inc) => {
      // When custom date input is incomplete (we intentionally produce an "empty range"),
      // we want a completely empty incident dropdown.
      if (rangeStart.getTime() > rangeEnd.getTime()) return false;

      const incDate = inc.startDate ? new Date(inc.startDate) : null;
      if (!incDate || isNaN(incDate.getTime())) return true;
      if (incDate >= rangeStart && incDate <= rangeEnd) return true;

      // Include recurring series whose latest/active occurrence overlaps [rangeStart, rangeEnd]
      if (inc.incType === "recurringIncident") {
        const lastRun = (inc as any).lastRunAt
          ? new Date((inc as any).lastRunAt)
          : null;
        if (lastRun && !isNaN(lastRun.getTime())) {
          if (lastRun >= rangeStart && lastRun <= rangeEnd) return true;
        }
        const seriesEnd = (inc as any).endDate
          ? new Date((inc as any).endDate)
          : new Date();
        if (
          !isNaN(seriesEnd.getTime()) &&
          incDate <= rangeEnd &&
          seriesEnd >= rangeStart
        ) {
          return true;
        }
      }
      return false;
    });
    return [...list].sort(compareIncidentsByStartDateDesc);
  }, [incidentData, reportConfig, rangeStart, rangeEnd]);

  useEffect(() => {
    setVisibleColumnIds(getInitialVisibleColumnIds(selectedReportType));
  }, [selectedReportType]);

  const prevFilteredIdsRef = React.useRef<string | null>(null);

  useEffect(() => {
    const allIds = filteredIncidents.map((i) => String(i.incId));
    const allIdsKey = [...allIds].sort().join(",");
    const idsChanged = prevFilteredIdsRef.current !== allIdsKey;
    prevFilteredIdsRef.current = allIdsKey;

    setSelectedIncidentIds((prev) => {
      const filtered = prev.filter((id) => allIds.includes(id));
      if (idsChanged && allIds.length === 0) {
        return [];
      }
      if (idsChanged && allIds.length > 0) {
        return allIds;
      }
      return filtered.length > 0 ? filtered : prev;
    });
  }, [filteredIncidents]);

  const columnConfig = useMemo(
    () => getColumnsForReportType(selectedReportType),
    [selectedReportType]
  );

  const customColumnIds = useMemo(() => {
    if (
      reportDataType === "summary" &&
      reportData.length > 0 &&
      reportConfig?.incTypeId != null &&
      reportConfig.incTypeId >= 1 &&
      reportConfig.incTypeId <= 5
    ) {
      return getCustomResponseColumnIds(reportData as SummaryReportRow[]);
    }
    return [];
  }, [reportDataType, reportData, reportConfig?.incTypeId]);

  const allColumnOptions = useMemo(() => {
    const customCols = getCustomResponseColumns(customColumnIds);
    return [...columnConfig, ...customCols];
  }, [columnConfig, customColumnIds]);

  useEffect(() => {
    if (customColumnIds.length > 0) {
      setVisibleColumnIds((prev) => {
        const next = new Set(prev);
        customColumnIds.forEach((id) => next.add(id));
        return next;
      });
    }
  }, [customColumnIds.join(",")]);

  const visibleColumns = useMemo(() => {
    const base = columnConfig.filter((c) => visibleColumnIds.has(c.id));
    const customCols = getCustomResponseColumns(customColumnIds).filter((c) =>
      visibleColumnIds.has(c.id)
    );
    return [...base, ...customCols];
  }, [columnConfig, visibleColumnIds, customColumnIds]);

  const formatLocalRespondedOn = (value: string): string => {
    if (!value) return "";
    const match = value.match(/^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})$/);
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
      const date = new Date(value);
      if (isNaN(date.getTime())) return value;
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

  const formatCellValue = (colId: string, value: any): string => {
    if (value == null) return "";
    const str = String(value);
    if (
      (colId === "respondedOn" || colId === "dateTime" || colId === "createdOn" ||
        colId === "initiatedOn" || colId === "messageSentOn" || colId === "respondedAt" ||
        colId === "closedOn") &&
      str
    ) {
      return formatLocalRespondedOn(str);
    }
    return str;
  };

  useEffect(() => {
    const styleId = "reports-dropdown-style";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        [data-popover-content][role="listbox"] {
          max-height: 200px !important;
          overflow-y: auto !important;
        }
      `;
      document.head.appendChild(style);
    }
    return () => {
      const existingStyle = document.getElementById(styleId);
      if (existingStyle) existingStyle.remove();
    };
  }, []);

  useEffect(() => {
    const styleId = "reports-print-style";
    if (!document.getElementById(styleId)) {
      const style = document.createElement("style");
      style.id = styleId;
      style.textContent = `
        @media print {
          .no-print { display: none !important; }
          body { background: white !important; }
          .reports-results-container { padding: 0 !important; }
          #report-print-area {
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
          }
          .summary-report-results,
          .detail-report-results {
            background: white !important;
            padding: 0 !important;
          }
          .report-page {
            padding: 0 !important;
            margin: 0 0 20px 0 !important;
            box-shadow: none !important;
            border: none !important;
            page-break-after: always;
          }
          .report-page:last-child { page-break-after: auto; }
          .summary-incident-card { page-break-after: always; }
          .summary-incident-card:last-child { page-break-after: auto; }
        }
      `;
      document.head.appendChild(style);
    }
    return () => {
      const existingStyle = document.getElementById(styleId);
      if (existingStyle) existingStyle.remove();
    };
  }, []);

  const handleIncidentSelectionChange = (ids: string[]) => {
    setSelectedIncidentIds(ids);
    setReportData([]);
    setHasGeneratedReport(false);
  };

  // const handleColumnOptionSelect = (_: any, data: any) => {
  //   const val = data.optionValue as string;
  //   const col = allColumnOptions.find((c) => c.id === val);
  //   if (col?.mandatory) return;
  //   setVisibleColumnIds((prev) => {
  //     const next = new Set(prev);
  //     if (next.has(val)) {
  //       next.delete(val);
  //     } else {
  //       next.add(val);
  //     }
  //     // Defensive: always include all mandatory column IDs
  //     allColumnOptions.filter((c) => c.mandatory).forEach((c) => next.add(c.id));
  //     return next;
  //   });
  // };

  const handleGenerateReport = async () => {
    const userAadObjId = state?.botUserInfo?.user_aadobject_id;

    if (!userAadObjId) {
      console.error("User AAD Object ID not available");
      return;
    }

    if (selectedIncidentIds.length === 0) return;

    setIsLoading(true);
    try {
      if (reportConfig?.variant === "summary") {
        const incidents = filteredIncidents
          .filter((inc) => selectedIncidentIds.includes(String(inc.incId)))
          .sort(compareIncidentsByStartDateDesc);
        // Enrich incidents with getIncDataToCopyInc for recurring pattern (occursEvery, endDate) and follow-up details
        const enrichedIncidents = await Promise.all(
          incidents.map(async (inc) => {
            try {
              const detailsApi = await getIncDataToCopyInc(inc.incId, userAadObjId);
              if (!detailsApi) return inc;
              const incData = detailsApi?.incData ?? {};
              const incRecurrData = detailsApi?.incRecurrData ?? {};
              const mergedInc: any = {
                ...inc,
                occursEvery: incRecurrData?.occursEvery ?? incData?.occursEvery,
                endDate: incRecurrData?.endDate ?? incData?.endDate,
                EnableSendReminders: incData?.EnableSendReminders,
                SendRemindersCount: incData?.SendRemindersCount,
                SendRemindersTime: incData?.SendRemindersTime,
                incData: { ...incData, ...incRecurrData },
              };
              const apiResponses = detailsApi?.responses ?? detailsApi?.incData?.responses;
              if (apiResponses && Array.isArray(apiResponses) && apiResponses.length > 0) {
                mergedInc.responses = apiResponses;
              }
              const respOpts = (detailsApi?.incData as any)?.responseOptions;
              if (respOpts != null && !mergedInc.responseOptions) {
                mergedInc.responseOptions = respOpts;
              }
              return mergedInc;
            } catch {
              return inc;
            }
          })
        );
        const incTypeId = reportConfig?.incTypeId ?? 1;
        const rows = transformIncidentsToSummaryRows(enrichedIncidents, t, incTypeId, language);
        setDetailIncidentMeta(null);
        setReportData(rows);
        setReportDataType("summary");
      } else {
        const incidentMap = new Map(
          filteredIncidents.map((i) => [String(i.incId), i])
        );
        const selectedIncidents = selectedIncidentIds
          .map((id) => incidentMap.get(id))
          .filter((inc): inc is Incident => Boolean(inc))
          .sort(compareIncidentsByStartDateDesc);

        const incTypeId = reportConfig?.incTypeId ?? 1;
        const batch = await getDetailReportData(
          selectedIncidents.map((inc) => inc.incId),
          userAadObjId,
        );
        const enrichedIncidents = selectedIncidents.map((inc) => {
          const meta = batch.incidentMetaById[String(inc.incId)];
          return {
            ...inc,
            incData: meta
              ? { ...meta, ...(inc as any).incData }
              : (inc as any).incData,
          };
        });

        const results: DetailReportRow[] = [];
        const applyDetailReportLogic = true;
        for (const inc of enrichedIncidents) {
          const log = batch.activityLogsById[String(inc.incId)] ?? [];
          const rows = transformToDetailRowsWithIncidentTitle(
            Array.isArray(log) ? log : [],
            inc.title,
            inc.incId,
            t,
            applyDetailReportLogic,
            inc.incTypeId ?? incTypeId,
            true // useExcelFormat: 1:1 mapping like incident tab Excel, no user grouping
          );
          rows.sort((a, b) => {
            const getPriority = (r: string): number => {
              const l = r.toLowerCase();
              if (l.includes("i need assistance") || l.includes("need assistance"))
                return 1;
              if (l.includes("i am safe") || l.includes("am safe")) return 2;
              if (l.includes("not responded") || l === "not responded") return 3;
              return 4;
            };
            const aText = (a.comment || a.response) ?? "";
            const bText = (b.comment || b.response) ?? "";
            const pa = getPriority(aText);
            const pb = getPriority(bText);
            if (pa !== pb) return pa - pb;
            return (a.userName || a.user || "").localeCompare(
              b.userName || b.user || ""
            );
          });
          results.push(...rows);
        }

        const incidentMetaMap = new Map<number, IncidentMetadata>();
        const creatorDisplayName = (state as any)?.botUserInfo?.user_name ?? "";
        for (const inc of enrichedIncidents) {
          // Match dashboard/summary recipient count derivation.
          // Do NOT use detail row count, because logs can contain multiple rows per recipient.
          const dashboardTotalRecipientsRaw =
            (inc as any).selectedMembersCount ?? (inc as any).membersCount;
          const dashboardTotalRecipients =
            dashboardTotalRecipientsRaw == null
              ? undefined
              : Number(dashboardTotalRecipientsRaw);
          const incData = (inc as any).incData ?? {};
          const guidance = (incData.guidance ?? incData.incGuidance ?? (inc as any).guidance ?? (inc as any).incGuidance ?? "").replace(/\\n/g, "\n");
          const additionalInfo = (incData.additionalInfo ?? (inc as any).additionalInfo ?? "").replace(/\\n/g, "\n");
          const travelUpdate = incData.travelUpdate ?? (inc as any).travelUpdate ?? "";
          const contactInfo = (incData.contactInfo ?? (inc as any).contactInfo ?? "").replace(/\\n/g, "\n");
          const situation = (incData.situation ?? (inc as any).situation ?? "").replace(/\\n/g, "\n");
          let message = "";
          if (incTypeId === 1 && guidance) {
            const creator = incData.incCreatedByName ?? inc.createdBy ?? creatorDisplayName;
            const incTitle = incData.incTitle ?? inc.title ?? "";
            message = guidance
              .replace(/<IncidentCreator>/g, String(creator))
              .replace(/<IncidentTitle>/g, String(incTitle));
          }
          incidentMetaMap.set(inc.incId, {
            createdBy: inc.createdBy,
            startDate: inc.startDate,
            status: inc.status,
            location: (inc as any).teamName,
            message: incTypeId === 1 ? message : undefined,
            guidance: incTypeId !== 1 ? guidance : undefined,
            additionalInfo: additionalInfo || undefined,
            travelUpdate: travelUpdate || undefined,
            contactInfo: contactInfo || undefined,
            situation: situation || undefined,
            totalRecipients: dashboardTotalRecipients,
          });
        }
        setDetailIncidentMeta(incidentMetaMap);
        setReportData(results);
        setReportDataType("detail");
      }
      setHasGeneratedReport(true);
    } catch (error) {
      console.error("Error generating report:", error);
      showError(error, "Error", "Error generating report");
      setReportData([]);
      setDetailIncidentMeta(null);
      setHasGeneratedReport(true);
    } finally {
      setIsLoading(false);
    }
  };

  const selectedIncidents = useMemo(
    () =>
      filteredIncidents.filter((inc) =>
        selectedIncidentIds.includes(String(inc.incId))
      ),
    [filteredIncidents, selectedIncidentIds]
  );

  const reportName = reportConfig
    ? t(reportConfig.labelKey)
    : t("report");
  const dateRangeLabel =
    dateRangePreset === "custom"
      ? customDateStart && customDateEnd
        ? `${formatDateForDisplay(customDateStart, language)} - ${formatDateForDisplay(customDateEnd, language)}`
        : t("custom")
      : t(
          DATE_RANGE_PRESETS.find((p) => p.value === dateRangePreset)?.labelKey ||
            "last3Months"
        );
  const selectedIncidentTitles = selectedIncidents.map((i) => i.title);

  const handleExportExcel = () => {
    if (reportData.length === 0) return;
    exportReportToExcel(
      reportData,
      {
        reportName,
        dateRangeLabel,
        language,
        selectedIncidentTitles,
        visibleColumns,
        reportDataType,
      },
      t
    );
  };

  const handleExportPDF = () => {
    if (reportData.length === 0) return;
    const incidentMap: Map<number, IncidentMetadata> | undefined =
      reportDataType === "detail" ? (detailIncidentMeta ?? undefined) : undefined;

    exportReportToPDF(
      reportData,
      {
        reportName,
        dateRangeLabel,
          language,
        selectedIncidentTitles,
        visibleColumns,
        reportDataType,
        incTypeId: reportConfig?.incTypeId ?? 1,
        incidentMap,
        generatedOn: formatedDate("MM-dd-yyyy hh:mm tt", undefined, true) || "",
        reportDate: formatedDate("mmm dd, yyyy", null, false) || "",
      },
      t
    );
  };

  const canGenerate = selectedIncidentIds.length > 0;

  // const columnsDropdownValue =
  //   visibleColumnIds.size === 0
  //     ? ""
  //     : `${visibleColumnIds.size} ${t("columnsSelected")}`;

  return (
    <FluentProvider theme={userTheme}>
      <div>
        <div
          className="no-print"
          style={{
            backgroundColor: tokens.colorNeutralBackground1,
            borderRadius: "16px",
            padding: "23px",
            marginBottom: "20px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
              gap: "16px",
              marginBottom: "20px",
              alignItems: "end",
            }}
          >
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "14px",
                  fontWeight: "500",
                  marginBottom: "6px",
                }}
              >
                {t("report")}
              </label>
              <Tooltip content={reportName} relationship="label">
                <Dropdown
                  value={truncateDropdownValue(reportName)}
                  selectedOptions={[selectedReportType]}
                  onOptionSelect={(_, data) => {
                    const v = data.optionValue as string;
                    if (v) {
                      setSelectedReportType(v);
                      setReportData([]);
                      setHasGeneratedReport(false);
                    }
                  }}
                  style={{ width: "100%", height: "40px", overflow: "hidden" }}
                >
                  {REPORT_TYPES_FOR_PICKER.map((r) => (
                    <Option key={r.id} value={r.id}>
                      {t(r.labelKey)}
                    </Option>
                  ))}
                </Dropdown>
              </Tooltip>
            </div>

            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "6px",
                  gap: "12px",
                }}
              >
                <label
                  style={{
                    display: "block",
                    fontSize: "14px",
                    fontWeight: "500",
                    marginBottom: 0,
                  }}
                >
                  {t("dateRange")}
                </label>

                {dateRangePreset === "custom" ? (
                  <Button
                    appearance="transparent"
                    onClick={() => {
                      setDateRangePreset(DEFAULT_DATE_RANGE);
                      setCustomDateStart("");
                      setCustomDateEnd("");
                      setReportData([]);
                      setHasGeneratedReport(false);
                    }}
                    style={{
                      padding: 0,
                      minWidth: "auto",
                      minHeight: 0,
                      height: "auto",
                      fontSize: "14px",
                      fontWeight: 500,
                      lineHeight: "20px",
                      color: tokens.colorBrandForegroundLink,
                      textDecoration: "underline",
                    }}
                  >
                    {t("defaultOptions")}
                  </Button>
                ) : (
                  <Button
                    appearance="transparent"
                    onClick={() => {
                      setDateRangePreset("custom");
                      setCustomDateStart(formatDateToYyyyMmDd(new Date()));
                      setCustomDateEnd(formatDateToYyyyMmDd(new Date()));
                      setReportData([]);
                      setHasGeneratedReport(false);
                    }}
                    style={{
                      padding: 0,
                      minWidth: "auto",
                      minHeight: 0,
                      height: "auto",
                      fontSize: "14px",
                      fontWeight: 500,
                      lineHeight: "20px",
                      color: tokens.colorBrandForegroundLink,
                      textDecoration: "underline",
                    }}
                  >
                    {t("custom")}
                  </Button>
                )}
              </div>

              {dateRangePreset !== "custom" ? (
                <Dropdown
                  value={t(
                    DATE_RANGE_PRESETS.find((p) => p.value === dateRangePreset)
                      ?.labelKey || "last3Months"
                  )}
                  selectedOptions={[dateRangePreset]}
                  onOptionSelect={(_, data) => {
                    const v = data.optionValue as DateRangePreset;
                    if (v) {
                      setDateRangePreset(v);
                      setReportData([]);
                      setHasGeneratedReport(false);
                    }
                  }}
                  style={{ width: "100%", height: "40px" }}
                >
                  {DATE_RANGE_PRESETS.map((p) => (
                    <Option key={p.value} value={p.value}>
                      {t(p.labelKey)}
                    </Option>
                  ))}
                </Dropdown>
              ) : (
                <div
                  className="reports-custom-dates"
                  style={{
                    display: "flex",
                    gap: "12px",
                    alignItems: "center",
                    flexWrap: "nowrap",
                    width: "100%",
                  }}
                >
                  <DatePicker
                    key={`report-start-date-${language}`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: "40px",
                      minHeight: "40px",
                    }}
                    formatDate={formatCustomDate}
                    strings={datePickerStrings}
                    placeholder={formatCustomDate(new Date())}
                    value={customDateStart ? new Date(customDateStart) : undefined}
                    onSelectDate={(date) => {
                      setCustomDateStart(formatDateToYyyyMmDd(date));
                      setReportData([]);
                      setHasGeneratedReport(false);
                    }}
                  />
                  <DatePicker
                    key={`report-end-date-${language}`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: "40px",
                      minHeight: "40px",
                    }}
                    formatDate={formatCustomDate}
                    strings={datePickerStrings}
                    placeholder={formatCustomDate(new Date())}
                    value={customDateEnd ? new Date(customDateEnd) : undefined}
                    onSelectDate={(date) => {
                      setCustomDateEnd(formatDateToYyyyMmDd(date));
                      setReportData([]);
                      setHasGeneratedReport(false);
                    }}
                  />
                </div>
              )}
            </div>

            <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "14px",
                    fontWeight: "500",
                    marginBottom: "6px",
                  }}
                >
                  {t("selectIncidents")}
                </label>
                <MultiSelect
                  className="incident-select-multiselect"
                  options={filteredIncidents.map((inc) => ({
                    label: inc.title || String(inc.incId),
                    value: String(inc.incId),
                  }))}
                  value={selectedIncidents.map((inc) => ({
                    label: inc.title || String(inc.incId),
                    value: String(inc.incId),
                  }))}
                  onChange={(selected) =>
                    handleIncidentSelectionChange(selected.map((s) => s.value))
                  }
                  labelledBy="Select"
                  valueRenderer={(selected) => {
                    if (selected.length === 0) return t("selectIncidents");
                    if (filteredIncidents.length > 0 && selected.length === filteredIncidents.length)
                      return t("allIncidentsSelected");
                    if (selected.length === 1) return `1 ${t("incidentSelected")}`;
                    return `${selected.length} ${t("incidentsSelected")}`;
                  }}
                  overrideStrings={{
                    selectSomeItems: t("selectIncidents"),
                    selectAll: t("selectAll"),
                    search: t("search"),
                  }}
                  ClearSelectedIcon={null}
                />
              </div>

            {/* Column dropdown commented out
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "14px",
                  fontWeight: "500",
                  marginBottom: "6px",
                }}
              >
                {t("columns")}
              </label>
              <Dropdown
                multiselect
                value={columnsDropdownValue}
                selectedOptions={Array.from(visibleColumnIds)}
                onOptionSelect={handleColumnOptionSelect}
                style={{ width: "100%", height: "40px" }}
              >
                {allColumnOptions.map((col) => (
                  <Option
                    key={col.id}
                    value={col.id}
                    disabled={col.mandatory}
                  >
                    {t(col.labelKey)}
                    {col.mandatory ? ` ${t("columnRequired")}` : ""}
                  </Option>
                ))}
              </Dropdown>
            </div>
            */}

            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <Button
                appearance="primary"
                onClick={handleGenerateReport}
                disabled={!canGenerate || isLoading}
                style={{
                  backgroundColor: "#5b5fc7",
                  color: "white",
                  border: "none",
                  height: "40px",
                  padding: "0 24px",
                  fontSize: "14px",
                  fontWeight: "600",
                  borderRadius: "4px",
                  cursor: isLoading ? "not-allowed" : "pointer",
                }}
              >
                {isLoading ? t("loading") : t("generateReport")}
              </Button>
            </div>
          </div>
        </div>

        <div
          className="reports-results-container"
          style={{
            backgroundColor: tokens.colorNeutralBackground1,
            borderRadius: "16px",
            padding: "23px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
            minHeight: "350px",
          }}
        >
          <div
            className="no-print"
            style={{
              display: "flex",
              justifyContent: "flex-end",
              alignItems: "center",
              width: "100%",
              marginBottom: "20px",
            }}
          >
            {hasGeneratedReport && reportData.length > 0 && (
              <div style={{ display: "flex", gap: "4px", alignItems: "center" }}>
                {/* {<Tooltip content={t("exportExcel")} relationship="label">
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={handleExportExcel}
                    onKeyDown={(e) => e.key === "Enter" && handleExportExcel()}
                    style={{
                      cursor: "pointer",
                      display: "inline-flex",
                      padding: "2px",
                      lineHeight: 0,
                    }}
                  >
                    <img
                      id="imgExcelIcon"
                      style={{ width: "24px", display: "block" }}
                      src={require("../img/excelIcon12.png")}
                      alt="Excel"
                    />
                  </span>
                </Tooltip>} */}
                <Tooltip content={t("exportPDF")} relationship="label">
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={handleExportPDF}
                    onKeyDown={(e) => e.key === "Enter" && handleExportPDF()}
                    style={{
                      cursor: "pointer",
                      display: "inline-flex",
                      padding: "2px",
                      lineHeight: 0,
                    }}
                  >
                    <img
                      style={{ width: "24px", display: "block" }}
                      src="https://safetycheck.in/img/pdficon.png"
                      alt="PDF"
                    />
                  </span>
                </Tooltip>
              </div>
            )}
          </div>

          {isLoading && (
            <div className="no-print text-center p-3">
              <Spinner size="large" label={t("loading")} />
            </div>
          )}

          {!isLoading && !hasGeneratedReport && (
            <div
              className="no-print"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "60px 20px",
                color: tokens.colorNeutralForeground2,
                textAlign: "center",
              }}
            >
            </div>
          )} 

          {!isLoading && hasGeneratedReport && reportData.length === 0 && (
            <div
              className="no-print"
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "60px 20px",
                color: tokens.colorNeutralForeground2,
                textAlign: "center",
              }}
            >
              <p style={{ fontSize: "16px", marginBottom: "8px", fontWeight: "500" }}>
                {t("noDataAvailable")}
              </p>
              <p style={{ fontSize: "14px", color: "#999", margin: 0 }}>
                {t("thisIncidentHasNoMessageActivityLogData")}
              </p>
            </div>
          )}

          {!isLoading && hasGeneratedReport && reportData.length > 0 && (
            <div id="report-print-area">
            {reportDataType === "summary" ? (
              <div
                className="summary-report-results"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  backgroundColor: tokens.colorNeutralBackground3,
                  padding: 16,
                  fontFamily: "system-ui, -apple-system, sans-serif",
                }}
              >
                {(reportData as SummaryReportRow[]).map((row, index) => (
                      <SummaryReportMonochrome
                        key={`${row.incidentTitle}-${row.incId ?? index}`}
                        row={row}
                        reportDate={formatedDate("MMM dd, yyyy", null, false) || ""}
                        reportTitle={reportName}
                        //reportSubtitle={t("incidentLevelAggregateData")}
                        incTypeId={reportConfig?.incTypeId ?? 1}
                        visibleColumns={visibleColumns}
                        t={t}
                      />
                    ))}
              </div>
            ) : reportDataType === "detail" ? (
              (() => {
                const detailRows = reportData as DetailReportRow[];
                const groups = new Map<number, DetailReportRow[]>();
                const order: number[] = [];
                const getUniqueRecipientCount = (rows: DetailReportRow[]): number => {
                  const s = new Set<string>();
                  for (const r of rows) {
                    const key = String(r.userName || r.user || "")
                      .trim()
                      .toLowerCase();
                    if (key) s.add(key);
                  }
                  return s.size;
                };
                for (const r of detailRows) {
                  const id = r.incId ?? 0;
                  if (!groups.has(id)) {
                    groups.set(id, []);
                    order.push(id);
                  }
                  groups.get(id)!.push(r);
                }
                const totalPages = Math.ceil(detailRows.length / 20) || 1;
                return (
                  <div
                    className="detail-report-results"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      backgroundColor: tokens.colorNeutralBackground3,
                      padding: 16,
                      fontFamily: "system-ui, -apple-system, sans-serif",
                    }}
                  >
                    {order.map((incId, groupIdx) => {
                      const rows = groups.get(incId) ?? [];
                      const first = rows[0];
                      const incTitle = first?.incidentTitle ?? "-";
                      const meta = detailIncidentMeta?.get(incId);
                      const uniqueRecipients = getUniqueRecipientCount(rows);
                      const incidentMetaWithCount = meta
                        ? { ...meta, totalRecipients: meta.totalRecipients ?? uniqueRecipients }
                        : { totalRecipients: uniqueRecipients };
                      return (
                        <DetailReportMonochrome
                          key={incId || groupIdx}
                          rows={rows}
                          incidentTitle={incTitle}
                          reportTitle={reportName}
                          reportSubtitle={t("fullUserActivityDeliveryEvents")}
                          incidentMeta={incidentMetaWithCount}
                          refId={incId ? `SC-${incId}` : undefined}
                          incTypeId={reportConfig?.incTypeId ?? 1}
                          visibleColumns={visibleColumns}
                          t={t}
                          language={language}
                        />
                      );
                    })}
                  </div>
                );
              })()
            ) : null}
            </div>
          )}
        </div>
      </div>
      <ErrorDialogComponent />
    </FluentProvider>
  );
};

export default ReportsTab;
