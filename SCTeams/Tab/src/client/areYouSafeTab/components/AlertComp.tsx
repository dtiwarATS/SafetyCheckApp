import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
} from "@fluentui/react-components";
import React, { useState, useEffect } from "react";
import { Modal } from "react-bootstrap";

type AlertCompType = {
  show: boolean;
  showOkBtn?: boolean;
  showCancelBtn: boolean;
  okBtnText?: string;
  cancelBtnText?: string;
  header?: string;
  message: string;
  data: any;
  onBtnOkClickCallbackFn?: (e: any) => void;
  onBtnCancelClickCallbackFn?: (e: any) => void;
};

const AlertComp: React.FC<AlertCompType> = (prop) => {
  const [show, setShow] = useState(false);

  let showAlert = prop.show;
  useEffect(() => {
    if (showAlert && prop.message != null && prop.message.trim().length > 0) {
      setShow(true);
    } else if (!showAlert) {
      setShow(false);
    }
  }, [showAlert]);

  const onBtnOkClick = () => {
    console.log(prop.data);
    if (
      prop.onBtnOkClickCallbackFn &&
      typeof prop.onBtnOkClickCallbackFn === "function"
    ) {
      prop.onBtnOkClickCallbackFn(prop.data);
    } else {
      setShow(false);
    }
  };

  const onBtnCancelClick = () => {
    if (
      prop.onBtnCancelClickCallbackFn &&
      typeof prop.onBtnCancelClickCallbackFn === "function"
    ) {
      prop.onBtnCancelClickCallbackFn(prop.data);
    } else {
      setShow(false);
    }
  };
  return (
    <>
      {/* <Modal
        show={show}
        onHide={() => setShow(false)}
        centered
        backdrop="static"
      >
        <Modal.Header closeButton>
          <Modal.Title>{prop.header}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p>{prop.message}</p>
        </Modal.Body>
        <Modal.Footer>
          <Button onClick={onBtnCancelClick} id="btnCancel" variant="secondary">
            {prop.cancelBtnText}
          </Button>
          <Button onClick={onBtnOkClick} id="btnOk" variant="primary">
            {prop.okBtnText}
          </Button>
        </Modal.Footer>
      </Modal> */}
      <Dialog
        open={show}
        onOpenChange={(_, d) => {
          setShow(d.open);
        }}
      >
        <DialogSurface>
          <DialogBody>
            {prop.header ? <DialogTitle>{prop.header}</DialogTitle> : null}
            <DialogContent>
              <p>{prop.message}</p>
            </DialogContent>
            {/* Actions */}
            <DialogActions>
              {prop.showCancelBtn !== false && (
                <DialogTrigger disableButtonEnhancement>
                  <Button
                    appearance="secondary"
                    onClick={() => {
                      onBtnCancelClick();
                    }}
                  >
                    {prop.cancelBtnText}
                  </Button>
                </DialogTrigger>
              )}
              {prop.showOkBtn !== false && (
                <Button
                  appearance="primary"
                  style={{ marginLeft: "8px" }}
                  onClick={onBtnOkClick}
                >
                  {prop.okBtnText}
                </Button>
              )}
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </>
  );
};

export default AlertComp;
