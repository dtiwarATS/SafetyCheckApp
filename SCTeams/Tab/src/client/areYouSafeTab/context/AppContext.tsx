/**
 * Comprehensive App Context for global state management
 * Replaces props drilling and provides optimized state updates
 */

import React, { createContext, useContext, useReducer, useCallback, ReactNode } from 'react';
import { 
  deepCompare, 
  hasIncidentDataChanged, 
  hasAssistanceDataChanged, 
  hasEmergencyContactsChanged,
  compareAndUpdate 
} from '../utils/dataComparison';
import type { SubscriptionBannerData } from '../service/botService';

// Types
export interface BotUserInfo {
  user_name: string;
  user_aadobject_id: string;
  team_id: string;
  LANGUAGE_ID?: string | number;
  companyData?: {
    serviceUrl: string;
  };
}

export interface Incident {
  incId: number;
  status: string;
  title: string;
  createdBy: string;
  startDate: string;
  duration: string;
  safe: string[];
  needAssistance: string[];
  notResponded: string[];
  safeCount: number;
  needAssistanceCount: number;
  notRespondedCount: number;
  responsePercentage: string;
  teamName: string;
  membersCount: number;
  messageDeliveredCount: number;
  incTypeId: number;
  notDelivered: string[];
  deliveryInProgress: string[];
  delivered: string[];
  notDeliveredCount: number;
  deliveryInProgressCount: number;
  deliveredCount: number;
  additionalInfo: string;
  travelUpdate: string;
  contactInfo: string;
  situation: string;
  teamId: string;
  incType: string;
  isSavedAsDraft: boolean;
  isSaveAsTemplate: boolean;
  isDrill?: boolean;
  updatedOn: string;
  createByInfo: any;
  userid: any;
  responses: any;
  selectedMembersCount: any;
}

export interface UserAssistanceData {
  id: string;
  status: string;
  requested_date: string;
  comments: string;
  comment_date: string;
  sent_to_ids: string;
  sent_to_names: string;
  user_id: string;
}

export interface EmergencyContact {
  user_name: string;
  user_id: string;
}

export interface UserTeamData {
  teamId: string;
  tenant_id: string;
  PHONE_FIELD: string;
  FILTER_ENABLED: boolean;
  ALLOW_USERS_TO_SEND_SOS_REQUEST?: boolean | number | string;
}

export interface UserPhoneData {
  user_id: string;
  mobilePhone: string;
  businessPhones: string[];
}

export interface AdminUser {
  user_name: string;
  user_id: string;
}

// State interface
interface AppState {
  // Incident data
  incidentList: Incident[] | null;
  incidentTemplates: any[];
  
  // User assistance data
  allUserAssistanceData: UserAssistanceData[];
  
  // Emergency contacts and admin data
  emergencyContacts: EmergencyContact[];
  adminList: AdminUser[];
  
  // User permissions and info
  botUserInfo: BotUserInfo | null;
  userPermissionData: any | null;
  isAdminUser: boolean;
  hasValidLicense: boolean;
  isInstalledInTeam: boolean;
  
  // User team data
  userTeamData: UserTeamData[];
  userPhoneData: UserPhoneData[];
  allTenantUsers: any[];
  
  // UI state
  activeNav: string;
  needAssistance: boolean;
  showCreateIncident: boolean;
  hideNewCreateIncidentForm: boolean;
  defaultIncTab: string;
  /** When set, opening Create Incident uses this type and optional prefill (e.g. from Alerts tab). */
  createIncidentIntent: {
    incMsgType: string;
    /** When true, Create Incident auto-sends after applying prefill. */
    autoSend?: boolean;
    /** When true, Create Incident UI should be hidden (send silently). */
    suppressModal?: boolean;
    prefill?: {
      title?: string;
      guidance?: string;
      travelUpdate?: string;
      contactInfo?: string;
      recipientIds?: string[];
    };
  } | null;
  highlightedIncidentId: number | null;
  displayTour: boolean;
  showUserResponsePopup: boolean;
  showNotification: boolean;
  notificationText: string;
  
  // Loading states
  isLoading: boolean;
  isIncidentListLoading: boolean;
  isAssistanceDataLoading: boolean;
  isEmergencyContactsLoading: boolean;
  
  // Error states
  error: string | null;
  
