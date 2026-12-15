import React, { useState, useRef, useContext } from "react";
import Notification from "./Notification";
import AlertComp from "./AlertComp";
import { updateIncStatus } from "../service/botService";
import {
  tokens, Button, Tooltip } from "@fluentui/react-components";
import { DashboardContext } from "../DashboardNew";
import { processError } from "../service/botService";
import { Dismiss24Regular, ArrowClockwiseRegular } from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import { useErrorHandler } from "../hooks/useErrorHandler";

type closeReopenIncCompType = {
  incId: number;
  incTitle: string;
  status: string;
  incTypeId: number;
  isPastOccurrence?: boolean;
  onStatusChanged?: () => void;
};

const CloseReopenIncComp: React.FC<closeReopenIncCompType> = (props) => {
  const [showCloseAlert, setShowCloseAlert] = useState(false);
  const [showReopenAlert, setShowReopenAlert] = useState(false);
  const [showCannotReopenAlert, setShowCannotReopenAlert] = useState(false);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [notificationText, setNotificationText] = useState<string>("");
  const { t } = useTranslation();
  const dashboardCtx = useContext(DashboardContext);
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: dashboardCtx?.teamId,
    userName: dashboardCtx?.botUserInfo?.user_name,
    userAadObjId: dashboardCtx?.botUserInfo?.user_aadobject_id,
  });

  const tf = (key: string, fallback: string) => {
    const v = t(key);
    return !v || v === key ? fallback : v;
  };

  let userAadObjId = null;
  if (dashboardCtx?.botUserInfo?.user_aadobject_id != null) {
    userAadObjId = dashboardCtx.botUserInfo.user_aadobject_id;
  }

  const incData = useRef({});

  const updateIncidentStatus = (data: closeReopenIncCompType) => {
    try {
      const sucesstxt =
        data.status === "Closed"
          ? t("theIncidentWasClosedSuccessfully").replace(
              "{incidentTitle}",
              data.incTitle,
            )
          : t("theIncidentWasReopenedSuccessfully").replace(
              "{incidentTitle}",
              data.incTitle,
            );

      const failedtxt =
        data.status === "Closed"
          ? t("failedToCloseTheIncident").replace(
              "{incidentTitle}",
              data.incTitle,
            )
          : t("failedToReopenTheIncident").replace(
              "{incidentTitle}",
              data.incTitle,
            );

      updateIncStatus(data.incId, data.status, userAadObjId)
        .then((resp) => {
          if (resp.data) {
            setNotificationText(sucesstxt);
          } else {
            setNotificationText(failedtxt);
          }
          if (
            dashboardCtx &&
            dashboardCtx.refreshIncidentList &&
            typeof dashboardCtx.refreshIncidentList === "function"
          ) {
            dashboardCtx.refreshIncidentList();
          }
          if (
            props.onStatusChanged &&
            typeof props.onStatusChanged === "function"
          ) {
            props.onStatusChanged();
          }
          setShowNotification(true);
        })
        .catch((err) => {
          console.log(err);
          setNotificationText(failedtxt);
          setShowNotification(true);
          showError(
            err,
            "Error",
            `Error ${data.status === "Closed" ? "closing" : "reopening"} incident`,
          );
        });
      if (data.status === "Closed") {
        setShowCloseAlert(false);
      } else {
        setShowReopenAlert(false);
      }
    } catch (err) {
      processError(err, "", "", userAadObjId, "error in updateIncidentStatus");
    }
  };

  const onCloseIncident = (e, incId, incTitle) => {
    incData.current = { incId, incTitle, status: "Closed" };
    setShowCloseAlert(true);
  };

  const onReOpenIncident = (e, incId, incTitle) => {
    if (props.isPastOccurrence) {
      setShowCannotReopenAlert(true);
      return;
    }
    incData.current = { incId, incTitle, status: "In progress" };
    setShowReopenAlert(true);
  };

  const onCancelClick = (data: closeReopenIncCompType) => {
    if (data.status === "Closed") {
      setShowCloseAlert(false);
    } else {
      setShowReopenAlert(false);
    }
  };

  return (
    <>
      {props.status !== "In progress" ? (
        <>
          <Tooltip content={t("reopen")} relationship="label">
            <Button
              className="incopybtn"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                color: tokens.colorNeutralForeground1,
              }}
              appearance="subtle"
              onClick={(event) => {
                onReOpenIncident(event, props.incId, props.incTitle);
              }}
              icon={<ArrowClockwiseRegular />}
            ></Button>
          </Tooltip>
        </>
      ) : (
        <>
          <Tooltip content={t("close")} relationship="label">
            <Button
              className="incopybtn"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
              }}
              data-incid={props.incId}
              onClick={(event) => {
                onCloseIncident(event, props.incId, props.incTitle);
              }}
              appearance="subtle"
              icon={<Dismiss24Regular />}
            ></Button>
          </Tooltip>
        </>
      )}

      <AlertComp
        show={showCloseAlert}
        header={t("closeIncidentQuestion")}
        message={
          props.incTypeId == 1
            ? t("usersWillNotBeAbleToRespondToClosedIncidents")
            : t("areYouSureYouWantToClose")
        }
        showOkBtn={true}
        showCancelBtn={true}
        okBtnText={t("closeIncident")}
        cancelBtnText={t("cancel")}
        data={incData.current}
        onBtnOkClickCallbackFn={updateIncidentStatus}
        onBtnCancelClickCallbackFn={onCancelClick}
      />
      <AlertComp
        show={showReopenAlert}
        header={t("reopenIncidentQuestion")}
        message={
          props.incTypeId == 1
            ? t("usersWillNowBeAbleToRespondToThisIncident")
            : t("areYouSureYouWantToReopenThisIncident")
        }
        showOkBtn={true}
        showCancelBtn={true}
        okBtnText={t("reopenIncident")}
        cancelBtnText={t("cancel")}
        data={incData.current}
        onBtnOkClickCallbackFn={updateIncidentStatus}
        onBtnCancelClickCallbackFn={onCancelClick}
      />
      <AlertComp
        show={showCannotReopenAlert}
        message={tf(
          "thisOccurrenceCannotBeReopenedAnotherInProgress",
          "This occurrence cannot be reopened because another occurrence is currently in progress.",
        )}
        showOkBtn={true}
        showCancelBtn={false}
        okBtnText={t("ok") !== "ok" ? t("ok") : "OK"}
        cancelBtnText={t("cancel")}
        data={{}}
        onBtnOkClickCallbackFn={() => setShowCannotReopenAlert(false)}
      />
      <Notification
        notificationText={notificationText}
        showNotification={showNotification}
        hideNotificationFn={() => {
          setShowNotification(false);
        }}
      ></Notification>
      <ErrorDialogComponent />
    </>
  );
};

export default CloseReopenIncComp;
