import axios from "axios";

/**
 * Extracts a user-friendly error message from various error types
 * @param error - The error object (can be Error, AxiosError, string, or any)
 * @returns A user-friendly error message string
 */
export const extractErrorMessage = (error: any): string => {
  if (!error) {
    return "An error occurred";
  }

  // Handle string errors
  if (typeof error === "string") {
    return error;
  }

  // Handle Axios errors
  if (axios.isAxiosError(error)) {
    // Network error
    if (error.code === "ECONNABORTED" || error.code === "ERR_NETWORK" || !error.response) {
      return "Network error. Please check your connection and try again.";
    }

    // HTTP error responses
    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;

      // Try to extract message from response data
      if (data) {
        if (typeof data === "string") {
          return data;
        }
        if (data.message) {
          return data.message;
        }
        if (data.error) {
          return typeof data.error === "string" ? data.error : data.error.message || String(data.error);
        }
        if (data.errorMessage) {
          return data.errorMessage;
        }
      }

      // Fallback to status-based messages
      switch (status) {
        case 400:
          return "Bad request. Please check your input and try again.";
        case 401:
          return "Unauthorized. Please log in and try again.";
        case 403:
          return "Access denied. You don't have permission to perform this action.";
        case 404:
          return "Resource not found.";
        case 500:
          return "Server error. Please try again later.";
        case 502:
        case 503:
        case 504:
          return "Service temporarily unavailable. Please try again later.";
        default:
          return `Error ${status}: ${error.message || "An error occurred"}`;
      }
    }

    // Axios error without response
    return error.message || "Network error. Please check your connection and try again.";
  }

  // Handle Error objects
  if (error instanceof Error) {
    return error.message || "An error occurred";
  }

  // Handle objects with message property
  if (error.message) {
    return error.message;
  }

  // Handle objects with error property
  if (error.error) {
    return typeof error.error === "string" ? error.error : String(error.error);
  }

  // Fallback: convert to string
  try {
    return String(error);
  } catch {
    return "An unexpected error occurred. Please try again.";
  }
};

/**
 * Logs error to backend for tracking (non-blocking)
 * @param error - The error object
 * @param context - Additional context about where the error occurred
 * @param teamId - Team ID for error tracking
 * @param userName - User name for error tracking
 * @param userAadObjId - User AAD object ID for error tracking
 */
export const logError = async (
  error: any,
  context: string = "",
  teamId: string = "",
  userName: string = "",
  userAadObjId: string = ""
): Promise<void> => {
  try {
    // Import processError dynamically to avoid circular dependencies
    const { processError } = await import("../service/botService");
    await processError(error, teamId, userName, userAadObjId, context);
  } catch (err) {
    // Silently fail if error logging fails
    console.error("Failed to log error:", err);
  }
};
