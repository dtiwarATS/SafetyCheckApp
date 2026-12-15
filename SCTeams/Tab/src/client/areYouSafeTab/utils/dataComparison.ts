/**
 * Data comparison utilities to prevent unnecessary re-renders
 * Optimized for performance with large incident lists and user data
 */

/**
 * Deep comparison function optimized for incident data structures
 * Uses JSON.stringify for simplicity but could be optimized further
 */
export const deepCompare = <T>(a: T, b: T): boolean => {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (error) {
    console.warn('Deep comparison failed, falling back to reference equality:', error);
    return a === b;
  }
};

/**
 * Helper function to compare two arrays by sorting and comparing contents
 * Handles null/undefined cases and order differences
 * Returns true if arrays are different, false if identical
 */
const compareArrays = (arr1: any[] | null | undefined, arr2: any[] | null | undefined): boolean => {
  // Both null/undefined - identical
  if (arr1 == null && arr2 == null) return false;
  
  // One is null/undefined, other is not - different
  if (arr1 == null || arr2 == null) return true;
  
  // Both are arrays - check lengths
  if (arr1.length !== arr2.length) return true;
  
  // Both empty arrays - identical
  if (arr1.length === 0) return false;
  
  // Sort arrays and compare contents
  const sorted1 = [...arr1].sort();
  const sorted2 = [...arr2].sort();
  
  for (let i = 0; i < sorted1.length; i++) {
    if (sorted1[i] !== sorted2[i]) {
      return true; // Different
    }
  }
  
  return false; // Identical
};

/**
 * Helper function to deep compare responses array structure
 * Compares responseText, responseCount, and users array for each response
 * Handles order differences by sorting by responseText
 */
const compareResponsesArray = (resp1: any[] | null | undefined, resp2: any[] | null | undefined): boolean => {
  // Both null/undefined - identical
  if (resp1 == null && resp2 == null) return false;
  
  // One is null/undefined, other is not - different
  if (resp1 == null || resp2 == null) return true;
  
  // Different lengths - different
  if (resp1.length !== resp2.length) return true;
  
  // Both empty arrays - identical
  if (resp1.length === 0) return false;
  
  // Create sorted copies by responseText for comparison
  const sortByResponseText = (arr: any[]) => {
    return [...arr].sort((a, b) => {
      const textA = (a?.responseText || '').toLowerCase();
      const textB = (b?.responseText || '').toLowerCase();
      return textA.localeCompare(textB);
    });
  };
  
  const sortedResp1 = sortByResponseText(resp1);
  const sortedResp2 = sortByResponseText(resp2);
  
  // Compare each response object
  for (let i = 0; i < sortedResp1.length; i++) {
    const oldResp = sortedResp1[i];
    const newResp = sortedResp2[i];
    
    if (!oldResp || !newResp) return true;
    
    // Compare responseText
    if (oldResp.responseText !== newResp.responseText) return true;
    
    // Compare responseCount
    if (oldResp.responseCount !== newResp.responseCount) return true;
    
    // Compare users array (deep compare)
    if (compareArrays(oldResp.users, newResp.users)) return true;
    
    // Compare color if present
    if (oldResp.color !== newResp.color) return true;
  }
  
  return false; // Identical
};

/**
 * Specialized comparison for incident list data
 * Performs deep comparison of all fields that affect UI updates
 * Ensures no updates are missed when users mark themselves safe/need assistance
 */
