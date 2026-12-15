import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  tokens,
  Dialog,
  DialogTrigger,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  FluentProvider,
  Spinner,
  ProgressBar,
  Table,
  TableBody,
  TableCell,
  TableRow,
  TableHeader,
  TableHeaderCell,
  Combobox,
  Option,
  Input,
  Tooltip,
} from "@fluentui/react-components";
import {
  CheckmarkCircle20Regular,
  ArrowUpRight20Regular,
  Search20Regular,
  Dismiss20Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import { tabConfig } from "../tabConfig";
import {
  getAccessToken,
  getAzureADGroups,
  getGroupMembers,
  checkUsersAppInstallation,
  sendInstalledUserIds,
} from "../service/botService";
import { getUserTeamInfo } from "../service/botService";
import { useErrorHandler } from "../hooks/useErrorHandler";

interface CheckStatusProps {
  teamId: string;
  userId: string;
  botUserInfo: any;
  open?: boolean;
  setOpen?: (open: boolean) => void;
  onGroupComboboxOpenChange?: (isOpen: boolean) => void;
}
interface Result {
  userId: string;
  installed: boolean;
  appNames: string[];
  appCount: number;
  error?: string;
}
type InstallationStatus = {
  userId: string;
  displayName: string;
  userPrincipalName: string;
  installed: boolean;
  appNames?: string[];
  appCount?: number;
  error?: string;
  conversation?: boolean;
};

type CheckProgress = {
  percent: number;
  message: string;
  detail?: string;
};

/** Batch size for Graph install checks — keeps requests shorter and enables progress updates. */
const INSTALL_CHECK_BATCH_SIZE = 25;

const CheckStatus: React.FC<CheckStatusProps> = ({
  teamId,
  userId,
  botUserInfo,
  open = false,
  setOpen = () => {},
  onGroupComboboxOpenChange,
}) => {
  const userTheme = useTeamsFluentTheme();
  const { t } = useTranslation();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId,
    userName: botUserInfo?.user_name,
    userAadObjId: botUserInfo?.user_aadobject_id,
  });
  //const [open, setOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [checkProgress, setCheckProgress] = useState<CheckProgress | null>(null);
  const [currentStep, setCurrentStep] = useState<
    "consent" | "group-selection" | "checking" | "results"
  >("consent");
  const [error, setError] = useState<string>("");
  const [tenantId, setTenantId] = useState<string>("");
  const [botServiceUrl, setBotServiceUrl] = useState<string>("");
  const [groups, setGroups] = useState<any[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [groupMembers, setGroupMembers] = useState<any[]>([]);
  const [installationStatus, setInstallationStatus] = useState<
    InstallationStatus[]
  >([]);
  const [isConsentGranted, setIsConsentGranted] = useState(false);
  const [consentGranted, setConsentGranted] = useState(false); // Track if consent was just granted
  const [groupSearchValue, setGroupSearchValue] = useState<string>("");
  const [userSearchValue, setUserSearchValue] = useState<string>("");
  const [groupComboboxOpen, setGroupComboboxOpen] = useState(false);

  const progressLabel = (key: string, fallback: string) => {
    const value = t(key);
    return !value || value === key ? fallback : value;
  };

  useEffect(() => {
    onGroupComboboxOpenChange?.(groupComboboxOpen);
  }, [groupComboboxOpen, onGroupComboboxOpenChange]);

  // Get tenant ID from user team info
  useEffect(() => {
    if (open && userId) {
      getUserTeamInfo(userId).then((userTeamInfoResp: any) => {
        if (userTeamInfoResp && userTeamInfoResp.length > 0) {
          const teamData = Array.isArray(userTeamInfoResp[0])
            ? userTeamInfoResp[0].find((t: any) => t.teamId === teamId) ||
              userTeamInfoResp[0][0]
            : userTeamInfoResp.find((t: any) => t.teamId === teamId) ||
              userTeamInfoResp[0];
          if (teamData?.tenant_id) {
            setTenantId(teamData.tenant_id);
          }
          if (teamData?.serviceUrl) {
            setBotServiceUrl(teamData.serviceUrl);
          }
        }
      });
    }
  }, [open, userId, teamId]);

  // Check if consent is granted when dialog opens
  useEffect(() => {
    if (open && tenantId) {
      checkConsentStatus();
    }
  }, [open, tenantId]);

  const checkConsentStatus = async () => {
    try {
      setIsLoading(true);
      setError("");
      const tokenData = await getAccessToken(tenantId);
      if (tokenData?.accessToken) {
        // If we get an access token, assume permissions are granted
        // The separate service's getAccessToken endpoint validates the scope
        setIsConsentGranted(true);
        setCurrentStep("group-selection");
        await fetchGroups();
      } else if (tokenData?.error) {
        // Don't show error, just set consent step
        setCurrentStep("consent");
        setIsConsentGranted(false);
      } else {
        setCurrentStep("consent");
        setIsConsentGranted(false);
      }
    } catch (err: any) {
      console.error("Error checking consent:", err);
      const errorMessage = err.message || t("requiredPermissionNotGranted");
      // Check if error indicates missing permissions
      if (errorMessage.includes("Required permission not granted") || 
          errorMessage.includes("TeamsAppInstallation.ReadForUser.All")) {
        setCurrentStep("consent");
        setIsConsentGranted(false);
      } else {
        showError(err, "Error", "Error checking consent status");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGrantConsent = () => {
    if (!tenantId) {
      setError("Tenant ID not available");
      return;
    }
    if (!teamId) {
      setError("Team ID not available");
      return;
    }
    const url = `https://login.microsoftonline.com/${tenantId}/adminconsent?client_id=${tabConfig.client_id}&redirect_uri=${tabConfig.consentRedirectBaseUrl}/areyousafetabhandler/AllAdminConsentInfo&state=${teamId}$$$null`;
    const newTab = window.open(url, "_blank", "noopener,noreferrer");
    if (newTab) newTab.opener = null;
    setConsentGranted(true); // Mark that consent was granted
  };

  const handleRefresh = () => {
    setConsentGranted(false);
    setCurrentStep("consent");
    setIsConsentGranted(false);
    checkConsentStatus();
  };

  const fetchGroups = async () => {
    try {
      setIsLoading(true);
      setError("");
      const data = await getAzureADGroups(tenantId);
      if (data?.groups) {
        setGroups(data.groups);
      } else {
        setError("Failed to fetch groups");
      }
    } catch (err: any) {
      console.error("Error fetching groups:", err);
      const errorMessage = err.response?.data?.message || err.response?.data?.error || err.message || "Failed to fetch groups";
      
      // If the error indicates missing permissions, show consent step directly without error message
      if (err.response?.data?.requiresConsent || 
          errorMessage.includes("Required permission not granted") ||
          errorMessage.includes("permissions are missing")) {
        setIsConsentGranted(false);
        setCurrentStep("consent");
        setError(""); // Clear error to not show the error message
      } else {
        showError(err, "Error", "Error fetching Azure AD groups");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGroupSelect = async (groupId: string) => {
    setSelectedGroupId(groupId);
    setInstallationStatus([]); // Clear previous results
    setUserSearchValue(""); // Clear user search
    try {
      setIsCheckingStatus(true);
      setCheckProgress({
        percent: 5,
        message: progressLabel(
          "checkStatusFetchingMembers",
          "Fetching group members...",
        ),
        detail: progressLabel(
          "checkStatusLargeGroupHint",
          "Large groups can take a few minutes. Please keep this window open.",
        ),
      });
      setError("");
      const data = await getGroupMembers(groupId, tenantId);
      if (data?.members) {
        setGroupMembers(data.members);
        setCurrentStep("checking");
        setCheckProgress({
          percent: 10,
          message: progressLabel(
            "checkStatusCheckingInstalls",
            "Checking app installations...",
          ),
          detail: progressLabel(
            "checkStatusUsersToCheck",
            "{count} users to check",
          ).replace("{count}", String(data.members.length)),
        });
        await checkInstallations(data.members);
      } else {
        setError("Failed to fetch group members");
        setIsCheckingStatus(false);
        setCheckProgress(null);
      }
    } catch (err: any) {
      console.error("Error fetching group members:", err);
      showError(err, "Error", "Error fetching group members");
      setIsCheckingStatus(false);
      setCheckProgress(null);
    }
  };

  const checkInstallations = async (members: any[]) => {
    try {
      setIsCheckingStatus(true);
      setError("");
      const userIds = members.map((m) => m.id);
      const allResults: Result[] = [];

      for (let i = 0; i < userIds.length; i += INSTALL_CHECK_BATCH_SIZE) {
        const batch = userIds.slice(i, i + INSTALL_CHECK_BATCH_SIZE);
        const data = await checkUsersAppInstallation(
          batch,
          tenantId,
          tabConfig.client_id,
        );
        if (data?.results?.length) {
          allResults.push(...data.results);
        }

        const checked = Math.min(i + batch.length, userIds.length);
        const installPercent =
          userIds.length === 0
            ? 80
            : 10 + Math.round((checked / userIds.length) * 70);
        setCheckProgress({
          percent: installPercent,
          message: progressLabel(
            "checkStatusCheckingProgress",
            "Checking installations ({checked} of {total})...",
          )
            .replace("{checked}", String(checked))
            .replace("{total}", String(userIds.length)),
          detail: progressLabel(
            "checkStatusLargeGroupHint",
            "Large groups can take a few minutes. Please keep this window open.",
          ),
        });
      }

      {
        const resultMap = new Map<string, Result>();

        for (const result of allResults) {
          resultMap.set(result.userId, result);
        }

        const statusList: InstallationStatus[] = members.map((member) => {
          const result = resultMap.get(member.id);

          return {
            userId: member.id,
            displayName: member.displayName ?? "Unknown",
            userPrincipalName: member.userPrincipalName ?? "",
            installed: result?.installed ?? false,
            appNames: result?.appNames ?? [],
            appCount: result?.appCount ?? 0,
            error: result?.error,
          };
        });

        // Filter installed users and send their IDs to server
        const installedUserIds: string[] = [];

        for (const status of statusList) {
          if (status.installed) {
            installedUserIds.push(status.userId);
          }
        }

        if (installedUserIds.length > 0 && tenantId) {
          try {
            setCheckProgress({
              percent: 82,
              message: progressLabel(
                "checkStatusSavingResults",
                "Saving installation results...",
              ),
              detail: progressLabel(
                "checkStatusInstalledUsers",
                "{count} users have the app installed",
              ).replace("{count}", String(installedUserIds.length)),
            });

            await sendInstalledUserIds(
              installedUserIds,
              tenantId,
              teamId,
              botServiceUrl,
              (done, total) => {
                const savePercent =
                  total === 0
                    ? 98
                    : 82 + Math.round((done / total) * 16);
                setCheckProgress({
                  percent: Math.min(savePercent, 98),
                  message: progressLabel(
                    "checkStatusSavingProgress",
                    "Saving results ({done} of {total})...",
                  )
                    .replace("{done}", String(done))
                    .replace("{total}", String(total)),
                  detail: progressLabel(
                    "checkStatusLargeGroupHint",
                    "Large groups can take a few minutes. Please keep this window open.",
                  ),
                });
              },
            )
              .then((data) => {
                console.log({
                  "Successfully sent installed user IDs to server":
                    data?.userDetails,
                });

                const userDetailsById = new Map<string, any>(
                  Array.isArray(data?.userDetails)
                    ? data.userDetails
                        .map((u: any) => [u?.userId, u] as const)
                        .filter(([id]) => Boolean(id))
                    : [],
                );

                if (userDetailsById.size > 0) {
                  setInstallationStatus(
                    statusList.map((row) => {
                      const details = userDetailsById.get(row.userId);
                      return details
                        ? { ...row, conversation: details?.conversation }
                        : row;
                    }),
                  );
                } else {
                  setInstallationStatus(statusList);
                }
              })
              .catch((err) => {
                console.error("Error sending installed user IDs:", err);
                showError(err, "Error", "Error sending installed user IDs");
                setInstallationStatus(statusList);
              });
          } catch (err: any) {
            console.error("Error sending installed user IDs:", err);
            showError(err, "Error", "Error sending installed user IDs");
            setInstallationStatus(statusList);
          }
        } else {
          setInstallationStatus(statusList);
        }

        setCheckProgress({
          percent: 100,
          message: progressLabel("checkStatusComplete", "Check complete"),
        });
        setCurrentStep("group-selection"); // Stay on same step to show both group selector and results
      }
    } catch (err: any) {
      console.error("Error checking installations:", err);
      showError(err, "Error", "Error checking app installations");
    } finally {
      setIsCheckingStatus(false);
      setCheckProgress(null);
    }
  };

  const handleClose = () => {
    setOpen(false);
    setCurrentStep("consent");
    setError("");
    setGroups([]);
    setSelectedGroupId("");
    setGroupMembers([]);
    setInstallationStatus([]);
    setIsConsentGranted(false);
    setConsentGranted(false);
    setGroupSearchValue("");
    setUserSearchValue("");
    setIsCheckingStatus(false);
    setCheckProgress(null);
    setGroupComboboxOpen(false);
  };

  const selectedGroupName = useMemo(
    () => groups.find((group) => group.id === selectedGroupId)?.displayName || "",
    [groups, selectedGroupId]
  );

  const sortedGroups = useMemo(() => {
    return [...groups].sort((a, b) => {
      const nameA = (a.displayName || a.id || "").toLowerCase();
      const nameB = (b.displayName || b.id || "").toLowerCase();
      return nameA.localeCompare(nameB);
    });
  }, [groups]);

  // Filter groups based on search
  const filteredGroups = useMemo(() => {
    if (!groupSearchValue) return sortedGroups;

    const searchLower = groupSearchValue.toLowerCase();
    return sortedGroups.filter((group) => {
      return (
        (group.displayName || "").toLowerCase().includes(searchLower) ||
        (group.description || "").toLowerCase().includes(searchLower) ||
        (group.id || "").toLowerCase().includes(searchLower)
      );
    });
  }, [sortedGroups, groupSearchValue]);

  // Filter users based on search
  const filteredInstallationStatus = useMemo(() => {
    if (!userSearchValue) return installationStatus;

    const searchLower = userSearchValue.toLowerCase();
    return installationStatus.filter((status) => {
      return (
        (status.displayName || "").toLowerCase().includes(searchLower) ||
        (status.userPrincipalName || "").toLowerCase().includes(searchLower)
      );
    });
  }, [installationStatus, userSearchValue]);

  const stickyHeaderStyle: React.CSSProperties = {
    position: "sticky",
    top: 0,
    zIndex: 1,
    backgroundColor: "var(--colorNeutralBackground1, #fff)",
    boxShadow: "0 1px 0 0 var(--colorNeutralStroke1, #e5e5e5)",
  };

  const handleRetry = () => {
    if (currentStep === "consent") {
      checkConsentStatus();
    } else if (currentStep === "group-selection") {
      fetchGroups();
    }
  };

  const handleBackToGroupSelection = () => {
    setCurrentStep("group-selection");
    setInstallationStatus([]);
    setGroupMembers([]);
    setUserSearchValue("");
    setSelectedGroupId(""); // Clear selection so user can select a different group
    setGroupSearchValue(""); // Clear search value
  };

  const handleClearGroupSelection = () => {
    setSelectedGroupId("");
    setGroupSearchValue("");
    setInstallationStatus([]);
    setGroupMembers([]);
  };

  return (
    <FluentProvider theme={userTheme}>
      <Dialog open={open} onOpenChange={(_, data) => setOpen(data.open)}>
        <DialogTrigger disableButtonEnhancement>
          <Tooltip content={t("checkDeploymentStatus")} relationship="label">
            <Button
              className="collapsible"
              appearance="secondary"
              style={{
                height: "41px",
                display: "none",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "0 16px",
                borderRadius: "6px",
              }}
            >
              <CheckmarkCircle20Regular />
              <span
                className="spnBtnText"
                style={{
                  fontSize: "14px",
                  fontWeight: "600",
                  whiteSpace: "nowrap",
                }}
              >
                {t("checkDeploymentStatus")}
              </span>
            </Button>
          </Tooltip>
        </DialogTrigger>
        <DialogSurface
          data-check-status-dialog="true"
          style={{ maxWidth: 800, minHeight: 400 }}
        >
          <DialogBody>
            <DialogTitle style={{ position: "relative", padding: "10px 20px", borderBottom: "1px solid #e5e5e5" }}>
              {t("checkStatus")}
              <Button
                appearance="subtle"
                icon={<Dismiss20Regular />}
                aria-label={t("close")}
                onClick={handleClose}
                style={{ 
                  position: "absolute",
                  top: "10px",
                  right: "10px",
                  minWidth: "auto", 
                  width: "32px", 
                  height: "32px", 
                  padding: 0
                }}
              />
            </DialogTitle>
            <DialogContent style={{ padding: 0, maxHeight: "calc(100vh - 120px)", overflowY: "auto" }}>
              {isLoading && !isCheckingStatus && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    padding: "20px",
                  }}
                >
                  <Spinner size="large" label={t("loading")} />
                </div>
              )}

              {error && !isLoading && !isCheckingStatus && (
                <div
                  style={{
                    padding: "10px",
                    backgroundColor: "#fef2f2",
                    color: "#dc2626",
                    borderRadius: "4px",
                    marginBottom: "10px",
                  }}
                >
                  {error}
                  <Button
                    appearance="subtle"
                    size="small"
                    onClick={handleRetry}
                    style={{ marginLeft: "10px" }}
                  >
                    Retry
                  </Button>
                </div>
              )}

              {!isLoading && currentStep === "consent" && !isConsentGranted && !consentGranted && (
                <div style={{ padding: "20px", textAlign: "center" }}>
                  <p>{t("checkStatusConsentMessage")}</p>
                  <Button
                    appearance="primary"
                    onClick={handleGrantConsent}
                    icon={<ArrowUpRight20Regular />}
                    style={{ marginTop: "15px" }}
                  >
                    {t("grantPermissions")}
                  </Button>
                </div>
              )}

              {!isLoading && currentStep === "consent" && consentGranted && (
                <div style={{ padding: "20px", textAlign: "center" }}>
                  <p style={{ color: "#107C10", fontWeight: "600", marginBottom: "15px" }}>
                    Permission granted! Click here to refresh the page.
                  </p>
                  <Button
                    appearance="primary"
                    onClick={handleRefresh}
                    style={{ marginTop: "10px" }}
                  >
                    Refresh
                  </Button>
                </div>
              )}

              {!isLoading &&
                (currentStep === "group-selection" ||
                  currentStep === "checking" ||
                  currentStep === "results") &&
                isConsentGranted && (
                  <div style={{ padding: "20px" }}>
                    {/* Group Selection Section */}
                    <div style={{ marginBottom: "20px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <p style={{ margin: 0, fontWeight: "600" }}>{t("selectGroup")}</p>
                        {groups.length > 0 && (
                          <p style={{ margin: 0, fontSize: "14px", color: tokens.colorNeutralForeground2, fontWeight: "normal" }}>
                            {groups.length} {t("groupsFound")}
                          </p>
                        )}
                      </div>
                      <div className="check-status-group-picker">
                      <Combobox
                        id="checkStatusGroupCombobox"
                        placeholder={t("selectGroup")}
                        positioning={{
                          position: "below",
                          align: "start",
                          fallbackPositions: ["above"],
                          autoSize: "height",
                          overflowBoundary: "window",
                          flipBoundary: "window",
                          overflowBoundaryPadding: 8,
                        }}
                        open={groupComboboxOpen}
                        onOpenChange={(_, data) => {
                          if (isCheckingStatus) {
                            setGroupComboboxOpen(false);
                            return;
                          }
                          setGroupComboboxOpen(data.open);
                        }}
                        value={selectedGroupId ? selectedGroupName : groupSearchValue}
                        disabled={isCheckingStatus}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          if (isCheckingStatus) return;
                          const newValue = e.target.value || "";
                          setGroupSearchValue(newValue);
                          // If user is typing and there's a selection, clear the selection to allow searching
                          if (newValue && selectedGroupId) {
                            const selectedGroupName = groups.find(g => g.id === selectedGroupId)?.displayName || "";
                            // Only clear if the typed value doesn't match the selected group name
                            if (newValue.toLowerCase() !== selectedGroupName.toLowerCase()) {
                              setSelectedGroupId("");
                              setInstallationStatus([]);
                              setGroupMembers([]);
                            }
                          } else if (!newValue) {
                            setSelectedGroupId("");
                            setInstallationStatus([]);
                            setGroupMembers([]);
                          }
                        }}
                        selectedOptions={selectedGroupId ? [selectedGroupId] : []}
                        onOptionSelect={(_, data) => {
                          if (isCheckingStatus) return;
                          if (data.optionValue) {
                            // If selecting a different group, show loading and load data
                            if (data.optionValue !== selectedGroupId) {
                              handleGroupSelect(data.optionValue);
                            }
                            setGroupSearchValue("");
                            setGroupComboboxOpen(false);
                          }
                        }}
                        style={{ width: "100%" }}
                        listbox={{
                          className: "check-status-group-listbox",
                          style: {
                            overflowY: "auto",
                            overflowX: "hidden",
                          },
                        }}
                      >
                        {filteredGroups.map((group) => (
                          <Option key={group.id} value={group.id}>
                            {group.displayName || group.id}
                          </Option>
                        ))}
                      </Combobox>
                      </div>
                      {filteredGroups.length === 0 && groupSearchValue && (
                        <p style={{ marginTop: "10px", color: tokens.colorNeutralForeground2, fontSize: "14px" }}>
                          {t("noGroupsFound")}
                        </p>
                      )}
                    </div>

                    {/* Progress while checking selected group */}
                    {isCheckingStatus && checkProgress && (
                      <div
                        style={{
                          marginTop: "10px",
                          borderTop: "1px solid #e5e5e5",
                          paddingTop: "24px",
                          paddingBottom: "12px",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "10px",
                            gap: "12px",
                          }}
                        >
                          <p style={{ margin: 0, fontWeight: 600, fontSize: "14px" }}>
                            {checkProgress.message}
                          </p>
                          <p style={{ margin: 0, fontSize: "14px", color: tokens.colorNeutralForeground2, whiteSpace: "nowrap" }}>
                            {checkProgress.percent}%
                          </p>
                        </div>
                        <ProgressBar
                          value={checkProgress.percent}
                          max={100}
                          thickness="large"
                        />
                        {checkProgress.detail && (
                          <p
                            style={{
                              margin: "12px 0 0",
                              fontSize: "13px",
                              color: tokens.colorNeutralForeground2,
                              lineHeight: 1.4,
                            }}
                          >
                            {checkProgress.detail}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Results Section - Show when group is selected and results are available */}
                    {!isCheckingStatus && selectedGroupId && installationStatus.length > 0 && (
                      <div style={{ marginTop: "30px", borderTop: "1px solid #e5e5e5", paddingTop: "20px" }}>
                        <div style={{ marginBottom: "15px" }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                            <p style={{ margin: 0, fontWeight: "600" }}>
                              {t("installationStatusResults")} ({installationStatus.length}{" "}
                              {t("users")})
                              {userSearchValue && (
                                <span style={{ color: tokens.colorNeutralForeground2, fontSize: "14px", marginLeft: "10px", fontWeight: "normal" }}>
                                  ({t("showing")} {filteredInstallationStatus.length} {t("of")} {installationStatus.length})
                                </span>
                              )}
                            </p>
                          </div>
                          <Input
                            placeholder={t("searchUsers")}
                            value={userSearchValue}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUserSearchValue(e.target.value || "")}
                            contentBefore={<Search20Regular />}
                            style={{ width: "100%", maxWidth: "400px" }}
                          />
                        </div>
                        {filteredInstallationStatus.length === 0 ? (
                          <div style={{ padding: "20px", textAlign: "center", color: tokens.colorNeutralForeground2 }}>
                            {userSearchValue ? t("noUsersFound") : t("noUsers")}
                          </div>
                        ) : (
                          <div style={{ maxHeight: "400px", overflowY: "auto", overflowX: "auto" }}>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHeaderCell style={stickyHeaderStyle}>{t("name")}</TableHeaderCell>
                                  <TableHeaderCell style={stickyHeaderStyle}>{t("email")}</TableHeaderCell>
                                  <TableHeaderCell style={stickyHeaderStyle}>
                                    {t("installationStatus")}
                                  </TableHeaderCell>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {filteredInstallationStatus.map((status) => (
                                  <TableRow key={status.userId}>
                                    <TableCell 
                                      style={{ 
                                        maxWidth: "200px", 
                                        overflow: "hidden", 
                                        textOverflow: "ellipsis", 
                                        whiteSpace: "nowrap" 
                                      }}
                                    >
                                      <Tooltip content={status.displayName} relationship="label">
                                        <span>{status.displayName}</span>
                                      </Tooltip>
                                    </TableCell>
                                    <TableCell 
                                      style={{ 
                                        maxWidth: "300px", 
                                        overflow: "hidden", 
                                        textOverflow: "ellipsis", 
                                        whiteSpace: "nowrap" 
                                      }}
                                    >
                                      <Tooltip content={status.userPrincipalName} relationship="label">
                                        <span>{status.userPrincipalName}</span>
                                      </Tooltip>
                                    </TableCell>
                                    <TableCell>
                                      {status.installed ? (
                                        <div>
                                          {status.conversation ? (
                                            <span style={{ color: "#107C10" }}>
                                              {t("installed")}
                                            </span>
                                          ) : (
                                            <span style={{ color: "#ca8a04" }}>
                                              {t("awaitingSetup")}
                                            </span>
                                          )}
                                          {status.appNames && status.appNames.length > 0 && (
                                            <div style={{ marginTop: "4px", fontSize: "12px", color: tokens.colorNeutralForeground2 }}>
                                              {status.appNames.map((appName, index) => (
                                                <div key={index} style={{ marginTop: "2px" }}>
                                                  • {appName}
                                                </div>
                                              ))}
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        <span style={{ color: "#dc2626" }}>
                                          {t("notInstalled")}
                                        </span>
                                      )}
                                      {status.error && (
                                        <span
                                          style={{
                                            color: "#dc2626",
                                            fontSize: "12px",
                                            display: "block",
                                          }}
                                        >
                                          {status.error}
                                        </span>
                                      )}
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <ErrorDialogComponent />
    </FluentProvider>
  );
};

export default CheckStatus;
