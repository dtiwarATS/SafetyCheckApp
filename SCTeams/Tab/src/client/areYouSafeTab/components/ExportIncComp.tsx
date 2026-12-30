import React, { useContext } from "react";
import { Button, Tooltip } from "@fluentui/react-components";
import { DocumentArrowDown24Regular } from "@fluentui/react-icons";
import { DashboardContext } from "../DashboardNew";
import * as XLSX from "xlsx";
import { Toast, ToastContainer, Spinner } from "react-bootstrap";
import {
  getIncDataToCopyInc,
  getTeamMembersByTeamId,
  getUserTeamInfo,
  getTeamMembersByUserAadObjectId,
  getMessageActivityLog,
  getIncOccurrenceData,
  getFilterData,
  getSOSLog, // Add this import
} from "../service/botService";
import { formatedDate } from "../utility/utility";
import { useAppContext } from "../context/AppContext";
import { useTranslation } from "../utils/translations";
import { useErrorHandler } from "../hooks/useErrorHandler";

type ExportIncProps = {
  incident: any;
  onExport?: (incident: any) => void;
  status: string;
  selectedRunAt?: string | null;
  lastRunAt?: string | null;
};

const ExportIncComp: React.FC<ExportIncProps> = (props) => {
  const { state } = useAppContext();
  const { t } = useTranslation();
  const dashboardCtx: any = useContext(DashboardContext as any);
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: dashboardCtx?.teamId,
    userName: dashboardCtx?.botUserInfo?.user_name,
    userAadObjId: dashboardCtx?.botUserInfo?.user_aadobject_id,
  });
  const [csvdataloding, setcsvdataloding] = React.useState(false);
  const [showToast, setShowToast] = React.useState(false);
  const [hasMessageActivityLog, setHasMessageActivityLog] =
    React.useState<boolean>(true); // default true for backward compatibility

  const formatUtcToLocalDisplay = (value: any): string => {
    if (value === null || value === undefined) return "";
    const raw = String(value).trim();
    if (!raw || raw === "null" || raw === "undefined" || raw === "N/A") return "";

    const formatLocal = (d: Date): string => {
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      const yyyy = d.getFullYear();
      let hrs = d.getHours();
      const mins = String(d.getMinutes()).padStart(2, "0");
      const ampm = hrs >= 12 ? "PM" : "AM";
      hrs = hrs % 12;
      if (hrs === 0) hrs = 12;
      return `${mm}-${dd}-${yyyy} ${hrs}:${mins} ${ampm}`;
    };

    // If string already contains timezone info (ISO Z / offset), JS will convert correctly.
    const hasTzInfo = /([zZ]|[+\-]\d{2}:\d{2})$/.test(raw);

    // Handle "MM-DD-YYYY HH:MM" or "MM-DD-YYYY HH:MM:SS" as UTC
    const mdYhm = raw.match(
      /^(\d{2})-(\d{2})-(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/
    );
    if (mdYhm) {
      const [, month, day, year, hours, minutes, seconds] = mdYhm;
      const utc = new Date(
        Date.UTC(
          parseInt(year, 10),
          parseInt(month, 10) - 1,
          parseInt(day, 10),
          parseInt(hours, 10),
          parseInt(minutes, 10),
          seconds ? parseInt(seconds, 10) : 0
        )
      );
      return isNaN(utc.getTime()) ? raw : formatLocal(utc);
    }

    // ISO-ish without timezone: treat as UTC by appending "Z"
    if (!hasTzInfo && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw)) {
      const asUtc = new Date(`${raw}Z`);
      return isNaN(asUtc.getTime()) ? raw : formatLocal(asUtc);
    }

    const parsed = new Date(raw);
    if (isNaN(parsed.getTime())) return raw;
    return formatLocal(parsed);
  };

  const mapDeliveryFromMember = (member: any): string => {
    if (member?.isMessageDelivered === true) return t("delivered") || "Delivered";
    if (member?.isMessageDelivered === false) {
      return t("notDelivered") || "Not Delivered";
    }
    const msgStatus = member?.msgStatus;
    if (msgStatus == null || String(msgStatus).trim() === "") {
      return t("deliveryInProgress") || "Delivery in progress";
    }
    return String(msgStatus);
  };

  const mapUserResponseFromMember = (member: any, incidentData: any): string => {
    const responses = incidentData?.responses;
    if (Array.isArray(responses) && responses.length > 0) {
      const match = responses.find(
        (r: any) =>
          r?.response != null &&
          Number(r.response) === Number(member?.responseValue),
      );
      if (match?.responseText) return String(match.responseText);
    }

    if (member?.response === true || member?.response === 1) {
      if (Number(member?.responseValue) === 1) return t("iAmSafe") || "I am safe";
      if (Number(member?.responseValue) === 2) {
        return t("iNeedAssistance") || "I need assistance";
      }
    }
    if (member?.comment) return String(member.comment);
    return t("notResponded") || "Not responded";
  };

  /** Flatten occurrence member buckets into MessageActivityLog-shaped rows for Sheet 2. */
  const buildActivityLogFromOccurrenceMembers = (
    occurrenceData: any,
    runAt: string,
  ): any[] => {
    if (!occurrenceData) return [];

    const primaryBuckets: any[] = [
      ...(Array.isArray(occurrenceData.safe) ? occurrenceData.safe : []),
      ...(Array.isArray(occurrenceData.needAssistance)
        ? occurrenceData.needAssistance
        : []),
      ...(Array.isArray(occurrenceData.notResponded)
        ? occurrenceData.notResponded
        : []),
      ...(Array.isArray(occurrenceData.delivered) ? occurrenceData.delivered : []),
      ...(Array.isArray(occurrenceData.notDelivered)
        ? occurrenceData.notDelivered
        : []),
      ...(Array.isArray(occurrenceData.deliveryInProgress)
        ? occurrenceData.deliveryInProgress
        : []),
    ];

    const buckets: any[] = [...primaryBuckets];
    if (primaryBuckets.length === 0 && Array.isArray(occurrenceData.responses)) {
      occurrenceData.responses.forEach((resp: any) => {
        if (Array.isArray(resp?.users)) {
          buckets.push(...resp.users);
        }
      });
    }

    const seen = new Set<string>();
    const rows: any[] = [];
    const messageSentAt =
      occurrenceData.occurrenceDate || runAt || occurrenceData.runAt || "";

    for (const member of buckets) {
      if (!member) continue;
      const key = `${member.userId ?? ""}|${member.userName ?? ""}`;
      if (seen.has(key)) continue;
      seen.add(key);

      rows.push({
        user_name: member.userName || "",
        MessageSentVia: member.responseVia || "",
        RecipientContact: "",
        DeliveryCategory: mapDeliveryFromMember(member),
        MessageType: "Original",
        UserResponse: mapUserResponseFromMember(member, occurrenceData),
        FailureReason: member.error || "",
        MessageSentAt: messageSentAt,
        UserRespondAt: member.timestamp || "",
        marked_by_admin_name: member.adminName || "",
        COUNTRY: member.COUNTRY || "",
        CITY: member.CITY || "",
        DEPARTMENT: member.DEPARTMENT || "",
      });
    }

    return rows;
  };
  // Modified useEffect to prevent issues with incidents disappearing
  // React.useEffect(() => {
  //   let isMounted = true; // Flag to prevent state updates after unmount

  //   const fetchActivityLogStatus = async () => {
  //     // Only proceed if we have valid incident and user data
  //     const userAadObjId = state?.botUserInfo?.user_aadobject_id;
  //     const incId = props?.incident?.incId;

  //     if (!incId || !userAadObjId) return;

  //     try {
  //       const log = await getMessageActivityLog(incId, userAadObjId);
  //       // Only update state if component is still mounted
  //       if (isMounted) {
  //         setHasMessageActivityLog(Array.isArray(log) && log.length > 0);
  //       }
  //     } catch (e) {
  //       console.error("Failed to fetch message activity log:", e);
  //       // Only update state if component is still mounted
  //       if (isMounted) {
  //         setHasMessageActivityLog(false);
  //       }
  //       showError(e, "Error", "Error fetching message activity log");
  //     }
  //   };

  //   fetchActivityLogStatus();
  //   fetchActivityLogStatus();

  //   // Cleanup function to prevent state updates after unmount
  //   return () => {
  //     isMounted = false;
  //   };
  // }, [props?.incident?.incId, state?.botUserInfo?.user_aadobject_id]); // More specific dependency

  const downloadExcel = (workbook: XLSX.WorkBook, filename: string) => {
    XLSX.writeFile(workbook, filename);
  };

  const formatOccurrenceDateForFileName = (value: string): string => {
    if (!value) return "";
    const raw = String(value).trim();
    if (!raw) return "";

    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      const mm = String(parsed.getMonth() + 1).padStart(2, "0");
      const dd = String(parsed.getDate()).padStart(2, "0");
      const yyyy = parsed.getFullYear();
      return `${mm}-${dd}-${yyyy}`;
    }

    return raw.replace(/[\\/:*?"<>|]/g, "_").replace(/\s+/g, "_");
  };

  const buildExportFileName = (incident: any): string => {
    const baseName = (incident?.title || `Incident_${incident?.incId || ""}`).replace(
      /[\\/:*?"<>|]/g,
      "_",
    );
    const occurrenceDateRaw =
      props.selectedRunAt ||
      props.lastRunAt ||
      incident?.runAt ||
      incident?.occurrenceDate ||
      null;
    if (!occurrenceDateRaw) {
      return `${baseName}.xlsx`;
    }

    const dateSuffix = formatOccurrenceDateForFileName(String(occurrenceDateRaw));
    if (!dateSuffix) {
      return `${baseName}.xlsx`;
    }

    return `${baseName}_${dateSuffix}.xlsx`;
  };

  const generateExcelAndDownload = async (incident: any) => {
    try {
      setcsvdataloding(true);

      // Show spinner for 3 seconds, then hide spinner and show toast
      setTimeout(() => {
        setcsvdataloding(false);
        setShowToast(true);
      }, 3000);

      const userAadObjId = (state as any)?.botUserInfo?.user_aadobject_id;
      let detailsApi: any = null;
      let messageActivityLog: any = null;
      console.log({ state });
      try {
        if (incident?.incId && userAadObjId) {
          console.log("Fetching data for incident:", incident.incId);
          detailsApi = await getIncDataToCopyInc(incident.incId, userAadObjId);
          console.log("Details API response:", detailsApi);

          console.log(
            "Fetching MessageActivityLog for incident:",
            incident.incId,
          );
          messageActivityLog = await getMessageActivityLog(
            incident.incId,
            userAadObjId,
            props.selectedRunAt || null,
          );
          console.log("MessageActivityLog response:", messageActivityLog);
          console.log("MessageActivityLog type:", typeof messageActivityLog);
          console.log(
            "MessageActivityLog is array:",
            Array.isArray(messageActivityLog),
          );
          console.log("MessageActivityLog length:", messageActivityLog?.length);

          // Past/old occurrences often have Recurr responses but no MessageActivityLog rows.
          // Fall back to occurrence member buckets when MAL is empty for a selected runAt.
          const malEmpty =
            !Array.isArray(messageActivityLog) ||
            messageActivityLog.length === 0;
          if (malEmpty && props.selectedRunAt) {
            let occurrenceSource = incident;
            const hasBuckets =
              (Array.isArray(incident?.safe) && incident.safe.length > 0) ||
              (Array.isArray(incident?.needAssistance) &&
                incident.needAssistance.length > 0) ||
              (Array.isArray(incident?.notResponded) &&
                incident.notResponded.length > 0) ||
              (Array.isArray(incident?.delivered) &&
                incident.delivered.length > 0) ||
              (Array.isArray(incident?.notDelivered) &&
                incident.notDelivered.length > 0) ||
              (Array.isArray(incident?.deliveryInProgress) &&
                incident.deliveryInProgress.length > 0);

            if (!hasBuckets) {
              const occurrenceData = await getIncOccurrenceData(
                incident.incId,
                props.selectedRunAt,
                userAadObjId,
              );
              if (occurrenceData) {
                occurrenceSource = occurrenceData;
              }
            }

            messageActivityLog = buildActivityLogFromOccurrenceMembers(
              occurrenceSource,
              props.selectedRunAt,
            );
            console.log(
              "Fallback occurrence member rows length:",
              messageActivityLog?.length,
            );
          }

          // Detailed logging of the first item if available
          if (
            Array.isArray(messageActivityLog) &&
            messageActivityLog.length > 0
          ) {
            console.log(
              "First log entry keys:",
              Object.keys(messageActivityLog[0]),
            );
            console.log(
              "First log entry sample:",
              JSON.stringify(messageActivityLog[0], null, 2),
            );
          } else {
            console.log(
              "No message activity log entries found or invalid format",
            );
          }
        }
      } catch (e) {
        console.error("Error fetching data:", e);
        // ignore enrichment errors; export with available data
      }
      // Prepare recipients enrichment if available
      const recipientsTeamsRaw: string =
        detailsApi?.responseSelectedTeams ||
        detailsApi?.incData?.responseSelectedTeams ||
        "";
      const recipientsUsersRaw: string =
        detailsApi?.responseSelectedMembers ||
        detailsApi?.incData?.responseSelectedMembers ||
        "";
      const recipientsTeamIds = recipientsTeamsRaw
        ? recipientsTeamsRaw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const recipientsUserIds = recipientsUsersRaw
        ? recipientsUsersRaw
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      let recipientsTeamsNames = "";
      let recipientsUsersNames = "";
      let recipientsSelectedMembersNames = "";

      try {
        if (userAadObjId) {
          // Map team channel IDs to names, and channelId -> teamId
          const teamInfoResp: any = await getUserTeamInfo(userAadObjId);
          const teamsArr: any[] = Array.isArray(teamInfoResp?.[0])
            ? teamInfoResp[0]
            : Array.isArray(teamInfoResp)
              ? teamInfoResp
              : [];
          const channelIdToName: Record<string, string> = {};
          const channelIdToTeamId: Record<string, string> = {};
          teamsArr.forEach((t: any) => {
            if (t?.channelId) {
              if (t?.channelName) {
                channelIdToName[String(t.channelId)] = String(t.channelName);
              }
              if (t?.teamId) {
                channelIdToTeamId[String(t.channelId)] = String(t.teamId);
              }
            }
          });
          recipientsTeamsNames = recipientsTeamIds
            .map((id) => channelIdToName[id] || id)
            .join(", ");

          // Build id->name map using all relevant teams; fallback to global
          const teamIdsToFetch = new Set<string>();
          recipientsTeamIds.forEach((chId) => {
            if (channelIdToTeamId[chId])
              teamIdsToFetch.add(channelIdToTeamId[chId]);
          });
          if (incident?.teamId) teamIdsToFetch.add(String(incident.teamId));

          const idToName: Record<string, string> = {};
          // Add members included in incident details if present
          const addMembersToMap = (arr: any[]) => {
            (Array.isArray(arr) ? arr : []).forEach((m: any) => {
              if (m?.user_id && m?.user_name) {
                idToName[String(m.user_id)] = String(m.user_name);
              }
              if (m?.value && m?.title) {
                idToName[String(m.value)] = String(m.title);
              }
            });
          };
          addMembersToMap(detailsApi?.incMembers);
          addMembersToMap(detailsApi?.incData?.incMembers);
          for (const tId of teamIdsToFetch) {
            try {
              const members = await getTeamMembersByTeamId(tId, userAadObjId);
              (Array.isArray(members) ? members : []).forEach((m: any) => {
                if (m?.user_id && m?.user_name) {
                  idToName[String(m.user_id)] = String(m.user_name);
                }
                if (m?.value && m?.title) {
                  idToName[String(m.value)] = String(m.title);
                }
              });
            } catch {}
          }
          // If still empty, try global list
          if (Object.keys(idToName).length === 0) {
            try {
              const allMembers =
                await getTeamMembersByUserAadObjectId(userAadObjId);
              (Array.isArray(allMembers) ? allMembers : []).forEach(
                (m: any) => {
                  if (m?.user_id && m?.user_name) {
                    idToName[String(m.user_id)] = String(m.user_name);
                  }
                  if (m?.value && m?.title) {
                    idToName[String(m.value)] = String(m.title);
                  }
                },
              );
            } catch {}
          }

          recipientsUsersNames = recipientsUserIds
            .map((id) => idToName[id] || id)
            .join(", ");
          const selectedMembersRaw: string =
            detailsApi?.incData?.selectedMembers || "";
          const selectedMemberIds = selectedMembersRaw
            ? selectedMembersRaw
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
          recipientsSelectedMembersNames = selectedMemberIds
            .map((id) => idToName[id] || id)
            .join(", ");
        }
      } catch (e) {
        // ignore enrichment failures
      }

      const {
        incId,
        status,
        teamName,
        createdBy,
        startDate,
        updatedOn,
        duration,
        responsePercentage,
        membersCount,
        messageDeliveredCount,
        isSavedAsDraft,
        isSaveAsTemplate,
        responses,
        notRespondedCount,
        incTypeId,
        safeCount,
        notDeliveredCount,
        deliveryInProgressCount,
        deliveredCount,
        title,
        additionalInfo,
        travelUpdate,
        contactInfo,
        situation,
      } = incident || {};

      // Compute needAssistanceCount from responses array (robust to undefined responseText)
      const needAssistanceCount =
        responses && Array.isArray(responses)
          ? responses
              .filter(
                (r) =>
                  typeof r.responseText === "string" &&
                  r.responseText.trim().toLowerCase() === "i need assistance",
              )
              .reduce((sum, r) => sum + (r.responseCount || 0), 0)
          : 0;

      const computedStatus = isSavedAsDraft
        ? "Draft"
        : isSaveAsTemplate
          ? "Template"
          : status;
      const deliveryRate =
        isSavedAsDraft || isSaveAsTemplate
          ? "-"
          : `${
              membersCount
                ? Math.floor((messageDeliveredCount / membersCount) * 100)
                : 0
            }`;
      const responseRate =
        isSavedAsDraft || isSaveAsTemplate
          ? "-"
          : responsePercentage?.replace("%", "") || "-";

      const startedOn =
        !isSavedAsDraft && !isSaveAsTemplate
          ? incident?.occurrenceDate ||
            props.selectedRunAt ||
            startDate ||
            ""
          : "";

      // Format duration to convert abbreviations to full forms
      let formattedDuration: any = "";

      if (!isSavedAsDraft && !isSaveAsTemplate && duration) {
        formattedDuration = duration.replace(
          /(\d+)([shdmw])/g,
          (match: any, num: any, unit: any) => {
            let word;
            switch (unit) {
              case "s":
                word = num === "1" ? "second" : "seconds";
                break;
              case "h":
                word = num === "1" ? "hour" : "hours";
                break;
              case "d":
                word = num === "1" ? "day" : "days";
                break;
              case "m":
                word = num === "1" ? "minute" : "minutes";
                break;
              case "w":
                word = num === "1" ? "week" : "weeks";
                break;
            }
            return `${num} ${word}`;
          },
        );
      } else {
        formattedDuration =
          isSavedAsDraft || isSaveAsTemplate ? "-" : duration || "";
      }

      // Sheet 1: Incident Details
      let detailsHeader = [
        t("incidentName"),
        t("status"),
        // t("team"),
        t("createdBy"),
        t("startedOn"),
        t("duration"),
      ];

      // Only add Response rate if incidenttype is 1
      if (incTypeId === 1) {
        detailsHeader.push(t("responseRatePercent"));
      }

      // Always add Delivery rate
      detailsHeader.push(t("deliveryRatePercent"));

      // Add response columns only for incidenttype 1
      if (incTypeId === 1) {
        detailsHeader.push(
          t("notResponded"),
          t("iAmSafe"),
          t("iNeedAssistance"),
        );

        // Add custom responses as columns for incTypeId === 1
        if (responses && Array.isArray(responses) && responses.length > 0) {
          responses.forEach((resp) => {
            if (
              resp.responseText &&
              resp.responseText !== "I am safe" &&
              resp.responseText !== "I need assistance" &&
              resp.responseText !== "Not responded"
            ) {
              detailsHeader.push(resp.responseText);
            }
          });
        }
      } else {
        // Add delivery status columns for non-safety check incidents (Not Delivered, Delivered) only
        detailsHeader.push(t("notDelivered"), t("delivered"));
      }

      // Create the row data
      let detailsRow = [
        title || "",
        computedStatus || "",
        // teamName || "",
        createdBy || "",
        startedOn,
        formattedDuration,
      ];

      // Only add Response rate if incidenttype is 1
      if (incTypeId === 1) {
        detailsRow.push(responseRate);
      }

      // Always add Delivery rate
      detailsRow.push(deliveryRate);

      // Add response data only for incidenttype 1
      if (incTypeId === 1) {
        detailsRow.push(
          typeof notRespondedCount === "number" ? notRespondedCount : 0,
          typeof safeCount === "number" ? safeCount : 0,
          typeof needAssistanceCount === "number" ? needAssistanceCount : 0,
        );

        // Add custom responses data
        if (responses && Array.isArray(responses) && responses.length > 0) {
          responses.forEach((resp) => {
            if (
              resp.responseText &&
              resp.responseText !== "I am safe" &&
              resp.responseText !== "I need assistance" &&
              resp.responseText !== "Not responded"
            ) {
              detailsRow.push(
                typeof resp.responseCount === "number" ? resp.responseCount : 0,
              );
            }
          });
        }
      } else {
        // Add delivery status data for non-safety check incidents (Not Delivered, Delivered) only
        detailsRow.push(
          typeof notDeliveredCount === "number" ? notDeliveredCount : 0,
          typeof deliveredCount === "number" ? deliveredCount : 0,
        );
      }

      // Append type-specific fields
      const extraHeader: string[] = [];
      const extraRow: any[] = [];
      const guidance = (
        detailsApi?.incData?.guidance ||
        detailsApi?.incData?.incGuidance ||
        incident?.guidance ||
        incident?.incGuidance ||
        ""
      ).replace(/\\n/g, "\n");
      // const recipientsTeams = recipientsTeamsNames || teamName || "";
      const recipientsUsers = recipientsUsersNames || recipientsUsersRaw || "";
      const isRecurring =
        (
          detailsApi?.incData?.incType ||
          incident?.incType ||
          incident?.incSubType ||
          ""
        )
          .toLowerCase()
          .indexOf("recurring") > -1;
      const followUpEnabled =
        detailsApi?.incData?.EnableSendReminders === true ||
        detailsApi?.incData?.EnableSendReminders === 1;
      const followUpSummary =
        followUpEnabled &&
        detailsApi?.incData?.SendRemindersCount &&
        detailsApi?.incData?.SendRemindersTime
          ? `${detailsApi.incData.SendRemindersCount} ${
              Number(detailsApi.incData.SendRemindersCount) === 1
                ? (t("followUpMessage") && t("followUpMessage") !== "followUpMessage"
                    ? t("followUpMessage")
                    : "follow-up message")
                : (t("followUpMessages") && t("followUpMessages") !== "followUpMessages"
                    ? t("followUpMessages")
                    : "follow-up messages")
            } ${(t("every") && t("every") !== "every" ? t("every") : "every").toLowerCase()} ${detailsApi.incData.SendRemindersTime} ${
              Number(detailsApi.incData.SendRemindersTime) === 1
                ? (t("minute") && t("minute") !== "minute" ? t("minute") : "minute")
                : (t("minutes") && t("minutes") !== "minutes" ? t("minutes") : "minutes")
            }`
          : "-";
      const attachmentsCount = Array.isArray(detailsApi?.incidentMediafiles)
        ? detailsApi.incidentMediafiles.length
        : 0;
      // Build recurring description
      let recurringDescription = t("no");
      if (isRecurring) {
        const dayMap: Record<string, string> = {
          "1": t("monday"),
          "2": t("tuesday"),
          "3": t("wednesday"),
          "4": t("thursday"),
          "5": t("friday"),
          "6": t("saturday"),
          "7": t("sunday"),
        };
        const occursEveryStr = String(
          detailsApi?.incRecurrData?.occursEvery ||
            detailsApi?.incData?.occursEvery ||
            "",
        );
        const occursEveryList = occursEveryStr
          .split(",")
          .map((d) => d.trim())
          .filter(Boolean)
          .map((d) => dayMap[d] || d);
        const endDateRaw =
          detailsApi?.incRecurrData?.endDate ||
          detailsApi?.incData?.endDate ||
          "";
        const endDateFormatted = endDateRaw
          ? formatedDate("MM/dd/yyyy", endDateRaw, false)
          : "";
        recurringDescription = `${t("repeatEvery")} ${occursEveryList.join(", ")}${
          endDateFormatted ? ` ${t("until")} ${endDateFormatted}` : ""
        }`;
      }

      // Prepare message text for export (replace placeholders for Safety Check)
      const creatorDisplayName =
        detailsApi?.incData?.incCreatedByName ||
        createdBy ||
        (state as any)?.botUserInfo?.user_name ||
        "";
      const incidentTitleForMessage =
        title || detailsApi?.incData?.incTitle || "";
      let messageForExport = guidance || "";
      if (incTypeId === 1 && messageForExport) {
        messageForExport = messageForExport
          .replace(/<IncidentCreator>/g, String(creatorDisplayName))
          .replace(/<IncidentTitle>/g, String(incidentTitleForMessage));
      }

      switch (incTypeId) {
        case 1: // Safety Check
          extraHeader.push(t("message"), t("recipient"));

          // Only add Users column if it has a value
          if (recipientsUsers) {
            extraHeader.push(t("users"));
          }

          extraHeader.push(t("makeRecurring"), t("followUp"), t("attachments"));

          const extraRowValues = [
            messageForExport,
            recipientsSelectedMembersNames || "",
          ];

          // Only add Users value if it exists
          if (recipientsUsers) {
            extraRowValues.push(recipientsUsers);
          }

          // Add recurring description, follow-up summary, and attachments count
          extraRowValues.push(
            recurringDescription,
            followUpSummary,
            String(attachmentsCount),
          );

          extraRow.push(...extraRowValues);
          break;
        case 2: // Safety Alert
          extraHeader.push(t("guidance"), t("recipient"));
          extraRow.push(guidance || "", recipientsSelectedMembersNames || "");
          break;
        case 3: // Important Bulletin
          extraHeader.push(
            t("guidance"),
            t("additionalInformation"),
            t("recipient"),
          );
          extraRow.push(
            guidance || "",
            additionalInfo || "",
            recipientsSelectedMembersNames || "",
          );
          break;
        case 4: // Travel Advisory
          extraHeader.push(
            t("travelUpdate"),
            t("guidance"),
            t("contactInformation"),
            t("recipient"),
          );
          extraRow.push(
            travelUpdate || "",
            guidance || "",
            contactInfo || "",
            recipientsSelectedMembersNames || "",
          );
          break;
        case 5: // Stakeholder Notice
          extraHeader.push(
            t("situation"),
            t("additionalInformation"),
            t("recipient"),
          );
          extraRow.push(
            situation || "",
            additionalInfo || "",
            recipientsSelectedMembersNames || "",
          );
          break;
        default:
          break;
      }

      const finalHeader = [...detailsHeader, ...extraHeader];
      const finalRow = [...detailsRow, ...extraRow];

      // Sheet 2: Message Activity Log
      const activityLogHeader = [
        t("user"),
        t("channel"),
        t("phoneNumberEmail"),
        t("deliveryStatus"),
        t("messageType"),
        t("userResponse"),
        t("failureReason"),
        t("messageSentAt"),
        t("userRespondedAt"),
        t("markedSafeBy"),
        t("country"),
        t("city"),
        t("department"),
      ];

      console.log("Processing activity log data...");
      console.log("messageActivityLog before processing:", messageActivityLog);

      const activityLogRows =
        messageActivityLog &&
        Array.isArray(messageActivityLog) &&
        messageActivityLog.length > 0
          ? messageActivityLog.map((log: any) => {
              console.log("Processing log entry:", log);
              // Handle case sensitivity and different field naming conventions
              const getField = (fieldNames: string[]) => {
                for (const name of fieldNames) {
                  if (log[name] !== undefined) return log[name] || "";
                }
                return "";
              };

              return [
                getField(["user_name"]),
                getField(["MessageSentVia"]),
                getField(["RecipientContact"]),
                getField(["DeliveryCategory"]),
                getField(["MessageType"]),
                getField(["UserResponse"]),
                getField(["FailureReason"]),
                formatUtcToLocalDisplay(getField(["MessageSentAt"])),
                formatUtcToLocalDisplay(getField(["UserRespondAt"])),
                getField(["marked_by_admin_name"]),
                getField(["COUNTRY"]),
                getField(["CITY"]),
                getField(["DEPARTMENT"]),
              ];
            })
          : [];

      console.log("Activity log rows created:", activityLogRows);
      console.log("Activity log rows length:", activityLogRows.length);

      console.log("Creating Excel workbook...");
      console.log("Sheet 1 data - Header:", finalHeader);
      console.log("Sheet 1 data - Row:", finalRow);
      console.log("Sheet 2 data - Header:", activityLogHeader);
      console.log("Sheet 2 data - Rows:", activityLogRows);

      // Create Excel workbook
      const workbook = XLSX.utils.book_new();

      // Add Sheet 1 (Incident Details)
      const detailsWorksheet = XLSX.utils.aoa_to_sheet([finalHeader, finalRow]);
      XLSX.utils.book_append_sheet(
        workbook,
        detailsWorksheet,
        t("incidentDetails"),
      );

      // Add Sheet 2 (Message Activity Log) only for Safety Check incidents (incTypeId === 1)
      if (incTypeId) {
        const activityLogWorksheet = XLSX.utils.aoa_to_sheet([
          activityLogHeader,
          ...(Array.isArray(activityLogRows) && activityLogRows.length > 0
            ? activityLogRows
            : [Array(activityLogHeader.length).fill("")]),
        ]);
        XLSX.utils.book_append_sheet(
          workbook,
          activityLogWorksheet,
          t("userResponses"),
        );
      }

      console.log("Excel workbook created successfully");
      downloadExcel(workbook, buildExportFileName(incident));
      // Hide toast when download completes
      setShowToast(false);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Failed to export incident:", err);
      showError(err, "Error", "Error exporting incident");
      setcsvdataloding(false);
      setShowToast(false);
    }
  };

  const onExportClick = () => {
    if (typeof props.onExport === "function") {
      props.onExport(props.incident);
      return;
    }
    generateExcelAndDownload(props.incident);
  };
  return (
    <>
      <Tooltip
        content={
          csvdataloding
            ? t("generatingExcelFile")
            : hasMessageActivityLog
              ? t("export")
              : t("noLogAvailableToExport")
        }
        relationship="label"
      >
        <Button
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
          }}
          className="incopybtn"
          data-incid={props?.incident?.incId}
          appearance="subtle"
          aria-label={t("export")}
          onClick={(e) => {
            (onExportClick(), e.stopPropagation());
          }}
          icon={
            csvdataloding ? (
              <Spinner
                size="sm"
                style={{ width: "16px", height: "16px", borderWidth: "2px" }}
              />
            ) : (
              <DocumentArrowDown24Regular />
            )
          }
          disabled={
            csvdataloding || !hasMessageActivityLog
              ? true
              : false
          }
        ></Button>
      </Tooltip>
      {showToast && (
        <ToastContainer
          position="top-center"
          className="position-fixed top-0 start-50 translate-middle-x p-3"
          style={{ zIndex: 9999 }}
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <Toast
            onClose={() => setShowToast(false)}
            show={showToast}
            delay={5000}
            autohide
            bg="info"
          >
            <Toast.Body>{t("weArePreparingYourFile")}</Toast.Body>
          </Toast>
        </ToastContainer>
      )}
      <ErrorDialogComponent />
    </>
  );
};

export default ExportIncComp;
