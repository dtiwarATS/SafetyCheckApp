/**
 * Refactored DashboardNew Component
 * Now uses Context API and custom hooks for better performance
 * Reduced from 1916 lines to ~400 lines
 */

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  memo,
  useMemo,
} from "react";
import Container from "react-bootstrap/Container";
import {
  tokens,
  FluentProvider,
  Link,
  Toast,
  Toaster,
  ToastPosition,
  ToastTitle,
  useId,
  useToastController,
  Tooltip,
} from "@fluentui/react-components";
//import * as CryptoJS from "crypto-js";
import axios from "axios";
import { Button } from "react-bootstrap";

import { Spinner } from "@fluentui/react-components";
// Context and Hooks
import { AppProvider, useAppContext, Incident } from "./context/AppContext";
import { PollingProvider, usePolling } from "./context/PollingContext";
import { prependPendingSos } from "./utils/apiCache";
import { useTeamsFluentTheme } from "./theme/teamsFluentTheme";
import { useIncidentData } from "./hooks/useIncidentData";
import { useAssistanceData } from "./hooks/useAssistanceData";
import { useEmergencyContacts } from "./hooks/useEmergencyContacts";
import { ArrowSync24Regular } from "@fluentui/react-icons";
// Components
import DashboardHeader from "./components/DashboardHeader";
import { isSubscriptionOrTrialExpired as computeSubscriptionExpired } from "./utils/subscriptionExpiry";
import SafetyCheckUpdatesBanner from "./components/SafetyCheckUpdatesBanner";
import LicenseRequiredBanner from "./components/LicenseRequiredBanner";
import TrialRemainingBanner from "./components/TrialRemainingBanner";
import SubscriptionRenewalBanner from "./components/SubscriptionRenewalBanner";
import FreePlanLimitBanner from "./components/FreePlanLimitBanner";
import SafetyCheckGetStartedPanel from "./components/SafetyCheckGetStartedPanel";
import DashboardContent from "./components/DashboardContent";
import UserResponseDialog from "./components/UserResponseDialog";
import Notification from "./components/Notification";
import { InvalidLicenseComp } from "./components/InvalidLicenseComp";
import PersonalScopeInstallWelcome from "./components/PersonalScopeInstallWelcome";
import CreateIncidentUi from "./components/CreateIncidentUI";
import { IncidentSentDialogHost } from "./components/IncidentSentDialog";
import { cleanupCache } from "./utils/apiCache";
import {
  SAFETY_CHECK_UPDATES_BANNER_LAYOUT_EXTRA_PX,
  SAFETY_CHECK_UPDATES_BANNER_VERSION,
  SAFETY_CHECK_UPDATES_BANNER_CLOSED_VERSION_STORAGE_KEY,
  SAFETY_CHECK_UPDATES_BANNER_PERMANENTLY_DISMISSED_STORAGE_KEY,
  getSafetyCheckUpdatesBannerClosedVersion,
  isSafetyCheckUpdatesBannerDismissedPermanently,
} from "./safetyCheckUpdates";
import {
  getSafetyCheckOnboardingProgress,
  hasOnboardingIncidentCreated,
  isSafetyCheckGetStartedPanelClosed,
  markSafetyCheckGetStartedPanelClosed,
  repairStaleOnboardingCompletionState,
  shouldResumeSafetyCheckOnboarding,
} from "./safetyCheckOnboarding";
// Services
import {
  getUserPermission,
  processError,
  getUserTeamInfo,
  getuserphonedata,
  getAllMembersByTenantid,
  getTeamMembersByTeamId,
  getEmergencyContacts,
  getAllLanguages,
  applyUserLanguagePreference,
  USER_CULTURE_CODE_STORAGE_KEY,
  getLicenseAlert,
  getSubscriptionBanners,
  type LicenseAlertData,
  type SubscriptionBannerData,
} from "./service/botService";
import { cachedFetch } from "./utils/apiCache";

const LICENSE_BANNER_LAYOUT_EXTRA_PX = 56;
const SUBSCRIPTION_BANNER_LAYOUT_EXTRA_PX = 56;


// Utils
import { localStorageCache } from "./utils/localStorageCache";

// Utils
import { formatedDate } from "./utility/utility";
import { tabConfig } from "./tabConfig";
import { tabInfoType } from "./type.tsx";
import { TranslationProvider, useTranslation } from "./utils/translations";
import { useErrorHandler } from "./hooks/useErrorHandler";
import { isAllowUsersToSendSosRequestForTeam } from "./utils/teamSosSettings";
import { UserActivityProvider } from "./analytics/UserActivityProvider";
import { setLicensePortalContext } from "./service/licensePortal";

// (open-in-browser key removed)

/**
 * Build desktop-compatible SOS payload: [admins, [initiator]].
 * Only includes responders with serviceUrl + user_tenant_id (required for Teams proactive send).
 * Returns null when the client cannot safely skip server contact SQL.
 */
const buildSosFastPathIncData = (
  contacts: any[],
  initiatorSource: any,
  currentUserAadId: string,
): [any[], [any]] | null => {
  const initiatorKey = String(currentUserAadId || "")
    .trim()
    .toLowerCase();

  const usableAdmins = (contacts || []).filter((a) => {
    if (!a || a.serviceUrl == null || a.user_tenant_id == null) {
      return false;
    }
    const aad =
      a.user_aadobject_id != null
        ? String(a.user_aadobject_id).trim().toLowerCase()
        : "";
    if (aad && initiatorKey && aad === initiatorKey) {
      return false;
    }
    return true;
  });

  let initiatorUser: any = null;
  if (initiatorSource?.user_id) {
    initiatorUser = {
      user_id: initiatorSource.user_id,
      user_name: initiatorSource.user_name,
      user_aadobject_id:
        initiatorSource.user_aadobject_id || currentUserAadId,
      team_id: initiatorSource.team_id,
      DYNAMIC_LOCATION: initiatorSource.DYNAMIC_LOCATION,
    };
  } else {
    const fromList = (contacts || []).find((a) => {
      const aad =
        a?.user_aadobject_id != null
          ? String(a.user_aadobject_id).trim().toLowerCase()
          : "";
      return aad === initiatorKey && a?.user_id;
    });
    if (fromList) {
      initiatorUser = {
        user_id: fromList.user_id,
        user_name: fromList.user_name,
        user_aadobject_id: fromList.user_aadobject_id,
        team_id: fromList.team_id,
        DYNAMIC_LOCATION: fromList.DYNAMIC_LOCATION,
      };
    }
  }

  if (!initiatorUser?.user_id || usableAdmins.length === 0) {
    return null;
  }

  return [usableAdmins, [initiatorUser]];
};

// Export DashboardContext for backward compatibility
export const DashboardContext = React.createContext(null);