  // Deleted incident tracking (incId -> timestamp) for 20-second window
  deletedIncidentIds: Map<number, number>;

  // Subscription banner (trial/renewal/expiry)
  subscriptionBanner: SubscriptionBannerData | null;
  isSubscriptionOrTrialExpired: boolean;
}

// Action types
type AppAction =
  | { type: 'SET_INCIDENT_LIST'; payload: Incident[] | null }
  | { type: 'SET_INCIDENT_TEMPLATES'; payload: any[] }
  | { type: 'SET_ASSISTANCE_DATA'; payload: UserAssistanceData[] }
  | { type: 'SET_EMERGENCY_CONTACTS'; payload: EmergencyContact[] }
  | { type: 'SET_ADMIN_LIST'; payload: AdminUser[] }
  | { type: 'SET_BOT_USER_INFO'; payload: BotUserInfo | null }
  | { type: 'SET_USER_PERMISSION_DATA'; payload: any | null }
  | { type: 'SET_USER_PERMISSIONS'; payload: { isAdmin: boolean; hasLicense: boolean; isInstalled: boolean } }
  | { type: 'SET_USER_TEAM_DATA'; payload: UserTeamData[] }
  | { type: 'SET_USER_PHONE_DATA'; payload: UserPhoneData[] }
  | { type: 'SET_ALL_TENANT_USERS'; payload: any[] }
  | { type: 'SET_ACTIVE_NAV'; payload: string }
  | { type: 'SET_NEED_ASSISTANCE'; payload: boolean }
  | { type: 'SET_SHOW_CREATE_INCIDENT'; payload: boolean }
  | { type: 'SET_HIDE_NEW_CREATE_INCIDENT_FORM'; payload: boolean }
  | { type: 'SET_DEFAULT_INC_TAB'; payload: string }
  | { type: 'SET_DISPLAY_TOUR'; payload: boolean }
  | { type: 'SET_SHOW_USER_RESPONSE_POPUP'; payload: boolean }
  | { type: 'SET_SHOW_NOTIFICATION'; payload: boolean }
  | { type: 'SET_NOTIFICATION_TEXT'; payload: string }
  | { type: 'SET_CREATE_INCIDENT_INTENT'; payload: AppState['createIncidentIntent'] }
  | { type: 'SET_HIGHLIGHTED_INCIDENT_ID'; payload: number | null }
  | { type: 'SET_LOADING'; payload: { key: keyof AppState; value: boolean } }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'MARK_INCIDENT_DELETED'; payload: number }
  | { type: 'CLEANUP_EXPIRED_DELETED_IDS' }
  | { type: 'SET_SUBSCRIPTION_BANNER'; payload: SubscriptionBannerData | null }
  | { type: 'SET_SUBSCRIPTION_EXPIRED'; payload: boolean }
  | { type: 'RESET_STATE' };

// Initial state
const initialState: AppState = {
  incidentList: null,
  incidentTemplates: [],
  allUserAssistanceData: [],
  emergencyContacts: [],
  adminList: [],
  botUserInfo: null,
  userPermissionData: null,
  isAdminUser: false,
  hasValidLicense: true,
  isInstalledInTeam: true,
  userTeamData: [],
  userPhoneData: [],
  allTenantUsers: [],
  activeNav: 'dashboard',
  needAssistance: false,
  showCreateIncident: false,
  hideNewCreateIncidentForm: false,
  defaultIncTab: 'liveIncident',
  createIncidentIntent: null,
  highlightedIncidentId: null,
  displayTour: false,
  showUserResponsePopup: false,
  showNotification: false,
  notificationText: '',
  isLoading: false,
  isIncidentListLoading: true,
  isAssistanceDataLoading: true,
  isEmergencyContactsLoading: true,
  error: null,
  deletedIncidentIds: new Map<number, number>(),
  subscriptionBanner: null,
  isSubscriptionOrTrialExpired: false,
};

