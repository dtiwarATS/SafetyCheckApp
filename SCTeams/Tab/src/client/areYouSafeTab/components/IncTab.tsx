import { tokens } from "@fluentui/react-components";
import React, { useState, useEffect, useMemo } from "react";
import { Tab, Nav } from "react-bootstrap";
import IncidentList, { Incident, IncidentSearchBar } from "./Incident";
import NeedAssistanceGrid from "./NeedAssistanceGrid";
import ReportsTab from "./ReportsTab";
import AlertsTabContent from "./AlertsTabContent";
import WeatherAlertsTabContent from "./WeatherAlertsTabContent";
import { useAppContext } from "../context/AppContext";
import { useLoadingStates } from "../context/AppContext";
import { useUserPermissions } from "../context/AppContext";
import { useTranslation } from "../utils/translations";
import { useCreateIncidentPermission } from "../hooks/useCreateIncidentPermission";
import { useRef } from "react";
import SafetyCheckReadyBanner from "./SafetyCheckReadyBanner";
import { usePolling } from "../context/PollingContext";

// Alerts tab shows travel advisories for selected countries (admin only).
interface IncTabProps {
  app: any;
  incidentData: Incident[];
  updateUserResponse: (
    userResponse: any,
    cardType: string,
    teamId: string,
    incType: string,
    incId: any,
    resendContext?: {
      incTitle: string;
      createdByObject: any;
      notRespondedCount: number;
    },
  ) => void;
  defaultIncTab: string;
  AllUserAssistanceData: any[];
  TenantId: boolean;
  userId: string;
  UserTeamData: any[];
  userName: string;
  hideIncidentList: boolean;
  showAssistanceRequestError?: boolean;
  setShowAssistanceRequestError?: (show: boolean) => void;
  teamId?: string;
  allowUsersToSendSosRequest: boolean;
  onOpenGetStartedPanel?: () => void;
}

