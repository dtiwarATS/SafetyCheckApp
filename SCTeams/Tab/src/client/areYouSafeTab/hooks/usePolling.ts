/**
 * Custom hook for smart polling that only updates when data changes
 * Handles pause/resume, cleanup, and error states
 */

import { useCallback, useEffect, useRef } from 'react';
import { usePolling } from '../context/PollingContext';
import { useAppContext } from '../context/AppContext';

interface UsePollingResult {
  isPolling: boolean;
  pollCount: number;
  lastPollTime: number;
  error: string | null;
  startPolling: () => void;
  stopPolling: () => void;
  pausePolling: () => void;
  resumePolling: () => void;
  forceRefresh: () => Promise<void>;
}

export const usePollingHook = (): UsePollingResult => {
  const pollingContext = usePolling();
  const { state: appState } = useAppContext();
  
  // Auto-start polling when conditions are met
  useEffect(() => {
    if (appState.isAdminUser && !pollingContext.isPolling) {
      pollingContext.startPolling();
    } else if (!appState.isAdminUser && pollingContext.isPolling) {
      pollingContext.stopPolling();
    }
  }, [appState.isAdminUser]); // Remove pollingContext.isPolling dependency

  // Auto-pause when in need assistance mode
  useEffect(() => {
    if (appState.needAssistance && pollingContext.isPolling) {
      pollingContext.pausePolling();
    } else if (!appState.needAssistance && pollingContext.isPolling) {
      pollingContext.resumePolling();
    }
  }, [appState.needAssistance]); // Remove pollingContext.isPolling dependency

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      pollingContext.stopPolling();
    };
  }, []);

  return {
    isPolling: pollingContext.isPolling,
    pollCount: pollingContext.state.pollCount,
    lastPollTime: pollingContext.state.lastPollTime,
    error: pollingContext.state.error,
    startPolling: pollingContext.startPolling,
    stopPolling: pollingContext.stopPolling,
    pausePolling: pollingContext.pausePolling,
    resumePolling: pollingContext.resumePolling,
    forceRefresh: pollingContext.forceRefresh,
  };
};
