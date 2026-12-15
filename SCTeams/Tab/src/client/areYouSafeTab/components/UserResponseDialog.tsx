/**
 * User Response Dialog Component
 * Extracted from DashboardNew.tsx lines 1688-1902
 * Handles user response popup dialog
 */

import React, {
  useCallback,
  useState,
  useEffect,
  useMemo,
  useRef,
} from "react";
import {
  tokens,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  SearchBox,
  Field,
  Spinner,
  Tooltip,
  Button,
  Popover,
  PopoverTrigger,
  PopoverSurface,
  Checkbox,
  Link,
  Divider,
} from "@fluentui/react-components";
import {
  DataFunnel24Regular,
  Filter20Regular,
  Filter24Regular,
  MoreHorizontal20Regular,
  MoreHorizontal24Regular,
  Options24Regular,
  Dismiss24Regular,
} from "@fluentui/react-icons";
import { useAppContext } from "../context/AppContext";
import { DataGridData } from "../DataGridData";
import { useTranslation } from "../utils/translations";
import { formatDateLongForDisplay } from "../utils/localeFormat";
import { saveManageColumns } from "../service/botService";
const MANAGE_COLUMNS_STORAGE_KEY = "areyousafe_grid_width";
function saveManageColumnsToStorage(
  userId: string,
  teamId: string,
  columns: string[],
): void {
  if (!userId || !teamId) return;
  try {
    const key = `${MANAGE_COLUMNS_STORAGE_KEY}_${userId}_${teamId}`;
    localStorage.setItem(key, JSON.stringify(columns));
  } catch {
    // Ignore localStorage errors
  }
}
// Shared default column visibility for all card types
const DEFAULT_COLUMN_VISIBILITY: Record<string, boolean> = {
  username: true,
  city: true,
  country: true,
  department: true,
  resend: true,
  markAsSafe: true,
  chat: true,
  call: false,
  audioCall: true,
  videoCall: true,
  safetimeresponse: false,
};

function recordToSelectedColumns(rec: Record<string, boolean>): string[] {
  return Object.entries(rec)
    .filter(([, v]) => v)
    .map(([k]) => k);
}

const COLUMN_WIDTHS: Record<string, number> = {
  select: 48,
  username: 240,
  resend: 80,
  markAsSafe: 80,
  safetimeresponse: 180,
  city: 130,
  country: 130,
  department: 180,
  Icons: 220,
};

interface UserResponseDialogProps {
  userResponseObj: any;
  UserPhoneData: any[];
  UserTeamData: any[];
  openDeepLink: (
    contactType: string,
    teamId: string,
    teamUserId: string | string[],
  ) => void;
  botUserInfo: any;
  userId: string;
  setState: (updater: (prevData: any) => any) => void;
}

