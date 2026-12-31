import axios from "axios";
import { tabConfig } from "../tabConfig";
import type { UserActivityEvent } from "../analytics/userActivityTracker";
import {
  cachedFetch,
  requestDeduplicator,
  apiCache,
  sharedRefresh,
  rememberSharedResult,
  installSharedRefreshWriteWatcher,
} from "../utils/apiCache";
import { localStorageCache } from "../utils/localStorageCache";
import { getDateDifferenceInDays } from "../utils/dateUtils";
import { nativeNameForCulture } from "../data/languageNativeNames";
import { LICENSE_PORTAL_URL } from "./licensePortal";

// Saves (set/save/delete/... calls) make the shared background refreshes below fetch fresh data.
installSharedRefreshWriteWatcher(axios);

export const getUserTeamInfo = async (
  userAadObjId,
  forceRefresh = false,
  onFreshData?: (data: any) => void,
) => {
  try {
    // Check localStorage cache first (unless forceRefresh is true)
    if (!forceRefresh) {
      const cachedData = localStorageCache.get("userTeamData", {
        userAadObjId,
      });
      if (cachedData) {
        console.log(
          "✅ User team data loaded from localStorage cache (showing immediately)",
        );
        // Return cached data immediately for instant display
        // Don't await - fetch fresh data in background
        const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getUserTeamInfo/?userAadObjId=${userAadObjId}`;

        // Fetch fresh data in background (don't await); callers within a minute share one request
        sharedRefresh(url, () =>
          cachedFetch(url, undefined, {
            ttl: 5 * 60 * 1000,
            skipCache: true, // Always fetch fresh from DB
          }),
        )
          .then((result: any) => {
            if (result != null && Array.isArray(result) && result.length > 0) {
              // Update cache with fresh data
              localStorageCache.set("userTeamData", result, { userAadObjId });
              console.log(
                "✅ User team data updated in localStorage with fresh data from DB",
              );

              // Notify caller of fresh data if callback provided
              if (onFreshData) {
                onFreshData(result);
              }
            }
          })
          .catch((err) => {
            console.error("Error fetching fresh user team data:", err);
          });

        // Return cached data immediately
        return Promise.resolve(cachedData);
      }
    }

    // No cache available, fetch from API (normal flow)
    console.log("🔍 Fetching user team data from API (no cache available)...");
    const apiStartTime = performance.now();

    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getUserTeamInfo/?userAadObjId=${userAadObjId}`;

    // Fetch fresh data
    const result = await cachedFetch(url, undefined, {
      ttl: 5 * 60 * 1000,
      skipCache: forceRefresh,
    });

    const apiEndTime = performance.now();
    console.log(
      `📊 User team data API call completed in ${(
        apiEndTime - apiStartTime
      ).toFixed(2)}ms`,
    );

    // Always update localStorage with fresh API data if we got a result
    if (result != null && Array.isArray(result) && result.length > 0) {
      if (forceRefresh) rememberSharedResult(url, result);
      // Cache in localStorage for persistence
      localStorageCache.set("userTeamData", result, { userAadObjId });
      console.log("✅ User team data updated in localStorage");

      // Notify caller of fresh data if callback provided
      if (onFreshData) {
        onFreshData(result);
      }

      return Promise.resolve(result);
    }

    return Promise.resolve(null);
  } catch (err) {
    console.log(err);
    // On error, try to return cached data if available
    const cachedData = localStorageCache.get("userTeamData", { userAadObjId });
    if (cachedData) {
      console.log("⚠️ API error, using cached data");
      return Promise.resolve(cachedData);
    }
    return Promise.resolve(null);
  }
};

function buildGetFilterDataUrl(
  teamId: string,
  source?: "manual" | "office365" | null,
  scope?: "tenant",
): string {
  // scope "tenant" = "All teams": filter values of every user of the team's tenant
  const base = `${tabConfig.serviceUrl}/areyousafetabhandler/getFilterData/?teamId=${encodeURIComponent(
    teamId,
  )}${scope === "tenant" ? "&scope=tenant" : ""}`;
  if (source === "manual" || source === "office365") {
    return `${base}&source=${encodeURIComponent(source)}`;
  }
  return base;
}

export const getFilterData = async (
  teamId: string,
  source?: "manual" | "office365" | null,
  onFreshData?: (data: any) => void,
  scope?: "tenant",
) => {
  try {
    const url = buildGetFilterDataUrl(teamId, source, scope);

    // Check apiCache first for instant display
    const cachedData = apiCache.get(url);

    if (cachedData) {
      console.log("✅ Filter data loaded from cache (showing immediately)");
      // Return cached data immediately for instant display
      // Don't await - fetch fresh data in background

      // Fetch fresh data in background (don't await); callers within a minute share one request
      sharedRefresh(url, () =>
        cachedFetch(url, undefined, {
          ttl: 10 * 60 * 1000,
          skipCache: true, // Always fetch fresh from DB
        }),
      )
        .then((result: any) => {
          if (result != null && result.length > 0) {
            console.log("✅ Filter data updated with fresh data from DB");

            // Notify caller of fresh data if callback provided
            if (onFreshData) {
              onFreshData(result);
            }
          }
        })
        .catch((err) => {
          console.error("Error fetching fresh filter data:", err);
        });

      // Return cached data immediately
      return Promise.resolve(cachedData);
    }

    // No cache available, fetch from API (normal flow)
    console.log("🔍 Fetching filter data from API (no cache available)...");
    const result = await cachedFetch(url, undefined, { ttl: 10 * 60 * 1000 });

    if (result != null && result.length > 0) {
      // Notify caller of fresh data if callback provided
      if (onFreshData) {
        onFreshData(result);
      }
      return Promise.resolve(result);
    }

    return Promise.resolve(null);
  } catch (err) {
    console.log(err);
    return Promise.resolve(null);
  }
};

/**
 * Fetches the list of countries from the backend (CountryList) for Manage Locations.
 * Returns [{ name, code, region? }, ...]. On error or invalid response, returns [].
 */
export const getCountries = async (): Promise<
  Array<{
    name: string;
    code: string;
    level?: string;
    region?: string;
    continent?: string;
    latitude?: number;
    longitude?: number;
  }>
> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getCountries`;
    const response = await axios.get(url);
    const data = response?.data;
    console.log(data);
    if (Array.isArray(data?.data)) {
      return data.data;
    }
    if (data?.data?.countries && Array.isArray(data.data.countries)) {
      return data.data.countries;
    }
    if (data?.countries && Array.isArray(data.countries)) {
      return data.countries;
    }
    return [];
  } catch (err) {
    console.error("Error fetching countries:", err);
    return [];
  }
};

export const getTeamMembersByTeamId = async (
  teamId,
  userAadObjId,
  onFreshData?: (data: any) => void,
  scope?: "tenant",
) => {
  try {
    // scope "tenant" = "All teams": every user of the team's tenant (separate cache entry)
    const scopeParam = scope === "tenant" ? "&scope=tenant" : "";
    // Try localStorage cache (6 hours TTL configured)
    const cached = localStorageCache.get("teamMembers", {
      teamId,
      userAadObjId,
      scope,
    });
    if (cached) {
      console.log(
        "✅ Team members loaded from localStorage cache (showing immediately)",
      );
      // Return cached data immediately for instant display
      // Don't await - fetch fresh data in background
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getTeamsMembers/?teamId=${teamId}&userAadObjId=${userAadObjId}${scopeParam}`;

      // Fetch fresh data in background (don't await); callers within a minute share one request
      sharedRefresh(url, () =>
        cachedFetch(url, undefined, {
          ttl: 10 * 60 * 1000,
          skipCache: true, // Always fetch fresh from DB
        }),
      )
        .then((teamMembers: any) => {
          if (teamMembers) {
            localStorageCache.set("teamMembers", teamMembers, {
              teamId,
              userAadObjId,
              scope,
            });
            console.log(
              "✅ Team members updated in localStorage with fresh data from DB",
            );

            // Notify caller of fresh data if callback provided
            if (onFreshData) {
              onFreshData(teamMembers);
            }
          }
        })
        .catch((err) => {
          console.error("Error fetching fresh team members:", err);
        });

      // Return cached data immediately
      return Promise.resolve(cached);
    }

    // No cache available, fetch from API (normal flow)
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getTeamsMembers/?teamId=${teamId}&userAadObjId=${userAadObjId}${scopeParam}`;
    console.log("🔍 Fetching team members from API (no cache available)...");
    const apiStartTime = performance.now();

    const teamMembers = await cachedFetch(url, undefined, {
      ttl: 10 * 60 * 1000,
    });

    const apiEndTime = performance.now();
    console.log(
      `📊 Team members API call completed in ${(apiEndTime - apiStartTime).toFixed(2)}ms`,
    );
    console.log({ "getTeamMembersByTeamId data": teamMembers });

    if (teamMembers) {
      localStorageCache.set("teamMembers", teamMembers, {
        teamId,
        userAadObjId,
        scope,
      });
      console.log("✅ Team members updated in localStorage");

      // Notify caller of fresh data if callback provided
      if (onFreshData) {
        onFreshData(teamMembers);
      }
    }

    return Promise.resolve(teamMembers || null);
  } catch (err) {
    console.log(err);
    // On error, return cached data if available
    const cached = localStorageCache.get("teamMembers", {
      teamId,
      userAadObjId,
      scope,
    });
    return Promise.resolve(cached || null);
  }
};

export const getAllMembersByTenantid = async (
  Tenantid: any,
  forceRefresh = false,
  onFreshData?: (data: any) => void,
) => {
  try {
    // Check localStorage cache first (unless forceRefresh is true)
    let cachedData = null;
    if (!forceRefresh) {
      cachedData = localStorageCache.get("tenantUsers", { Tenantid });
      if (cachedData) {
        console.log(
          "✅ Tenant users loaded from localStorage cache (showing immediately)",
        );
        // Return cached data immediately for instant display
        // Don't await - fetch fresh data in background
        const url = `${tabConfig.serviceUrl}/areyousafetabhandler/GetAllMembersByTenantid/?Tenantid=${Tenantid}`;

        // Fetch fresh data in background (don't await); callers within a minute share one request
        sharedRefresh(url, () =>
          cachedFetch(url, undefined, {
            ttl: 10 * 60 * 1000,
            skipCache: true, // Always fetch fresh from DB
          }),
        )
          .then((teamMembers: any) => {
            if (teamMembers && Array.isArray(teamMembers)) {
              // Update cache with fresh data
              localStorageCache.set("tenantUsers", teamMembers, { Tenantid });
              console.log(
                "✅ Tenant users updated in localStorage with fresh data from DB",
              );

              // Notify caller of fresh data if callback provided
              if (onFreshData) {
                onFreshData(teamMembers);
              }
            }
          })
          .catch((err) => {
            console.error("Error fetching fresh tenant users:", err);
          });

        // Return cached data immediately
        return Promise.resolve(cachedData);
      }
    }

    // No cache available, fetch from API (normal flow)
    console.log("🔍 Fetching tenant users from API (no cache available)...");
    const apiStartTime = performance.now();

    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/GetAllMembersByTenantid/?Tenantid=${Tenantid}`;

    // Fetch fresh data
    const teamMembers = await cachedFetch(url, undefined, {
      ttl: 10 * 60 * 1000,
      skipCache: forceRefresh, // Skip cache if explicitly requested
    });

    const apiEndTime = performance.now();
    console.log(
      `📊 Tenant users API call completed in ${(
        apiEndTime - apiStartTime
      ).toFixed(2)}ms`,
    );

    console.log({ "getAllMembersByTenantid data": teamMembers });

    // Update localStorage with fresh API data if we got a result
    if (teamMembers && Array.isArray(teamMembers)) {
      if (forceRefresh) rememberSharedResult(url, teamMembers);
      // Cache in localStorage for persistence
      localStorageCache.set("tenantUsers", teamMembers, { Tenantid });
      console.log("✅ Tenant users updated in localStorage");

      // Notify caller of fresh data if callback provided
      if (onFreshData) {
        onFreshData(teamMembers);
      }

      return Promise.resolve(teamMembers);
    }

    return Promise.resolve(null);
  } catch (err) {
    console.log(err);
    // On error, try to return cached data if available
    const cachedData = localStorageCache.get("tenantUsers", { Tenantid });
    if (cachedData) {
      console.log("⚠️ API error, using cached data");
      return Promise.resolve(cachedData);
    }
    return Promise.resolve(null);
  }
};

