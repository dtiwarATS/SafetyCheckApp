import React from "react";
import Modal from "react-bootstrap/Modal";
import { APP_NAME } from "../format";

const STEPS = [
  ["Open the team in Microsoft Teams", `Go to the team where ${APP_NAME} is installed.`],
  ["Open Manage team", "Select the more options menu next to the team name, then Manage team."],
  ["Go to the Apps tab", `Find ${APP_NAME} in the list of installed apps.`],
  ["Uninstall", "Select the more options menu on the app row, then Uninstall, and confirm."],
];

export function UninstallStepsDialog({ show, onClose }) {
  return (
    <Modal show={show} onHide={onClose} centered className="tb-modal" aria-labelledby="tb-uninstall-title">
      <Modal.Body>
        <h2 id="tb-uninstall-title">How to uninstall the app</h2>
        <p className="tb-small">Uninstalling removes {APP_NAME} from your team. Your subscription is not affected.</p>
        <ol className="tb-steps">
          {STEPS.map(([title, text], i) => (
            <li key={title}>
              <span className="tb-num">{i + 1}</span>
              <div className="tb-st">
                <b>{title}</b>
                <span className="tb-muted tb-small">{text}</span>
              </div>
            </li>
          ))}
        </ol>
        <div className="tb-actions">
          <button className="tb-btn primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
}