const IncTab: React.FC<IncTabProps> = React.memo((props) => {
  const { state } = useAppContext();
  const { isIncidentListLoading, isAssistanceDataLoading } = useLoadingStates();
  const { isAdminUser } = useUserPermissions();
  const { t } = useTranslation();
  const polling = usePolling();
  const isCreateIncidentUser = useCreateIncidentPermission(props.teamId);
  const activePanelRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const canSeeAdminTabs = isAdminUser || isCreateIncidentUser;
  const { allowUsersToSendSosRequest } = props;

  const getDefaultTabKey = () => {
    if (!canSeeAdminTabs) {
      return allowUsersToSendSosRequest
        ? props.defaultIncTab || "assistancelist"
        : "";
    }
    const tab =
      props.defaultIncTab || (isAdminUser ? "liveIncident" : "assistancelist");
    if (tab === "assistancelist" && !allowUsersToSendSosRequest) {
      return "liveIncident";
    }
    return tab;
  };

  const [activeTab, setActiveTab] = useState<string>(getDefaultTabKey);

  // SOS requests load only when their tab is shown (clicked or opened as the default tab),
  // not with the dashboard. First load shows the grid's loading state; later visits refresh quietly.
  const sosLoadedRef = React.useRef(false);
  useEffect(() => {
    if (activeTab !== "assistancelist") return;
    const silent = sosLoadedRef.current;
    sosLoadedRef.current = true;
    polling.refreshAssistanceData({ silent }).catch((error) => {
      console.warn("Failed to refresh SOS requests:", error);
    });
    // Only on entering the tab; a data change must not trigger another load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "liveIncident" || activeTab === "draftIncident") {
      return;
    }
    setTimeout(() => {
      const el = activePanelRef.current;
      if (!el) return;
      try {
        (el as any).focus({ preventScroll: true });
      } catch {
        el.focus();
      }
    }, 0);
  }, [activeTab]);

  useEffect(() => {
    if (!canSeeAdminTabs) {
      if (allowUsersToSendSosRequest) {
        setActiveTab("assistancelist");
      }
      return;
    }

    let nextTab = props.defaultIncTab || "liveIncident";
    if (nextTab === "assistancelist" && !allowUsersToSendSosRequest) {
      nextTab = "liveIncident";
    }
    setActiveTab(nextTab);
  }, [props.defaultIncTab, canSeeAdminTabs, allowUsersToSendSosRequest]);

  const filteredLiveIncidents = useMemo(() => {
    if (!props.incidentData) return [];
    return props.incidentData.filter(
      (inc) => !inc.isSavedAsDraft && !inc.isSaveAsTemplate,
    );
  }, [props.incidentData]);

  const filteredDraftIncidents = useMemo(() => {
    if (!props.incidentData) return [];
    return props.incidentData.filter((inc) => inc.isSavedAsDraft);
  }, [props.incidentData]);

  const tenantId =
    props.UserTeamData?.find((t: any) => t.teamId === props.teamId)
      ?.tenant_id ??
    props.UserTeamData?.[0]?.tenant_id ??
    "";

  const getFallbackTabKey = () => {
    if (canSeeAdminTabs) return "liveIncident";
    return allowUsersToSendSosRequest ? "assistancelist" : "";
  };

  const searchSourceIncidents =
    activeTab === "draftIncident"
      ? filteredDraftIncidents
      : filteredLiveIncidents;

  const showIncidentSearch =
    canSeeAdminTabs &&
    !isIncidentListLoading &&
    (activeTab === "liveIncident" || activeTab === "draftIncident") &&
    searchSourceIncidents.length > 0;

  useEffect(() => {
    if (!showIncidentSearch) {
      setSearchQuery("");
    }
  }, [showIncidentSearch]);
  const searchQueryTrimmed = searchQuery.trim();
  const searchMatchCount = searchQueryTrimmed
    ? searchSourceIncidents.filter((inc) =>
        inc.title?.toLowerCase().includes(searchQueryTrimmed.toLowerCase()),
      ).length
    : undefined;

  if (!canSeeAdminTabs && !allowUsersToSendSosRequest) {
    return (
      <div
        className="incTabContainer"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flex: 1,
          padding: "48px 24px",
          textAlign: "center",
        }}
      >
        <p
          style={{
            color: tokens.colorNeutralForeground2,
            fontSize: 16,
            maxWidth: 480,
            margin: 0,
          }}
        >
          {t("sosRequestsNotEnabled")}
        </p>
      </div>
    );
  }

  return (
    <div className="incTabContainer">
      <Tab.Container
        id="incTab"
        activeKey={activeTab}
        onSelect={(key) => {
          const nextKey = key || getFallbackTabKey();
          setActiveTab(nextKey);
        }}
      >
        <div className="incTabToolbar dashboardTab">
          <Nav variant="tabs" className="incTabToolbarNav" role="tablist">
            {canSeeAdminTabs && (
              <Nav.Item>
                <Nav.Link eventKey="liveIncident">{t("incidents")}</Nav.Link>
              </Nav.Item>
            )}
            {canSeeAdminTabs && (
              <Nav.Item>
                <Nav.Link eventKey="draftIncident">{t("drafts")}</Nav.Link>
              </Nav.Item>
            )}
            {isAdminUser && (
              <Nav.Item>
                <Nav.Link eventKey="alerts">{t("travelAlerts")}</Nav.Link>
              </Nav.Item>
            )}
            {isAdminUser && (
              <Nav.Item>
                <Nav.Link eventKey="weatherAlerts">
                  {t("weatherAlerts")}
                </Nav.Link>
              </Nav.Item>
            )}
            {allowUsersToSendSosRequest && (
              <Nav.Item>
                <Nav.Link eventKey="assistancelist">
                  {t("sosRequests")}
                </Nav.Link>
              </Nav.Item>
            )}
            {isAdminUser && (
              <Nav.Item>
                <Nav.Link eventKey="reports">{t("reports")}</Nav.Link>
              </Nav.Item>
            )}
          </Nav>
          {showIncidentSearch && (
            <IncidentSearchBar
              searchQuery={searchQuery}
              onSearchQueryChange={setSearchQuery}
              matchCount={searchMatchCount}
            />
          )}
        </div>

        <Tab.Content className="incTabContent mb-3">
          {canSeeAdminTabs && (
            <Tab.Pane eventKey="liveIncident">
              <div
                ref={activeTab === "liveIncident" ? activePanelRef : null}
                tabIndex={-1}
                role="region"
                aria-label={t("incidents")}
                style={{ outline: "none" }}
              >
                <IncidentList
                  {...props}
                  incidentData={filteredLiveIncidents}
                  displayDraftInc={3}
                  hideIncidentList={props.hideIncidentList}
                  isLoading={isIncidentListLoading}
                  activeTab={activeTab}
                  searchQuery={searchQuery}
                />
                {/* <div style={{ marginTop: 18 }}>
                  <SafetyCheckReadyBanner userId={props.userId} />
                </div> */}
              </div>
            </Tab.Pane>
          )}

          {canSeeAdminTabs && (
            <Tab.Pane eventKey="draftIncident">
              <div
                ref={activeTab === "draftIncident" ? activePanelRef : null}
                tabIndex={-1}
                role="region"
                aria-label={t("drafts")}
                style={{ outline: "none" }}
              >
                <IncidentList
                  {...props}
                  incidentData={filteredDraftIncidents}
                  displayDraftInc={1}
                  hideIncidentList={props.hideIncidentList}
                  activeTab={activeTab}
                  searchQuery={searchQuery}
                />
              </div>
            </Tab.Pane>
          )}

          {isAdminUser && (
            <Tab.Pane eventKey="alerts">
              <div
                className="alerts-tab-pane-inner"
                ref={activeTab === "alerts" ? activePanelRef : null}
                tabIndex={-1}
                role="region"
                aria-label={t("travelAlerts")}
              >
                <AlertsTabContent
                  teamId={props.teamId || ""}
                  userId={props.userId}
                  tenantId={tenantId}
                />
              </div>
            </Tab.Pane>
          )}

          {isAdminUser && (
            <Tab.Pane eventKey="weatherAlerts">
              <div
                className="alerts-tab-pane-inner"
                ref={activeTab === "weatherAlerts" ? activePanelRef : null}
                tabIndex={-1}
                role="region"
                aria-label={t("weatherAlerts")}
              >
                <WeatherAlertsTabContent
                  teamId={props.teamId || ""}
                  userId={props.userId}
                  tenantId={tenantId}
                />
              </div>
            </Tab.Pane>
          )}

          {allowUsersToSendSosRequest && (
            <Tab.Pane eventKey="assistancelist">
              <div
                id="sosRequestsTabPanelRoot"
                ref={activeTab === "assistancelist" ? activePanelRef : null}
                tabIndex={-1}
                role="region"
                aria-label={t("sosRequests")}
                style={{ outline: "none" }}
              >
                <NeedAssistanceGrid
                  {...props}
                  displayDraftInc={4}
                  isLoading={isAssistanceDataLoading}
                  showAssistanceRequestError={props.showAssistanceRequestError}
                  setShowAssistanceRequestError={
                    props.setShowAssistanceRequestError
                  }
                />
              </div>
            </Tab.Pane>
          )}

          {isAdminUser && (
            <Tab.Pane eventKey="reports">
              <div
                ref={activeTab === "reports" ? activePanelRef : null}
                tabIndex={-1}
                role="region"
                aria-label={t("reports")}
                style={{ outline: "none" }}
              >
                <ReportsTab
                  incidentData={props.incidentData}
                  userId={props.userId}
                />
              </div>
            </Tab.Pane>
          )}
        </Tab.Content>
      </Tab.Container>
    </div>
  );
});

IncTab.displayName = "IncTab";

export default IncTab;