export const getTeamMembersByUserAadObjectId = async (userAadObjId) => {
  let teamMembers: any = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getTeamsMembers/?userAadObjId=${userAadObjId}`;
    teamMembers = await axios.get(url);
    console.log({ "getTeamMembersByTeamId data": teamMembers?.data });
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(teamMembers?.data);
};

export const createNewIncident = async (incObj, userAadObjId) => {
  console.log({ "createNewIncident incObj": incObj });
  let result = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/createnewincident/?userAadObjId=${userAadObjId}`;
    result = await axios.post(url, incObj);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};

export const FileSave = async (filedata, userAadObjId) => {
  let result = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/FileSave/?userAadObjId=${userAadObjId}`;
    result = await axios.post(url, filedata);
  } catch (err) {
    console.log(err);
  }
  return result;
};

export const uploadAttachmentToBlob = async ({
  fileBase64,
  contentType,
  originalName,
}: {
  fileBase64: string;
  contentType: string;
  originalName: string;
}) => {
  const url = "/areyousafetabhandler/uploadAttachmentToBlob/";
  const response = await axios.post(url, {
    fileBase64,
    contentType,
    originalName,
  });
  console.log("uploadAttachmentToBlob response:", response.data);
  console.log("uploadAttachmentToBlob response.data:", response);
  return response.data;
};

export const DeleteFile = async (deletedata, userAadObjId) => {
  let result = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/DeleteFile/?userAadObjId=${userAadObjId}`;
    result = await axios.post(url, deletedata);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};

export const checkDuplicateInc = async (
  incTitle: string,
  userAadObjId: string,
  teamId: string,
) => {
  console.log("checkDuplicateInc");
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/checkduplicateInc/?incTitle=${incTitle}&userAadObjId=${userAadObjId}&teamId=${teamId}`;
    const result = await axios.get(url);
    console.log({ "checkDuplicateInc result": result });
    return Promise.resolve(result.data);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(null);
};

const getUserTimeZone = () => {
  let userTimeZone = "UTC";
  try {
    const resolved = Intl?.DateTimeFormat()?.resolvedOptions()?.timeZone;
    if (resolved && String(resolved).trim()) {
      userTimeZone = String(resolved).trim();
    }
  } catch (err) {
    console.log(err);
  }
  return userTimeZone;
};

export const sendSafetyCheckMessage = async (
  incId: string,
  teamId: string,
  createByInfo: any,
  sendSafetyCheckMsgCallbackFn: () => void,
  userAadObjId,
  resendSafetyCheck = false,
  responseOptionData,
) => {
  console.log("inside sendSafetyCheckMessage");

  let result: any = null;
  try {
    if (createByInfo) {
      createByInfo.userTimeZone = getUserTimeZone();
    }
    const url = `${
      tabConfig.serviceUrl
    }/areyousafetabhandler/sendSafetyCheckMessage/?incId=${incId}&teamId=${teamId}&userAadObjId=${userAadObjId}&resendSafetyCheck=${resendSafetyCheck}&responseOptionData=${JSON.stringify(
      responseOptionData,
    )}`;
    result = axios.post(url, createByInfo).then(() => {
      console.log("inside success");

      sendSafetyCheckMsgCallbackFn();
    });
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};
export const NewsendSafetyCheckMessage = async (
  incId: string,
  teamId: string,
  createByInfo: any,
  sendSafetyCheckMsgCallbackFn: () => void,
  userAadObjId: any,
  members: any,
  resendSafetyCheck = false,
  incdata: any = [],
  isLastBatch = true,
  isFirstBatch = false,
) => {
  console.log("inside sendSafetyCheckMessage");
  console.log("inside sendSafetyCheckMessage");
  let result: any = null;
  try {
    if (createByInfo) {
      createByInfo.userTimeZone = getUserTimeZone();
    }
    let parsedTranslatedMessages:
      | Record<string, Record<string, string>>
      | Array<{ id: string | number; text: string }> = {};
    const rawTranslated = incdata?.translatedMessages;
    if (typeof rawTranslated === "string" && rawTranslated.trim()) {
      try {
        const parsed = JSON.parse(rawTranslated);
        if (Array.isArray(parsed)) {
          parsedTranslatedMessages = parsed;
        } else if (parsed && typeof parsed === "object") {
          parsedTranslatedMessages = parsed;
        }
      } catch (err) {
        console.warn("Failed to parse translatedMessages JSON:", err);
      }
    } else if (Array.isArray(rawTranslated)) {
      parsedTranslatedMessages = rawTranslated;
    } else if (rawTranslated && typeof rawTranslated === "object") {
      parsedTranslatedMessages = rawTranslated;
    }
    var data = {
      createByInfo: createByInfo,
      members: members,
      incdata: incdata,
      translatedMessages: parsedTranslatedMessages,
    };
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/NewsendSafetyCheckMessage/?incId=${incId}&teamId=${teamId}&userAadObjId=${userAadObjId}&resendSafetyCheck=${resendSafetyCheck}&isLastBatch=${isLastBatch}&isFirstBatch=${isFirstBatch}`;
    // The API answers 202 once sending has started (delivery continues on the
    // server), so a long timeout here only covers a stuck request.
    result = axios
      .post(url, JSON.stringify(data), {
        headers: {
          "Content-Type": "application/json",
        },
        timeout: 120000,
      })
      .then(() => {
        console.log("inside success");

        sendSafetyCheckMsgCallbackFn();
      })
      .catch((err) => {
        console.log("NewsendSafetyCheckMessage failed", err);
        sendSafetyCheckMsgCallbackFn();
      });
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};
export const getSuperUsersByTeamId = async (teamId: string) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSuperUsersByTeamId/?teamid=${teamId}`;
    const result = await axios.get(url);
    return Promise.resolve(result.data);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(null);
};

export const saveUserSetting = async (
  teamId,
  superUsers,
  userAadObjId,
  selectedTeams,
  EnableSafetycheckForVisitors,
  SafetycheckForVisitorsQuestion1,
  SafetycheckForVisitorsQuestion2,
  SafetycheckForVisitorsQuestion3,
  emergencyContactsStr,
  iscreateIncidentUser,
  EnableSOSFollowUps,
  SOSFollowUpCount,
  SOSFollowUpInterval,
  NotifyInitiatorIfNoResponse,
  SOSInitiatorMessage,
  SOSFollowUpCountSection2,
  SOSFollowUpIntervalSection2,
  NotifyAllRespondersIfNoResponse,
  SOSAllRespondersMessage,
  enableSOSFollowUpsSection2,
  integrationPanelDraft,
  AllowUsersToSendSosRequest,
) => {
  let result = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveUserSetting`;
    result = await axios.post(url, {
      teamId,
      superUsers,
      userAadObjId,
      selectedTeams,
      EnableSafetycheckForVisitors,
      SafetycheckForVisitorsQuestion1,
      SafetycheckForVisitorsQuestion2,
      SafetycheckForVisitorsQuestion3,
      emergencyContactsStr,
      iscreateIncidentUser,
      EnableSOSFollowUps,
      SOSFollowUpCount,
      SOSFollowUpInterval,
      NotifyInitiatorIfNoResponse,
      SOSInitiatorMessage,
      SOSFollowUpCountSection2,
      SOSFollowUpIntervalSection2,
      NotifyAllRespondersIfNoResponse,
      SOSAllRespondersMessage,
      enableSOSFollowUpsSection2,
      integrationPanelDraft,
      AllowUsersToSendSosRequest,
    });
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};

export const getUserConsentStats = async (tenantId: string) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getUserConsentStats/?tenantId=${encodeURIComponent(
      tenantId,
    )}`;
    const result = await axios.get(url);
    const stats = result?.data || null;
    if (stats) {
      console.log(
        "[User Consent] phone-eligible user counts (SMS/WhatsApp/Voice = O365 or spreadsheet phones)",
        {
          tenantId,
          sms: stats.sms?.total,
          whatsapp: stats.whatsapp?.total,
          voice: stats.voice?.total,
          email: stats.email?.total,
          full: stats,
        },
      );
    } else {
      console.log("[User Consent] getUserConsentStats returned empty", {
        tenantId,
      });
    }
    return Promise.resolve(stats);
  } catch (err) {
    console.log("[User Consent] getUserConsentStats failed", err);
  }
  return Promise.resolve(null);
};

export type ConsentUserListStatus = "consented" | "not_consented";

export type ConsentUserListItem = {
  userId: string;
  userName: string;
  email?: string;
  status: ConsentUserListStatus;
};

export type ConsentUserListResult = {
  users: ConsentUserListItem[];
  total: number;
  page: number;
  pageSize: number;
  optedIn: number;
  totalUsers: number;
};

export const getUserConsentList = async (params: {
  tenantId: string;
  channel: string;
  search?: string;
  statuses?: ConsentUserListStatus[];
  page?: number;
  pageSize?: number;
  sortBy?: "name" | "status";
  sortDir?: "asc" | "desc";
}): Promise<ConsentUserListResult | null> => {
  try {
    const q = new URLSearchParams();
    q.set("tenantId", params.tenantId);
    q.set("channel", params.channel);
    if (params.search) q.set("search", params.search);
    if (params.statuses?.length) q.set("statuses", params.statuses.join(","));
    if (params.page != null) q.set("page", String(params.page));
    if (params.pageSize != null) q.set("pageSize", String(params.pageSize));
    if (params.sortBy) q.set("sortBy", params.sortBy);
    if (params.sortDir) q.set("sortDir", params.sortDir);
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getUserConsentList/?${q.toString()}`;
    const result = await axios.get(url);
    return Promise.resolve(result?.data || null);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(null);
};

export type ConsentRecipientPayload = {
  userId: string;
  userName?: string;
  teamsUserId?: string;
  conversationId?: string | null;
};

export type ConsentRecipientChannel = "sms" | "whatsapp" | "voice" | "email";

export type ConsentRecipient = {
  userId: string;
  userName: string;
  team: string;
  email: string;
  phoneLast4: string | null;
  hasLicense: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  consentDates: Record<ConsentRecipientChannel, string | null>;
  requestedChannels: string[];
  /** Latest consent request per channel. Absent on older API versions. */
  requestedDates?: Partial<Record<ConsentRecipientChannel, string | null>>;
};

export type ConsentRecipientsResult = {
  users: ConsentRecipient[];
};