export const hasIncidentDataChanged = (oldData: any[], newData: any[]): boolean => {
  if (!oldData && !newData) return false;
  if (!oldData || !newData) return true;
  if (oldData.length !== newData.length) return true;

  // Quick check for reference equality first
  if (oldData === newData) return false;

  // Compare critical fields for each incident
  for (let i = 0; i < oldData.length; i++) {
    const oldIncident = oldData[i];
    const newIncident = newData[i];
    
    if (!oldIncident || !newIncident) return true;
    
    // Compare basic incident identification fields
    if (
      oldIncident.incId !== newIncident.incId ||
      oldIncident.title !== newIncident.title ||
      oldIncident.status !== newIncident.status ||
      oldIncident.updatedOn !== newIncident.updatedOn ||
      oldIncident.incTypeId !== newIncident.incTypeId ||
      oldIncident.incType !== newIncident.incType
    ) {
      return true;
    }
    
    // Compare response counts (critical for UI boxes)
    if (
      oldIncident.notRespondedCount !== newIncident.notRespondedCount ||
      oldIncident.safeCount !== newIncident.safeCount ||
      oldIncident.needAssistanceCount !== newIncident.needAssistanceCount
    ) {
      return true;
    }
    
    // DEEP COMPARISON: Compare response arrays (safe, needAssistance, notResponded)
    // This ensures we catch changes even if counts match but array contents differ
    if (compareArrays(oldIncident.safe, newIncident.safe)) return true;
    if (compareArrays(oldIncident.needAssistance, newIncident.needAssistance)) return true;
    if (compareArrays(oldIncident.notResponded, newIncident.notResponded)) return true;
    
    // Compare delivery counts (for SOS/proactive incidents)
    if (
      oldIncident.notDeliveredCount !== newIncident.notDeliveredCount ||
      oldIncident.deliveryInProgressCount !== newIncident.deliveryInProgressCount ||
      oldIncident.deliveredCount !== newIncident.deliveredCount
    ) {
      return true;
    }
    
    // DEEP COMPARISON: Compare delivery arrays
    if (compareArrays(oldIncident.delivered, newIncident.delivered)) return true;
    if (compareArrays(oldIncident.deliveryInProgress, newIncident.deliveryInProgress)) return true;
    if (compareArrays(oldIncident.notDelivered, newIncident.notDelivered)) return true;
    
    // Compare other UI-critical fields
    if (
      oldIncident.responsePercentage !== newIncident.responsePercentage ||
      oldIncident.messageDeliveredCount !== newIncident.messageDeliveredCount ||
      oldIncident.membersCount !== newIncident.membersCount ||
      oldIncident.selectedMembersCount !== newIncident.selectedMembersCount
    ) {
      return true;
    }
    
    // DEEP COMPARISON: Compare responses array structure
    // This handles custom response options and ensures all response data is compared
    if (compareResponsesArray(oldIncident.responses, newIncident.responses)) {
      return true;
    }
    
    // Compare other fields that might affect UI
    if (
      oldIncident.createdBy !== newIncident.createdBy ||
      oldIncident.startDate !== newIncident.startDate ||
      oldIncident.duration !== newIncident.duration ||
      oldIncident.teamName !== newIncident.teamName ||
      oldIncident.teamId !== newIncident.teamId ||
      oldIncident.isSavedAsDraft !== newIncident.isSavedAsDraft ||
      oldIncident.isSaveAsTemplate !== newIncident.isSaveAsTemplate ||
      oldIncident.isDrill !== newIncident.isDrill
    ) {
      return true;
    }
  }

  return false;
};

/**
 * Compare user assistance data for changes
 */
export const hasAssistanceDataChanged = (oldData: any[], newData: any[]): boolean => {
  if (!oldData && !newData) return false;
  if (!oldData || !newData) return true;
  if (oldData.length !== newData.length) return true;
  if (oldData === newData) return false;

  // Compare key fields for assistance data
  for (let i = 0; i < oldData.length; i++) {
    const oldItem = oldData[i];
    const newItem = newData[i];
    
    if (
      oldItem.id !== newItem.id ||
      oldItem.status !== newItem.status ||
      oldItem.requested_date !== newItem.requested_date ||
      oldItem.comments !== newItem.comments
    ) {
      return true;
    }
  }

  return false;
};

/**
 * Compare emergency contacts data
 */
export const hasEmergencyContactsChanged = (oldData: any[], newData: any[]): boolean => {
  if (!oldData && !newData) return false;
  if (!oldData || !newData) return true;
  if (oldData.length !== newData.length) return true;
  if (oldData === newData) return false;

  return !deepCompare(oldData, newData);
};

/**
 * Wrapper function to safely update state only when data has changed
 */
export const compareAndUpdate = <T>(
  currentData: T,
  newData: T,
  setter: (data: T) => void,
  comparator?: (a: T, b: T) => boolean
): boolean => {
  const hasChanged = comparator ? comparator(currentData, newData) : !deepCompare(currentData, newData);
  
  if (hasChanged) {
    setter(newData);
    return true;
  }
  
  return false;
};

/**
 * Create a stable hash for large arrays to enable quick comparison
 */
export const createDataHash = (data: any): string => {
  if (!data) return '';
  
  try {
    // Create a simplified representation for hashing
    const simplified = Array.isArray(data) 
      ? data.map(item => ({
          id: item.id || item.incId,
          status: item.status,
          updatedOn: item.updatedOn,
          count: item.notRespondedCount || item.responseCount || 0
        }))
      : {
          id: data.id || data.incId,
          status: data.status,
          updatedOn: data.updatedOn
        };
    
    return JSON.stringify(simplified);
  } catch (error) {
    console.warn('Failed to create data hash:', error);
    return JSON.stringify(data);
  }
};

/**
 * Memoized comparison function for React useMemo dependencies
 */
export const createMemoizedComparator = <T>(comparator: (a: T, b: T) => boolean) => {
  let lastA: T | null = null;
  let lastB: T | null = null;
  let lastResult: boolean = false;

  return (a: T, b: T): boolean => {
    if (a === lastA && b === lastB) {
      return lastResult;
    }
    
    lastA = a;
    lastB = b;
    lastResult = comparator(a, b);
    
    return lastResult;
  };
};
