import React, { useEffect, useState, useContext } from "react";
import axios from "axios";
import { tabConfig } from "../tabConfig";
import { Form, Button, Modal, Dropdown } from "react-bootstrap";
import * as Icon from "react-bootstrap-icons";
import {
  QuestionCircle24Regular,
  Dismiss20Regular,
  ArrowDownload24Regular,
  MegaphoneLoud24Regular,
  Copy24Regular,
  ArrowClockwise24Regular,
  Key24Regular,
  Checkmark24Regular,
} from "@fluentui/react-icons";
import {
  tokens,
  Tooltip,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  Button as FluentButton,
  Spinner,
} from "@fluentui/react-components";
import Notification from "./Notification";
import SubscriptionModal from "./SubscriptionModal";
import SafetyCheckUpdatesModal from "./SafetyCheckUpdatesModal";
import { useErrorHandler } from "../hooks/useErrorHandler";
import { processError, getUserPrincipleName } from "../service/botService";
import { DashboardContext } from "../DashboardNew";
import { useTranslation } from "../utils/translations";

import { app } from "@microsoft/teams-js";

const MOBILE_APP_TENANT_ID = "b9328432-f501-493e-b7f4-3105520a1cd4";
const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.safetycheckcompanion";

export const Help: React.FC<any> = (props) => {
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: props?.teamId,
    userName: props?.userName,
    userAadObjId: props?.userId,
  });
  const [modalShow, setModalShow] = React.useState(false);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [DemoVedioModal, setDemoVedioModal] = React.useState(false);
  const [notificationText, setNotificationText] = useState<string>("");
  const [showMobileAppModal, setShowMobileAppModal] = useState(false);
  const [showDesktopAppModal, setShowDesktopAppModal] = useState(false);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showWhatsNewModal, setShowWhatsNewModal] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [isLoadingCode, setIsLoadingCode] = useState(false);
  const [generateCodeError, setGenerateCodeError] = useState<string | null>(
    null,
  );
  const [codeCopied, setCodeCopied] = useState(false);
  const codeCopiedTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const { t } = useTranslation();

  const clearCodeCopiedFeedback = React.useCallback(() => {
    if (codeCopiedTimeoutRef.current) {
      clearTimeout(codeCopiedTimeoutRef.current);
      codeCopiedTimeoutRef.current = null;
    }
    setCodeCopied(false);
  }, []);

  const closeMobileAppModal = React.useCallback(() => {
    setShowMobileAppModal(false);
    setGeneratedCode(null);
    setGenerateCodeError(null);
    clearCodeCopiedFeedback();
  }, [clearCodeCopiedFeedback]);

  const closeDesktopAppModal = React.useCallback(() => {
    setShowDesktopAppModal(false);
    setGeneratedCode(null);
    setGenerateCodeError(null);
    clearCodeCopiedFeedback();
  }, [clearCodeCopiedFeedback]);

  const fetchGenerateCode = React.useCallback(async () => {
    setIsLoadingCode(true);
    setGenerateCodeError(null);
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/generate-login-code`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: props?.userId }),
      });
      const data = await res.json();
      if (!res.ok)
        throw new Error(data.message || "Failed to generate code");
      if (!data.success || !data.code) throw new Error("Invalid response");
      setGeneratedCode(data.code);
    } catch (err: unknown) {
      setGenerateCodeError(
        err instanceof Error ? err.message : "Failed to generate code",
      );
    } finally {
      setIsLoadingCode(false);
    }
  }, [props?.userId]);

  const copyDesktopPairingCode = React.useCallback(async () => {
    if (!generatedCode || codeCopied) return;
    try {
      await navigator.clipboard.writeText(generatedCode);
      if (codeCopiedTimeoutRef.current) {
        clearTimeout(codeCopiedTimeoutRef.current);
      }
      setCodeCopied(true);
      codeCopiedTimeoutRef.current = setTimeout(() => {
        setCodeCopied(false);
        codeCopiedTimeoutRef.current = null;
      }, 4000);
    } catch {
      setGenerateCodeError("Failed to copy code");
    }
  }, [generatedCode, codeCopied]);

  React.useEffect(() => {
    return () => {
      if (codeCopiedTimeoutRef.current) {
        clearTimeout(codeCopiedTimeoutRef.current);
      }
    };
  }, []);

  const dashboardCtx = useContext(DashboardContext);

  let userAadObjId = null;
  if (dashboardCtx?.botUserInfo?.user_aadobject_id != null) {
    userAadObjId = dashboardCtx.botUserInfo.user_aadobject_id;
  }

  const emailInputRef = React.useRef("");
  const msgInputRef = React.useRef("");
  let isDeepLinkOpening = false;

  const openDeepLink = async (
    contactType: string,
    userPrincipleName,
    message = "",
  ) => {
    if (isDeepLinkOpening) return; // Prevent duplicate invocation
    isDeepLinkOpening = true;

    try {
      if (userPrincipleName != null) {
        let withVideo = "";
        if (contactType === "video") {
          contactType = "call";
          withVideo = "&withVideo=true";
        }
        let chatMsg =
          contactType === "chat" && message ? `&message=${message}` : "";
        if (userPrincipleName != null) {
          const link = encodeURI(
            `https://teams.microsoft.com/l/${contactType}/0/0?users=${userPrincipleName}${withVideo}${chatMsg}&source=areyousafe`,
          );
          console.log(link);
          await app.openLink(link);
        }
      }
    } finally {
      isDeepLinkOpening = false; // Reset guard after execution
    }
  };
  const contactUs = (url) => {
    axios
      .put(url)
      .then((res) => {
        console.log(res.data);
        setNotificationText(t("yourFeedbackHasBeenSubmittedSuccessfully"));
        setShowNotification(true);
        setModalShow(false);
      })
      .catch((err) => {
        console.log(err);
        showError(err, "Error", "Error contacting support");
        processError(
          err,
          props?.teamId,
          props?.userName,
          userAadObjId,
          "error in contactUs url=" + url,
        );
      });
  };
  const submitUserMessage = () => {
    try {
      const email = emailInputRef?.current?.value;
      const msg = msgInputRef?.current?.value;
      if (
        email != null &&
        msg != null &&
        email !== "undefined" &&
        msg != "undefined"
      ) {
        const ctlLblInvalidEmail = document.getElementById("lblInvalidEmail");
        if (ctlLblInvalidEmail) {
          const reg = /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/;
          if (!reg.test(email)) {
            ctlLblInvalidEmail.style.display = "block";
            return;
          } else {
            ctlLblInvalidEmail.style.display = "none";
          }
        }
        const ctlLblInvalidMessage =
          document.getElementById("lblInvalidMessage");
        if (ctlLblInvalidMessage) {
          if (msg === "") {
            ctlLblInvalidMessage.style.display = "block";
            return;
          } else {
            ctlLblInvalidMessage.style.display = "none";
          }
        }

        const url = `${tabConfig.serviceUrl}/areyousafetabhandler/contactus/?email=${email}&msg=${msg}&userId=${props.userId}&userName=${props.userName}`;
        contactUs(url);
      }
    } catch (err) {
      showError(err, "Error", "Error submitting message");
      processError(err, "", "", userAadObjId, "error in submitUserMessage");
    }
  };

  return (
    <>
      <div
        style={{
          display: "inline-block",
          margin: 0,
        }}
      >
        <Dropdown align="end" className="helpicon">
          <Tooltip content={t("help")} relationship="label">
            <Dropdown.Toggle
              variant="light"
              className="topNavBarBtnLight"
              data-track-module="Header"
              data-track-action="Open Help Menu"
              id="dropdown-basic"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "41px",
                height: "41px",
                padding: 0,
                // border: "1px solid " + tokens.colorNeutralStroke1,
                backgroundColor: tokens.colorNeutralBackground1,
                borderColor: tokens.colorNeutralBackground1,
                minWidth: "41px",
              }}
            >
              <QuestionCircle24Regular
                style={{ fontSize: "20px", color: tokens.colorNeutralForeground1 }}
              />
            </Dropdown.Toggle>
          </Tooltip>
          <Dropdown.Menu id="drpHelpMenu" className="help-menu">
            <Dropdown.Item
              href={"https://safetycheck.in/#faq"}
              target={"_blank"}
              rel="noopener noreferrer"
            >
              <span className="help-menu-item-content">
                <Icon.BoxArrowUpRight className="help-menu-item-icon" />
                <span className="help-menu-item-label">
                  {t("frequentlyAskedQuestions")}
                </span>
              </span>
            </Dropdown.Item>
            <Dropdown.Item onClick={() => setModalShow(true)}>
              <span className="help-menu-item-content">
                <Icon.Envelope className="help-menu-item-icon" />
                <span className="help-menu-item-label">{t("contactUs")}</span>
              </span>
            </Dropdown.Item>
            <Dropdown.Item
              onClick={() => {
                openDeepLink(
                  "chat",
                  "safetycheck@ats360.com",
                  "Hi - I need help with Safety Check",
                );
              }}
            >
              <span className="help-menu-item-content">
                <Icon.ChatText className="help-menu-item-icon" />
                <span className="help-menu-item-label">{t("liveChat")}</span>
              </span>
            </Dropdown.Item>
            {/* <Dropdown.Item onClick={() => setDemoVedioModal(true)}>
              <Icon.PlayBtn color="black"></Icon.PlayBtn> Watch a demo
            </Dropdown.Item> */}
            {/* {props.tenantId === MOBILE_APP_TENANT_ID && ( */}
              <Dropdown.Item onClick={() => setShowMobileAppModal(true)}>
                <span className="help-menu-item-content">
                  <Icon.Phone className="help-menu-item-icon" />
                  <span className="help-menu-item-label">{t("getMobileApp")}</span>
                </span>
              </Dropdown.Item>
            {/* )} */}
            <Dropdown.Item onClick={() => setShowDesktopAppModal(true)}>
              <span className="help-menu-item-content">
                <Icon.Laptop className="help-menu-item-icon" />
                <span className="help-menu-item-label">{t("getDesktopApp")}</span>
              </span>
            </Dropdown.Item>
            <Dropdown.Item onClick={() => setShowWhatsNewModal(true)}>
              <span className="help-menu-item-content">
                <MegaphoneLoud24Regular/>
                <span className="help-menu-item-label">{t("whatsNew")}</span>
              </span>
            </Dropdown.Item>
            <Dropdown.Item onClick={() => setShowSubscriptionModal(true)}>
              <span className="help-menu-item-content">
                <Icon.CreditCard className="help-menu-item-icon" />
                <span className="help-menu-item-label">{t("subscription")}</span>
              </span>
            </Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
      </div>
      <Modal
        show={modalShow}
        onHide={() => setModalShow(false)}
        size="md"
        aria-labelledby="contactUsTitle"
        centered
        backdrop="static"
        contentClassName="help-contact-modal"
      >
        <Modal.Header closeButton>
          <Modal.Title id="contactUsTitle" style={{ fontWeight: 600 }}>
            {t("contactUs")}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form>
            <Form.Group className="mb-3" controlId="formBasicEmail">
              <Form.Control
                type="email"
                name="email"
                placeholder={t("enterYourEmailAddress")}
                required
                title={t("pleaseFillInThisField")}
                ref={emailInputRef}
              />
              <label
                id="lblInvalidEmail"
                style={{ color: "Red", display: "none" }}
              >
                <sup>*</sup>
                {t("pleaseEnterAValidEmailAddress")}
              </label>
            </Form.Group>
            <Form.Group controlId="exampleForm.ControlTextarea1">
              <Form.Control
                as="textarea"
                name="Message"
                rows="5"
                placeholder={t("message")}
                ref={msgInputRef}
              />
              <label
                id="lblInvalidMessage"
                style={{ color: "Red", display: "none" }}
              >
                <sup>*</sup>
                {t("pleaseEnterMessage")}
              </label>
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <FluentButton appearance="secondary" onClick={() => setModalShow(false)}>
            {t("cancel")}
          </FluentButton>
          <FluentButton appearance="primary" onClick={submitUserMessage}>
            {t("submit")}
          </FluentButton>
        </Modal.Footer>
      </Modal>
      <Modal
        show={DemoVedioModal}
        onHide={() => setDemoVedioModal(false)}
        size="md"
        centered
        dialogClassName="modal-66w"
      >
        <Modal.Header
          className="demoPopUp"
          closeButton
          style={{ border: "none", marginRight: "16px" }}
        >
          <Modal.Title style={{ fontWeight: "700" }}>
            <img
              src="https://safetycheck.in/img/logo.png"
              width="75px"
              height="75px"
              alt={t("areYouSafeLogo") || "AreYouSafe"}
            />
            {t("safetyCheckLabel")}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ height: "390px" }}>
          <iframe
            style={{
              width: "80%",
              height: "300px",
              marginBottom: "3%",
              marginLeft: "10%",
              marginTop: "-2%",
            }}
            src={"https://www.youtube.com/embed/14HMVrQQ3Ns"}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope"
            allowfullscreen
            width="100%"
            height="100%"
            title="video"
          />
          <Form.Group
            id="dvLinksContainer"
            style={{ textAlign: "center", marginBottom: "10%" }}
          >
            <Form.Label
              style={{
                fontWeight: "600",
                marginBottom: "0%",
                fontSize: "16px",
              }}
            >
              {t("needMoreHelp")}
            </Form.Label>
            <Button
              style={{
                textDecoration: "none",
                paddingBottom: "9px",
                fontSize: "13px",
              }}
              variant="link"
              target={"_blank"}
              href="mailto:neha.pingale@areyousafe.in"
            >
              {t("email")}
            </Button>
            |
            <Button
              style={{
                textDecoration: "none",
                paddingBottom: "9px",
                fontSize: "13px",
              }}
              variant="link"
              target={"_blank"}
              href="https://teams.microsoft.com/l/chat/0/0?users=safetycheck@ats360.com"
            >
              {t("chat")}
            </Button>
            |
            <Button
              style={{
                textDecoration: "none",
                paddingBottom: "9px",
                fontSize: "13px",
              }}
              variant="link"
              target={"_blank"}
              href="https://calendly.com/nehapingale/short-call"
            >
              {t("scheduleCall")}
            </Button>
          </Form.Group>
        </Modal.Body>
      </Modal>
      <Dialog
        open={showMobileAppModal}
        onOpenChange={(_, data) => {
          if (!data.open) closeMobileAppModal();
        }}
      >
        <DialogSurface
          id="mobileAppDialogSurface"
          className="mobile-app-dialog-surface mobile-setup-dialog-surface"
        >
          <DialogBody className="mobile-app-dialog-body mobile-setup-dialog-body">
            <DialogTitle className="mobile-setup-dialog-title">
              
              <span className="mobile-setup-dialog-heading">
                {t("setUpSafetyCheckMobile")}
              </span>
              <FluentButton
                appearance="subtle"
                icon={<Dismiss20Regular />}
                aria-label={t("close")}
                onClick={closeMobileAppModal}
                className="mobile-setup-dialog-close"
              />
            </DialogTitle>
            <DialogContent className="mobile-setup-dialog-content">
              <div className="mobile-setup-step">
                <div className="mobile-setup-step-badge" aria-hidden="true">
                  1
                </div>
                <div className="mobile-setup-step-body">
                  <div className="mobile-setup-step-title">
                    {t("downloadTheMobileApp")}
                  </div>
                  <p className="mobile-setup-step-copy">
                    {t("installSafetyCheckOnYourPhone")}
                  </p>
                  <div className="mobile-setup-download-row">
                    <a
                      href={PLAY_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mobile-setup-primary-btn"
                    >
                      <svg
                        className="mobile-setup-store-icon"
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          fill="#fff"
                          d="M3 20.5V3.5c0-.59.34-1.11.84-1.35L13.69 12 3.84 21.85C3.34 21.6 3 21.09 3 20.5m13.81-5.38L6.05 21.34l8.49-8.49 2.27 2.27m3.35-4.31c.34.27.59.69.59 1.19s-.22.9-.57 1.18l-3.29 1.94-2.35-2.35 2.35-2.35 3.27 1.39M6.05 2.66l10.76 6.22-2.27 2.27L6.05 2.66z"
                        />
                      </svg>
                      {t("downloadForAndroid")}
                    </a>
                    <span
                      className="mobile-setup-ios-btn"
                      aria-disabled="true"
                      title={t("comingSoon")}
                    >
                      <Icon.Apple
                        className="mobile-setup-store-icon"
                        aria-hidden="true"
                        size={18}
                      />
                      {t("downloadForIos")}
                      <span className="mobile-setup-coming-soon-badge">
                        {t("comingSoon")}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <hr className="mobile-setup-divider" />

              <div className="mobile-setup-step">
                <div className="mobile-setup-step-badge" aria-hidden="true">
                  2
                </div>
                <div className="mobile-setup-step-body">
                  <div className="mobile-setup-step-title">{t("generateACode")}</div>
                  <p className="mobile-setup-step-copy">
                    {t("generateOneTimeCodeToConnectMobile")}
                  </p>
                  <FluentButton
                    appearance="outline"
                    onClick={fetchGenerateCode}
                    disabled={isLoadingCode}
                    className="mobile-setup-outline-btn"
                    icon={
                      isLoadingCode ? (
                        <Spinner size="tiny" />
                      ) : (
                        <Key24Regular />
                      )
                    }
                  >
                    {isLoadingCode ? t("generatingCode") : t("generateCode")}
                  </FluentButton>
                  {!isLoadingCode && generateCodeError && (
                    <div className="mobile-setup-error">{generateCodeError}</div>
                  )}
                </div>
              </div>

              <hr className="mobile-setup-divider" />

              <div className="mobile-setup-step">
                <div className="mobile-setup-step-badge" aria-hidden="true">
                  3
                </div>
                <div className="mobile-setup-step-body">
                  <div className="mobile-setup-step-title">
                    {t("enterTheCodeInSafetyCheckMobile")}
                  </div>
                  <p className="mobile-setup-step-copy">
                    {t("enter6DigitCodeInMobileApp")}
                  </p>
                  <div
                    className="mobile-setup-code-row"
                    aria-label={
                      generatedCode
                        ? `${t("pairingCodeLabel")} ${generatedCode}`
                        : t("pairingCodeWillAppearHere")
                    }
                  >
                    {(generatedCode
                      ? generatedCode.split("")
                      : ["", "", "", "", "", ""]
                    ).map((digit, i) => (
                      <span key={i} className="mobile-setup-code-digit">
                        {digit}
                      </span>
                    ))}
                  </div>
                  {generatedCode ? (
                    <p className="mobile-setup-step-copy">
                      {t("codeValidFor10MinsOnly")}
                    </p>
                  ) : null}
                  <div className="mobile-setup-code-actions">
                    <button
                      type="button"
                      disabled={!generatedCode}
                      className={`mobile-setup-link-btn${codeCopied ? " is-copied" : ""}`}
                      onClick={copyDesktopPairingCode}
                    >
                      {codeCopied ? (
                        <Checkmark24Regular />
                      ) : (
                        <Copy24Regular />
                      )}
                      {codeCopied ? t("copied") : t("copyCode")}
                    </button>
                    <span
                      className="mobile-setup-code-actions-sep"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      className="mobile-setup-link-btn"
                      onClick={fetchGenerateCode}
                      disabled={isLoadingCode}
                    >
                      {isLoadingCode ? (
                        <Spinner size="tiny" />
                      ) : (
                        <ArrowClockwise24Regular />
                      )}
                      {isLoadingCode
                        ? t("generatingCode")
                        : t("generateNewCode")}
                    </button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <Dialog
        open={showDesktopAppModal}
        onOpenChange={(_, data) => {
          if (!data.open) closeDesktopAppModal();
        }}
      >
        <DialogSurface className="mobile-app-dialog-surface desktop-setup-dialog-surface">
          <DialogBody className="mobile-app-dialog-body desktop-setup-dialog-body">
            <DialogTitle className="desktop-setup-dialog-title">
             
              <span className="desktop-setup-dialog-heading">
                {t("setUpSafetyCheckDesktop")}
              </span>
              <FluentButton
                appearance="subtle"
                icon={<Dismiss20Regular />}
                aria-label={t("close")}
                onClick={closeDesktopAppModal}
                className="desktop-setup-dialog-close"
              />
            </DialogTitle>
            <DialogContent className="desktop-setup-dialog-content">
              <div className="desktop-setup-step">
                <div className="desktop-setup-step-badge" aria-hidden="true">
                  1
                </div>
                <div className="desktop-setup-step-body">
                  <div className="desktop-setup-step-title">
                    {t("downloadTheDesktopApp")}
                  </div>
                  <p className="desktop-setup-step-copy">
                    {t("installSafetyCheckOnYourComputer")}
                  </p>
                  <a
                    href={tabConfig.desktopMsiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="desktop-setup-primary-btn"
                  >
                    <Icon.Windows aria-hidden="true" size={16} />
                    {t("downloadForWindows")}
                  </a>
                </div>
              </div>

              <hr className="desktop-setup-divider" />

              <div className="desktop-setup-step">
                <div className="desktop-setup-step-badge" aria-hidden="true">
                  2
                </div>
                <div className="desktop-setup-step-body">
                  <div className="desktop-setup-step-title">{t("generateACode")}</div>
                  <p className="desktop-setup-step-copy">
                    {t("generateOneTimeCodeToConnectDesktop")}
                  </p>
                  <FluentButton
                    appearance="outline"
                    onClick={fetchGenerateCode}
                    disabled={isLoadingCode}
                    className="desktop-setup-outline-btn"
                    icon={
                      isLoadingCode ? (
                        <Spinner size="tiny" />
                      ) : (
                        <Key24Regular />
                      )
                    }
                  >
                    {isLoadingCode ? t("generatingCode") : t("generateCode")}
                  </FluentButton>
                  {!isLoadingCode && generateCodeError && (
                    <div className="desktop-setup-error">{generateCodeError}</div>
                  )}
                </div>
              </div>

              <hr className="desktop-setup-divider" />

              <div className="desktop-setup-step">
                <div className="desktop-setup-step-badge" aria-hidden="true">
                  3
                </div>
                <div className="desktop-setup-step-body">
                  <div className="desktop-setup-step-title">
                    {t("enterTheCodeInSafetyCheckDesktop")}
                  </div>
                  <p className="desktop-setup-step-copy">
                    {t("enter6DigitCodeInDesktopApp")}
                  </p>
                  <div
                    className="desktop-setup-code-row"
                    aria-label={
                      generatedCode
                        ? `${t("pairingCodeLabel")} ${generatedCode}`
                        : t("pairingCodeWillAppearHere")
                    }
                  >
                    {(generatedCode
                      ? generatedCode.split("")
                      : ["", "", "", "", "", ""]
                    ).map((digit, i) => (
                      <span key={i} className="desktop-setup-code-digit">
                        {digit}
                      </span>
                    ))}
                  </div>
                  {generatedCode ? (
                    <p className="desktop-setup-step-copy">
                      {t("codeValidFor10MinsOnly")}
                    </p>
                  ) : null}
                  <div className="desktop-setup-code-actions">
                    <button
                      type="button"
                      disabled={!generatedCode}
                      className={`desktop-setup-link-btn${codeCopied ? " is-copied" : ""}`}
                      onClick={copyDesktopPairingCode}
                    >
                      {codeCopied ? (
                        <Checkmark24Regular />
                      ) : (
                        <Copy24Regular />
                      )}
                      {codeCopied ? t("copied") : t("copyCode")}
                    </button>
                    <span
                      className="desktop-setup-code-actions-sep"
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      className="desktop-setup-link-btn"
                      onClick={fetchGenerateCode}
                      disabled={isLoadingCode}
                    >
                      {isLoadingCode ? (
                        <Spinner size="tiny" />
                      ) : (
                        <ArrowClockwise24Regular />
                      )}
                      {isLoadingCode
                        ? t("generatingCode")
                        : t("generateNewCode")}
                    </button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <SubscriptionModal
        show={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        teamId={props?.teamId}
        userId={props?.userId}
        tenantId={props?.tenantId}
      />
      <SafetyCheckUpdatesModal
        open={showWhatsNewModal}
        onOpenChange={setShowWhatsNewModal}
      />
      <Notification
        notificationText={notificationText}
        showNotification={showNotification}
        hideNotificationFn={() => setShowNotification(false)}
      ></Notification>
      <ErrorDialogComponent />
    </>
  );
};

export default Help;