export const getUserConsentRecipients = async (
  tenantId: string,
): Promise<ConsentRecipientsResult | null> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getUserConsentRecipients/?tenantId=${encodeURIComponent(
      tenantId,
    )}`;
    const result = await axios.get(url);
    return Promise.resolve(result?.data || null);
  } catch (err) {
    console.log("[User Consent] getUserConsentRecipients failed", err);
  }
  return Promise.resolve(null);
};

export const sendUserConsentRequest = async (payload: {
  teamId: string;
  tenantId?: string;
  channels: string[];
  message?: string;
  userAadObjId?: string;
  userIds?: string[];
  /** When present, server skips getUserConversationDetails / getUsersNeedingConsent. */
  users?: ConsentRecipientPayload[];
  /** Teams Bot Framework serviceUrl — required from UI. */
  serviceUrl?: string | null;
  /** Existing INTEGRATION_CONFIGURE from getUserTeamInfo — skips SELECT on Send. */
  integrationConfigure?: string | object | null;
}) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/sendUserConsentRequest`;
    // Sending to many users can take several minutes; wait for all cards.
    const result = await axios.post(url, payload, { timeout: 10 * 60 * 1000 });
    return Promise.resolve(result?.data || null);
  } catch (err) {
    console.log(err);
    return Promise.resolve(
      (err as any)?.response?.data || { error: "Error sending consent request" },
    );
  }
};

export const deleteIncident = async (incId, userAadObjId) => {
  let result = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/deleteIncident/?incid=${incId}&userAadObjId=${userAadObjId}`;
    result = await axios.delete(url);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};

export const deleteOccurrence = async (
  incId: number,
  runAt: string,
  userAadObjId: string,
) => {
  try {
    const runAtParam =
      runAt instanceof Date ? runAt.toISOString() : String(runAt);
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/deleteOccurrence/?incId=${incId}&runAt=${encodeURIComponent(runAtParam)}&userAadObjId=${userAadObjId}`;
    const result = await axios.delete(url);
    return Promise.resolve(result?.data || null);
  } catch (err) {
    console.log(err);
    throw err;
  }
};

export const updateIncStatus = async (incId, incStatus, userAadObjId) => {
  let result = null;
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/updateincstatus/?incid=${incId}&incstatus=${incStatus}&userAadObjId=${userAadObjId}`;
    result = await axios.put(url);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(result);
};

export const getIncDataToCopyInc = async (
  incId: number,
  userAadObjId: string,
) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getIncDataToCopyInc/?incid=${incId}&userAadObjId=${userAadObjId}`;
    const result = await axios.get(url);
    return Promise.resolve(result.data);
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(null);
};

const getDateDifferenceInDays = (dateToCompared) =>
  Math.round(
    Math.abs(dateToCompared - new Date().getTime()) / (24 * 60 * 60 * 1000),
  );

const getDateDifferenceInMinutes = (dateToCompared) => {
  const startTime = new Date();
  const endTime = dateToCompared;
  const difference = startTime.getTime() - endTime.getTime();
  return Math.round(difference / 60000);
};

/**
 * Parse ManageColums setting from getUserPermission response.
 * Returns array of column IDs (e.g. ["username","city","resend","chat"]) or null.
 */

export const getUserPermission = async (
  teamId: string,
  userId: string,
  callBackFn: (resp: any) => void,
) => {
  try {
    // Check localStorage cache first using new cache system
    const cachedData = localStorageCache.get("userPermissions", {
      userId,
      teamId,
    });
    const makeApiCall = async () => {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getUserPermission/?teamId=${teamId}&userId=${userId}`;
      // Dashboard and Settings both ask on load: callers within a minute share one request
      return sharedRefresh(url, () => new Promise((resolve, reject) => {
        axios
          .get(url)
          .then((result) => {
            console.log(result);
            let userPermissionData = result?.data;
            resolve(userPermissionData);
          })
          .catch((err) => {
            reject(err);
          });
      }));
    };

    if (cachedData) {
      console.log(
        "✅ User permissions loaded from localStorage cache (showing immediately)",
      );
      // Call callback with cached data immediately for instant display
      callBackFn(cachedData);

      // Return cached data immediately, fetch fresh in background
      makeApiCall()
        .then((userPermissionData: any) => {
          // Update cache with fresh data
          localStorageCache.set("userPermissions", userPermissionData, {
            userId,
            teamId,
          });
          localStorage.setItem(
            "userPermision",
            JSON.stringify({ ...userPermissionData, timestamp: new Date() }),
          );
          console.log("✅ User permissions updated with fresh data from DB");

          // Call callback again with fresh data to update UI
          callBackFn(userPermissionData);
        })
        .catch((err) => {
          console.error("Error fetching fresh user permissions:", err);
        });

      return Promise.resolve(cachedData);
    }

    // No cache available, fetch from API (normal flow)
    console.log(
      "🔍 Fetching user permissions from API (no cache available)...",
    );
    const apiStartTime = performance.now();

    // Fallback to legacy localStorage check
    try {
      let userPermissionDataChacheData: any =
        localStorage.getItem("userPermision");

      if (
        userPermissionDataChacheData != null &&
        typeof userPermissionDataChacheData === "string"
      ) {
        userPermissionDataChacheData = JSON.parse(userPermissionDataChacheData);

        const oldtimestamp = userPermissionDataChacheData?.timestamp;
        if (
          oldtimestamp != null &&
          getDateDifferenceInDays(new Date(oldtimestamp)) <= 2
        ) {
          makeApiCall()
            .then((resp: any) => {
              const { timestamp: tsOld, ...chacheDataOld } =
                userPermissionDataChacheData;
              if (JSON.stringify(chacheDataOld) != JSON.stringify(resp)) {
                resp["timestamp"] = new Date();
                localStorageCache.set("userPermissions", resp, {
                  userId,
                  teamId,
                });
                localStorage.setItem("userPermision", JSON.stringify(resp));
                callBackFn(resp);
              }
            })
            .catch((err) => {});
          return Promise.resolve(userPermissionDataChacheData);
        }
      }
    } catch (err) {
      console.log(err);
    }

    const userPermissionData = await makeApiCall();
    const apiEndTime = performance.now();
    console.log(
      `📊 User permissions API call completed in ${(
        apiEndTime - apiStartTime
      ).toFixed(2)}ms`,
    );

    if (userPermissionData != null) {
      userPermissionData["timestamp"] = new Date();
      // Cache in both new system and legacy
      localStorageCache.set("userPermissions", userPermissionData, {
        userId,
        teamId,
      });
      localStorage.setItem("userPermision", JSON.stringify(userPermissionData));
      callBackFn(userPermissionData);
      return Promise.resolve(userPermissionData);
    }
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(null);
};

export const getTemplateList = async (userId: string) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getTemplateList/?&userId=${userId}`;
    const result = await axios.get(url);
    if (result?.data != null) {
      return result.data;
    }
    return [];
  } catch (err) {
    console.log(err);
  }
  return Promise.resolve(null);
};
export const getuserphonedata = async (
  userId: string,
  teamid: any,
  forceRefresh = false,
  onFreshData?: (data: any) => void,
) => {
  try {
    // Check localStorage cache first (unless forceRefresh is true)
    if (!forceRefresh) {
      const cachedData = localStorageCache.get("userPhoneData", {
        userId,
        teamid,
      });
      if (cachedData) {
        console.log(
          "✅ User phone data loaded from localStorage cache (showing immediately)",
        );
        // Return cached data immediately for instant display
        // Don't await - fetch fresh data in background
        const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getuserphonedata/?&userId=${userId}&teamid=${teamid}`;

        // Fetch fresh data in background (don't await)
        axios
          .get(url)
          .then((result) => {
            if (result?.data != null) {
              // Update cache with fresh data
              localStorageCache.set("userPhoneData", result.data, {
                userId,
                teamid,
              });
              console.log(
                "✅ User phone data updated in localStorage with fresh data from DB",
              );

              // Notify caller of fresh data if callback provided
              if (onFreshData) {
                onFreshData(result.data);
              }
            }
          })
          .catch((err) => {
            console.error("Error fetching fresh user phone data:", err);
          });

        // Return cached data immediately
        return Promise.resolve(cachedData);
      }
    }

    // No cache available, fetch from API (normal flow)
    console.log("🔍 Fetching user phone data from API (no cache available)...");
    const apiStartTime = performance.now();

    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getuserphonedata/?&userId=${userId}&teamid=${teamid}`;
    const result = await axios.get(url);

    const apiEndTime = performance.now();
    console.log(
      `📊 User phone data API call completed in ${(
        apiEndTime - apiStartTime
      ).toFixed(2)}ms`,
    );

    // Always update localStorage with fresh API data if we got a result
    if (result?.data != null) {
      // Cache in localStorage for persistence
      localStorageCache.set("userPhoneData", result.data, { userId, teamid });
      console.log("✅ User phone data updated in localStorage");

      // Notify caller of fresh data if callback provided
      if (onFreshData) {
        onFreshData(result.data);
      }

      return result.data;
    }

    return [];
  } catch (err) {
    console.log(err);
    // On error, try to return cached data if available
    const cachedData = localStorageCache.get("userPhoneData", {
      userId,
      teamid,
    });
    if (cachedData) {
      console.log("⚠️ API error, using cached data");
      return Promise.resolve(cachedData);
    }
  }
  return Promise.resolve(null);
};
export const getIncListData = async (
  teamId: string,
  userId: string,
  getFromChache: boolean,
) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllIncData/?teamId=${teamId}&userId=${userId}`;

    // Use cached fetch with 30 second TTL for incident data
    const result = await cachedFetch(url, undefined, {
      ttl: 30 * 1000, // 30 seconds
      skipCache: !getFromChache,
    });

    if (result && result.respData) {
      return Promise.resolve(result);
    }

    return Promise.resolve(null);
  } catch (err) {
    console.log(err);
    return Promise.resolve(null);
  }
};

export const getRecurringOccurrences = async (
  incId: number,
  userId: string,
  month?: number | null,
  year?: number | null,
) => {
  try {
    let url = `${tabConfig.serviceUrl}/areyousafetabhandler/getRecurringOccurrences/?incId=${incId}&userId=${userId}`;
    if (month != null) url += `&month=${month}`;
    if (year != null) url += `&year=${year}`;
    const result = await axios.get(url);
    return result?.data ?? { lastRunAt: null, occurrences: [] };
  } catch (err) {
    console.log(err);
    return { lastRunAt: null, occurrences: [] };
  }
};

export const getRecurringOccurrencesBatch = async (
  incIds: number[],
  userId: string,
  month?: number | null,
  year?: number | null,
) => {
  try {
    const ids = (incIds || [])
      .map((id) => Number(id))
      .filter((id) => Number.isFinite(id) && id > 0);
    if (ids.length === 0) return {};
    let url = `${tabConfig.serviceUrl}/areyousafetabhandler/getRecurringOccurrencesBatch/?incIds=${ids.join(",")}&userId=${userId}`;
    if (month != null) url += `&month=${month}`;
    if (year != null) url += `&year=${year}`;
    const result = await axios.get(url);
    return result?.data ?? {};
  } catch (err) {
    console.log(err);
    return {};
  }
};

export const getIncOccurrenceData = async (
  incId: number,
  runAt: string,
  userId: string,
) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getIncOccurrenceData/?incId=${incId}&runAt=${encodeURIComponent(
      runAt,
    )}&userId=${userId}`;
    const result = await axios.get(url);
    return result?.data ?? null;
  } catch (err) {
    console.log(err);
    return null;
  }
};

export const getSafetyCheckProgress = async (
  incId: number,
  incType: string,
  teamId: string,
  userAadObjId: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSafetyCheckProgress/?incid=${incId}&incType=${incType}&teamId=${teamId}&userAadObjId=${userAadObjId}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const trackSafetyCheckResponse = async (params: {
  incId: number;
  teamId?: string | null;
  userAadObjId: string;
  responseOption: "I am safe" | "I need assistance" | string;
  comment?: string;
}) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/trackSafetyCheckResponse/`;
    const payload = {
      ...params,
      serviceUrl: tabConfig.serviceUrl,
    };
    const response = await axios.post(url, payload);
    return response.data ?? { success: true };
  } catch (error: any) {
    const errMsg =
      error?.response?.data?.error || error?.message || "Failed to track response";
    return { success: false, error: errMsg };
  }
};

/** Saves an optional comment only (does not re-submit safe / need assistance). */
export const submitSafetyCheckComment = async (params: {
  incId: number;
  userAadObjId: string;
  comment: string;
}) => {
  try {
    const url = `${tabConfig.serviceUrl}/smscomment`;
    const response = await axios.post(url, {
      userId: params.userAadObjId,
      eventId: String(params.incId),
      comments: params.comment,
      isfrom: "Mobile",
    });
    return response.data ?? { success: true };
  } catch (error: any) {
    const errMsg =
      error?.response?.data?.error ||
      error?.message ||
      "Failed to submit comment";
    return { success: false, error: errMsg };
  }
};

export const getNAReapSelectedTeams = async (
  teamId: string,
  userAadObjId: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getNAReapSelectedTeams/?teamId=${teamId}&userAadObjId=${userAadObjId}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getEmergencyContacts = async (teamId: string) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getEmergencyContacts/?teamId=${teamId}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getenablecheck = async (teamId: string, userAadObjId: string) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getEnableSafetyCheck/?teamId=${teamId}&userAadObjId=${userAadObjId}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getSendSMSDetails = async (
  teamId: string,
  userAadObjId: string,
  phoneNumberField: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSendSMS/?teamId=${teamId}&userAadObjId=${userAadObjId}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const saveFilterChecked = async (teamId, filterEnabled) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveFilterChecked/?teamId=${teamId}&filterEnabled=${filterEnabled}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setSendSMS = async (teamId, sendSMS, phoneField) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setSendSMS/?teamId=${teamId}&sendSMS=${sendSMS}&phoneField=${phoneField}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setfields = async (tenantId, sendSMS, phoneField,userAadObjId) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setfields/?tenantId=${tenantId}&sendSMS=${sendSMS}&phoneField=${phoneField}&userAadObjId=${userAadObjId}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setSendEmail = async (teamId, sendEmail) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setSendEmail/?teamId=${teamId}&setSendEmail=${sendEmail}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const updateLastAccessDateTime = async (teamId, userAadObjId) => {
  const params = new URLSearchParams();
  if (teamId) {
    params.set("teamId", String(teamId));
  }
  if (userAadObjId) {
    params.set("userAadObjId", String(userAadObjId));
  }
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/updateLastAccessDateTime/?${params.toString()}`;
  const result = await axios.post(url);
  return result.data;
};
export const SavesmsInfoDisplay = async (teamId, displayoption) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/SavesmsInfoDisplay/?teamId=${teamId}&Smsdisplayoption=${displayoption}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const deleteSOSResponder = async (teamId, country, city, department) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/deleteSOSResponder/?teamId=${teamId}&country=${country}&city=${city}&department=${department}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const saveSOSResponder = async (teamId, rows) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${
        tabConfig.serviceUrl
      }/areyousafetabhandler/saveSOSResponder/?teamId=${teamId}&rowsToSave=${JSON.stringify(
        rows,
      )}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

/** SOS responder rules per team (BOTAPI getSosTeamRules / saveSosTeamRule / deleteSosTeamRule). */
export type SosTeamRulesData = {
  available: boolean;
  teams: { teamId: string; teamName: string; memberIds: string[] }[];
  rules: {
    ruleId: number;
    teamId: string;
    teamName: string | null;
    isInstalled: boolean;
    updatedOn?: string;
    responders: { id: string; name: string | null; email: string | null }[];
  }[];
};
export const getSosTeamRules = async (teamId: string, userId: string): Promise<SosTeamRulesData> => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSosTeamRules?teamId=${encodeURIComponent(teamId || "")}&userId=${encodeURIComponent(userId || "")}`;
  const result = await axios.get(url);
  const d = result.data || {};
  return { available: !!d.available, teams: d.teams || [], rules: d.rules || [] };
};
export const saveSosTeamRule = async (teamId: string, userId: string, ruleTeamId: string, responders: string[]) => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveSosTeamRule`;
  const result = await axios.post(url, { teamId: teamId || "", userId, ruleTeamId, responders });
  return result.data;
};
export const deleteSosTeamRule = async (teamId: string, userId: string, ruleTeamId: string) => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/deleteSosTeamRule`;
  const result = await axios.post(url, { teamId: teamId || "", userId, ruleTeamId });
  return result.data;
};

export const saveSafetyCheckFilter = async (body: {
  id?: number;
  tenantId: string;
  filterName: string;
  filterJson: string;
  createdByUserId?: string;
  updatedByUserId?: string;
  userAadObjId?: string;
}): Promise<{ success: boolean; id?: number; error?: string }> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveSafetyCheckFilter`;
    const response = await axios.post(url, body);
    return response?.data ?? { success: true, id: response?.data?.id };
  } catch (err: any) {
    const error =
      err.response?.data?.error || err.message || "Error saving filter";
    return { success: false, error };
  }
};

