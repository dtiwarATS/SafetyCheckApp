import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  Form,
  Button,
  Alert,
  Stack,
  Row,
  Col,
  Toast,
  ToastContainer,
} from "react-bootstrap";
import { tabConfig } from "../tabConfig";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import axios from "axios";
import { formatedDate } from "../utility/utility";
import {
  tokens,
  Avatar,
  FluentProvider,
  Input,
  Tooltip,
} from "@fluentui/react-components";
import { getTeamMembersByTeamId } from "../service/botService";
import { Send20Filled, Send20Regular, Warning48Regular } from "@fluentui/react-icons";
import { SendingDots } from "./SendingIndicator";
import { useAppContext } from "../context/AppContext";
import { useTranslation } from "../utils/translations";
type needAssistanceType = {
  currentAssistanceData: any;
  userId: string;
  showComment: boolean;
  needassistancetxt: string;
  sosRecipientNames?: string;
  showNeedAssistanceComment: boolean;
  teamid: string;
  showNSSpinner: any;
  showInstantNeedAssistanceMessage: any;
  showAssistanceRequestError?: boolean;
  setShowAssistanceRequestError?: (show: boolean) => void;
};

type userRespHistoryType = {
  assist: any;
  isCurrentrequest?: boolean;
  showComment: boolean;
};
const NeedAssistance: React.FC<needAssistanceType> = (prop) => {
  const userTheme = useTeamsFluentTheme();
  console.log("inside NeedAssistance");

  const { state } = useAppContext();
  const { t } = useTranslation();
  const showCurrentNeedAssistanceComment = prop.showNeedAssistanceComment;
  const showNeedAssistanceCommentRef = useRef(showCurrentNeedAssistanceComment);
  showNeedAssistanceCommentRef.current = showCurrentNeedAssistanceComment;
  const [additionalComment, setComment] = useState<string>("");
  const [OriginalAssistanceData, setoriginalAssistanceData] = useState<any>();
  const [assistanceData, setAssistanceData] = useState<any>();
  const [olderassistanceData, setolderAssistanceData] = useState<any>();
  const [newassistanceData, setnewAssistanceData] = useState<any>();
  const [showComment, setShowComment] = useState<boolean>(false);
  const [showCommentSentNotification, setShowCommentSentNotification] =
    useState(false);
  const [hideTextBox, setHideTextBox] = useState(
    !!prop.currentAssistanceData?.comments?.trim(),
  );
  const hideTextBoxForAssistIdRef = useRef<string | null>(
    prop.currentAssistanceData?.comments?.trim() &&
      prop.currentAssistanceData?.id != null
      ? String(prop.currentAssistanceData.id)
      : null,
  );
  const [showInstantComment, setShowInstantComment] = useState(false);
  const [showInstantResponseComment, setShowInstantResponseComment] =
    useState(false);
  const commentTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const commentSendInFlightRef = useRef(false);
  const [commentNotificationText, setCommentNotificationText] =
    useState<string>("");
  const [sendBtnVariant, setSendBtnVariant] = useState<string>("info");
  const [collapsbutton, setcollapsbutton] = useState(false);
  const currentAssistanceData: any = prop.currentAssistanceData;
  const [updatedCurrentAssistanceData, setUpdatedCurrentAssistanceData] = useState<any>(prop.currentAssistanceData);
  const userId = prop.userId;
  const teamid = prop.teamid;
  // Persist recipient names across refreshes — polling/team-member loads must not blank them.
  const lastSentToNamesByIdRef = useRef<Record<string, string>>({});

  const rememberSentToNames = useCallback((row: any) => {
    if (!row?.id) return row;
    const id = String(row.id);
    const incoming =
      typeof row.sent_to_names === "string" ? row.sent_to_names.trim() : "";
    if (incoming) {
      lastSentToNamesByIdRef.current[id] = row.sent_to_names;
      return row;
    }
    const remembered = lastSentToNamesByIdRef.current[id];
    if (remembered) {
      return { ...row, sent_to_names: remembered };
    }
    return row;
  }, []);

  const mergeAssistanceRow = useCallback(
    (prev: any, next: any) => {
      if (!next) return prev;
      let merged = { ...next };

      // Keep first-responder fields if a stale parent snapshot omits them
      if (prev && String(prev.id) === String(next.id)) {
        if (prev.FIRST_RESPONDER && !next.FIRST_RESPONDER) {
          merged = {
            ...merged,
            FIRST_RESPONDER: prev.FIRST_RESPONDER,
            FIRST_RESPONDER_RESPONDED_AT: prev.FIRST_RESPONDER_RESPONDED_AT,
          };
        }
        const prevNames =
          typeof prev.sent_to_names === "string"
            ? prev.sent_to_names.trim()
            : "";
        const nextNames =
          typeof next.sent_to_names === "string"
            ? next.sent_to_names.trim()
            : "";
        if (!nextNames && prevNames) {
          merged = { ...merged, sent_to_names: prev.sent_to_names };
        }
        // Keep locally submitted comment if a poll/parent snapshot still lacks it
        const prevComments =
          typeof prev.comments === "string" ? prev.comments.trim() : "";
        const nextComments =
          typeof next.comments === "string" ? next.comments.trim() : "";
        if (prevComments && !nextComments) {
          merged = {
            ...merged,
            comments: prev.comments,
            comment_date: prev.comment_date || merged.comment_date,
          };
        }
      }

      return rememberSentToNames(merged);
    },
    [rememberSentToNames],
  );

  // Fetch team members data for GenerateAssistanceMessage / first-responder cards
  const [teamMembersData, setTeamMembersData] = useState<any[]>([]);

  useEffect(() => {
    const loadTeamMembers = async () => {
      if (userId||teamid  ) {
        try {
          const members = await getTeamMembersByTeamId(teamid, userId, (freshData) => {
            if (freshData && Array.isArray(freshData)) {
              console.log("✅ Team members updated with fresh data from DB");
              setTeamMembersData(freshData);
            }
          });
          if (members && Array.isArray(members)) {
            setTeamMembersData(members);
            console.log(
              "✅ Team members loaded for NeedAssistance:",
              members.length
            );
          } else {
            console.warn("⚠️ Team members data is not an array:", members);
            // Fallback to allTenantUsers if team members not available
            setTeamMembersData(state.allTenantUsers || []);
          }
        } catch (error) {
          console.error(
            "Error loading team members for NeedAssistance:",
            error
          );
          // Fallback to allTenantUsers on error
          setTeamMembersData(state.allTenantUsers || []);
        }
      }
    };
    loadTeamMembers();
  }, [teamid, userId, state.allTenantUsers]);

  const getAssistanceData = useCallback(
    (filterCurrentAssistanceData = false, isAutoRefresh = false) => {
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/getAssistanceData/?&userId=${userId}`;

      axios.get(url).then(async (res) => {
        if (res && res.data) {
          const allRows = Array.isArray(res.data) ? res.data : [];
          const currentId =
            currentAssistanceData?.id != null
              ? String(currentAssistanceData.id)
              : null;

          // Always resolve the current SOS from the full list (before filtering).
          // Accept updates FIRST_RESPONDER on this row — if we filter it out first,
          // or compare ids with === (number vs string), the handling card never appears.
          if (currentId) {
            const latestVersion = allRows.find(
              (item: any) => String(item?.id) === currentId,
            );
            if (latestVersion) {
              console.log("SOS row refresh:", {
                id: latestVersion.id,
                FIRST_RESPONDER: latestVersion.FIRST_RESPONDER,
                FIRST_RESPONDER_RESPONDED_AT:
                  latestVersion.FIRST_RESPONDER_RESPONDED_AT,
                sent_to_names: latestVersion.sent_to_names,
              });
              setUpdatedCurrentAssistanceData((prev: any) =>
                mergeAssistanceRow(prev, latestVersion),
              );
            } else if (currentAssistanceData) {
              console.warn(
                "Current SOS id not found in getAssistanceData results:",
                currentId,
                "rowCount:",
                allRows.length,
              );
              setUpdatedCurrentAssistanceData((prev: any) =>
                mergeAssistanceRow(prev, currentAssistanceData),
              );
            }
          } else if (currentAssistanceData) {
            setUpdatedCurrentAssistanceData((prev: any) =>
              mergeAssistanceRow(prev, currentAssistanceData),
            );
          }

          // Older-message list may omit the in-progress request
          let nsData = allRows;
          if (filterCurrentAssistanceData && currentId) {
            nsData = allRows.filter(
              (item: any) => String(item?.id) !== currentId,
            );
          }

          if (nsData != null && nsData.length > 0) {
            const last5Records = nsData.slice(-1);
            setoriginalAssistanceData(nsData);
            setnewAssistanceData(last5Records);
          } else {
            setoriginalAssistanceData(nsData);
            setnewAssistanceData(nsData || []);
          }

          // Don't blank the active SOS thread: a slow initial fetch used to set
          // showComment=false after create success and wipe the recipient names UI.
          if (
            !isAutoRefresh &&
            !showNeedAssistanceCommentRef.current &&
            !currentAssistanceData?.id
          ) {
            setShowComment(false);
          }
        }
        if (bottomRef.current) {
          bottomRef.current.scrollTop = bottomRef.current.scrollHeight;
        }
      });
    },
    [userId, currentAssistanceData, mergeAssistanceRow],
  );
  const formatTeamsLike = (inputDate: any) => {

    
    let parsed = new Date(inputDate);
     // Check for SQL datetime format: YYYY-MM-DD HH:mm:ss.SSS
  const sqlDateRegex =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/;

  if (
    typeof inputDate === "string" &&
    sqlDateRegex.test(inputDate)
  ) {
    // Force UTC parsing
    parsed = new Date(inputDate.replace(" ", "T") + "Z");
  } else {
    parsed = new Date(inputDate);
  }
    if (isNaN(parsed.getTime())) {
      return inputDate ?? "";
    }

    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const startOfInput = new Date(
      parsed.getFullYear(),
      parsed.getMonth(),
      parsed.getDate()
    );

    const msPerDay = 24 * 60 * 60 * 1000;
    const dayDiff = Math.floor(
      (startOfToday.getTime() - startOfInput.getTime()) / msPerDay
    );

    if (dayDiff === 0) {
      return parsed.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
    }
    if (dayDiff === 1) {
      const timePart = parsed.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
      return `Yesterday ${timePart}`;
    }
    if (dayDiff < 7) {
      return parsed.toLocaleDateString([], { weekday: "long" });
    }

    const datePart = parsed.toLocaleDateString([], {
      month: "numeric",
      day: "numeric",
    });
    const timePart = parsed.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    return `${datePart} ${timePart}`;
  };

  useEffect(() => {
    const runAsyncTasks = async () => {
      getAssistanceData();
    };
    runAsyncTasks();
  }, []);

  var bottomRef: any = useRef(null);

  useEffect(() => {
    // whenever data changes, scroll down
    if (bottomRef.current) {
      bottomRef.current.scrollTop = bottomRef.current.scrollHeight;
    }
  }, [bottomRef, showComment]);
  useEffect(() => {
    if (currentAssistanceData != null) {
      const assistId =
        currentAssistanceData.id != null
          ? String(currentAssistanceData.id)
          : null;
      setUpdatedCurrentAssistanceData((prev: any) =>
        mergeAssistanceRow(prev, currentAssistanceData),
      );
      // Refresh from DB (include current row) so FIRST_RESPONDER appears after accept
      getAssistanceData(false, true);
      setSendBtnVariant("info");
      setShowComment(prop.showComment);
      if (
        currentAssistanceData?.comments?.trim() ||
        (assistId && hideTextBoxForAssistIdRef.current === assistId)
      ) {
        setHideTextBox(true);
        if (assistId) {
          hideTextBoxForAssistIdRef.current = assistId;
        }
      } else {
        setHideTextBox(false);
        hideTextBoxForAssistIdRef.current = null;
      }
      if (bottomRef.current) {
        bottomRef.current.scrollTop = bottomRef.current.scrollHeight;
      }
    } else {
      // Prop cleared (navigating away / starting a new SOS): drop any cached request
      setUpdatedCurrentAssistanceData(null);
      setShowComment(false);
      setHideTextBox(false);
      hideTextBoxForAssistIdRef.current = null;
    }
  }, [currentAssistanceData]);

  // Auto-refresh getAssistanceData so first-responder accept appears in the chat.
  useEffect(() => {
    if (updatedCurrentAssistanceData?.comments?.trim()) {
      clearCommentTypingState();
      setHideTextBox(true);
      if (updatedCurrentAssistanceData?.id != null) {
        hideTextBoxForAssistIdRef.current = String(
          updatedCurrentAssistanceData.id,
        );
      }
    }
  }, [updatedCurrentAssistanceData?.comments, clearCommentTypingState]);

  // Poll faster while waiting for FIRST_RESPONDER; slow down after accept/close.
  useEffect(() => {
    const waitingForResponder =
      updatedCurrentAssistanceData?.id &&
      !updatedCurrentAssistanceData?.FIRST_RESPONDER &&
      !updatedCurrentAssistanceData?.closed_at;
    const intervalMs = waitingForResponder ? 3000 : 10000;

    const intervalId = setInterval(() => {
      getAssistanceData(false, true); // Pass true for isAutoRefresh
    }, intervalMs);

    return () => {
      clearInterval(intervalId);
    };
  }, [
    getAssistanceData,
    updatedCurrentAssistanceData?.id,
    updatedCurrentAssistanceData?.FIRST_RESPONDER,
    updatedCurrentAssistanceData?.closed_at,
  ]);

  const clearCommentTypingState = useCallback(() => {
    if (commentTypingTimeoutRef.current) {
      clearTimeout(commentTypingTimeoutRef.current);
      commentTypingTimeoutRef.current = null;
    }
    setShowInstantComment(false);
    setShowInstantResponseComment(false);
    commentSendInFlightRef.current = false;
  }, []);

  const beginInstantCommentSend = useCallback(() => {
    commentSendInFlightRef.current = true;
    setShowInstantComment(true);
    setShowInstantResponseComment(false);
    if (commentTypingTimeoutRef.current) {
      clearTimeout(commentTypingTimeoutRef.current);
    }
    commentTypingTimeoutRef.current = setTimeout(() => {
      // Only show typing dots if the API has not finished yet
      if (commentSendInFlightRef.current) {
        setShowInstantResponseComment(true);
      }
    }, 1000);
  }, []);

  const onAdditionalComment = () => {
    const assistData = updatedCurrentAssistanceData || currentAssistanceData;
    if (additionalComment != null && additionalComment != "" && assistData) {
      setSendBtnVariant("info");
      const ts = formatedDate("MM-dd-yyyy hh:mm tt", undefined, true);
      const url = `${tabConfig.serviceUrl}/areyousafetabhandler/addCommentToAssistance/?userAadObjId=${userId}&assistId=${assistData.id}&userId=${assistData.user_id}&ts=${ts}&teamid=${teamid}`;
      axios
        .put(url, { comment: additionalComment })
        .then((res) => {
          if (res?.data) {
            setCommentNotificationText("The additional comments have been sent");
          }
          // Optimistically attach comment so history can show "Got it..." and clear dots
          setUpdatedCurrentAssistanceData((prev: any) =>
            prev
              ? {
                  ...prev,
                  comments: additionalComment,
                  comment_date:
                    prev.comment_date ||
                    new Date().toISOString().replace("T", " ").replace("Z", ""),
                }
              : prev,
          );
          setHideTextBox(true);
          if (assistData?.id != null) {
            hideTextBoxForAssistIdRef.current = String(assistData.id);
          }
          clearCommentTypingState();
          getAssistanceData();
          setSendBtnVariant("primary");
        })
        .catch(() => {
          clearCommentTypingState();
          setSendBtnVariant("primary");
        });
    } else {
      getAssistanceData();
    }
  };

  const onCancelClick = () => {
    getAssistanceData();
    setShowComment(false);
  };

  const handleCommentChange = (evt) => {
    if (evt.target.value.trim().length === 0) return;
    setComment(evt.target.value);
    if (evt.target.value.trim().length === 0) {
      setSendBtnVariant("info");
    } else {
      setSendBtnVariant("primary");
    }
  };
  const [buttonchangemessagetext, setbuttonchangemessagetext] =
    useState(t("showMore"));
  const Onclickshowmessage = () => {
    var newcounter = counter + 50;
    setbtnchnagecolorforshowless("primary");
    setcounter(newcounter);
    setAssistanceData(OriginalAssistanceData);
    setshowNeedAsssistanceMessage(true);

    if (newcounter >= olderassistanceData.length) {
      //setbuttonchangemessagetext("No more messages");
      setbtnchangecolor("light disabled");
      setnomoremessagelable(t("noMoreMessages"));
    }

    //sethidemessage(false);
  };

  const onclickhidenessage = () => {
    setshowNeedAsssistanceMessage(false);
    setnomoremessagelable("");
    setbtnchangecolor("primary");
    setbtnchnagecolorforshowless("primary");
    setbtnchnagecolorforshowless("light disabled");
  };
  const parseRecipientNames = (raw: string): string[] => {
    if (!raw) return [];
    const names: string[] = [];
    String(raw)
      .replace(/^\n+/g, "")
      .trim()
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line) => {
        const withoutTeam = line.includes(" - ")
          ? line.slice(line.indexOf(" - ") + 3)
          : line;
        withoutTeam
          .replace(/\.\s*$/, "")
          .split(/\s+and\s+|,\s*/)
          .map((n) => n.trim())
          .filter(Boolean)
          .forEach((n) => {
            if (!names.some((x) => x.toLowerCase() === n.toLowerCase())) {
              names.push(n);
            }
          });
      });
    return names;
  };

  const findMemberForRecipient = (name: string, id?: string) => {
    const directory = [
      ...(teamMembersData || []),
      ...(state.allTenantUsers || []),
      ...(state.emergencyContacts || []),
      ...(state.adminList || []),
    ];
    const nameNeedle = String(name || "").trim().toLowerCase();
    const idNeedle = String(id || "").trim().toLowerCase();

    return directory.find((m) => {
      const memberName = String(m?.title || m?.user_name || "")
        .trim()
        .toLowerCase();
      if (nameNeedle && memberName === nameNeedle) return true;
      if (!idNeedle) return false;
      const ids = [
        m?.value,
        m?.user_id,
        m?.userAadObjId,
        m?.user_aadobject_id,
      ];
      return ids.some(
        (c) => c != null && String(c).trim().toLowerCase() === idNeedle,
      );
    });
  };

  const renderRecipientNameLink = (name: string, key: string, member?: any) => {
    const displayName = String(name || "").trim();
    if (!displayName) return null;
    const email =
      typeof member?.email === "string" ? member.email.trim() : "";
    const aad = String(
      member?.userAadObjId || member?.user_aadobject_id || "",
    ).trim();
    const usersParam = email || aad;
    const nameStyle = {
      color: tokens.colorBrandForegroundLink,
      textDecoration: "none",
      fontWeight: 600,
    } as const;

    if (usersParam) {
      return (
        <b key={key}>
          <a
            style={nameStyle}
            href={`https://teams.microsoft.com/l/chat/0/0?users=${encodeURIComponent(usersParam)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {displayName}
          </a>
        </b>
      );
    }
    return (
      <b key={key} style={nameStyle}>
        {displayName}
      </b>
    );
  };

  const joinNameNodes = (nodes: any[]) => {
    if (nodes.length === 0) return null;
    if (nodes.length === 1) return <>{nodes[0]}</>;
    if (nodes.length === 2) {
      return (
        <>
          {nodes[0]} and {nodes[1]}
        </>
      );
    }
    const result: any[] = [];
    nodes.forEach((node, index) => {
      if (index === nodes.length - 1) {
        result.push(<span key={`and-${index}`}> and </span>);
      } else if (index > 0) {
        result.push(<span key={`comma-${index}`}>, </span>);
      }
      result.push(node);
    });
    return <>{result}</>;
  };

  const GenerateAssistanceMessage = (props) => {
    const ids = (props.idsString || "")
      .split(",")
      .map((id) => String(id || "").trim())
      .filter((id) => id.length > 0);
    const names = parseRecipientNames(props.adminsName || "");

    const fromNames = names
      .map((name, index) =>
        renderRecipientNameLink(
          name,
          `name-${index}-${name}`,
          findMemberForRecipient(name, ids[index]),
        ),
      )
      .filter(Boolean);

    if (fromNames.length > 0) {
      return joinNameNodes(fromNames);
    }

    const fromIds = ids
      .map((id, index) => {
        const member = findMemberForRecipient("", id);
        const name = String(
          member?.title || member?.user_name || "",
        ).trim();
        return renderRecipientNameLink(name, `id-${index}-${id}`, member);
      })
      .filter(Boolean);

    return joinNameNodes(fromIds);
  };

  const [btnchangecolor, setbtnchangecolor] = useState("primary");
  const [btnchnagecolorforshowless, setbtnchnagecolorforshowless] =
    useState("primary");

  const [showNeedAsssistanceMessage, setshowNeedAsssistanceMessage] =
    useState(false);
  const [counter, setcounter] = useState(0);

  const [nomoremessagelable, setnomoremessagelable] = useState("");

  const UserResponseHistory = (props: userRespHistoryType) => {
    if (bottomRef.current) {
      bottomRef.current.scrollTop = bottomRef.current.scrollHeight;
    }
    const assist = props.assist;
    const showComment = props.showComment;
    if (showComment && assist?.comments?.trim().length > 0) {
      console.log("UserResponseHistory -> ", { showComment });
      clearCommentTypingState();
    }

    // Helper function to get timestamp as number for comparison
    const getTimestamp = (dateString: string | null | undefined): number => {
      if (!dateString) return 0;
      try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) {
          console.warn("Invalid date string:", dateString);
          return 0;
        }
        return date.getTime();
      } catch (error) {
        console.error("Error parsing date:", dateString, error);
        return 0;
      }
    };

    const requestedDate = assist.requested_date;
    const hasComment = showComment && assist?.comments?.trim().length > 0;
    const commentDate = hasComment ? assist.comment_date : null;
    const hasFirstResponder = !!(
      assist.FIRST_RESPONDER && String(assist.FIRST_RESPONDER).trim()
    );
    const firstResponderDate = hasFirstResponder ? assist.FIRST_RESPONDER_RESPONDED_AT : null;

    // Debug: Log the assist object to see what properties are available
    console.log("Assist object:", {
      hasComment,
      hasFirstResponder,
      commentDate,
      firstResponderDate,
      comment_date: assist.comment_date,
      FIRST_RESPONDER_RESPONDED_AT: assist.FIRST_RESPONDER_RESPONDED_AT,
      FIRST_RESPONDER: assist.FIRST_RESPONDER
    });

    // Determine if first responder responded before or after comment
    // Compare timestamps: if FIRST_RESPONDER_RESPONDED_AT < comment_date, show first responder before comment
    let firstResponderBeforeComment = false;
    if (hasFirstResponder) {
      if (!hasComment) {
        // If no comment exists, show first responder right after "Your request has been sent to..."
        firstResponderBeforeComment = true;
      } else if (commentDate && firstResponderDate) {
        const commentTimestamp = getTimestamp(commentDate);
        const firstResponderTimestamp = getTimestamp(firstResponderDate);
        
        // Debug logging with detailed time breakdown
        const commentDateObj = commentTimestamp > 0 ? new Date(commentTimestamp) : null;
        const firstResponderDateObj = firstResponderTimestamp > 0 ? new Date(firstResponderTimestamp) : null;
        
        console.log("Timestamp comparison (with seconds/milliseconds):", {
          commentDate,
          firstResponderDate,
          commentTimestamp,
          firstResponderTimestamp,
          commentTime: commentDateObj ? commentDateObj.toISOString() : "invalid",
          firstResponderTime: firstResponderDateObj ? firstResponderDateObj.toISOString() : "invalid",
          commentSeconds: commentDateObj ? `${commentDateObj.getHours()}:${commentDateObj.getMinutes()}:${commentDateObj.getSeconds()}.${commentDateObj.getMilliseconds()}` : "invalid",
          firstResponderSeconds: firstResponderDateObj ? `${firstResponderDateObj.getHours()}:${firstResponderDateObj.getMinutes()}:${firstResponderDateObj.getSeconds()}.${firstResponderDateObj.getMilliseconds()}` : "invalid",
          isBefore: firstResponderTimestamp < commentTimestamp,
          comparison: `${firstResponderTimestamp} < ${commentTimestamp} = ${firstResponderTimestamp < commentTimestamp}`,
          timeDifferenceMs: firstResponderTimestamp > 0 && commentTimestamp > 0 ? firstResponderTimestamp - commentTimestamp : 0,
          timeDifferenceSec: firstResponderTimestamp > 0 && commentTimestamp > 0 ? (firstResponderTimestamp - commentTimestamp) / 1000 : 0
        });
        
        // Only set to true if both timestamps are valid and first responder responded BEFORE comment
        // We compare at millisecond precision
        if (firstResponderTimestamp > 0 && commentTimestamp > 0) {
          // Compare timestamps: if firstResponderTimestamp < commentTimestamp, first responder came first
          firstResponderBeforeComment = firstResponderTimestamp < commentTimestamp;
          console.log("Final decision - firstResponderBeforeComment:", firstResponderBeforeComment, 
            `(First responder at ${firstResponderTimestamp}, Comment at ${commentTimestamp})`);
        } else {
          console.warn("Invalid timestamps - comment:", commentTimestamp, "firstResponder:", firstResponderTimestamp);
        }
      } else {
        console.warn("Missing dates - commentDate:", commentDate, "firstResponderDate:", firstResponderDate);
      }
    }
    
    console.log("Final firstResponderBeforeComment:", firstResponderBeforeComment, "hasComment:", hasComment, "hasFirstResponder:", hasFirstResponder);

    // Helper function to render first responder message
    const renderFirstResponderMessage = () => {
      if (!assist.FIRST_RESPONDER) return null;

      const firstResponderMember = teamMembersData.find((m) => {
        const memberAad = String(
          m?.user_aadobject_id ?? m?.userAadObjId ?? m?.value ?? "",
        ).trim();
        return (
          memberAad.length > 0 &&
          memberAad.toLowerCase() ===
            String(assist?.FIRST_RESPONDER || "")
              .trim()
              .toLowerCase()
        );
      });

      const firstResponderName = firstResponderMember
        ? firstResponderMember?.title || firstResponderMember?.user_name
        : assist.first_responder || assist.FIRST_RESPONDER;

      const firstResponderDate = assist.FIRST_RESPONDER_RESPONDED_AT;

      return (
        <div
          key="first-responder"
          style={{
            display: "flex",
            alignItems: "flex-start",
            marginBottom: "18px",
          }}
        >
          <Tooltip content="Safety Check" relationship="label">
            <Avatar
              image={{
                src: "https://safetycheck.in/img/SBLogo.jfif",
              }}
              size={32}
              name="Safety Check"
              style={{ marginRight: "7px", marginTop: "30px" }}
            />
          </Tooltip>
          <div>
            <div style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginBottom: 2 }}>
              Safety Check&nbsp;&nbsp;{formatTeamsLike(firstResponderDate)}
            </div>
            <Alert
              key={assist.id}
              style={{
                backgroundColor: tokens.colorNeutralBackground3,
                width: "fit-content",
              }}
              className="user-na-history user-na-history-recdata"
            >
              <Row style={{ flexDirection: "column" }}>
                <Col className="user-na-history-text fontfamily">
                  {firstResponderMember && firstResponderMember.email ? (
                    <>
                      <b>
                        <a
                          style={{
                            color: tokens.colorBrandForegroundLink,
                            textDecoration: "none",
                          }}
                          href={`https://teams.microsoft.com/l/chat/0/0?users=${firstResponderMember.email}`}
                        >
                          {firstResponderName}
                        </a>
                      </b>{" "}
                    </>
                  ) : (
                    <b>{firstResponderName}{" "}</b>
                  )}
                  {t("isHandlingYourSOSRequest")}
                </Col>
                {firstResponderMember && firstResponderMember.email && (
                  <Col className="user-na-history-text" style={{ marginTop: "8px", display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        window.open(
                          `https://teams.microsoft.com/l/chat/0/0?users=${firstResponderMember.email}`,
                          "_blank"
                        );
                      }}
                      style={{
                        backgroundColor: "#4f52b2",
                        borderColor: "#4f52b2",
                        fontSize: "14px",
                        fontWeight:600,
                        padding: "4px 12px",
                      }}
                    >
                      {t("chatFirstName").replace("{name}", firstResponderName)}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => {
                        window.open(
                          `https://teams.microsoft.com/l/call/0/0?users=${firstResponderMember.email}`,
                          "_blank"
                        );
                      }}
                      style={{
                        backgroundColor: "#4f52b2",
                        borderColor: "#4f52b2",
                        fontSize: "14px",
                        fontWeight:600,
                        padding: "4px 12px",
                      }}
                    >
                      {t("callFirstName").replace("{name}", firstResponderName)}
                    </Button>
                  </Col>
                )}
                <Col className="user-na-history-text"></Col>
              </Row>
            </Alert>
          </div>
        </div>
      );
    };

    return (
      <>
        {/* 1. User "I need assistance" message */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            marginBottom: "18px",
          }}
        >
          <div>
            <div
              className="fontfamily"
              style={{
                fontSize: 12,
                color: tokens.colorNeutralForeground2,
                marginBottom: 2,
                textAlign: "end",
              }}
            >
              {formatTeamsLike(requestedDate)}
            </div>
            <Alert
              key={assist.id}
              style={{
                backgroundColor: tokens.colorNeutralBackground3,
                width: "fit-content",
                border: "none",
              }}
              className="user-na-history"
            >
              <Row style={{ flexDirection: "column" }}>
                <Col className="user-na-history-text">{t("iNeedAssistance")} </Col>
                <Col className="user-na-history-text"></Col>
              </Row>
            </Alert>
          </div>
        </div>

        {/* 2. System "Your request has been sent to..." message */}
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            marginBottom: "18px",
          }}
        >
          <Tooltip content="Safety Check" relationship="label">
            <Avatar
              image={{
                src: "https://safetycheck.in/img/SBLogo.jfif",
              }}
              size={32}
              name="Safety Check"
              style={{ marginRight: "7px", marginTop: "30px" }}
            />
          </Tooltip>
          <div>
            <div style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginBottom: 2 }}>
              Safety Check&nbsp;&nbsp;{formatTeamsLike(requestedDate)}
            </div>
            <Alert
              key={assist.id}
              style={{
                backgroundColor: tokens.colorNeutralBackground3,
                width: "fit-content",
              }}
              className="user-na-history user-na-history-recdata"
            >
              <Row style={{ flexDirection: "column" }}>
                <Col className="user-na-history-text fontfamily">
                  {t("yourRequestForAssistanceHasBeenSentTo")}{" "}
                  <GenerateAssistanceMessage
                    idsString={assist.sent_to_ids}
                    adminsName={
                      assist.sent_to_names ||
                      (assist?.id != null
                        ? lastSentToNamesByIdRef.current[String(assist.id)]
                        : "") ||
                      prop.sosRecipientNames ||
                      ""
                    }
                  />
                  <br />
                  {t("ifThisIsAnEmergencyCallYourLocalEmergencyNumberPleaseDoNotWaitForSomeoneToReachOutToYou")}
                </Col>
                <Col className="user-na-history-text"></Col>
              </Row>
            </Alert>
          </div>
        </div>

        {/* 3. First responder message (if admin responded BEFORE comment) */}
        {hasFirstResponder && firstResponderBeforeComment && renderFirstResponderMessage()}

        {/* 4. User comment message (if exists) */}
        {hasComment && (
          <>
            <div
              className="fontfamily"
              style={{
                display: "flex",
                justifyContent: "flex-end",
                alignItems: "flex-end",
                marginBottom: "10px",
                flexDirection: "column",
              }}
            >
              <div style={{ textAlign: "right", fontSize: 12, color: "#888" }}>
                <div
                  style={{
                    fontSize: 12,
                    color: tokens.colorNeutralForeground2,
                    marginBottom: 2,
                    marginRight: "4px",
                  }}
                >
                  {formatTeamsLike(assist.comment_date)}
                </div>
              </div>
              <Alert
                key={assist.id}
                style={{
                  backgroundColor: tokens.colorNeutralBackground3,
                  width: "fit-content",
                  maxWidth: "70%",
                  border: "none",
                  marginLeft: "8px",
                  wordWrap: "break-word",
                }}
                className="user-na-history"
              >
                <Row style={{ flexDirection: "column" }}>
                  <Col className="user-na-history-text">{assist.comments}</Col>
                </Row>
              </Alert>
            </div>

            {/* 5. System "Got it! I've shared your details with the team" message */}
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                marginBottom: "18px",
              }}
            >
              <Tooltip content="Safety Check" relationship="label">
                <Avatar
                  image={{
                    src: "https://safetycheck.in/img/SBLogo.jfif",
                  }}
                  size={32}
                  name="Safety Check"
                  style={{ marginRight: "7px", marginTop: "20.1px" }}
                />
              </Tooltip>
              <div>
                <div style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginBottom: 2 }}>
                  Safety Check&nbsp;&nbsp;{formatTeamsLike(assist.comment_date)}
                </div>
                <Alert
                  key={assist.id}
                  style={{
                    backgroundColor: tokens.colorNeutralBackground3,
                    width: "fit-content",
                  }}
                  className="user-na-history user-na-history-recdata"
                >
                  <Row style={{ flexDirection: "column" }}>
                    <Col className="user-na-history-text fontfamily">
                      {t("gotItIveSharedYourDetailsWithTheTeam")}
                    </Col>
                    <Col className="user-na-history-text"></Col>
                  </Row>
                </Alert>
              </div>
            </div>
          </>
        )}

        {/* 6. First responder message (if admin responded AFTER comment or if no comment exists) */}
        {hasFirstResponder && !firstResponderBeforeComment && renderFirstResponderMessage()}
      </>
    );
  };

  return (
    <div
      style={{
        height: "100%",
        minHeight: 0,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <FluentProvider
        theme={userTheme}
        style={{ flex: 1, minHeight: 0, height: "100%" }}
      >
        <div
          style={{
            height: "100%",
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
        {prop.showAssistanceRequestError && (

          <div
                        style={{
                          padding: "40px 20px",
                          color: tokens.colorNeutralForeground2,
                          border: "1px solid " + tokens.colorNeutralStroke1,
                          borderRadius: "8px",
                          backgroundColor: tokens.colorNeutralBackground3,
                          maxWidth: "660px",
                          margin: "40px auto",
                          boxShadow: "0 2px 4px rgba(0,0,0,0.05)",
                          textAlign: "center",
                        }}
                      >
                        <div
                          style={{
                            fontSize: "48px",
                            color: "#9ca3af",
                            marginBottom: "16px",
                          }}
                        >
                          <Warning48Regular />
                        </div>
                         <p
                           style={{
                             fontSize: "20px",
                             marginBottom: "8px",
                             fontWeight: "600",
                           }}
                         >
                           {t("unableToSendSOSAlert")}
                         </p>
                        
                           <p style={{ fontSize: "15px", color: "#999", margin: 0 }}>
                            {t("noRespondersAssigned")}<br />
                            {t("pleaseAddResponderInSettings")} <strong>{t("settingsAlertRecipients")}</strong>.
                           </p>
                        
                      </div>
        )}
        {!prop.showAssistanceRequestError && (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              ref={bottomRef}
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                padding: "10px",
              }}
            >
          {/* Display only currentAssistanceData - but not if it's being shown separately below */}
          {updatedCurrentAssistanceData &&
            updatedCurrentAssistanceData.id &&
            !(showComment && showCurrentNeedAssistanceComment) && (
              <Stack gap={2} className="mt-3">
                <UserResponseHistory
                  assist={updatedCurrentAssistanceData}
                  key={updatedCurrentAssistanceData.id}
                  showComment={true}
                />
              </Stack>
            )}
          {prop.showInstantNeedAssistanceMessage && (
            <>
              <div
                className="fontfamily"
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: "18px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      color: tokens.colorNeutralForeground2,
                      marginBottom: 2,
                      textAlign: "end",
                    }}
                  >
                    {formatedDate("hh:mm tt", undefined, true)}
                  </div>
                  <Alert
                    // key={assist.id}
                    style={{
                      backgroundColor: tokens.colorNeutralBackground3,
                      width: "fit-content",
                      border: "none",
                      // left: "42%",  // REMOVE this line!
                      // display: `${currentIndex > 0 ? "block" : "none"}`,
                    }}
                    className="user-na-history"
                  >
                    <Row style={{ flexDirection: "column" }}>
                      {/* <Col className="user-na-history-date">
                  {assist.requested_date}{" "}
                </Col> */}
                      <Col className="user-na-history-text">
                        {t("iNeedAssistance")}{" "}
                      </Col>
                      <Col className="user-na-history-text"></Col>
                    </Row>
                  </Alert>
                </div>
              </div>
              {prop.showNSSpinner && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    marginBottom: "18px",
                  }}
                >
                  {/* Avatar/Badge */}
                  <Tooltip content="Safety Check" relationship="label">
                    <Avatar
                      image={{
                        // getBlobUrl(
                        src: "https://safetycheck.in/img/SBLogo.jfif", //),
                      }}
                      //color=""
                      size={32}
                      name="Safety Check"
                      style={{ marginRight: "7px", marginTop: "30px" }}
                    />
                  </Tooltip>
                  <div>
                    {/* Name and time above bubble */}
                    <div
                      style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginBottom: 2 }}
                    >
                      Safety Check&nbsp;&nbsp;
                      {formatTeamsLike(new Date())}
                    </div>
                    <Alert
                      key={"assist.id"}
                      style={{
                        backgroundColor: tokens.colorNeutralBackground3,
                        width: "702px",
                        height: "40px",
                        // display: `${currentIndex > 0 ? "block" : "none"}`,
                      }}
                      className="user-na-history user-na-history-recdata"
                    >
                      <Row style={{ flexDirection: "column" }}>
                        <Col className="user-na-history-text fontfamily">
                          <SendingDots></SendingDots>
                        </Col>
                        <Col className="user-na-history-text"></Col>
                      </Row>
                    </Alert>
                  </div>
                </div>
              )}
            </>
          )}
          {showNeedAsssistanceMessage &&
            olderassistanceData !== undefined &&
            olderassistanceData.length > 0 && (
              <Stack gap={2} className="mt-3">
                {olderassistanceData.map((assist, index) => {
                  if (index < counter) {
                    return (
                      <UserResponseHistory
                        assist={assist}
                        key={index}
                        showComment={true}
                        //index={index}
                      />
                    );
                  }
                })}
              </Stack>
            )}
          {showComment &&
            updatedCurrentAssistanceData &&
            showCurrentNeedAssistanceComment && (
              <div
                className="container fontfamily"
                style={{ paddingLeft: "0" }}
              >
                <UserResponseHistory
                  assist={updatedCurrentAssistanceData}
                  isCurrentrequest={true}
                  showComment={
                    !!updatedCurrentAssistanceData?.comments?.trim()
                  }
                />
              </div>
            )}
          {showInstantComment && (
            <>
              <div
                className="fontfamily"
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginBottom: "18px",
                  padding: "0 10px",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      color: tokens.colorNeutralForeground2,
                      marginBottom: 2,
                      textAlign: "end",
                    }}
                  >
                    {formatedDate("hh:mm tt", undefined, true)}
                  </div>
                  <Alert
                    // key={assist.id}
                    style={{
                      backgroundColor: tokens.colorNeutralBackground3,
                      width: "fit-content",
                      border: "none",
                      // left: "42%",  // REMOVE this line!
                      // display: `${currentIndex > 0 ? "block" : "none"}`,
                    }}
                    className="user-na-history"
                  >
                    <Row style={{ flexDirection: "column" }}>
                      {/* <Col className="user-na-history-date">
                  {assist.requested_date}{" "}
                </Col> */}
                      <Col className="user-na-history-text">
                        {additionalComment}
                      </Col>
                      <Col className="user-na-history-text"></Col>
                    </Row>
                  </Alert>
                </div>
              </div>
              {showInstantResponseComment && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    marginBottom: "18px",
                  }}
                >
                  {/* Avatar/Badge */}
                  <Tooltip content="Safety Check" relationship="label">
                    <Avatar
                      image={{
                        // getBlobUrl(
                        src: "https://safetycheck.in/img/SBLogo.jfif", //),
                      }}
                      //color=""
                      size={32}
                      name="Safety Check"
                      style={{ marginRight: "7px", marginTop: "30px" }}
                    />
                  </Tooltip>
                  <div>
                    {/* Name and time above bubble */}
                    <div
                      style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginBottom: 2 }}
                    >
                      Safety Check&nbsp;&nbsp;
                      {formatTeamsLike(new Date())}
                    </div>
                    <Alert
                      key={"assist.id"}
                      style={{
                        backgroundColor: tokens.colorNeutralBackground3,
                        width: "702px",
                        height: "40px",
                        // display: `${currentIndex > 0 ? "block" : "none"}`,
                      }}
                      className="user-na-history user-na-history-recdata"
                    >
                      <Row style={{ flexDirection: "column" }}>
                        <Col className="user-na-history-text fontfamily">
                          <SendingDots></SendingDots>
                        </Col>
                        <Col className="user-na-history-text"></Col>
                      </Row>
                    </Alert>
                  </div>
                </div>
              )}
            </>
          )}
          <ToastContainer
            className="p-3"
            position="top-center"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <Toast
              onClose={() => setShowCommentSentNotification(false)}
              show={showCommentSentNotification}
              delay={3000}
              bg="info"
              autohide
            >
              <Toast.Body>{commentNotificationText}</Toast.Body>
            </Toast>
          </ToastContainer>{" "}
          <Form className="mt-3">
            <Form.Label style={{ fontSize: "18px" }}>
              {nomoremessagelable}
            </Form.Label>
          </Form>
            </div>
            {showComment &&
              updatedCurrentAssistanceData &&
              showCurrentNeedAssistanceComment &&
              !showInstantComment &&
              !hideTextBox &&
              !updatedCurrentAssistanceData?.comments?.trim() && (
                <div
                  style={{
                    flexShrink: 0,
                    width: "100%",
                    padding: "0 10px 16px",
                    boxSizing: "border-box",
                    position: "relative",
                  }}
                >
                  <Input
                    className="needassistanceinput"
                    autoFocus={true}
                    placeholder={t("typeAdditionalDetailsHere")}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        beginInstantCommentSend();
                        onAdditionalComment();
                      }
                    }}
                    contentAfter={
                      <>
                        <button
                          type="button"
                          aria-label={t("send") || "Send"}
                          onClick={() => {
                            beginInstantCommentSend();
                            onAdditionalComment();
                          }}
                          style={{
                            position: "absolute",
                            right: "6px",
                            top: "6px",
                            width: 34,
                            height: 34,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: "transparent",
                            border: 0,
                            padding: 0,
                            cursor: "pointer",
                            color: "inherit",
                          }}
                        >
                          <span className="icon-default" aria-hidden="true">
                            <Send20Regular />
                          </span>
                          <span className="icon-hover" aria-hidden="true">
                            <Send20Filled />
                          </span>
                        </button>
                      </>
                    }
                    style={{
                      width: "100%",
                      maxWidth: "100%",
                      boxSizing: "border-box",
                    }}
                    id="txtAdditionalComments"
                    onChange={handleCommentChange}
                  />
                </div>
              )}
          </div>
        )}
        </div>
      </FluentProvider>
    </div>
  );
};

NeedAssistance.displayName = "NeedAssistance";

export default NeedAssistance;