// Reducer with optimized updates
const appReducer = (state: AppState, action: AppAction): AppState => {
  switch (action.type) {
    case 'SET_INCIDENT_LIST':
      if (state.incidentList === null && action.payload !== null) {
        return { ...state, incidentList: action.payload };
      }
      // Only update if data has actually changed
      if (hasIncidentDataChanged(state.incidentList || [], action.payload || [])) {
        return { ...state, incidentList: action.payload };
      }
      return state;
      
    case 'SET_ASSISTANCE_DATA':
      if (hasAssistanceDataChanged(state.allUserAssistanceData, action.payload)) {
        return { ...state, allUserAssistanceData: action.payload };
      }
      return state;
      
    case 'SET_EMERGENCY_CONTACTS':
      if (hasEmergencyContactsChanged(state.emergencyContacts, action.payload)) {
        return { ...state, emergencyContacts: action.payload };
      }
      return state;
      
    case 'SET_INCIDENT_TEMPLATES':
      if (!deepCompare(state.incidentTemplates, action.payload)) {
        return { ...state, incidentTemplates: action.payload };
      }
      return state;
      
    case 'SET_ADMIN_LIST':
      if (!deepCompare(state.adminList, action.payload)) {
        return { ...state, adminList: action.payload };
      }
      return state;
      
    case 'SET_BOT_USER_INFO':
      if (!deepCompare(state.botUserInfo, action.payload)) {
        return { ...state, botUserInfo: action.payload };
      }
      return state;

    case 'SET_USER_PERMISSION_DATA':
      return { ...state, userPermissionData: action.payload };
      
    case 'SET_USER_PERMISSIONS':
      return {
        ...state,
        isAdminUser: action.payload.isAdmin,
        hasValidLicense: action.payload.hasLicense,
        isInstalledInTeam: action.payload.isInstalled,
      };
      
    case 'SET_USER_TEAM_DATA':
      if (!deepCompare(state.userTeamData, action.payload)) {
        return { ...state, userTeamData: action.payload };
      }
      return state;
      
    case 'SET_USER_PHONE_DATA':
      if (!deepCompare(state.userPhoneData, action.payload)) {
        return { ...state, userPhoneData: action.payload };
      }
      return state;
      
    case 'SET_ALL_TENANT_USERS':
      if (!deepCompare(state.allTenantUsers, action.payload)) {
        return { ...state, allTenantUsers: action.payload };
      }
      return state;
      
    case 'SET_ACTIVE_NAV':
      return state.activeNav !== action.payload ? { ...state, activeNav: action.payload } : state;
      
    case 'SET_NEED_ASSISTANCE':
      return state.needAssistance !== action.payload ? { ...state, needAssistance: action.payload } : state;
      
    case 'SET_SHOW_CREATE_INCIDENT':
      return state.showCreateIncident !== action.payload ? { ...state, showCreateIncident: action.payload } : state;
      
    case 'SET_HIDE_NEW_CREATE_INCIDENT_FORM':
      return state.hideNewCreateIncidentForm !== action.payload ? { ...state, hideNewCreateIncidentForm: action.payload } : state;
      
    case 'SET_DEFAULT_INC_TAB':
      return state.defaultIncTab !== action.payload ? { ...state, defaultIncTab: action.payload } : state;

    case 'SET_CREATE_INCIDENT_INTENT':
      return state.createIncidentIntent !== action.payload ? { ...state, createIncidentIntent: action.payload } : state;

    case 'SET_HIGHLIGHTED_INCIDENT_ID':
      return state.highlightedIncidentId !== action.payload ? { ...state, highlightedIncidentId: action.payload } : state;
      
    case 'SET_DISPLAY_TOUR':
      return state.displayTour !== action.payload ? { ...state, displayTour: action.payload } : state;
      
    case 'SET_SHOW_USER_RESPONSE_POPUP':
      return state.showUserResponsePopup !== action.payload ? { ...state, showUserResponsePopup: action.payload } : state;
      
    case 'SET_SHOW_NOTIFICATION':
      return state.showNotification !== action.payload ? { ...state, showNotification: action.payload } : state;
      
    case 'SET_NOTIFICATION_TEXT':
      return state.notificationText !== action.payload ? { ...state, notificationText: action.payload } : state;
      
    case 'SET_LOADING':
      return { ...state, [action.payload.key]: action.payload.value };
      
    case 'SET_ERROR':
      return state.error !== action.payload ? { ...state, error: action.payload } : state;
      
    case 'MARK_INCIDENT_DELETED': {
      const newDeletedIds = new Map(state.deletedIncidentIds);
      newDeletedIds.set(action.payload, Date.now());
      return { ...state, deletedIncidentIds: newDeletedIds };
    }
    
    case 'CLEANUP_EXPIRED_DELETED_IDS': {
      const now = Date.now();
      const expirationTime = 20 * 1000; // 20 seconds
      const newDeletedIds = new Map<number, number>();
      state.deletedIncidentIds.forEach((timestamp, incId) => {
        if (now - timestamp < expirationTime) {
          newDeletedIds.set(incId, timestamp);
        }
      });
      return newDeletedIds.size !== state.deletedIncidentIds.size 
        ? { ...state, deletedIncidentIds: newDeletedIds }
        : state;
    }

    case 'SET_SUBSCRIPTION_BANNER':
      if (deepCompare(state.subscriptionBanner, action.payload)) {
        return state;
      }
      return { ...state, subscriptionBanner: action.payload };

    case 'SET_SUBSCRIPTION_EXPIRED':
      return state.isSubscriptionOrTrialExpired === action.payload
        ? state
        : { ...state, isSubscriptionOrTrialExpired: action.payload };
      
    case 'RESET_STATE':
      return initialState;
      
    default:
      return state;
  }
};