export const getSavedSafetyCheckFilters = async (
  tenantId: string,
): Promise<any[]> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSavedSafetyCheckFilters?tenantId=${encodeURIComponent(tenantId)}`;
    const response = await axios.get(url);
    const rows = response?.data;
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    console.error("Error fetching saved safety check filters:", err);
    return [];
  }
};

export const deleteSavedSafetyCheckFilter = async (
  id: string | number,
): Promise<{ success: boolean; error?: string }> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/deleteSavedSafetyCheckFilter?id=${encodeURIComponent(String(id))}`;
    const response = await axios.delete(url);
    return response?.data ?? { success: true };
  } catch (err: any) {
    const error =
      err.response?.data?.error || err.message || "Error deleting filter";
    return { success: false, error };
  }
};

export const setSendWhatsapp = async (teamId, send, phoneField) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setSendWhatsapp/?teamId=${teamId}&sendWhatsapp=${send}&phoneField=${phoneField}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
/**
 * Transforms raw backend subscription data to the UI format.
 * Backend shape: UserLimit, LICENSED_USERS, ExpiryDate, BILLING_USAGE_DETAILS (JSON string)
 * BILLING_USAGE_DETAILS.SMS: { totalSegment, usedSegment } - totalSegment 0 = No SMS Pack
 */
