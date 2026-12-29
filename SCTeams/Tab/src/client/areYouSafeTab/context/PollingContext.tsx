/**
 * Polling Context for managing smart polling with data comparison
 * Separates polling logic from UI components to prevent unnecessary re-renders
 */

import React, {
  createContext,
  useContext,
  useRef,
  useCallback,
  useEffect,
  ReactNode,
  useMemo,
} from "react";
import { useAppContext } from "./AppContext";
import { tabConfig } from "../tabConfig";
import {
  apiCache,
  beginAssistanceFetch,
  cachedFetch,
  isCurrentAssistanceFetch,
  mergeAssistanceRows,
} from "../utils/apiCache";

interface PollingState {
  isPolling: boolean;
  intervalId: number | null;
  lastPollTime: number;
  pollCount: number;
  error: string | null;
}

interface PollingContextType {
  state: PollingState;
  startPolling: () => void;
  stopPolling: () => void;
  pausePolling: () => void;
  resumePolling: () => void;
  forceRefresh: () => Promise<void>;
  refreshAssistanceData: (options?: { silent?: boolean }) => Promise<any>;
  isPolling: boolean;
}

const PollingContext = createContext<PollingContextType | undefined>(undefined);

interface PollingProviderProps {
  children: ReactNode;
  teamId: string | null;
  userId: string;
  intervalMs?: number;
}

