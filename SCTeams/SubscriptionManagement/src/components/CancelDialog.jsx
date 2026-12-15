import React from "react";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { APP_NAME } from "../format";

export function CancelDialog({ show, busy, onKeep, onConfirm, onUninstallSteps }) {
  return (
    <Modal show={show} onHide={busy ? undefined : onKeep} centered className="tb-modal" aria-labelledby="tb-cancel-title">
      <Modal.Body>
        <h2 id="tb-cancel-title">Cancel subscription?</h2>
        <p className="mt-3 mb-0">
          Your {APP_NAME} Premium subscription will be cancelled and your account will be downgraded to the Free plan. Assigned licenses stop working and users lose
          access to premium features.
        </p>
        <p className="mt-3 mb-0">
          Cancelling does not uninstall the app.{" "}
          <button className="tb-link-btn" style={{ textDecoration: "underline", fontWeight: 400, padding: 0 }} onClick={onUninstallSteps} disabled={busy}>
            Uninstall steps
          </button>
        </p>
        <div className="tb-actions tb-actions-split">
          <button className="tb-btn primary" onClick={onKeep} disabled={busy}>
            Keep subscription
          </button>
          <button className="tb-btn danger-outline" onClick={onConfirm} disabled={busy}>
            {busy ? (
              <>
                <Spinner size="sm" animation="border" /> Cancelling…
              </>
            ) : (
              "Cancel subscription"
            )}
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
}