// Context interface
interface AppContextType {
  state: AppState;
  dispatch: React.Dispatch<AppAction>;
  
  // Direct state access
  allTenantUsers: any[];
  
  // Optimized update functions
  updateIncidentListIfChanged: (data: Incident[] | null) => boolean;
  updateAssistanceDataIfChanged: (data: UserAssistanceData[]) => boolean;
  updateEmergencyContactsIfChanged: (data: EmergencyContact[]) => boolean;
  
  // Action creators
  setIncidentList: (data: Incident[] | null) => void;
  setIncidentTemplates: (data: any[]) => void;
  setAssistanceData: (data: UserAssistanceData[]) => void;
  setEmergencyContacts: (data: EmergencyContact[]) => void;
  setAdminList: (data: AdminUser[]) => void;
  setBotUserInfo: (data: BotUserInfo | null) => void;
  setUserPermissionData: (data: any | null) => void;
  setUserPermissions: (isAdmin: boolean, hasLicense: boolean, isInstalled: boolean) => void;
  setUserTeamData: (data: UserTeamData[]) => void;
  setUserPhoneData: (data: UserPhoneData[]) => void;
  setAllTenantUsers: (data: any[]) => void;
  setActiveNav: (nav: string) => void;
  setNeedAssistance: (value: boolean) => void;
  setShowCreateIncident: (value: boolean) => void;
  setHideNewCreateIncidentForm: (value: boolean) => void;
  setDefaultIncTab: (tab: string) => void;
  /** Set to open Create Incident with a specific type and optional prefill (e.g. from Alerts tab). */
  setCreateIncidentIntent: (intent: AppState["createIncidentIntent"]) => void;
  setHighlightedIncidentId: (incId: number | null) => void;
  setDisplayTour: (value: boolean) => void;
  setShowUserResponsePopup: (value: boolean) => void;
  setShowNotification: (value: boolean) => void;
  setNotificationText: (text: string) => void;
  setLoading: (key: keyof AppState, value: boolean) => void;
  setError: (error: string | null) => void;
  markIncidentDeleted: (incId: number) => void;
  isIncidentDeleted: (incId: number) => boolean;
  setSubscriptionBanner: (data: SubscriptionBannerData | null) => void;
  setSubscriptionExpired: (expired: boolean) => void;
  resetState: () => void;
}

// Create context
const AppContext = createContext<AppContextType | undefined>(undefined);

// Provider component
interface AppProviderProps {
  children: ReactNode;
}

