import * as React from "react";
import { memo } from "react";
import { useTranslation } from "./utils/translations";
import { useIsSubscriptionOrTrialExpired } from "./hooks/useIsSubscriptionOrTrialExpired";
import {
  FolderRegular,
  EditRegular,
  OpenRegular,
  DocumentRegular,
  PeopleRegular,
  DocumentPdfRegular,
  VideoRegular,
  PersonCall20Regular,
  Chat20Regular,
  Chat20Filled,
  ChatOff20Regular,
  Call20Regular,
  Call20Filled,
  Video20Regular,
  Video20Filled,
  Info16Regular,
  Info16Filled,
  CheckmarkCircleRegular,
  ErrorCircleRegular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  ChevronDoubleLeft20Regular,
  ChevronDoubleRight20Regular,
  ColumnEdit20Regular,
  MoreHorizontal20Regular,
  MoreHorizontal20Filled,
  Send20Regular,
  Dismiss20Regular,
} from "@fluentui/react-icons";
import { formatedDate } from "./utility/utility";
import {
  tokens,
  PresenceBadgeStatus,
  Avatar,
  DataGrid,
  DataGridBody,
  DataGridCell,
  DataGridHeader,
  DataGridHeaderCell,
  DataGridRow,
  TableCellLayout,
  TableColumnDefinition,
  createTableColumn,
  Menu,
  MenuList,
  MenuPopover,
  MenuTrigger,
  MenuItem,
  ToolbarButton,
  Tooltip,
  Switch,
  Button,
  Dropdown,
  Option,
  makeStyles,
  FluentProvider,
  Checkbox,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogTrigger,
  Popover,
  PopoverTrigger,
  PopoverSurface,
} from "@fluentui/react-components";
import { useTeamsFluentTheme } from "./theme/teamsFluentTheme";
import {
  updateSafetyCheckStatus,
  sendSafetyCheckMessage,
} from "./service/botService";
import { tabConfig, incTypeIdObj } from "./tabConfig";
import { useErrorHandler } from "./hooks/useErrorHandler";
import {
  Navbar,
  Table,
  Nav,
  Form,
  OverlayTrigger,
  Modal,
} from "react-bootstrap";
import { useState, useMemo, useCallback } from "react";
type FileCell = {
  label: string;
  icon: any;
};

type LastUpdatedCell = {
  label: string;
  timestamp: number;
};

type LastUpdateCell = {
  label: string;
  icon: any;
};

type AuthorCell = {
  label: string;
  status: PresenceBadgeStatus;
};

type Item = {
  adminName: any;
  isMarkedByAdmin: boolean;
  respId: any;

  isSafe: any;
  SafetyCheckVisitorsQuestion3Response: JSX.Element;
  comment?: string | null;
  userId: any;
  timestamp: any;
  responseVia: any;
  file: FileCell;
  author: AuthorCell;
  lastUpdated: LastUpdatedCell;
  lastUpdate: LastUpdateCell;
  userName: any;
  // Optional location/org fields for additional columns
  country?: string;
  city?: string;
  // state?: string; // removed as per new requirements
  department?: string;
};

const COMMENT_READ_STORAGE_KEY = "areyousafe_comment_read";

function getCommentReadStorageKey(
  incId: any,
  userId: any,
  comment: string,
): string {
  return `${incId ?? ""}|${userId ?? ""}|${comment}`;
}

