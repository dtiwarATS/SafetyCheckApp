import React from "react";
import Modal from "react-bootstrap/Modal";
import Spinner from "react-bootstrap/Spinner";
import { plural } from "../format";
import { Person } from "./Person";

export function RemoveLicensesDialog({ show, users, assignCount = 0, busy, onCancel, onConfirm }) {
  return (
    <Modal show={show} onHide={busy ? undefined : onCancel} centered className="tb-modal" aria-labelledby="tb-remove-title">
      <Modal.Body>
        <h2 id="tb-remove-title">Remove {plural(users.length, "license")}?</h2>
        <p className="tb-small mt-2 mb-0">
          These users will lose access to premium features. You can assign the licenses to someone else afterwards.
          {assignCount > 0 && ` Your other ${plural(assignCount, "change")} will be saved too.`}
        </p>
        <div className="tb-pick-list">
          {users.map((u) => (
            <Person key={u.userId} user={u} />
          ))}
        </div>
        <div className="tb-actions">
          <button className="tb-btn" onClick={onCancel} disabled={busy}>
            Go back
          </button>
          <button className="tb-btn danger" onClick={onConfirm} disabled={busy}>
            {busy ? <Spinner size="sm" animation="border" /> : "Yes, remove"}
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
}