const UserResponseDialog: React.FC<UserResponseDialogProps> = ({
  userResponseObj,
  UserPhoneData,
  UserTeamData,
  openDeepLink,
  botUserInfo,
  userId,
  setState,
}) => {
  const { state, setShowUserResponsePopup } = useAppContext();
  const userPermissionData = state.userPermissionData;
  const [searchValue, setSearchValue] = useState<string>("");
  const [debouncedSearchValue, setDebouncedSearchValue] = useState<string>("");
  const [filterPopoverOpen, setFilterPopoverOpen] = useState(false);
  const [manageColumnsOpen, setManageColumnsOpen] = useState(false);
  const [filterCountryValues, setFilterCountryValues] = useState<string[]>([]);
  const [filterCityValues, setFilterCityValues] = useState<string[]>([]);
  const [filterDepartmentValues, setFilterDepartmentValues] = useState<
    string[]
  >([]);
  const [cityFilterExpanded, setCityFilterExpanded] = useState(false);
  const [departmentFilterExpanded, setDepartmentFilterExpanded] =
    useState(false);
  const [filterOptionsSearch, setFilterOptionsSearch] = useState<string>("");
  const [isDialogContentLoading, setIsDialogContentLoading] =
    useState<boolean>(false);
  const dialogBoundaryRef = useRef<HTMLDivElement>(null);
  const { t, language } = useTranslation();

  const popoverPositioning = useMemo(
    () => ({
      position: "below" as const,
      align: "end" as const,
      fallbackPositions: ["above", "before", "after"] as Array<
        "above" | "before" | "after"
      >,
      autoSize: "height" as const,
      overflowBoundary: "window" as const,
      flipBoundary: "window" as const,
      overflowBoundaryPadding: 12,
    }),
    [],
  );

  const cardType = userResponseObj?.cardType ?? "";
  const userList = (userResponseObj?.userResponse || []) as any[];
  const teamId = userResponseObj?.teamId ?? "";

  const [columnVisibility, setColumnVisibilityState] = useState<
    Record<string, boolean>
  >(DEFAULT_COLUMN_VISIBILITY);

  const saveDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Initialize column visibility from userPermissionData (ManageColums) when dialog opens
  useEffect(() => {
    if (
      !state.showUserResponsePopup ||
      (userPermissionData &&
        !userPermissionData.botUserInfo &&
        userPermissionData.botUserInfo.SETTING_VALUE)
    ) {
      setIsDialogContentLoading(false);
      return;
    }

    if (!userPermissionData || userPermissionData.length === 0) return;
    if (userPermissionData.botUserInfo.SETTING_VALUE) {
      const visibleColumns =
        userPermissionData?.botUserInfo?.SETTING_VALUE?.split(",").map(
          (c: string) => c.trim(),
        ) || [];

      const updatedVisibility = Object.keys(DEFAULT_COLUMN_VISIBILITY).reduce(
        (acc, key) => {
          acc[key] = visibleColumns.includes(key);
          return acc;
        },
        {} as Record<string, boolean>,
      );

      setColumnVisibilityState(updatedVisibility);
      // setIsDialogContentLoading(false);
    }
  }, [userPermissionData]);

  useEffect(() => {
    return () => {
      if (saveDebounceRef.current) {
        clearTimeout(saveDebounceRef.current);
      }
    };
  }, []);

  const setColumnVisibility = useCallback(
    (
      next:
        | Record<string, boolean>
        | ((prev: Record<string, boolean>) => Record<string, boolean>),
    ) => {
      console.log("save");
      setColumnVisibilityState((prev) => {
        const nextVal = typeof next === "function" ? next(prev) : next;

        if (saveDebounceRef.current) {
          clearTimeout(saveDebounceRef.current);
        }
        saveDebounceRef.current = setTimeout(() => {
          saveDebounceRef.current = null;
          if (userId && teamId) {
            saveManageColumns(
              userId,
              teamId,
              "ManageColums",
              recordToSelectedColumns(nextVal),
            );

            if (userId && teamId) {
              saveManageColumnsToStorage(
                userId,
                teamId,
                recordToSelectedColumns(nextVal),
              );
            }
          }
        }, 300);

        return nextVal;
      });
    },
    [userId, teamId],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchValue(searchValue);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchValue]);

  // Reset search, column filters, and popovers when switching popups or closing
  useEffect(() => {
    setSearchValue("");
    setDebouncedSearchValue("");
    setFilterCountryValues([]);
    setFilterCityValues([]);
    setFilterDepartmentValues([]);
    setFilterOptionsSearch("");
    setCityFilterExpanded(false);
    setDepartmentFilterExpanded(false);
    setFilterPopoverOpen(false);
    setManageColumnsOpen(false);
  }, [
    state.showUserResponsePopup,
    userResponseObj?.incId,
    userResponseObj?.cardType,
  ]);

  const handleOnChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const val = event.target.value;
      setSearchValue(val);
    },
    [],
  );

  const uniqueCountries = useMemo(() => {
    const set = new Set<string>();
    userList.forEach((it: any) => {
      const v = it.country ?? it.COUNTRY;
      if (v) set.add(String(v));
    });
    return Array.from(set).sort();
  }, [userList]);

  const uniqueCities = useMemo(() => {
    const set = new Set<string>();
    userList.forEach((it: any) => {
      const v = it.city ?? it.CITY;
      if (v) set.add(String(v));
    });
    return Array.from(set).sort();
  }, [userList]);

  const uniqueDepartments = useMemo(() => {
    const set = new Set<string>();
    userList.forEach((it: any) => {
      const v = it.department ?? it.DEPARTMENT;
      if (v) set.add(String(v));
    });
    return Array.from(set).sort();
  }, [userList]);

  const q = filterOptionsSearch.trim().toLowerCase();
  const matches = (val: string) => !q || val.toLowerCase().includes(q);
  const filteredCountries = useMemo(
    () => uniqueCountries.filter(matches),
    [uniqueCountries, filterOptionsSearch],
  );
  const filteredCities = useMemo(
    () => uniqueCities.filter(matches),
    [uniqueCities, filterOptionsSearch],
  );
  const filteredDepartments = useMemo(
    () => uniqueDepartments.filter(matches),
    [uniqueDepartments, filterOptionsSearch],
  );

  const toggleFilterValue = useCallback(
    (dim: "country" | "city" | "department", value: string) => {
      if (dim === "country") {
        setFilterCountryValues((prev) =>
          prev.includes(value)
            ? prev.filter((v) => v !== value)
            : [...prev, value],
        );
      } else if (dim === "city") {
        setFilterCityValues((prev) =>
          prev.includes(value)
            ? prev.filter((v) => v !== value)
            : [...prev, value],
        );
      } else {
        setFilterDepartmentValues((prev) =>
          prev.includes(value)
            ? prev.filter((v) => v !== value)
            : [...prev, value],
        );
      }
    },
    [],
  );

  const handleColumnVisibilityChange = useCallback(
    (colId: string, checked: boolean) => {
      setColumnVisibility((prev) => ({ ...prev, [colId]: checked }));
    },
    [setColumnVisibility],
  );

  const titleLabel =
    userResponseObj?.cardType === "I am safe"
      ? t("iAmSafe")
      : userResponseObj?.cardType === "I need assistance"
        ? t("iNeedAssistance")
        : userResponseObj?.cardType === "Not Responded" ||
            userResponseObj?.cardType === "Not responded"
          ? t("notResponded")
          : userResponseObj?.cardType === "Not Delivered"
            ? t("notDelivered")
            : userResponseObj?.cardType === "Delivery in progress"
              ? t("deliveryInProgress")
              : userResponseObj?.cardType === "Delivered"
                ? t("delivered")
                : userResponseObj?.cardType === "Safe"
                  ? t("safe")
                  : userResponseObj?.cardType === "Need assistance"
                    ? t("Needassistance")
                    : userResponseObj?.cardType || "User Responses";

  const count = userList.length;
  const titleWithCount = `${titleLabel} (${count})`;
  const incidentTitle =
    userResponseObj?.incTitle ||
    userResponseObj?.title ||
    userResponseObj?.createdByObject?.incTitle ||
    "";
  const createdByName =
    userResponseObj?.createdByObject?.user_name ||
    userResponseObj?.createdBy ||
    "";
  const rawStartDate = userResponseObj?.startDate || "";
  const createdOnDisplay =
    formatDateLongForDisplay(rawStartDate, language) || rawStartDate;

  const isNotResponded =
    cardType === "Not Responded" || cardType === "Not responded";
  const isNeedAssistance =
    cardType === "I need assistance" ||
    (cardType && cardType.toLowerCase().indexOf("need assistance") > -1);

  // Hooks must run before the early return below (Rules of Hooks).
  const lockedDialogWidthRef = useRef<number | null>(null);
  if (!state.showUserResponsePopup) {
    return null;
  }
  function getDialogMinWidthFromColumns(
    columnVisibility: Record<string, boolean>,
    cardType: string,
  ): number {
    const isNotResponded =
      cardType === "Not Responded" ||
      cardType?.toLowerCase().includes("not responded");

    // Match actual DataGrid columns only (actions live in Icons — do not double-count)
    let total = 0;
    total += COLUMN_WIDTHS.username ?? 280;
    total += COLUMN_WIDTHS.Icons ?? 180;

    if (isNotResponded) {
      total += COLUMN_WIDTHS.select ?? 44;
    }
    if (columnVisibility.city !== false) total += COLUMN_WIDTHS.city ?? 160;
    if (columnVisibility.country !== false)
      total += COLUMN_WIDTHS.country ?? 160;
    if (columnVisibility.department !== false)
      total += COLUMN_WIDTHS.department ?? 180;
    if (!isNotResponded && columnVisibility.safetimeresponse !== false)
      total += COLUMN_WIDTHS.safetimeresponse ?? 200;

    return total + 80; // dialog padding + margins
  }

  const dialogContentWidth = getDialogMinWidthFromColumns(
    columnVisibility,
    cardType,
  );
  const computedDialogWidthPx = Math.min(
    Math.max(dialogContentWidth, 560),
    typeof window !== "undefined"
      ? Math.floor(window.innerWidth * 0.9)
      : 1100,
  );
  // Keep dialog width stable while Choose columns popover is open so unticking columns
  // doesn't collapse the dialog underneath the active menu.
  if (manageColumnsOpen) {
    if (lockedDialogWidthRef.current == null) {
      lockedDialogWidthRef.current = computedDialogWidthPx;
    }
  } else {
    lockedDialogWidthRef.current = null;
  }
  const dialogWidthPx = manageColumnsOpen
    ? (lockedDialogWidthRef.current ?? computedDialogWidthPx)
    : computedDialogWidthPx;

  return (
    <Dialog
      open={state.showUserResponsePopup}
      onOpenChange={(_, data) => setShowUserResponsePopup(!!data.open)}
    >
      <DialogSurface
        className="user-response-dialog"
        style={{
          width: dialogWidthPx,
          height: "fit-content",
          maxWidth: "90vw",
          maxHeight: "90vh",
          minWidth: 560,
          minHeight: 0,
        }}
      >
        <div
          ref={dialogBoundaryRef}
          className="user-response-dialog__inner"
        >
          <DialogBody className="user-response-dialog__body">
            <DialogTitle className="user-response-dialog__title">
              <div className="user-response-dialog__title-block">
                <span>{titleWithCount}</span>
                {(incidentTitle || createdOnDisplay || createdByName) && (
                  <div className="user-response-dialog__subtitle">
                    {incidentTitle ? (
                      <span className="user-response-dialog__subtitle-title">
                        {incidentTitle}
                      </span>
                    ) : null}
                    {incidentTitle && createdOnDisplay ? (
                      <span className="user-response-dialog__subtitle-sep">
                        |
                      </span>
                    ) : null}
                    {createdOnDisplay ? (
                      <span className="user-response-dialog__subtitle-meta">
                        {t("createdOn") || "Created on"}: {createdOnDisplay}
                      </span>
                    ) : null}
                    {(incidentTitle || createdOnDisplay) && createdByName ? (
                      <span className="user-response-dialog__subtitle-sep">
                        |
                      </span>
                    ) : null}
                    {createdByName ? (
                      <span className="user-response-dialog__subtitle-meta">
                        {t("createdBy") || "Created by"}: {createdByName}
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowUserResponsePopup(false)}
                aria-label={t("close") || "Close"}
                className="user-response-dialog__close"
              >
                <Dismiss24Regular />
              </button>
            </DialogTitle>
            <DialogContent className="user-response-dialog__content">
              <div className="user-response-dialog__toolbar">
                <div className="user-response-dialog__search">
                  <Field>
                    <SearchBox
                      className="searchBoxFlu user-response-dialog__search-box"
                      appearance="outline"
                      placeholder={
                        `${t("searchByName") || "Search by name"}...`
                      }
                      value={searchValue}
                      onChange={(e, data) => {
                        const val = data?.value || "";
                        setSearchValue(val);
                        const mockEvent: any = { target: { value: val } };
                        handleOnChange(mockEvent);
                      }}
                    />
                  </Field>
                </div>
                <div className="user-response-dialog__toolbar-actions">
                    <Popover
                      open={filterPopoverOpen}
                      onOpenChange={(_, data) => {
                        setFilterPopoverOpen(data.open);
                        if (!data.open) setFilterOptionsSearch("");
                      }}
                      positioning={popoverPositioning}
                    >
                      <PopoverTrigger>
                        <Button
                          appearance="secondary"
                          className="user-response-dialog__toolbar-btn"
                          icon={<DataFunnel24Regular />}
                          aria-label={t("filter") || "Filter"}
                        >
                          {t("filter") || "Filter"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverSurface
                        style={{
                          minWidth: 280,
                          maxHeight: "min(360px, calc(100vh - 32px))",
                          overflowY: "auto",
                        }}
                      >
                        <div
                          style={{
                            padding: 8,
                            display: "flex",
                            flexDirection: "column",
                            gap: 16,
                          }}
                        >
                          <Field>
                            <SearchBox
                              appearance="outline"
                              placeholder={t("searchFilterOptions")}
                              value={filterOptionsSearch}
                              onChange={(e, data) =>
                                setFilterOptionsSearch(data?.value ?? "")
                              }
                            />
                          </Field>

                          {(!q || filteredCountries.length > 0) && (
                            <div>
                              <div
                                style={{
                                  fontWeight: 600,
                                  marginBottom: 6,
                                  fontSize: 12,
                                }}
                              >
                                {t("country")}
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 4,
                                }}
                              >
                                {filteredCountries.map((val) => (
                                  <Checkbox
                                    key={val}
                                    label={val}
                                    checked={filterCountryValues.includes(val)}
                                    onChange={(_, data) =>
                                      toggleFilterValue("country", val)
                                    }
                                  />
                                ))}
                                {filteredCountries.length === 0 && (
                                  <span style={{ color: tokens.colorNeutralForeground2, fontSize: 12 }}>
                                    {t("noCountryAvailable")}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                          {(!q || filteredCities.length > 0) && <Divider />}
                          {(!q || filteredCities.length > 0) && (
                            <div>
                              <div
                                style={{
                                  fontWeight: 600,
                                  marginBottom: 6,
                                  fontSize: 12,
                                }}
                              >
                                {t("city")}
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 4,
                                }}
                              >
                                {(cityFilterExpanded
                                  ? filteredCities
                                  : filteredCities.slice(0, 5)
                                ).map((val) => (
                                  <Checkbox
                                    key={val}
                                    label={val}
                                    checked={filterCityValues.includes(val)}
                                    onChange={(_, data) =>
                                      toggleFilterValue("city", val)
                                    }
                                  />
                                ))}
                                {filteredCities.length === 0 && (
                                  <span style={{ color: tokens.colorNeutralForeground2, fontSize: 12 }}>
                                    {t("noCityAvailable")}
                                  </span>
                                )}
                                {filteredCities.length > 3 && (
                                  <Link
                                    onClick={() =>
                                      setCityFilterExpanded((prev) => !prev)
                                    }
                                    style={{ fontSize: 12, cursor: "pointer" }}
                                  >
                                    {cityFilterExpanded
                                      ? t("showLess")
                                      : t("showMore")}
                                  </Link>
                                )}
                              </div>
                            </div>
                          )}
                          {(!q || filteredDepartments.length > 0) && (
                            <Divider />
                          )}
                          {(!q || filteredDepartments.length > 0) && (
                            <div>
                              <div
                                style={{
                                  fontWeight: 600,
                                  marginBottom: 6,
                                  fontSize: 12,
                                }}
                              >
                                {t("department")}
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  flexDirection: "column",
                                  gap: 4,
                                }}
                              >
                                {(departmentFilterExpanded
                                  ? filteredDepartments
                                  : filteredDepartments.slice(0, 3)
                                ).map((val) => (
                                  <Checkbox
                                    key={val}
                                    label={val}
                                    checked={filterDepartmentValues.includes(
                                      val,
                                    )}
                                    onChange={(_, data) =>
                                      toggleFilterValue("department", val)
                                    }
                                  />
                                ))}
                                {filteredDepartments.length === 0 && (
                                  <span style={{ color: tokens.colorNeutralForeground2, fontSize: 12 }}>
                                    {t("noDepartmentAvailable")}
                                  </span>
                                )}
                                {filteredDepartments.length > 3 && (
                                  <Link
                                    onClick={() =>
                                      setDepartmentFilterExpanded(
                                        (prev) => !prev,
                                      )
                                    }
                                    style={{ fontSize: 12, cursor: "pointer" }}
                                  >
                                    {departmentFilterExpanded
                                      ? t("showLess")
                                      : t("showMore")}
                                  </Link>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </PopoverSurface>
                    </Popover>

                    <Popover
                      open={manageColumnsOpen}
                      onOpenChange={(_, data) =>
                        setManageColumnsOpen(data.open)
                      }
                      positioning={popoverPositioning}
                    >
                      <PopoverTrigger>
                        <Button
                          appearance="secondary"
                          className="user-response-dialog__toolbar-btn"
                          icon={<Options24Regular />}
                          aria-label={t("chooseColumns") || t("manageColumns")}
                          data-track-module="UserResponseDialog"
                          data-track-action="Open Manage Columns"
                        >
                          {t("chooseColumns") || "Choose columns"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverSurface
                        style={{
                          minWidth: 220,
                          maxHeight: "min(360px, calc(100vh - 32px))",
                          overflowY: "auto",
                        }}
                      >
                        <div style={{ padding: 8 }}>
                          <div
                            style={{
                              fontWeight: 600,
                              marginBottom: 8,
                              fontSize: 14,
                            }}
                          >
                            {t("chooseColumns") || t("manageColumns")}
                          </div>
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 4,
                            }}
                          >
                            <Checkbox
                              label={t("name")}
                              checked={true}
                              disabled
                            />
                            <Checkbox
                              label={t("city")}
                              checked={columnVisibility.city !== false}
                              onChange={(_, data) =>
                                handleColumnVisibilityChange(
                                  "city",
                                  !!data.checked,
                                )
                              }
                            />
                            <Checkbox
                              label={t("country")}
                              checked={columnVisibility.country !== false}
                              onChange={(_, data) =>
                                handleColumnVisibilityChange(
                                  "country",
                                  !!data.checked,
                                )
                              }
                            />
                            <Checkbox
                              label={t("department")}
                              checked={columnVisibility.department !== false}
                              onChange={(_, data) =>
                                handleColumnVisibilityChange(
                                  "department",
                                  !!data.checked,
                                )
                              }
                            />
                            {isNotResponded && (
                              <Checkbox
                                label={t("resendMessage") || "Resend"}
                                checked={columnVisibility.resend !== false}
                                onChange={(_, data) =>
                                  handleColumnVisibilityChange(
                                    "resend",
                                    !!data.checked,
                                  )
                                }
                              />
                            )}
                            {(isNotResponded || isNeedAssistance) && (
                              <Checkbox
                                label={t("markAsSafe") || "Mark as safe"}
                                checked={columnVisibility.markAsSafe !== false}
                                onChange={(_, data) =>
                                  handleColumnVisibilityChange(
                                    "markAsSafe",
                                    !!data.checked,
                                  )
                                }
                              />
                            )}
                            <Divider style={{ margin: "4px 0" }} />
                            <div
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                color: tokens.colorNeutralForeground3,
                                textTransform: "uppercase",
                                letterSpacing: "0.04em",
                                padding: "2px 0",
                              }}
                            >
                              {t("icons") || "Actions menu"}
                            </div>
                            <Checkbox
                              label={t("startTeamsChat") || "Chat"}
                              checked={columnVisibility.chat !== false}
                              onChange={(_, data) =>
                                handleColumnVisibilityChange(
                                  "chat",
                                  !!data.checked,
                                )
                              }
                            />
                            <Checkbox
                              label={t("startTeamsAudioCall") || "audioCall"}
                              checked={columnVisibility.audioCall !== false}
                              onChange={(_, data) =>
                                handleColumnVisibilityChange(
                                  "audioCall",
                                  !!data.checked,
                                )
                              }
                            />
                            <Checkbox
                              label={t("startTeamsVideoCall") || "videoCall"}
                              checked={columnVisibility.videoCall !== false}
                              onChange={(_, data) =>
                                handleColumnVisibilityChange(
                                  "videoCall",
                                  !!data.checked,
                                )
                              }
                            />
                            {Array.isArray(UserPhoneData) &&
                              UserPhoneData.length > 0 && (
                                <Checkbox
                                  label={t("startPhoneCall")}
                                  checked={columnVisibility.call !== false}
                                  onChange={(_, data) =>
                                    handleColumnVisibilityChange(
                                      "call",
                                      !!data.checked,
                                    )
                                  }
                                />
                              )}
                          </div>
                        </div>
                      </PopoverSurface>
                    </Popover>
                  </div>
              </div>
              <div className="user-response-dialog__grid-wrap">
                <div className="user-response-dialog__grid">
                  {isDialogContentLoading ? (
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        minHeight: "160px",
                        width: "100%",
                        flexDirection: "column",
                        gap: "16px",
                      }}
                    >
                      <Spinner size="large" label={t("loading")} />
                    </div>
                  ) : (
                    <DataGridData
                      items={userResponseObj.userResponse}
                      cardType={userResponseObj.cardType}
                      incId={userResponseObj.incId}
                      incType={userResponseObj.incType}
                      teamId={userResponseObj.teamId}
                      UserPhoneData={UserPhoneData}
                      UserTeamData={UserTeamData}
                      openDeepLink={openDeepLink}
                      userResponseObj={userResponseObj}
                      botUserInfo={botUserInfo}
                      userId={userId}
                      setState={setState}
                      showFilters={false}
                      showSearch={false}
                      searchTextProp={searchValue}
                      filterCountryValuesProp={filterCountryValues}
                      filterCityValuesProp={filterCityValues}
                      filterDepartmentValuesProp={filterDepartmentValues}
                      columnVisibilityProp={columnVisibility}
                      onColumnVisibilityChange={setColumnVisibility}
                      resendContext={
                        userResponseObj.incTitle != null
                          ? {
                              incTitle: userResponseObj.incTitle,
                              createdByObject: userResponseObj.createdByObject,
                              notRespondedCount:
                                userResponseObj.notRespondedCount ?? 0,
                            }
                          : undefined
                      }
                    />
                  )}
                </div>
              </div>
            </DialogContent>
          </DialogBody>
        </div>
      </DialogSurface>
    </Dialog>
  );
};

UserResponseDialog.displayName = "UserResponseDialog";

export default UserResponseDialog;
