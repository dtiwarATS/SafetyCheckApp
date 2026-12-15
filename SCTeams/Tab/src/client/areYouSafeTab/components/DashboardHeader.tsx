/**
 * Dashboard Header Component
 * Extracted from DashboardNew.tsx lines 1290-1604
 * Handles top navigation and action buttons
 */

import React, { useCallback, useRef, useState } from "react";
import { Navbar, Nav, Button } from "react-bootstrap";
import Container from "react-bootstrap/Container";
import {
  Add16Filled,
  Add20Filled,
  AddCircleRegular,
  Dismiss20Regular,
  Open24Filled,
  Warning16Regular,
  Warning20Regular,
  ChevronLeft20Regular,
  ArrowSync24Regular,
  CheckmarkCircle20Regular,
} from "@fluentui/react-icons";
import {
  tokens,
  Dialog,
  DialogTrigger,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  Spinner,
  Tooltip,
  Button as FluentButton,
} from "@fluentui/react-components";
import { useAppContext } from "../context/AppContext";
import { useUserPermissions } from "../context/AppContext";
import Settings from "./Settings";
import Help from "./Help";
import CreateIncidentUi from "./CreateIncidentUI";
import { useTranslation } from "../utils/translations";
import sos from "../img/sos.png";
import * as CryptoJS from "crypto-js";
import { tabConfig } from "../tabConfig";
import { cleanupCache } from "../utils/apiCache";
import { localStorageCache } from "../utils/localStorageCache";
import { useCreateIncidentPermission } from "../hooks/useCreateIncidentPermission";
import LocationDropdown from "./LocationDropdown";
import { isAllowUsersToSendSosRequestForTeam } from "../utils/teamSosSettings";
import { useIsSubscriptionOrTrialExpired } from "../hooks/useIsSubscriptionOrTrialExpired";

interface DashboardHeaderProps {
  teamId: string;
  userId: string;
  onNeedAssistanceClick: () => void;
  onBtnCreateIncidentClick: (
    showModal: boolean,
    isCopyInc?: boolean,
    incId?: number,
    incTypeId?: number,
    draftIncident?: boolean,
    isSaveAsTemplate?: boolean,
  ) => void;
  onBackToIncidentsClick?: () => void;
  onViewSOSRequestsClick?: () => void;
  btnVariant: string;
  incTemplateData: any[];
  botUserInfo: any;
  incMsgType: string;
  isCopyIncRef: React.MutableRefObject<boolean>;
  isDraftIncidentRef: React.MutableRefObject<boolean>;
  incIdRef: React.MutableRefObject<number>;
  copyIncTypeIdRef: React.MutableRefObject<number>;
  isSafetyOfficerDataLoaded?: boolean;
  showNSSpinner?: boolean;
  isSubscriptionOrTrialExpired?: boolean;
  openedInBrowser?: boolean;
}

