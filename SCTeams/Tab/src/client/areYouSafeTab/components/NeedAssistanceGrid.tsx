import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
// Using a custom Excel icon instead of DocumentArrowDown24Regular
import {
  tokens,
  Table,
  TableHeader,
  TableRow,
  TableHeaderCell,
  TableBody,
  TableCell,
  FluentProvider,
  Tooltip,
  Checkbox,
  Popover,
  PopoverTrigger,
  PopoverSurface,
  Button,
  Dialog,
  DialogBody,
  DialogActions,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Dropdown,
  Input,
  Option,
  Spinner,
  ToolbarButton,
} from "@fluentui/react-components";
import {
  CheckmarkCircle24Filled,
  Circle20Regular,
  Dismiss20Regular,
  History20Filled,
  Info16Regular,
  MoreHorizontal24Regular,
  Search20Regular,
  Warning48Regular,
} from "@fluentui/react-icons";
import * as Icon from "react-bootstrap-icons";
import { formatedDate } from "../utility/utility";
import { tabConfig } from "../tabConfig";
import axios from "axios";
import {
  getSOSLog,
  getHistory,
  saveManageColumns,
} from "../service/botService";
import * as XLSX from "xlsx";
import { DashboardContext } from "../DashboardNew";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import { Toast, ToastContainer } from "react-bootstrap";
import { Info } from "react-bootstrap-icons";
import { useAppContext, useUserPermissions } from "../context/AppContext";
import { usePolling } from "../context/PollingContext";
import { useTranslation } from "../utils/translations";
import { formatSosDateTimeForLocale } from "../utils/localeFormat";
import { useErrorHandler } from "../hooks/useErrorHandler";
interface NeedAssistanceData {
  id: number;
  user: string;
  messageSentOn: string;
  messageSentTo: string;
  comments: string;
  commentsSentOn: string;
}
interface AssistanceItem {
  id: number;
  UserName: string;
  SentToUserNames: string;
  requested_date: string;
  send_via: string;
  comments: string;
  real_comment_date: string;
  status: string;
}

type SosColumnId =
  | "initiatedBy"
  | "initiatedOn"
  | "country"
  | "city"
  | "department"
  | "sentVia"
  | "sentTo"
  | "message"
  | "messageSentOn"
  | "firstResponder"
  | "respondedAt"
  | "close"
  | "history";

const SOS_COLUMNS_STORAGE_KEY = "areyousafe_sos_requests_columns";

const ALL_COLUMNS_IN_ORDER: SosColumnId[] = [
  "initiatedBy",
  "initiatedOn",
  "country",
  "city",
  "department",
  "sentVia",
  "sentTo",
  "message",
  "messageSentOn",
  "firstResponder",
  "respondedAt",
  "close",
  "history",
];

const DEFAULT_VISIBLE_COLUMNS: SosColumnId[] = [
  "initiatedBy",
  "initiatedOn",
  "sentTo",
  "message",
  "firstResponder",
  "close",
  "history",
];

const SOS_COLUMNS_SETTING_NAME = "SOSColumns";

type SosHistoryEvent = {
  time: string;
  sentence: React.ReactNode;
  sortKey: number;
  dateLike?: any;
  asUtc?: boolean;
  /** When true, display the stored UTC time as-is (no conversion to local) */
  displayAsStoredTime?: boolean;
  seq?: number;
};

type SosLogRow = {
  LogId?: string | number;
  UserId?: string;
  MessageSentVia?: string;
  DeliveryStatus?: string;
  MessageType?: string;
  FailureReason?: string;
  EventDateTime?: string;
  LogEntryCreatedAt?: string;
  FIRST_RESPONDER_RESPONDED_AT?: string;
  FIRST_RESPONDER?: string;
  user_name?: string;
  first_responder?: string;
  [k: string]: any;
};

function safeTimeSortKey(dateLike: any): number {
  if (!dateLike) return Number.POSITIVE_INFINITY;
  const d = new Date(dateLike);
  const t = d.getTime();
  return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
}

/** Parse date string as UTC when needed (SQL Server datetimes lack timezone). Returns local display values. */
function parseAsUtcIfNeeded(dateLike: any, asUtc: boolean): Date | null {
  if (!dateLike) return null;
  let normalized: any = dateLike;
  if (
    asUtc &&
    typeof dateLike === "string" &&
    !/Z$/i.test(String(dateLike).trim())
  ) {
    normalized = String(dateLike).trim().replace(" ", "T") + "Z";
  }
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function looksLikeDisplayFormattedDate(dateLike: any): boolean {
  if (!dateLike || typeof dateLike !== "string") return false;
  const s = String(dateLike).trim();
  return /\/\d{4}\s+\d{1,2}:\d{2}\s*(AM|PM)/i.test(s) || /(AM|PM)/i.test(s);
}

// Detect if a string looks like a GUID/UUID (do not use as display name)
function looksLikeGuid(s: string | undefined): boolean {
  if (!s || typeof s !== "string") return false;
  const trimmed = s.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    trimmed,
  );
}

