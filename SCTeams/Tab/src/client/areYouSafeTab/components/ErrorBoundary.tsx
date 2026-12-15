import React, { Component } from "react";
import { processError } from "../service/botService";
import ErrorDialog from "./ErrorDialog";
import { extractErrorMessage } from "../utils/errorHandler";

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

class ErrorBoundary extends Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error) {
    // Update state so the next render will show the fallback UI.
    return { hasError: true, error, errorInfo: null };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.log("componentDidCatch", error, errorInfo);
    this.setState({ error, errorInfo });
    processError(error, "", "", "", `ErrorBoundary: ${errorInfo.componentStack}`);
  }

  handleClose = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError && this.state.error) {
      const errorMessage = extractErrorMessage(this.state.error);
      return (
        <ErrorDialog
          show={true}
          title="Application Error"
          message={errorMessage || "An unexpected error occurred. Please refresh the page and try again."}
          onClose={this.handleClose}
        />
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
