/* eslint-disable multiline-ternary */
/* eslint-disable indent */
/* eslint-disable react/prop-types */
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import EditIncComp from "./EditIncComp";
import {
  sendSafetyCheckMessage,
  getSafetyCheckProgress,
  processError,
  getRecurringOccurrencesBatch,
} from "../service/botService";
import { useAppContext } from "../context/AppContext";
import IncidentCardFluent from "./IncidentCardFluent";
import { useTranslation } from "../utils/translations";
import { getIncidentTypeLabel } from "../utils/incidentTypeLabel";
import { useErrorHandler } from "../hooks/useErrorHandler";
import getstarted from "../img/getstarted.png";
import HomeBannerFrench from "../img/HomeBannerFrench.png";
import type { OccurrenceData } from "./OccurrenceDropdown";
import { areRunAtEqual } from "./OccurrenceDropdown";

import {
  tokens,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Label,
  Button,
  FluentProvider,
  Spinner,
  SearchBox,
} from "@fluentui/react-components";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import { DocumentText48Regular, SendClock20Regular } from "@fluentui/react-icons";
import {
  getDeliverySummaries,
  type DeliverySummary,
} from "./integrations/devices/deviceApi";

export type Incident = {
  app: any;
  incId: number;
  status: string;
  title: string;
  createdBy: string;
  startDate: string;
  duration: string;
  safe: string[];
  needAssistance: string[];
  notResponded: string[];
  safeCount: number;
  needAssistanceCount: number;
  notRespondedCount: number;
  responsePercentage: string;
  teamName: string;
  membersCount: number;
  messageDeliveredCount: number;
  incTypeId: number;
  notDelivered: string[];
  deliveryInProgress: string[];
  delivered: string[];
  notDeliveredCount: number;
  deliveryInProgressCount: number;
  deliveredCount: number;
  additionalInfo: string;
  travelUpdate: string;
  contactInfo: string;
  situation: string;
  teamId: string;
  incType: string;
  isSavedAsDraft: boolean;
  isSaveAsTemplate: boolean;
  isDrill?: boolean;
  updatedOn: string;
  createByInfo: any;
  userid: any;
  responses: any;
  selectedMembersCount: any;
};

export type incDataType = {
  incidentData: Incident[];
  app: any;
  onDeleteIncident?: (e: any, incId: number) => any;
  onCloseIncident?: (e: any, incId: number) => any;
  onCopyIncident?: (e: any, incId: number) => any;
  onReOpenIncident?: (e: any, incId: number) => any;
  updateUserResponse: (
    response: any,
    cardType: string,
    teamId: string,
    incType: string,
    incId: any,
    resendContext?: {
      incTitle?: string;
      startDate?: string;
      createdByObject?: any;
      notRespondedCount?: number;
      isOccurrenceReadOnly?: boolean;
    },
  ) => void;
  displayDraftInc?: number;
  hideIncidentList?: boolean;
  isLoading?: boolean;
  activeTab: any;
  searchQuery?: string;
};

type IncidentSearchBarProps = {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  matchCount?: number;
};

export const IncidentSearchBar: React.FC<IncidentSearchBarProps> = React.memo(
  ({ searchQuery, onSearchQueryChange, matchCount }) => {
    const userTheme = useTeamsFluentTheme();
    const { t } = useTranslation();
    const searchBoxContainerRef = useRef<HTMLDivElement>(null);
    const searchQueryTrimmed = searchQuery.trim();
    const hasActiveSearch = searchQueryTrimmed.length > 0;

    const searchMatchLabel =
      matchCount === 1
        ? t("incidentSearchOneMatch")
        : t("incidentSearchManyMatches").replace(
            "{count}",
            String(matchCount ?? 0),
          );

    return (
      <FluentProvider theme={userTheme}>
        <div className="incidentSearchRow">
          <div
            ref={searchBoxContainerRef}
            className={
              searchQuery.length > 0
                ? "incidentSearchBox incidentSearchBox--hasValue"
                : "incidentSearchBox"
            }
          >
            <SearchBox
              style={{ width: "100%" }}
              placeholder={t("searchIncidents")}
              aria-label={t("searchIncidents")}
              value={searchQuery}
              onChange={(_, data) => onSearchQueryChange(data.value)}
              dismiss={{ "aria-label": t("clearSearch") }}
              contentAfter={
                hasActiveSearch && matchCount != null ? (
                  <span className="incidentSearchBox__matchCount">
                    {searchMatchLabel}
                  </span>
                ) : undefined
              }
            />
          </div>
        </div>
      </FluentProvider>
    );
  },
);

