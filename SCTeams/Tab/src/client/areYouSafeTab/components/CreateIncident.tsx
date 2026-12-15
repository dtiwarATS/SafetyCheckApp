/* eslint-disable multiline-ternary */
/* eslint-disable indent */
/* eslint-disable react/prop-types */
// @ts-nocheck
import React, {
  useEffect,
  useState,
  useContext,
  useMemo,
  useCallback,
} from "react";
import {
  Tabs,
  Tab,
  Modal,
  Form,
  FormGroup,
  Button,
  CloseButton,
  OverlayTrigger,
  Tooltip,
} from "react-bootstrap";
import { Tooltip as FluentTooltip } from "@fluentui/react-components";
import * as Icon from "react-bootstrap-icons";
import { CreateIncidentComponent } from "./CreateIncidentComponent";
import { IncidentType } from "../type";
import * as type from "../type";
import { DashboardContext } from "../DashboardNew";
import { ProgressBarComp } from "./ProgressBarComp";
import { MessagePreviewComp } from "./PreviewSafetyCheckMessageComponent";
import {
  createNewIncident,
  sendSafetyCheckMessage,
  getSafetyCheckProgress,
  processError,
  getTeamMembersByTeamId,
  getUserTeamInfo,
} from "../service/botService";
import Notification from "./Notification";
import { log } from "console";
import CreateNewIncidentPage from "./CreateIncidancePage";
import { useErrorHandler } from "../hooks/useErrorHandler";
import { useTranslation } from "../utils/translations";

