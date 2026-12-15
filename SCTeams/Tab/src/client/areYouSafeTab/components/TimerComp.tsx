import React, { useEffect, useState } from "react";
import { Button } from "react-bootstrap";
import Modal from "react-bootstrap/Modal";
import { CountdownCircleTimer } from "react-countdown-circle-timer";

const renderTime = ({ remainingTime }) => {
  return (
    <div className="timer">
      <div style={{ fontSize: "40px" }} className="value">
        {remainingTime}
      </div>
    </div>
  );
};

function Timer(props) {
  const onCompleteTimer = () => {
    props.onCompleteTimer();
  };
  return (
    <div
      className="timer-wrapper"
      style={{ display: "flex", justifyContent: "center" }}
    >
      <CountdownCircleTimer
        size={100}
        strokeWidth={6}
        isPlaying
        duration={5}
        colors={"#051e80"}
        onComplete={() => onCompleteTimer()}
      >
        {renderTime}
      </CountdownCircleTimer>
    </div>
  );
}

function TimerModal(props) {
  console.log("props", { props });
  const { displayModal } = props;
  const [showModal, setShowModal] = useState(displayModal);
  const closeModal = () => {
    setShowModal(false);
    props.onTimerCancelClick();
  };
  const onTimerCompleteClick = () => {
    setShowModal(false);
    props.onTimerCompleteClick();
  };
  useEffect(() => {
    setShowModal(props.displayModal);
  }, [props]);
  return (
    showModal && (
      <div
        className="modal show"
        style={{ display: "block", position: "initial" }}
      >
        <Modal show={showModal} centered>
          <Modal.Body style={{ textAlign: "center" }}>
            <div
              style={{
                fontSize: "14px",
                textAlign: "center",
                marginTop: "20px",
                marginBottom: "20px",
              }}
            >
              You are about to send a message to{" "}
              <span style={{ fontWeight: "bold" }}>{props.NAAdmin}</span>{" "}
              requesting assistance.
            </div>
            <Timer onCompleteTimer={onTimerCompleteClick} />
            <div
              style={{
                textAlign: "center",
                marginTop: "20px",
              }}
            >
              To stop the message from being sent, click the <b>Cancel</b>{" "}
              button below.
            </div>
          </Modal.Body>
          <Modal.Footer style={{ justifyContent: "center" }}>
            <Button onClick={closeModal} variant="secondary">
              Cancel
            </Button>
          </Modal.Footer>
        </Modal>
      </div>
    )
  );
}

export default TimerModal;
