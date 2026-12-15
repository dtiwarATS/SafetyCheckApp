import { tokens } from "@fluentui/react-components";
import React, { useState, useEffect } from "react";
import { ToastContainer, Toast } from "react-bootstrap";
import { CheckCircleFill } from "react-bootstrap-icons";

type NotificationType = {
  showNotification: boolean;
  notificationText: string;
  hideNotificationFn: () => void;
  /** When false, toast stays until dismissed or text is replaced. Default true. */
  autohide?: boolean;
  delay?: number;
};

const Notification: React.FC<NotificationType> = (prop) => {
  const [showNotificationState, setShowNotificationState] =
    useState<boolean>(false);
  const showNotification = prop.showNotification;
  const autohide = prop.autohide !== false;
  const delay = prop.delay ?? 3000;

  useEffect(() => {
    if (
      showNotification &&
      prop.notificationText != null &&
      prop.notificationText.trim().length > 0
    ) {
      setShowNotificationState(true);
    } else if (!showNotification) {
      setShowNotificationState(false);
    }
  }, [showNotification, prop.notificationText]);

  const hideNotification = () => {
    setShowNotificationState(false);
    prop.hideNotificationFn();
  };
  return (
    <ToastContainer
      className="p-3"
      position="top-center"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      style={{
        width: "auto",
        maxWidth: "calc(100vw - 24px)",
        zIndex: 1100,
      }}
    >
      <Toast
        key={`${prop.notificationText}-${autohide}-${delay}`}
        onClose={() => hideNotification()}
        show={showNotificationState}
        delay={delay}
        autohide={autohide}
        style={{
          backgroundColor: tokens.colorNeutralBackground1,
          width: "max-content",
          maxWidth: "calc(100vw - 48px)",
          border: "1px solid rgba(0, 0, 0, 0.1)",
          boxShadow: "0 0.5rem 1rem rgba(0, 0, 0, 0.15)",
        }}
      >
        <Toast.Body
          className="d-flex align-items-center"
          style={{
            backgroundColor: tokens.colorNeutralBackground1,
            padding: "12px 16px",
            gap: "10px",
            borderRadius: "inherit",
          }}
        >
          <CheckCircleFill
            color="#198754"
            size={20}
            className="flex-shrink-0"
            aria-hidden="true"
          />
          <span
            style={{
              whiteSpace: "nowrap",
              color: "#212529",
              lineHeight: "20px",
            }}
          >
            {prop.notificationText}
          </span>
        </Toast.Body>
      </Toast>
    </ToastContainer>
  );
};

export default Notification;