export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Cleanup expired deleted incident IDs every 5 seconds
  React.useEffect(() => {
    const cleanupInterval = setInterval(() => {
      dispatch({ type: 'CLEANUP_EXPIRED_DELETED_IDS' });
    }, 5000); // Run cleanup every 5 seconds

    return () => clearInterval(cleanupInterval);
  }, []);

  // Optimized update functions that only dispatch if data changed
  const updateIncidentListIfChanged = useCallback((data: Incident[] | null): boolean => {
    return compareAndUpdate(
      state.incidentList,
      data,
      (newData) => dispatch({ type: 'SET_INCIDENT_LIST', payload: newData }),
      hasIncidentDataChanged
    );
  }, [state.incidentList]);

  const updateAssistanceDataIfChanged = useCallback((data: UserAssistanceData[]): boolean => {
    return compareAndUpdate(
      state.allUserAssistanceData,
      data,
      (newData) => dispatch({ type: 'SET_ASSISTANCE_DATA', payload: newData }),
      hasAssistanceDataChanged
    );
  }, [state.allUserAssistanceData]);

  const updateEmergencyContactsIfChanged = useCallback((data: EmergencyContact[]): boolean => {
    return compareAndUpdate(
      state.emergencyContacts,
      data,
      (newData) => dispatch({ type: 'SET_EMERGENCY_CONTACTS', payload: newData }),
      hasEmergencyContactsChanged
    );
  }, [state.emergencyContacts]);

  // Action creators
  const setIncidentList = useCallback((data: Incident[] | null) => {
    dispatch({ type: 'SET_INCIDENT_LIST', payload: data });
  }, []);

  const setIncidentTemplates = useCallback((data: any[]) => {
    dispatch({ type: 'SET_INCIDENT_TEMPLATES', payload: data });
  }, []);

  const setAssistanceData = useCallback((data: UserAssistanceData[]) => {
    dispatch({ type: 'SET_ASSISTANCE_DATA', payload: data });
  }, []);

  const setEmergencyContacts = useCallback((data: EmergencyContact[]) => {
    dispatch({ type: 'SET_EMERGENCY_CONTACTS', payload: data });
  }, []);

  const setAdminList = useCallback((data: AdminUser[]) => {
    dispatch({ type: 'SET_ADMIN_LIST', payload: data });
  }, []);

  const setBotUserInfo = useCallback((data: BotUserInfo | null) => {
    dispatch({ type: 'SET_BOT_USER_INFO', payload: data });
  }, []);

  const setUserPermissionData = useCallback((data: any | null) => {
    dispatch({ type: 'SET_USER_PERMISSION_DATA', payload: data });
  }, []);

  const setUserPermissions = useCallback((isAdmin: boolean, hasLicense: boolean, isInstalled: boolean) => {
    dispatch({ type: 'SET_USER_PERMISSIONS', payload: { isAdmin, hasLicense, isInstalled } });
  }, []);

  const setUserTeamData = useCallback((data: UserTeamData[]) => {
    dispatch({ type: 'SET_USER_TEAM_DATA', payload: data });
  }, []);

  const setUserPhoneData = useCallback((data: UserPhoneData[]) => {
    dispatch({ type: 'SET_USER_PHONE_DATA', payload: data });
  }, []);

  const setAllTenantUsers = useCallback((data: any[]) => {
    dispatch({ type: 'SET_ALL_TENANT_USERS', payload: data });
  }, []);

  const setActiveNav = useCallback((nav: string) => {
    dispatch({ type: 'SET_ACTIVE_NAV', payload: nav });
  }, []);

  const setNeedAssistance = useCallback((value: boolean) => {
    dispatch({ type: 'SET_NEED_ASSISTANCE', payload: value });
  }, []);

  const setShowCreateIncident = useCallback((value: boolean) => {
    dispatch({ type: 'SET_SHOW_CREATE_INCIDENT', payload: value });
  }, []);

  const setHideNewCreateIncidentForm = useCallback((value: boolean) => {
    dispatch({ type: 'SET_HIDE_NEW_CREATE_INCIDENT_FORM', payload: value });
  }, []);

  const setDefaultIncTab = useCallback((tab: string) => {
    dispatch({ type: 'SET_DEFAULT_INC_TAB', payload: tab });
  }, []);

  const setCreateIncidentIntent = useCallback((intent: AppState['createIncidentIntent']) => {
    dispatch({ type: 'SET_CREATE_INCIDENT_INTENT', payload: intent });
  }, []);

  const setHighlightedIncidentId = useCallback((incId: number | null) => {
    dispatch({ type: 'SET_HIGHLIGHTED_INCIDENT_ID', payload: incId });
  }, []);

  const setDisplayTour = useCallback((value: boolean) => {
    dispatch({ type: 'SET_DISPLAY_TOUR', payload: value });
  }, []);

  const setShowUserResponsePopup = useCallback((value: boolean) => {
    dispatch({ type: 'SET_SHOW_USER_RESPONSE_POPUP', payload: value });
  }, []);

  const setShowNotification = useCallback((value: boolean) => {
    dispatch({ type: 'SET_SHOW_NOTIFICATION', payload: value });
  }, []);

  const setNotificationText = useCallback((text: string) => {
    dispatch({ type: 'SET_NOTIFICATION_TEXT', payload: text });
  }, []);

  const setLoading = useCallback((key: keyof AppState, value: boolean) => {
    dispatch({ type: 'SET_LOADING', payload: { key, value } });
  }, []);

  const setError = useCallback((error: string | null) => {
    dispatch({ type: 'SET_ERROR', payload: error });
  }, []);

  const resetState = useCallback(() => {
    dispatch({ type: 'RESET_STATE' });
  }, []);

  const markIncidentDeleted = useCallback((incId: number) => {
    dispatch({ type: 'MARK_INCIDENT_DELETED', payload: incId });
  }, []);

  const isIncidentDeleted = useCallback((incId: number): boolean => {
    const timestamp = state.deletedIncidentIds.get(incId);
    if (!timestamp) return false;
    const now = Date.now();
    const expirationTime = 20 * 1000; // 20 seconds
    return (now - timestamp) < expirationTime;
  }, [state.deletedIncidentIds]);

  const setSubscriptionBanner = useCallback((data: SubscriptionBannerData | null) => {
    dispatch({ type: 'SET_SUBSCRIPTION_BANNER', payload: data });
  }, []);

  const setSubscriptionExpired = useCallback((expired: boolean) => {
    dispatch({ type: 'SET_SUBSCRIPTION_EXPIRED', payload: expired });
  }, []);

  const contextValue: AppContextType = {
    state,
    dispatch,
    allTenantUsers: state.allTenantUsers,
    updateIncidentListIfChanged,
    updateAssistanceDataIfChanged,
    updateEmergencyContactsIfChanged,
    setIncidentList,
    setIncidentTemplates,
    setAssistanceData,
    setEmergencyContacts,
    setAdminList,
    setBotUserInfo,
    setUserPermissionData,
    setUserPermissions,
    setUserTeamData,
    setUserPhoneData,
    setAllTenantUsers,
    setActiveNav,
    setNeedAssistance,
    setShowCreateIncident,
    setHideNewCreateIncidentForm,
    setDefaultIncTab,
    setCreateIncidentIntent,
    setHighlightedIncidentId,
    setDisplayTour,
    setShowUserResponsePopup,
    setShowNotification,
    setNotificationText,
    setLoading,
    setError,
    markIncidentDeleted,
    isIncidentDeleted,
    setSubscriptionBanner,
    setSubscriptionExpired,
    resetState,
  };

  return (
    <AppContext.Provider value={contextValue}>
      {children}
    </AppContext.Provider>
  );
};

