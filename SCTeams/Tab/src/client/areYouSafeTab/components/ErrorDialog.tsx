import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
} from "@fluentui/react-components";
import React from "react";

type ErrorDialogType = {
  show: boolean;
  title?: string;
  message: string;
  onClose: () => void;
};

const ErrorDialog: React.FC<ErrorDialogType> = ({ show, title = "Error", message, onClose }) => {
  return (
    <Dialog
      open={show}
      onOpenChange={(_, d) => {
        if (!d.open) {
          onClose();
        }
      }}
    >
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{message}</p>
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={onClose}>
              OK
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default ErrorDialog;
