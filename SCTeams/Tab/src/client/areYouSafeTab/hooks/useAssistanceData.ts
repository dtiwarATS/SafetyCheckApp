/**
 * Custom hook for user assistance data management
 * Manages assistance data with smart comparison and caching
 */

import { useCallback, useMemo } from 'react';
import { useAppContext, UserAssistanceData } from '../context/AppContext';
import {
  apiCache,
  beginAssistanceFetch,
  cachedFetch,
  isCurrentAssistanceFetch,
  mergeAssistanceRows,
} from '../utils/apiCache';
import { tabConfig } from '../tabConfig';

interface UseAssistanceDataResult {
  assistanceData: UserAssistanceData[];
  isLoading: boolean;
  error: string | null;
  refreshAssistance: () => Promise<void>;
  updateAssistanceData: (data: UserAssistanceData[]) => void;
  getCurrentAssistanceData: () => UserAssistanceData | null;
  getAssistanceHistory: () => UserAssistanceData[];
}

export const useAssistanceData = (teamId: string | null, userId: string): UseAssistanceDataResult => {
  const { 
    state, 
    updateAssistanceDataIfChanged, 
    setAssistanceData,
    setLoading,
    setError 
  } = useAppContext();

  const refreshAssistance = useCallback(async () => {
    if (!userId) return;
    const fetchId = beginAssistanceFetch();

    try {
      // Only set loading if we don't have cached data to show
      if (!state.allUserAssistanceData) {
        setLoading('isAssistanceDataLoading', true);
      }
      setError(null);

      // Check cache first
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllUserAssistanceData/?&teamid=${teamId}&userId=${userId}`;
      const cachedData = apiCache.get<any>(url);
      
      // Show cached data immediately if present and we don't have any data yet
      if (cachedData && Array.isArray(cachedData) && !state.allUserAssistanceData) {
        console.log('✅ Loading assistance data from cache first');
        updateAssistanceDataIfChanged(mergeAssistanceRows(cachedData));
        setLoading('isAssistanceDataLoading', false);
      }

      // Always fetch fresh data from DB in background
      console.log('🔍 Fetching fresh assistance data from API...');
      const apiStartTime = performance.now();

      // Always fetch fresh data from DB (skipCache: true ensures we get latest data)
      const data = await cachedFetch(
        url,
        undefined,
        { 
          ttl: 5 * 60 * 1000, // 5 minutes cache for assistance data
          skipCache: true // Always fetch fresh data from DB
        }
      );

      const apiEndTime = performance.now();
      console.log(`📊 Assistance data API call completed in ${(apiEndTime - apiStartTime).toFixed(2)}ms`);

      // Ignore a slower in-flight load so it cannot wipe a newer SOS request.
      if (!isCurrentAssistanceFetch(fetchId)) {
        return;
      }

      // Update with fresh data when it arrives
      if (data && Array.isArray(data)) {
        const hasChanged = updateAssistanceDataIfChanged(mergeAssistanceRows(data));
        if (hasChanged) {
          console.log(`✅ Assistance data updated with fresh data (${data.length} items)`);
        } else {
          console.log('ℹ️ Assistance data unchanged (no differences detected)');
        }
      }
    } catch (error) {
      // Background data: no error dialog. Keep what is on screen; the next poll retries.
      console.warn('Error refreshing assistance data (will retry on next poll):', error);
    } finally {
      if (isCurrentAssistanceFetch(fetchId)) {
        setLoading('isAssistanceDataLoading', false);
      }
    }
  }, [teamId, userId, state.allUserAssistanceData, updateAssistanceDataIfChanged, setLoading, setError]);

  const updateAssistanceData = useCallback((data: UserAssistanceData[]) => {
    setAssistanceData(data);
  }, [setAssistanceData]);

  const getCurrentAssistanceData = useCallback((): UserAssistanceData | null => {
    if (!state.allUserAssistanceData || state.allUserAssistanceData.length === 0) {
      return null;
    }

    // Return the most recent assistance request
    return state.allUserAssistanceData.reduce((latest, current) => {
      const latestDate = new Date(latest.requested_date);
      const currentDate = new Date(current.requested_date);
      return currentDate > latestDate ? current : latest;
    });
  }, [state.allUserAssistanceData]);

  const getAssistanceHistory = useCallback((): UserAssistanceData[] => {
    if (!state.allUserAssistanceData) return [];

    // Return assistance data sorted by date (newest first)
    return [...state.allUserAssistanceData].sort((a, b) => {
      const dateA = new Date(a.requested_date);
      const dateB = new Date(b.requested_date);
      return dateB.getTime() - dateA.getTime();
    });
  }, [state.allUserAssistanceData]);

  // Memoize the result to prevent unnecessary re-renders
  const result = useMemo(() => ({
    assistanceData: state.allUserAssistanceData,
    isLoading: state.isAssistanceDataLoading,
    error: state.error,
    refreshAssistance,
    updateAssistanceData,
    getCurrentAssistanceData,
    getAssistanceHistory,
  }), [
    state.allUserAssistanceData,
    state.isAssistanceDataLoading,
    state.error,
    refreshAssistance,
    updateAssistanceData,
    getCurrentAssistanceData,
    getAssistanceHistory,
  ]);

  return result;
};