function transformSubscriptionResponse(raw) {
  if (!raw || typeof raw !== "object") return null;

  const formatDate = (val) => {
    if (val == null) return "—";
    const d = new Date(val);
    if (isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  let sms = null;
  let whatsapp = null;
  let voicecall = null;
  const billingDetails = raw.BILLING_USAGE_DETAILS;

  console.log({ billingDetails })
  if (billingDetails) {
    try {
      const details =
        typeof billingDetails === "string"
          ? JSON.parse(billingDetails)
          : billingDetails;
      const smsData = details?.SMS;
      if (smsData && smsData.totalSegment > 0) {
        const ms = smsData.usedMessages ?? smsData.messagesSent;
        sms = {
          segmentsUsed: Number(smsData.usedSegment) || 0,
          segmentsTotal: Number(smsData.totalSegment) || 0,
          messagesSent: ms != null ? Number(ms) : undefined,
          expiryDate: formatDate(raw.SmsExpiryDate ?? raw.ExpiryDate),
        };
      }

       const whatsappData = details?.WHATSAPP;
      if (whatsappData && whatsappData.totalMessages > 0) {
        const ms = whatsappData.usedMessages ?? whatsappData.messagesSent;
        whatsapp = {
          segmentsUsed: Number(whatsappData.totalMessages) || 0,
          segmentsTotal: Number(whatsappData.totalSegment) || 0,
          messagesSent: ms != null ? Number(ms) : undefined,
          expiryDate: formatDate(raw.SmsExpiryDate ?? raw.ExpiryDate),
        };
      }

      const voicecallData = details?.VOICE_CALL;
      if (voicecallData && voicecallData.totalBalance > 0) {
        const ms = voicecallData.usedMessages ?? voicecallData.messagesSent;
        voicecall = {
          segmentsUsed: Number(voicecallData.usedSegment) || 0,
          segmentsTotal: Number(voicecallData.totalBalance) || 0,
          messagesSent: ms != null ? Number(ms) : undefined,
          expiryDate: formatDate(raw.SmsExpiryDate ?? raw.ExpiryDate),
        };
      }
    } catch (e) {
      /* ignore parse errors */
    }
  }

  const licenses = {
    used: Number(raw.LICENSED_USERS) || 0,
    total: Number(raw.UserLimit) || 0,
    expiryDate: formatDate(raw.ExpiryDate),
  };

  return { licenses, sms, whatsapp, voicecall };
}

/** Check if object is already in our UI format (skip transform) */
function isTransformedFormat(obj) {
  return (
    obj?.licenses &&
    typeof obj.licenses.used === "number" &&
    typeof obj.licenses.total === "number"
  );
}

export const getSubscription = async (teamId, userId) => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSubscription/?teamId=${encodeURIComponent(teamId)}&userId=${encodeURIComponent(userId)}`;
    const res:any = await axios.get(url);
    const raw = Array.isArray(res.data) ? res.data.subscriptionData[0] : res.data.subscriptionData[0];
    if (isTransformedFormat(raw)) return raw;
    return transformSubscriptionResponse(raw) || raw;
  } catch (err) {
    const isNotFound =
      err?.response?.status === 404 || err?.response?.status === 204;
    // Fallback: try getUserTeamInfo when API missing or fails - subscription data may be in team records
    try {
      const userTeamData = await getUserTeamInfo(userId, true);
      const teams = Array.isArray(userTeamData) ? userTeamData[0] : userTeamData;
      const teamList = Array.isArray(teams) ? teams : [teams];
      const team = teamList?.find(
        (t) => t && (t.teamId === teamId || t.channelId === teamId)
      );
      if (team) return transformSubscriptionResponse(team);
    } catch (fallbackErr) {
      console.warn("Subscription fallback from userTeamInfo failed:", fallbackErr);
    }
    if (isNotFound) return null;
    throw err;
  }
};

export const setavailableforapp = async (teamId, tenantId, availablefor,userAadObjId) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setavailableforapp/?teamId=${teamId}&tenantId=${tenantId}&availablefor=${availablefor}&userAadObjId=${userAadObjId}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setSOSNotification = async (teamId, SosNotificationFor) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setSOSNotification/?teamId=${teamId}&SosNotificationFor=${SosNotificationFor}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setFollowUpIncidentNotification = async (
  teamId: string,
  channels: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setFollowUpIncidentNotification/?teamId=${teamId}&FollowUpIncidentNotificationFor=${channels}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setIncidentMessagesNotification = async (
  teamId: string,
  channels: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setIncidentMessagesNotification/?teamId=${teamId}&IncidentMessagesNotificationFor=${channels}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};
export const setSuperAdmin = async (teamId, superAdmin, userId) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setSuperAdmin/?teamId=${teamId}&superAdmin=${superAdmin}&userId=${userId}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

/** In-memory only — must not survive reload (stale English must not beat DB after Teams sync). */
let languageSavePending: { id: string | null; at: number } | null = null;
const LANGUAGE_SAVE_PENDING_TTL_MS = 60_000;

export function markLanguageSavePending(languageId?: string | number | null): void {
  languageSavePending = {
    id: languageId != null ? String(languageId) : null,
    at: Date.now(),
  };
}

export function clearLanguageSavePending(): void {
  languageSavePending = null;
}

function readLanguageSavePending(): { id: string | null; at: number } | null {
  if (!languageSavePending) return null;
  if (Date.now() - languageSavePending.at > LANGUAGE_SAVE_PENDING_TTL_MS) {
    languageSavePending = null;
    return null;
  }
  return languageSavePending;
}

export const setLanguagePreference = async (
  teamId: any,
  language: any,
  tenant_id: any,
  userAadObjId: any,
  languageId?: string | number,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      markLanguageSavePending(languageId);
      const languageIdParam =
        languageId != null && languageId !== ""
          ? `&languageId=${encodeURIComponent(String(languageId))}`
          : "";
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/setLanguagePreference/?teamId=${teamId}&language=${language}&tenantid=${tenant_id}&userAadObjId=${userAadObjId}${languageIdParam}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getUserPrincipleName = async (
  teamId: string,
  serviceUrl: string,
  teamUserId: string,
  userAadObjId: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getMemberInfo/?teamId=${teamId}&serviceUrl=${serviceUrl}&teamUserId=${teamUserId}&userAadObjId=${userAadObjId}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getSelectedLanguageData = async (
  language?: string,
  languageId?: string | number,
  refresh?: boolean,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const params = new URLSearchParams();
      if (languageId != null && languageId !== "") {
        params.set("languageId", String(languageId));
      }
      if (language) {
        params.set("language", language);
      }
      if (refresh) {
        params.set("refresh", "1");
      }
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSelectedLanguageData/?${params.toString()}`;
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getSelectedLanguage = async (teamId: any, userId: string) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSelectedLanguage/?teamId=${teamId || "null"}&userId=${userId}`;
      console.log("🌐 Calling getSelectedLanguage API:", {
        url,
        teamId,
        userId,
      });
      const result = await axios.get(url);
      console.log("✅ getSelectedLanguage API response:", result.data);
      resolve(result.data);
    } catch (err) {
      console.error("❌ Error in getSelectedLanguage:", err);
      reject(err);
    }
  });
};

export type LanguageOption = {
  id: string | number;
  label: string;
  value: string;
  /** Native-script name from SYS_LANGUAGE.NATIVE_NAME */
  nativeName?: string | null;
};

export const USER_CULTURE_CODE_STORAGE_KEY = "safetyBot_cultureCode";
export const USER_LANGUAGE_ID_STORAGE_KEY = "safetyBot_languageId";
/** Last Teams `app.locale` applied so reloads detect Teams language changes. */
export const LAST_TEAMS_LOCALE_STORAGE_KEY = "safetyBot_lastTeamsLocale";

/** Default culture when Teams only provides a language prefix (e.g. "de"). */
const DEFAULT_CULTURE_BY_PREFIX: Record<string, string> = {
  en: "en-us",
  fr: "fr-fr",
  de: "de-de",
  es: "es-es",
  pt: "pt-br",
  zh: "zh-cn",
  ar: "ar-sa",
  nl: "nl-nl",
  it: "it-it",
  ja: "ja-jp",
  ko: "ko-kr",
  ru: "ru-ru",
  hi: "hi-in",
  tr: "tr-tr",
  pl: "pl-pl",
  sv: "sv-se",
  da: "da-dk",
  fi: "fi-fi",
  nb: "nb-no",
  nn: "nn-no",
  af: "af-za",
};

export function extractUserLanguageId(userData: any): string | number | null {
  if (!userData) return null;

  const raw =
    userData.LANGUAGE_ID ??
    userData.languageId ??
    userData.LanguageId ??
    userData.botUserInfo?.LANGUAGE_ID ??
    userData.botUserInfo?.languageId ??
    userData.botUserInfo?.LanguageId;

  if (raw == null || raw === "") return null;
  return raw;
}

export function findLanguageOptionById(
  languageId: string | number,
  options: LanguageOption[],
): LanguageOption | null {
  const idStr = String(languageId);
  return options.find((option) => String(option.id) === idStr) ?? null;
}

export function normalizeCultureCode(cultureCode: string): string {
  return String(cultureCode || "")
    .trim()
    .toLowerCase()
    .replace(/_/g, "-");
}

export function mapCultureCodeToUiLanguage(cultureCode: string): string {
  const normalized = normalizeCultureCode(cultureCode);
  if (!normalized) return "en-us";
  return normalized;
}

/**
 * Map a Teams / BCP-47 locale (e.g. "de-DE", "af-ZA") onto a SYS_LANGUAGE option.
 */
export function findLanguageOptionByCultureCode(
  cultureCode: string,
  options: LanguageOption[],
): LanguageOption | null {
  const normalized = normalizeCultureCode(cultureCode);
  if (!normalized || options.length === 0) return null;

  const exact = options.find(
    (option) => normalizeCultureCode(option.value) === normalized,
  );
  if (exact) return exact;

  const prefix = normalized.split("-")[0];
  if (!prefix) return null;

  const sameFamily = options.filter((option) => {
    const value = normalizeCultureCode(option.value);
    return value === prefix || value.startsWith(`${prefix}-`);
  });
  if (sameFamily.length === 0) return null;
  if (sameFamily.length === 1) return sameFamily[0];

  const preferredCulture = DEFAULT_CULTURE_BY_PREFIX[prefix];
  if (preferredCulture) {
    const preferred = sameFamily.find(
      (option) => normalizeCultureCode(option.value) === preferredCulture,
    );
    if (preferred) return preferred;
  }

  const region = normalized.split("-").pop();
  if (region && region !== prefix) {
    const regionMatch = sameFamily.find((option) =>
      normalizeCultureCode(option.value).endsWith(`-${region}`),
    );
    if (regionMatch) return regionMatch;
  }

  return sameFamily[0];
}

function persistLanguageOption(option: LanguageOption): void {
  try {
    localStorage.setItem(USER_CULTURE_CODE_STORAGE_KEY, option.value);
    localStorage.setItem(USER_LANGUAGE_ID_STORAGE_KEY, String(option.id));
    localStorage.setItem("safetyBot_language", option.value);
  } catch (e) {
    console.warn("Failed to persist user language preference", e);
  }
}

/**
 * Resolve UI language for startup / reload.
 * Source of truth is Safety Check Settings (not Teams / browser locale):
 * 1. Just-saved local preference (in-page Save still ahead of DB)
 * 2. DB LANGUAGE_ID (so Settings choice applies in both Teams and browser)
 * 3. localStorage cache
 */
export function applyUserLanguagePreference(
  userData: any,
  options: LanguageOption[],
  _teamsLocale?: string | null,
): LanguageOption | null {
  if (options.length === 0) return null;

  let storedId: string | null = null;
  try {
    storedId = localStorage.getItem(USER_LANGUAGE_ID_STORAGE_KEY);
  } catch {
    storedId = null;
  }

  const dbLanguageId = extractUserLanguageId(userData);
  const pending = readLanguageSavePending();
  const preferLocalPending =
    pending != null &&
    storedId != null &&
    storedId !== "" &&
    (pending.id == null || pending.id === String(storedId)) &&
    (dbLanguageId == null || String(storedId) !== String(dbLanguageId));

  // Prefer DB so a language chosen in Settings syncs across Teams and browser.
  // localStorage only wins while a Save is still in flight on this page.
  const languageId = preferLocalPending
    ? storedId
    : dbLanguageId != null && dbLanguageId !== ""
      ? dbLanguageId
      : storedId;

  if (languageId == null || languageId === "") return null;

  const option = findLanguageOptionById(languageId, options);
  if (!option) return null;

  if (
    dbLanguageId != null &&
    dbLanguageId !== "" &&
    String(dbLanguageId) === String(option.id)
  ) {
    clearLanguageSavePending();
  }

  if (preferLocalPending) {
    return option;
  }

  persistLanguageOption(option);
  return option;
}

/**
 * Read Microsoft Teams host locale from Teams JS context (or app.getContext).
 * Kept for diagnostics; UI language is driven by Safety Check Settings, not this value.
 */
export async function readTeamsLocale(teamsApp?: any): Promise<string | null> {
  try {
    if (teamsApp?.getContext) {
      const ctx = await teamsApp.getContext();
      const locale =
        ctx?.app?.locale ||
        ctx?.locale ||
        ctx?.app?.user?.locale ||
        ctx?.user?.locale;
      const value = String(locale || "").trim();
      if (value) return value;
    }
  } catch (e) {
    console.warn("Failed to read Teams locale from getContext", e);
  }
  return null;
}

/**
 * Returns true when culture code is English (any region).
 */
export function isEnglishCultureCode(cultureCode: string): boolean {
  const normalized = String(cultureCode || "")
    .trim()
    .toLowerCase();
  return (
    normalized === "en" ||
    normalized.startsWith("en-") ||
    normalized === "english"
  );
}

/** Teams-style language list sort: by native name, then English label. */
export function compareLanguageOptions(
  a: LanguageOption,
  b: LanguageOption,
): number {
  const nativeA = String(a.nativeName || a.label || "").trim();
  const nativeB = String(b.nativeName || b.label || "").trim();
  const byNative = nativeA.localeCompare(nativeB, "en", {
    sensitivity: "base",
    numeric: true,
  });
  if (byNative !== 0) return byNative;
  return String(a.label || "").localeCompare(String(b.label || ""), "en", {
    sensitivity: "base",
    numeric: true,
  });
}

function normalizeLanguagesResponse(data: unknown): LanguageOption[] {
  const rawList = Array.isArray(data)
    ? data
    : Array.isArray((data as any)?.data)
      ? (data as any).data
      : Array.isArray((data as any)?.languages)
        ? (data as any).languages
        : [];

  return rawList
    .map((item: any) => {
      const idRaw =
        item?.LANGUAGE_ID ??
        item?.languageId ??
        item?.LanguageId ??
        item?.id;
      const label = String(
        item?.LANGUAGE ??
          item?.label ??
          item?.name ??
          item?.language ??
          item?.Language ??
          "",
      ).trim();
      const value = String(
        item?.CULTURE_CODE ??
          item?.value ??
          item?.code ??
          item?.locale ??
          item?.languageCode ??
          "",
      ).trim();

      if (idRaw == null || idRaw === "" || !label || !value) return null;

      const nativeRaw =
        item?.NATIVE_NAME ??
        item?.NativeName ??
        item?.nativeName ??
        item?.native;
      const fromApi =
        nativeRaw != null && String(nativeRaw).trim()
          ? String(nativeRaw).trim()
          : null;
      const fromCatalog = nativeNameForCulture(value);
      // Prefer DB native when it differs from English label; else catalog fallback.
      const nativeName =
        fromApi && fromApi !== label
          ? fromApi
          : fromCatalog || fromApi;

      return {
        id: idRaw,
        label,
        value,
        nativeName,
      };
    })
    .filter(Boolean)
    .sort(compareLanguageOptions) as LanguageOption[];
}

/** @deprecated All SYS_LANGUAGE rows are supported; kept as identity for callers. */
export function filterLanguagesWithTranslations(
  languages: LanguageOption[],
): LanguageOption[] {
  return Array.isArray(languages) ? languages : [];
}

async function fetchAllLanguagesFromApi(): Promise<LanguageOption[]> {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAllLanguages/`;
  // The list only changes with a deployment: fetch it once per page load, shared by all callers
  return sharedRefresh(
    url,
    async () => {
      const response = await axios.get(url);
      return normalizeLanguagesResponse(response?.data);
    },
    { minAgeMs: Number.POSITIVE_INFINITY, keepOnWrite: true },
  );
}

/**
 * Fetches all supported languages for user preference selection.
 * Cached in localStorage (24h TTL). Returns cache immediately when available
 * and refreshes from API in the background.
 *
 * Backend contract: GET /areyousafetabhandler/getAllLanguages/
 * Returns [{ LANGUAGE_ID, LANGUAGE, CULTURE_CODE }] or
 * [{ id, label, value }] where label=LANGUAGE, value=CULTURE_CODE, id=LANGUAGE_ID
 */
export const getAllLanguages = async (
  onFreshData?: (data: LanguageOption[]) => void,
): Promise<LanguageOption[]> => {
  const cacheParams = {};
  const cached = localStorageCache.get<LanguageOption[]>(
    "allLanguages",
    cacheParams,
  );

  // Old builds cached only 6 UI languages; treat short lists as stale.
  const cachedLooksComplete = Array.isArray(cached) && cached.length >= 10;

  if (cachedLooksComplete) {
    // Re-sort cached rows (older caches used English LANGUAGE order).
    const sortedCached = [...cached].sort(compareLanguageOptions);
    fetchAllLanguagesFromApi()
      .then((languages) => {
        if (languages.length > 0) {
          localStorageCache.set("allLanguages", languages, cacheParams);
          if (onFreshData) onFreshData(languages);
        }
      })
      .catch((err) => {
        console.error("Error refreshing languages in background:", err);
      });
    return Promise.resolve(sortedCached);
  }

  try {
    const languages = await fetchAllLanguagesFromApi();
    if (languages.length > 0) {
      localStorageCache.set("allLanguages", languages, cacheParams);
      if (onFreshData) onFreshData(languages);
    }
    return languages;
  } catch (err) {
    console.error("Error fetching languages:", err);
    return cachedLooksComplete ? cached : [];
  }
};

export const updateSafetyCheckStatus = async (
  respId: number,
  isRecurring: boolean,
  isSafe: boolean,
  userAadObjId: string,
  respTimestamp: string,
  adminName: string,
  resuserid: string,
  resusername: string,
  incType: string,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/updateSafetyCheckStatus/?respId=${respId}&isRecurring=${isRecurring}&isSafe=${isSafe}&userAadObjId=${userAadObjId}&respTimestamp=${respTimestamp}&adminName=${adminName}&resuserid=${resuserid}&resusername=${resusername}&incType=${incType}`;
      const result = await axios.post(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const displayTakeATour = () => {
  const displayTourData = localStorage.getItem("displayTour");
  return displayTourData == null;
};

export const processError = async (
  errorObj,
  teamId,
  userName,
  userAadObjId,
  errorDetails = "",
): Promise<null> => {
  // Client error reporting is switched off (it already returned here before any send).
  // If it is wanted again, post to a tab-server route that forwards to
  // SC_BOT_ERROR_HANDLER_URL, so the error-handler address never reaches the browser.
  console.warn("[processError]", errorObj?.message || errorObj, { teamId, userAadObjId });
  return null;
};

export const getMessageActivityLog = async (
  incId: number,
  userAadObjId: string,
  runAt?: string | null,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      let url = `${tabConfig.serviceUrl}/areyousafetabhandler/getMessageActivityLog/?incId=${incId}&userAadObjId=${userAadObjId}`;
      if (runAt != null && runAt !== "") {
        url += `&runAt=${encodeURIComponent(runAt)}`;
      }
      const result = await axios.get(url);
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export interface DetailReportBatchResponse {
  incidentMetaById: Record<string, Record<string, any>>;
  activityLogsById: Record<string, any[]>;
}

export const getDetailReportData = async (
  incIds: number[],
  userAadObjId: string,
): Promise<DetailReportBatchResponse> => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getDetailReportData`;
  const result = await axios.post(url, { incIds, userAadObjId });
  return {
    incidentMetaById: result.data?.incidentMetaById || {},
    activityLogsById: result.data?.activityLogsById || {},
  };
};

export const getSOSLog = async (
  teamId: string,
  userAadObjId: string,
  incidentId?: string | number,
) => {
  return new Promise(async (resolve, reject) => {
    try {
      const params = new URLSearchParams({
        teamId: String(teamId ?? ""),
        userAadObjId: String(userAadObjId ?? ""),
      });
      if (incidentId != null && incidentId !== "") {
        params.set("incidentId", String(incidentId));
      }
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSOSLog?${params.toString()}`;
      const result = await axios.get(url, { timeout: 15000 });
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

export const getAuditTrail = async (teamId: string, userAadObjId: string) => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/GetAuditTrail?teamId=${encodeURIComponent(teamId)}&userId=${encodeURIComponent(userAadObjId)}`;
  const result = await axios.get(url, { timeout: 20000 });
  return result.data?.AuditTrailData ?? [];
};

export const getHistory = async (incidentId: string | number) => {
  return new Promise(async (resolve, reject) => {
    try {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getHistory?incidentId=${encodeURIComponent(
        String(incidentId),
      )}`;
      const result = await axios.get(url, { timeout: 15000 });
      resolve(result.data);
    } catch (err) {
      console.log(err);
      reject(err);
    }
  });
};

// Check Status service functions
export const getAccessToken = async (tenantId: string): Promise<any> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAccessToken/?tenantId=${tenantId}`;
    const response = await axios.get(url);
    return response.data;
  } catch (error: any) {
    console.error("Error getting access token:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to get access token",
    );
  }
};

export type GenerateIncidentContentResult = {
  status?: "valid" | "invalid";
  title?: string;
  message?: string;
  situation_message?: string; // Safety Check: append to existing message
  guidance?: string;
  additionalInfo?: string;
  contactInfo?: string;
  situation?: string;
  travelUpdate?: string;
};

export type TranslateMessageResult = {
  translations: Record<
    string,
    { text?: string; texts?: string[]; error?: string }
  >;
};

export const translateMessage = async (
  text: string,
  targetLanguages: string[],
  options?: { allowEnglishTarget?: boolean },
): Promise<TranslateMessageResult> => {
  return translateMessages([text], targetLanguages, options);
};

/** Batch-translate multiple strings in one request (much faster than N calls). */
export const translateMessages = async (
  texts: string[],
  targetLanguages: string[],
  options?: { allowEnglishTarget?: boolean },
): Promise<TranslateMessageResult> => {
  try {
    const url = "/areyousafetabhandler/translateMessage/";
    const response = await axios.post(url, {
      texts,
      targetLanguages,
      allowEnglishTarget: options?.allowEnglishTarget === true,
    });
    return response.data || { translations: {} };
  } catch (error: any) {
    console.error("Error translating message:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to translate message",
    );
  }
};

export const generateIncidentContent = async (
  description: string,
  incTypeId: number,
  userAadObjId: any=null,
): Promise<GenerateIncidentContentResult> => {
  try {
    // Call the local server (same app as server.ts), not the external serviceUrl
    const url = "/areyousafetabhandler/generateIncidentContent/";
    const response = await axios.post(url, { description, incTypeId, userAadObjId });
    console.log("✅ generateIncidentContent response:", response.data);
    saveAITokenUsage(userAadObjId, response.data?.totalTokens ?? 0);
    return response.data || {};
  } catch (error: any) {
    console.error("Error generating incident content:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to generate incident content",
    );
  }
};

export const SaveDynamicLocation = async (
  tenantId: string,
  location: string,
  source?: "manual" | "office365",
): Promise<any> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/SaveDynamicLocation/?userid=${encodeURIComponent(
      tenantId,
    )}&location=${encodeURIComponent(location)}${
      source ? `&source=${encodeURIComponent(source)}` : ""
    }`;
    const response = await axios.get(url);
    return response.data;
  } catch (error: any) {
    console.error("Error saving dynamic location:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to save dynamic location",
    );
  }
};

export type ManualLocation = {
  id?: number;
  country: string;
  city: string;
  state?: string | null;
  department?: string | null;
};

export type LocationConfigCountry = {
  name: string;
  code: string;
};

export type LocationConfigCity = {
  countryCode: string;
  countryName: string;
  cityName: string;
  state: string | null;
};

/** All countries for Settings → Configure Locations (not weather-filtered). */
export const getLocationConfigCountries = async (): Promise<
  LocationConfigCountry[]
> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getLocationConfigCountries`;
    const response = await axios.get(url);
    const data = response?.data?.data ?? response?.data ?? {};
    const rows = Array.isArray(data?.countries)
      ? data.countries
      : Array.isArray(data)
        ? data
        : [];
    return rows
      .map((row: any) => ({
        name: String(row?.name ?? "").trim(),
        code: String(row?.code ?? "").trim(),
      }))
      .filter((row) => row.name);
  } catch (error) {
    console.error("Error fetching location config countries:", error);
    return [];
  }
};

/** Cities for a selected country (Configure Locations city dropdown). */
export const getLocationConfigCities = async (opts: {
  countryCode?: string;
  countryName?: string;
}): Promise<LocationConfigCity[]> => {
  try {
    const params = new URLSearchParams();
    if (opts.countryCode) params.set("countryCode", opts.countryCode);
    if (opts.countryName) params.set("countryName", opts.countryName);
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getLocationConfigCities?${params.toString()}`;
    const response = await axios.get(url);
    const data = response?.data?.data ?? response?.data ?? {};
    const rows = Array.isArray(data?.cities)
      ? data.cities
      : Array.isArray(data)
        ? data
        : [];
    return rows
      .map((row: any) => ({
        countryCode: String(row?.countryCode ?? "").trim(),
        countryName: String(row?.countryName ?? "").trim(),
        cityName: String(row?.cityName ?? "").trim(),
        state:
          row?.state != null && String(row.state).trim() !== ""
            ? String(row.state).trim()
            : null,
      }))
      .filter((row) => row.cityName);
  } catch (error) {
    console.error("Error fetching location config cities:", error);
    return [];
  }
};

export const getManualLocations = async (
  tenantId: string,
): Promise<ManualLocation[]> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/GetManualLocations/?tenantId=${encodeURIComponent(tenantId)}`;
    const response = await axios.get(url);
    const data = response?.data;
    const rows = Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.locations)
        ? data.locations
        : Array.isArray(data)
          ? data
          : [];

    return rows
      .map((row: any) => ({
        id:
          row?.id != null || row?.ID != null
            ? Number(row?.id ?? row?.ID)
            : undefined,
        country: String(row?.country ?? row?.COUNTRY ?? row?.Country ?? "").trim(),
        city: String(row?.city ?? row?.CITY ?? row?.City ?? "").trim(),
        state: String(row?.state ?? row?.STATE ?? row?.State ?? "").trim() || null,
        department:
          row?.department ?? row?.DEPARTMENT ?? row?.Department ?? null,
      }))
      .filter((row) => row.country && row.city);
  } catch (error) {
    console.error("Error fetching manual locations:", error);
    return [];
  }
};

export const saveManualLocations = async (
  tenantId: string,
  locations: ManualLocation[],
  userAadObjId?: string,
): Promise<any> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/SaveManualLocations/`;
    const response = await axios.post(url, {
      tenantId,
      userAadObjId,
      locations: Array.isArray(locations) ? locations : [],
    });
    return response.data;
  } catch (error: any) {
    console.error("Error saving manual locations:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to save manual locations",
    );
  }
};

export const deleteManualLocation = async (id: number): Promise<any> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/DeleteManualLocation/`;
    const response = await axios.post(url, { id });
    if (response?.data?.success === false) {
      throw new Error(response.data?.error || "Failed to delete manual location");
    }
    return response.data;
  } catch (error: any) {
    console.error("Error deleting manual location:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to delete manual location",
    );
  }
};

export type UserLocationDataResponse = {
  locationData: any[];
  filterEnabled: boolean | null;
};

export const getUserLocationData = async (
  teamId: string,
  userAadObjId: string,
  forceRefresh = false,
  onFreshData?: (data: UserLocationDataResponse) => void,
): Promise<UserLocationDataResponse | null> => {
  try {
    // Check localStorage cache first (unless forceRefresh is true)
    if (!forceRefresh) {
      const cachedData = localStorageCache.get("userLocationData", {
        userAadObjId,
      });
      if (cachedData) {
        console.log(
          "✅ User location data loaded from localStorage cache (showing immediately)",
        );
        // Return cached data immediately for instant display
        // Don't await - fetch fresh data in background
        const url = `${tabConfig.serviceUrl}/areyousafetabhandler/GetUserLocationData/?teamId=${encodeURIComponent(
          teamId,
        )}&userAadObjId=${encodeURIComponent(userAadObjId)}`;

        // Fetch fresh data in background (don't await)
        cachedFetch(url, undefined, {
          ttl: 10 * 60 * 1000,
          skipCache: true, // Always fetch fresh from DB
        })
          .then((result) => {
            if (result != null && typeof result === "object") {
              // Update cache with fresh data
              localStorageCache.set("userLocationData", result, {
                userAadObjId,
              });
              console.log(
                "✅ User location data updated in localStorage with fresh data from DB",
              );

              // Notify caller of fresh data if callback provided
              if (onFreshData) {
                onFreshData(result as UserLocationDataResponse);
              }
            }
          })
          .catch((err) => {
            console.error("Error fetching fresh user location data:", err);
          });

        // Return cached data immediately
        return Promise.resolve(cachedData);
      }
    }

    // No cache available, fetch from API (normal flow)
    console.log(
      "🔍 Fetching user location data from API (no cache available)...",
    );
    const apiStartTime = performance.now();

    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/GetUserLocationData/?teamId=${encodeURIComponent(
      teamId,
    )}&userAadObjId=${encodeURIComponent(userAadObjId)}`;

    // Fetch fresh data
    const result = await cachedFetch(url, undefined, {
      ttl: 10 * 60 * 1000,
      skipCache: forceRefresh, // Skip cache if explicitly requested
    });

    const apiEndTime = performance.now();
    console.log(
      `📊 User location data API call completed in ${(
        apiEndTime - apiStartTime
      ).toFixed(2)}ms`,
    );

    // Always update localStorage with fresh API data if we got a result
    if (result != null && typeof result === "object") {
      // Cache in localStorage for persistence
      localStorageCache.set("userLocationData", result, { userAadObjId });
      console.log("✅ User location data updated in localStorage");

      // Notify caller of fresh data if callback provided
      if (onFreshData) {
        onFreshData(result as UserLocationDataResponse);
      }

      return Promise.resolve(result as UserLocationDataResponse);
    }

    return Promise.resolve(null);
  } catch (err) {
    console.log(err);
    // On error, try to return cached data if available
    const cachedData = localStorageCache.get("userLocationData", {
      userAadObjId,
    });
    if (cachedData) {
      console.log("⚠️ API error, using cached data");
      return Promise.resolve(cachedData);
    }
    return Promise.resolve(null);
  }
};
export const getAzureADGroups = async (tenantId: string): Promise<any> => {
  try {
    const url = `/areyousafetabhandler/getAzureADGroups/?tenantId=${encodeURIComponent(tenantId)}&serviceUrl=${encodeURIComponent(tabConfig.serviceUrl)}`;
    const response = await axios.get(url);
    return response.data;
  } catch (error: any) {
    console.error("Error getting Azure AD groups:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to get Azure AD groups",
    );
  }
};

export const getGroupMembers = async (
  groupId: string,
  tenantId: string,
): Promise<any> => {
  try {
    const url = `/areyousafetabhandler/getGroupMembers/?groupId=${encodeURIComponent(groupId)}&tenantId=${encodeURIComponent(tenantId)}&serviceUrl=${encodeURIComponent(tabConfig.serviceUrl)}`;
    const response = await axios.get(url);
    return response.data;
  } catch (error: any) {
    console.error("Error getting group members:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to get group members",
    );
  }
};

export const checkUserAppInstallation = async (
  userId: string,
  tenantId: string,
  appId: string,
): Promise<any> => {
  try {
    const url = `/areyousafetabhandler/checkUserAppInstallation/?userId=${encodeURIComponent(userId)}&tenantId=${encodeURIComponent(tenantId)}&appId=${encodeURIComponent(appId)}&serviceUrl=${encodeURIComponent(tabConfig.serviceUrl)}`;
    const response = await axios.get(url);
    return response.data;
  } catch (error: any) {
    console.error("Error checking user app installation:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to check app installation",
    );
  }
};

export const checkUsersAppInstallation = async (
  userIds: string[],
  tenantId: string,
  appId: string,
): Promise<any> => {
  try {
    const url = `/areyousafetabhandler/checkUsersAppInstallation/`;
    const response = await axios.post(url, {
      userIds,
      tenantId,
      appId,
      serviceUrl: tabConfig.serviceUrl,
    });
    return response.data;
  } catch (error: any) {
    console.error("Error checking users app installation:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to check users app installation",
    );
  }
};

export const sendInstalledUserIds = async (
  userIds: string[],
  tenantId: string,
  teamId: string,
  botServiceUrl?: string,
  onProgress?: (done: number, total: number) => void,
): Promise<any> => {
  /** Keep each gateway request small enough to avoid 504 timeouts on large groups. */
  const BATCH_SIZE = 25;

  try {
    const url = `/areyousafetabhandler/sendInstalledUserIds/`;
    const allUserDetails: any[] = [];
    const total = userIds.length;

    if (total === 0) {
      return { success: true, userCount: 0, userDetails: [] };
    }

    for (let i = 0; i < userIds.length; i += BATCH_SIZE) {
      const batch = userIds.slice(i, i + BATCH_SIZE);
      const response = await axios.post(url, {
        userIds: batch,
        tenantId,
        teamId,
        serviceUrl: tabConfig.serviceUrl,
      });

      let batchDetails: any[] = Array.isArray(response.data?.userDetails)
        ? response.data.userDetails
        : [];

      // Save this batch to DB before continuing (already chunked inside saveInstalledUsersToDB)
      if (batchDetails.length > 0) {
        try {
          const res = await saveInstalledUsersToDB(
            batchDetails,
            tenantId,
            teamId,
            50,
            botServiceUrl,
          );
          console.log("Users saved to DB:", res);

          const liveusers: any[] = [];
          res?.results?.forEach((usr: any) => {
            if (Array.isArray(usr?.users)) {
              liveusers.push(...usr.users);
            }
          });

          if (liveusers.length > 0) {
            batchDetails = liveusers;
          }
        } catch (err: any) {
          console.error("Error saving users to DB:", err);
          // Keep Graph details even if DB save fails for this batch
        }

        allUserDetails.push(...batchDetails);
      }

      const done = Math.min(i + batch.length, total);
      onProgress?.(done, total);
    }

    return {
      success: true,
      message: `Received ${total} installed user IDs and fetched their details`,
      userCount: allUserDetails.length,
      userDetails: allUserDetails,
    };
  } catch (error: any) {
    console.error("Error sending installed user IDs:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to send installed user IDs",
    );
  }
};

export const saveInstalledUsersToDB = async (
  users: any[],
  tenantId: string,
  teamId: string,
  batchSize: number = 50,
  botServiceUrl?: string,
): Promise<any> => {
  try {
   const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveInstalledUsersToDB/`;

    // Process users in batches
    const batches: any[][] = [];
    for (let i = 0; i < users.length; i += batchSize) {
      batches.push(users.slice(i, i + batchSize));
    }

    console.log(
      `Saving ${users.length} users to DB in ${batches.length} batches (batch size: ${batchSize})`,
    );

    // Save each batch sequentially to avoid overwhelming the server
    const results: any[] = [];
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      try {
        const response = await axios.post(url, {
          users: batch,
          tenantId,
          teamId,
          serviceUrl: tabConfig.serviceUrl,
          botServiceUrl: botServiceUrl,
        });
        results.push(response.data);
        console.log(
          `Batch ${i + 1}/${batches.length} saved successfully (${batch.length} users)`,
        );
      } catch (error: any) {
        console.error(`Error saving batch ${i + 1}/${batches.length}:`, error);
        // Continue with next batch even if one fails
        results.push({
          success: false,
          batchNumber: i + 1,
          error: error.response?.data?.error || error.message,
        });
      }
    }

    const successCount = results.filter((r: any) => r.success !== false).length;
    console.log(
      `Successfully saved ${successCount}/${batches.length} batches to DB`,
    );

    return {
      success: true,
      totalUsers: users.length,
      totalBatches: batches.length,
      successfulBatches: successCount,
      results,
    };
  } catch (error: any) {
    console.error("Error saving users to DB:", error);
    throw new Error(
      error.response?.data?.error ||
        error.message ||
        "Failed to save users to database",
    );
  }
};