export const CreateIncident: React.FC<IncidentType> = (props) => {
  const [showIncPopUp, setShowIncPopUp] = useState<boolean>(false);
  const [incType, setIncType] = useState<string>(props.incMsgType);
  const [showIncConfirmPopUp, setShowIncConfirmPopUp] = useState(false);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [notificationText, setNotificationText] = useState<string>("");
  const [showProgressPopUp, setShowProgressPopUp] = useState(false);
  const [progressBarNow, setProgressBarNow] = useState<number>(0);
  const [messageCount, setMessageCount] = useState<number>(0);
  const [deliveredMessageCount, setDeliveredMessageCount] = useState<number>(0);
  //const [showIncTemplatePopUp, setShowIncTemplatePopUp] = useState(false);
  const dashboardCtx = useContext(DashboardContext);
  const { t } = useTranslation();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: props?.teamId,
    userName: props?.userName,
    userAadObjId: props?.userId,
  });
  const [userTeamInfo, setUserTeamInfo] = useState<type.UserTeamInfoType[]>([]);
  const createIncidentModalSelector = ".modal-create-inc.show .modal-dialog";

  const getFocusableElements = (container: HTMLElement) => {
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => !el.hasAttribute("disabled"));
  };

  useEffect(() => {
    setShowIncPopUp(true);
    getTeamCount();
    return () => {
      // alert("unload tab page");
    };
  }, []);

  useEffect(() => {
    toggleBtnDisabledAttr("btnNewIncConfirm", false);
  }, [showIncConfirmPopUp]);

  useEffect(() => {
    if (!showIncPopUp) return;

    const getModalDialog = () =>
      document.querySelector(createIncidentModalSelector) as HTMLElement | null;

    const focusFirstElement = () => {
      const modalDialog = getModalDialog();
      if (!modalDialog) return;
      const focusableEls = getFocusableElements(modalDialog);
      if (focusableEls.length > 0) {
        focusableEls[0].focus();
      }
    };

    const focusTimeout = window.setTimeout(() => {
      const modalDialog = getModalDialog();
      if (!modalDialog) return;
      if (!modalDialog.contains(document.activeElement)) {
        focusFirstElement();
      }
    }, 0);

    const onDocumentFocusIn = (event: FocusEvent) => {
      const modalDialog = getModalDialog();
      if (!modalDialog) return;
      const target = event.target as Node | null;
      if (target && !modalDialog.contains(target)) {
        focusFirstElement();
      }
    };

    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const modalDialog = getModalDialog();
      if (!modalDialog) return;

      const focusableEls = getFocusableElements(modalDialog);
      if (focusableEls.length === 0) return;

      const firstEl = focusableEls[0];
      const lastEl = focusableEls[focusableEls.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!activeEl || activeEl === firstEl || !modalDialog.contains(activeEl)) {
          event.preventDefault();
          lastEl.focus();
        }
      } else if (!activeEl || activeEl === lastEl || !modalDialog.contains(activeEl)) {
        event.preventDefault();
        firstEl.focus();
      }
    };

    document.addEventListener("focusin", onDocumentFocusIn, true);
    document.addEventListener("keydown", onDocumentKeyDown, true);

    return () => {
      window.clearTimeout(focusTimeout);
      document.removeEventListener("focusin", onDocumentFocusIn, true);
      document.removeEventListener("keydown", onDocumentKeyDown, true);
    };
  }, [showIncPopUp]);

  const incDataObj = React.useRef(null);

  const handleNewIncClose = () => {
    props.openIncModalCallbackFn(false);
  };
  const handleNewIncConfirmClose = (e) => {
    if (e?.target?.id === "btnConfirmClose") {
      e.target.disabled = true;
    }

    setShowIncConfirmPopUp(false);
    setShowIncPopUp(true);
  };
  const toggleBtnDisabledAttr = (btnId, isDisabled) => {
    if (btnId != null) {
      const btnCtl = document.getElementById(btnId);
      if (btnCtl != null) {
        if (isDisabled) {
          btnCtl.disabled = isDisabled;
        } else {
          btnCtl.removeAttribute("disabled");
        }
      }
    }
  };

  const refreshIncList = () => {
    try {
      console.log(dashboardCtx);
      if (
        dashboardCtx &&
        dashboardCtx.refreshIncidentList &&
        typeof dashboardCtx.refreshIncidentList === "function"
      ) {
        dashboardCtx.refreshIncidentList();
      }
    } catch (err) {
      showError(err, "Error", "Error refreshing incident list");
      processError(err, "", "", props.userId, "error in refreshIncList");
    }
  };

  const handleProgressPopUpClose = (isRecurringInc = false) => {
    if (showProgressPopUp || isRecurringInc) {
      refreshIncList();
      incDataObj.current = null;
      setShowProgressPopUp(false);
      props.openIncModalCallbackFn(false);
    }
  };

  const handleTempPopUpClose = () => {
    refreshIncList();

    props.openIncModalCallbackFn(false);
  };

  const sendSafetyCheckMsgCallbackFn = () => {
    const isRecurringInc =
      incDataObj?.current?.incData?.incType === "recurringIncident";
    if (!isRecurringInc) {
      setTimeout(() => {
        handleProgressPopUpClose(false);
      }, 5000);
    } else {
      handleProgressPopUpClose(isRecurringInc);
    }
  };

  const sendProactiveMessage = (
    incId: string,
    teamId: string,
    createByInfo: any
  ) => {
    console.log({ inside: "sendProactiveMessage", showProgressPopUp });
    sendSafetyCheckMessage(
      incId,
      teamId,
      createByInfo,
      sendSafetyCheckMsgCallbackFn,
      props.userId
    );
  };

  const [NewModalMessage, setNewModalMessage] = useState(String);
  const [isStep2, setisStep2] = useState(false);

  const onNewIncConfirmClick = async (e) => {
    try {
      e.target.disabled = true;
      // incDataObj.current.incData.isSavedAsDraft = false;
      const result = await createNewIncident(incDataObj.current, props.userId);
      const incResult = result.data;
      if (incResult != null && incResult.incId && Number(incResult.incId) > 0) {
        if (incDataObj?.current?.incData != null) {
          incDataObj.current.incData.incId = incResult.incId;
        }

        setShowIncConfirmPopUp(false);

        if (incDataObj?.current?.incData?.incType === "onetime") {
          setShowProgressPopUp(true);
          setNewModalMessage(
            `Preparing to send the ${getMessageType()} message...`
          );
        } else {
          sendProactiveMessage(
            incResult.incId,
            incResult.teamId,
            props.botUserInfo
          );
        }

        localStorage.setItem("displayTour", "false");
      } else {
        toggleBtnDisabledAttr("btnNewIncConfirm", false);
        setNotificationText("An error occurred while saving the data.");
        setShowNotification(true);
      }
    } catch (err) {
      showError(err, "Error", "Error in onNewIncConfirmClick");
      processError(err, "", "", props.userId, "error in onNewIncConfirmClick");
    }
  };

  const getMembersCount = () => {
    let membersCount =
      incDataObj?.current?.drpSelectedIncidentMembers?.length === 0
        ? incDataObj?.current?.incMembers?.length
        : incDataObj?.current?.drpSelectedIncidentMembers?.length;
    return membersCount;
  };
  const [TeamMembercount, setTeamMembercount] = useState(0);
  const getTeamCount = () => {
    getUserTeamInfo(props.userId).then(
      (userTeamInfoResp: type.UserTeamInfoType[]) => {
        setUserTeamInfo(userTeamInfoResp);
        console.log({ userTeamInfo });
        const teamid = userTeamInfoResp[0][0]["teamId"];
        console.log({ teamid });

        getTeamMembersByTeamId(teamid, props.userId).then(
          (memberData: type.membersType[]) => {
            console.log({ memberData });
            setTeamMembercount(memberData.length);
          }
        );
      }
    );
    //console.log({incDataObj.incMembers});
  };

  useEffect(() => {
    console.log("hii");
    setProgressBarNow(0);

    let interval = null;

    if (showProgressPopUp && incDataObj?.current.incData != null) {
      const incId = incDataObj.current.incData.incId;
      const teamId = incDataObj.current.incData.teamId;
      const incType = incDataObj.current.incData.incType;

      sendProactiveMessage(incId, teamId, props.botUserInfo);

      if (interval == null) {
        interval = setInterval(() => {
          console.log("hii");
          getSafetyCheckProgress(incId, incType, teamId, props.userId)
            .then((resp) => {
              setisStep2(true);
              setNewModalMessage(`Sending the ${getMessageType()} message...`);
              console.log("hiii");
              if (
                resp.progress != null &&
                Number(resp.progress) > 0 &&
                incId == resp.respIncId &&
                interval != null
              ) {
                console.log("hiii");
                setProgressBarNow(Number(resp.progress));
                console.log(Number(resp.progress));
                setMessageCount(resp.messageCount);
                if (deliveredMessageCount == 0) {
                  setDeliveredMessageCount(resp.deliveredMessageCount);
                }
                console.log("hiii");
                if (Number(resp.progress) == 100) {
                  setTimeout(() => {
                    handleProgressPopUpClose();
                  }, 5000);
                }
              }
            })
            .catch((err) => {
              showError(err, "Error", "Error sending safety check message");
              processError(
                err,
                "",
                "",
                props.userId,
                "error in getSafetyCheckProgress then incId=" +
                  incId +
                  " incType=" +
                  incType
              );
            });
        }, 2000);
      }
    }
    return () => {
      if (interval != null) {
        clearInterval(interval);
      }
    };
  }, [showProgressPopUp]);

  const incActionBtnOnclick = (incObj) => {
    try {
      if (incObj.incData.isSavedAsDraft || incObj.incData.isSaveAsTemplate) {
        createNewIncident(incObj, props.userId)
          .then(() => {
            incDataObj.current = null;
            refreshIncList();
            setNotificationText(
              incObj.incData.isSaveAsTemplate
                ? t("yourIncidentHasBeenSavedAsTemplate")
                : t("yourIncidentHasBeenSavedToDrafts")
            );
            localStorage.setItem("displayTour", "false");
            setShowNotification(true);
            setTimeout(() => {
              handleTempPopUpClose();
            }, 3000);
          })
          .catch((err) => {
            toggleBtnDisabledAttr("btnSaveAsDraft", false);
            setNotificationText("An error occurred while saving the data.");
            setShowNotification(true);
            showError(err, "Error", "Error saving draft");
            processError(
              err,
              "",
              "",
              props.userId,
              "error in createNewIncident incObj=" + JSON.stringify(incObj)
            );
          });
      } else {
        incDataObj.current = incObj;
        setShowIncPopUp(false);
        setShowIncConfirmPopUp(true);

        // open template popup
      }
    } catch (err) {
      showError(err, "Error", "Error in onNewIncConfirmClick");
      processError(
        err,
        "",
        "",
        props.userId,
        "error in incActionBtnOnclick incObj=" + JSON.stringify(incObj)
      );
    }
  };
  const tabOnSelect = (eventKey, event) => {
    console.log({ eventKey, event });
    setIncType(eventKey);
  };
  const getMessageType = () => {
    let msgType = "";
    switch (incType) {
      case "Safety Check":
        msgType = "safety check";
        break;
      case "Safety Alert":
        msgType = "safety alert";
        break;
      case "Important Bulletin":
        msgType = "important bulletin";
        break;
      case "Travel Advisory":
        msgType = "travel advisory";
        break;
      case "Stakeholder Notice":
        msgType = "stakeholder notice";
        break;
    }
    return msgType;
  };

  const showGuidance = useMemo(() => {
    return (
      incType == "Safety Check" ||
      incType == "Safety Alert" ||
      incType == "Important Bulletin" ||
      incType == "Travel Advisory"
    );
  }, [incType]);

  const showAdditionalInfo = useMemo(() => {
    return incType == "Important Bulletin" || incType == "Stakeholder Notice";
  }, [incType]);

  const showTravelUpdate = useMemo(() => {
    return incType == "Travel Advisory";
  }, [incType]);

  const showSituation = useMemo(() => {
    return incType == "Stakeholder Notice";
  }, [incType]);

  const hideNotificationFn = useCallback(() => {
    setShowNotification(false);
  }, []);

  const onclicklablemessageclose = () => {
    setshowtextlable(false);
  };

  const [incTypeTTLeft, setIncTypeTTLeft] = useState<string>("16px");
  const [incTypeTTTop, setIncTypeTTTop] = useState<string>("80px");
  const [showIncTypeTT, setShowIncTypeTT] = useState<boolean>(false);
  const showHideTooltip = (e) => {
    if (e.type == "mouseenter") {
      if (e.target.previousElementSibling != null) {
        setIncTypeTTLeft(e.target.previousElementSibling.offsetLeft + "px");
        setIncTypeTTTop(e.target.previousElementSibling.offsetTop + 25 + "px");
      }
      setShowIncTypeTT(true);
    } else {
      setShowIncTypeTT(false);
    }
  };
  const [showtextlable, setshowtextlable] = useState(true);

  const [shownewincpopup, setshownewincpopup] = useState(false);

  const openpopup = () => {
    setshownewincpopup(true);
  };

  return (
    <>
      <Modal
        show={showIncPopUp}
        onHide={handleNewIncClose}
        backdrop="static"
        keyboard={false}
        dialogClassName="modal-90w"
        centered
        className="modal-create-inc"
      >
        <Modal.Header closeButton>
          <Modal.Title>Create New Incident</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ overflow: "auto", display: "block" }}>
          {showtextlable && TeamMembercount > 0 && (
            <FormGroup
              className="mb-3"
              style={{
                marginBottom: "10px",
                backgroundColor: "#424242",
              }}
            >
              <Form.Label
                style={{
                  marginTop: "8px",
                  paddingLeft: "16px",
                  color: "white",
                  fontSize: "12px",
                }}
              >
                {TeamMembercount} people will see your message
              </Form.Label>
              <FluentTooltip content="Close this notification" relationship="label">
                <button
                  type="button"
                  className="btn-close btn-close-white"
                  aria-label="Close"
                  style={{ float: "right", right: "10px", margin: "7px" }}
                  onClick={onclicklablemessageclose}
                ></button>
              </FluentTooltip>
            </FormGroup>
          )}

          <div style={{ marginBottom: "10px", paddingBottom: "5px" }}>
            <b>Incident Type</b>
            <div
              style={{
                marginLeft: "1vw",
                cursor: "pointer",
                display: "initial",
                width: "2%",
                textAlign: "center",
              }}
              onMouseEnter={showHideTooltip}
              onMouseLeave={showHideTooltip}
            >
              <Icon.InfoCircle className="iconBoxShadowOnHover"></Icon.InfoCircle>
            </div>
            {showIncTypeTT && (
              <div
                id="dvIncTypeTooltip"
                style={{
                  position: "absolute",
                  border: "1px solid grey",
                  zIndex: "10000",
                  color: "white",
                  backgroundColor: "rgb(66, 66, 66)",
                  padding: "1vw",
                  left: incTypeTTLeft,
                  top: incTypeTTTop,
                }}
              >
                <ul
                  style={{ listStyle: "none", padding: "0px", margin: "0px" }}
                >
                  <li style={{ marginBottom: "0.3vw" }}>
                    <b>Safety check</b> : Check if your employees are safe or
                    need assistance.
                  </li>
                  <li style={{ marginBottom: "0.3vw" }}>
                    <b>Safety Alert</b> : Notify your employees about a
                    potential danger that needs immediate attention and offer
                    preventive measures.
                  </li>
                  <li style={{ marginBottom: "0.3vw" }}>
                    <b>Important Bulletin</b> : Pass on the post-incident
                    information to your team.
                  </li>
                  <li style={{ marginBottom: "0.3vw" }}>
                    <b>Travel Advisory</b> : Provide safety and security
                    recommendations to your folks on business trips about the
                    conditions at their destination and help them make informed
                    decisions.
                  </li>
                  <li style={{ marginBottom: "0.3vw" }}>
                    <b>Stakeholder Notice</b> : Inform your crisis management
                    team, key stakeholders, and employees about the status of an
                    incident, its severity, and in-progress emergency response.
                  </li>
                </ul>
              </div>
            )}
          </div>
          {/* <Button onClick={openpopup}>new inc</Button>
          {shownewincpopup && (
            <Modal
              show={shownewincpopup}
              onHide={handleNewIncClose}
              centered
              dialogClassName="modal-90w"
              className="modal-create-inc"
            >
              <Modal.Header closeButton style={{ backgroundColor: "#444791" }}>
                <Modal.Title
                  style={{
                    marginLeft: "45%",
                    marginRight: "40%",
                    color: "white",
                  }}
                >
                  New Incident
                </Modal.Title>
              </Modal.Header>
              <CreateNewIncidentPage></CreateNewIncidentPage>
            </Modal>
          )} */}

          <Tabs
            defaultActiveKey={incType}
            id="fill-tab-example"
            className="mb-3"
            onSelect={tabOnSelect}
          >
            <Tab eventKey="Safety Check" title="Safety Check">
              {incType === "Safety Check" && (
                <CreateIncidentComponent
                  {...props}
                  incType="Safety Check"
                  incActionBtnOnclick={incActionBtnOnclick}
                  incDataObj={incDataObj.current}
                  showGuidance={showGuidance}
                  showAdditionalInfo={showAdditionalInfo}
                  showTravelUpdate={showTravelUpdate}
                  showSituation={showSituation}
                  membercount={setTeamMembercount}
                />
              )}
            </Tab>
            <Tab eventKey="Safety Alert" title="Safety Alert">
              {incType === "Safety Alert" && (
                <CreateIncidentComponent
                  {...props}
                  incType="Safety Alert"
                  incActionBtnOnclick={incActionBtnOnclick}
                  incDataObj={incDataObj.current}
                  showGuidance={showGuidance}
                  showAdditionalInfo={showAdditionalInfo}
                  showTravelUpdate={showTravelUpdate}
                  showSituation={showSituation}
                />
              )}
            </Tab>
            <Tab eventKey="Important Bulletin" title="Important Bulletin">
              {incType === "Important Bulletin" && (
                <CreateIncidentComponent
                  {...props}
                  incType="Important Bulletin"
                  incActionBtnOnclick={incActionBtnOnclick}
                  incDataObj={incDataObj.current}
                  showGuidance={showGuidance}
                  showAdditionalInfo={showAdditionalInfo}
                  showTravelUpdate={showTravelUpdate}
                  showSituation={showSituation}
                />
              )}
            </Tab>
            <Tab eventKey="Travel Advisory" title="Travel Advisory">
              {incType === "Travel Advisory" && (
                <CreateIncidentComponent
                  {...props}
                  incType="Travel Advisory"
                  incActionBtnOnclick={incActionBtnOnclick}
                  incDataObj={incDataObj.current}
                  showGuidance={showGuidance}
                  showAdditionalInfo={showAdditionalInfo}
                  showTravelUpdate={showTravelUpdate}
                  showSituation={showSituation}
                />
              )}
            </Tab>
            <Tab eventKey="Stakeholder Notice" title="Stakeholder Notice">
              {incType === "Stakeholder Notice" && (
                <CreateIncidentComponent
                  {...props}
                  incType="Stakeholder Notice"
                  incActionBtnOnclick={incActionBtnOnclick}
                  incDataObj={incDataObj.current}
                  showGuidance={showGuidance}
                  showAdditionalInfo={showAdditionalInfo}
                  showTravelUpdate={showTravelUpdate}
                  showSituation={showSituation}
                />
              )}
            </Tab>
          </Tabs>
        </Modal.Body>
      </Modal>
      <Modal
        show={showIncConfirmPopUp}
        onHide={() => {
          handleNewIncConfirmClose(null);
        }}
        backdrop="static"
        keyboard={false}
        centered
        dialogClassName="modal-90w"
      >
        <Modal.Header closeButton>
          <Modal.Title>{/* Send {getMessageType()} message? */}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <FormGroup>
              <MessagePreviewComp
                incPreviewGuidanceText={
                  incDataObj?.current?.incPreviewGuidanceText
                }
                safetyCheckMessageText={
                  incDataObj?.current?.incPreviewSafetyCheckMessageText
                }
                incPreviewAdditionalInfoText={
                  incDataObj?.current?.incPreviewAdditionalInfoText
                }
                incPreviewTravelUpdateText={
                  incDataObj?.current?.incPreviewTravelUpdateText
                }
                incPreviewContactInfoText={
                  incDataObj?.current?.incPreviewContactInfoText
                }
                incPreviewSituationText={
                  incDataObj?.current?.incPreviewSituationText
                }
                incType={incType}
                showGuidance={showGuidance}
                showAdditionalInfo={showAdditionalInfo}
                showTravelUpdate={showTravelUpdate}
                showSituation={showSituation}
              />
            </FormGroup>
            <Form.Group style={{ paddingLeft: "10px" }}>
              <b>
                Do you want to send this {getMessageType()} message to all the{" "}
                {showIncConfirmPopUp ? getMembersCount() : 0} selected users?
              </b>
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            id="btnConfirmClose"
            onClick={handleNewIncConfirmClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            id="btnNewIncConfirm"
            onClick={onNewIncConfirmClick}
          >
            Send
          </Button>
        </Modal.Footer>
      </Modal>
      <Modal
        show={showProgressPopUp}
        onHide={handleProgressPopUpClose}
        centered
      >
        <Modal.Body>
          <Form>
            {progressBarNow < 100 ? (
              <>
                <Form.Group>
                  <div>{NewModalMessage}</div>
                </Form.Group>
              </>
            ) : (
              <Form.Group>
                <div>Completed</div>
              </Form.Group>
            )}
            {isStep2 && (
              <Form.Group>
                <ProgressBarComp
                  now={progressBarNow}
                  messageCount={messageCount}
                  deliveredMessageCount={deliveredMessageCount}
                ></ProgressBarComp>
              </Form.Group>
            )}
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="primary" onClick={handleProgressPopUpClose}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>
      <Notification
        notificationText={notificationText}
        showNotification={showNotification}
        hideNotificationFn={hideNotificationFn}
      ></Notification>
      <ErrorDialogComponent />
    </>
  );
};