const DashboardHeader: React.FC<DashboardHeaderProps> = ({
  teamId,
  userId,
  onNeedAssistanceClick,
  onBtnCreateIncidentClick,
  onBackToIncidentsClick,
  onViewSOSRequestsClick,
  btnVariant,
  incTemplateData,
  botUserInfo,
  incMsgType,
  isCopyIncRef,
  isDraftIncidentRef,
  incIdRef,
  copyIncTypeIdRef,
  isSafetyOfficerDataLoaded = true,
  showNSSpinner = false,
  isSubscriptionOrTrialExpired: isSubscriptionOrTrialExpiredProp,
  openedInBrowser = false,
}) => {
  const { state, setHideNewCreateIncidentForm, setShowCreateIncident } =
    useAppContext();
  const { isAdminUser } = useUserPermissions();
  const { t } = useTranslation();
  const isCreateIncidentUser = useCreateIncidentPermission(teamId);
  const isSubscriptionOrTrialExpiredFromHook = useIsSubscriptionOrTrialExpired();
  const isSubscriptionOrTrialExpired =
    isSubscriptionOrTrialExpiredProp ?? isSubscriptionOrTrialExpiredFromHook;
  const subscriptionDisabledTooltip =
    t("renewalBannerExpired") || t("trialBannerExpired");
  const [showCreateIncidentTooltip, setShowCreateIncidentTooltip] =
    useState(false);
  const [showGenerateCodeModal, setShowGenerateCodeModal] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [isLoadingCode, setIsLoadingCode] = useState(false);
  const [generateCodeError, setGenerateCodeError] = useState<string | null>(
    null,
  );
  const hasUnsavedCreateIncidentChangesRef = useRef(false);
  const [
    showDiscardCreateIncidentConfirm,
    setShowDiscardCreateIncidentConfirm,
  ] = useState(false);

  const closeCreateIncidentDialog = useCallback(() => {
    hasUnsavedCreateIncidentChangesRef.current = false;
    setShowDiscardCreateIncidentConfirm(false);
    setHideNewCreateIncidentForm(false);
    setShowCreateIncident(false);
    onBtnCreateIncidentClick(false, false, -1, 1, false);
  }, [
    onBtnCreateIncidentClick,
    setHideNewCreateIncidentForm,
    setShowCreateIncident,
  ]);

  const requestCloseCreateIncident = useCallback(() => {
    if (hasUnsavedCreateIncidentChangesRef.current) {
      setShowDiscardCreateIncidentConfirm(true);
      return;
    }
    closeCreateIncidentDialog();
  }, [closeCreateIncidentDialog]);

  const closeGenerateCodeModal = useCallback(() => {
    setShowGenerateCodeModal(false);
    setGeneratedCode(null);
    setGenerateCodeError(null);
  }, []);

  const silentCreateIncident =
    state.showCreateIncident && !state.hideNewCreateIncidentForm;

  const createIncidentUiElement = (showPopup: boolean) => (
    <CreateIncidentUi
      showPopup={showPopup}
      teamId={teamId}
      userId={userId}
      finalArray={incTemplateData}
      isCopy={isCopyIncRef.current}
      isSavedAsDraft={isDraftIncidentRef.current}
      incId={incIdRef.current}
      copyIncTypeId={copyIncTypeIdRef.current}
      openIncModalCallbackFn={onBtnCreateIncidentClick}
      botUserInfo={botUserInfo}
      incMsgType={incMsgType}
      onDirtyChange={(dirty: boolean) => {
        hasUnsavedCreateIncidentChangesRef.current = dirty;
      }}
      incActionBtnOnclick={function (any: any): void {
        throw new Error("Function not implemented.");
      }}
      incDataObj={undefined}
      membercount={function (any: any): void {
        throw new Error("Function not implemented.");
      }}
    />
  );

  const fetchGenerateCode = useCallback(async () => {
    setIsLoadingCode(true);
    setGenerateCodeError(null);
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/generate-login-code`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Failed to generate code");
      if (!data.success || !data.code) throw new Error("Invalid response");
      setGeneratedCode(data.code);
    } catch (err: unknown) {
      setGenerateCodeError(
        err instanceof Error ? err.message : "Failed to generate code",
      );
    } finally {
      setIsLoadingCode(false);
    }
  }, [userId]);

  const handleGenerateCodeClick = useCallback(() => {
    setShowGenerateCodeModal(true);
    setGeneratedCode(null);
    setGenerateCodeError(null);
    fetchGenerateCode();
  }, [fetchGenerateCode]);

  const goToWebsite = useCallback(() => {
    if (isSubscriptionOrTrialExpired) {
      return;
    }
    // Retired: "open in browser" link (it carried userId/teamId encrypted with a key shipped in
    // the bundle). The tab only works inside Teams now.
    const teamusrId = "";
    const url = `${tabConfig.tabURL || ""}/#${teamusrId}`;
    const newTab = window.open(url, "_blank", "noopener,noreferrer");
    if (newTab) newTab.opener = null;
  }, [teamId, userId, isSubscriptionOrTrialExpired]);

  const handleClearCacheAndReload = useCallback(() => {
    // Clear all caches
    console.log("🗑️ Clearing all caches...");
    cleanupCache(); // Clears apiCache and requestDeduplicator
    localStorageCache.clearAll(); // Clears all localStorage cache
    try {
      localStorage.removeItem("safetyBot_installedInTeam");
    } catch {
      // ignore
    }

    console.log("✅ All caches cleared. Reloading page...");

    // Reload the page to refresh all data
    window.location.reload();
  }, []);

  const tenantId =
    state.userTeamData?.find((t: any) => t.teamId === teamId)?.tenant_id ??
    state.userTeamData?.[0]?.tenant_id ??
    "";

  const allowUsersToSendSosRequest = isAllowUsersToSendSosRequestForTeam(
    state.userTeamData,
    teamId,
    state
  );

  const sosDisabled =
    !isSafetyOfficerDataLoaded ||
    showNSSpinner ||
    isSubscriptionOrTrialExpired;
  const createIncidentDisabled = isSubscriptionOrTrialExpired;
  const showOpenInBrowser = !openedInBrowser;

  return (
    <div
      className="dashboard-header-sticky"
      style={{
        backgroundColor: tokens.colorNeutralBackground1,
        boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
        position: "relative",
        zIndex: 10,
        borderRadius: "16px",
        marginLeft: "10px",
        marginRight: "10px",
        marginTop: "10px",
      }}
    >
      {/* Header Section */}
      <div
        className="dashboard-header-top-row"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "15px 20px",
          backgroundColor: tokens.colorNeutralBackground1,
          borderRadius: "16px",
        }}
      >
        {/* Left: Back to Incidents / View SOS Requests Button - Visible when needAssistance is true */}
        <div
          className="dashboard-header-left"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          {!state.needAssistance && (
            <LocationDropdown teamId={teamId} userAadObjId={userId} />
          )}
          {state.needAssistance && (
            <>
              {isAdminUser && onBackToIncidentsClick && (
                <Button
                tabIndex={0}
                aria-label={t("backToIncidents")}
                  variant="link"
                  size="sm"
                  onClick={onBackToIncidentsClick}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "0",
                    color: "#0078D4",
                    textDecoration: "none",
                    backgroundColor: "transparent",
                   // border: "none",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                >
                  <ChevronLeft20Regular style={{ fontSize: "20px" }} />
                  <span>{t("backToIncidents")}</span>
                </Button>
              )}
              {!isAdminUser &&
                allowUsersToSendSosRequest &&
                onViewSOSRequestsClick && (
                <Button
                  variant="link"
                  size="sm"
                  onClick={onViewSOSRequestsClick}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "0",
                    color: "#0078D4",
                    textDecoration: "none",
                    backgroundColor: "transparent",
                    border: "none",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                >
                  <ChevronLeft20Regular style={{ fontSize: "20px" }} />
                  <span>{t("viewSOSRequests")}</span>
                </Button>
              )}
            </>
          )}
        </div>

        {/* Right: Action Buttons */}
        <div
          className="dashboard-header-actions"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          {/* Settings - visible for all users; non-admins see language preference only */}
          <Settings
            userId={userId}
            userName={botUserInfo?.user_name}
            teamId={teamId}
            disabled={isSubscriptionOrTrialExpired}
            disabledTooltip={subscriptionDisabledTooltip}
            onClose={() => {
              console.log("Settings closed");
            }}
          />

          {/* Open in Browser - hidden after the browser site link loads the tab */}
          {/* Retired: the browser link let anyone open the dashboard as any user. */}
          {false && showOpenInBrowser && (
          <Tooltip
            content={
              isSubscriptionOrTrialExpired
                ? subscriptionDisabledTooltip
                : t("openInBrowser")
            }
            relationship="label"
          >
            <span
              style={{
                display: "inline-flex",
                cursor: isSubscriptionOrTrialExpired ? "not-allowed" : "pointer",
              }}
            >
              <Button
                className="topNavBarBtnLight"
                variant="outline-secondary"
                size="sm"
                data-track-module="Header"
                data-track-action="Open in Browser"
                onClick={goToWebsite}
                disabled={isSubscriptionOrTrialExpired}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "41px",
                  height: "41px",
                  padding: 0,
                  backgroundColor: tokens.colorNeutralBackground1,
                  borderColor: tokens.colorNeutralBackground1,
                  minWidth: "41px",
                  opacity: isSubscriptionOrTrialExpired ? 0.45 : 1,
                  pointerEvents: isSubscriptionOrTrialExpired ? "none" : "auto",
                }}
              >
                <Open24Filled style={{ fontSize: "20px", color: tokens.colorNeutralForeground1 }} />
              </Button>
            </span>
          </Tooltip>
          )}

          {/* Help - Visible for all users */}
          <Help
            userId={userId}
            userName={botUserInfo?.user_name}
            teamId={botUserInfo?.team_id}
            tenantId={tenantId}
          />

          {/* Clear Cache and Reload - Visible for all users */}
          <Tooltip
            content={t("clearCacheAndReload") || "Clear Cache and Reload"}
            relationship="label"
          >
            <Button
              className="topNavBarBtnLight"
              variant="outline-secondary"
              size="sm"
              data-track-module="DashboardHeader"
              data-track-action="Clear Cache and Reload"
              onClick={handleClearCacheAndReload}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: "41px",
                height: "41px",
                padding: 0,
                backgroundColor: tokens.colorNeutralBackground1,
                borderColor: tokens.colorNeutralBackground1,
                minWidth: "41px",
              }}
            >
              <ArrowSync24Regular style={{ fontSize: "20px", color: tokens.colorNeutralForeground1 }} />
            </Button>
          </Tooltip>

          {allowUsersToSendSosRequest && (
            <Tooltip
              content={
                isSubscriptionOrTrialExpired
                  ? subscriptionDisabledTooltip
                  : t("sendSOSAlerts")
              }
              relationship="label"
            >
              <span
                style={{
                  display: "inline-flex",
                  cursor: sosDisabled ? "not-allowed" : "pointer",
                }}
              >
                <Button
                  className="collapsible"
                  variant="danger"
                  size="sm"
                  data-track-module="Header"
                  data-track-action="SOS - I Need Assistance"
                  onClick={onNeedAssistanceClick}
                  disabled={sosDisabled}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                    backgroundColor:
                      !sosDisabled && isSafetyOfficerDataLoaded
                        ? "#d9381e"
                        : "#cccccc",
                    border: "none",
                    height: "41px",
                    padding: "0 16px",
                    borderRadius: "6px",
                    opacity: sosDisabled ? 0.6 : 1,
                    pointerEvents: sosDisabled ? "none" : "auto",
                  }}
                >
                  <Warning20Regular color="#fff" />

                  <span
                    className="spnBtnText"
                    style={{
                      fontSize: "14px",
                      fontWeight: "600",
                      color: "#fff",
                      textTransform: "none",
                    }}
                  >
                    {t("sosINeedAssistance")}
                  </span>
                </Button>
              </span>
            </Tooltip>
          )}

          {/* Create Incident - Admin or iscreateIncidentUser */}
          {(isAdminUser || isCreateIncidentUser) && silentCreateIncident && (
            <div
              aria-hidden
              style={{
                position: "fixed",
                width: 0,
                height: 0,
                overflow: "hidden",
                opacity: 0,
                pointerEvents: "none",
              }}
            >
              {createIncidentUiElement(true)}
            </div>
          )}
          {(isAdminUser || isCreateIncidentUser) && (
            <>
              {createIncidentDisabled ? (
                <Tooltip
                  content={subscriptionDisabledTooltip}
                  relationship="label"
                >
                  <span
                    style={{
                      display: "inline-flex",
                      cursor: "not-allowed",
                      pointerEvents: "auto",
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                  >
                    <FluentButton
                      appearance="primary"
                      className="collapsible"
                      data-track-module="Header"
                      data-track-action="Create Incident"
                      icon={<Add20Filled />}
                      disabled
                      style={{
                        height: "41px",
                        padding: "0 16px",
                        borderRadius: "8px",
                        fontSize: 14,
                        fontWeight: 600,
                        opacity: 0.6,
                        pointerEvents: "none",
                      }}
                    >
                      <span className="spnBtnText" style={{ whiteSpace: "nowrap" }}>
                        {t("createIncident")}
                      </span>
                    </FluentButton>
                  </span>
                </Tooltip>
              ) : (
                <Dialog
                  open={state.hideNewCreateIncidentForm}
                  onOpenChange={(event, data) => {
                    setShowCreateIncidentTooltip(false);
                    if (data.open) {
                      hasUnsavedCreateIncidentChangesRef.current = false;
                      setHideNewCreateIncidentForm(true);
                      return;
                    }

                    requestCloseCreateIncident();
                  }}
                >
                  <DialogTrigger disableButtonEnhancement>
                    <Tooltip
                      content={t("reportANewIncident")}
                      relationship="label"
                      visible={showCreateIncidentTooltip}
                    >
                      <FluentButton
                        appearance="primary"
                        className="collapsible"
                        data-track-module="Header"
                        data-track-action="Create Incident"
                        icon={<Add20Filled />}
                        style={{
                          height: "41px",
                          padding: "0 16px",
                          borderRadius: "8px",
                          fontSize: 14,
                          fontWeight: 600,
                        }}
                        onMouseEnter={() => setShowCreateIncidentTooltip(true)}
                        onMouseLeave={() => setShowCreateIncidentTooltip(false)}
                        onFocus={(event) => {
                          // Dialog close restores focus here programmatically.
                          // That is not a hover or keyboard visit, so keep the tooltip hidden.
                          if (event.currentTarget.matches(":focus-visible")) {
                            setShowCreateIncidentTooltip(true);
                          } else {
                            setShowCreateIncidentTooltip(false);
                          }
                        }}
                        onBlur={() => setShowCreateIncidentTooltip(false)}
                        onClick={() => {
                          setShowCreateIncidentTooltip(false);
                          hasUnsavedCreateIncidentChangesRef.current = false;
                          onBtnCreateIncidentClick(true, false, -1, 1, false);
                        }}
                      >
                        <span className="spnBtnText" style={{ whiteSpace: "nowrap" }}>
                          {t("createIncident")}
                        </span>
                      </FluentButton>
                    </Tooltip>
                  </DialogTrigger>
                  <DialogSurface
                    id="incDialogSurface"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      padding: 0,
                      overflow: "hidden",
                      maxHeight: "95vh",
                    }}
                  >
                    <DialogBody
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        flex: "1 1 auto",
                        minHeight: 0,
                        maxHeight: "none",
                        overflow: "hidden",
                        gap: 0,
                      }}
                    >
                      <DialogTitle
                        className="TitleBorder"
                        style={{
                          position: "relative",
                          padding: "23px 23px 23px 23px",
                          textAlign: "center",
                          color: "white",
                          backgroundColor: "#444791",
                          borderTopLeftRadius: "0.5rem",
                          borderTopRightRadius: "0.5rem",
                          fontWeight: "normal",
                          fontSize: "14px",
                          flexShrink: 0,
                        }}
                      >
                        <button
                          type="button"
                          aria-label={t("close") || "Close"}
                          onClick={requestCloseCreateIncident}
                          style={{
                            cursor: "pointer",
                            position: "absolute",
                            top: "50%",
                            transform: "translateY(-50%)",
                            right: "15px",
                            fontSize: "18px",
                            fontWeight: "bold",
                            color: "#fff",
                            background: "transparent",
                            border: 0,
                            padding: 0,
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </DialogTitle>
                      {/* Plain div avoids Fluent DialogContent's overflow-y:auto +
                          padding/margin focus-ring, which creates a phantom scrollbar. */}
                      <div
                        id="incDialogContent"
                        style={{
                          flex: "1 1 auto",
                          minHeight: 0,
                          overflowX: "hidden",
                          overflowY: "auto",
                          backgroundColor: "#f5f5f5",
                        }}
                      >
                        {!silentCreateIncident &&
                          createIncidentUiElement(state.showCreateIncident)}
                      </div>
                    </DialogBody>
                  </DialogSurface>
                </Dialog>
              )}
            </>
          )}
        </div>
      </div>

      {/* Generate Code Modal */}
      <Dialog
        open={showGenerateCodeModal}
        onOpenChange={(_, data) => {
          if (!data.open) closeGenerateCodeModal();
        }}
      >
        <DialogSurface
          style={{
            maxWidth: "400px",
            borderRadius: "8px",
          }}
        >
          <DialogBody>
            <DialogTitle
              style={{
                position: "relative",
                padding: "16px 20px",
                textAlign: "center",
                borderBottom: "1px solid #e5e5e5",
                fontWeight: 600,
                fontSize: "16px",
              }}
            >
              Generated Code
              <FluentButton
                appearance="subtle"
                icon={<Dismiss20Regular />}
                aria-label="Close"
                onClick={closeGenerateCodeModal}
                style={{
                  position: "absolute",
                  top: "50%",
                  transform: "translateY(-50%)",
                  right: "12px",
                  minWidth: "auto",
                  width: "32px",
                  height: "32px",
                  padding: 0,
                }}
              />
            </DialogTitle>
            <DialogContent
              style={{
                padding: "24px 20px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "120px",
              }}
            >
              {isLoadingCode && (
                <Spinner size="large" label="Generating code..." />
              )}
              {!isLoadingCode && generateCodeError && (
                <div
                  style={{
                    textAlign: "center",
                    color: "#d13438",
                    marginBottom: "16px",
                  }}
                >
                  {generateCodeError}
                </div>
              )}
              {!isLoadingCode && generateCodeError && (
                <FluentButton
                  appearance="primary"
                  onClick={fetchGenerateCode}
                  disabled={isLoadingCode}
                >
                  Retry
                </FluentButton>
              )}
              {!isLoadingCode && generatedCode && !generateCodeError && (
                <>
                  <span
                    style={{
                      fontSize: "2.5rem",
                      fontWeight: 700,
                      color: "#0078D4",
                      letterSpacing: "0.1em",
                    }}
                  >
                    {generatedCode}
                  </span>
                  <p
                    style={{
                      marginTop: "12px",
                      marginBottom: 0,
                      fontSize: "13px",
                      color: "#616161",
                      textAlign: "center",
                    }}
                  >
                    This code will be valid for 10 mins only
                  </p>
                </>
              )}
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      {/* Discard unsaved New Incident changes confirmation */}
      <Dialog
        open={showDiscardCreateIncidentConfirm}
        onOpenChange={(_, data) => {
          if (!data.open) setShowDiscardCreateIncidentConfirm(false);
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>
              {t("discardChangesTitle") || "Discard changes?"}
            </DialogTitle>
            <DialogContent>
              {t("areYouSureYouWantToDiscardChanges") ||
                "You have unsaved changes. Are you sure you want to discard them?"}
            </DialogContent>
            <DialogActions>
              <FluentButton
                appearance="secondary"
                onClick={() => setShowDiscardCreateIncidentConfirm(false)}
              >
                {t("keepEditing") || "Keep editing"}
              </FluentButton>
              <FluentButton
                appearance="primary"
                onClick={closeCreateIncidentDialog}
              >
                {t("discard") || "Discard"}
              </FluentButton>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </div>
  );
};

DashboardHeader.displayName = "DashboardHeader";

export default DashboardHeader;
