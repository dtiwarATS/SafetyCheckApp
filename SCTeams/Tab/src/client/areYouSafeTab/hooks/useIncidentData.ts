/**
 * Custom hook for incident data management
 * Encapsulates incident list logic with smart comparison
 */

import { useCallback, useMemo, useEffect } from 'react';
import { useAppContext, Incident } from '../context/AppContext';
import { cachedFetch, cacheInvalidation, apiCache } from '../utils/apiCache';
import { tabConfig } from '../tabConfig';

interface UseIncidentDataResult {
  incidents: Incident[] | null;
  incidentTemplates: any[];
  isLoading: boolean;
  error: string | null;
  refreshIncidents: (skipCache?: boolean) => Promise<void>;
  updateIncidentList: (data: Incident[] | null) => void;
  getFilteredIncidents: (displayDraftInc?: number) => Incident[];
}

export const useIncidentData = (teamId: string | null, userId: string): UseIncidentDataResult => {
  const { 
    state, 
    updateIncidentListIfChanged, 
    setIncidentList,
    setIncidentTemplates,
    setLoading,
    setError 
  } = useAppContext();

  // Load cached data on mount if available
  useEffect(() => {
    if (!userId || state.incidentList !== null) return;

    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllIncData/?teamId=${teamId}&userId=${userId}`;
    const cachedData = apiCache.get<any>(url);
    
    if (cachedData?.respData) {
      console.log('✅ Loading incident data from cache on mount');
      
      // Ensure respData is an array before using it
      if (Array.isArray(cachedData.respData)) {
        setIncidentList(cachedData.respData);
        
        // Also load templates from cached data
        const templateList = cachedData.respData.filter(
          (inc: any) => inc?.isSaveAsTemplate && inc?.incTemplate != null
        ) || [];
        const defaultValue = [{ incId: "-1", incTemplate: "None" }];
        const finalArray = defaultValue.concat(templateList);
        setIncidentTemplates(finalArray);
        
        setLoading('isIncidentListLoading', false);
      } else {
        console.warn('⚠️ Cached respData is not an array:', cachedData.respData);
        // Set empty state if cached data is invalid
        setIncidentList([]);
        setIncidentTemplates([{ incId: "-1", incTemplate: "None" }]);
        setLoading('isIncidentListLoading', false);
      }
    }
    // Note: If no cache, loading state will be handled by refreshIncidents() which is called from DashboardNew
  }, [teamId, userId, state.incidentList, setIncidentList, setIncidentTemplates, setLoading]);

  const refreshIncidents = useCallback(async (skipCache: boolean = false) => {
    if (!userId) return;

    try {
      // Only set loading if we don't have cached data to show
      if (!state.incidentList) {
        setLoading('isIncidentListLoading', true);
      }
      setError(null);

      // Invalidate cache if skipCache is true (e.g., after creating/updating an incident)
      if (skipCache) {
        console.log('🗑️ Invalidating incident cache to force fresh data...');
        cacheInvalidation.invalidateIncidents();
      }

      // Check cache first (unless skipCache is true)
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllIncData/?teamId=${teamId}&userId=${userId}`;
      let responseData: any = null;
      let showedCache = false;

      if (!skipCache) {
        const cachedData = apiCache.get<any>(url);
        if (cachedData?.respData && !state.incidentList) {
          // Show cached data immediately if we don't have any data yet
          // Ensure respData is an array before using it
          if (Array.isArray(cachedData.respData)) {
            console.log('✅ Loading incident data from cache first');
            setIncidentList(cachedData.respData);
            setLoading('isIncidentListLoading', false);
            showedCache = true;
          } else {
            console.warn('⚠️ Cached respData is not an array, skipping cache');
          }
        }
      }

      // Always fetch fresh data in background to update cache
      // Even if we showed cached data, we want fresh data from DB
      console.log('🔍 Fetching fresh incident data from API...');
      const apiStartTime = performance.now();
      
      // Fetch fresh data (will update cache)
      // If we showed cache or skipCache is explicitly true, force fresh fetch
      // This ensures we always get the latest data from DB after showing cache
      responseData = await cachedFetch(
        url,
        undefined,
        { 
          ttl: 2 * 60 * 1000, // 2 minutes cache for incident data
          skipCache: skipCache || showedCache // Force fresh fetch if explicitly requested OR if we showed cache
        }
      );

      const apiEndTime = performance.now();
      console.log(`📊 Incident API call completed in ${(apiEndTime - apiStartTime).toFixed(2)}ms`);

      // Update with fresh data when it arrives
      // Handle both empty arrays and null/undefined cases
      const incidentData = responseData?.respData;
      if (Array.isArray(incidentData)) {
        // Always update the list, even if it's empty
        // If current state is null and we have an empty array, force update to ensure state is set
        if (state.incidentList === null && incidentData.length === 0) {
          setIncidentList([]);
          console.log('✅ Incident list set to empty array (was null)');
        } else {
          const hasChanged = updateIncidentListIfChanged(incidentData);
          if (hasChanged) {
            console.log(`✅ Incident list updated with fresh data (${incidentData.length} incidents)`);
          } else {
            console.log('ℹ️ Incident list unchanged (no differences detected)');
          }
        }

        // Extract templates
        const templateList = incidentData.filter(
          (inc: any) => inc?.isSaveAsTemplate && inc?.incTemplate != null
        ) || [];
        const defaultValue = [{ incId: "-1", incTemplate: "None" }];
        const finalArray = defaultValue.concat(templateList);
        
        // Update templates if changed
        if (JSON.stringify(state.incidentTemplates) !== JSON.stringify(finalArray)) {
          setIncidentTemplates(finalArray);
          console.log(`✅ Incident templates updated (${templateList.length} templates)`);
        }
      } else if (responseData !== null && responseData !== undefined) {
        // If response exists but respData is not an array, log warning but still set empty array
        console.warn('⚠️ API response does not contain respData array:', responseData);
        updateIncidentListIfChanged([]);
        setIncidentTemplates([{ incId: "-1", incTemplate: "None" }]);
      } else {
        // If response is null/undefined, set empty array
        console.warn('⚠️ API response is null or undefined');
        updateIncidentListIfChanged([]);
        setIncidentTemplates([{ incId: "-1", incTemplate: "None" }]);
      }
    } catch (error) {
      console.error('Error refreshing incidents:', error);
      setError(`Failed to refresh incidents: ${error.message}`);
    } finally {
      setLoading('isIncidentListLoading', false);
    }
  }, [teamId, userId, state.incidentList, updateIncidentListIfChanged, setLoading, setError, setIncidentList, setIncidentTemplates, state.incidentTemplates]);

  const updateIncidentList = useCallback((data: Incident[] | null) => {
    setIncidentList(data);
  }, [setIncidentList]);

  const getFilteredIncidents = useCallback((displayDraftInc?: number): Incident[] => {
    if (!state.incidentList) return [];

    return state.incidentList.filter((inc) => {
      if (displayDraftInc === 1) {
        return inc.isSavedAsDraft;
      } else if (displayDraftInc === 2) {
        return inc.isSaveAsTemplate;
      } else {
        return !inc.isSavedAsDraft && !inc.isSaveAsTemplate;
      }
    });
  }, [state.incidentList]);

  // Memoize the result to prevent unnecessary re-renders
  const result = useMemo(() => ({
    incidents: state.incidentList,
    incidentTemplates: state.incidentTemplates,
    isLoading: state.isIncidentListLoading,
    error: state.error,
    refreshIncidents,
    updateIncidentList,
    getFilteredIncidents,
  }), [
    state.incidentList,
    state.incidentTemplates,
    state.isIncidentListLoading,
    state.error,
    refreshIncidents,
    updateIncidentList,
    getFilteredIncidents,
  ]);

  return result;
};