function loadSosColumnsFromStorage(
  userId?: string,
  teamId?: string,
): SosColumnId[] | null {
  if (!userId || !teamId) return null;
  try {
    const raw = localStorage.getItem(
      `${SOS_COLUMNS_STORAGE_KEY}_${userId}_${teamId}`,
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed as SosColumnId[];
  } catch {
    return null;
  }
}

function saveSosColumnsToStorage(
  userId?: string,
  teamId?: string,
  columns?: SosColumnId[],
): void {
  if (!userId || !teamId || !columns) return;
  try {
    localStorage.setItem(
      `${SOS_COLUMNS_STORAGE_KEY}_${userId}_${teamId}`,
      JSON.stringify(columns),
    );
  } catch {
    // ignore
  }
}

function parseColumnsCsv(val: any): string[] {
  if (!val || typeof val !== "string") return [];
  return val
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
}

function formatRecipientWithTeam(recipient: string): string {
  const raw = String(recipient || "").trim();
  if (!raw) return "";
  const delim = " - ";
  const idx = raw.indexOf(delim);
  if (idx <= 0) return raw;
  const team = raw.slice(0, idx).trim();
  const person = raw.slice(idx + delim.length).trim();
  if (!team || !person) return raw;
  return `${person} (${team})`;
}

function expandRecipientsWithTeam(recipientChunk: string): string[] {
  const raw = String(recipientChunk || "").trim();
  if (!raw) return [];

  const delim = " - ";
  const idx = raw.indexOf(delim);
  const hasTeam = idx > 0;
  const team = hasTeam ? raw.slice(0, idx).trim() : "";
  const rest = hasTeam ? raw.slice(idx + delim.length).trim() : raw;

  const people = rest
    .split(/\s+and\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);

  if (!hasTeam) return people.length > 0 ? people : [raw];

  return people.map((p) => `${p} (${team})`);
}

function getSettingValueFromUserPermissionData(
  userPermissionData: any,
  settingName: string,
): string | null {
  if (!userPermissionData) return null;

  const candidates: any[] = [];

  // Common shapes: settings array or map
  if (Array.isArray(userPermissionData.settings))
    candidates.push(...userPermissionData.settings);
  if (Array.isArray(userPermissionData.botUserSettings))
    candidates.push(...userPermissionData.botUserSettings);
  if (Array.isArray(userPermissionData.botUserInfoSettings))
    candidates.push(...userPermissionData.botUserInfoSettings);

  // Sometimes nested under botUserInfo
  const b = userPermissionData.botUserInfo;
  if (b) {
    if (typeof b[settingName] === "string") return b[settingName];
    if (
      typeof b?.SETTING_NAME === "string" &&
      typeof b?.SETTING_VALUE === "string"
    ) {
      if (b.SETTING_NAME === settingName) return b.SETTING_VALUE;
    }
    if (Array.isArray(b.settings)) candidates.push(...b.settings);
  }

  for (const it of candidates) {
    const name = it?.SETTING_NAME ?? it?.settingName ?? it?.name;
    const value = it?.SETTING_VALUE ?? it?.settingValue ?? it?.value;
    if (name === settingName && typeof value === "string") {
      return value;
    }
  }

  return null;
}
const NeedAssistanceGrid: React.FC<any> = (props) => {
  const userTheme = useTeamsFluentTheme();
  const dashboardCtx: any = useContext(DashboardContext as any);
  const { state } = useAppContext();
  const { isAdminUser } = useUserPermissions();
  const polling = usePolling();
  const { t, language } = useTranslation();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: props?.teamId,
    userName: dashboardCtx?.botUserInfo?.user_name,
    userAadObjId: dashboardCtx?.botUserInfo?.user_aadobject_id,
  });
  const deletefieldRefs: any = React.useRef<HTMLButtonElement[]>([]);
  const [openPopoverIdx, setOpenPopoverIdx] = useState<number | null>(null);
  const [csvdataloding, setcsvdataloding] = React.useState(false);
  const [csvdatalodinglabel, setcsvdatalodinglabel] =
    React.useState<string>("");
  const [OpenHistory, setOpenHistory] = React.useState<boolean>(false);
  const [historyuseritem, sethistoryuseritem] =
    React.useState<AssistanceItem | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyApiData, setHistoryApiData] = useState<any>(null);
  const historyRequestSeqRef = useRef(0);
  const isDataLoading = props?.isLoading ?? false;
  const SOS_LAZY_BATCH_SIZE = 25;
  const [sosSearchQuery, setSosSearchQuery] = useState("");
  const [sosStatusFilter, setSosStatusFilter] = useState<"all" | "open" | "closed">("all");
  const [selectedSosIds, setSelectedSosIds] = useState<Set<number>>(new Set());
  const [bulkCloseDialogOpen, setBulkCloseDialogOpen] = useState(false);
  const [bulkCloseLoading, setBulkCloseLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(SOS_LAZY_BATCH_SIZE);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const formatTime = (dateLike: any, asUtc = false, displayInUtc = false) => {
     const sqlDateRegex =
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

    if (
      typeof dateLike === "string" &&
      sqlDateRegex.test(dateLike)
    ) {
      // Parse as UTC
      dateLike = new Date(dateLike.replace(" ", "T") + "Z");
    } 
    const d =
      parseAsUtcIfNeeded(dateLike, asUtc || displayInUtc) ?? new Date(dateLike);
    if (isNaN(d.getTime())) return "";

    return formatSosDateTimeForLocale(d, language, {
      variant: "timeOnly",
      ...(displayInUtc ? { timeZone: "UTC" } : {}),
    });
  };

  const formatHistoryDate = (
    dateLike: any,
    asUtc = false,
    displayInUtc = false,
  ): string => {
    if (!dateLike) return "";
    try {
      const d =
        parseAsUtcIfNeeded(dateLike, asUtc || displayInUtc) ??
        new Date(dateLike);
      if (isNaN(d.getTime())) return "";
      return formatSosDateTimeForLocale(d, language, {
        variant: "dateOnly",
        ...(displayInUtc ? { timeZone: "UTC" } : {}),
      });
    } catch {
      return "";
    }
  };

  const channelLabel = (sentVia: any): string => {
    const raw = String(sentVia || "").toUpperCase();
    if (!raw) return "";
    if (raw.includes("TEAMS")) return "TEAMS";
    if (raw.includes("WHATSAPP")) return "WHATSAPP";
    if (raw.includes("SMS")) return "SMS";
    if (raw.includes("EMAIL")) return "EMAIL";
    return raw;
  };

  const storageUserId =
    props?.userId || dashboardCtx?.botUserInfo?.user_aadobject_id;
  const storageTeamId = props?.teamId || dashboardCtx?.botUserInfo?.team_id;

  const [visibleColumns, setVisibleColumns] = useState<SosColumnId[]>(() => {
    // Start with local storage/default; DB value can override after permissions load
    const fromStorage = loadSosColumnsFromStorage(storageUserId, storageTeamId);
    return fromStorage && fromStorage.length > 0
      ? fromStorage
      : DEFAULT_VISIBLE_COLUMNS;
  });
  const [manageColumnsOpen, setManageColumnsOpen] = useState(false);
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const fromStorage = loadSosColumnsFromStorage(storageUserId, storageTeamId);
    setVisibleColumns(
      fromStorage && fromStorage.length > 0
        ? fromStorage
        : DEFAULT_VISIBLE_COLUMNS,
    );
  }, [storageUserId, storageTeamId]);

  // Load from DB preference (getUserPermission) when available
  useEffect(() => {
    const val = getSettingValueFromUserPermissionData(
      state?.userPermissionData,
      SOS_COLUMNS_SETTING_NAME,
    );
    const cols = parseColumnsCsv(val).filter((c) =>
      (ALL_COLUMNS_IN_ORDER as string[]).includes(c),
    ) as SosColumnId[];
    if (cols.length > 0) {
      setVisibleColumns(cols);
      saveSosColumnsToStorage(storageUserId, storageTeamId, cols);
    }
  }, [state?.userPermissionData, storageUserId, storageTeamId]);

  const setVisibleColumnsAndPersist = useCallback(
    (next: SosColumnId[]) => {
      setVisibleColumns(next);
      saveSosColumnsToStorage(storageUserId, storageTeamId, next);

      if (saveDebounceRef.current) {
        clearTimeout(saveDebounceRef.current);
      }
      saveDebounceRef.current = setTimeout(() => {
        saveDebounceRef.current = null;
        if (storageUserId && storageTeamId) {
          saveManageColumns(
            String(storageUserId),
            String(storageTeamId),
            SOS_COLUMNS_SETTING_NAME,
            next as unknown as string[],
          );
        }
      }, 300);
    },
    [storageUserId, storageTeamId],
  );

  useEffect(() => {
    return () => {
      if (saveDebounceRef.current) {
        clearTimeout(saveDebounceRef.current);
      }
    };
  }, []);

  const isColumnVisible = useCallback(
    (id: SosColumnId) => visibleColumns.includes(id),
    [visibleColumns],
  );
  // Role/permission scoped SOS records (before UI search and status filtering)
  const scopedAssistanceData = useMemo(() => {
    if (!props?.AllUserAssistanceData) return [];

    // Admin users see all records
    // iscreateIncidentUser users see only their own records (same as non-admin)
    const isCreateIncidentUser = props?.isCreateIncidentUser || false;
    if (isAdminUser && !isCreateIncidentUser) {
      return props.AllUserAssistanceData;
    }

    // Non-admin and iscreateIncidentUser users see only their own records
    const currentUserAadObjId = dashboardCtx?.botUserInfo?.user_aadobject_id;
    const currentUserId = props?.userId;

    return props.AllUserAssistanceData.filter((message: any) => {
      return (
        message.user_aadobject_id === currentUserId ||
        message.user_id === currentUserAadObjId ||
        String(message.user_id) === String(currentUserAadObjId)
      );
    });
  }, [
    props?.AllUserAssistanceData,
    props?.isCreateIncidentUser,
    isAdminUser,
    dashboardCtx?.botUserInfo?.user_aadobject_id,
    props?.userId,
  ]);

  const statusCounts = useMemo(() => {
    let open = 0;
    let closed = 0;
    for (const item of scopedAssistanceData) {
      if (String(item?.status || "").toLowerCase() === "closed") {
        closed++;
      } else {
        open++;
      }
    }
    return {
      all: scopedAssistanceData.length,
      open,
      closed,
    };
  }, [scopedAssistanceData]);

  const filteredAssistanceData = useMemo(() => {
    const q = sosSearchQuery.trim().toLowerCase();
    return scopedAssistanceData.filter((message: any) => {
      const isClosed = String(message?.status || "").toLowerCase() === "closed";
      if (sosStatusFilter === "open" && isClosed) return false;
      if (sosStatusFilter === "closed" && !isClosed) return false;
      if (!q) return true;
      const haystack = [
        message?.UserName,
        message?.COUNTRY,
        message?.CITY,
        message?.DEPARTMENT,
        message?.SentToUserNames,
        message?.comments,
        message?.first_responder,
        message?.FirstResponder,
        message?.send_via,
        message?.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [scopedAssistanceData, sosStatusFilter, sosSearchQuery]);

  const isSosClosedStatus = (status: any) =>
    String(status || "").toLowerCase() === "closed";

  const selectableSosRows = useMemo(() => {
    if (!isAdminUser) return [];
    return filteredAssistanceData.filter(
      (message: any) => !isSosClosedStatus(message?.status),
    );
  }, [filteredAssistanceData, isAdminUser]);

  const selectableSosIdSet = useMemo(
    () => new Set(selectableSosRows.map((message: any) => Number(message.id))),
    [selectableSosRows],
  );

  useEffect(() => {
    setSelectedSosIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<number>();
      prev.forEach((id) => {
        if (selectableSosIdSet.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [selectableSosIdSet]);

  const selectedSosCount = selectedSosIds.size;
  const allSelectableSosSelected =
    selectableSosRows.length > 0 &&
    selectableSosRows.every((message: any) =>
      selectedSosIds.has(Number(message.id)),
    );
  const someSelectableSosSelected =
    selectedSosCount > 0 && !allSelectableSosSelected;

  const toggleSosRowSelection = (sosId: number, checked: boolean) => {
    setSelectedSosIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(sosId);
      else next.delete(sosId);
      return next;
    });
  };

  const toggleSelectAllSosRows = (checked: boolean) => {
    if (!checked) {
      setSelectedSosIds(new Set());
      return;
    }
    setSelectedSosIds(
      new Set(selectableSosRows.map((message: any) => Number(message.id))),
    );
  };

  const totalRecords = filteredAssistanceData.length;
  const hasMoreRows = visibleCount < totalRecords;

  useEffect(() => {
    setVisibleCount(SOS_LAZY_BATCH_SIZE);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [sosSearchQuery, sosStatusFilter]);

  const loadNextBatch = useCallback(() => {
    setVisibleCount((prev) =>
      prev < totalRecords ? Math.min(totalRecords, prev + SOS_LAZY_BATCH_SIZE) : prev,
    );
  }, [totalRecords]);

  useEffect(() => {
    if (!hasMoreRows) return;
    const rootEl = scrollContainerRef.current;
    const sentinelEl = loadMoreSentinelRef.current;
    if (!rootEl || !sentinelEl || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadNextBatch();
        }
      },
      { root: rootEl, rootMargin: "200px 0px" },
    );
    observer.observe(sentinelEl);
    return () => observer.disconnect();
  }, [hasMoreRows, loadNextBatch]);

  const handleGridScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      if (!hasMoreRows) return;
      const el = e.currentTarget;
      if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
        loadNextBatch();
      }
    },
    [hasMoreRows, loadNextBatch],
  );

  const sosGridHelpIdRef = useRef(
    `sos-grid-help-${Math.random().toString(36).slice(2, 10)}`,
  );

  const visibleRows = useMemo(
    () => filteredAssistanceData.slice(0, visibleCount),
    [filteredAssistanceData, visibleCount],
  );

  const showCloseCol = isColumnVisible("close");
  const showHistoryCol = isColumnVisible("history");
  const stickyActionColWidth = 76;
  const historyRightPx = 0;
  const closeRightPx = showHistoryCol ? stickyActionColWidth : 0;

  const getStickyHeaderStyle = (
    rightPx: number,
  ): React.CSSProperties => ({
    width: `${stickyActionColWidth}px`,
    minWidth: `${stickyActionColWidth}px`,
    maxWidth: `${stickyActionColWidth}px`,
    position: "sticky",
    right: `${rightPx}px`,
    zIndex: 3,
    backgroundColor: tokens.colorNeutralBackground3,
    textAlign: "center",
  });

  const getStickyCellStyle = (
    rightPx: number,
  ): React.CSSProperties => ({
    width: `${stickyActionColWidth}px`,
    minWidth: `${stickyActionColWidth}px`,
    maxWidth: `${stickyActionColWidth}px`,
    position: "sticky",
    right: `${rightPx}px`,
    zIndex: 2,
    backgroundColor: "inherit",
    textAlign: "center",
  });

  const sosGridStatusAnnouncement = useMemo(() => {
    const rowsLabel =
      totalRecords === 1 ? "1 row" : `${totalRecords} rows`;
    const totalLabel =
      totalRecords === 1 ? "1 total record" : `${totalRecords} total records`;
    return `${rowsLabel} visible. ${totalLabel}.`;
  }, [totalRecords]);

  const exportSOSLog = async () => {
    try {
      // Set loading state
      setcsvdataloding(true);
      setcsvdatalodinglabel(t("weArePreparingYourFile"));

      // Get user and team info
      const userAadObjId =
        dashboardCtx?.botUserInfo?.user_aadobject_id || props?.userId;
      const teamId = dashboardCtx?.botUserInfo?.team_id || props?.teamId;

      if (!userAadObjId || !teamId) {
        console.error("Missing required user or team information");
        setcsvdataloding(false);
        return;
      }

      // Fetch SOS log data
      let sosLogData: any = await getSOSLog(teamId, userAadObjId);

      if (!Array.isArray(sosLogData) || sosLogData.length === 0) {
        console.log("No SOS log data available");
        setcsvdataloding(false);
        return;
      }

      // Filter data for non-admin and iscreateIncidentUser users to show only their own records
      const isCreateIncidentUser = props?.isCreateIncidentUser || false;
      if (!isAdminUser || isCreateIncidentUser) {
        sosLogData = sosLogData.filter((log: any) => {
          return (
            log.user_aadobject_id === userAadObjId ||
            String(log.user_id) === String(props?.userId)
          );
        });
      }

      // Create workbook and worksheet
      const workbook = XLSX.utils.book_new();

      // Create SOS Log sheet with different columns based on user role
      let sosLogHeader: string[];
      let sosLogRows: any[][];
      let columnWidths: any[];

      if (isAdminUser) {
        // Admin users see all columns
        sosLogHeader = [
          t("initiatedBy"),
          t("initiatedOn"),
          t("country"),
          t("city"),
          t("department"),
          t("sentTo"),
          t("message"),
          t("messageSentOn"),
          t("firstResponder"),
          t("respondedAt"),
          t("closedQuestion"),
          t("closedBy"),
          t("closedOn"),
        ];

        sosLogRows = sosLogData.map((log: any) => [
          log.UserName || "",
          formatInitiatedOn(log.Real_requested_date, true, true, false),
          log.COUNTRY || "",
          log.CITY || "",
          log.DEPARTMENT || "",

          log.SentToUserNames || "",
          log.comments || "",
          log.real_comment_date || "",
          log.first_responder || log.FirstResponder || "",
          formatRespondedAt(log.responded_at || log.RespondedAt || ""),
          log.status === "Closed" ? "Yes" : "No",
          log.closed_by_user_name || "",
          log.closed_at || "",
        ]);

        columnWidths = [
          { wch: 16 },
          { wch: 18 },
          { wch: 12 },
          { wch: 12 },
          { wch: 12 },
          { wch: 19 },
          { wch: 30 },
          { wch: 18 },
          { wch: 16 },
          { wch: 18 },
          { wch: 6.25 },
          { wch: 16 },
          { wch: 18 },
        ];
      } else {
        // Non-admin users see only specific columns: Initiated On, Sent To, Message, Message Sent On, First Responder, Responded At, Closed?
        sosLogHeader = [
          t("initiatedOn"),
          t("sentTo"),
          t("message"),
          t("messageSentOn"),
          t("firstResponder"),
          t("respondedAt"),
          t("closedQuestion"),
        ];

        sosLogRows = sosLogData.map((log: any) => [
          formatInitiatedOn(
            log.Real_requested_date || log.requested_date,
            true,
            true,
            false,
          ),
          log.SentToUserNames || "",
          log.comments || "",
          log.real_comment_date || "",
          log.first_responder || log.FirstResponder || "",
          formatRespondedAt(log.responded_at || log.RespondedAt || ""),
          log.status === "Closed" ? t("yes") : t("no"),
        ]);

        columnWidths = [
          { wch: 18 },
          { wch: 19 },
          { wch: 30 },
          { wch: 18 },
          { wch: 16 },
          { wch: 18 },
          { wch: 6.25 },
        ];
      }

      const sosLogWorksheet = XLSX.utils.aoa_to_sheet([
        sosLogHeader,
        ...sosLogRows,
      ]);

      // Apply column widths
      sosLogWorksheet["!cols"] = columnWidths;

      XLSX.utils.book_append_sheet(workbook, sosLogWorksheet, t("sosLog"));

      // Download the Excel file
      const fileName = `SOS_Log_${formatedDate(
        "yyyy-MM-dd",
        null,
        false,
      )}.xlsx`;
      XLSX.writeFile(workbook, fileName);

      // Reset loading state
      setcsvdataloding(false);
      setcsvdatalodinglabel("");
    } catch (e) {
      console.error("Error exporting SOS log:", e);
      showError(e, "Error", "Error exporting SOS log");
      setcsvdataloding(false);
      setcsvdatalodinglabel("");
    }
  };

  const [isLoading, setIsLoading] = useState(false);
  const [
    showSOSClosedSuccessSentNotification,
    setShowSOSClosedSuccessSentNotification,
  ] = useState(false);
  const formatDateTime = (dateTimeString: string) => {
    const date = new Date(dateTimeString);
    if (isNaN(date.getTime())) return dateTimeString || "";
    return formatSosDateTimeForLocale(date, language, { variant: "numeric" });
  };

  const formatInitiatedOn = (
    dateLike: any,
    ontitle = false,
    asUtc = false,
    displayInUtc = false,
  ): string => {
    if (!dateLike) return "";

    try {
      const d =
        parseAsUtcIfNeeded(dateLike, asUtc || displayInUtc) ??
        new Date(dateLike);
      if (isNaN(d.getTime())) return "";

      return formatSosDateTimeForLocale(d, language, {
        variant: ontitle ? "numeric" : "medium",
        ...(displayInUtc ? { timeZone: "UTC" } : {}),
      });
    } catch {
      return "";
    }
  };

  const formatRespondedAt = (dateTimeString: string, asUtc = false) => {
    if (!dateTimeString) return "";
    try {
      const date =
        parseAsUtcIfNeeded(dateTimeString, asUtc) ?? new Date(dateTimeString);
      if (isNaN(date.getTime())) return dateTimeString;

      return formatSosDateTimeForLocale(date, language, { variant: "numeric" });
    } catch (e) {
      return dateTimeString;
    }
  };

  const requestCloseSos = (
    closedbyuser: any,
    AssistanceData: any,
    assistanceuserId: any,
    comment: any,
    assistanceuseraadobjectid: any,
    assistanceusername: any,
    serviceurl: any,
    tenentid: any,
    userName: any,
  ) => {
    const ts = formatedDate("MM-dd-yyyy hh:mm tt", undefined, true);
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/updatesosassistancestatus/?closedbyuser=${closedbyuser}&closedByUserName=${userName}&assistId=${AssistanceData}&assistanceuserId=${assistanceuserId}&ts=${ts}&assistanceuseraadobjectid=${assistanceuseraadobjectid}&assistanceusername=${assistanceusername}&serviceurl=${serviceurl}&tenentid=${tenentid}&comment=${comment}`;
    return axios.put(url, { comment: comment });
  };

  const closeassistancestatus = (
    closedbyuser: any,
    AssistanceData: any,
    assistanceuserId: any,
    comment: any,
    assistanceuseraadobjectid: any,
    assistanceusername: any,
    serviceurl: any,
    tenentid: any,
    userName: any,
  ) => {
    requestCloseSos(
      closedbyuser,
      AssistanceData,
      assistanceuserId,
      comment,
      assistanceuseraadobjectid,
      assistanceusername,
      serviceurl,
      tenentid,
      userName,
    ).then((res) => {
      if (res?.data) {
        setOpenPopoverIdx(null);
        setShowSOSClosedSuccessSentNotification(true);
        setIsLoading(false);
        polling.refreshAssistanceData().catch(() => {
          // Best-effort refresh; polling will reconcile shortly anyway.
        });
      }
    });
  };

  const closeSelectedSosRequests = async () => {
    const team = props?.UserTeamData?.[0];
    const rowsToClose = selectableSosRows.filter((message: any) =>
      selectedSosIds.has(Number(message.id)),
    );
    if (!team || rowsToClose.length === 0) {
      setBulkCloseDialogOpen(false);
      return;
    }

    setBulkCloseLoading(true);
    const failedIds: number[] = [];
    const concurrency = 3;
    let nextIndex = 0;

    const closeOne = async (message: any) => {
      try {
        const res = await requestCloseSos(
          props.userId,
          message.id,
          message.user_id,
          message.comments,
          message.user_aadobject_id,
          message.UserName,
          team.serviceUrl,
          team.tenant_id,
          props?.userName,
        );
        if (!res?.data) {
          failedIds.push(Number(message.id));
        }
      } catch {
        failedIds.push(Number(message.id));
      }
    };

    const workers = Array.from(
      { length: Math.min(concurrency, rowsToClose.length) },
      async () => {
        while (nextIndex < rowsToClose.length) {
          const currentIndex = nextIndex;
          nextIndex += 1;
          await closeOne(rowsToClose[currentIndex]);
        }
      },
    );

    await Promise.all(workers);
    setBulkCloseLoading(false);
    setBulkCloseDialogOpen(false);

    if (failedIds.length === 0) {
      setSelectedSosIds(new Set());
      setShowSOSClosedSuccessSentNotification(true);
    } else {
      setSelectedSosIds(new Set(failedIds));
      showError(
        t("failedToCloseSelectedSosRequests") ||
          "Some SOS requests could not be closed. Please try again.",
        t("closeRequests") || "Close requests",
      );
    }

    polling.refreshAssistanceData().catch(() => {
      // Best-effort refresh; polling will reconcile shortly anyway.
    });
  };

  const sosTableMinWidth = isAdminUser ? "1268px" : "700px";
  const sosTableColSpan =
    (visibleColumns.length || 1) + (isAdminUser ? 1 : 0);

  const buildHistoryEvents = useCallback(
    (item: any): SosHistoryEvent[] => {
      if (!item) return [];
      const initiatorName = item.UserName || "";
      const channel = item.send_via || "";
      const sentTo = String(item.SentToUserNames || "")
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean);

      const events: SosHistoryEvent[] = [];
      let seq = 0;
      const triggeredAt = item.requested_date;
      const triggeredAtAsUtc = !!item.requested_date;

      events.push({
        time: formatTime(triggeredAt, true, true),
        sentence: t("sosHistoryStartedSOS").replace("{name}", initiatorName),
        sortKey: safeTimeSortKey(triggeredAt),
        dateLike: triggeredAt,
        asUtc: false,
        displayAsStoredTime: true,
        seq: ++seq,
      });

      // `SentToUserNames` can be like: "team - Person A, Person B"
      // After splitting by comma, only the first chunk contains the team prefix.
      // Track a fallback team so later chunks inherit it.
      let fallbackTeam = "";
      sentTo.forEach((chunk) => {
        const raw = String(chunk || "").trim();
        if (!raw) return;

        const delim = " - ";
        const hasTeamPrefix = raw.indexOf(delim) > 0;
        if (hasTeamPrefix) {
          fallbackTeam =
            raw.slice(0, raw.indexOf(delim)).trim() || fallbackTeam;
        }

        const normalizedChunk =
          !hasTeamPrefix && fallbackTeam
            ? `${fallbackTeam}${delim}${raw}`
            : raw;

        const expanded = expandRecipientsWithTeam(normalizedChunk);
        expanded.forEach((recipient) => {
          events.push({
            time: formatTime(triggeredAt, triggeredAtAsUtc, triggeredAtAsUtc),
            sentence: t("sosHistorySentTo").replace("{recipient}", recipient).replace("{channel}", channel),
            sortKey: safeTimeSortKey(triggeredAt) + 1,
            dateLike: triggeredAt,
            asUtc: triggeredAtAsUtc,
            displayAsStoredTime: triggeredAtAsUtc,
            seq: ++seq,
          });
        });
      });

      if (item.comments && String(item.comments).trim().length > 0) {
        const commentDateAsUtc =
          !!item.requested_date &&
          !looksLikeDisplayFormattedDate(item.real_comment_date);
        events.push({
          time: formatTime(item.real_comment_date, commentDateAsUtc),
          sentence: (
            <>
              {t("sosHistoryAddedMessage").replace("{name}", initiatorName)} "<b>{item.comments}</b>"
            </>
          ),
          sortKey: safeTimeSortKey(item.real_comment_date),
          dateLike: item.real_comment_date,
          asUtc: commentDateAsUtc,
          seq: ++seq,
        });
      }

      const firstResponder =
        item.first_responder ||
        item.FirstResponder ||
        item.firstResponder ||
        "";
      const respondedAt =
        item.responded_at || item.RespondedAt || item.respondedAt;
      const respondedAtAsUtc =
        !!item.requested_date && !looksLikeDisplayFormattedDate(respondedAt);
      if (firstResponder) {
        events.push({
          time: respondedAt ? formatTime(respondedAt, respondedAtAsUtc) : "",
          sentence: t("sosHistoryAcceptedResponder").replace("{name}", firstResponder),
          sortKey: safeTimeSortKey(respondedAt),
          dateLike: respondedAt,
          asUtc: respondedAtAsUtc,
          seq: ++seq,
        });
      }

      if (String(item.status || "").toLowerCase() === "closed") {
        const closedByName =
          item.closed_by_user_name || item.closedByUserName || "";
        const closedById = item.closed_by_user || item.closedBy || "";
        const closedBy = looksLikeGuid(closedById)
          ? closedByName
          : closedByName || closedById;
        const closedAt = item.closed_at || item.closedAt || "";
        const closedAtAsUtc = !looksLikeDisplayFormattedDate(closedAt);
        if (closedAt) {
          const currentUserAadId =
            props?.userId || dashboardCtx?.botUserInfo?.user_aadobject_id;
          const currentUserName =
            props?.userName || dashboardCtx?.botUserInfo?.user_name || "";
          const closedByLabel =
            closedBy ||
            (closedById &&
            currentUserAadId &&
            String(closedById) === String(currentUserAadId)
              ? currentUserName || "User"
              : "User");
          events.push({
            time: formatTime(closedAt, closedAtAsUtc),
            sentence: t("sosHistoryClosedSOS").replace("{name}", closedByLabel),
            sortKey: safeTimeSortKey(closedAt),
            dateLike: closedAt,
            asUtc: closedAtAsUtc,
            seq: ++seq,
          });
        }
        if (initiatorName && closedAt) {
          events.push({
            time: formatTime(closedAt, closedAtAsUtc),
            sentence: t("sosHistoryNotifiedClosed").replace("{name}", initiatorName),
            sortKey: safeTimeSortKey(closedAt) + 1,
            dateLike: closedAt,
            asUtc: closedAtAsUtc,
            seq: ++seq,
          });
        }
      }

      const sorted = events
        .filter((e) => e.sentence)
        .sort((a, b) => b.sortKey - a.sortKey || (b.seq || 0) - (a.seq || 0));
      const triggerIdx = sorted.findIndex(
        (e) =>
          typeof e.sentence === "string" &&
          e.sentence.startsWith(t("sosHistoryStartedSOS").replace("{name}", "")),
      );
      if (triggerIdx >= 0) {
        const [triggered] = sorted.splice(triggerIdx, 1);
        sorted.push(triggered);
      }
      return sorted;
    },
    [
      formatTime,
      formatInitiatedOn,
      t,
      props?.userId,
      props?.userName,
      dashboardCtx?.botUserInfo?.user_aadobject_id,
      dashboardCtx?.botUserInfo?.user_name,
    ],
  );

  const buildHistoryEventsFromLogs = useCallback(
    (rows: SosLogRow[] | null | undefined, item: any): SosHistoryEvent[] => {
      if (!Array.isArray(rows) || rows.length === 0) return [];
      const bucketTimestampForAttempt = (ts: any): string => {
        if (!ts) return "";
        const d = new Date(ts);
        if (Number.isNaN(d.getTime())) return String(ts);
        // Group log events into per-minute buckets so multiple sends within a minute
        // count as the same "attempt" for follow-up numbering.
        d.setSeconds(0, 0);
        return String(d.getTime());
      };
      const initiatorName = item?.UserName || "";
      const firstResponder =
        item?.first_responder ||
        item?.FirstResponder ||
        item?.firstResponder ||
        "";

      const seen = new Set<string>();
      const deduped: SosLogRow[] = [];
      for (const r of rows) {
        const t = r.EventDateTime || r.LogEntryCreatedAt || "";
        const key = [
          String(r.LogId ?? ""),
          String(r.MessageType ?? ""),
          String(r.DeliveryStatus ?? ""),
          String(r.UserId ?? ""),
          String(t),
        ].join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        deduped.push(r);
      }

      const sortedAsc = [...deduped].sort((a, b) => {
        return (
          safeTimeSortKey(a.EventDateTime || a.LogEntryCreatedAt) -
          safeTimeSortKey(b.EventDateTime || b.LogEntryCreatedAt)
        );
      });

      const hasAnyUsefulRow = deduped.some((r) => {
        const type = String(r?.MessageType || "").trim();
        if (type) return true;
        // Treat blank MessageType rows as "sent" events (per your requirement)
        const s = String(r?.DeliveryStatus || "").toUpperCase();
        return s === "SEND_SUCCESS" || s === "SEND_FAILED" || s === "FAILED";
      });
      if (!hasAnyUsefulRow) return [];

      const attemptIndexByKey = new Map<string, number>();
      const typeCounter = new Map<string, number>();
      for (const r of sortedAsc) {
        const status = String(r?.DeliveryStatus || "").toUpperCase();
        if (status === "SENDING") continue;
        const type = String(r.MessageType || "").trim();
        if (!type) continue;
        const ts = r.EventDateTime || r.LogEntryCreatedAt;
        const bucket = bucketTimestampForAttempt(ts);
        const k = `${type}|${bucket}`;
        if (!attemptIndexByKey.has(k)) {
          const next = (typeCounter.get(type) || 0) + 1;
          typeCounter.set(type, next);
          attemptIndexByKey.set(k, next);
        }
      }

      const events: SosHistoryEvent[] = [];
      let seq = 0;

      // Initiator triggered SOS request (from SOS row - logs may not have this)
      // Show actual stored time - no UTC-to-local conversion
      const triggeredAt = item?.Real_requested_date || item?.requested_date;
      if (triggeredAt && initiatorName) {
        events.push({
          time: formatTime(triggeredAt, false, false),
          sentence: t("sosHistoryStartedSOS").replace("{name}", initiatorName),
          sortKey: safeTimeSortKey(triggeredAt),
          dateLike: triggeredAt,
          asUtc: false,
          displayAsStoredTime: false,
          seq: ++seq,
        });
      }

      // Initiator added message (from SOS row - logs often have empty MessageContent)
      const comments = String(item?.comments || "").trim();
      if (comments) {
        let commentDate =
          new Date(item?.real_comment_date).getTime() ===
          new Date(item?.Real_requested_date).getTime()
            ? new Date(
                new Date(item.real_comment_date).setMinutes(
                  new Date(item.real_comment_date).getMinutes() + 1,
                ),
              ).toLocaleString(
                // Prefer selected UI language for any intermediate display formatting
                language || undefined,
                {
                month: "2-digit",
                day: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                hour12: true,
              })
            : item?.real_comment_date;
        const commentDateAsUtc =
          !!item?.requested_date &&
          !looksLikeDisplayFormattedDate(commentDate || triggeredAt);
        events.push({
          time: formatTime(commentDate, commentDateAsUtc),
          sentence: (
            <>
              {t("sosHistoryAddedMessage").replace("{name}", initiatorName)} "<b>{comments}</b>"
            </>
          ),
          sortKey: safeTimeSortKey(commentDate || triggeredAt),
          dateLike: commentDate || triggeredAt,
          asUtc: commentDateAsUtc,
          seq: ++seq,
        });
      }

      // First responder accepted (from API-added fields) - show when available
      const responderRows = sortedAsc.filter(
        (r) => String(r?.FIRST_RESPONDER_RESPONDED_AT || "").trim().length > 0,
      );
      if (responderRows.length > 0) {
        // pick earliest responded-at as "first response"
        const earliest = responderRows.reduce(
          (best: SosLogRow | null, curr) => {
            if (!best) return curr;
            const bt = safeTimeSortKey(best.FIRST_RESPONDER_RESPONDED_AT);
            const ct = safeTimeSortKey(curr.FIRST_RESPONDER_RESPONDED_AT);
            return ct < bt ? curr : best;
          },
          null,
        );
        const respondedAtRaw = earliest?.FIRST_RESPONDER_RESPONDED_AT;
        const respondedAtAsUtc = !looksLikeDisplayFormattedDate(respondedAtRaw);
        const time = formatTime(respondedAtRaw, respondedAtAsUtc);
        // Prefer item's name and log row's name fields; skip GUIDs
        const fromLog =
          earliest?.first_responder ||
          earliest?.user_name ||
          (looksLikeGuid(earliest?.FIRST_RESPONDER)
            ? ""
            : earliest?.FIRST_RESPONDER);
        const name = firstResponder || fromLog || "First responder";
        events.push({
          time,
          sentence: t("sosHistoryAcceptedResponder").replace("{name}", name),
          sortKey: safeTimeSortKey(respondedAtRaw),
          dateLike: respondedAtRaw,
          asUtc: respondedAtAsUtc,
          seq: ++seq,
        });
      }

      // Closed events (from SOS row) - show when available (closedAt required; use "User" if closedBy missing)
      if (String(item?.status || "").toLowerCase() === "closed") {
        const closedByName =
          item?.closed_by_user_name || item?.closedByUserName || "";
        const closedById = item?.closed_by_user || item?.closedBy || "";
        const closedBy = looksLikeGuid(closedById)
          ? closedByName
          : closedByName || closedById;
        const closedAt = item?.closed_at || item?.closedAt || "";
        const closedAtAsUtc = !looksLikeDisplayFormattedDate(closedAt);
        if (closedAt) {
          const currentUserAadId =
            props?.userId || dashboardCtx?.botUserInfo?.user_aadobject_id;
          const currentUserName =
            props?.userName || dashboardCtx?.botUserInfo?.user_name || "";
          const closedByLabel =
            closedBy ||
            (closedById &&
            currentUserAadId &&
            String(closedById) === String(currentUserAadId)
              ? currentUserName || "User"
              : "User");
          events.push({
            time: formatTime(closedAt, closedAtAsUtc),
            sentence: t("sosHistoryClosedSOS").replace("{name}", closedByLabel),
            sortKey: safeTimeSortKey(closedAt),
            dateLike: closedAt,
            asUtc: closedAtAsUtc,
            seq: ++seq,
          });
        }
        if (initiatorName && closedAt) {
          events.push({
            time: formatTime(closedAt, closedAtAsUtc),
            sentence: t("sosHistoryNotifiedClosed").replace("{name}", initiatorName),
            sortKey: safeTimeSortKey(closedAt) + 1,
            dateLike: closedAt,
            asUtc: closedAtAsUtc,
            seq: ++seq,
          });
        }
      }

      for (const r of deduped) {
        const type = String(r.MessageType || "").trim();
        const status = String(r.DeliveryStatus || "").toUpperCase();
        if (status === "SENDING") continue;
        const dateLike = r.EventDateTime || r.LogEntryCreatedAt;
        const asUtc = !looksLikeDisplayFormattedDate(dateLike);
        const time = formatTime(dateLike, asUtc);
        const channel = channelLabel(r.MessageSentVia);
        const userName = String(r.user_name || "").trim();
        const failureReason = String(r.FailureReason || "").trim();

        const attempt = type
          ? attemptIndexByKey.get(
              `${type}|${bucketTimestampForAttempt(
                r.EventDateTime || r.LogEntryCreatedAt,
              )}`,
            ) || undefined
          : undefined;

        let sentence: React.ReactNode | null = null;

        // Blank MessageType rows: show send/failed-per-recipient events
        if (!type) {
          if (status === "SEND_FAILED" || status === "FAILED") {
            if (userName) {
              sentence = t("sosHistoryFailedToSendTo")
                .replace("{name}", userName)
                .replace("{channel}", channel || "channel") +
                (failureReason ? ` (${failureReason})` : "");
            }
          } else if (status === "SEND_SUCCESS") {
            if (userName) {
              sentence = t("sosHistoryMessageSentTo")
                .replace("{name}", userName)
                .replace("{channel}", channel || "channel");
            }
          }
        } else
          switch (type) {
            case "InitiatorNoResponseNotification": {
              if (status === "SEND_FAILED" || status === "FAILED") {
                sentence = t("sosHistoryFailedToSendTo")
                  .replace("{name}", initiatorName || "initiator")
                  .replace("{channel}", channel || "channel") +
                  (failureReason ? ` (${failureReason})` : "");
              } else {
                sentence = t("sosHistoryNoResponse").replace("{count}", String(attempt ?? 0));
              }
              break;
            }
            case "BeforeAcknowledgementReminder": {
              if (status === "SEND_FAILED" || status === "FAILED") {
                sentence = t("sosHistoryFollowUpFailed")
                  .replace("{channel}", channel || "channel") +
                  (failureReason ? ` (${failureReason})` : "");
              } else if (userName) {
                sentence = t("sosHistoryFollowUpSentTo")
                  .replace("{count}", String(attempt ?? 1))
                  .replace("{name}", userName);
              } else {
                sentence = t("sosHistoryFollowUpSent").replace("{count}", String(attempt ?? 1));
              }
              break;
            }
            case "AfterAcknowledgementEscalation": {
              if (status === "SEND_FAILED" || status === "FAILED") {
                sentence = t("sosHistoryEscalationFailed")
                  .replace("{channel}", channel || "channel") +
                  (failureReason ? ` (${failureReason})` : "");
              } else {
                sentence = t("sosHistoryEscalationSent");
              }
              break;
            }
            case "TeamsChat": {
              if (status === "SEND_SUCCESS" && userName) {
                const otherUser =
                  String(r.RecipientContact || r.recipient_name || "").trim() ||
                  "user";
                sentence = t("sosHistoryTeamsChatStarted")
                  .replace("{name}", userName)
                  .replace("{recipient}", otherUser);
              }
              break;
            }
            case "TeamsCall": {
              if (status === "SEND_SUCCESS" && userName) {
                const otherUser =
                  String(r.RecipientContact || r.recipient_name || "").trim() ||
                  "user";
                sentence = t("sosHistoryTeamsCallStarted")
                  .replace("{name}", userName)
                  .replace("{recipient}", otherUser);
              }
              break;
            }
            case "ConfirmationSent":
            case "ConfirmationMessageSent": {
              if (
                status === "SEND_SUCCESS" &&
                (initiatorName || firstResponder)
              ) {
                const names = [initiatorName, firstResponder].filter(Boolean);
                sentence = t("sosHistoryConfirmationSent").replace("{names}", names.join(" and "));
              }
              break;
            }
            default: {
              sentence = `${type}${channel ? ` via ${channel}` : ""}${
                userName ? ` (${userName})` : ""
              }`;
              break;
            }
          }

        if (!sentence) continue;
        events.push({
          time,
          sentence,
          sortKey: safeTimeSortKey(dateLike),
          dateLike,
          asUtc,
          seq: ++seq,
        });
      }

      const sorted = events
        .filter((e) => e.sentence)
        .sort((a, b) => b.sortKey - a.sortKey || (b.seq || 0) - (a.seq || 0));
      const startedSOSText = t("sosHistoryStartedSOS").replace("{name}", "");
      const triggerIdx = sorted.findIndex(
        (e) =>
          typeof e.sentence === "string" &&
          e.sentence.startsWith(startedSOSText),
      );
      if (triggerIdx >= 0) {
        const [triggered] = sorted.splice(triggerIdx, 1);
        sorted.push(triggered);
      }
      return sorted;
    },
    [
      formatTime,
      formatInitiatedOn,
      t,
      props?.userId,
      props?.userName,
      dashboardCtx?.botUserInfo?.user_aadobject_id,
      dashboardCtx?.botUserInfo?.user_name,
    ],
  );

  const historyEvents = useMemo(() => {
    return historyuseritem ? buildHistoryEvents(historyuseritem) : [];
  }, [historyuseritem, buildHistoryEvents]);

  const historyLogEvents = useMemo(() => {
    return historyuseritem
      ? buildHistoryEventsFromLogs(historyApiData as any, historyuseritem)
      : [];
  }, [historyApiData, historyuseritem, buildHistoryEventsFromLogs]);

  const handleHistoryClick = useCallback(
    async (message: any, e: React.MouseEvent) => {
      e?.stopPropagation?.();
      setOpenHistory(true);
      sethistoryuseritem(message);
      setHistoryError(null);
      setHistoryApiData(null);

      const incidentId = message?.id;
      if (incidentId == null || incidentId === "") {
        setHistoryError("Missing IncidentId on this record.");
        return;
      }

      const seq = ++historyRequestSeqRef.current;
      setHistoryLoading(true);
      try {
        const data = await getHistory(incidentId);
        if (seq !== historyRequestSeqRef.current) return;

        const apiData = data as any;

        // Determine log rows from API response (array or nested property)
        const logRows = Array.isArray(apiData)
          ? apiData
          : (apiData?.Logs ??
            apiData?.Rows ??
            apiData?.rows ??
            apiData?.logRows ??
            []);

        // Extract close details from API response (top-level, nested, or from first log row)
        const sosRecord =
          apiData?.SosRecord ??
          apiData?.Incident ??
          apiData?.sosRecord ??
          apiData;
        const firstRow =
          Array.isArray(logRows) && logRows.length > 0 ? logRows[0] : null;
        const rowWithClosed = Array.isArray(logRows)
          ? logRows.find(
              (r: any) => String(r?.status || "").toLowerCase() === "closed",
            )
          : null;
        const sourceForClose =
          rowWithClosed ?? firstRow ?? sosRecord ?? apiData;

        const closeStatus =
          sourceForClose?.status ??
          sourceForClose?.Status ??
          sosRecord?.status ??
          sosRecord?.Status ??
          apiData?.status;
        const closedByName =
          sourceForClose?.closed_by_user_name ??
          sourceForClose?.ClosedByUserName ??
          sosRecord?.closed_by_user_name ??
          apiData?.closed_by_user_name;
        const closedById =
          sourceForClose?.closed_by_user ??
          sourceForClose?.closed_by ??
          sourceForClose?.ClosedBy ??
          sosRecord?.closed_by_user ??
          apiData?.closed_by_user;
        const closedBy = looksLikeGuid(closedById)
          ? closedByName
          : (closedByName ?? closedById);
        const closedAt =
          sourceForClose?.closed_at ??
          sourceForClose?.ClosedAt ??
          sourceForClose?.closedat ??
          sourceForClose?.closedat_utc ??
          sosRecord?.closed_at ??
          sosRecord?.ClosedAt ??
          apiData?.closed_at;

        // Merge API close details into message so History shows closed events
        const resolvedStatus = String(
          closeStatus ?? message?.status ?? "",
        ).toLowerCase();
        let hasCloseDetails = resolvedStatus === "closed" && closedAt;
        let mergedItem = {
          ...message,
          ...(hasCloseDetails && {
            status: closeStatus,
            closed_by_user_name: closedBy || message?.closed_by_user_name,
            closed_at: closedAt || message?.closed_at,
          }),
        };

        // Fallback: only query getSOSLog when the SOS is closed and close details are missing;
        // open SOS requests do not have close details and should not scan team-wide SOS logs.
        if (!hasCloseDetails && resolvedStatus === "closed") {
          const teamId = dashboardCtx?.botUserInfo?.team_id || props?.teamId;
          const userAadObjId =
            dashboardCtx?.botUserInfo?.user_aadobject_id || props?.userId;
          if (teamId && userAadObjId) {
            try {
              const sosLogData: any = await getSOSLog(
                teamId,
                userAadObjId,
                incidentId,
              );
              const sosRows = Array.isArray(sosLogData) ? sosLogData : [];
              const sosRow = sosRows.find(
                (r: any) =>
                  String(r?.id ?? r?.Id ?? r?.incidentId ?? "") ===
                  String(incidentId),
              );
              const sosClosedByName =
                sosRow?.closed_by_user_name || sosRow?.ClosedByUserName || "";
              const sosClosedById =
                sosRow?.closed_by_user || sosRow?.closed_by || "";
              const sosClosedBy = looksLikeGuid(sosClosedById)
                ? sosClosedByName
                : sosClosedByName || sosClosedById;
              const sosClosedAt =
                sosRow?.closed_at ||
                sosRow?.ClosedAt ||
                sosRow?.closedat ||
                sosRow?.closedat_utc;
              if (
                sosRow &&
                String(sosRow?.status ?? "").toLowerCase() === "closed" &&
                sosClosedAt
              ) {
                const sosFirstResponder =
                  sosRow?.first_responder || sosRow?.FirstResponder || "";
                mergedItem = {
                  ...mergedItem,
                  requested_date: firstRow.requested_date,
                  status: sosRow.status,
                  closed_by_user_name:
                    sosClosedBy || mergedItem?.closed_by_user_name || "",
                  closed_at: sosClosedAt || mergedItem?.closed_at,
                  first_responder:
                    !looksLikeGuid(sosFirstResponder) && sosFirstResponder
                      ? sosFirstResponder
                      : mergedItem?.first_responder ||
                        mergedItem?.FirstResponder,
                };
                hasCloseDetails = true;
              }
            } catch {
              // Ignore fallback errors
            }
          }
        }

        sethistoryuseritem(mergedItem);
        setHistoryApiData(logRows);
      } catch (err: any) {
        if (seq !== historyRequestSeqRef.current) return;
        setHistoryError(err?.message || "Failed to load history.");
      } finally {
        if (seq !== historyRequestSeqRef.current) return;
        setHistoryLoading(false);
      }
    },
    [
      dashboardCtx?.botUserInfo?.team_id,
      dashboardCtx?.botUserInfo?.user_aadobject_id,
      props?.teamId,
      props?.userId,
    ],
  );

  return (
    <>
      <FluentProvider theme={userTheme}>
        <div
          style={{
            paddingTop: "8px",
            width: "100%",
            minWidth: 0,
            minHeight: 0,
            height: "100%",
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {isDataLoading ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "40px 20px",
                height: "100%",
              }}
            >
              <Spinner size="large" label={t("loading")} />
            </div>
          ) : scopedAssistanceData?.length == 0 ? (
            <div
              style={{
                padding: "40px 20px",
                color: tokens.colorNeutralForeground2,
                border: "1px solid " + tokens.colorNeutralStroke1,
                borderRadius: "8px",
                backgroundColor: tokens.colorNeutralBackground3,
                maxWidth: "500px",
                margin: "40px auto",
                boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  fontSize: "48px",
                  color: "#9ca3af",
                  marginBottom: "16px",
                }}
              >
                <Warning48Regular />
              </div>
              <p
                style={{
                  fontSize: "20px",
                  marginBottom: "8px",
                  fontWeight: "600",
                }}
              >
                {isAdminUser
                  ? t("noActiveSOSRequests")
                  : t("youHaventSubmittedAnySOSRequestsYet")}
              </p>
              {isAdminUser && (
                <p style={{ fontSize: "15px", color: "#999", margin: 0 }}>
                  {t("whenUsersSendAnSOSItWillAppearHere")}
                </p>
              )}
            </div>
          ) : (
            <>
              <div
                style={{
                  width: "100%",
                  minWidth: 0,
                  minHeight: 0,
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    marginBottom: 10,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <Input
                      value={sosSearchQuery}
                      onChange={(_, data) => setSosSearchQuery(data.value)}
                      placeholder={t("search") || "Search SOS requests"}
                      aria-label={t("search") || "Search SOS requests"}
                      contentBefore={<Search20Regular />}
                      contentAfter={
                        sosSearchQuery ? (
                          <Button
                            appearance="transparent"
                            size="small"
                            aria-label={t("clear") || "Clear search"}
                            icon={<Dismiss20Regular />}
                            onClick={() => setSosSearchQuery("")}
                          />
                        ) : undefined
                      }
                      style={{ minWidth: 220, maxWidth: 300 }}
                    />
                    <Dropdown
                      aria-label={t("status") || "Filter by status"}
                      value={
                        sosStatusFilter === "open"
                          ? `Open (${statusCounts.open})`
                          : sosStatusFilter === "closed"
                            ? `Closed (${statusCounts.closed})`
                            : `All (${statusCounts.all})`
                      }
                      selectedOptions={[sosStatusFilter]}
                      onOptionSelect={(_, data) => {
                        const val = (data.optionValue || "all") as
                          | "all"
                          | "open"
                          | "closed";
                        setSosStatusFilter(val);
                      }}
                      style={{ minWidth: 145 }}
                    >
                      <Option value="all" text={`All (${statusCounts.all})`}>
                        {`All (${statusCounts.all})`}
                      </Option>
                      <Option value="open" text={`Open (${statusCounts.open})`}>
                        {`Open (${statusCounts.open})`}
                      </Option>
                      <Option
                        value="closed"
                        text={`Closed (${statusCounts.closed})`}
                      >
                        {`Closed (${statusCounts.closed})`}
                      </Option>
                    </Dropdown>
                    {isAdminUser && selectedSosCount > 0 && (
                      <Button
                        appearance="secondary"
                        onClick={() => setBulkCloseDialogOpen(true)}
                        disabled={bulkCloseLoading}
                      >
                        {`${t("closeRequests") || "Close requests"} (${selectedSosCount})`}
                      </Button>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <Tooltip content={t("downloadSOSRequestsList")} relationship="label">
                    <Button
                      id="btnExportSOSLog"
                      onClick={exportSOSLog}
                      appearance="subtle"
                      aria-label={t("downloadSOSRequestsList") || "Download SOS requests list"}
                      style={{ display: "flex", alignItems: "center" }}
                    >
                      <img
                        id="imgExcelIcon"
                        style={{ width: "20px" }}
                        src={require("../img/excelIcon12.png")}
                        alt="Excel"
                      />
                    </Button>
                  </Tooltip>

                  <Popover
                    open={manageColumnsOpen}
                    onOpenChange={(_, data) => setManageColumnsOpen(data.open)}
                    positioning="below"
                  >
                    <PopoverTrigger>
                      <Tooltip content={t("manageColumns")} relationship="label">
                        <Button
                          appearance="subtle"
                          aria-label={t("manageColumns")}
                          data-track-module="SOSRequests"
                          data-track-action="Open Manage Columns"
                          aria-haspopup="dialog"
                          aria-expanded={manageColumnsOpen}
                          icon={<MoreHorizontal24Regular />}
                        />
                      </Tooltip>
                    </PopoverTrigger>
                    <PopoverSurface style={{ minWidth: 220, maxHeight: 360 }}>
                      <div style={{ padding: 8 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            marginBottom: 8,
                            fontSize: 14,
                          }}
                        >
                          {t("manageColumns")}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",

                            maxHeight: 280,
                            overflowY: "auto",
                          }}
                        >
                          {ALL_COLUMNS_IN_ORDER.map((colId) => {
                            const labelById: Record<SosColumnId, string> = {
                              initiatedBy: t("initiatedBy"),
                              initiatedOn: t("initiatedOn"),
                              country: t("country"),
                              city: t("city"),
                              department: t("department"),
                              sentVia: t("sentVia"),
                              sentTo: t("sentTo"),
                              message: t("message"),
                              messageSentOn: t("messageSentOn"),
                              firstResponder: t("firstResponder"),
                              respondedAt: t("respondedAt"),
                              close: t("close"),
                              history: t("history"),
                            };
                            return (
                              <Checkbox
                                key={colId}
                                label={labelById[colId] || colId}
                                checked={isColumnVisible(colId)}
                                onChange={(_, data) => {
                                  const checked = !!data.checked;
                                  setVisibleColumnsAndPersist(
                                    checked
                                      ? Array.from(
                                          new Set([...visibleColumns, colId]),
                                        )
                                      : visibleColumns.filter(
                                          (c) => c !== colId,
                                        ),
                                  );
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    </PopoverSurface>
                  </Popover>
                  </div>
                </div>

                {csvdataloding && (
                  <div
                    style={{
                      position: "fixed",
                      top: 0,
                      left: 0,
                      width: "100vw",
                      height: "100vh",
                      background: "rgba(0,0,0,0.3)",
                      zIndex: 9999,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <div
                      style={{
                        background: tokens.colorNeutralBackground1,
                        padding: 32,
                        borderRadius: 8,
                        boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                        position: "relative",
                        minWidth: 320,
                      }}
                    >
                      <button
                        style={{
                          position: "absolute",
                          top: 8,
                          right: 8,
                          background: "transparent",
                          border: "none",
                          fontSize: 24,
                          cursor: "pointer",
                          lineHeight: 1,
                        }}
                        aria-label="Close"
                        onClick={() => setcsvdataloding(false)}
                      >
                        &times;
                      </button>
                      <div>{csvdatalodinglabel}</div>
                    </div>
                  </div>
                )}
                <div
                  ref={scrollContainerRef}
                  onScroll={handleGridScroll}
                  className="sos-requests-grid-scroll"
                  style={{
                    position: "relative",
                    overflow: "auto",
                    overscrollBehavior: "contain",
                    touchAction: "pan-x pan-y",
                    border: "1px solid rgb(227, 227, 227)",
                    borderRadius: 8,
                    flex: "1 1 0%",
                    minHeight: 0,
                    minWidth: 0,
                    WebkitOverflowScrolling: "touch",
                  }}
                  role="region"
                  aria-label={t("activeSOSRequestsTable") || "Active SOS requests table"}
                  aria-describedby={sosGridHelpIdRef.current}
                >
                  <div
                    id={sosGridHelpIdRef.current}
                    style={{
                      position: "absolute",
                      width: 1,
                      height: 1,
                      padding: 0,
                      margin: -1,
                      overflow: "hidden",
                      clip: "rect(0, 0, 0, 0)",
                      whiteSpace: "nowrap",
                      border: 0,
                    }}
                  >
                    Use Tab to move through table headers, cells, and action buttons. Use Enter or Space on Close and History actions. Admins can select open SOS requests with the checkboxes.
                  </div>
                  <div
                    aria-live="polite"
                    aria-atomic="true"
                    style={{
                      position: "absolute",
                      width: 1,
                      height: 1,
                      padding: 0,
                      margin: -1,
                      overflow: "hidden",
                      clip: "rect(0, 0, 0, 0)",
                      whiteSpace: "nowrap",
                      border: 0,
                    }}
                  >
                    {sosGridStatusAnnouncement}
                  </div>
                  <Table style={{ minWidth: sosTableMinWidth,marginTop:"2px",marginLeft:"2px" }}>
                    <TableHeader
                      style={{
                        fontSize: "14px",
                        color: tokens.colorNeutralForeground1,
                        fontWeight: 600,
                      }}
                    >
                      <TableRow style={{ background: tokens.colorNeutralBackground3 }}>
                        {isAdminUser && (
                          <TableHeaderCell
                            style={{ width: "44px", minWidth: "44px", textAlign: "center" }}
                            tabIndex={0}
                          >
                            <Checkbox
                              aria-label={
                                t("selectAllOpenSosRequests") ||
                                "Select all open SOS requests"
                              }
                              checked={
                                allSelectableSosSelected
                                  ? true
                                  : someSelectableSosSelected
                                    ? "mixed"
                                    : false
                              }
                              disabled={
                                selectableSosRows.length === 0 || bulkCloseLoading
                              }
                              onChange={(_, data) =>
                                toggleSelectAllSosRows(!!data.checked)
                              }
                            />
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("initiatedBy") && (
                          <TableHeaderCell style={{ width: "120px" }} tabIndex={0}>
                            {t("initiatedBy")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("initiatedOn") && (
                          <TableHeaderCell style={{ width: "140px" }} tabIndex={0}>
                            {t("initiatedOn")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("country") && (
                          <TableHeaderCell style={{ width: "110px" }} tabIndex={0}>
                            {t("country")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("city") && (
                          <TableHeaderCell style={{ width: "90px" }} tabIndex={0}>
                            {t("city")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("department") && (
                          <TableHeaderCell style={{ width: "120px" }} tabIndex={0}>
                            {t("department")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("sentVia") && (
                          <TableHeaderCell style={{ width: "160px" }} tabIndex={0}>
                            {t("sentVia")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("sentTo") && (
                          <TableHeaderCell style={{ width: "250px" }} tabIndex={0}>
                            {t("sentTo")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("message") && (
                          <TableHeaderCell style={{ width: "210px" }} tabIndex={0}>
                            {t("message")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("messageSentOn") && (
                          <TableHeaderCell style={{ width: "160px" }} tabIndex={0}>
                            {t("messageSentOn")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("firstResponder") && (
                          <TableHeaderCell style={{ width: "160px" }} tabIndex={0}>
                            {t("firstResponder")}
                          </TableHeaderCell>
                        )}
                        {isColumnVisible("respondedAt") && (
                          <TableHeaderCell style={{ width: "160px" }} tabIndex={0}>
                            {t("respondedAt")}
                          </TableHeaderCell>
                        )}
                        {showCloseCol && (
                          <TableHeaderCell
                            style={getStickyHeaderStyle(closeRightPx)}
                            tabIndex={0}
                          >
                            {t("close")}
                          </TableHeaderCell>
                        )}
                        {showHistoryCol && (
                          <TableHeaderCell
                            style={getStickyHeaderStyle(historyRightPx)}
                            tabIndex={0}
                          >
                            {t("history")}
                          </TableHeaderCell>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleRows.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={sosTableColSpan}
                            style={{
                              textAlign: "center",
                              padding: "28px 16px",
                              color: tokens.colorNeutralForeground2,
                            }}
                          >
                            <div>{t("noRecordsFound") || "No SOS requests match your search or filter."}</div>
                            {(sosSearchQuery || sosStatusFilter !== "all") && (
                              <Button
                                appearance="subtle"
                                style={{ marginTop: 8 }}
                                onClick={() => {
                                  setSosSearchQuery("");
                                  setSosStatusFilter("all");
                                }}
                              >
                                {t("clearFilters") || "Clear filters"}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ) : (
                      visibleRows?.map((message: any, idx: any) => {
                        const sosId = Number(message.id);
                        const isOpenSos = !isSosClosedStatus(message?.status);
                        const isSelected = selectedSosIds.has(sosId);
                        return (
                        <TableRow
                          key={message.id}
                          className={
                            isSelected
                              ? "backcolorwhite sos-request-row-selected"
                              : "backcolorwhite"
                          }
                        >
                          {isAdminUser && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              style={{ width: "44px", minWidth: "44px", textAlign: "center" }}
                            >
                              <Checkbox
                                aria-label={`${t("selectSosRequest") || "Select SOS request"} ${message.UserName || ""}`}
                                checked={isOpenSos && isSelected}
                                disabled={!isOpenSos || bulkCloseLoading}
                                onChange={(_, data) => {
                                  if (!isOpenSos) return;
                                  toggleSosRowSelection(sosId, !!data.checked);
                                }}
                              />
                            </TableCell>
                          )}
                          {isColumnVisible("initiatedBy") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("initiatedBy")}: ${message.UserName || ""}`}
                            >
                              {message.UserName}
                            </TableCell>
                          )}
                          {isColumnVisible("initiatedOn") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("initiatedOn")}: ${formatInitiatedOn(message.Real_requested_date, true, true, false) || ""}`}
                            >
                              {formatInitiatedOn(message.Real_requested_date, true, true, false)}
                            </TableCell>
                          )}
                          {isColumnVisible("country") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("country")}: ${message.COUNTRY || ""}`}
                            >
                              {message.COUNTRY}
                            </TableCell>
                          )}
                          {isColumnVisible("city") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("city")}: ${message.CITY || ""}`}
                            >
                              {message.CITY}
                            </TableCell>
                          )}
                          {isColumnVisible("department") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("department")}: ${message.DEPARTMENT || ""}`}
                            >
                              {message.DEPARTMENT}
                            </TableCell>
                          )}
                          {isColumnVisible("sentVia") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("sentVia")}: ${message.send_via || ""}`}
                            >
                              {message.send_via}
                            </TableCell>
                          )}
                          {isColumnVisible("sentTo") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("sentTo")}: ${message.SentToUserNames || ""}`}
                            >
                              {(() => {
                                const full = message.SentToUserNames || "";
                                const isTruncated = full.length > 45;
                                const preview = isTruncated
                                  ? full.slice(0, 45)
                                  : full;
                                return (
                                  <span>
                                    {preview}
                                    {isTruncated && (
                                      <Tooltip
                                        content={full}
                                        relationship="label"
                                      >
                                        <span aria-hidden="true" style={{ cursor: "default" }}>...</span>
                                      </Tooltip>
                                    )}
                                  </span>
                                );
                              })()}
                            </TableCell>
                          )}
                          {isColumnVisible("message") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("message")}: ${message.comments || ""}`}
                            >
                              {(() => {
                                const full = message.comments || "";
                                const isTruncated = full.length > 95;
                                const preview = isTruncated
                                  ? full.slice(0, 95)
                                  : full;
                                return (
                                  <span>
                                    {preview}
                                    {isTruncated && (
                                      <Tooltip
                                        content={full}
                                        relationship="label"
                                      >
                                        <span aria-hidden="true" style={{ cursor: "default" }}>...</span>
                                      </Tooltip>
                                    )}
                                  </span>
                                );
                              })()}
                            </TableCell>
                          )}
                          {isColumnVisible("messageSentOn") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("messageSentOn")}: ${
                                formatInitiatedOn(
                                  message.real_comment_date,
                                  true,
                                  !!message.requested_date &&
                                    !looksLikeDisplayFormattedDate(
                                      message.real_comment_date,
                                    ),
                                ) || ""
                              }`}
                            >
                              {formatInitiatedOn(
                                message.real_comment_date,
                                true,
                                !!message.requested_date &&
                                  !looksLikeDisplayFormattedDate(
                                    message.real_comment_date,
                                  ),
                              )}
                            </TableCell>
                          )}
                          {isColumnVisible("firstResponder") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("firstResponder")}: ${
                                message.first_responder ||
                                message.FirstResponder ||
                                ""
                              }`}
                            >
                              {message.first_responder ||
                                message.FirstResponder ||
                                ""}
                            </TableCell>
                          )}
                          {isColumnVisible("respondedAt") && (
                            <TableCell
                              tabIndex={0}
                              className="sosGridCell"
                              aria-label={`${t("respondedAt")}: ${
                                formatRespondedAt(
                                  message.responded_at ||
                                    message.RespondedAt ||
                                    "",
                                  !!message.requested_date &&
                                    !looksLikeDisplayFormattedDate(
                                      message.responded_at ||
                                        message.RespondedAt ||
                                        "",
                                    ),
                                ) || ""
                              }`}
                            >
                              {formatRespondedAt(
                                message.responded_at ||
                                  message.RespondedAt ||
                                  "",
                                !!message.requested_date &&
                                  !looksLikeDisplayFormattedDate(
                                    message.responded_at ||
                                      message.RespondedAt ||
                                      "",
                                  ),
                              )}
                            </TableCell>
                          )}
                          {showCloseCol && (
                            <TableCell
                              style={getStickyCellStyle(closeRightPx)}
                            >
                              {isAdminUser ? (
                                <>
                                  {message.status !== "Closed" && (
                                    <Tooltip
                                      withArrow
                                      positioning={"before"}
                                      content={(() => {
                                        const label = t("markSosRequestAsClosed");
                                        return !label ||
                                          label === "markSosRequestAsClosed"
                                          ? "Mark as Closed"
                                          : label;
                                      })()}
                                      relationship="label"
                                    >
                                      <ToolbarButton
                                        aria-label={`${t("close") || "Close"} ${message.UserName || ""}`}
                                        icon={<Circle20Regular fontSize={28} />}
                                        onClick={() => setOpenPopoverIdx(message.id)}
                                      />
                                    </Tooltip>
                                  )}
                                  {message.status == "Closed" && (
                                    <Tooltip
                                      withArrow
                                      positioning={"before"}
                                      content={
                                        <div
                                          style={{
                                            padding: "6px 8px",
                                            maxWidth: "320px",
                                          }}
                                        >
                                          <div
                                            style={{
                                              display: "flex",
                                              alignItems: "center",
                                              marginBottom: "4px",
                                            }}
                                          >
                                            <span>
                                              SOS request closed by{" "}
                                              <strong>
                                                {message.closed_by_user_name}
                                              </strong>{" "}
                                              on{" "}
                                              <strong>
                                                {message.closed_at}
                                              </strong>
                                            </span>
                                          </div>
                                        </div>
                                      }
                                      relationship="label"
                                    >
                                       <ToolbarButton icon={<CheckmarkCircle24Filled /> }
                                       aria-label={`Closed by ${message.closed_by_user_name} on ${message.closed_at}`}
                                        
                                          
                                          style={{ color: "#4f4eb8" }}
                                        />
                                      
                                    </Tooltip>
                                  )}
                                  {openPopoverIdx === message.id && (
                                    <Dialog
                                      open={true}
                                      onOpenChange={(_, d) => {
                                        if (!d.open) setOpenPopoverIdx(null);
                                      }}
                                    >
                                      <DialogSurface>
                                        <DialogBody>
                                          <DialogTitle>
                                            {t("closeSOSRequest")}
                                          </DialogTitle>
                                          <DialogContent>
                                            <p>
                                              {t(
                                                "youAreAboutToCloseThisSOSRequest",
                                              )}{" "}
                                              <b>{message.UserName}</b> (
                                              {formatInitiatedOn(
                                                message.Real_requested_date ||
                                                  message.requested_date,
                                                true,
                                                true,
                                                false,
                                              )}
                                              ).
                                            </p>
                                            <p
                                              style={{
                                                backgroundColor:
                                                  tokens.colorNeutralBackground3,
                                                padding: "10px 14px",
                                                margin: "8px 0",
                                                borderRadius: "8px",
                                                fontSize: "14px",
                                                lineHeight: "1.4",
                                                color:
                                                  tokens.colorNeutralForeground1,
                                                border:
                                                  "1px solid " + tokens.colorNeutralStroke1 /* subtle border */,
                                                maxWidth: "100%",
                                                wordWrap: "break-word",
                                              }}
                                            >
                                              <b>{t("message")}:</b>{" "}
                                              {message.comments || "-"}
                                            </p>
                                            <p>
                                              {t(
                                                "thisWillNotifyTheUserThatYouClosedTheirRequestDoYouWantToProceed",
                                              )}
                                            </p>
                                          </DialogContent>
                                          {/* Actions */}
                                          <DialogActions>
                                            <DialogTrigger
                                              disableButtonEnhancement
                                            >
                                              <Button
                                                appearance="secondary"
                                                onClick={() =>
                                                  setOpenPopoverIdx(null)
                                                }
                                              >
                                                {t("no")}
                                              </Button>
                                            </DialogTrigger>
                                            <Button
                                              appearance="primary"
                                              disabled={isLoading}
                                              icon={
                                                isLoading ? (
                                                  <Spinner size="tiny" />
                                                ) : undefined
                                              }
                                              style={{ marginLeft: "8px" }}
                                              onClick={() => {
                                                if (isLoading) return;
                                                setIsLoading(true);
                                                closeassistancestatus(
                                                  props.userId,
                                                  message.id,
                                                  message.user_id,
                                                  message.comments,
                                                  message.user_aadobject_id,
                                                  message.UserName,
                                                  props.UserTeamData[0]
                                                    .serviceUrl,
                                                  props.UserTeamData[0]
                                                    .tenant_id,
                                                  props?.userName,
                                                );
                                              }}
                                            >
                                              {isLoading
                                                ? t("loading") || "Loading..."
                                                : t("yes")}
                                            </Button>
                                          </DialogActions>
                                        </DialogBody>
                                      </DialogSurface>
                                    </Dialog>
                                  )}
                                </>
                              ) : (
                                // Read-only Close column for non-admin users - show status only
                                <>
                                  {message.status === "Closed" ? (
                                    <Tooltip
                                      withArrow
                                      positioning={"before"}
                                      content={
                                        <div
                                          style={{
                                            padding: "6px 8px",
                                            maxWidth: "320px",
                                          }}
                                        >
                                          <div
                                            style={{
                                              display: "flex",
                                              alignItems: "center",
                                              marginBottom: "4px",
                                            }}
                                          >
                                            <span>
                                              SOS request closed by{" "}
                                              <strong>
                                                {message.closed_by_user_name ||
                                                  t("unknown")}
                                              </strong>{" "}
                                              on{" "}
                                              <strong>
                                                {message.closed_at || "-"}
                                              </strong>
                                            </span>
                                          </div>
                                        </div>
                                      }
                                      relationship="label"
                                    >
                                      <CheckmarkCircle24Filled
                                        fontSize={28}
                                        style={{ color: "#4f4eb8" }}
                                      ></CheckmarkCircle24Filled>
                                    </Tooltip>
                                  ) : (
                                    <Button
                                      className="incopybtn"
                                      appearance="subtle"
                                      aria-label={`${t("close") || "Close"} unavailable for ${message.UserName || ""}`}
                                      icon={
                                        <Circle20Regular
                                          fontSize={28}
                                          style={{ color: "#999" }}
                                        ></Circle20Regular>
                                      }
                                      disabled={true}
                                    ></Button>
                                  )}
                                </>
                              )}
                            </TableCell>
                          )}
                          {showHistoryCol && (
                            <TableCell
                              style={getStickyCellStyle(historyRightPx)}
                            >
                              <ToolbarButton
                                title={t("history")}
                                className="audio-call-button"
                                icon={<History20Filled />}
                                aria-label={`${t("history") || "History"} ${message.UserName || ""}`}
                                onClick={(e) => handleHistoryClick(message, e)}
                              />
                            </TableCell>
                          )}
                        </TableRow>
                        );
                      })
                      )}
                    </TableBody>
                  </Table>
                  {hasMoreRows && (
                    <div
                      ref={loadMoreSentinelRef}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 8,
                        padding: "10px 12px",
                        fontSize: 13,
                        color: tokens.colorNeutralForeground2,
                      }}
                    >
                      <Spinner size="tiny" />
                      <span>{`${t("loading") || "Loading"} (${visibleRows.length} / ${totalRecords})`}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
        <ToastContainer
          position="top-center"
          className="position-fixed top-0 start-50 translate-middle-x p-3"
          style={{ zIndex: 9999 }} // make sure it stays above everything
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <Toast
            onClose={() => setShowSOSClosedSuccessSentNotification(false)}
            show={showSOSClosedSuccessSentNotification}
            delay={2000}
            autohide
            className="bg-white text-dark shadow"
            style={{ opacity: "1 !important;" }}
          >
            <Toast.Body>
              <span
                className="text-success fw-bold"
                aria-hidden="true"
              >
                ✅ Success:
              </span>{" "}
              <span className="visually-hidden">Success:</span> SOS
              request closed successfully!
            </Toast.Body>
          </Toast>
        </ToastContainer>{" "}
        <ErrorDialogComponent />
        <Dialog
          open={bulkCloseDialogOpen}
          onOpenChange={(_, data) => {
            if (!bulkCloseLoading) setBulkCloseDialogOpen(data.open);
          }}
        >
          <DialogSurface>
            <DialogBody>
              <DialogTitle>
                {t("closeSOSRequests") || "Close SOS Requests?"}
              </DialogTitle>
              <DialogContent>
                {(() => {
                  const closeSelectedTemplate =
                    t("youAreAboutToCloseSelectedSOSRequests") ||
                    "You are about to close {count} selected SOS requests.";
                  const [beforeCount, afterCount = ""] =
                    closeSelectedTemplate.split("{count}");
                  return (
                    <p style={{ margin: "0 0 12px" }}>
                      {beforeCount}
                      <b>{selectedSosCount}</b>
                      {afterCount}
                    </p>
                  );
                })()}
                <p style={{ margin: 0 }}>
                  {t(
                    "thisWillNotifyEachRespectiveUserThatTheirSOSRequestHasBeenClosed",
                  ) ||
                    "This will notify each respective user that their SOS request has been closed."}
                </p>
                <p style={{ margin: 0 }}>
                  {t("doYouWantToProceed") || "Do you want to proceed?"}
                </p>
              </DialogContent>
              <DialogActions>
                <Button
                  appearance="secondary"
                  disabled={bulkCloseLoading}
                  onClick={() => setBulkCloseDialogOpen(false)}
                >
                  {t("no")}
                </Button>
                <Button
                  appearance="primary"
                  style={{ marginLeft: "8px" }}
                  disabled={bulkCloseLoading || selectedSosCount === 0}
                  icon={
                    bulkCloseLoading ? (
                      <Spinner size="tiny" />
                    ) : undefined
                  }
                  onClick={() => {
                    closeSelectedSosRequests();
                  }}
                >
                  {bulkCloseLoading
                    ? t("loading") || "Loading..."
                    : t("yes")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
        <Dialog
          open={OpenHistory}
          onOpenChange={(e, data) => {
            setOpenHistory(data.open);
            if (!data.open) {
              historyRequestSeqRef.current++;
              setHistoryLoading(false);
            }
          }}
        >
          <DialogSurface
            style={{
              width: "800px",
              minWidth: "400px",
              maxWidth: "92vw",
              maxHeight: "90vh",
              paddingTop: "12px",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                marginBottom: 20,
                flexShrink: 0,
              }}
            >
              <DialogTitle style={{ margin: 0 }}>
                {t("sosHistoryDialogTitle")} - {historyuseritem?.UserName || ""}
              </DialogTitle>
              <Button
                appearance="subtle"
                icon={<Dismiss20Regular />}
                className="dialog-close-x"
                aria-label={t("close")}
                onClick={() => {
                  historyRequestSeqRef.current++;
                  setHistoryLoading(false);
                  setOpenHistory(false);
                }}
              />
            </div>

            <div
              style={{
                maxHeight: "calc(90vh - 180px)",
                overflowY: "auto",
                marginBottom: 19,
              }}
            >
              {historyLoading ? (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    minHeight: "200px",
                    padding: 16,
                  }}
                >
                  <Spinner size="medium" label={t("loading")} />
                </div>
              ) : historyError ? (
                <div
                  style={{ padding: 16, color: "#b10e1c", fontSize: "14px" }}
                >
                  {historyError}
                </div>
              ) : (
                <div style={{ padding: 8 }}>
                  {(historyLogEvents.length > 0
                    ? historyLogEvents
                    : historyEvents
                  ).length === 0 ? (
                    <div
                      style={{ padding: 8, color: tokens.colorNeutralForeground2, fontSize: "14px" }}
                    >
                      {t("noHistoryAvailable")}
                    </div>
                  ) : (
                    (historyLogEvents.length > 0
                      ? historyLogEvents
                      : historyEvents
                    ).map((ev, idx) => {
                      const dateText = formatHistoryDate(
                        ev.dateLike,
                        !!ev.asUtc,
                        !!ev.displayAsStoredTime,
                      );
                      return (
                        <div
                          key={`${ev.sortKey}_${idx}`}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "auto 1fr",
                            columnGap: 38,
                            padding: "6px 8px",
                            borderBottom: "1px solid #eee",
                            fontSize: "14px",
                            color: tokens.colorNeutralForeground1,
                            alignItems: "start",
                          }}
                        >
                          <div style={{ color: tokens.colorNeutralForeground2, whiteSpace: "nowrap" }}>
                            {dateText} {ev.time}
                          </div>
                          <div
                            style={{
                              whiteSpace: "normal",
                              wordBreak: "break-word",
                            }}
                          >
                            {ev.sentence}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <div style={{ flexShrink: 0, marginTop: "auto" }}>
              <DialogActions>
                <Button
                  appearance="secondary"
                  onClick={() => {
                    historyRequestSeqRef.current++;
                    setHistoryLoading(false);
                    setOpenHistory(false);
                  }}
                >
                  {t("close")}
                </Button>
              </DialogActions>
            </div>
          </DialogSurface>
        </Dialog>
      </FluentProvider>
    </>
  );
};

export default NeedAssistanceGrid;