/**
 * Saves the selected travel advisory countries for a team to the database (TravelAdvisorySelection table).
 * Call this when the user saves their country selection in the Alerts tab.
 */

export interface SaveTravelAdvisorySelectionResponse {
  success: boolean;
  savedCount?: number;
  error?: string;
  /** Optional: current advisories for the selected country codes (preferred top-level shape). */
  advisories?: TravelAdvisoryByTeamResponse["advisories"];
  lastSyncedAt?: string | null;
  locationSelections?: TravelAdvisoryByTeamResponse["locationSelections"];
  /** Optional: some backends may nest advisories under `data`. */
  data?: {
    advisories?: TravelAdvisoryByTeamResponse["advisories"];
    lastSyncedAt?: string | null;
    locationSelections?: TravelAdvisoryByTeamResponse["locationSelections"];
  };
}

export const saveTravelAdvisorySelection = async (
  tenantId: string,
  userId: string,
  countryCodes: string[],
  type: "Travel" | "Weather",
  coords?: string | null,
  locationSelections?: Array<{
    countryCode: string;
    countryName?: string;
    cityName?: string;
    state?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  }>,
  removed?: {
    removedLocationKeys?: string[];
    removedCountryCodes?: string[];
    addedLocationKeys?: string[];
    addedCountryCodes?: string[];
    replaceSelections?: boolean;
  },
): Promise<SaveTravelAdvisorySelectionResponse> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveTravelAdvisorySelection/`;
    const response = await axios.post(url, {
      tenantId,
      userId,
      countryCodes: Array.isArray(countryCodes) ? countryCodes : [],
      type,
      coords: coords ?? "",
      locationSelections: Array.isArray(locationSelections)
        ? locationSelections
        : [],
      removedLocationKeys: Array.isArray(removed?.removedLocationKeys)
        ? removed.removedLocationKeys
        : [],
      removedCountryCodes: Array.isArray(removed?.removedCountryCodes)
        ? removed.removedCountryCodes
        : [],
      addedLocationKeys: Array.isArray(removed?.addedLocationKeys)
        ? removed.addedLocationKeys
        : [],
      addedCountryCodes: Array.isArray(removed?.addedCountryCodes)
        ? removed.addedCountryCodes
        : [],
      replaceSelections: removed?.replaceSelections === true,
    });
    return (
      response.data ?? {
        success: true,
        savedCount: countryCodes.length,
        advisories: [],
      }
    );
  } catch (error: any) {
    const errMsg =
      error.response?.data?.error ||
      error.message ||
      "Failed to save travel advisory selection";
    console.error("Error saving travel advisory selection:", error);
    return { success: false, error: errMsg };
  }
};

/** Response shape from getTravelAdvisoryByTeam (advisory + selected countries in one call). */
export interface TravelAdvisoryByTeamResponse {
  advisories: Array<{
    country: string;
    countryCode: string;
    level: string;
    levelNumber?: number;
    title?: string;
    summary?: string;
    pubDate?: string;
    link?: string;
    description?: string;
    lastUpdated?: string | Date;
    syncedAt?: string | Date;
    restrictions?: string[];
    recommendations?: string[];
    id?: string;
    advisoryType?: string;
    ApiResponseJson?: string;
    LocationKey?: string | null;
  }>;
  /** Latest AdvisoryDetail.SyncedAtUtc for this advisory type (ISO UTC). */
  lastSyncedAt?: string | null;
  countryCodes?: string[];
  locationSelections?: Array<{
    countryCode: string;
    countryName?: string;
    cityName?: string;
    state?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  }>;
}

export type WeatherAlertLocationCountry = {
  code: string;
  name: string;
  region: string;
  /** false when country is not in CountryList or IsWeatherAlertSupported != 1 (manual/O365 sources). */
  available?: boolean;
};

export type WeatherAlertLocationCity = {
  countryCode: string;
  countryName: string;
  cityName: string;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Inherits from country availability for manual/O365 sources. */
  available?: boolean;
};

/**
 * Weather Manage Locations dropdown options.
 * source=all → weather tables; office365 → user locations; manual → LOCATION_CONFIGURATION.
 * Optional q (3+ chars) searches full CityList including unsupported cities.
 */
export const getWeatherAlertLocations = async (
  source: "all" | "office365" | "manual" = "all",
  teamId?: string,
  tenantId?: string,
  q?: string,
): Promise<{
  countries: WeatherAlertLocationCountry[];
  cities: WeatherAlertLocationCity[];
}> => {
  try {
    const params = new URLSearchParams();
    params.set("source", source);
    if (teamId) params.set("teamId", teamId);
    if (tenantId) params.set("tenantId", tenantId);
    if (q && q.trim()) params.set("q", q.trim());
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getWeatherAlertLocations?${params.toString()}`;
    const response = await axios.get(url);
    const data = response.data?.data ?? response.data ?? {};
    return {
      countries: Array.isArray(data.countries) ? data.countries : [],
      cities: Array.isArray(data.cities) ? data.cities : [],
    };
  } catch (error) {
    console.error("Error fetching weather alert locations:", error);
    return { countries: [], cities: [] };
  }
};