function isCommentReadInStorage(
  incId: any,
  userId: any,
  comment: string,
): boolean {
  try {
    const raw = localStorage.getItem(COMMENT_READ_STORAGE_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, boolean>;
    return !!map[getCommentReadStorageKey(incId, userId, comment)];
  } catch {
    return false;
  }
}

function markCommentReadInStorage(
  incId: any,
  userId: any,
  comment: string,
): void {
  try {
    const raw = localStorage.getItem(COMMENT_READ_STORAGE_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, boolean>;
    map[getCommentReadStorageKey(incId, userId, comment)] = true;
    localStorage.setItem(COMMENT_READ_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore localStorage errors
  }
}

function formatResponseCommentTimestamp(
  timestamp: any,
  responseVia: any,
): string {
  if (!timestamp) return "";
  return formatedDate(
    "mmm dd, yyyy hh:mm tt",
    responseVia === "SMS" ||
      responseVia === "whatsapp" ||
      responseVia === "Email"
      ? new Date(timestamp + "Z")
      : timestamp,
    true,
  );
}

const ResponseCommentIcon: React.FC<{
  comment?: string | null;
  timestamp?: any;
  responseVia?: any;
  incId?: any;
  userId?: any;
  userName?: string;
}> = ({ comment, timestamp, responseVia, incId, userId, userName }) => {
  const { t } = useTranslation();
  const commentText = String(comment || "").trim();
  const hasComment = commentText.length > 0;
  const [isRead, setIsRead] = useState(() =>
    hasComment ? isCommentReadInStorage(incId, userId, commentText) : true,
  );
  const [open, setOpen] = useState(false);

  React.useEffect(() => {
    if (hasComment) {
      setIsRead(isCommentReadInStorage(incId, userId, commentText));
    } else {
      setIsRead(true);
    }
  }, [hasComment, incId, userId, commentText]);

  const noCommentLabel = t("noCommentAdded") || "No comment added";
  const formattedTime = formatResponseCommentTimestamp(timestamp, responseVia);

  if (!hasComment) {
    return (
      <Tooltip
        content={noCommentLabel}
        positioning="below"
        withArrow
        relationship="label"
      >
        <span className="response-comment-icon-wrap">
          <span
            className="response-comment-icon response-comment-icon--empty"
            aria-label={`${userName || ""}: ${noCommentLabel}`}
          >
            <ChatOff20Regular />
          </span>
        </span>
      </Tooltip>
    );
  }

  return (
    <span className="response-comment-icon-wrap">
      <Popover
        open={open}
        onOpenChange={(_, data) => {
          const nextOpen = Boolean(data.open);
          setOpen(nextOpen);
          if (nextOpen && !isRead) {
            markCommentReadInStorage(incId, userId, commentText);
            setIsRead(true);
          }
        }}
        positioning="below-start"
      >
        <PopoverTrigger disableButtonEnhancement>
          <button
            type="button"
            className={`response-comment-icon ${
              isRead
                ? "response-comment-icon--read"
                : "response-comment-icon--unread"
            }`}
            aria-label={`${t("comment") || "Comment"}: ${userName || ""}`}
          >
            {isRead ? <Chat20Regular /> : <Chat20Filled />}
          </button>
        </PopoverTrigger>
        <PopoverSurface
          className="response-comment-popover"
          onClick={(e) => e.stopPropagation()}
        >
          {formattedTime ? (
            <div className="response-comment-popover__time">{formattedTime}</div>
          ) : null}
          <div className="response-comment-popover__text">{commentText}</div>
        </PopoverSurface>
      </Popover>
      {!isRead && (
        <span className="response-comment-icon__badge" aria-hidden="true">
          1
        </span>
      )}
    </span>
  );
};

const columnSizingOptions: Record<
  string,
  {
    minWidth?: number;
    defaultWidth?: number;
    maxWidth?: number;
    padding?: number;
  }
> = {
  // padding: 0 so Fluent autoFit width math matches visible cell widths
  select: { minWidth: 48, defaultWidth: 48, maxWidth: 48, padding: 0 },
  username: {
    minWidth: 220,
    defaultWidth: 280,
    // Allow name column to grow; CSS flex handles leftover dialog width
    padding: 0,
  },
  safetimeresponse: {
    defaultWidth: 180,
    minWidth: 160,
    maxWidth: 180,
    padding: 0,
  },
  // Wide enough for switch + send + three-dot menu (no clipping)
  Icons: {
    defaultWidth: 220,
    minWidth: 220,
    maxWidth: 220,
    padding: 0,
  },
  country: {
    defaultWidth: 130,
    minWidth: 130,
    maxWidth: 130,
    padding: 0,
  },
  city: {
    defaultWidth: 130,
    minWidth: 130,
    maxWidth: 130,
    padding: 0,
  },
  department: {
    defaultWidth: 180,
    minWidth: 180,
    maxWidth: 180,
    padding: 0,
  },
};

export const DataGridData = memo((props: any) => {
  const userTheme = useTeamsFluentTheme();
  const {
    items,
    cardType,
    incId,
    incType,
    teamId,
    UserPhoneData,
    UserTeamData,
    openDeepLink,
    userResponseObj,
    botUserInfo,
    userId,
    setState,
    MembersData,
    filterFieldProp,
    filterValuesProp,
    filterCountryValuesProp,
    filterCityValuesProp,
    filterDepartmentValuesProp,
    onFilterChange,
    searchTextProp,
    columnVisibilityProp,
    onColumnVisibilityChange,
    resendContext,
  } = props;
  const isOccurrenceReadOnly = !!userResponseObj?.isOccurrenceReadOnly;
  const isSubscriptionOrTrialExpired = useIsSubscriptionOrTrialExpired();
  const refMap = React.useRef<Record<string, HTMLElement | null>>({});
  const teaminfo = useMemo(
    () => UserTeamData?.find((team: any) => team?.teamId === teamId),
    [UserTeamData, teamId],
  );
  const { t } = useTranslation();

  const errorHandler = useErrorHandler({
    teamId,
    userName: botUserInfo?.user_name,
    userAadObjId: botUserInfo?.user_aadobject_id,
  });
  const showError = errorHandler.showError;
  const [userResponse, setUserResponse] = useState(userResponseObj);
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  const isColumnVisibilityControlled =
    typeof columnVisibilityProp !== "undefined";
  const defaultColumnVisibility: Record<string, boolean> = {
    username: true,
    safetimeresponse: false,
    Icons: true,
    city: true,
    country: true,
    department: true,
    resend: true,
    markAsSafe: true,
    chat: true,
    audioCall: true,
    videoCall: true,
    call: false,
  };
  const [internalColumnVisibility, setInternalColumnVisibility] = useState<
    Record<string, boolean>
  >(defaultColumnVisibility);
  const columnVisibility = isColumnVisibilityControlled
    ? (columnVisibilityProp ?? defaultColumnVisibility)
    : internalColumnVisibility;
  const setColumnVisibility =
    isColumnVisibilityControlled && onColumnVisibilityChange
      ? (
          next:
            | Record<string, boolean>
            | ((prev: Record<string, boolean>) => Record<string, boolean>),
        ) => {
          const nextVal =
            typeof next === "function" ? next(columnVisibility) : next;
          console.log(" hello ");
          onColumnVisibilityChange(nextVal);
          console;
        }
      : setInternalColumnVisibility;

  const [isColumnChooserOpen, setIsColumnChooserOpen] = useState(false);
  const handleOpenColumnChooser = useCallback(
    () => setIsColumnChooserOpen(true),
    [],
  );

  const [countryFilter, setCountryFilter] = useState<string | undefined>(
    undefined,
  );
  const [cityFilter, setCityFilter] = useState<string | undefined>(undefined);
  const [stateFilter, setStateFilter] = useState<string | undefined>(undefined);
  const [departmentFilter, setDepartmentFilter] = useState<string | undefined>(
    undefined,
  );
  const [countryValue, setCountryValue] = useState<string>("");
  const [cityValue, setCityValue] = useState<string>("");
  const [stateValue, setStateValue] = useState<string>("");
  const [departmentValue, setDepartmentValue] = useState<string>("");
  const [searchText, setSearchTextState] = useState<string>(
    searchTextProp ?? "",
  );
  React.useEffect(() => {
    if (typeof searchTextProp !== "undefined")
      setSearchTextState(searchTextProp);
  }, [searchTextProp]);

  const [filterField, setFilterFieldState] = useState<
    "Country" | "Department" | "City" | ""
  >(filterFieldProp ?? "");
  const [filterValues, setFilterValuesState] = useState<string[]>(
    filterValuesProp ?? [],
  );

  React.useEffect(() => {
    if (typeof filterFieldProp !== "undefined")
      setFilterFieldState(filterFieldProp);
  }, [filterFieldProp]);
  React.useEffect(() => {
    if (typeof filterValuesProp !== "undefined")
      setFilterValuesState(filterValuesProp);
  }, [filterValuesProp]);

  const isNotResponded =
    cardType === "Not Responded" ||
    (cardType && cardType.toLowerCase().indexOf("not responded") > -1);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(
    new Set(),
  );
  const [showResendConfirm, setShowResendConfirm] = useState(false);
  const [resendTargetCount, setResendTargetCount] = useState(1);
  const [resendTargetUsers, setResendTargetUsers] = useState<any[]>([]);
  const gridFocusEntryRef = React.useRef<HTMLDivElement | null>(null);
  const gridA11yHelpIdRef = React.useRef(
    `not-responded-grid-help-${Math.random().toString(36).slice(2, 10)}`,
  );

  const handleResendClick = useCallback(
    (targetUsers: any[]) => {
      if (!resendContext || !incId || !teamId) return;
      setResendTargetCount(targetUsers.length);
      setResendTargetUsers(targetUsers);
      setShowResendConfirm(true);
    },
    [resendContext, incId, teamId],
  );

  const handleResendConfirm = useCallback(() => {
    if (!resendContext?.createdByObject || !incId || !teamId) {
      setShowResendConfirm(false);
      return;
    }
    sendSafetyCheckMessage(
      String(incId),
      teamId,
      resendContext.createdByObject,
      () => {},
      "",
      true,
      undefined,
    );
    setShowResendConfirm(false);
    setResendTargetUsers([]);
    setSelectedUserIds(new Set());
  }, [resendContext, incId, teamId]);

  const setFilterField = (val: any) => {
    if (onFilterChange) onFilterChange(val, filterValues);
    setFilterFieldState(val);
  };
  const setFilterValues = (vals: string[] | ((prev: string[]) => string[])) => {
    const nextVals =
      typeof vals === "function" ? (vals as any)(filterValues) : vals;
    if (onFilterChange) onFilterChange(filterField, nextVals);
    setFilterValuesState(nextVals);
  };

  // Unique filter lists
  const uniqueCountries = useMemo(() => {
    const set = new Set<string>();
    items?.forEach((it: any) => {
      if (it?.country) set.add(String(it.country));
      if (!it?.country && it?.COUNTRY) set.add(String(it.COUNTRY));
    });
    return Array.from(set).sort();
  }, [items]);

  const uniqueCities = useMemo(() => {
    const set = new Set<string>();
    items?.forEach((it: any) => {
      if (it?.city) set.add(String(it.city));
      if (!it?.city && it?.CITY) set.add(String(it.CITY));
    });
    return Array.from(set).sort();
  }, [items]);

  // removed states list per new filter UX

  const uniqueDepartments = useMemo(() => {
    const set = new Set<string>();
    items?.forEach((it: any) => {
      if (it?.department) set.add(String(it.department));
      if (!it?.department && it?.DEPARTMENT) set.add(String(it.DEPARTMENT));
    });
    return Array.from(set).sort();
  }, [items]);

  const filterCountryValues = filterCountryValuesProp ?? [];
  const filterCityValues = filterCityValuesProp ?? [];
  const filterDepartmentValues = filterDepartmentValuesProp ?? [];
  const useMultiDimensionFilter =
    filterCountryValues.length > 0 ||
    filterCityValues.length > 0 ||
    filterDepartmentValues.length > 0;

  const filteredItems = useMemo(() => {
    const normalize = (val: any) => (val == null ? undefined : String(val));
    return (items || []).filter((it: any) => {
      const country = normalize(it.country ?? it.COUNTRY);
      const city = normalize(it.city ?? it.CITY);
      const department = normalize(it.department ?? it.DEPARTMENT);
      const name = normalize(it.userName);

      if (countryFilter && country !== countryFilter) return false;
      if (cityFilter && city !== cityFilter) return false;
      if (departmentFilter && department !== departmentFilter) return false;

      if (useMultiDimensionFilter) {
        if (
          filterCountryValues.length > 0 &&
          (!country || !filterCountryValues.includes(country))
        )
          return false;
        if (
          filterCityValues.length > 0 &&
          (!city || !filterCityValues.includes(city))
        )
          return false;
        if (
          filterDepartmentValues.length > 0 &&
          (!department || !filterDepartmentValues.includes(department))
        )
          return false;
      } else {
        if (filterField === "Country" && filterValues.length > 0) {
          if (!country || !filterValues.includes(country)) return false;
        }
        if (filterField === "City" && filterValues.length > 0) {
          if (!city || !filterValues.includes(city)) return false;
        }
        if (filterField === "Department" && filterValues.length > 0) {
          if (!department || !filterValues.includes(department)) return false;
        }
      }
      if (
        searchText &&
        name &&
        !name.toLowerCase().includes(searchText.toLowerCase())
      )
        return false;
      return true;
    });
  }, [
    items,
    countryFilter,
    cityFilter,
    departmentFilter,
    filterField,
    filterValues,
    searchText,
    useMultiDimensionFilter,
    filterCountryValues,
    filterCityValues,
    filterDepartmentValues,
  ]);

  const gridStatusAnnouncement = useMemo(() => {
    const countLabel =
      filteredItems.length === 1 ? "1 user in results" : `${filteredItems.length} users in results`;
    if (!isNotResponded) return countLabel;
    const selectedCount = selectedUserIds.size;
    const selectedLabel =
      selectedCount === 1 ? "1 user selected" : `${selectedCount} users selected`;
    return `${countLabel}. ${selectedLabel}.`;
  }, [filteredItems.length, isNotResponded, selectedUserIds.size]);

  const toggleSelectAll = useCallback(() => {
    if (!isNotResponded || !filteredItems.length) return;
    setSelectedUserIds((prev) => {
      if (prev.size === filteredItems.length) return new Set();
      return new Set(filteredItems.map((it: any) => it.userId));
    });
  }, [isNotResponded, filteredItems]);

  const toggleSelectOne = useCallback((userId: string) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  }, []);

  // Calculate pagination (post-filter)
  const totalItems = filteredItems.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, endIndex);

  // Reset pagination when items change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [items]);

  // Reset pagination when filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [
    countryFilter,
    cityFilter,
    departmentFilter,
    filterField,
    filterValues,
    filterCountryValuesProp,
    filterCityValuesProp,
    filterDepartmentValuesProp,
  ]);

  // Memoize phone number lookup function
  const userphoneno = useCallback(
    (userid: any) => {
      const userPhone = UserPhoneData?.find(
        (user: any) => user.user_id === userid,
      );
      console.log({ MembersData });
      return userPhone
        ? teaminfo?.PHONE_FIELD === "mobilePhone"
          ? userPhone?.mobilePhone || ""
          : teaminfo?.PHONE_FIELD === "businessPhones"
            ? userPhone?.businessPhones?.[0] || ""
            : userPhone?.businessPhones?.[0] || ""
        : "";
    },
    [UserPhoneData, teaminfo],
  );
  const onSwitchClick = useCallback(
    (e: any, respId: any, incType: any, isSafeParam: any) => {
      const isSafe = Boolean(isSafeParam);
      const respTimestamp = formatedDate("yyyy-MM-dd hh:mm:ss", null, true);

      const userObj = items.find((usr: any) => usr.respId == respId);
      if (userObj) {
        userObj.isSafe = isSafe;
        userObj.response = isSafe;
        userObj.responseValue = isSafe ? 1 : 0;
        setUserResponse([...userResponseObj]);
      }
      const adminName = botUserInfo?.user_name || "";

      // Update the status boxes right away (optimistic); undo if the server call fails.
      const applyToCounts = (markSafe: boolean) =>
        setState((prevData: any) =>
          prevData.map((item: any) =>
            item.incId === incId
              ? {
                  ...item,
                  notRespondedCount: markSafe
                    ? item.notRespondedCount - 1
                    : item.notRespondedCount + 1,
                  responses: item.responses.map((resp: any, idx: any) =>
                    idx === 0
                      ? {
                          ...resp,
                          responseCount: markSafe
                            ? resp.responseCount + 1
                            : resp.responseCount - 1,
                          users: markSafe
                            ? [...resp.users, userObj] // add user
                            : resp.users.filter(
                                (u: any) => u.id !== userObj.id,
                              ), // remove user
                        }
                      : resp,
                  ),
                }
              : item,
          ),
        );
      applyToCounts(isSafe);

      updateSafetyCheckStatus(
        respId,
        incType === "recurringIncident",
        isSafe,
        userId,
        respTimestamp,
        adminName,
        userObj.userId,
        userObj.userName,
        incType,
      )
        .catch((err) => {
          console.log(err);
          // roll back the toggle and the counts
          if (userObj) {
            userObj.isSafe = !isSafe;
            userObj.response = !isSafe;
            userObj.responseValue = !isSafe ? 1 : 0;
            setUserResponse([...userResponseObj]);
          }
          applyToCounts(!isSafe);
          if (errorHandler?.showError) {
            errorHandler.showError(
              err,
              "Error",
              "Error updating safety check status",
            );
          }
        });
    },
    [
      items,
      incType,
      userId,
      botUserInfo,
      setState,
      incId,
      showError,
      userResponseObj,
    ],
  );

  const showResendColumn = isNotResponded && columnVisibility.resend !== false;
  const showMarkAsSafeInIcons = columnVisibility.markAsSafe !== false;
  const actionsDisabled = isOccurrenceReadOnly;
  const resendDisabled = isOccurrenceReadOnly || isSubscriptionOrTrialExpired;
  const resendDisabledTooltip =
    t("renewalBannerExpired") || t("trialBannerExpired");
  const showChatInIcons = columnVisibility.chat !== false;
  const showAudioCallInIcons = columnVisibility.audioCall !== false;
  const showVideoCallInIcons = columnVisibility.videoCall !== false;
  const showCallInIcons = columnVisibility.call !== false;
  const showChatMenu =
    showChatInIcons ||
    showAudioCallInIcons ||
    showVideoCallInIcons ||
    showCallInIcons;

  const getColumnHeaderLabel = useCallback(
    (columnId: string) => {
      switch (columnId) {
        case "select":
          return t("selectAll") || "Select all";
        case "username":
          return t("name") || "Name";
        case "safetimeresponse":
          return t("responsedatetime") || "Response date and time";
        case "city":
          return t("city") || "City";
        case "country":
          return t("country") || "Country";
        case "department":
          return t("department") || "Department";
        case "Icons":
          return t("icons") || "Actions";
        default:
          return String(columnId);
      }
    },
    [t],
  );

  const getCellAriaLabel = useCallback(
    (item: any, columnId: string) => {
      const header = getColumnHeaderLabel(columnId);
      switch (columnId) {
        case "select":
          return `${header}: ${item?.userName || ""}`;
        case "username":
          return `${header}: ${item?.userName || ""}`;
        case "safetimeresponse":
          return `${header}: ${item?.timestamp || ""}`;
        case "city":
          return `${header}: ${item?.city ?? item?.CITY ?? ""}`;
        case "country":
          return `${header}: ${item?.country ?? item?.COUNTRY ?? ""}`;
        case "department":
          return `${header}: ${item?.department ?? item?.DEPARTMENT ?? ""}`;
        case "Icons":
          return `${header}: ${item?.userName || ""}`;
        default:
          return header;
      }
    },
    [getColumnHeaderLabel],
  );

  const focusFirstGridElement = useCallback(() => {
    const gridRoot = gridFocusEntryRef.current;
    if (!gridRoot) return;
    const firstFocusable = gridRoot.querySelector(
      "[data-grid-focus-target='true'], button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
    ) as HTMLElement | null;
    firstFocusable?.focus();
  }, []);

  const columns: TableColumnDefinition<Item>[] = useMemo(
    () => [
      ...(isNotResponded
        ? [
            createTableColumn<Item>({
              columnId: "select",
              renderHeaderCell: () => (
                <Checkbox
                  checked={
                    selectedUserIds.size === filteredItems.length &&
                    filteredItems.length > 0
                  }
                  disabled={actionsDisabled}
                  onChange={toggleSelectAll}
                  aria-label={`${t("selectAll") || "Select all"} (${filteredItems.length})`}
                />
              ),
              renderCell: (item: any) => (
                <Checkbox
                  checked={selectedUserIds.has(item.userId)}
                  disabled={actionsDisabled}
                  onChange={() => {
                    if (actionsDisabled) return;
                    toggleSelectOne(item.userId);
                  }}
                  aria-label={`Select ${item.userName || "user"}`}
                />
              ),
            }),
          ]
        : []),
      createTableColumn<Item>({
        columnId: "username",
        compare: (a, b) => {
          return a.userName.localeCompare(b.userName);
        },
        renderHeaderCell: () => {
          return (
            <div style={{ fontSize: "13px", fontWeight: 600, color: tokens.colorNeutralForeground1 }} aria-label={t("name")}>
              {t("name")}
            </div>
          );
        },
        renderCell: (item: any) => {
          return (
            <TableCellLayout
              truncate
              media={
                <Avatar
                  aria-label={item.userName}
                  name={item.userName}
                  color="colorful"
                  size={40}
                  className="user-response-dialog__avatar"
                />
              }
            >
              <span className="user-response-dialog__name-cell">
                <span className="user-response-dialog__user-name" title={item.userName}>
                  {item.userName}
                </span>
                {tabConfig.displayStatusCode && item.msgStatus != null
                  ? "(" + item.msgStatus + ")"
                  : ""}
                {isNotResponded &&
                  (item.isMessageDelivered ? (
                    <Tooltip
                      content={
                        t("messageDelivered") || "Message delivered"
                      }
                      positioning="after"
                      withArrow
                      relationship="label"
                    >
                      <span className="user-response-dialog__delivery-icon user-response-dialog__delivery-icon--ok">
                        <CheckmarkCircleRegular />
                      </span>
                    </Tooltip>
                  ) : (
                    <Tooltip
                      content={
                        t("messageDeliveryFailed") ||
                        "Message delivery failed"
                      }
                      positioning="after"
                      withArrow
                      relationship="label"
                    >
                      <span className="user-response-dialog__delivery-icon user-response-dialog__delivery-icon--err">
                        <ErrorCircleRegular />
                      </span>
                    </Tooltip>
                  ))}
                {!isNotResponded && (
                  <ResponseCommentIcon
                    comment={item.comment}
                    timestamp={item.timestamp}
                    responseVia={item.responseVia}
                    incId={incId}
                    userId={item.userId}
                    userName={item.userName}
                  />
                )}
              </span>
            </TableCellLayout>
          );
        },
      }),

      ...(cardType != "Not Responded"
        ? [
            createTableColumn<Item>({
              columnId: "safetimeresponse",
              compare: (a, b) => {
                return a.timestamp.localeCompare(b.timestamp);
              },
              renderHeaderCell: (item: any) => {
                return (
                  <div style={{ fontSize: "13px", fontWeight: 600, color: tokens.colorNeutralForeground1 }} aria-label={t("responsedatetime")}>
                    {cardType != "Not Responded" ? t("responsedatetime") : ""}
                  </div>
                );
              },
              renderCell: (item) => {
                if (!item.timestamp) return null; // nothing to render

                const formatted = formatedDate(
                  "mmm dd, yyyy hh:mm tt",
                  item.responseVia === "SMS" ||
                    item.responseVia === "whatsapp" ||
                    item.responseVia === "Email"
                    ? new Date(item.timestamp + "Z")
                    : item.timestamp,
                  true,
                );

                const sourceLabel =
                  item.responseVia === "SMS"
                    ? "SMS"
                    : item.responseVia?.toLowerCase() === "whatsapp"
                      ? "Whatsapp"
                      : item.responseVia === "Email"
                        ? "Email"
                        : "Teams";

                return (
                  <TableCellLayout truncate>
                    <label
                      style={{
                        // fontWeight: "bold",
                        fontSize: "13.2px",
                        color: tokens.colorNeutralForeground1,
                      }}
                    >
                      {formatted} ({sourceLabel})
                    </label>
                  </TableCellLayout>
                );
              },
            }),
          ]
        : []),
      // CITY (moved before Country)
      createTableColumn<Item>({
        columnId: "city",
        compare: (a: any, b: any) => {
          const av = String(a.city ?? a.CITY ?? "").toLowerCase();
          const bv = String(b.city ?? b.CITY ?? "").toLowerCase();
          return av.localeCompare(bv);
        },
        renderHeaderCell: () => {
          return (
            <div style={{ fontSize: "13px", fontWeight: 600, color: tokens.colorNeutralForeground1 }} aria-label={t("city")}>
              {t("city")}
            </div>
          );
        },
        renderCell: (item: any) => {
          const value = item.city ?? item.CITY ?? "";
          return (
            <TableCellLayout truncate>
              <label
                style={{
                  // fontWeight: "bold",
                  fontSize: "13.2px",
                  color: tokens.colorNeutralForeground1,
                }}
              >
                {String(value)}
              </label>
            </TableCellLayout>
          );
        },
      }),
      // COUNTRY
      createTableColumn<Item>({
        columnId: "country",
        compare: (a: any, b: any) => {
          const av = String(a.country ?? a.COUNTRY ?? "").toLowerCase();
          const bv = String(b.country ?? b.COUNTRY ?? "").toLowerCase();
          return av.localeCompare(bv);
        },
        renderHeaderCell: () => {
          return (
            <div style={{ fontSize: "13px", fontWeight: 600, color: tokens.colorNeutralForeground1 }} aria-label={t("country")}>
              {t("country")}
            </div>
          );
        },
        renderCell: (item: any) => {
          const value = item.country ?? item.COUNTRY ?? "";
          return (
            <TableCellLayout truncate>
              <label
                style={{
                  // fontWeight: "bold",
                  fontSize: "13.2px",
                  color: tokens.colorNeutralForeground1,
                }}
              >
                {String(value)}
              </label>
            </TableCellLayout>
          );
        },
      }),

      // DEPARTMENT
      createTableColumn<Item>({
        columnId: "department",
        compare: (a: any, b: any) => {
          const av = String(a.department ?? a.DEPARTMENT ?? "").toLowerCase();
          const bv = String(b.department ?? b.DEPARTMENT ?? "").toLowerCase();
          return av.localeCompare(bv);
        },
        renderHeaderCell: () => {
          return (
            <div style={{ fontSize: "13px", fontWeight: 600, color: tokens.colorNeutralForeground1 }} aria-label={t("department")}>
              {t("department")}
            </div>
          );
        },
        renderCell: (item: any) => {
          const value = item.department ?? item.DEPARTMENT ?? "";
          return (
            <TableCellLayout truncate aria-label={t("department")}>
              <label
                style={{
                  // fontWeight: "bold",
                  fontSize: "13.2px",
                  color: tokens.colorNeutralForeground1,
                }}
              >
                {String(value)}
              </label>
            </TableCellLayout>
          );
        },
      }),

      // Icons column (Mark Safe, Chat dropdown; optionally column chooser when not controlled)
      createTableColumn<Item>({
        columnId: "Icons",
        renderHeaderCell: () => {
          const markAsSafeVisible =
            showMarkAsSafeInIcons &&
            (isNotResponded ||
              cardType.toLowerCase().indexOf("need assistance") > -1);
          const headerText = markAsSafeVisible
            ? `${t("markAsSafe") || "Mark as Safe"} / ${t("icons") || "Actions"}`
            : t("icons") || "Actions";
          if (isColumnVisibilityControlled)
            return (
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 600,
                  color: tokens.colorNeutralForeground1,
                  textAlign: "right",
                  width: "100%",
                  whiteSpace: "nowrap",
                }}
                aria-label={headerText}
              >
                {headerText}
              </div>
            );
          return (
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                width: "100%",
              }}
            >
              <Button
                className="mob audio-call-button"
                appearance="subtle"
                icon={<MoreHorizontal20Regular />}
                onClick={handleOpenColumnChooser}
                size="small"
              />
            </div>
          );
        },
        renderCell: (item) => {
          return (
            <TableCellLayout
              truncate={false}
              className="icons icons-column-cell user-response-dialog__row-actions"
              style={{ display: "flex", justifyContent: "end", gap: 8, alignItems: "center" }}
              aria-label={t("icons")}
            >
              {(cardType.toLowerCase().indexOf("not responded") > -1 ||
                cardType.toLowerCase().indexOf("need assistance") > -1) &&
                showMarkAsSafeInIcons && (
                  <Tooltip
                    content={
                      actionsDisabled
                        ? t("pastOccurrenceReadOnly") ||
                          "Actions unavailable for past occurrences"
                        : item?.isSafe
                          ? t("unmarkAsSafe")
                          : t("markAsSafe")
                    }
                    positioning="above"
                    relationship="label"
                  >
                    <span>
                      <Switch
                        aria-label={`${item?.isSafe ? t("unmarkAsSafe") : t("markAsSafe")}: ${item?.userName || ""}`}
                        className="switch"
                        checked={item.isSafe}
                        disabled={actionsDisabled}
                        onChange={(e, data) => {
                          if (actionsDisabled) return;
                          onSwitchClick(e, item.respId, incType, data?.checked);
                        }}
                      />
                    </span>
                  </Tooltip>
                )}
              {showResendColumn && resendContext && (
                <Tooltip
                  content={
                    resendDisabled && isSubscriptionOrTrialExpired
                      ? resendDisabledTooltip
                      : actionsDisabled
                        ? t("pastOccurrenceReadOnly") ||
                          "Actions unavailable for past occurrences"
                        : t("resendMessage") || "Resend"
                  }
                  positioning="above"
                  relationship="label"
                >
                  <span>
                    <Button
                      aria-label={`${t("resendMessage") || "Resend"}: ${item?.userName || ""}`}
                      appearance="subtle"
                      icon={<Send20Regular />}
                      size="small"
                      disabled={resendDisabled}
                      onClick={(e) => {
                        if (resendDisabled) return;
                        e.stopPropagation();
                        handleResendClick([item]);
                      }}
                    />
                  </span>
                </Tooltip>
              )}
              {showChatMenu && (
                <Menu>
                  <MenuTrigger>
                    <Tooltip
                      content={
                        actionsDisabled
                          ? t("pastOccurrenceReadOnly") ||
                            "Actions unavailable for past occurrences"
                          : t("contantoption")
                      }
                      positioning="above"
                      relationship="label"
                    >
                      <span>
                        <ToolbarButton
                          className="audio-call-button row-actions-more-button"
                          disabled={actionsDisabled}
                          icon={
                            <>
                              <span className="icon-default">
                                <MoreHorizontal20Regular />
                              </span>
                              <span className="icon-hover">
                                <MoreHorizontal20Filled />
                              </span>
                            </>
                          }
                          aria-label={`${t("contantoption") || "Contact options"}: ${item?.userName || ""}`}
                        />
                      </span>
                    </Tooltip>
                  </MenuTrigger>
                  <MenuPopover>
                    <MenuList>
                      {showChatInIcons && (
                        <MenuItem
                          icon={<Chat20Regular />}
                          disabled={actionsDisabled}
                          onClick={() =>
                            openDeepLink("chat", teamId, item.userId)
                          }
                        >
                          {t("startTeamsChat")}
                        </MenuItem>
                      )}
                      {showAudioCallInIcons && (
                        <MenuItem
                          icon={<Call20Regular />}
                          disabled={actionsDisabled}
                          onClick={() =>
                            openDeepLink("call", teamId, item.userId)
                          }
                        >
                          {t("startTeamsAudioCall")}
                        </MenuItem>
                      )}
                      {showVideoCallInIcons && (
                        <MenuItem
                          icon={<Video20Regular />}
                          disabled={actionsDisabled}
                          onClick={() =>
                            openDeepLink("video", teamId, item.userId)
                          }
                        >
                          {t("startTeamsVideoCall")}
                        </MenuItem>
                      )}
                      {showCallInIcons &&
                        UserPhoneData &&
                        UserPhoneData.length > 0 && (
                          <MenuItem
                            icon={<PersonCall20Regular />}
                            disabled={
                              actionsDisabled || !userphoneno(item.userId)
                            }
                            onClick={() => {
                              const phone = userphoneno(item.userId);
                              if (phone) window.location.href = `tel:${phone}`;
                            }}
                          >
                            {userphoneno(item.userId)
                              ? t("startPhoneCall")
                              : `${t("startPhoneCall")} (${t("notAvailable") || "No phone"})`}
                          </MenuItem>
                        )}
                    </MenuList>
                  </MenuPopover>
                </Menu>
              )}

              {cardType.toLowerCase().indexOf("safe") > -1 && (
                <Tooltip
                  content={
                    <span
                      style={{
                        display: "inline-block",
                        whiteSpace: "normal",
                        maxWidth: "350px",
                      }}
                    >
                      {item.userName} {t("adminMarkedSafeOn")}{" "}
                      {formatedDate(
                        "mmm dd, yyyy hh:mm tt",
                        item.timestamp,
                        true,
                      )}{" "}
                      {t("adminMarkedSafeBy")} {item.adminName}
                    </span>
                  }
                  positioning="after"
                  withArrow
                  relationship="label"
                >
                  <ToolbarButton
                    className="audio-call-button"
                    aria-label={`${t("adminMarkedSafe") || "Admin marked safe"}: ${item?.userName || ""}`}
                    style={
                      !item.isMarkedByAdmin
                        ? { visibility: "hidden", pointerEvents: "none" }
                        : undefined
                    }
                    icon={
                      <>
                        <span className="icon-default" aria-hidden="true">
                          <Info16Regular />
                        </span>
                        <span className="icon-hover" aria-hidden="true">
                          <Info16Filled />
                        </span>
                      </>
                    }
                  />
                </Tooltip>
              )}
            </TableCellLayout>
          );
        },
      }),
    ],
    [
      cardType,
      incId,
      incType,
      onSwitchClick,
      userphoneno,
      openDeepLink,
      teamId,
      t,
      handleOpenColumnChooser,
      isNotResponded,
      selectedUserIds,
      filteredItems,
      toggleSelectAll,
      toggleSelectOne,
      showResendColumn,
      resendContext,
      handleResendClick,
      showMarkAsSafeInIcons,
      actionsDisabled,
      showChatInIcons,
      showAudioCallInIcons,
      showVideoCallInIcons,
      showChatMenu,
      showCallInIcons,
      isColumnVisibilityControlled,
    ],
  );

  // Store all columns in a ref to maintain stable references
  const columnsRef = React.useRef<TableColumnDefinition<Item>[]>(columns);
  const columnsVersionRef = React.useRef<number>(0);

  // Update columns ref only when columns actually change (by comparing a hash)
  const currentColumnsHash = React.useRef<string>("");
  const selectionKey = Array.from(selectedUserIds).sort().join(",");
  const columnsHash =
    JSON.stringify(columns.map((c) => c.columnId)) +
    "|" +
    selectionKey +
    "|" +
    `${showResendColumn},${showMarkAsSafeInIcons},${showChatInIcons},${showAudioCallInIcons},${showVideoCallInIcons},${showCallInIcons}`;

  if (columnsHash !== currentColumnsHash.current) {
    columnsRef.current = columns;
    currentColumnsHash.current = columnsHash;
    columnsVersionRef.current += 1;
  }

  // Filter columns based on visibility - use ref to maintain stable reference
  // Only update when the actual filtered column IDs change, not just array reference
  const visibleColumnsRef = React.useRef<TableColumnDefinition<Item>[] | null>(
    null,
  );
  const lastColumnIdsRef = React.useRef<string>("");
  const lastVisibilityRef = React.useRef<Record<string, boolean>>({});
  const lastColumnsVersionRef = React.useRef<number>(-1);

  // Compute what the filtered columns should be using the stable columns ref
  const filteredColumns = columnsRef.current.filter((col) => {
    const colId = col.columnId;
    if (colId === "username" || colId === "select") return true;
    if (colId === "resend") return columnVisibility.resend !== false;
    if (colId === "Icons") return true;
    return columnVisibility[colId] !== false;
  });

  // Get the column IDs of filtered columns
  const filteredColumnIds = filteredColumns.map((c) => c.columnId).join(",");

  // Create a visibility key for comparison
  const visibilityKey = Object.keys(columnVisibility)
    .sort()
    .map((key) => `${key}:${columnVisibility[key]}`)
    .join(",");
  const lastVisibilityKeyRef = React.useRef<string>("");

  // Check if we need to update - only if filtered result actually changed
  const isFirstRender = visibleColumnsRef.current === null;
  const columnsVersionChanged =
    lastColumnsVersionRef.current !== columnsVersionRef.current;
  const visibilityKeyChanged = lastVisibilityKeyRef.current !== visibilityKey;
  const filteredIdsChanged = lastColumnIdsRef.current !== filteredColumnIds;

  // Only update if first render, columns version changed, visibility changed, or filtered column IDs changed
  if (
    isFirstRender ||
    columnsVersionChanged ||
    visibilityKeyChanged ||
    filteredIdsChanged
  ) {
    visibleColumnsRef.current = filteredColumns;
    lastColumnIdsRef.current = filteredColumnIds;
    lastVisibilityRef.current = columnVisibility;
    lastColumnsVersionRef.current = columnsVersionRef.current;
    lastVisibilityKeyRef.current = visibilityKey;
  }

  // Use the stable reference (always valid after first render check above)
  const visibleColumns = visibleColumnsRef.current!;

  // Pagination controls — left: page nav + per-page; right: range
  const PaginationControls = () => {
    const from = totalItems === 0 ? 0 : startIndex + 1;
    const to = Math.min(endIndex, totalItems);
    const pages = Math.max(1, totalPages);
    const rangeLabel = `${from} - ${to} of ${totalItems} ${
      t("users") || "users"
    }`;
    const usersPerPageLabel = t("usersPerPage") || "users per page";

    const goToPage = (page: number) => {
      const next = Math.min(pages, Math.max(1, page));
      setCurrentPage(next);
    };

    return (
      <div
        className="user-response-dialog__pagination"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "4px 12px",
          borderTop: "1px solid #E5E7EB",
          borderBottom: "none",
          boxShadow: "inset 0 -1px 0 #E5E7EB",
          backgroundColor: tokens.colorNeutralBackground1,
          position: "relative",
          zIndex: 2,
          flexShrink: 0,
          width: "100%",
          boxSizing: "border-box",
          gap: 12,
        }}
      >
        <div className="user-response-dialog__pagination-left">
          <div className="user-response-dialog__pagination-center">
            <button
              type="button"
              className="user-response-dialog__pager-btn"
              onClick={() => goToPage(1)}
              disabled={currentPage <= 1}
              aria-label={t("firstPage") || "First page"}
            >
              <ChevronDoubleLeft20Regular />
            </button>
            <button
              type="button"
              className="user-response-dialog__pager-btn"
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label={t("previous") || "Previous"}
            >
              <ChevronLeft20Regular />
            </button>
            <span className="user-response-dialog__pager-label">
              {t("page") || "Page"}
            </span>
            <input
              className="user-response-dialog__page-input"
              type="text"
              inputMode="numeric"
              value={String(currentPage)}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^\d]/g, "");
                if (!raw) return;
                const n = parseInt(raw, 10);
                if (!Number.isNaN(n)) goToPage(n);
              }}
              aria-label={t("page") || "Page"}
            />
            <span className="user-response-dialog__pager-label">
              {(t("ofTotalPages") || "of {total}").replace(
                "{total}",
                String(pages),
              )}
            </span>
            <button
              type="button"
              className="user-response-dialog__pager-btn"
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage >= pages}
              aria-label={t("next") || "Next"}
            >
              <ChevronRight20Regular />
            </button>
            <button
              type="button"
              className="user-response-dialog__pager-btn"
              onClick={() => goToPage(pages)}
              disabled={currentPage >= pages}
              aria-label={t("lastPage") || "Last page"}
            >
              <ChevronDoubleRight20Regular />
            </button>
          </div>

          <div className="user-response-dialog__pagination-per-page">
            <Dropdown
              value={String(itemsPerPage)}
              selectedOptions={[itemsPerPage.toString()]}
              onOptionSelect={(_, data) => {
                if (data.optionValue) {
                  setItemsPerPage(Number(data.optionValue));
                  setCurrentPage(1);
                }
              }}
              className="user-response-dialog__per-page-dropdown"
            >
              <Option value="10">10</Option>
              <Option value="25">25</Option>
              <Option value="50">50</Option>
              <Option value="100">100</Option>
              <Option value="200">200</Option>
            </Dropdown>
            <span className="user-response-dialog__pager-label">
              users per page
            </span>
          </div>
        </div>

        <div className="user-response-dialog__pagination-range">
          {rangeLabel}
        </div>
      </div>
    );
  };

  // Memoize handlers to prevent unnecessary re-renders
  const handleColumnChooserOpenChange = useCallback(
    (_: unknown, data: { open?: boolean }) => {
      setIsColumnChooserOpen(!!data.open);
    },
    [],
  );

  const handleCloseColumnChooser = useCallback(() => {
    setIsColumnChooserOpen(false);
  }, []);

  const handleColumnVisibilityChange = useCallback(
    (colId: string, checked: boolean) => {
      setColumnVisibility((prev) => ({
        ...prev,
        [colId]: checked,
      }));
    },
    [],
  );

  // Column chooser component - memoized to prevent re-creation on every render
  const columnChooserElement = useMemo(() => {
    const columnLabels: Record<string, string> = {
      username: t("name"),
      safetimeresponse: t("responsedatetime"),
      Icons: t("icons") || "Icons",
      city: t("city"),
      country: t("country"),
      department: t("department"),
    };

    // Filter columns based on cardType
    const availableColumns = Object.keys(columnLabels).filter((colId) => {
      if (colId === "safetimeresponse" && cardType === "Not Responded") {
        return false;
      }
      return true;
    });

    return (
      <Dialog
        open={isColumnChooserOpen}
        onOpenChange={handleColumnChooserOpenChange}
      >
        <DialogSurface style={{ maxWidth: "400px" }}>
          <DialogBody>
            <DialogTitle>{"Manage column view"}</DialogTitle>
            <DialogContent>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                  padding: "8px 0",
                }}
              >
                {availableColumns.map((colId) => {
                  const isNameColumn = colId === "username";
                  return (
                    <div
                      key={colId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                      }}
                    >
                      <Checkbox
                        checked={columnVisibility[colId] !== false}
                        disabled={isNameColumn}
                        onChange={(_, data) => {
                          if (!isNameColumn) {
                            handleColumnVisibilityChange(
                              colId,
                              data.checked as boolean,
                            );
                          }
                        }}
                        label={columnLabels[colId]}
                      />
                    </div>
                  );
                })}
              </div>
            </DialogContent>
            <DialogActions>
              <Button appearance="primary" onClick={handleCloseColumnChooser}>
                {t("close") || "Close"}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    );
  }, [
    isColumnChooserOpen,
    columnVisibility,
    cardType,
    t,
    handleColumnChooserOpenChange,
    handleCloseColumnChooser,
    handleColumnVisibilityChange,
  ]);

  return (
    <FluentProvider theme={userTheme}>
      <div
        className="user-response-dialog__grid-root"
        style={{
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          height: "auto",
          minHeight: 0,
        }}
      >
        <div
          id={gridA11yHelpIdRef.current}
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
          Use Tab to move through each grid header and cell. In actions column, use Tab to move between controls and Space to toggle switches.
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
          {gridStatusAnnouncement}
        </div>
        {isNotResponded && selectedUserIds.size > 1 && (
          <div
            className="not-responded-selected-bar"
            style={{
              display: "flex",
              alignItems: "center",
              padding: "6px 6px 6px 10px",
              borderRadius: 9999,
              backgroundColor: "#eef0fb",
              boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
              minHeight: 40,
              width: "100%",
            }}
          >
            <Tooltip
              content={t("clearSelection") || "Clear selection"}
              positioning="after"
              relationship="label"
            >
              <Button
                size="small"
                appearance="subtle"
                icon={<Dismiss20Regular />}
                onClick={() => setSelectedUserIds(new Set())}
                aria-label={t("clearSelection") || "Clear selection"}
                style={{ minWidth: 28, color: "#424242" }}
              />
            </Tooltip>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                marginLeft: 2,
              }}
            >
              {(() => {
                const selectedUsers = filteredItems.filter((it: any) =>
                  selectedUserIds.has(it.userId),
                );
                const maxAvatars = 5;
                const showUsers = selectedUsers.slice(0, maxAvatars);
                const extraCount = selectedUsers.length - maxAvatars;
                return (
                  <>
                    {showUsers.map((user: any, index: number) => (
                      <span
                        key={user.userId}
                        style={{
                          marginLeft: index === 0 ? 0 : -8,
                          zIndex: showUsers.length - index,
                          position: "relative",
                        }}
                      >
                        <Avatar
                          aria-label={user.userName}
                          name={user.userName}
                          size={32}
                          style={{
                            flexShrink: 0,
                            border: "2px solid #eef0fb",
                            boxSizing: "border-box",
                          }}
                        />
                      </span>
                    ))}
                    {extraCount > 0 && (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: "#5c2d91",
                          marginLeft: 6,
                          position: "relative",
                          zIndex: 1,
                        }}
                      >
                        +{extraCount}
                      </span>
                    )}
                  </>
                );
              })()}
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                marginLeft: 12,
                paddingLeft: 8,
                borderLeft: "1px solid rgba(0,0,0,0.08)",
              }}
            >
              {showResendColumn && resendContext && (
              <Tooltip
                content={
                  resendDisabled && isSubscriptionOrTrialExpired
                    ? resendDisabledTooltip
                    : t("resendMessage")
                }
                positioning="after"
                relationship="label"
              >
                <Button
                  size="small"
                  appearance="subtle"
                  icon={<Send20Regular />}
                  disabled={resendDisabled}
                  onClick={() => {
                    if (resendDisabled) return;
                    const users = filteredItems.filter((it: any) =>
                      selectedUserIds.has(it.userId),
                    );
                    handleResendClick(users);
                  }}
                  aria-label={t("resendMessage")}
                  style={{
                    minWidth: 32,
                    color: resendDisabled ? "#a0a0a0" : "#424242",
                  }}
                />
              </Tooltip>
              )}
              {showChatInIcons && (
                <Tooltip
                  content={t("startTeamsChat")}
                  positioning="after"
                  relationship="label"
                >
                  <Button
                    size="small"
                    appearance="subtle"
                    icon={<Chat20Regular />}
                    onClick={() => {
                      const selectedUsers = filteredItems.filter((it: any) =>
                        selectedUserIds.has(it.userId),
                      );
                      const userIds = selectedUsers.map((u: any) => u.userId);
                      if (userIds.length) openDeepLink("chat", teamId, userIds);
                    }}
                    aria-label={t("startTeamsChat")}
                    style={{ minWidth: 32, color: "#424242" }}
                  />
                </Tooltip>
              )}
              {showAudioCallInIcons && (
                <Tooltip
                  content={t("startTeamsAudioCall")}
                  positioning="after"
                  relationship="label"
                >
                  <Button
                    size="small"
                    appearance="subtle"
                    icon={<Call20Regular />}
                    onClick={() => {
                      const selectedUsers = filteredItems.filter((it: any) =>
                        selectedUserIds.has(it.userId),
                      );
                      const userIds = selectedUsers.map((u: any) => u.userId);
                      if (userIds.length) openDeepLink("call", teamId, userIds);
                    }}
                    aria-label={t("startTeamsAudioCall")}
                    style={{ minWidth: 32, color: "#424242" }}
                  />
                </Tooltip>
              )}
              {showVideoCallInIcons && (
                <Tooltip
                  content={t("startTeamsVideoCall")}
                  positioning="after"
                  relationship="label"
                >
                  <Button
                    size="small"
                    appearance="subtle"
                    icon={<Video20Regular />}
                    onClick={() => {
                      const selectedUsers = filteredItems.filter((it: any) =>
                        selectedUserIds.has(it.userId),
                      );
                      const userIds = selectedUsers.map((u: any) => u.userId);
                      if (userIds.length)
                        openDeepLink("video", teamId, userIds);
                    }}
                    aria-label={t("startTeamsVideoCall")}
                    style={{ minWidth: 32, color: "#424242" }}
                  />
                </Tooltip>
              )}
              {showMarkAsSafeInIcons && (
              <Tooltip
                content={t("markAsSafe")}
                positioning="after"
                relationship="label"
              >
                <Switch
                  aria-label={t("markAsSafe")}
                  className="switch"
                  disabled={actionsDisabled}
                  checked={(() => {
                    const selectedUsers = filteredItems.filter((it: any) =>
                      selectedUserIds.has(it.userId),
                    );
                    return (
                      selectedUsers.length > 0 &&
                      selectedUsers.every((u: any) => u.isSafe)
                    );
                  })()}
                  onChange={(e, data) => {
                    if (actionsDisabled) return;
                    const toUpdate = filteredItems.filter((it: any) =>
                      selectedUserIds.has(it.userId),
                    );
                    toUpdate.forEach((user: any) =>
                      onSwitchClick(
                        null,
                        user.respId,
                        incType,
                        data?.checked ?? false,
                      ),
                    );
                    setSelectedUserIds(new Set());
                  }}
                />
              </Tooltip>
              )}
            </div>
          </div>
        )}
        <div
          className="user-response-dialog__table-scroll"
            style={{
              flex: "0 1 auto",
              overflowY: "auto",
              overflowX: "auto",
              position: "relative",
              width: "100%",
              minHeight: 0,
            }}
        >
          <div
            ref={gridFocusEntryRef}
            tabIndex={0}
            aria-label={t("notResponded") || "Not responded users grid"}
            aria-describedby={gridA11yHelpIdRef.current}
            onFocus={(event) => {
              if (event.target !== event.currentTarget) return;
              window.setTimeout(() => {
                focusFirstGridElement();
              }, 0);
            }}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                focusFirstGridElement();
              }
            }}
            style={{
              width: "100%",
              minWidth: "100%",
              position: "relative",
            }}
          >
            <DataGrid
              items={paginatedItems}
              columns={visibleColumns}
              focusMode="none"
              sortable
              defaultSortState={{ sortColumn: "username", sortDirection: "ascending" }}
              getRowId={(item) => item.userId}
              resizableColumns
              columnSizingOptions={columnSizingOptions}
              style={{
                width: "100%",
                minWidth: "100%",
                margin: 0,
              }}
              onClick={(e) => {
                e.stopPropagation();
              }}
            >
              <DataGridHeader>
                <DataGridRow>
                  {({ renderHeaderCell, columnId }, dataGrid) => (
                    <DataGridHeaderCell
                      aria-label={getColumnHeaderLabel(String(columnId))}
                      className={`urd-col urd-col--${String(columnId)}${
                        columnId === "Icons"
                          ? " icons-column-header"
                          : columnId === "username"
                            ? " username-column-header"
                            : ""
                      }`}
                    >
                      <div
                        tabIndex={0}
                        data-grid-focus-target="true"
                        aria-label={getColumnHeaderLabel(String(columnId))}
                        style={{ width: "100%", minHeight: 28, display: "flex", alignItems: "center" }}
                      >
                        {renderHeaderCell()}
                      </div>
                    </DataGridHeaderCell>
                  )}
                </DataGridRow>
              </DataGridHeader>
              <DataGridBody<Item>>
                {({ item, rowId }) => (
                  <DataGridRow<Item> key={rowId}>
                    {({ renderCell, columnId }) => (
                      <DataGridCell
                        aria-label={getCellAriaLabel(item, String(columnId))}
                        className={`urd-col urd-col--${String(columnId)}${
                          columnId === "Icons"
                            ? " icons-column-cell-wrapper"
                            : columnId === "username"
                              ? " username-column-cell-wrapper"
                              : ""
                        }`}
                      >
                        <div
                          tabIndex={0}
                          data-grid-focus-target="true"
                          aria-label={getCellAriaLabel(item, String(columnId))}
                          onFocus={(event) => {
                            if (String(columnId) !== "Icons") return;
                            if (event.target !== event.currentTarget) return;
                            const firstAction = event.currentTarget.querySelector(
                              "button, [role='switch'], input, [tabindex]:not([tabindex='-1'])",
                            ) as HTMLElement | null;
                            firstAction?.focus();
                          }}
                          onKeyDown={(event) => {
                            if (String(columnId) !== "Icons") return;
                            if (event.target !== event.currentTarget) return;
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            const firstAction = event.currentTarget.querySelector(
                              "button, [role='switch'], input, [tabindex]:not([tabindex='-1'])",
                            ) as HTMLElement | null;
                            firstAction?.focus();
                          }}
                          style={{ width: "100%", minHeight: 34, display: "flex", alignItems: "center" }}
                        >
                          {renderCell(item)}
                        </div>
                      </DataGridCell>
                    )}
                  </DataGridRow>
                )}
              </DataGridBody>
            </DataGrid>
          </div>
          {totalItems === 0 && (
            <div
              style={{
                minWidth: "100%",
                //  width: "max-content",
                padding: "32px 16px",
                textAlign: "center",
                color: tokens.colorNeutralForeground2,
              }}
            >
              {t("nouserfound")}
            </div>
          )}
        </div>
        {totalItems > 10 && <PaginationControls />}
      </div>
      {columnChooserElement}
      {showResendConfirm && resendContext && (
        <Dialog
          open={showResendConfirm}
          onOpenChange={(_, data) => !data.open && setShowResendConfirm(false)}
        >
          <DialogSurface>
            <DialogBody>
              <DialogTitle>{t("resendSafetyCheck")}</DialogTitle>
              <DialogContent>
                {resendTargetUsers.length === 1 ? (
                  <>
                    {t("resendSafetyCheckConfirmBeforeTitle")}
                    <b>{resendContext.incTitle}</b>
                    {t("resendSafetyCheckConfirmBetweenTitleAndUser")}
                    <b>{resendTargetUsers[0]?.userName ?? ""}</b>
                    ?
                  </>
                ) : (
                  <>
                    {t("resendSafetyCheckConfirmBulkBeforeTitle")}
                    <b>{resendContext.incTitle}</b>
                    {t("resendSafetyCheckConfirmBulkBetweenTitleAndCount")}
                    <b>{resendTargetCount}{" "}</b>
                    {t("usersThatHaveNotResponded")}
                  </>
                )}
              </DialogContent>
              <DialogActions>
                <Button
                  appearance="secondary"
                  onClick={() => setShowResendConfirm(false)}
                >
                  {t("cancel")}
                </Button>
                <Button appearance="primary" onClick={handleResendConfirm}>
                  {t("resendMessage")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
    </FluentProvider>
  );
});

DataGridData.displayName = "DataGridData";
