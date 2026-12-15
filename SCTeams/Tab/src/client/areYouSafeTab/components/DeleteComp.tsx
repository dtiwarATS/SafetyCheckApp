import React, { useState, useRef, useContext } from "react";
import * as Icon from "react-bootstrap-icons";
import Notification from "./Notification";
import AlertComp from "./AlertComp";
import { deleteIncident, deleteOccurrence } from "../service/botService";
import { useAppContext } from "../context/AppContext";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Tooltip,
} from "@fluentui/react-components";
import { Delete24Regular } from "@fluentui/react-icons";
import { cacheInvalidation } from "../utils/apiCache";
import { useTranslation } from "../utils/translations";
import { useErrorHandler } from "../hooks/useErrorHandler";
import { DashboardContext } from "../DashboardNew";

type deleteIconType = {
  incId: number;
  incTitle: string;
  isTemplate?: boolean;
  onDeleteTempalteCallback: () => void;
  status: string;
  isRecurring?: boolean;
  selectedRunAt?: string | null;
  lastRunAt?: string | null;
  onOccurrenceDeletedCallback?: (deletedRunAt?: string | null) => void;
};

const DeleteComp: React.FC<deleteIconType> = (props) => {
  const [showDeleteAlert, setShowDeleteAlert] = useState(false);
  const [showRecurringDeleteDialog, setShowRecurringDeleteDialog] =
    useState(false);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [notificationText, setNotificationText] = useState<string>("");
  const { t } = useTranslation();
  const appContext = useAppContext();
  const dashboardCtx = useContext(DashboardContext);

  const tf = (key: string, fallback: string) => {
    const v = t(key);
    return !v || v === key ? fallback : v;
  };

  if (!appContext) {
    console.error(
      "AppContext is not available - component may not be wrapped in AppProvider",
    );
    return null;
  }

  const { state, setIncidentList, markIncidentDeleted } = appContext;
  const userAadObjId =
    state?.botUserInfo?.user_aadobject_id ||
    dashboardCtx?.botUserInfo?.user_aadobject_id ||
    null;
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: state?.botUserInfo?.team_id || dashboardCtx?.teamId,
    userName:
      state?.botUserInfo?.user_name || dashboardCtx?.botUserInfo?.user_name,
    userAadObjId,
  });
  const incData = useRef({});
  const occurrenceRunAtRef = useRef<string | null>(null);

  const removeIncidentFromList = (incId: number) => {
    if (!state) {
      console.error("AppContext state is not available");
      return;
    }
    const normalizeIncId = (id: any) => (id != null ? Number(id) : null);
    const deletedIncId = normalizeIncId(incId);
    const filter =
      state.incidentList?.filter(
        (item) => normalizeIncId(item.incId) !== deletedIncId,
      ) || [];
    setIncidentList(filter);
    markIncidentDeleted(incId);
    cacheInvalidation.invalidateIncidents();
  };

  const refreshList = () => {
    if (
      dashboardCtx &&
      dashboardCtx.refreshIncidentList &&
      typeof dashboardCtx.refreshIncidentList === "function"
    ) {
      dashboardCtx.refreshIncidentList();
    }
  };

  const deleteIncidentRecord = async (data) => {
    var incname = data.incTitle;

    if (!state) {
      console.error("AppContext state is not available");
      return;
    }

    removeIncidentFromList(data.incId);

    await deleteIncident(data.incId, userAadObjId)
      .then((resp: any) => {
        if (resp.data) {
          const notificationMessage = props.isTemplate
            ? t("theTemplateWasDeletedSuccessfully").replace(
                "{templateName}",
                incname,
              )
            : t("theIncidentWasDeletedSuccessfully").replace(
                "{incidentName}",
                incname,
              );
          setNotificationText(notificationMessage);
          setShowNotification(true);
          if (props.onDeleteTempalteCallback) {
            setTimeout(() => {
              props.onDeleteTempalteCallback();
            }, 1000);
          }
        } else {
          setNotificationText(
            props.isTemplate
              ? t("failedToDeleteTheTemplate").replace(
                  "{templateName}",
                  data.incTitle,
                )
              : t("failedToDeleteTheIncident").replace(
                  "{incidentName}",
                  data.incTitle,
                ),
          );
        }
        setShowNotification(true);
      })
      .catch((err) => {
        setNotificationText(
          props.isTemplate
            ? t("failedToDeleteTheTemplate").replace(
                "{templateName}",
                data.incTitle,
              )
            : t("failedToDeleteTheIncident").replace(
                "{incidentName}",
                data.incTitle,
              ),
        );
        setShowNotification(true);
        showError(
          err,
          "Error",
          `Error deleting ${props.isTemplate ? "template" : "incident"}`,
        );
      });
    setShowDeleteAlert(false);
    setShowRecurringDeleteDialog(false);
  };

  const deleteOccurrenceRecord = async () => {
    const runAt =
      occurrenceRunAtRef.current ||
      props.selectedRunAt ||
      props.lastRunAt ||
      null;
    if (!runAt || !userAadObjId) {
      setShowRecurringDeleteDialog(false);
      setNotificationText(
        tf(
          "unableToDeleteThisOccurrence",
          "Unable to delete this occurrence",
        ),
      );
      setShowNotification(true);
      return;
    }

    try {
      const result = await deleteOccurrence(
        props.incId,
        runAt,
        userAadObjId,
      );
      setShowRecurringDeleteDialog(false);

      if (!result?.success) {
        setNotificationText(
          tf(
            "failedToDeleteTheOccurrence",
            "Failed to delete the occurrence",
          ),
        );
        setShowNotification(true);
        return;
      }

      cacheInvalidation.invalidateIncidents();

      if (result.deletedSeries) {
        removeIncidentFromList(props.incId);
        setNotificationText(
          t("theIncidentWasDeletedSuccessfully").replace(
            "{incidentName}",
            props.incTitle,
          ),
        );
      } else {
        setNotificationText(
          tf(
            "theOccurrenceWasDeletedSuccessfully",
            "The occurrence was deleted successfully",
          ),
        );
        if (props.onOccurrenceDeletedCallback) {
          props.onOccurrenceDeletedCallback(runAt);
        }
        refreshList();
      }
      setShowNotification(true);
    } catch (err) {
      setShowRecurringDeleteDialog(false);
      setNotificationText(
        tf("failedToDeleteTheOccurrence", "Failed to delete the occurrence"),
      );
      setShowNotification(true);
      showError(err, "Error", "Error deleting occurrence");
    }
  };

  const onDeleteIncidentClick = (e, incId, incTitle) => {
    incData.current = { incId, incTitle };
    occurrenceRunAtRef.current =
      props.selectedRunAt || props.lastRunAt || null;
    if (props.isRecurring && !props.isTemplate) {
      setShowRecurringDeleteDialog(true);
    } else {
      setShowDeleteAlert(true);
    }
  };

  const onCancelClick = () => {
    setShowDeleteAlert(false);
    setShowRecurringDeleteDialog(false);
  };

  const message = props.isTemplate
    ? t("areYouSureYouWantToPermanentlyDeleteThisTemplate")
    : t("areYouSureYouWantToPermanentlyDeleteThisIncident");
  const deleteButtonText = props.isTemplate
    ? t("deleteTemplateButton")
    : t("deleteIncidentButton");
  const deleteModalHeader = props.isTemplate
    ? t("deleteTemplate")
    : t("deleteIncident");

  return (
    <>
      {props.isTemplate ? (
        <Icon.Trash
          onClick={(event) => {
            onDeleteIncidentClick(event, props.incId, props.incTitle);
          }}
          style={{
            fontSize: "14px",
            margin: "5px",
            height: "1.5em",
            width: "2em",
          }}
        />
      ) : (
        <Tooltip content={t("delete")} relationship="label">
          <Button
            className="incopybtn"
            data-incid={props.incId}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
            }}
            appearance="subtle"
            aria-label={t("delete")}
            onClick={(event) => {
              onDeleteIncidentClick(event, props.incId, props.incTitle);
            }}
            icon={<Delete24Regular />}
          ></Button>
        </Tooltip>
      )}
      <AlertComp
        show={showDeleteAlert}
        header={deleteModalHeader}
        message={message}
        showOkBtn={true}
        showCancelBtn={true}
        okBtnText={deleteButtonText}
        cancelBtnText={t("cancel")}
        data={incData.current}
        onBtnOkClickCallbackFn={deleteIncidentRecord}
        onBtnCancelClickCallbackFn={onCancelClick}
      />
      <Dialog
        open={showRecurringDeleteDialog}
        onOpenChange={(_, d) => {
          if (!d.open) setShowRecurringDeleteDialog(false);
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{deleteModalHeader}</DialogTitle>
            <DialogContent>
              <p>
                {t("areYouSureYouWantToPermanentlyDeleteThisIncident")}
              </p>
            </DialogContent>
            <DialogActions
              fluid
              style={{
                display: "flex",
                flexDirection: "row",
                flexWrap: "nowrap",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Button
                appearance="secondary"
                style={{ whiteSpace: "nowrap" }}
                onClick={onCancelClick}
              >
                {t("cancel")}
              </Button>
              <Button
                appearance="secondary"
                style={{ whiteSpace: "nowrap" }}
                onClick={deleteOccurrenceRecord}
              >
                {tf("deleteThisOccurrenceOnly", "Delete occurrence")}
              </Button>
              <Button
                appearance="primary"
                style={{ whiteSpace: "nowrap" }}
                onClick={() =>
                  deleteIncidentRecord({
                    incId: props.incId,
                    incTitle: props.incTitle,
                  })
                }
              >
                {t("deleteIncidentButton")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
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

export default DeleteComp;