export type TravelAdvisoryLocationCountry = {
  code: string;
  name: string;
  region: string;
  available?: boolean;
};

export type TravelAdvisoryLocationCity = {
  countryCode: string;
  countryName: string;
  cityName: string;
  state: string | null;
  latitude: number | null;
  longitude: number | null;
  available?: boolean;
};

/**
 * Travel Alerts location dropdown options from full CityList (Weather-style).
 * Always returns the complete catalog (no O365/manual/weather filters).
 * Optional q (3+ chars) searches cities only; countries is always [] on search.
 */
export const getTravelAdvisoryLocations = async (
  q?: string,
): Promise<{
  countries: TravelAdvisoryLocationCountry[];
  cities: TravelAdvisoryLocationCity[];
}> => {
  try {
    const params = new URLSearchParams();
    if (q && q.trim()) params.set("q", q.trim());
    const qs = params.toString();
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getTravelAdvisoryLocations${qs ? `?${qs}` : ""}`;
    const response = await axios.get(url);
    const data = response.data?.data ?? response.data ?? {};
    return {
      countries: Array.isArray(data.countries) ? data.countries : [],
      cities: Array.isArray(data.cities) ? data.cities : [],
    };
  } catch (error) {
    console.error("Error fetching travel advisory locations:", error);
    return { countries: [], cities: [] };
  }
};

/**
 * Gets travel advisory and selected countries for a tenant in one call.
 * Use for the Travel Alerts tab to load selected locations and advisories together.
 * Uses only tenantId (no teamId).
 */
export interface LicenseAlertData {
  showBanner: boolean;
  unlicensedCount?: number;
  purchasedLicenses?: number;
  buyLicensesUrl?: string;
  manageLicensesUrl?: string;
}

export interface SubscriptionBannerData {
  bannerType: "trial" | "renewal" | "freeLimit" | null;
  daysRemaining: number;
  expiryDate: string | null;
  renewUrl: string;
  isSubscriptionExpired?: boolean;
}

export const getSubscriptionBanners = async (
  teamId: string | null | undefined,
  userId: string,
): Promise<SubscriptionBannerData> => {
  // Portal links are opened through openLicensePortal (one-time key); no tenant id in URLs.
  const defaultData: SubscriptionBannerData = {
    bannerType: null,
    daysRemaining: 0,
    expiryDate: null,
    renewUrl: LICENSE_PORTAL_URL,
    isSubscriptionExpired: false,
  };

  try {
    const params = new URLSearchParams();
    if (teamId && teamId !== "null") {
      params.set("teamId", teamId);
    }
    if (userId) {
      params.set("userId", userId);
    }
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getSubscriptionBanners/?${params.toString()}`;
    const response = await axios.get(url);
    return response.data?.data ?? defaultData;
  } catch (err) {
    console.error("Error fetching subscription banners:", err);
    return defaultData;
  }
};