// Main Dashboard Component (now much smaller)
const DashboardNewInner: React.FC<tabInfoType> = memo((props) => {
  const userTheme = useTeamsFluentTheme();
  const { teamId, userId, teamsApp: app } = props;
  const { t, setLanguage } = useTranslation();

  // Context
  const {
    state,
    setBotUserInfo,
    setUserPermissionData,
    setUserPermissions,
    setUserTeamData,
    setUserPhoneData,
    setAllTenantUsers,
    setActiveNav,
    setNeedAssistance,
    setShowUserResponsePopup,
    setNotificationText,
    setShowNotification,
    setError,
    setHideNewCreateIncidentForm,
    setShowCreateIncident,
    setDefaultIncTab,
    setCreateIncidentIntent,
    setHighlightedIncidentId,
    updateEmergencyContactsIfChanged,
    setAdminList,
    setAssistanceData,
    setSubscriptionBanner: setGlobalSubscriptionBanner,
    setSubscriptionExpired,
  } = useAppContext();

  // Custom hooks
  const incidentData = useIncidentData(teamId, userId);
  const nonTemplateIncidents = useMemo(() => {
    if (!Array.isArray(state.incidentList)) return [];
    return state.incidentList.filter(
      (inc: Incident) => String(inc.teamId) !== "-1",
    );
  }, [state.incidentList]);
  const hasActiveOnboardingIncident = useMemo(() => {
    if ((state.highlightedIncidentId ?? null) != null) return true;
    return nonTemplateIncidents.length > 0;
  }, [state.highlightedIncidentId, nonTemplateIncidents.length]);
  const onboardingIncident = useMemo(() => {
    const highlightedId = state.highlightedIncidentId ?? null;
    if (highlightedId != null) {
      return (
        nonTemplateIncidents.find(
          (inc: Incident) => Number(inc.incId) === Number(highlightedId),
        ) ?? null
      );
    }
    return nonTemplateIncidents[0] ?? null;
  }, [state.highlightedIncidentId, nonTemplateIncidents]);
  const assistanceData = useAssistanceData(teamId, userId);
  const emergencyContacts = useEmergencyContacts(teamId, userId);
  const polling = usePolling();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId,
    userName: state.botUserInfo?.user_name,
    userAadObjId: state.botUserInfo?.user_aadobject_id,
  });

  const [safetyCheckUpdatesBannerPermanentDismissed, setSafetyCheckUpdatesBannerPermanentDismissed] =
    useState(isSafetyCheckUpdatesBannerDismissedPermanently);
  const [safetyCheckUpdatesBannerClosedVersion, setSafetyCheckUpdatesBannerClosedVersion] =
    useState<number | null>(getSafetyCheckUpdatesBannerClosedVersion);
  const [
    safetyCheckGetStartedPanelOpen,
    setSafetyCheckGetStartedPanelOpen,
  ] = useState(false);
  const [safetyCheckOnboardingCompleted, setSafetyCheckOnboardingCompleted] =
    useState(() => {
      repairStaleOnboardingCompletionState(userId || "", teamId || "");
      return isSafetyCheckGetStartedPanelClosed(userId || "", teamId || "");
    });
  const [onboardingSkippedThisSession, setOnboardingSkippedThisSession] =
    useState(false);
  const [licenseAlert, setLicenseAlert] = useState<LicenseAlertData | null>(
    null,
  );
  const [licenseBannerDismissed, setLicenseBannerDismissed] = useState(false);
  const [subscriptionBanner, setSubscriptionBanner] =
    useState<SubscriptionBannerData | null>(null);
  const [subscriptionBannerDismissed, setSubscriptionBannerDismissed] =
    useState(false);

  const isSubscriptionOrTrialExpired = useMemo(() => {
    const licenseDetails =
      state.botUserInfo?.userLicenseDetails ??
      state.userPermissionData?.botUserInfo?.userLicenseDetails;

    return computeSubscriptionExpired(subscriptionBanner, licenseDetails);
  }, [
    subscriptionBanner,
    state.botUserInfo?.userLicenseDetails,
    state.userPermissionData?.botUserInfo?.userLicenseDetails,
  ]);

  useEffect(() => {
    setGlobalSubscriptionBanner(subscriptionBanner);
    setSubscriptionExpired(isSubscriptionOrTrialExpired);
  }, [
    subscriptionBanner,
    isSubscriptionOrTrialExpired,
    setGlobalSubscriptionBanner,
    setSubscriptionExpired,
  ]);

  useEffect(() => {
    if (!isSubscriptionOrTrialExpired) {
      return;
    }
    if (state.hideNewCreateIncidentForm || state.showCreateIncident) {
      setHideNewCreateIncidentForm(false);
      setShowCreateIncident(false);
      setCreateIncidentIntent(null);
    }
  }, [
    isSubscriptionOrTrialExpired,
    state.hideNewCreateIncidentForm,
    state.showCreateIncident,
    setHideNewCreateIncidentForm,
    setShowCreateIncident,
    setCreateIncidentIntent,
  ]);

  useEffect(() => {
    repairStaleOnboardingCompletionState(userId || "", teamId || "");
    if (isSafetyCheckGetStartedPanelClosed(userId || "", teamId || "")) {
      setSafetyCheckOnboardingCompleted(true);
    }
  }, [userId, teamId]);

  const onboardingEligible = useMemo(() => {
    if (!state.isAdminUser) return false;
    if (!state.isInstalledInTeam || !state.hasValidLicense) return false;
    if (onboardingSkippedThisSession || safetyCheckOnboardingCompleted) {
      return false;
    }
    if (isSafetyCheckGetStartedPanelClosed(userId || "", teamId || "")) {
      return false;
    }
    return true;
  }, [
    state.isAdminUser,
    state.isInstalledInTeam,
    state.hasValidLicense,
    onboardingSkippedThisSession,
    safetyCheckOnboardingCompleted,
    userId,
    teamId,
  ]);

  const shouldShowOnboardingLoadingGate =
    onboardingEligible && state.isIncidentListLoading;

  const shouldShowFullPageOnboarding = useMemo(() => {
    if (!onboardingEligible || state.isIncidentListLoading) return false;
    return shouldResumeSafetyCheckOnboarding(
      userId || "",
      teamId || "",
      nonTemplateIncidents.length,
    );
  }, [
    onboardingEligible,
    state.isIncidentListLoading,
    userId,
    teamId,
    nonTemplateIncidents.length,
  ]);

  const showSafetyCheckUpdatesBanner =
    !safetyCheckUpdatesBannerPermanentDismissed &&
    safetyCheckUpdatesBannerClosedVersion !== SAFETY_CHECK_UPDATES_BANNER_VERSION;

  const showLicenseRequiredBanner =
    state.isAdminUser &&
    licenseAlert?.showBanner === true &&
    !licenseBannerDismissed;

  const showTrialBanner =
    subscriptionBanner?.bannerType === "trial" &&
    !subscriptionBannerDismissed;

  const showRenewalBanner =
    subscriptionBanner?.bannerType === "renewal" &&
    !subscriptionBannerDismissed;

  const showFreeLimitBanner =
    subscriptionBanner?.bannerType === "freeLimit" &&
    !subscriptionBannerDismissed;

  const showSubscriptionBanner =
    showTrialBanner || showRenewalBanner || showFreeLimitBanner;

  const handleLicenseBannerClose = useCallback(() => {
    setLicenseBannerDismissed(true);
  }, []);

  const handleSubscriptionBannerClose = useCallback(() => {
    setSubscriptionBannerDismissed(true);
  }, []);

  const handleSafetyCheckUpdatesDontShowAgain = useCallback(() => {
    try {
      localStorage.setItem(
        SAFETY_CHECK_UPDATES_BANNER_PERMANENTLY_DISMISSED_STORAGE_KEY,
        "true",
      );
    } catch {
      /* ignore */
    }
    setSafetyCheckUpdatesBannerPermanentDismissed(true);
  }, []);

  const handleSafetyCheckUpdatesClose = useCallback(() => {
    try {
      localStorage.setItem(
        SAFETY_CHECK_UPDATES_BANNER_CLOSED_VERSION_STORAGE_KEY,
        String(SAFETY_CHECK_UPDATES_BANNER_VERSION),
      );
    } catch {
      /* ignore */
    }
    setSafetyCheckUpdatesBannerClosedVersion(SAFETY_CHECK_UPDATES_BANNER_VERSION);
  }, []);

  const handleOpenSafetyCheckGetStartedPanel = useCallback(() => {
    if (!state.isAdminUser) return;
    setSafetyCheckGetStartedPanelOpen(true);
  }, [state.isAdminUser]);

  const handleCloseSafetyCheckGetStartedPanel = useCallback(() => {
    if (shouldShowFullPageOnboarding) {
      setOnboardingSkippedThisSession(true);
    }
    setSafetyCheckGetStartedPanelOpen(false);
  }, [shouldShowFullPageOnboarding]);

  const handleCompleteSafetyCheckOnboarding = useCallback(() => {
    markSafetyCheckGetStartedPanelClosed(userId || "", teamId || "");
    setSafetyCheckOnboardingCompleted(true);
    setSafetyCheckGetStartedPanelOpen(false);
  }, [userId, teamId]);

  // Show error dialogs when hooks set errors
  useEffect(() => {
    if (incidentData.error) {
      showError(
        new Error(incidentData.error),
        "Error",
        "Error loading incidents",
      );
    }
  }, [incidentData.error, showError]);

  useEffect(() => {
    if (assistanceData.error) {
      showError(
        new Error(assistanceData.error),
        "Error",
        "Error loading assistance data",
      );
    }
  }, [assistanceData.error, showError]);

  useEffect(() => {
    if (emergencyContacts.error) {
      showError(
        new Error(emergencyContacts.error),
        "Error",
        "Error loading emergency contacts",
      );
    }
  }, [emergencyContacts.error, showError]);

  useEffect(() => {
    if (state.error) {
      showError(new Error(state.error), "Error", "Application error");
    }
  }, [state.error, showError]);

  // Load cached emergency contacts into state immediately on mount for quick button enable
  const hasLoadedCachedDataRef = useRef(false);
  useEffect(() => {
    // Only load once per teamId if state is empty
    if (
      !hasLoadedCachedDataRef.current &&
      emergencyContacts.emergencyContacts.length === 0
    ) {
      try {
        const cached = localStorageCache.get<any[]>("emergencyContacts", {
          teamId,
        });
        if (cached && Array.isArray(cached)) {
          // Nested API shape [contacts, initiator] — keep contacts only
          const isNested = cached.length > 0 && Array.isArray(cached[0]);
          const flattened = isNested
            ? (cached[0] || []).filter(
                (item: any) => item && typeof item === "object",
              )
            : cached.filter((item: any) => item && typeof item === "object");

          if (flattened.length > 0) {
            updateEmergencyContactsIfChanged(flattened);
          }
        }
        hasLoadedCachedDataRef.current = true;
      } catch (error) {
        console.warn("Error loading cached emergency contacts:", error);
        hasLoadedCachedDataRef.current = true; // Mark as attempted even on error
      }
    }
  }, [
    teamId,
    emergencyContacts.emergencyContacts.length,
    updateEmergencyContactsIfChanged,
  ]);

  // Reset ref when teamId changes
  useEffect(() => {
    hasLoadedCachedDataRef.current = false;
  }, [teamId]);

  // Enable button immediately - don't wait for data loading
  // The onNeedAssistanceClick function will handle the case when no safety officers are configured
  const isSafetyOfficerDataLoaded = true;

  // Local state for UI-specific data
  const [currentAssistanceData, setCurrentAssistanceData] = useState<any>();
  const [needassistancetxt, setNeedassistancetxt] = useState<any>();
  // Stable recipient names for the in-progress SOS (survives DB poll wiping sent_to_names)
  const [sosRecipientNames, setSosRecipientNames] = useState<string>("");
  const [showNeedAssistanceComment, setShowNeedAssistanceComment] =
    useState<boolean>(false);
  const [showNSSpinner, setShowNSSpinner] = useState<boolean>(false);
  const [
    showInstantNeedAssistanceMessage,
    setShowInstantNeedAssistanceMessage,
  ] = useState<boolean>(false);
  const [btnVariant, setBtnVariant] = useState<any>("primary");
  const [userResponseObj, setUserResponseObj] = useState<any>({});
  const [userResponseObjOriginalState, setUserResponseObjOriginalState] =
    useState<any>({});
  const [showNotification, setShowNotificationLocal] = useState<boolean>(false);
  const [notificationText, setNotificationTextLocal] = useState<string>("");
  const [userLocationData, setuserLocationData] = useState<string>("");
  const [showAssistanceRequestError, setShowAssistanceRequestError] =
    useState<boolean>(false);

  let currentTeamData: any = useRef<any>([]);
  // Refs for incident creation
  const isCopyIncRef = useRef(false);
  const isDraftIncidentRef = useRef(false);
  const incIdRef = useRef(-1);
  const copyIncTypeIdRef = useRef(1);
  const incMsgType = useRef("Safety Check");
  const NAAdmin = useRef("");
  const SosRequestid = useRef<any>();
  const assistanceListRef = useRef<any[]>(state.allUserAssistanceData);
  assistanceListRef.current = state.allUserAssistanceData;
  const MembersData = useRef<any>([]);
  const collectedAdminListRef = useRef<any[]>([]); // Store collected admins/contacts for personal scope
  /** Nested [admins, [initiator]] for desktop-compatible SOS fast path (skip slow SQL). */
  const sosIncDataRef = useRef<[any[], [any]] | null>(null);

  // Initialize app data
  useEffect(() => {
    const initializeApp = async () => {
      const startTime = performance.now();
      console.log("🚀 App initialization started");

      try {
        const installedOverride = (() => {
          try {
            return localStorage.getItem("safetyBot_installedInTeam") === "1";
          } catch {
            return false;
          }
        })();

        // Preload critical data from localStorage cache
        console.log("🔄 Preloading critical data from cache...");
        const preloadedData = await localStorageCache.preloadCriticalData(
          userId,
          teamId,
        );

        // If we have cached user permissions, use them immediately
        if (preloadedData.userPermissions) {
          console.log("✅ Using preloaded user permissions");
          setUserPermissionData(preloadedData.userPermissions);
          if (preloadedData.userPermissions?.isInstalledInTeam === false) {
            setUserPermissions(false, true, installedOverride ? true : false);
          } else if (preloadedData.userPermissions?.hasValidLicense === false) {
            setUserPermissions(false, false, true);
            setBotUserInfo(preloadedData.userPermissions.botUserInfo);
          } else {
            const isAdmin = preloadedData.userPermissions.isAdmin;
            setUserPermissions(isAdmin, true, true);
            // Set default tab to Incidents for admin users
            if (isAdmin) {
              setDefaultIncTab("liveIncident");
            }
            if (preloadedData.userPermissions.botUserInfo) {
              setBotUserInfo(preloadedData.userPermissions.botUserInfo);
            }
          }
        }

        // Get user permissions (will use cache if available)
        const permissionStartTime = performance.now();
        console.log("📋 Getting user permissions...");
        const userPermissionData = await getUserPermission(
          teamId,
          userId,
          async (responseData) => {
            if (responseData) setUserPermissionData(responseData);
            if (responseData?.isInstalledInTeam === false) {
              setUserPermissions(false, true, installedOverride ? true : false);
            } else if (responseData?.hasValidLicense === false) {
              setUserPermissions(false, false, true);
              setBotUserInfo(responseData.botUserInfo);
            } else {
              const isAdmin = responseData.isAdmin;
              setUserPermissions(isAdmin, true, true);
              // Set default tab to Incidents for admin users
              if (isAdmin) {
                setDefaultIncTab("liveIncident");
              }
              if (responseData.botUserInfo) {
                setBotUserInfo(responseData.botUserInfo);
              }
            }

            try {
              const languages = await getAllLanguages();
              const matchedLanguage = applyUserLanguagePreference(
                responseData,
                languages,
              );
              if (matchedLanguage) {
                setLanguage(
                  matchedLanguage.value,
                  teamId,
                  matchedLanguage.id,
                );
                localStorage.setItem(
                  "safetyBot_language",
                  matchedLanguage.value,
                );
              }
            } catch (languageError) {
              console.warn("Failed to refresh language from user data:", languageError);
            }
          },
        );
        const permissionEndTime = performance.now();
        console.log(
          `✅ User permissions loaded in ${(
            permissionEndTime - permissionStartTime
          ).toFixed(2)}ms`,
        );

        // Also handle the returned data in case callback wasn't called
        if (userPermissionData) {
          console.log("Processing userPermissionData:", userPermissionData);
          setUserPermissionData(userPermissionData);
          if (userPermissionData?.isInstalledInTeam === false) {
            setUserPermissions(false, true, installedOverride ? true : false);
          } else if (userPermissionData?.hasValidLicense === false) {
            setUserPermissions(false, false, true);
            setBotUserInfo(userPermissionData.botUserInfo);
          } else {
            console.log(
              "Setting admin permissions:",
              userPermissionData.isAdmin,
            );
            const isAdmin = userPermissionData.isAdmin;
            setUserPermissions(isAdmin, true, true);
            // Set default tab to Incidents for admin users
            if (isAdmin) {
              setDefaultIncTab("liveIncident");
            }
            if (userPermissionData.botUserInfo) {
              setBotUserInfo(userPermissionData.botUserInfo);
            }
          }
        } else {
          console.log("userPermissionData is null/undefined");
        }
        const contactsStartTime = performance.now();
        emergencyContacts
          .refreshEmergencyContacts()
          .then(() => {
            const contactsEndTime = performance.now();
            console.log(
              `✅ Emergency contacts loaded in ${(
                contactsEndTime - contactsStartTime
              ).toFixed(2)}ms`,
            );
          })
          .catch((error) => {
            console.warn("❌ Failed to load emergency contacts:", error);
          });
        // Apply language from Safety Check Settings (DB / localStorage) — not Teams locale
        const languageStartTime = performance.now();
        try {
          const languages = await getAllLanguages();
          const matchedLanguage = applyUserLanguagePreference(
            userPermissionData,
            languages,
          );
          if (matchedLanguage) {
            setLanguage(
              matchedLanguage.value,
              teamId,
              matchedLanguage.id,
            );
            try {
              localStorage.setItem(
                "safetyBot_language",
                matchedLanguage.value,
              );
            } catch (e) {
              console.warn("Failed to save language to localStorage", e);
            }
            console.log(
              `✅ Language preference applied from Settings/DB: ${matchedLanguage.id} (${matchedLanguage.label} / ${matchedLanguage.value})`,
            );
          } else {
            const cachedCulture = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
            const cachedId = localStorage.getItem("safetyBot_languageId");
            if (cachedCulture) {
              setLanguage(cachedCulture, teamId, cachedId);
            } else {
              console.log("⚠️ No LANGUAGE_ID match found, using default language");
            }
          }
          console.log(
            `✅ Language preference loaded in ${(
              performance.now() - languageStartTime
            ).toFixed(2)}ms`,
          );
        } catch (error) {
          console.error("❌ Failed to load language preference:", error);
        }

        // Languages list is already loaded above for preference resolution

        // Step 1: Load from localStorage cache first (already done above via preloadCriticalData)
        // Step 2: Prioritize incident data - await it first so dashboard appears quickly
        console.log("🔄 Prioritizing incident data loading...");
        const incidentStartTime = performance.now();
        try {
          await incidentData.refreshIncidents();
          const incidentEndTime = performance.now();
          console.log(
            `✅ Incidents loaded in ${(
              incidentEndTime - incidentStartTime
            ).toFixed(2)}ms - Dashboard can now appear`,
          );
        } catch (error) {
          console.warn("❌ Failed to load incidents:", error);
        }

        // Step 3: Load other data in background (non-blocking) after incident data is shown
        console.log("🔄 Starting background data loading...");

        const userTeamStartTime = performance.now();
        loadUserTeamData()
          .then(() => {
            const userTeamEndTime = performance.now();
            console.log(
              `✅ User team data loaded in ${(
                userTeamEndTime - userTeamStartTime
              ).toFixed(2)}ms`,
            );
          })
          .catch((error) => {
            console.warn("❌ Failed to load user team data:", error);
          });

        const userPhoneStartTime = performance.now();
        loadUserPhoneData()
          .then(() => {
            const userPhoneEndTime = performance.now();
            console.log(
              `✅ User phone data loaded in ${(
                userPhoneEndTime - userPhoneStartTime
              ).toFixed(2)}ms`,
            );
          })
          .catch((error) => {
            console.warn("❌ Failed to load user phone data:", error);
          });

        const assistanceStartTime = performance.now();
        assistanceData
          .refreshAssistance()
          .then(() => {
            const assistanceEndTime = performance.now();
            console.log(
              `✅ Assistance data loaded in ${(
                assistanceEndTime - assistanceStartTime
              ).toFixed(2)}ms`,
            );
          })
          .catch((error) => {
            console.warn("❌ Failed to load assistance data:", error);
          });

        // Also call refreshAssistanceData from PollingContext on page load
        // Only for non-admin users when teamId is null (personal scope)
        if (
          teamId == null &&
          userPermissionData &&
          !userPermissionData.isAdmin
        ) {
          const pollingAssistanceStartTime = performance.now();
          polling
            .refreshAssistanceData()
            .then((data) => {
              console.log(data);
              //  setNeedAssistance(true);
              setCurrentAssistanceData(data);
              const pollingAssistanceEndTime = performance.now();
              console.log(
                `✅ PollingContext assistance data loaded in ${(
                  pollingAssistanceEndTime - pollingAssistanceStartTime
                ).toFixed(2)}ms`,
              );
            })
            .catch((error) => {
              console.warn(
                "❌ Failed to load PollingContext assistance data:",
                error,
              );
            });
        }

        // Load non-critical data asynchronously (non-blocking)
        const tenantUsersStartTime = performance.now();
        loadAllTenantUsers()
          .then(() => {
            const tenantUsersEndTime = performance.now();
            console.log(
              `✅ Tenant users loaded in ${(
                tenantUsersEndTime - tenantUsersStartTime
              ).toFixed(2)}ms`,
            );
          })
          .catch((error) => {
            console.warn("❌ Failed to load tenant users:", error);
          });

        const teamMembersStartTime = performance.now();
        loadTeamMembers()
          .then(() => {
            const teamMembersEndTime = performance.now();
            console.log(
              `✅ Team members loaded in ${(
                teamMembersEndTime - teamMembersStartTime
              ).toFixed(2)}ms`,
            );
          })
          .catch((error) => {
            console.warn("❌ Failed to load team members:", error);
          });

        // Start polling if user is admin
        if (userPermissionData?.isAdmin) {
          console.log("🔄 Starting polling for admin user...");
          polling.startPolling();

          getLicenseAlert(teamId, userId)
            .then((alertData) => {
              setLicenseAlert(alertData);
              setLicenseBannerDismissed(false);
            })
            .catch((error) => {
              console.warn("❌ Failed to load license alert:", error);
            });
        }

        // Lets every "Manage license / Subscribe / Renew" link open the portal with a one-time key.
        setLicensePortalContext(teamId, userId);

        getSubscriptionBanners(teamId, userId)
          .then((bannerData) => {
            setSubscriptionBanner(bannerData);
            setSubscriptionBannerDismissed(false);
          })
          .catch((error) => {
            console.warn("❌ Failed to load subscription banners:", error);
          });

        const totalEndTime = performance.now();
        console.log(
          `🎉 App initialization completed in ${(
            totalEndTime - startTime
          ).toFixed(2)}ms`,
        );
      } catch (error) {
        console.error("❌ Error initializing app:", error);
        setError(`Failed to initialize app: ${error.message}`);
      }
    };

    initializeApp();
  }, [teamId, userId]);
  const toasterId = useId("toaster");
  const { dispatchToast } = useToastController(toasterId);
  const [position, setPosition] = React.useState<ToastPosition>("top");
  const showpermissionNotification = () => {
    const timeout = 10000;
    dispatchToast(
      <Toast
        id="SubscribeNowToast"
        style={{ fontSize: "14px", width: "411px" }}
      >
        <ToastTitle
          className="displayname"
          style={{
            color: "#3a87ad",
            fontSize: "14px",
            fontWeight: 500,
            display: "block",
          }}
        >
          <b>
            Permissions for Office 365 integration or SMS sending may have
            stopped working.
          </b>
          <br />
          Please grant permission again to continue using these features.
          <br />
          <Link
            onClick={() => {
              const url = `https://login.microsoftonline.com/${currentTeamData[0]["tenant_id"]}/adminconsent?client_id=${tabConfig.client_id}&redirect_uri=${tabConfig.consentRedirectBaseUrl}/areyousafetabhandler/AllAdminConsentInfo&state=${currentTeamData[0]["teamId"]}$$$null`;
              const newTab = window.open(url, "_blank", "noopener,noreferrer");
              if (newTab) newTab.opener = null;
            }}
            className="displayname"
            style={{
              fontSize: "14px",
              color: "#3a87ad",
              marginBottom: "53px",
              marginLeft: "61px",
              fontWeight: 600,
              margin: "0px",
            }}
            inline
          >
            Grant Permission
          </Link>
        </ToastTitle>
      </Toast>,
      { position, timeout, intent: "success" },
    );
  };

  // Ensure polling starts as soon as admin status is known
  useEffect(() => {
    if (state.isAdminUser) {
      //console.log("🔄 Polling started (admin verified)");
      polling.startPolling();
    }
  }, [state.isAdminUser, polling]);

  // Load user team data
  const loadUserTeamData = useCallback(async () => {
    try {
      //console.log("📋 Loading user team data...");

      // Check if we have preloaded data first
      const preloadedData = await localStorageCache.preloadCriticalData(
        userId,
        teamId,
      );
      if (preloadedData.userTeamData) {
        // console.log("✅ Using preloaded user team data");
        setUserTeamData(preloadedData?.userTeamData[0]);
        currentTeamData = preloadedData?.userTeamData[0];
        const tenantid = preloadedData?.userTeamData[0][0]["tenant_id"];
        //if (tenantid !== "b9328432-f501-493e-b7f4-3105520a1cd4") {
        // Check if we have preloaded tenant users
        if (preloadedData.tenantUsers) {
          console.log("✅ Using preloaded tenant users");
          setAllTenantUsers(preloadedData.tenantUsers);
          // Still fetch fresh data in background to ensure list is up-to-date
          getAllMembersByTenantid(tenantid, false, (freshData) => {
            if (freshData && Array.isArray(freshData)) {
              // console.log("✅ Tenant users updated with fresh data from DB");
              setAllTenantUsers(freshData);
            }
          });
        } else {
          // Load tenant users if needed - will show cache first, then fetch fresh
          const tenantUsers = await getAllMembersByTenantid(
            tenantid,
            false,
            (freshData) => {
              if (freshData && Array.isArray(freshData)) {
                //console.log("✅ Tenant users updated with fresh data from DB");
                setAllTenantUsers(freshData);
              }
            },
          );
          if (tenantUsers) {
            setAllTenantUsers(tenantUsers);
          }
        }
        // }
        return;
      }

      // Fallback to API call - force refresh on page load to get latest data
      const userTeamInfoResp: any = await getUserTeamInfo(userId, true);
      if (userTeamInfoResp?.[0].length != 0) {
        setUserTeamData(userTeamInfoResp[0]);
        currentTeamData = userTeamInfoResp[0];
        const tenantid = userTeamInfoResp[0][0]["tenant_id"];
        // if (tenantid !== "b9328432-f501-493e-b7f4-3105520a1cd4") {
        // Load tenant users if needed - will show cache first, then fetch fresh
        const tenantUsers = await getAllMembersByTenantid(
          tenantid,
          false,
          (freshData) => {
            if (freshData && Array.isArray(freshData)) {
              console.log("✅ Tenant users updated with fresh data from DB");
              setAllTenantUsers(freshData);
            }
          },
        );
        if (tenantUsers) {
          setAllTenantUsers(tenantUsers);
        }
        //  }
      }
    } catch (error) {
      console.error("Error loading user team data:", error);
    }
  }, [userId, setUserTeamData, setAllTenantUsers]);

  // Load user phone data
  const loadUserPhoneData = useCallback(async () => {
    try {
      console.log("📞 Loading user phone data...");

      // Force refresh on page load to get latest user data (country, city, state)
      // Skip preloaded data to ensure we always get fresh data on first load
      const userPhoneData = await getuserphonedata(userId, teamId, true);
      if (userPhoneData?.data) {
        setUserPhoneData(userPhoneData?.data || []);
      } else if (userPhoneData?.authFailed || userPhoneData?.invalid_grant) {
        showpermissionNotification();
      }
    } catch (error) {
      console.error("Error loading user phone data:", error);
    }
  }, [userId, teamId, setUserPhoneData]);

  // Load all tenant users
  const loadAllTenantUsers = useCallback(async () => {
    try {
      // Get tenant ID from userTeamData
      const tenantId = state.userTeamData?.[0]?.["tenant_id"];
      if (!tenantId) {
        console.warn(
          "⚠️ Tenant ID not available yet, skipping tenant users load",
        );
        return;
      }

      // Force refresh on page load to get latest user data (country, city, state)
      const tenantUsers = await getAllMembersByTenantid(
        tenantId,
        true,
        (freshData) => {
          if (freshData && Array.isArray(freshData)) {
            console.log("✅ Tenant users updated with fresh data from DB");
            setAllTenantUsers(freshData);
          }
        },
      );
      if (tenantUsers) {
        setAllTenantUsers(tenantUsers || []);
      }
    } catch (error) {
      console.error("Error loading tenant users:", error);
    }
  }, [state.userTeamData, setAllTenantUsers]);

  // Load team members
  const loadTeamMembers = useCallback(async () => {
    try {
      const members = await getTeamMembersByTeamId(
        teamId,
        userId,
        (freshData) => {
          if (freshData && Array.isArray(freshData)) {
            console.log("✅ Team members updated with fresh data from DB");
            MembersData.current = freshData;
          }
        },
      );
      if (members) {
        MembersData.current = members || [];
      }
    } catch (error) {
      console.error("Error loading team members:", error);
    }
  }, [teamId, userId]);

  // Send proactive message for need assistance
  const sendNeedAssistanceProactiveMessage = useCallback(() => {
    // Prefer nested fast-path payload stored at SOS click; otherwise build/fall back.
    let nestedIncData = sosIncDataRef.current;
    const flatAdminlist =
      collectedAdminListRef.current.length > 0
        ? collectedAdminListRef.current
        : emergencyContacts.emergencyContacts.length > 0
          ? emergencyContacts.emergencyContacts
          : state.adminList;

    if (!nestedIncData) {
      nestedIncData = buildSosFastPathIncData(
        flatAdminlist,
        state.botUserInfo,
        userId,
      );
      if (nestedIncData) {
        sosIncDataRef.current = nestedIncData;
      }
    }

    // Desktop/socket contract: nested [admins, [initiator]] skips slow SQL on server.
    const adminlistPayload = nestedIncData || flatAdminlist;
    const adminlistForLog = nestedIncData ? nestedIncData[0] : flatAdminlist;

    console.log("📤 sendNeedAssistanceProactiveMessage - using admin list:", {
      count: adminlistForLog.length,
      useFastPath: Boolean(nestedIncData),
      isFromCollected: collectedAdminListRef.current.length > 0,
      adminlist: adminlistForLog.map(
        (a: any) => a.user_name || a.title || a.user_aadobject_id,
      ),
    });

    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/sendNeedAssistanceProactiveMessage/?&userId=${userId}&teamId=${teamId}&requestAssistance=${SosRequestid.current}&issendemail=true`;

    axios
      .post(url, {
        data: {
          adminlist: JSON.stringify(adminlistPayload),
          ulocData: userLocationData,
        },
      })
      .then((res) => {
        console.log("sendNeedAssistanceProactiveMessage response:", res);
        console.log(new Date());

        // Ensure spinner is hidden (in case it wasn't already)
        setShowNSSpinner(false);
        // Keep showInstantNeedAssistanceMessage true to show success message
        // The success message should remain visible

        if (res != null && res.data) {
          console.log("Proactive message sent successfully:", new Date());
        }
        navigator.permissions.query({ name: "geolocation" }).then((result) => {
          var long = 0;
          var lat = 0;
          let pos;
          try {
            navigator.geolocation.getCurrentPosition((position) => {
              console.log({ position });
              pos = position;
              long = position.coords.longitude;
              lat = position.coords.latitude;

              var Location = { lat: `${lat}`, lon: `${long}` };
              var LocationCords = JSON.stringify(Location);
              setuserLocationData(LocationCords);
              const url = `${tabConfig.serviceUrl}/areyousafetabhandler/requestAssistance/?type=update?&userId=${userId}&ts=null&loc=${LocationCords}&ID=${SosRequestid.current}`;
              axios.get(url).then((res) => {
                console.log({ res });
              });

              const url1 = `${tabConfig.serviceUrl}/areyousafetabhandler/sendNeedAssistanceProactiveMessage/?&userId=${userId}&teamId=${teamId}&Location=${LocationCords}&requestAssistance=${SosRequestid.current}&issendemail=false`;
              axios
                .post(url1, {
                  data: {
                    adminlist: JSON.stringify(adminlistPayload),
                    ulocData: LocationCords,
                  },
                })
                .then((res) => {
                  console.log(res);
                })
                .catch((err) => {
                  console.log(err);

                  processError(
                    err,
                    "",
                    "",
                    userId,
                    "error in updating geolocation",
                  );
                });
            });
          } catch (error) {
            console.error("Error opening deep getCurrentPosition:", error);
          }
        });
      })
      .catch((err) => {
        console.error("Error in sendNeedAssistanceProactiveMessage:", err);
        // Hide spinner on error, but keep success message visible
        setShowNSSpinner(false);
        processError(
          err,
          "",
          "",
          userId,
          "error in sendNeedAssistanceProactiveMessage",
        );
      });
  }, [
    emergencyContacts.emergencyContacts,
    state.adminList,
    state.botUserInfo,
    userId,
    teamId,
    userLocationData,
  ]);

  // Handle need assistance click
  const onNeedAssistanceClick = useCallback(async () => {
    // if (!isAllowUsersToSendSosRequestForTeam(state.userTeamData, teamId,state)) {
    //   return;
    // }

    console.log("🚨 SOS Button clicked - onNeedAssistanceClick called", {
      isAdminUser: state.isAdminUser,
      teamId,
      userId,
      emergencyContactsCount: emergencyContacts.emergencyContacts.length,
      adminListCount: state.adminList.length,
      isPersonalScope: teamId == null,
    });

    // Clear any previous SOS request state immediately to prevent flashing old content
    setCurrentAssistanceData(null);
    setSosRecipientNames("");
    setNeedassistancetxt(undefined);
    setShowNeedAssistanceComment(false);
    setShowNSSpinner(false);
    setShowInstantNeedAssistanceMessage(false);

    // Pause polling when need assistance is clicked to prevent re-renders
    if (polling.isPolling) {
      console.log("⏸️ Pausing polling");
      polling.pausePolling();
    }
// if(state.isAdminUser) {
//     // Pre-check: if no SOS responders are configured in Settings, show the error UI immediately
//     // (prevents briefly rendering the NeedAssistance chat screen before failing later).
//     try {
//       const userTeamInfoResp: any = await getUserTeamInfo(userId, false);
//       const sosResponderRows: any[] = Array.isArray(userTeamInfoResp?.[1])
//         ? userTeamInfoResp[1]
//         : [];

//       const parseResponderIds = (rows: any[]) => {
//         const ids = new Set<string>();
//         rows.forEach((row) => {
//           let parsed: any = null;
//           try {
//             parsed =
//               typeof row?.RESPONDER === "string"
//                 ? JSON.parse(row.RESPONDER)
//                 : row?.RESPONDER;
//           } catch {
//             parsed = null;
//           }
//           if (!Array.isArray(parsed)) return;
//           parsed.forEach((u: any) => {
//             const id =
//               typeof u === "string"
//                 ? u
//                 : u?.userAadObjId ??
//                   u?.user_aadobject_id ??
//                   u?.value ??
//                   u?.id ??
//                   u?.user_id;
//             if (id) ids.add(String(id));
//           });
//         });
//         ids.delete(String(userId)); // “at least one other user”
//         return ids;
//       };

//       let hasAnyOtherResponder = false;

//       if (teamId) {
//         const normalizedTeamId = String(teamId).toLowerCase();
//         let teamRows = sosResponderRows.filter(
//           (r) =>
//             String(r?.TEAM_ID ?? r?.teamId ?? "")
//               .toLowerCase()
//               .trim() === normalizedTeamId,
//         );
//          hasAnyOtherResponder = parseResponderIds(teamRows).size > 0;
//         if(teamRows.length === 0) {
//           teamRows = emergencyContacts.emergencyContacts.filter(
//           (r:any) =>
//             String(r?.team_id ?? r?.team_id ?? "")
//               .toLowerCase()
//               .trim() === normalizedTeamId,

               
//         );
//         if(teamRows.length > 0) {
//           teamRows = teamRows.filter((r:any) => {
            
//             return r.user_aadobject_id!=userId;
//           });
//           hasAnyOtherResponder = teamRows.length > 0;
//         }
//         else{
//           hasAnyOtherResponder = teamRows.length > 0;
//         }
        
//       }
       
//       } else {
//         // Personal scope: treat as configured if ANY team has at least one responder other than the initiator
//         hasAnyOtherResponder = parseResponderIds(sosResponderRows).size > 0;
//       }

//       if (!hasAnyOtherResponder) {
//         setShowAssistanceRequestError(true);
//         setShowNSSpinner(false);
//         setShowNeedAssistanceComment(false);
//         setShowInstantNeedAssistanceMessage(false);
//         setCurrentAssistanceData(null);
//         setNeedassistancetxt(undefined);

//         // Navigate directly to NeedAssistance view to show the error card (without chat flicker)
//         setNeedAssistance(true);
//         setActiveNav("needAssistance");
//         return;
//       }
//     } catch (e) {
//       // If this pre-check fails, fall back to the existing SOS flow (server will validate).
//       console.warn("⚠️ SOS responder pre-check failed, continuing:", e);
//     }
//   }
    // Clear any previous error card state before the normal SOS flow
    setShowAssistanceRequestError(false);

    // For personal scope (teamId is null), collect emergency contacts and admins from all teams
    let allEmergencyContacts: any[] = [];
    let allAdmins: any[] = [];

    // if (teamId == null) {
    //   console.log(
    //     "📋 Personal scope: Collecting emergency contacts and admins from all teams"
    //   );
    //   // Get all teams user belongs to
    //   if (state.userTeamData && state.userTeamData.length > 0) {
    //     console.log(`📋 Found ${state.userTeamData.length} teams for user`);

    //     // Fetch emergency contacts and admins from all teams
    //     const teamPromises = state.userTeamData.map(async (team: any) => {
    //       try {
    //         const teamIdForFetch = team.teamId || team.channelId;
    //         console.log(`🔍 Fetching data for team: ${teamIdForFetch}`);

    //         // Fetch emergency contacts for this team
    //         const emergencyContactsData: any = await getEmergencyContacts(
    //           teamIdForFetch
    //         );
    //         const emergencyContactsList =
    //           emergencyContactsData?.EMERGENCY_CONTACTS
    //             ? emergencyContactsData.EMERGENCY_CONTACTS.split(",")
    //                 .map((id: string) => id.trim())
    //                 .filter((id: string) => id)
    //             : [];

    //         // Get team members to find admins
    //         const teamMembers = await getTeamMembersByTeamId(
    //           teamIdForFetch,
    //           userId
    //         );
    //         const teamAdmins =
    //           teamMembers?.filter(
    //             (member: any) => member.isAdmin || member.isSuperUser
    //           ) || [];

    //         return {
    //           teamId: teamIdForFetch,
    //           emergencyContacts: emergencyContactsList,
    //           admins: teamAdmins,
    //         };
    //       } catch (error) {
    //         console.error(
    //           `❌ Error fetching data for team ${team.teamId}:`,
    //           error
    //         );
    //         return null;
    //       }
    //     });

    //     const teamDataResults = await Promise.all(teamPromises);

    //     // Collect all unique emergency contacts and admins
    //     const emergencyContactIds = new Set<string>();
    //     const adminMap = new Map<string, any>();

    //     teamDataResults.forEach((result) => {
    //       if (result) {
    //         result.emergencyContacts.forEach((id: string) => {
    //           if (id) emergencyContactIds.add(id);
    //         });
    //         result.admins.forEach((admin: any) => {
    //           if (admin.userAadObjId) {
    //             adminMap.set(admin.userAadObjId, admin);
    //           }
    //         });
    //       }
    //     });

    //     allEmergencyContacts = Array.from(emergencyContactIds).map((id) => ({
    //       user_aadobject_id: id,
    //     }));
    //     allAdmins = Array.from(adminMap.values());

    //     // Store collected contacts for use in sendNeedAssistanceProactiveMessage
    //     collectedAdminListRef.current =
    //       allEmergencyContacts.length > 0 ? allEmergencyContacts : allAdmins;

    //     console.log("✅ Collected from all teams:", {
    //       emergencyContactsCount: allEmergencyContacts.length,
    //       adminsCount: allAdmins.length,
    //       emergencyContactIds: Array.from(emergencyContactIds),
    //       adminNames: allAdmins.map((a) => a.user_name || a.title),
    //     });
    //   } else {
    //     console.warn("⚠️ No user team data available in personal scope");
    //   }
    // } else {
    // Team scope: use existing emergency contacts and admin list
    allEmergencyContacts = emergencyContacts.emergencyContacts;
    allAdmins = state.adminList;
    // Store for use in sendNeedAssistanceProactiveMessage
    collectedAdminListRef.current =
      allEmergencyContacts.length > 0 ? allEmergencyContacts : allAdmins;
    sosIncDataRef.current = null;
    // }

    // Check for safety officers BEFORE switching views
    // If both arrays are empty, fetch data first before showing error
    if (allEmergencyContacts.length === 0 && allAdmins.length === 0) {
      console.log("🔄 No safety officers found in state, fetching data...");

      // Show spinner on button
      setShowNSSpinner(true);

      try {
        // Helper: getEmergencyContactUsers returns [contacts, initiatorRows] — keep contacts only
        const flattenEmergencyContacts = (data: any): any[] => {
          if (!data || !Array.isArray(data)) return [];
          const isNested = data.length > 0 && Array.isArray(data[0]);
          if (isNested) {
            return (data[0] || []).filter(
              (item: any) => item && typeof item === "object",
            );
          }
          return data.filter((item: any) => item && typeof item === "object");
        };

        // Fetch emergency contacts directly (check cache first, then API)
        let fetchedEmergencyContacts: any[] = [];
        try {
          // Check cache first
          const cached = localStorageCache.get<any[]>("emergencyContacts", {
            teamId,
          });
          if (cached && Array.isArray(cached)) {
            fetchedEmergencyContacts = flattenEmergencyContacts(cached);
            // Update state for future use
            updateEmergencyContactsIfChanged(fetchedEmergencyContacts);
          } else {
            // Fetch from API — keep nested [contacts, initiator] when present for fast path
            const data = await cachedFetch(
              `${tabConfig.serviceUrl}/areyousafetabhandler/getEmergencyContactUsers/?teamid=${teamId}&userId=${userId}`,
              undefined,
              { ttl: 10 * 60 * 1000 },
            );
            if (data && Array.isArray(data)) {
              if (
                Array.isArray(data[0]) &&
                data.length >= 2 &&
                Array.isArray(data[1])
              ) {
                const contactsOnly = (data[0] || []).filter(
                  (item: any) => item && typeof item === "object",
                );
                fetchedEmergencyContacts = contactsOnly;
                const initiatorRow = data[1]?.[0];
                const nested = buildSosFastPathIncData(
                  contactsOnly,
                  initiatorRow || state.botUserInfo,
                  userId,
                );
                if (nested) {
                  sosIncDataRef.current = nested;
                }
              } else {
                fetchedEmergencyContacts = flattenEmergencyContacts(data);
              }
              localStorageCache.set(
                "emergencyContacts",
                fetchedEmergencyContacts,
                { teamId },
              );
              // Update state for future use
              updateEmergencyContactsIfChanged(fetchedEmergencyContacts);
            }
          }
        } catch (error) {
          console.error("Error fetching emergency contacts:", error);
        }

        // Fetch team members and filter for admins
        let fetchedAdmins: any[] = [];
        try {
          const members = await getTeamMembersByTeamId(teamId, userId);
          fetchedAdmins =
            members?.filter(
              (member: any) => member.isAdmin || member.isSuperUser,
            ) || [];
          // Update admin list in state for future use
          if (fetchedAdmins.length > 0) {
            const adminListFormatted = fetchedAdmins.map((admin: any) => ({
              user_name: admin.title || admin.user_name || "",
              user_id: admin.value || admin.user_id || "",
            }));
            setAdminList(adminListFormatted);
          }
        } catch (error) {
          console.error("Error fetching team members:", error);
        }

        // Use fetched data directly (don't wait for state updates)
        allEmergencyContacts = fetchedEmergencyContacts;
        allAdmins = fetchedAdmins;

        // Update collected admin list ref
        collectedAdminListRef.current =
          allEmergencyContacts.length > 0 ? allEmergencyContacts : allAdmins;

        // Hide spinner
        setShowNSSpinner(false);

        // Re-check after fetching
        if (allEmergencyContacts.length === 0 && allAdmins.length === 0) {
          console.warn("⚠️ No safety officers configured after fetch", {
            emergencyContacts: allEmergencyContacts,
            adminList: allAdmins,
            scope: teamId == null ? "personal" : "team",
          });
          setNotificationTextLocal(
            t("youDoNotHaveAdditionalSafetyOfficersConfigured"),
          );
          setShowNotificationLocal(true);
          setShowInstantNeedAssistanceMessage(false);
          // Don't switch to NeedAssistance view if no safety officers
          return;
        }
      } catch (error) {
        console.error("❌ Error fetching safety officers:", error);
        setShowNSSpinner(false);
        setNotificationTextLocal(
          t("youDoNotHaveAdditionalSafetyOfficersConfigured"),
        );
        setShowNotificationLocal(true);
        setShowInstantNeedAssistanceMessage(false);
        return;
      }
    }

    console.log("✅ Safety officers found, proceeding with SOS request", {
      emergencyContacts: allEmergencyContacts.map(
        (c) => c.user_name || c.user_aadobject_id,
      ),
      adminList: allAdmins.map((a) => a.user_name || a.title),
      scope: teamId == null ? "personal (all teams)" : "team",
    });

    // Set needAssistance for all users (admin and non-admin) - only if safety officers exist
    console.log("📋 Setting needAssistance to true");
    setNeedAssistance(true);

    setShowInstantNeedAssistanceMessage(true);
    const adminName =
      allEmergencyContacts.length > 0
        ? allEmergencyContacts
            .map((c) => c.user_name || c.title || c.user_aadobject_id)
            .join(", ")
        : allAdmins.map((a) => a.user_name || a.title).join(", ");

    console.log("👤 Admin names:", adminName);
    NAAdmin.current = adminName;
    setSosRecipientNames(adminName || "");
    setShowNeedAssistanceComment(false);

    const ts = formatedDate("MM-dd-yyyy hh:mm tt", null, true);
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/requestAssistance/?userId=${userId}&ts=${ts}&teamid=${teamId}`;

    // Build nested payload for desktop-compatible create fast path (skip getAdminsOrEmergencyContacts).
    if (!sosIncDataRef.current) {
      const responderSource =
        allEmergencyContacts.length > 0 ? allEmergencyContacts : allAdmins;
      sosIncDataRef.current = buildSosFastPathIncData(
        responderSource,
        state.botUserInfo,
        userId,
      );
    }
    const useFastPath = Boolean(sosIncDataRef.current);

    console.log("🌐 Calling requestAssistance API:", {
      url,
      userId,
      teamId,
      timestamp: ts,
      useFastPath,
      usableAdminCount: sosIncDataRef.current?.[0]?.length ?? 0,
    });

    // Store timeout ID so we can clear it if API completes quickly
    const spinnerTimeoutId = setTimeout(() => {
      console.log("⏳ Showing spinner (1 second delay)");
      setShowNSSpinner(true);
    }, 1000);

    const createStart = performance.now();
    const handleCreateSuccess = (res: any) => {
      clearTimeout(spinnerTimeoutId);
      console.log("✅ requestAssistance API response received:", res?.data, {
        elapsedMs: (performance.now() - createStart).toFixed(1),
        useFastPath,
      });

      if (res?.data?.id) {
        console.log("✅ SOS request created successfully, ID:", res.data.id);
        SosRequestid.current = res.data.id;
        // Keep recipient names visible even if API/DB briefly omits sent_to_names
        // or team-member lookup can't resolve titles yet.
        const recipientNames = (
          (typeof res.data.sent_to_names === "string" &&
          res.data.sent_to_names.trim()
            ? res.data.sent_to_names.trim()
            : NAAdmin.current) ||
          adminName ||
          ""
        ).replace(/^\n+/g, "").trim();
        const assistanceRow = {
          ...res.data,
          sent_to_names: recipientNames,
        };
        setCurrentAssistanceData(assistanceRow);
        setSosRecipientNames(recipientNames);
        const requestedAt = new Date().toISOString();
        const listRow = {
          ...res.data,
          id: res.data.id,
          user_id: res.data.user_id,
          user_aadobject_id: userId,
          UserName: state.botUserInfo?.user_name || "",
          SentToUserNames: recipientNames,
          sent_to_names: recipientNames,
          status: res.data.status || "Open",
          comments: res.data.comments || "",
          requested_date: res.data.requested_date || requestedAt,
          Real_requested_date: res.data.requested_date || requestedAt,
          send_via: res.data.send_via || "Teams",
          team_ids: res.data.team_ids || teamId,
        };
        setAssistanceData(
          prependPendingSos(assistanceListRef.current, listRow),
        );
        setNeedassistancetxt(t("yourRequestForAssistanceHasBeenSentTo"));
        // Hide spinner immediately - ensure it's hidden
        setShowNSSpinner(false);
        // Show comment section which contains the success message
        setShowNeedAssistanceComment(true);
        // Hide showInstantNeedAssistanceMessage since UserResponseHistory will show the "I Need Assistance" message
        setShowInstantNeedAssistanceMessage(false);
        // Clear any previous error state
        setShowAssistanceRequestError(false);
        console.log("📤 Calling sendNeedAssistanceProactiveMessage");
        // Call proactive message function after successful API call (runs in background)
        sendNeedAssistanceProactiveMessage();
        // SOS Requests tab reads allUserAssistanceData, which is not updated by create.
        polling.refreshAssistanceData({ silent: true }).catch((error) => {
          console.warn("❌ Failed to refresh SOS requests after create:", error);
        });
      } else {
        console.error("❌ Invalid response from requestAssistance API:", res);
        setNotificationTextLocal(
          "Failed to send assistance request. Please try again.",
        );
        //  setShowNotificationLocal(true);
        setShowNSSpinner(false);
        setShowInstantNeedAssistanceMessage(false);
        // Show error card in assistance grid
        setShowAssistanceRequestError(true);
      }
    };

    const handleCreateError = (error: any) => {
      clearTimeout(spinnerTimeoutId);
      console.error("❌ Error calling requestAssistance API:", {
        error,
        message: error?.message,
        response: error?.response,
        url,
        useFastPath,
      });
      setNotificationTextLocal(
        "Failed to send assistance request. Please try again.",
      );
      //setShowNotificationLocal(true);
      setShowNSSpinner(false);
      setShowInstantNeedAssistanceMessage(false);
      // Show error card in assistance grid
      setShowAssistanceRequestError(true);
      showError(error, "Error", "Error sending assistance request");
    };

    if (useFastPath && sosIncDataRef.current) {
      // POST with nested adminlist — same contract as desktop socket fast path
      axios
        .post(
          url,
          { adminlist: sosIncDataRef.current },
          { headers: { "Content-Type": "application/json" } },
        )
        .then(handleCreateSuccess)
        .catch(handleCreateError);
    } else {
      // Fallback: GET triggers server-side getAdminsOrEmergencyContacts
      axios.get(url).then(handleCreateSuccess).catch(handleCreateError);
    }

    setBtnVariant("info");
    setActiveNav("needAssistance");
    console.log("✅ SOS flow completed, navigation set to needAssistance");
  }, [
    state.isAdminUser,
    state.adminList,
    state.userTeamData,
    state.botUserInfo,
    emergencyContacts.emergencyContacts,
    setNeedAssistance,
    setActiveNav,
    teamId,
    userId,
    sendNeedAssistanceProactiveMessage,
    polling,
    setAssistanceData,
  ]);

  // Handle create incident click
  const onBtnCreateIncidentClick = useCallback(
    (
      showModal: boolean,
      isCopyInc: boolean = false,
      incId: number = -1,
      incTypeId: number = 1,
      draftIncident: boolean = false,
      isSaveAsTemplate: boolean = false,
      suppressModal: boolean = false,
    ) => {
      if (showModal && isSubscriptionOrTrialExpired) {
        return;
      }

      // Set refs for incident creation/edit
      isCopyIncRef.current = isCopyInc;
      isDraftIncidentRef.current = draftIncident;
      incIdRef.current = incId;
      copyIncTypeIdRef.current = incTypeId;

      // Open the modal
      if (showModal) {
        if (!suppressModal) {
          setHideNewCreateIncidentForm(true);
        }
        setShowCreateIncident(true);
      } else {
        setHideNewCreateIncidentForm(false);
        setShowCreateIncident(false);
      }
    },
    [setHideNewCreateIncidentForm, setShowCreateIncident, isSubscriptionOrTrialExpired],
  );

  const handleGoToSafetyCheckDashboard = useCallback(() => {
    const highlightedIncident =
      state.highlightedIncidentId ??
      (nonTemplateIncidents.length > 0
        ? Number(nonTemplateIncidents[0].incId)
        : null);

    if (highlightedIncident != null) {
      setHighlightedIncidentId(highlightedIncident);
    }
    handleCompleteSafetyCheckOnboarding();
    setNeedAssistance(false);
    setDefaultIncTab("liveIncident");
    setActiveNav("dashboard");
  }, [
    state.highlightedIncidentId,
    nonTemplateIncidents,
    setHighlightedIncidentId,
    handleCompleteSafetyCheckOnboarding,
    setNeedAssistance,
    setDefaultIncTab,
    setActiveNav,
  ]);

  const handleSendFirstSafetyCheck = useCallback(
    (title: string) => {
      const recipientAadId =
        userId || state.botUserInfo?.user_aadobject_id || "";
      setCreateIncidentIntent({
        incMsgType: "Safety Check",
        autoSend: true,
        suppressModal: true,
        prefill: {
          title: title.trim() || "Fire Drill",
          recipientIds: recipientAadId ? [recipientAadId] : [],
        },
      });
      // Mount Create Incident flow without opening the header dialog.
      onBtnCreateIncidentClick(true, false, -1, 1, false, false, true);
    },
    [
      onBtnCreateIncidentClick,
      setCreateIncidentIntent,
      userId,
      state.botUserInfo?.user_aadobject_id,
    ],
  );

  // Handle dashboard view change
  const handleDashboardView = useCallback(
    (viewToActivate: string) => {
      if (viewToActivate === "dashboard") {
        // Leaving SOS: clear stale SOS request state so it can't flash on next entry
        setCurrentAssistanceData(null);
        setShowNeedAssistanceComment(false);
        setShowNSSpinner(false);
        setShowInstantNeedAssistanceMessage(false);
        setNeedAssistance(false);
        polling.refreshAssistanceData({ silent: true }).catch((error) => {
          console.warn("❌ Failed to refresh SOS requests:", error);
        });
      } else if (viewToActivate === "needAssistance") {
        setCurrentAssistanceData(null);
        setShowNeedAssistanceComment(false);
        setShowNSSpinner(false);
        setShowInstantNeedAssistanceMessage(false);
        setNeedAssistance(true);
      }
      setActiveNav(viewToActivate);
    },
    [setNeedAssistance, setActiveNav, polling],
  );

  // Handle view SOS Requests for non-admin users
  const handleViewSOSRequests = useCallback(() => {
    setNeedAssistance(false);
    setDefaultIncTab("assistancelist");
    setActiveNav("dashboard");
     setCurrentAssistanceData(null);
        setShowNeedAssistanceComment(false);
        setShowNSSpinner(false);
        setShowInstantNeedAssistanceMessage(false);
    // Refresh assistance data immediately when navigating to SOS Requests grid
    polling.refreshAssistanceData().catch((error) => {
      console.warn("❌ Failed to refresh assistance data:", error);
    });
  }, [setNeedAssistance, setDefaultIncTab, setActiveNav, polling]);

  // Update user response (dialogContext optional: { incTitle, createdByObject, notRespondedCount })
  const updateUserResponse = useCallback(
    (
      userResponse: any,
      cardType: string,
      teamId: string,
      incType: string,
      incId: any,
      dialogContext?: {
        incTitle?: string;
        startDate?: string;
        createdByObject?: any;
        notRespondedCount?: number;
        isOccurrenceReadOnly?: boolean;
      },
    ) => {
      const ctlLblPopUpHeader = document.getElementById("lblPopUpHeader");
      if (ctlLblPopUpHeader != null) {
        ctlLblPopUpHeader.innerHTML = cardType;
      }
      setUserResponseObj({
        userResponse,
        teamId,
        cardType,
        incType,
        incId,
        isOccurrenceReadOnly: !!dialogContext?.isOccurrenceReadOnly,
        ...(dialogContext && {
          incTitle: dialogContext.incTitle,
          startDate: dialogContext.startDate,
          createdByObject: dialogContext.createdByObject,
          notRespondedCount: dialogContext.notRespondedCount,
        }),
      });
      setUserResponseObjOriginalState({
        userResponse,
        teamId,
        cardType,
        incType,
      });
    },
    [],
  );

  // Handle user response card click
  const onUserResponseCardClick = useCallback(() => {
    setShowUserResponsePopup(true);
  }, [setShowUserResponsePopup]);

  // Hide notification
  const hideNotification = useCallback(() => {
    setShowNotificationLocal(false);
  }, []);

  // Open deep link
  const openDeepLink = useCallback(
    async (
      contactType: string,
      teamId: string,
      teamUserId: string | string[],
    ) => {
      try {
        const serviceUrl = state.botUserInfo?.companyData?.serviceUrl;
        if (!teamId || !serviceUrl) {
          console.error("Missing required parameters:", { teamId, serviceUrl });
          return;
        }

        const ids = Array.isArray(teamUserId) ? teamUserId : [teamUserId];
        const upns = ids
          .map((id) => MembersData.current.find((m) => m.value === id)?.email)
          .filter(Boolean) as string[];
        if (!upns.length) {
          console.error("Failed to get user principal names for:", ids);
          return;
        }

        const userPrincipleName = upns.join(",");
        const isVideo: boolean = contactType === "video";
        const callType = isVideo ? "call" : contactType;

        const link: string = encodeURI(
          `https://teams.microsoft.com/l/${callType}/0/0?users=${userPrincipleName}${
            isVideo ? "&withVideo=true" : ""
          }&source=AreYouSafe&deeplinkId=${Date.now()}`,
        );

        if (typeof app?.openLink === "function") {
          app.openLink(link);
        } else {
          window.open(link, "_blank");
        }
      } catch (error) {
        console.error("Error opening deep link:", error);
      }
    },
    [state.botUserInfo, app],
  );

  const handleClearCacheAndReload = useCallback(() => {
    try {
      // Clear all caches
      console.log("🗑️ Clearing all caches...");
      cleanupCache(); // Clears apiCache and requestDeduplicator
      localStorageCache.clearAll(); // Clears all localStorage cache
      localStorage.removeItem("safetyBot_installedInTeam");

      console.log("✅ All caches cleared. Reloading page...");
    } catch (error) {
      console.error("Error clearing caches:", error);
    }
    // Reload the page to refresh all data
    window.location.reload();
  }, []);
  // Provide DashboardContext for backward compatibility
  const dashboardContextValue = {
    openCreateIncModel: onBtnCreateIncidentClick,
    botUserInfo: state.botUserInfo,
  };

  const clearCacheReloadButton = (
    <Tooltip
      content={t("clearCacheAndReload") || "Clear Cache and Reload"}
      relationship="label"
    >
      <Button
        variant="outline-secondary"
        size="sm"
        onClick={handleClearCacheAndReload}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "41px",
          height: "41px",
          padding: 0,
          backgroundColor: tokens.colorNeutralBackground1,
          borderColor: tokens.colorNeutralBackground1,
          minWidth: "41px",
        }}
      >
        <ArrowSync24Regular style={{ fontSize: "20px", color: tokens.colorNeutralForeground1 }} />
      </Button>
    </Tooltip>
  );

  const savedOnboardingProgress = getSafetyCheckOnboardingProgress(
    userId || "",
    teamId || "",
  );
  const safetyCheckPanelProps = {
    userName: state.botUserInfo?.user_name || "",
    userAadObjId: userId || "",
    teamId: teamId || "",
    incidentId:
      state.highlightedIncidentId ??
      (onboardingIncident?.incId != null
        ? Number(onboardingIncident.incId)
        : null) ??
      (nonTemplateIncidents.length > 0
        ? Number(nonTemplateIncidents[0].incId)
        : null) ??
      (savedOnboardingProgress?.incidentId != null
        ? Number(savedOnboardingProgress.incidentId)
        : null),
    hasCreatedIncident:
      hasActiveOnboardingIncident ||
      hasOnboardingIncidentCreated(userId || "", teamId || "") ||
      (state.showCreateIncident && !state.hideNewCreateIncidentForm),
    incidentTitle:
      onboardingIncident?.title || savedOnboardingProgress?.safetyCheckTitle,
    onClose: handleCloseSafetyCheckGetStartedPanel,
    onCreateSafetyCheck: handleSendFirstSafetyCheck,
    onGoToDashboard: handleGoToSafetyCheckDashboard,
  };

  const silentCreateIncident =
    state.showCreateIncident && !state.hideNewCreateIncidentForm;

  const silentCreateIncidentUi = silentCreateIncident ? (
    <div
      aria-hidden
      style={{
        position: "fixed",
        width: 0,
        height: 0,
        overflow: "hidden",
        opacity: 0,
        pointerEvents: "none",
      }}
    >
      <CreateIncidentUi
        showPopup
        teamId={teamId}
        userId={userId}
        finalArray={state.incidentTemplates}
        isCopy={isCopyIncRef.current}
        isSavedAsDraft={isDraftIncidentRef.current}
        incId={incIdRef.current}
        copyIncTypeId={copyIncTypeIdRef.current}
        openIncModalCallbackFn={onBtnCreateIncidentClick}
        botUserInfo={state.botUserInfo}
        incMsgType={incMsgType.current}
        incActionBtnOnclick={function (): void {
          throw new Error("Function not implemented.");
        }}
        incDataObj={undefined}
        membercount={function (): void {
          throw new Error("Function not implemented.");
        }}
      />
    </div>
  ) : null;

  // Render based on app state
  return (
    <DashboardContext.Provider value={dashboardContextValue}>
      <FluentProvider
        theme={userTheme}
        style={{ backgroundColor: tokens.colorNeutralBackground3, height: "98vh" }}
      >
        <div role="status" aria-live="polite" aria-atomic="true">
          <Toaster toasterId={toasterId} />
        </div>
        {/* "Incident created" + live send counter; outside the create form so the form can close */}
        <IncidentSentDialogHost />
        
           {!state.isInstalledInTeam ? (
          <div style={{ position: "relative" }}>
            <div
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                zIndex: 1,
              }}
            >
              {clearCacheReloadButton}
            </div>
            <PersonalScopeInstallWelcome teamsApp={app} />
          </div>
        ) : !state.hasValidLicense ? (
          <>
            {" "}
            {clearCacheReloadButton}
            <InvalidLicenseComp botUserInfoObj={state.botUserInfo} />
          </>
        ) : shouldShowOnboardingLoadingGate ? (
          <div
            style={{
              position: "relative",
              minHeight: "100vh",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: tokens.colorNeutralBackground3,
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                zIndex: 1,
              }}
            >
              {clearCacheReloadButton}
            </div>
            <Spinner size="large" label="Loading..." />
            <ErrorDialogComponent />
          </div>
        ) : shouldShowFullPageOnboarding ? (
          <div style={{ position: "relative" }}>
            <div
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                zIndex: 1002,
              }}
            >
              {clearCacheReloadButton}
            </div>
            {silentCreateIncidentUi}
            <SafetyCheckGetStartedPanel open dismissible={false} {...safetyCheckPanelProps} />
            <ErrorDialogComponent />
          </div>
        ) : (
          <Container
            className={`atsDashboardContainer${
              state.hideNewCreateIncidentForm ? " hide-when-modal-open" : ""
            }`}
            style={{
              backgroundColor: tokens.colorNeutralBackground3,
              padding: 0,
              height: "100vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* {state.botUserInfo && ( */}
            <>
              {showLicenseRequiredBanner && licenseAlert && (
                <LicenseRequiredBanner
                  visible={showLicenseRequiredBanner}
                  unlicensedCount={licenseAlert.unlicensedCount ?? 0}
                  purchasedLicenses={licenseAlert.purchasedLicenses ?? 0}
                  buyLicensesUrl={licenseAlert.buyLicensesUrl ?? ""}
                  manageLicensesUrl={licenseAlert.manageLicensesUrl ?? ""}
                  onClose={handleLicenseBannerClose}
                />
              )}
              {showTrialBanner && subscriptionBanner && (
                <TrialRemainingBanner
                  visible={showTrialBanner}
                  expiryDate={subscriptionBanner.expiryDate}
                  renewUrl={subscriptionBanner.renewUrl}
                  onClose={handleSubscriptionBannerClose}
                />
              )}
              {showRenewalBanner && subscriptionBanner && (
                <SubscriptionRenewalBanner
                  visible={showRenewalBanner}
                  expiryDate={subscriptionBanner.expiryDate}
                  renewUrl={subscriptionBanner.renewUrl}
                  onClose={handleSubscriptionBannerClose}
                />
              )}
              {showFreeLimitBanner && subscriptionBanner && (
                <FreePlanLimitBanner
                  visible={showFreeLimitBanner}
                  renewUrl={subscriptionBanner.renewUrl}
                  onClose={handleSubscriptionBannerClose}
                />
              )}
              {/* <SafetyCheckUpdatesBanner
                visible={showSafetyCheckUpdatesBanner}
                onClose={handleSafetyCheckUpdatesClose}
                onDontShowAgain={handleSafetyCheckUpdatesDontShowAgain}
              /> */}
              <DashboardHeader
                teamId={teamId}
                userId={userId}
                onNeedAssistanceClick={onNeedAssistanceClick}
                onBtnCreateIncidentClick={onBtnCreateIncidentClick}
                onBackToIncidentsClick={() => handleDashboardView("dashboard")}
                onViewSOSRequestsClick={handleViewSOSRequests}
                btnVariant={btnVariant}
                incTemplateData={state.incidentTemplates}
                botUserInfo={state.botUserInfo}
                incMsgType={incMsgType.current}
                isCopyIncRef={isCopyIncRef}
                isDraftIncidentRef={isDraftIncidentRef}
                incIdRef={incIdRef}
                copyIncTypeIdRef={copyIncTypeIdRef}
                isSafetyOfficerDataLoaded={isSafetyOfficerDataLoaded}
                showNSSpinner={showNSSpinner}
                isSubscriptionOrTrialExpired={isSubscriptionOrTrialExpired}
                openedInBrowser={props.openedInBrowser}
              />
              
            </>
            {/* )} */}

            <main
              aria-label="Dashboard content"
              style={{
                backgroundColor: tokens.colorNeutralBackground1,
                padding: "18px 24px",
                marginTop: "10px",
                marginBottom: "8px",
                borderRadius: "16px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                flex: "1 1 0%",
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                marginLeft: "10px",
                marginRight: "10px",
              }}
            >
              <DashboardContent
                app={app}
                userId={userId}
                teamId={teamId}
                TenantId={true} // This should be determined from user data
                UserTeamData={state.userTeamData}
                userName={state.botUserInfo?.user_name || ""}
                currentAssistanceData={currentAssistanceData}
                needassistancetxt={needassistancetxt}
                sosRecipientNames={sosRecipientNames}
                showNeedAssistanceComment={showNeedAssistanceComment}
                showNSSpinner={showNSSpinner}
                showInstantNeedAssistanceMessage={
                  showInstantNeedAssistanceMessage
                }
                showAssistanceRequestError={showAssistanceRequestError}
                setShowAssistanceRequestError={setShowAssistanceRequestError}
                updateUserResponse={updateUserResponse}
                onOpenGetStartedPanel={handleOpenSafetyCheckGetStartedPanel}
              />
            </main>

            <UserResponseDialog
              userResponseObj={userResponseObj}
              UserPhoneData={state.userPhoneData}
              UserTeamData={state.userTeamData}
              openDeepLink={openDeepLink}
              botUserInfo={state.botUserInfo}
              userId={userId}
              setState={(updater) => {
                if (typeof updater === "function") {
                  // This is a function updater, we need to get current state first
                  const currentIncidents = incidentData.incidents || [];
                  const newIncidents = updater(currentIncidents);
                  incidentData.updateIncidentList(newIncidents);
                } else {
                  // This is a direct value
                  incidentData.updateIncidentList(updater);
                }
              }}
            />

            <Notification
              notificationText={notificationText}
              showNotification={showNotification}
              hideNotificationFn={hideNotification}
            />
            {state.isAdminUser && (
              <SafetyCheckGetStartedPanel
                open={safetyCheckGetStartedPanelOpen}
                dismissible
                {...safetyCheckPanelProps}
              />
            )}
            <ErrorDialogComponent />
          </Container>
        )}
      </FluentProvider>
    </DashboardContext.Provider>
  );
});

DashboardNewInner.displayName = "DashboardNewInner";

// Main export with providers
export const DashboardNew: React.FC<tabInfoType> = (props) => {
  return (
    <TranslationProvider teamId={props.teamId}>
      <AppProvider>
        <UserActivityProvider teamId={props.teamId} userId={props.userId}>
          <PollingProvider teamId={props.teamId} userId={props.userId}>
            <DashboardNewInner {...props} />
          </PollingProvider>
        </UserActivityProvider>
      </AppProvider>
    </TranslationProvider>
  );
};

export default DashboardNew;