export const PollingProvider: React.FC<PollingProviderProps> = ({
  children,
  teamId,
  userId,
  // Each poll runs the heavy incident-list query on the server, so poll every
  // 30s (was 3s); polling also pauses while the page is hidden (see below).
  intervalMs = 30000,
}) => {
  const {
    state: appState,
    updateIncidentListIfChanged,
    updateAssistanceDataIfChanged,
    updateEmergencyContactsIfChanged,
    setLoading,
    setError,
    isIncidentDeleted,
  } = useAppContext();

  const pollingStateRef = useRef<PollingState>({
    isPolling: false,
    intervalId: null,
    lastPollTime: 0,
    pollCount: 0,
    error: null,
  });

  const intervalRef = useRef<number | null>(null);
  const isPausedRef = useRef(false);
  const pollInFlightRef = useRef(false);
  const pollStartTimeRef = useRef<number | null>(null);

  // Import API functions (these will be updated to use caching)
  const refreshIncidentList = useCallback(async () => {
    if (!userId) return;

    try {
      // Do not toggle incident loading state during background polls

      // Always fetch fresh data from API (skip cache completely)
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllIncData/?teamId=${teamId}&userId=${userId}`;
      console.log("🔄 Polling: Fetching fresh incident data from API...");

      const responseData: any = await cachedFetch(url, undefined, {
        skipCache: true, // Always skip cache to get latest data
      });

      if (responseData?.respData) {
        // Compare fresh data with current state
        // Preserve optimistic incidents and merge counts when API data is incomplete
        const nowTs = Date.now();
        const currentList = appState.incidentList || [];
        const apiList = Array.isArray(responseData.respData)
          ? responseData.respData
          : [];

        // Normalize incId for comparison (handle both string and number)
        const normalizeIncId = (id: any) => (id != null ? Number(id) : null);

        // Filter out deleted incidents (within 20-second window)
        const filteredApiList = apiList.filter((inc: any) => {
          const normalizedId = normalizeIncId(inc?.incId);
          if (normalizedId == null) return false;
          // Exclude if incident was deleted within the last 20 seconds
          return !isIncidentDeleted(normalizedId);
        });

        const apiIds = new Set(
          filteredApiList
            .map((i: any) => normalizeIncId(i?.incId))
            .filter((id: any) => id != null)
        );

        // Create a map of optimistic incidents by incId for quick lookup (normalized)
        const optimisticMap = new Map();
        currentList.forEach((i: any) => {
          if (
            i?.isOptimistic &&
            i?.optimisticUntil &&
            i.optimisticUntil > nowTs &&
            i?.incId
          ) {
            const normalizedId = normalizeIncId(i.incId);
            if (normalizedId != null) {
              optimisticMap.set(normalizedId, i);
            }
          }
        });

        // Keep optimistic incidents that aren't in API yet (using normalized IDs)
        // Also filter out any duplicates that might already be in the API list
        const optimisticKeep = currentList.filter((i: any) => {
          if (
            !i?.isOptimistic ||
            !i?.optimisticUntil ||
            i.optimisticUntil <= nowTs
          )
            return false;
          const normalizedId = normalizeIncId(i.incId);
          // Only keep if not in API and not already processed
          return normalizedId != null && !apiIds.has(normalizedId);
        });

        // Merge API data with optimistic counts where API data might be incomplete
        const mergedApiList = filteredApiList.map((apiInc: any) => {
          const normalizedApiId = normalizeIncId(apiInc?.incId);
          const optimisticInc =
            normalizedApiId != null ? optimisticMap.get(normalizedApiId) : null;

          if (optimisticInc) {
            // For newly created incidents, API might return with incomplete counts
            // Preserve optimistic counts if API counts are zero/incomplete
            const isNewlyCreated =
              optimisticInc.optimisticUntil &&
              optimisticInc.optimisticUntil - Date.now() > 30000; // Still within optimistic window

            if (isNewlyCreated) {
              // Merge: prefer optimistic counts if API has zeros, but use API if it has actual values
              const mergedInc = { ...apiInc };

              // For needAssistanceCount: use optimistic if API is 0 and optimistic has a value
              if (
                apiInc.needAssistanceCount === 0 &&
                optimisticInc.needAssistanceCount > 0
              ) {
                mergedInc.needAssistanceCount =
                  optimisticInc.needAssistanceCount;
                mergedInc.needAssistance = optimisticInc.needAssistance || [];
              }

              // For safeCount: use optimistic if API is 0 and optimistic has a value
              if (apiInc.safeCount === 0 && optimisticInc.safeCount > 0) {
                mergedInc.safeCount = optimisticInc.safeCount;
                mergedInc.safe = optimisticInc.safe || [];
              }

              // For notRespondedCount: preserve optimistic if it's more accurate (initial state)
              if (
                optimisticInc.notRespondedCount > 0 &&
                (apiInc.notRespondedCount === 0 ||
                  optimisticInc.notRespondedCount > apiInc.notRespondedCount)
              ) {
                mergedInc.notRespondedCount = optimisticInc.notRespondedCount;
                mergedInc.notResponded = optimisticInc.notResponded || [];
              }

              // Keep optimistic flag for a bit longer to prevent count resets
              mergedInc.isOptimistic = true;
              mergedInc.optimisticUntil = optimisticInc.optimisticUntil;

              console.log(
                `🔄 Merged optimistic counts for incident ${apiInc.incId}:`,
                {
                  needAssistance: `${apiInc.needAssistanceCount} -> ${mergedInc.needAssistanceCount}`,
                  safe: `${apiInc.safeCount} -> ${mergedInc.safeCount}`,
                  notResponded: `${apiInc.notRespondedCount} -> ${mergedInc.notRespondedCount}`,
                }
              );

              return mergedInc;
            }
          }
          return apiInc;
        });

        // Combine: optimistic incidents not yet in API + merged API incidents
        // The merge logic above (lines 145-204) already handles merging optimistic data into API incidents
        // So if an incident is in the API, it will be in mergedApiList (possibly with merged optimistic data)
        // and won't be in optimisticKeep (because optimisticKeep filters out incidents that are in API)
        // This ensures no duplicates
        const mergedWithOptimistic =
          optimisticKeep.length > 0
            ? [...optimisticKeep, ...mergedApiList]
            : mergedApiList;
        
        // Final deduplication pass to catch any edge cases (shouldn't be needed, but safety first)
        const mergedIds = new Set();
        const mergedList = mergedWithOptimistic.filter((inc: any) => {
          const normalizedId = normalizeIncId(inc?.incId);
          if (normalizedId == null) return false;
          if (mergedIds.has(normalizedId)) {
            console.warn(
              `⚠️ Duplicate incident ${inc.incId} detected and removed (keeping first occurrence)`
            );
            return false;
          }
          mergedIds.add(normalizedId);
          return true;
        });

        // Recalculate notRespondedCount for all incidents to ensure accuracy
        // Formula: notRespondedCount = selectedMembersCount (or membersCount) - safeCount - needAssistanceCount
        const recalculatedList = mergedList.map((inc: any) => {
          const totalSelected =
            typeof inc.selectedMembersCount === "number" &&
            inc.selectedMembersCount >= 0
              ? inc.selectedMembersCount
              : typeof inc.membersCount === "number"
              ? inc.membersCount
              : 0;

          const calculatedNotResponded = Math.max(
            0,
            (totalSelected || 0) -
              (inc.safeCount || 0) -
              (inc.needAssistanceCount || 0)
          );

          // Only update if the calculated value differs from the stored value
          if (calculatedNotResponded !== (inc.notRespondedCount || 0)) {
            return {
              ...inc,
              notRespondedCount: calculatedNotResponded,
            };
          }
          return inc;
        });

        // Log for debugging
        if (optimisticKeep.length > 0) {
          console.log(
            `📌 Keeping ${optimisticKeep.length} optimistic incident(s) not yet in API:`,
            optimisticKeep.map((i: any) => i.incId)
          );
        }
        console.log(
          `📊 Polling merge result: ${recalculatedList.length} total incidents (${optimisticKeep.length} optimistic, ${mergedApiList.length} from API)`
        );

        const hasChanged = updateIncidentListIfChanged(recalculatedList);

        if (hasChanged) {
          // Data has changed - update cache with fresh data AND update UI
          console.log(
            `✅ Polling: Incident list updated (${recalculatedList.length} incidents)`
          );

          // Update cache with fresh data for future use (use recalculated list, not raw API response)
          const responseDataWithRecalculated = {
            ...responseData,
            respData: recalculatedList,
          };
          apiCache.set(
            url,
            responseDataWithRecalculated,
            undefined,
            2 * 60 * 1000
          ); // 2 minutes TTL
        } else {
          // No changes detected - don't update cache or UI (save resources)
          console.log("ℹ️ Polling: No changes detected in incident list");
        }
      } else {
        console.warn("⚠️ Polling: No data received from API");
      }
    } catch (error) {
      // Background refresh: keep the last data and log only. setError() opens a blocking error
      // dialog (DashboardNew), which must not interrupt the user for a failed background poll.
      console.warn("❌ Polling error refreshing incident list:", error);
    } finally {
      // No-op: keep UI stable during background polling
    }
  }, [
    teamId,
    userId,
    updateIncidentListIfChanged,
    setLoading,
    setError,
    isIncidentDeleted,
  ]);

  const refreshAssistanceData = useCallback(async (options?: { silent?: boolean }) => {
    if (!userId) return;
    const silent = options?.silent === true;
    const fetchId = beginAssistanceFetch();
    var assData: any = [];
    try {
      if (!silent) {
        setLoading("isAssistanceDataLoading", true);
      }

      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllUserAssistanceData/?&teamid=${teamId}&userId=${userId}`;
      apiCache.delete(url);
      const response = await fetch(url);
      const data = await response.json();

      if (!isCurrentAssistanceFetch(fetchId)) {
        return assData;
      }

      if (data && Array.isArray(data)) {
        assData = data;
        const hasChanged = updateAssistanceDataIfChanged(mergeAssistanceRows(data));
        if (hasChanged) {
          console.log("Assistance data updated");
        }
      }
      return assData;
    } catch (error) {
      // Background refresh: keep the last data and log only. setError() opens a blocking error
      // dialog (DashboardNew), which must not interrupt the user for a failed background poll.
      console.warn("Error refreshing assistance data:", error);
    } finally {
      if (isCurrentAssistanceFetch(fetchId)) {
        setLoading("isAssistanceDataLoading", false);
      }
    }
  }, [teamId, userId, updateAssistanceDataIfChanged, setLoading, setError]);

  // Helper function to flatten nested array structure
  const flattenEmergencyContacts = useCallback((data: any): any[] => {
    if (!data || !Array.isArray(data)) {
      return [];
    }

    // Check if the array contains nested arrays (e.g., [[{...}], []])
    const isNested = data.length > 0 && Array.isArray(data[0]);

    if (isNested) {
      // Flatten the nested array structure
      return data
        .flat()
        .filter((item: any) => item && typeof item === "object");
    }

    // Already flat array
    return data.filter((item: any) => item && typeof item === "object");
  }, []);

  const refreshEmergencyContacts = useCallback(async () => {
    if ( !userId ) return;

    try {
      setLoading("isEmergencyContactsLoading", true);

      // This will be replaced with the cached version
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getEmergencyContactUsers/?teamid=${teamId}&userId=${userId}`;
      const response = await fetch(url);
      const data = await response.json();

      if (data && Array.isArray(data)) {
        const flattened = flattenEmergencyContacts(data);
        const hasChanged = updateEmergencyContactsIfChanged(flattened);
        if (hasChanged) {
          console.log("Emergency contacts updated");
        }
      }
    } catch (error) {
      console.error("Error refreshing emergency contacts:", error);
      setError(`Failed to refresh emergency contacts: ${error.message}`);
    } finally {
      setLoading("isEmergencyContactsLoading", false);
    }
  }, [
    teamId,
    userId,
    updateEmergencyContactsIfChanged,
    setLoading,
    setError,
    flattenEmergencyContacts,
  ]);

  const performPoll = useCallback(async () => {
    if (isPausedRef.current || !pollingStateRef.current.isPolling) return;

    // Prevent overlapping polls with a 2-minute fallback window
    if (pollInFlightRef.current) {
      const started = pollStartTimeRef.current || Date.now();
      const elapsed = Date.now() - started;
      if (elapsed < 120000) {
        return;
      }
      console.warn(
        `⏳ Previous poll in-flight for ${Math.round(
          elapsed / 1000
        )}s; starting a new one (2m fallback).`
      );
    }

    try {
      pollInFlightRef.current = true;
      pollStartTimeRef.current = Date.now();
      pollingStateRef.current.pollCount++;
      pollingStateRef.current.lastPollTime = Date.now();
      pollingStateRef.current.error = null;

      // Poll only incidents on each tick; do not refresh assistance/emergency on interval
      await refreshIncidentList();

      console.log(`Poll #${pollingStateRef.current.pollCount} completed`);
    } catch (error) {
      console.error("Polling error:", error);
      pollingStateRef.current.error = error.message;
      // Background refresh: keep the last data and log only. setError() opens a blocking error
      // dialog (DashboardNew), which must not interrupt the user for a failed background poll.
      console.warn("Polling error (background):", error?.message || error);
    } finally {
      pollInFlightRef.current = false;
      pollStartTimeRef.current = null;
    }
  }, [
    appState.isAdminUser,
    appState.needAssistance,
    refreshIncidentList,
    refreshAssistanceData,
    refreshEmergencyContacts,
    setError,
  ]);

  const startPolling = useCallback(() => {
    if (pollingStateRef.current.isPolling) return;

    // Intentionally keep minimal log output
    pollingStateRef.current.isPolling = true;
    pollingStateRef.current.error = null;

    // No poll right away: the dashboard loads the incident list itself when it opens, and an
    // immediate poll fetched the same (large) list a second time in parallel. First poll after one interval.

    // Set up interval (if the page is hidden, the visibility handler starts it
    // once the page becomes visible)
    if (!document.hidden) {
      intervalRef.current = window.setInterval(performPoll, intervalMs);
      pollingStateRef.current.intervalId = intervalRef.current;
    }
  }, [performPoll, intervalMs]);

  const stopPolling = useCallback(() => {
    if (!pollingStateRef.current.isPolling) return;

    // Intentionally keep minimal log output
    pollingStateRef.current.isPolling = false;
    isPausedRef.current = false;

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      pollingStateRef.current.intervalId = null;
    }
  }, []);

  // Don't poll while the page isn't visible (Teams keeps tabs loaded in the
  // background, windows get minimised). Refresh once as soon as it's visible.
  useEffect(() => {
    const clearTimer = () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
        pollingStateRef.current.intervalId = null;
      }
    };
    const onVisibilityChange = () => {
      if (!pollingStateRef.current.isPolling) return;
      if (document.hidden) {
        clearTimer();
      } else if (!intervalRef.current) {
        performPoll();
        intervalRef.current = window.setInterval(performPoll, intervalMs);
        pollingStateRef.current.intervalId = intervalRef.current;
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [performPoll, intervalMs]);

  // Stop polling when the provider unmounts (leaving the dashboard).
  useEffect(() => {
    return () => {
      pollingStateRef.current.isPolling = false;
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

  const pausePolling = useCallback(() => {
    // Intentionally keep minimal log output
    isPausedRef.current = true;
  }, []);

  const resumePolling = useCallback(() => {
    // Intentionally keep minimal log output
    isPausedRef.current = false;
  }, []);

  const forceRefresh = useCallback(async () => {
    // Intentionally keep minimal log output
    await performPoll();
  }, [performPoll]);

  const contextValue: PollingContextType = useMemo(
    () => ({
      state: pollingStateRef.current,
      startPolling,
      stopPolling,
      pausePolling,
      resumePolling,
      forceRefresh,
      refreshAssistanceData,
      isPolling: pollingStateRef.current.isPolling,
    }),
    [startPolling, stopPolling, pausePolling, resumePolling, forceRefresh, refreshAssistanceData]
  );

  return (
    <PollingContext.Provider value={contextValue}>
      {children}
    </PollingContext.Provider>
  );
};

export const usePolling = (): PollingContextType => {
  const context = useContext(PollingContext);
  if (context === undefined) {
    throw new Error("usePolling must be used within a PollingProvider");
  }
  return context;
};

// Hook for components that need to know polling status
export const usePollingStatus = () => {
  const { state, isPolling } = usePolling();
  return {
    isPolling,
    pollCount: state.pollCount,
    lastPollTime: state.lastPollTime,
    error: state.error,
  };
};