export const getLicenseAlert = async (
  teamId: string | null | undefined,
  userId: string,
): Promise<LicenseAlertData> => {
  try {
    const params = new URLSearchParams();
    if (teamId && teamId !== "null") {
      params.set("teamId", teamId);
    }
    if (userId) {
      params.set("userId", userId);
    }
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getLicenseAlert/?${params.toString()}`;
    const response = await axios.get(url);
    return response.data?.data ?? { showBanner: false };
  } catch (err) {
    console.error("Error fetching license alert:", err);
    return { showBanner: false };
  }
};

export const getTravelAdvisoryByTeam = async (
  tenantId: string,
  advisoryType: string,
): Promise<TravelAdvisoryByTeamResponse> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getTravelAdvisoryByTeam?tenantId=${encodeURIComponent(tenantId)}&advisoryType=${advisoryType}`;

    const response = await axios.get(url);

    const data = response?.data?.data;

    if (data && typeof data === "object") {
      return {
        advisories: Array.isArray(data.advisories) ? data.advisories : [],
        lastSyncedAt:
          data.lastSyncedAt != null && String(data.lastSyncedAt).trim() !== ""
            ? String(data.lastSyncedAt)
            : null,
        countryCodes: Array.isArray(data.countryCodes) ? data.countryCodes : [],
        locationSelections: Array.isArray(data.locationSelections)
          ? data.locationSelections
          : [],
      };
    }

    return {
      advisories: [],
      lastSyncedAt: null,
      countryCodes: [],
      locationSelections: [],
    };
  } catch (err: any) {
    console.error("Error fetching travel advisory by team:", err);

    return {
      advisories: [],
      lastSyncedAt: null,
      countryCodes: [],
      locationSelections: [],
    };
  }
};

export const deleteAdvisoryAlert = async (args: {
  tenantId: string;
  advisoryType: "Travel" | "Weather";
  detailId?: string | number | null;
  alertId?: string | number | null;
}): Promise<{ success: boolean; error?: string }> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/deleteAdvisoryAlert/`;
    const response = await axios.post(url, {
      tenantId: args.tenantId,
      advisoryType: args.advisoryType,
      detailId: args.detailId ?? undefined,
      alertId: args.alertId ?? undefined,
    });
    if (response?.data?.success === false) {
      return {
        success: false,
        error: response?.data?.error || "Failed to delete alert",
      };
    }
    return { success: true };
  } catch (err: any) {
    console.error("Error deleting advisory alert:", err);
    return {
      success: false,
      error:
        err?.response?.data?.error ||
        err?.message ||
        "Failed to delete alert",
    };
  }
};

export const getDismissedAdvisoryAlerts = async (
  tenantId: string,
  advisoryType: "Travel" | "Weather",
): Promise<string[]> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getDismissedAdvisoryAlerts/?tenantId=${encodeURIComponent(tenantId)}&advisoryType=${encodeURIComponent(advisoryType)}`;
    const response = await axios.get(url);
    const keys = response?.data?.dismissedAlertKeys;
    return Array.isArray(keys)
      ? keys.map((k: unknown) => String(k || "").trim()).filter(Boolean)
      : [];
  } catch (err) {
    console.error("Error fetching dismissed advisory alerts:", err);
    return [];
  }
};

/**
 * Save user's manage column preferences (shared across all card types).
 * POST only - no GET. Backend persists selected column names to DB.
 */
export const saveManageColumns = async (
  userId: string,
  teamId: string,
  settingName: string,
  selectedColumns: any,
  isfrom="settings"
): Promise<{ success: boolean; error?: string }> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/manageColumns`;
    const response = await axios.post(url, {
      teamId,
      userId,
      settingName,
      selectedColumns:isfrom != "settings" ? (Array.isArray(selectedColumns) ? selectedColumns : []) : selectedColumns,
    });
    return response?.data ?? { success: true };
  } catch (error: any) {
    const errMsg =
      error.response?.data?.error ||
      error.message ||
      "Failed to save manage columns";
    console.error("Error saving manage columns:", error);
    return { success: false, error: errMsg };
  }
};
export const saveAITokenUsage = async (
  userId: string,
  totalTokens: number,
): Promise<{ success: boolean; error?: string }> => {
  try {
    const url = `${tabConfig.serviceUrl}/areyousafetabhandler/saveAITokenUsage`;
    const response = await axios.post(url, {  userId, totalTokens });
    return response?.data ?? { success: true };
  } catch (error: any) {
    const errMsg =
      error.response?.data?.error ||
      error.message ||
      "Failed to save AI token usage";
    console.error("Error saving AI token usage:", error);
    return { success: false, error: errMsg };
  }
};

/**
 * Flush batched user activity log events to the server.
 */
export const flushUserActivityLogs = async (
  events: UserActivityEvent[],
): Promise<void> => {
  if (!events.length) {
    return;
  }
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/trackUserActivity/`;
  await axios.post(url, { events });
};

export type PhoneExportUser = {
  userName: string;
  email: string;
  userAadObjId: string;
  phoneNumber: string | null;
};

export const exportUserPhones = async (
  tenantId: string,
): Promise<PhoneExportUser[]> => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/ExportUserPhones/?tenantId=${encodeURIComponent(
    tenantId,
  )}`;
  const response = await axios.get(url);
  if (response?.data?.success === false) {
    throw new Error(response.data?.error || "Failed to export user phones");
  }
  return response?.data?.users || [];
};

export type PhoneImportRow = {
  email?: string;
  userAadObjId?: string;
  phoneNumber?: string;
};

export type PhoneImportSummary = {
  updated: number;
  cleared: number;
  notFound: number;
  invalid: number;
  errors: Array<{
    row: number;
    email?: string;
    userAadObjId?: string;
    error: string;
  }>;
};

export const importUserPhones = async (
  tenantId: string,
  userAadObjId: string,
  rows: PhoneImportRow[],
): Promise<PhoneImportSummary> => {
  const url = `${tabConfig.serviceUrl}/areyousafetabhandler/ImportUserPhones`;
  try {
    const response = await axios.post(
      url,
      {
        tenantId,
        userAadObjId,
        rows,
      },
      { timeout: 120000 },
    );
    if (response?.data?.success === false) {
      const err = new Error(
        response.data?.error || "Failed to import user phones",
      ) as Error & { code?: string };
      err.code = response.data?.code || "GENERIC";
      throw err;
    }
    return (
      response?.data?.summary || {
        updated: 0,
        cleared: 0,
        notFound: 0,
        invalid: 0,
        errors: [],
      }
    );
  } catch (error: any) {
    const serverMessage =
      error?.response?.data?.error ||
      error?.response?.data?.message ||
      error?.message;
    const err = new Error(
      serverMessage || "Failed to import user phones",
    ) as Error & { code?: string };
    err.code = error?.response?.data?.code || error?.code || "GENERIC";
    throw err;
  }
};

export const importUserPhonesInBatches = async (
  tenantId: string,
  userAadObjId: string,
  rows: PhoneImportRow[],
): Promise<PhoneImportSummary> => {
  return importUserPhones(tenantId, userAadObjId, rows);
};
