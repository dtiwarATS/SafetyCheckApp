/**
 * Custom hook for emergency contacts management
 * Manages emergency contacts with smart comparison and caching
 */

import { useCallback, useMemo } from "react";
import { useAppContext, EmergencyContact } from "../context/AppContext";
import { cachedFetch } from "../utils/apiCache";
import { localStorageCache } from "../utils/localStorageCache";
import { tabConfig } from "../tabConfig";

interface UseEmergencyContactsResult {
  emergencyContacts: EmergencyContact[];
  isLoading: boolean;
  error: string | null;
  refreshEmergencyContacts: () => Promise<void>;
  updateEmergencyContacts: (data: EmergencyContact[]) => void;
  getEmergencyContactNames: () => string[];
  hasEmergencyContacts: boolean;
}

export const useEmergencyContacts = (
  teamId: any,
  userId: string
): UseEmergencyContactsResult => {
  const {
    state,
    updateEmergencyContactsIfChanged,
    setEmergencyContacts,
    setLoading,
    setError,
  } = useAppContext();

  // Helper function to flatten nested array structure
  // getEmergencyContactUsers returns [contacts, initiatorRows] — keep contacts only.
  const flattenEmergencyContacts = useCallback(
    (data: any): EmergencyContact[] => {
      if (!data || !Array.isArray(data)) {
        return [];
      }

      // Nested API shape: [contactsArray, initiatorArray]
      const isNested = data.length > 0 && Array.isArray(data[0]);

      if (isNested) {
        const contactsOnly = Array.isArray(data[0]) ? data[0] : [];
        return contactsOnly.filter(
          (item: any) => item && typeof item === "object",
        );
      }

      // Already flat array
      return data.filter((item: any) => item && typeof item === "object");
    },
    []
  );

  const refreshEmergencyContacts = useCallback(async () => {
    if ( !userId ) return;

    try {
      // Only set loading if we don't have cached data to show
      if (!state.emergencyContacts) {
        setLoading("isEmergencyContactsLoading", true);
      }
      setError(null);

      // Check localStorage cache first (6h TTL configured)
      const cached = localStorageCache.get<any[]>("emergencyContacts", {
        teamId,
      });
      let showedCache = false;
      
      if (cached && Array.isArray(cached) && !state.emergencyContacts) {
        // Show cached data immediately if we don't have any data yet
        const flattened = flattenEmergencyContacts(cached);
        console.log('✅ Loading emergency contacts from cache first');
        updateEmergencyContactsIfChanged(flattened);
        setLoading("isEmergencyContactsLoading", false);
        showedCache = true;
      }

      // Always fetch fresh data in background to update cache
      console.log('🔍 Fetching fresh emergency contacts from API...');
      const apiStartTime = performance.now();

      // Fetch fresh data (will update cache)
      // If we showed cache, force fresh fetch to get latest data from DB
      const data = await cachedFetch(
        `${tabConfig.serviceUrl}/areyousafetabhandler/getEmergencyContactUsers/?teamid=${teamId}&userId=${userId}`,
        undefined,
        { 
          ttl: 10 * 60 * 1000, // 10 minutes cache for emergency contacts
          skipCache: showedCache // Force fresh fetch if we showed cache
        }
      );

      const apiEndTime = performance.now();
      console.log(`📊 Emergency contacts API call completed in ${(apiEndTime - apiStartTime).toFixed(2)}ms`);

      // Update with fresh data when it arrives
      if (data && Array.isArray(data)) {
        const flattened = flattenEmergencyContacts(data);
        localStorageCache.set("emergencyContacts", flattened, { teamId });
        const hasChanged = updateEmergencyContactsIfChanged(flattened);
        if (hasChanged) {
          console.log(`✅ Emergency contacts updated with fresh data (${flattened.length} contacts)`);
        } else {
          console.log('ℹ️ Emergency contacts unchanged (no differences detected)');
        }
      }
    } catch (error) {
      console.error("Error refreshing emergency contacts:", error);
      setError(`Failed to refresh emergency contacts: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setLoading("isEmergencyContactsLoading", false);
    }
  }, [
    teamId,
    userId,
    state.emergencyContacts,
    updateEmergencyContactsIfChanged,
    setLoading,
    setError,
    flattenEmergencyContacts,
  ]);

  const updateEmergencyContacts = useCallback(
    (data: EmergencyContact[]) => {
      setEmergencyContacts(data);
    },
    [setEmergencyContacts]
  );

  const getEmergencyContactNames = useCallback((): string[] => {
    if (!state.emergencyContacts || state.emergencyContacts.length === 0) {
      return [];
    }

    return state.emergencyContacts.map((contact) => contact.user_name);
  }, [state.emergencyContacts]);

  const hasEmergencyContacts = useMemo(() => {
    return state.emergencyContacts && state.emergencyContacts.length > 0;
  }, [state.emergencyContacts]);

  // Memoize the result to prevent unnecessary re-renders
  const result = useMemo(
    () => ({
      emergencyContacts: state.emergencyContacts,
      isLoading: state.isEmergencyContactsLoading,
      error: state.error,
      refreshEmergencyContacts,
      updateEmergencyContacts,
      getEmergencyContactNames,
      hasEmergencyContacts,
    }),
    [
      state.emergencyContacts,
      state.isEmergencyContactsLoading,
      state.error,
      refreshEmergencyContacts,
      updateEmergencyContacts,
      getEmergencyContactNames,
      hasEmergencyContacts,
    ]
  );

  return result;
};