IncidentSearchBar.displayName = "IncidentSearchBar";

const IncidentList: React.FC<incDataType> = React.memo((prop) => {
  const userTheme = useTeamsFluentTheme();
  const { setShowUserResponsePopup, setHighlightedIncidentId, state } =
    useAppContext();
  const { t, language } = useTranslation();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: prop.teamId,
    userName: state?.botUserInfo?.user_name,
    userAadObjId: state?.botUserInfo?.user_aadobject_id,
  });
  const [showResendSafetyCheck, setShowResendSafetyCheck] = useState(false);
  const [occurrencesByIncId, setOccurrencesByIncId] = useState<
    Record<string, OccurrenceData>
  >({});
  const [occurrencesReloadToken, setOccurrencesReloadToken] = useState(0);
  // Incident › Devices line: { [incId]: {total, sent, failed, pending} } (absent = no devices)
  const [deviceSummaries, setDeviceSummaries] = useState<
    Record<string, DeliverySummary>
  >({});
  const [resendData, setResendData] = useState({
    incId: "",
    teamId: "",
    createdByObject: "",
    notRespondedCount: 0,
    title: "",
    incType: "",
    userid: "",
    incTypeId: "",
  });

  const updateUserResponse = prop.updateUserResponse;
  const clearHighlightedIncident = useCallback(() => {
    setHighlightedIncidentId(null);
  }, [setHighlightedIncidentId]);

  const onCardClick = useCallback(
    (
      e: any,
      response: any,
      cardType: string,
      teamId: string,
      incType: string,
      incId: any,
      options?: { isOccurrenceReadOnly?: boolean },
    ) => {
      setShowUserResponsePopup(true);

      const popUp = document.getElementById("responsePopUp");
      let ctl = e.currentTarget;

      if (ctl.className.indexOf("userResponseCard") === -1) {
        ctl = e.currentTarget.closest(".userResponseCard");
      }

      let color = null;
      if (cardType.toLowerCase().indexOf("need assistance") > -1) {
        color = "#FFEAE9";
      } else if (cardType.toLowerCase().indexOf("not responded") > -1) {
        color = "#FFFFF4";
      } else if (cardType.toLowerCase().indexOf("safe") > -1) {
        color = "#AFE1AF";
      }

      if (color) {
        ctl.style.backgroundColor = color;
      }

      if (ctl.className.indexOf("responsePopActiveCard") > -1) {
        ctl.classList.remove("responsePopActiveCard");
        return;
      }

      const ctlPositionObj = ctl.getBoundingClientRect();
      const x = ctlPositionObj.x;
      const y = ctlPositionObj.y;

      if (
        cardType == "Not Responded" ||
        response == null ||
        response.length == 0
      ) {
        // Handle empty response case
      } else {
        // Handle response case
      }

      const incident = prop.incidentData?.find(
        (inc: Incident) => Number(inc.incId) === Number(incId),
      );
      const dialogContext = incident
        ? {
            incTitle: incident.title,
            startDate: incident.startDate,
            createdByObject: { user_id: "", user_name: incident.createdBy },
            notRespondedCount:
              incident.notRespondedCount ??
              (Array.isArray(response) ? response.length : 0),
            isOccurrenceReadOnly: !!options?.isOccurrenceReadOnly,
          }
        : {
            isOccurrenceReadOnly: !!options?.isOccurrenceReadOnly,
          };
      updateUserResponse(
        response,
        cardType,
        teamId,
        incType,
        incId,
        dialogContext,
      );

      const activeCard = document.getElementsByClassName(
        "responsePopActiveCard",
      );
      if (activeCard != null && activeCard.length > 0) {
        activeCard[0].style.backgroundColor = "#FFF";
        activeCard[0].classList.remove("responsePopActiveCard");
      }
      ctl.classList.add("responsePopActiveCard");
    },
    [setShowUserResponsePopup, updateUserResponse, prop.incidentData],
  );

  const getIncTypeById = useCallback((incTypeId: any) => {
    return getIncidentTypeLabel(incTypeId, t);
  }, [t]);

  const [showProgressPopUp, setShowProgressPopUp] = useState(false);
  const [messageCount, setMessageCount] = useState<number>(0);
  const [deliveredMessageCount, setDeliveredMessageCount] = useState<number>(0);
  const [NewModalMessage, setNewModalMessage] = useState(String);
  const [isStep2, setisStep2] = useState(false);
  const [progressBarNow, setProgressBarNow] = useState<number>(0);
  const searchQuery = prop.searchQuery ?? "";

  const getStartedImageSrc =
    String(language || "")
      .toLowerCase()
      .startsWith("fr")
      ? HomeBannerFrench
      : getstarted;

  const refreshIncList = useCallback(() => {
    try {
      // This will be handled by the context/polling system
      console.log("Refresh incident list requested");
    } catch (err) {
      showError(err, "Error", "Error refreshing incident list");
      processError(err, "", "", resendData.userid, "error in refreshIncList");
    }
  }, [resendData.userid]);

  const handleProgressPopUpClose = useCallback((isRecurringInc = false) => {
    setShowProgressPopUp(false);
  }, []);

  const getMessageType = useCallback(() => {
    let msgType = "";
    switch (resendData.incTypeId.toString()) {
      case "1":
        msgType = "safety check";
        break;
      case "2":
        msgType = "safety alert";
        break;
      case "3":
        msgType = "important bulletin";
        break;
      case "4":
        msgType = "travel advisory";
        break;
      case "5":
        msgType = "stakeholder notice";
        break;
    }
    return msgType;
  }, [resendData.incTypeId]);

  useEffect(() => {
    console.log("Progress popup changed");
    setMessageCount(0);
    setDeliveredMessageCount(0);
  }, [showProgressPopUp]);

  const resendConfirmClick = useCallback(() => {
    setMessageCount(0);
    setDeliveredMessageCount(0);
    if (resendData != null) {
      const incId = resendData.incId;
      const teamid = resendData.teamId;
      const incType = resendData.incType;
      const userid = resendData.userid;
      const createdByObject = resendData.createdByObject;
      const notRespondedCount = resendData.notRespondedCount;
      sendSafetyCheckMessage(
        incId.toString(),
        teamid,
        createdByObject,
        () => {},
        "",
        true,
      );
      setShowProgressPopUp(true);
    }
    setShowResendSafetyCheck(false);
  }, [resendData]);

  const incidentsAfterTypeFilter = useMemo(() => {
    if (!prop.incidentData) return [];

    return prop.incidentData.filter((inc) =>
      prop.displayDraftInc == 1
        ? inc.isSavedAsDraft
        : prop.displayDraftInc == 2
          ? inc.isSaveAsTemplate
          : !inc.isSavedAsDraft && !inc.isSaveAsTemplate,
    );
  }, [prop.incidentData, prop.displayDraftInc]);

  const recurringBatchKey = useMemo(() => {
    return incidentsAfterTypeFilter
      .filter(
        (inc) =>
          inc.incType === "recurringIncident" &&
          !inc.isSavedAsDraft &&
          !inc.isSaveAsTemplate,
      )
      .map((inc) => `${Number(inc.incId)}:${(inc as any).lastRunAt || ""}`)
      .sort()
      .join("|");
  }, [incidentsAfterTypeFilter]);

  useEffect(() => {
    const userId = state?.botUserInfo?.user_aadobject_id;
    if (!recurringBatchKey) {
      setOccurrencesByIncId({});
      return;
    }
    if (!userId) {
      return;
    }

    let cancelled = false;
    const ids = recurringBatchKey
      .split("|")
      .map((part) => Number(part.split(":")[0]))
      .filter((id) => Number.isFinite(id) && id > 0);

    (async () => {
      const data = await getRecurringOccurrencesBatch(ids, userId);
      if (!cancelled) {
        // Merge so we don't briefly lose optimistic deletes if response is slow;
        // server payload is still the source of truth per incident id.
        setOccurrencesByIncId(data || {});
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [recurringBatchKey, state?.botUserInfo?.user_aadobject_id, occurrencesReloadToken]);

  // Device delivery counts for all listed incidents in one call. Refreshed with the list,
  // and every 10 s while any incident still has devices being alerted.
  const deviceIdsKey = useMemo(
    () =>
      prop.displayDraftInc == 1 || prop.displayDraftInc == 2
        ? ""
        : incidentsAfterTypeFilter
            .map((inc) => Number(inc.incId))
            .filter((id) => Number.isFinite(id) && id > 0)
            .join(","),
    [incidentsAfterTypeFilter, prop.displayDraftInc],
  );
  const [deviceRefreshTick, setDeviceRefreshTick] = useState(0);
  useEffect(() => {
    const userId = state?.botUserInfo?.user_aadobject_id;
    if (!deviceIdsKey || !userId) {
      setDeviceSummaries({});
      return;
    }
    let cancelled = false;
    let timer: any;
    getDeliverySummaries(userId, deviceIdsKey.split(",").map(Number))
      .then((data) => {
        if (cancelled) return;
        setDeviceSummaries(data);
        if (Object.values(data).some((d) => d.pending > 0)) {
          timer = setTimeout(() => setDeviceRefreshTick((n) => n + 1), 10000);
        }
      })
      .catch(() => {
        /* devices line is optional: keep the last counts */
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deviceIdsKey, prop.incidentData, deviceRefreshTick, state?.botUserInfo?.user_aadobject_id]);

  const handleOccurrenceDeleted = useCallback(
    (incId: number, deletedRunAt?: string | null) => {
      const key = String(incId);
      // Optimistically remove deleted date from dropdown immediately
      setOccurrencesByIncId((prev) => {
        const current = prev[key] || { lastRunAt: null, occurrences: [] };
        const remaining = (current.occurrences || []).filter(
          (o) => !deletedRunAt || !areRunAtEqual(o.runAt, deletedRunAt),
        );
        const nextLast =
          remaining.find((o) => o.isLatest)?.runAt ||
          remaining[0]?.runAt ||
          null;
        return {
          ...prev,
          [key]: {
            lastRunAt: nextLast,
            occurrences: remaining.map((o) => ({
              ...o,
              isLatest: nextLast != null && areRunAtEqual(o.runAt, nextLast),
            })),
          },
        };
      });
      // Force batch re-fetch (recurringBatchKey may not change when deleting a non-latest run)
      setOccurrencesReloadToken((n) => n + 1);
    },
    [],
  );

  const searchQueryTrimmed = searchQuery.trim();
  const hasActiveSearch = searchQueryTrimmed.length > 0;

  const filteredIncidentsForSearch = useMemo(() => {
    const q = searchQueryTrimmed.toLowerCase();
    return incidentsAfterTypeFilter.filter(
      (inc) => !q || inc.title?.toLowerCase().includes(q),
    );
  }, [incidentsAfterTypeFilter, searchQueryTrimmed]);

  // Memoize incident cards to prevent unnecessary re-renders
  const incidentCards = useMemo(() => {
    return filteredIncidentsForSearch.map((incident: Incident, index: any) => {
        const {
          incId,
          title,
          createdBy,
          startDate,
          notRespondedCount,
          incTypeId,
          teamId,
          incType,
          userid,
        } = incident;

        return (
          <IncidentCardFluent
            key={incId}
            incident={incident}
            occurrenceData={occurrencesByIncId[String(incId)]}
            useBatchedOccurrences
            deviceSummary={deviceSummaries[String(incId)]}
            onDeviceSummaryChange={(sum: DeliverySummary) =>
              setDeviceSummaries((prev) => ({ ...prev, [String(incId)]: sum }))
            }
            onOccurrenceDeleted={handleOccurrenceDeleted}
            onCardClick={onCardClick}
            getIncTypeById={getIncTypeById}
            resendSafetyCheck={() => {
              setShowResendSafetyCheck(true);
              const createdByObject = { user_id: "", user_name: createdBy };
              const resendData: any = {
                incId,
                teamId,
                createdByObject,
                notRespondedCount,
                title,
                incType,
                userid,
                incTypeId,
              };
              setResendData(resendData);
            }}
            hideIncidentList={prop.hideIncidentList}
            onClose={() =>
              prop.onCloseIncident && prop.onCloseIncident(null, incId)
            }
            onCopy={() =>
              prop.onCopyIncident && prop.onCopyIncident(null, incId)
            }
            onDelete={() =>
              prop.onDeleteIncident && prop.onDeleteIncident(null, incId)
            }
            onResponseClick={onCardClick}
            isHighlighted={Number(state.highlightedIncidentId) === Number(incId)}
            onHighlightCleared={clearHighlightedIncident}
            searchHighlight={hasActiveSearch ? searchQueryTrimmed : undefined}
          />
        );
      });
  }, [
    filteredIncidentsForSearch,
    hasActiveSearch,
    searchQueryTrimmed,
    prop.hideIncidentList,
    onCardClick,
    getIncTypeById,
    prop.onCloseIncident,
    prop.onCopyIncident,
    prop.onDeleteIncident,
    state.highlightedIncidentId,
    clearHighlightedIncident,
    occurrencesByIncId,
    handleOccurrenceDeleted,
    deviceSummaries,
  ]);

  const showNoSearchResults =
    hasActiveSearch &&
    incidentsAfterTypeFilter.length > 0 &&
    incidentCards.length === 0;

  return (
    <FluentProvider theme={userTheme}>
      <div
        className={`incidentList ${
          prop.hideIncidentList ? "hideIncidentList" : ""
        }`}
      >
        {prop.isLoading ? (
          <div className="text-center p-3">
            <Spinner size="large" label={t("loading")} />
          </div>
        ) : showNoSearchResults ? (
          <div className="text-center p-5">
            <p style={{ fontSize: "16px", color: tokens.colorNeutralForeground2, margin: 0 }}>
              {t("noIncidentsFound")}
            </p>
          </div>
        ) : (!prop.incidentData || prop.incidentData.length === 0) &&
          prop.activeTab == "liveIncident"&&incidentCards.length === 0 ? (
          <div className="incidentCount">
            <div style={{ margin: "0 12px", textAlign: "center" }}>
              <img
                id="getStartedImg"
                style={{ height: "35vw", marginTop: "50px" }}
                src={getStartedImageSrc}
                alt="Get started"
              />
            </div>
          </div>
        ) : (!incidentCards || incidentCards.length === 0) &&
          prop.activeTab == "draftIncident" &&
          !hasActiveSearch ? (
          <div className="text-center p-5">
            {prop.displayDraftInc == 1 ? (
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
                }}
              >
                <div
                  style={{
                    fontSize: "48px",
                    color: "#9ca3af",
                    marginBottom: "16px",
                  }}
                >
                  <DocumentText48Regular />
                </div>
                <p
                  style={{
                    fontSize: "20px",
                    marginBottom: "8px",
                    fontWeight: "600",
                  }}
                >
                  {t("noDraftIncidents")}
                </p>
                <p style={{ fontSize: "15px", color: "#999", margin: 0 }}>
                  {t("incidentsYouStartCreatingButDontSendWillAppearHere")}
                </p>
              </div>
            ) : prop.displayDraftInc == 2 ? (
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
                }}
              >
                <p
                  style={{
                    fontSize: "16px",
                    marginBottom: "8px",
                    fontWeight: "500",
                  }}
                >
                  {t("noTemplatesAvailable")}
                </p>
                <p style={{ fontSize: "14px", color: "#999", margin: 0 }}>
                  {t("saveAnIncidentAsATemplateToSeeItHere")}
                </p>
              </div>
            ) : (
              <div className="incidentCount">
                <div style={{ margin: "0 12px", textAlign: "center" }}>
                  <img
                    id="getStartedImg"
                    style={{ height: "35vw", marginTop: "50px" }}
                    src={getStartedImageSrc}
                    alt="Get started"
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <>{incidentCards}</>
        )}

        {showResendSafetyCheck && (
          <Dialog
            open={showResendSafetyCheck}
            onOpenChange={(event, data) => setShowResendSafetyCheck(data.open)}
          >
            <DialogSurface
              id="dvsetRecurrance"
              style={{ maxWidth: "30vw", minWidth: "545px" }}
            >
              <DialogBody id="setRecurrence" className="displayCloseIcon">
                <DialogTitle>{t("resendSafetyCheck")}</DialogTitle>
                <DialogContent>
                  {t("areYouSureYouWantToResendThe")}{" "}
                  <b>'{resendData.title}'</b> {t("messageToThe")}{" "}
                  <b>{resendData.notRespondedCount + " "}</b>
                  {t("usersThatHaveNotResponded")}
                </DialogContent>
                <DialogActions>
                  <Button
                    appearance="secondary"
                    id="btnConfirmClose"
                    onClick={() => setShowResendSafetyCheck(false)}
                  >
                    {t("cancel")}
                  </Button>
                  <Button
                    appearance="primary"
                    id="btnNewIncConfirm"
                    onClick={resendConfirmClick}
                  >
                    {t("resendMessage")}
                  </Button>
                </DialogActions>
              </DialogBody>
            </DialogSurface>
          </Dialog>
        )}

        <Dialog
          open={showProgressPopUp}
          onOpenChange={(event, data) => setShowProgressPopUp(data.open)}
        >
          <DialogSurface
            style={{
              width: "92vw",
              maxWidth: "400px",
              padding: "20px 20px 16px",
              borderRadius: "12px",
            }}
          >
            <DialogBody style={{ display: "block" }}>
              <div style={{ display: "flex", gap: "14px", alignItems: "flex-start" }}>
                <div
                  style={{
                    width: "40px",
                    height: "40px",
                    flexShrink: 0,
                    borderRadius: "50%",
                    background: tokens.colorBrandBackground2,
                    color: tokens.colorBrandForeground1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <SendClock20Regular />
                </div>
                <div style={{ minWidth: 0 }}>
                  <DialogTitle
                    style={{
                      fontSize: "16px",
                      fontWeight: 600,
                      lineHeight: "22px",
                      margin: "0 0 4px",
                      color: tokens.colorNeutralForeground1,
                    }}
                  >
                    {t("messageResent")}
                  </DialogTitle>
                  <DialogContent
                    style={{
                      fontSize: "13px",
                      lineHeight: 1.5,
                      color: tokens.colorNeutralForeground2,
                      padding: 0,
                    }}
                  >
                    {t("messagesAreBeingResentToUsers")}
                  </DialogContent>
                </div>
              </div>
              <DialogActions style={{ marginTop: "16px", justifyContent: "flex-end" }}>
                <DialogTrigger disableButtonEnhancement>
                  <Button appearance="primary" size="medium">
                    {t("done")}
                  </Button>
                </DialogTrigger>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      </div>
    </FluentProvider>
  );
});

IncidentList.displayName = "IncidentList";

export default IncidentList;