// Custom hook to use the context
export const useAppContext = (): AppContextType => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

// Selector hooks for specific parts of state
export const useIncidentList = () => {
  const { state } = useAppContext();
  return state.incidentList;
};

export const useAssistanceData = () => {
  const { state } = useAppContext();
  return state.allUserAssistanceData;
};

export const useEmergencyContacts = () => {
  const { state } = useAppContext();
  return state.emergencyContacts;
};

export const useBotUserInfo = () => {
  const { state } = useAppContext();
  return state.botUserInfo;
};

export const useUserPermissions = () => {
  const { state } = useAppContext();
  return {
    isAdminUser: state.isAdminUser,
    hasValidLicense: state.hasValidLicense,
    isInstalledInTeam: state.isInstalledInTeam,
  };
};

export const useUserTeamData = () => {
  const { state } = useAppContext();
  return {
    userTeamData: state.userTeamData,
    userPhoneData: state.userPhoneData,
    allTenantUsers: state.allTenantUsers,
  };
};

export const useUIState = () => {
  const { state } = useAppContext();
  return {
    activeNav: state.activeNav,
    needAssistance: state.needAssistance,
    showCreateIncident: state.showCreateIncident,
    hideNewCreateIncidentForm: state.hideNewCreateIncidentForm,
    defaultIncTab: state.defaultIncTab,
    displayTour: state.displayTour,
  };
};

export const useLoadingStates = () => {
  const { state } = useAppContext();
  return {
    isLoading: state.isLoading,
    isIncidentListLoading: state.isIncidentListLoading,
    isAssistanceDataLoading: state.isAssistanceDataLoading,
    isEmergencyContactsLoading: state.isEmergencyContactsLoading,
  };
};
