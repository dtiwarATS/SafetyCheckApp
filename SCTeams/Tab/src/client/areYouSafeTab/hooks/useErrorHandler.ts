import React, { useState, useCallback } from "react";
import ErrorDialog from "../components/ErrorDialog";
import { extractErrorMessage, logError } from "../utils/errorHandler";

interface UseErrorHandlerOptions {
  teamId?: string;
  userName?: string;
  userAadObjId?: string;
}

interface UseErrorHandlerReturn {
  showError: (error: any, title?: string, context?: string) => void;
  hideError: () => void;
  ErrorDialogComponent: () => React.ReactElement;
}

export const useErrorHandler = (options: UseErrorHandlerOptions = {}): UseErrorHandlerReturn => {
  const [errorDialog, setErrorDialog] = useState<{
    show: boolean;
    title: string;
    message: string;
  }>({
    show: false,
    title: "Error",
    message: "",
  });

  const showError = useCallback(
    (error: any, title?: string, context?: string) => {
      const errorMessage = extractErrorMessage(error);
      const errorTitle = title || "Error";

      // Log error to backend (non-blocking)
      logError(error, context, options.teamId, options.userName, options.userAadObjId).catch(() => {
        // Silently fail if logging fails
      });

      // Show error dialog
      setErrorDialog({
        show: true,
        title: errorTitle,
        message: errorMessage,
      });
    },
    [options.teamId, options.userName, options.userAadObjId]
  );

  const hideError = useCallback(() => {
    setErrorDialog((prev) => ({ ...prev, show: false }));
  }, []);

  const ErrorDialogComponent = (): React.ReactElement => {
    return React.createElement(ErrorDialog, {
      show: errorDialog.show,
      title: errorDialog.title,
      message: errorDialog.message,
      onClose: hideError,
    });
  };

  return {
    showError,
    hideError,
    ErrorDialogComponent,
  };
};
