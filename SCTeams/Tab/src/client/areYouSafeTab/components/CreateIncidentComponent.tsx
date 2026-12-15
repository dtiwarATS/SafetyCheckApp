/* eslint-disable multiline-ternary */
/* eslint-disable indent */
/* eslint-disable react/prop-types */
import React, { useEffect, useState, useCallback } from "react";
import {
  Form,
  Button,
  Row,
  Col,
  Modal,
  Overlay,
  OverlayTrigger,
  Tooltip,
} from "react-bootstrap";
import { PrimaryButton, Form } from "@fluentui/react";
import * as Icon from "react-bootstrap-icons";
import {
  tokens,
  makeStyles,
  shorthands,
  Tab,
  TabList,
  TabListProps,
  Tooltip as FluentTooltip,
} from "@fluentui/react-components";
import { IconContext } from "react-icons";
import {
  getUserTeamInfo,
  getTeamMembersByTeamId,
  checkDuplicateInc,
  getIncDataToCopyInc,
  processError,
  deleteIncident,
  getTemplateList,
  FileSave,
  DeleteFile,
} from "../service/botService";
import * as utility from "../utility/utility";
import DropdownComponent from "./DropDownCompoent";
import * as type from "../type";
import Multiselect from "multiselect-react-dropdown";
import { MessagePreviewComp } from "./PreviewSafetyCheckMessageComponent";
import { incTypeObj, tabConfig } from "../tabConfig";
import MultiselectDropDownPopUp from "./MSDrpPopUp";
import DeleteComp from "./DeleteComp";
import IncidentMediaAttachment from "./IncidentMediaAttachment";
import { useTranslation } from "../utils/translations";
import { getCopyOfPrefix } from "../utils/titlePrefixUtils";

// import Select from "react-select";

export const CreateIncidentComponent: React.FC<type.IncidentType> = (props) => {
  const { t } = useTranslation();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: props?.teamId,
    userName: props?.userName,
    userAadObjId: props?.userId,
  });
  const [templateList, setTemplateList] = useState<any[]>([]);

  useEffect(() => {
    if (props && props.finalArray) {
      const templates = props.finalArray?.filter(
        (inc) => inc.incTypeId == incTypeObj[props.incType] || inc.incId == -1
      );
      setTemplateList(templates);
    }
  }, []);

  const [showIncPopUp, setShowIncPopUp] = useState(false);
  const [userTeamInfo, setUserTeamInfo] = useState<type.UserTeamInfoType[]>([]);
  const [incMembers, setIncMembers] = useState<type.membersType[]>([]);
  const [isRecurringInc, setIsRecurringInc] = useState<boolean>(false);
  const [isDuplicateInc, setIsDuplicateInc] = useState<boolean>(false);
  const [isTitleRequired, setIsTitleRequired] = useState<boolean>(false);
  const [IsImg25MB, setIsImg25MB] = useState<boolean>(false);
  const [LessThan5Img, setLessThan5Img] = useState<boolean>(false);
  const [AttachmentLimit, setAttachmentLimit] = useState<number>(5);
  const [isTemplateRequired, setIsTemplateRequired] = useState<boolean>(false);
  const [previewGuidance, setPreviewGuidance] = useState(null);
  const [previewAdditionalInfo, setPreviewAdditionalInfo] = useState(null);
  const [previewTravelUpdate, setPreviewTravelUpdate] = useState(null);
  const [previewContactInfo, setPreviewContactInfo] = useState(null);
  const [previewSituation, setPreviewSituation] = useState(null);
  const [isTemplate, setIsTemplate] = useState<boolean>(false);
  const [selectTemplateId, setSelectTemplateId] = useState<string>("");
  const [selectTemplateText, setSelectTemplateText] = useState<string>("");
  const [showIncTemplatePopUp, setShowIncTemplatePopUp] = useState(false);
  const [EnablesendremainderChecked, setEnablesendremainderChecked] =
    useState(false);
  const [SendRemindersCountvalue, setSendRemindersCountvalue] = useState(3);
  const [SendRemindersTimevalue, setSendRemindersTimevalue] = useState(5);
  const [isFollowUpBlank, setIsFollowUpBlank] = useState(false);
  const [isFollowUpTimerBlank, setIsFollowUpTimerBlank] = useState(false);
  const incTitleRef = React.useRef("");
  const incTitleInputRef = React.useRef("");
  const incTempInputRef = React.useRef("");
  const iconref = React.useRef("");
  const incTemplateInputRef = React.useRef("");
  const incGuidanceRef = React.useRef("");
  const incAdditionalInfoRef = React.useRef("");
  const incTravelUpdateInputRef = React.useRef("");
  const incContactInfoRef = React.useRef("");
  const incSituationRef = React.useRef("");
  const incTypeOneTimeRef = React.useRef("");
  const incTypeRecurrRef = React.useRef("");
  const incStartDateRef = React.useRef("");
  const incStartTimeRef = React.useRef("");
  const incEndDateRef = React.useRef("");
  const incEndTimeRef = React.useRef("");
  const EnableSendRemindersRef = React.useRef("");
  const SendRemindersCountRef = React.useRef("");
  const SendRemindersTimeRef = React.useRef("");

  const incDataObj = React.useRef(props.incDataObj);
  const incSelectedTeam = React.useRef("-1");

  const [selectedOccurDays, setSelectedOccurDays] = useState<any>([
    { title: "Mon", value: "1" },
    { title: "Tue", value: "2" },
    { title: "Wed", value: "3" },
    { title: "Thur", value: "4" },
    { title: "Fri", value: "5" },
  ]);

  const [incSelectedMembers, setIncSelectedMembers] = useState<
    type.membersType[]
  >([]);

  const [incSelectedRespMembers, setIncSelectedRespMembers] = useState<
    type.membersType[]
  >([]);

  const [incSelectedRespTeam, setIncSelectedRespTeam] = useState([]);

  const incidentMembers = React.useRef([]);
  const incidentResponseMember = React.useRef([]);
  const incidentResponseTeam = React.useRef([]);

  const incidentOccursEvery = React.useRef([]);

  const incPreviewSafetyCheckMessageText = React.useRef("");
  const incPreviewGuidanceText = React.useRef("");
  const incPreviewAdditionalInfoText = React.useRef("");
  const incPreviewTravelUpdateText = React.useRef("");
  const incPreviewContactInfoText = React.useRef("");
  const incPreviewSituationText = React.useRef("");

  let [tempfileincId, settempfileincId] = useState<number>();

  const incEnableSendRemindersRef = React.useRef("");

  useEffect(() => {
    const tempIncTemplate =
      props.finalArray?.some((item: any) => item.incId === props.incId) ||
      false;

    setIsTemplate(tempIncTemplate);
    if (incDataObj.current == null) {
      incDataObj.current = {};
    }
    global.FileSize = 0;
    global.FilesDataSize = 5;

    const filedataid = new Date();
    var ticks = filedataid.getTime().toString().slice(7);
    //const milliseconds = filedataid.getMilliseconds();
    settempfileincId(ticks);
    if (props.userId != null) {
      getUserTeamInfo(props.userId).then(
        (userTeamInfoResp: type.UserTeamInfoType[]) => {
          setUserTeamInfo(userTeamInfoResp[0]);
          if (props.showPopup) {
            setShowIncPopUp(true);
          }
        }
      );
    }
    return () => {
      //alert("unload child page");
    };
  }, []);

  useEffect(() => {
    if (isRecurringInc) {
      if (incDataObj?.current?.incRecurrData != null) {
        incTypeRecurrRef.current.checked = true;

        const incRecurrData = incDataObj.current.incRecurrData;
        if (incidentOccursEvery?.current) {
          setSelectedOccurDays(incidentOccursEvery.current);
        }
        setStartDate(incRecurrData.startDate);
        setEndDate(incRecurrData.endDate);
        setStartTime(incRecurrData.startTime);
        setEndTime(incRecurrData.endTime);
      } else {
        setRecurringFieldValue();
      }
    }
  }, [isRecurringInc]);

  useEffect(() => {
    console.log("HIIIIIEEEEEEEEEEEEEEEEE", { Deve: props?.incDataObj });

    if (showIncPopUp) {
      if (
        userTeamInfo &&
        userTeamInfo.length > 0 &&
        userTeamInfo[0]["teamId"] != null &&
        userTeamInfo[0]["teamId"] != ""
      ) {
        if (
          (props.isCopy || props.isSavedAsDraft) &&
          props.incId &&
          props.incId > 0 &&
          props?.incDataObj == null
        ) {
          getIncDataToCopyIncRec(props.incId);
        } else {
          toggleBtnDisabledAttr("btnPreviewInc", false);
          if (props?.incDataObj?.drpSelectedIncidentMembers?.length > 0) {
            incidentMembers.current =
              props.incDataObj.drpSelectedIncidentMembers;
          }
          if (
            props?.incDataObj?.drpSelectedIncidentResponseMember?.length > 0
          ) {
            incidentResponseMember.current =
              props.incDataObj.drpSelectedIncidentResponseMember;
          }

          if (props?.incDataObj?.drpSelectedIncidentResponseTeam?.length > 0) {
            incidentResponseTeam.current =
              props.incDataObj.drpSelectedIncidentResponseTeam;
          }

          if (props?.incDataObj?.drpIncidentOccursEvery?.length > 0) {
            incidentOccursEvery.current =
              props.incDataObj.drpIncidentOccursEvery;
          }

          reBindData();
          setTimeout(() => {
            setSafetyCheckMessageText();
          }, 100);

          const ctldrpMemberResp =
            document.getElementById("drpResponseMembers");
          if (ctldrpMemberResp != null) {
          }
        }
      }
    }
  }, [showIncPopUp]);

  const bindIncMemberDropdown = (teamId: string, setValue: boolean = false) => {
    try {
      getTeamMembersByTeamId(teamId, props.userId).then(
        (memberData: type.membersType[]) => {
          incSelectedTeam.current = teamId;

          if (setValue) {
            setIncMembers(memberData);
            if (
              incidentMembers?.current &&
              incidentMembers.current.length != memberData.length
            ) {
              setIncSelectedMembers(incidentMembers.current);
            }

            if (
              incidentResponseMember?.current &&
              incidentResponseMember.current.length != memberData.length
            ) {
              setIncSelectedRespMembers(incidentResponseMember.current);
            }
          } else {
            const respMemeberArr = [
              {
                value: props?.botUserInfo?.user_id,
                title: props?.botUserInfo?.user_name,
              },
            ];
            setIncSelectedRespMembers(respMemeberArr);
            incidentResponseMember?.current = respMemeberArr;
            setIncSelectedMembers([]);
            setIncMembers(memberData);
            props.membercount(memberData.length);
          }
        }
      );
    } catch (err) {
      showError(err, "Error", "Error loading team members");
      processError(
        err,
        teamId,
        "",
        props.userId,
        "error in bindIncMemberDropdown setValue=" + setValue
      );
    }
  };

  const setSafetyCheckMessageText = () => {
    try {
      let msg = "";
      let incTitle = "",
        onBehalfOf = "",
        OnBehalfOfHtml = <></>;

      if (props.incType == "Safety Check") {
        incTitle = "Fire in zone 5 and zone 6 - Bayview Refinery";
      } else if (props.incType == "Safety Alert") {
        incTitle = "Snowstorm approaching the Green Bay area";
      } else if (props.incType == "Important Bulletin") {
        incTitle =
          "Update on production line accident at the manufacturing facility";
      } else if (props.incType == "Travel Advisory") {
        incTitle = "Employees on business travel to Ukraine";
      } else if (props.incType == "Stakeholder Notice") {
        incTitle =
          "Equipment malfunction at Greenwood industries manufacturing plant";
      }
      if (
        incTitleInputRef &&
        incTitleInputRef.current &&
        incTitleInputRef.current?.value?.toString().trim() != ""
      ) {
        if (
          props.incType == "Safety Check" &&
          incidentResponseMember &&
          incidentResponseMember.current?.length > 0
        ) {
          let selectedResponseMemberStr = "";
          const filterRespMembers = incidentResponseMember.current?.filter(
            (member) => {
              return member.value !== props?.botUserInfo?.user_id;
            }
          );

          if (
            Array.isArray(filterRespMembers) &&
            incidentResponseTeam?.current
          ) {
            const selectedTeams = incidentResponseTeam.current.map((team) => {
              return { value: team.channelId, title: team.channelName };
            });

            if (selectedTeams.length > 0) {
              filterRespMembers.push(...selectedTeams);
            }
          }

          console.log({ filterRespMembers: filterRespMembers });
          filterRespMembers.forEach((member, index) => {
            if (
              props?.botUserInfo?.user_id &&
              member.value === props?.botUserInfo?.user_id
            ) {
              return true;
            }
            if (selectedResponseMemberStr === "") {
              selectedResponseMemberStr = member.title;
            } else if (index === filterRespMembers.length - 1) {
              selectedResponseMemberStr += " and " + member.title;
              console.log({
                "selectedResponseMemberStr last": selectedResponseMemberStr,
              });
            } else {
              selectedResponseMemberStr += ", " + member.title;
              console.log({
                "selectedResponseMemberStr 1": selectedResponseMemberStr,
              });
            }
          });

          if (selectedResponseMemberStr != "") {
            onBehalfOf = ` on behalf of <b>${selectedResponseMemberStr}</b>`;
            OnBehalfOfHtml = (
              <>
                on behalf of <b>{selectedResponseMemberStr}</b>
              </>
            );
          }
        }
        incTitle = incTitleInputRef?.current?.value;
      }

      if (props.incType == "Safety Check") {
        msg = `This is a safety check from <b>${props?.botUserInfo?.user_name}</b>${onBehalfOf}. We think you may be affected by <b>${incTitle}</b>. Mark yourself as safe, or ask for assistance.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is a safety check from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            {OnBehalfOfHtml}. We think you may be affected by
            <b>{" " + incTitle}</b>. Mark yourself as safe, or ask for
            assistance.
          </>
        );
      } else if (props.incType == "Safety Alert") {
        msg = `This is a safety alert from <b>${props?.botUserInfo?.user_name}</b>. We think you may be affected by <b>${incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is a safety alert from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            {OnBehalfOfHtml}. We think you may be affected by
            <b>{" " + incTitle}</b>.
          </>
        );
      } else if (props.incType == "Important Bulletin") {
        msg = `This is an important bulletin from <b>${props?.botUserInfo?.user_name}</b> <br /> <b>Important Bulletin: ${incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is an important bulletin from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            <br />
            <b>Important Bulletin: {" " + incTitle}</b>.
          </>
        );
      } else if (props.incType == "Travel Advisory") {
        msg = `This is a travel advisory from <b>${props?.botUserInfo?.user_name}</b> <br /> <b>Travel Advisory: ${incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is a travel advisory from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            <br />
            <b>Travel Advisory: {" " + incTitle}</b>.
          </>
        );
      } else if (props.incType == "Stakeholder Notice") {
        msg = `This is a stakeholder notice from <b>${props?.botUserInfo?.user_name}</b> <br /> <b>Stakeholder Notice: ${incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is a stakeholder notice from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            <br />
            <b>Stakeholder Notice: {" " + incTitle}</b>.
          </>
        );
      }
      const ctlSafetyCheckMessageText = getCtlById("lblSafetyCheckMessageText");
      if (ctlSafetyCheckMessageText) {
        ctlSafetyCheckMessageText.innerHTML = msg;
      }
    } catch (err) {
      showError(err, "Error", "Error setting safety check message text");
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setSafetyCheckMessageText"
      );
    }
  };

  const reBindData = () => {
    try {
      if (incDataObj?.current?.incData) {
        const incData = incDataObj?.current?.incData;
        console.log({
          incData: incData,
          incTitleInputRef: incTitleInputRef,
          value: incTitleInputRef.current.value,
        });
        if (incTitleInputRef?.current) {
          incTitleInputRef.current.value = incData.incTitle;
        }

        if (incGuidanceRef?.current) {
          let guidance = null;
          if (incData.guidance) {
            guidance = incData.guidance.replace(/\\n/g, "\n");
          } else if (incData.incGuidance) {
            guidance = incData.incGuidance.replace(/\\n/g, "\n");
          }
          incGuidanceRef.current.value = guidance;
          updateGuidancePreview(guidance);
        }

        if (incAdditionalInfoRef?.current) {
          let additionalInfo = incData.additionalInfo.replace(/\\n/g, "\n");
          incAdditionalInfoRef.current.value = additionalInfo;
          updateAdditionalInfoPreview(additionalInfo);
        }

        if (incTravelUpdateInputRef?.current) {
          incTravelUpdateInputRef.current.value = incData.travelUpdate;
          updateTravelUpdatePreview(incData.travelUpdate);
        }

        if (incContactInfoRef?.current) {
          let contactInfo = incData.contactInfo.replace(/\\n/g, "\n");
          incContactInfoRef.current.value = contactInfo;
          updateContactInfoPreview(contactInfo);
        }

        if (incSituationRef?.current) {
          let situation = incData.situation.replace(/\\n/g, "\n");
          incSituationRef.current.value = situation;
          updateSituationPreview(situation);
        }

        setEnablesendremainderChecked(incData.EnableSendReminders);
        setSendRemindersCountvalue(incData.SendRemindersCount);
        setSendRemindersTimevalue(incData.SendRemindersTime);

        if (incTypeOneTimeRef?.current) {
          if (incData.incType === "onetime") {
            incTypeOneTimeRef?.current.checked = true;
          }
        }

        setUserTeam(incData.teamId);
        bindIncMemberDropdown(
          props.teamId == null ? incData.teamId : props.teamId,
          true
        );

        if (incidentResponseTeam?.current) {
          setIncSelectedRespTeam(incidentResponseTeam.current);
        }

        if (
          incTypeRecurrRef?.current &&
          incData.incType === "recurringIncident"
        ) {
          setIsRecurringInc(true);
        }
      } else {
        const selectedTeamId =
          props.teamId == null ? userTeamInfo[0]["teamId"] : props.teamId;
        bindIncMemberDropdown(selectedTeamId);
      }
    } catch (err) {
      showError(err, "Error", "Error rebinding data");
      processError(err, "", "", props.userId, "error in reBindData");
    }
  };
  const setNullCtl = () => {
    try {
      if (incDataObj?.current?.incData) {
        const incData = incDataObj?.current?.incData;
        console.log({
          incData: incData,
          incTitleInputRef: incTitleInputRef,
          value: incTitleInputRef.current.value,
        });
        if (incTitleInputRef?.current) {
          incTitleInputRef.current.value = null;
          incData.incTitle = null;
        }

        if (incGuidanceRef?.current) {
          let guidance = null;
          if (incData.guidance) {
            incData.guidance = guidance;
          } else if (incData.incGuidance) {
            incData.incGuidance = guidance;
          }
          incGuidanceRef.current.value = guidance;
          updateGuidancePreview(guidance);
        }

        if (incAdditionalInfoRef?.current) {
          let additionalInfo = null;
          incAdditionalInfoRef.current.value = additionalInfo;
          updateAdditionalInfoPreview(additionalInfo);
        }

        if (incTravelUpdateInputRef?.current) {
          incTravelUpdateInputRef.current.value = null;
          incData.travelUpdate = null;
          updateTravelUpdatePreview(incData.travelUpdate);
        }

        if (incContactInfoRef?.current) {
          let contactInfo = null;
          incData.contactInfo = contactInfo;
          incContactInfoRef.current.value = contactInfo;
          updateContactInfoPreview(contactInfo);
        }

        if (incSituationRef?.current) {
          let situation = null;
          incData.situation = situation;
          incSituationRef.current.value = situation;
          updateSituationPreview(situation);
        }
      } else {
        const selectedTeamId =
          props.teamId == null ? userTeamInfo[0]["teamId"] : props.teamId;
        bindIncMemberDropdown(selectedTeamId);
      }
    } catch (err) {
      showError(err, "Error", "Error setting null controls");
      processError(err, "", "", props.userId, "error in setNullCtl");
    }
  };

  const getIncDataToCopyIncRec = async (incId) => {
    try {
      if (incId == "-1") {
        setNullCtl();
        setSafetyCheckMessageText();
        return;
      }
      const resp = await getIncDataToCopyInc(incId, props.userId);
      console.log("getIncDataToCopyIncRec", { resp });
      if (resp?.incData) {
        const incData = resp.incData;
        const MediaData = resp.incidentMediafiles;
        setdisplayfile((mediaInfo: any) => {
          console.log({ mediaInfo });
          if (MediaData && MediaData?.length)
            setAttachmentLimit(AttachmentLimit - MediaData.length);
          if (mediaInfo && MediaData && MediaData?.length) {
            return [...mediaInfo, ...MediaData];
          }
          console.log("calling else");

          return MediaData;
        });
        if (MediaData != undefined && MediaData.length > 0) {
          MediaData.map((fileData, index) => {
            console.log(fileData);
            let fileinfodata = {
              inc_id: tempfileincId,
              name: fileData.name,
              filesize: fileData.File_size,
              blobdata: fileData.blobdata,
            };
            const result = FileSave(fileinfodata, props.userId);
          });
        }
        incData.incTitle =
          (props.isCopy ? getCopyOfPrefix(t) : "") + incData.incTitle;
        incData.incGuidance = incData?.incGuidance?.replace(/\n\n/g, "\n");
        incData.additionalInfo = incData?.additionalInfo?.replace(
          /\n\n/g,
          "\n"
        );
        incData.contactInfo = incData?.contactInfo?.replace(/\n\n/g, "\n");
        incData.situation = incData?.situation?.replace(/\n\n/g, "\n");
        incDataObj.current.incData = incData;
        console.log({ incDataObj });

        if (incData.incType === "recurringIncident") {
          if (incidentOccursEvery?.current) {
            incidentOccursEvery.current = drpOccursEveryDataSource(
              incData.occursEvery
            );
          }
          console.log({
            "incidentOccursEvery?.current": incidentOccursEvery?.current,
          });
          incDataObj.current.incRecurrData = {
            startDate: incData.startDate,
            startTime: incData.startTime,
            endDate: incData.endDate,
            endTime: incData.endTime,
          };
          setIsRecurringInc(true);
        }
        if (resp.incSelectedMembersData?.length > 0) {
          incidentMembers.current = resp.incSelectedMembersData;
        }
        if (resp.incResponseMembersData?.length > 0) {
          incidentResponseMember.current = resp.incResponseMembersData;
        }
        if (resp.incResponseTeamsData?.length > 0) {
          incidentResponseTeam.current = resp.incResponseTeamsData;
        }
        setSafetyCheckMessageText();
        updateGuidancePreview(incData.incGuidance);
        updateAdditionalInfoPreview(incData.additionalInfo);
        updateTravelUpdatePreview(incData.travelUpdate);
        updateContactInfoPreview(incData.contactInfo);
        updateSituationPreview(incData.situation);

        reBindData();
        if (
          (props.isCopy || props.isSavedAsDraft) &&
          props.incId &&
          props.incId > 0
        ) {
          setSafetyCheckMessageText();
        }
      }
    } catch (err) {
      console.log(err);
      showError(err, "Error", "Error getting incident data to copy");
      processError(
        err,
        "",
        "",
        props.userId,
        "error in getIncDataToCopyIncRec incId=" + incId
      );
    }
  };

  const getCtlById = (ctlId) => {
    return document.getElementById(ctlId);
  };

  const setUserTeam = (tesmId) => {
    const drpTeam = getCtlById("drpTeam");
    if (drpTeam != null) {
      drpTeam.value = tesmId;
    }
  };

  const setStartDate = (startDate) => {
    const ctlStartDate = getCtlById("startDate");
    if (ctlStartDate != null) {
      if (startDate != null) {
        ctlStartDate.value = startDate;
      }
    }
  };

  const setEndDate = (endDate) => {
    const ctlEndDate = getCtlById("endDate");
    if (ctlEndDate != null) {
      if (ctlEndDate != null) {
        ctlEndDate.value = endDate;
      }
    }
  };

  const setStartTime = (startTime) => {
    const ctlStartTime = getCtlById("startTime");
    if (ctlStartTime != null) {
      ctlStartTime.value = startTime;
    }
  };

  const setEndTime = (endTime) => {
    const ctlEndTime = getCtlById("endTime");
    if (ctlEndTime != null) {
      ctlEndTime.value = endTime;
    }
  };

  const drpOccursEveryDataSource = (days) => {
    let occursEvery = [
      { title: "Mon", value: "1" },
      { title: "Tue", value: "2" },
      { title: "Wed", value: "3" },
      { title: "Thur", value: "4" },
      { title: "Fri", value: "5" },
    ];
    if (days) {
      occursEvery = occursEvery.filter((d) => {
        return days.indexOf(d.value) != -1;
      });
    }
    return occursEvery;
  };

  const setRecurringFieldValue = () => {
    const startDate = utility.formatedDate("yyyy-MM-dd", new Date());
    setStartDate(startDate);

    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    const endDate = utility.formatedDate("yyyy-MM-dd", nextWeekDate);
    setEndDate(endDate);

    setStartTime("10:00");
    setEndTime("10:00");

    incidentOccursEvery.current = drpOccursEveryDataSource(null);
  };

  const onRBRecurringClick = (e) => {
    const flag = e.target.checked;
    setIsRecurringInc(flag);
  };

  const setIncObj = (saveIncAsDraft) => {
    try {
      let incId = -1;

      let createdDate = new Date(Date.now()).toISOString();
      let updatedOn = "";
      if (props.isSavedAsDraft && props.incId && props.incId > 0) {
        incId = props.incId;
        updatedOn = new Date(Date.now()).toISOString();
      }
      let incTemplate = "";
      if (incTemplateInputRef?.current?.value) {
        incTemplate = incTemplateInputRef.current.value;
        incTemplateInputRef.current = incTemplate;
      }

      let incTitle = "";
      if (incTitleInputRef?.current?.value) {
        incTitle = incTitleInputRef.current.value;
        incTitleRef.current = incTitle;
      }

      let incGuidance = "";
      if (incGuidanceRef?.current) {
        incGuidance = incGuidanceRef.current.value;
        if (incGuidance && incGuidance != "") {
          incGuidance = incGuidance.replace(/\n/g, "\\n");
        }
      }

      let incAdditionalInfo = "";
      if (incAdditionalInfoRef?.current?.value != null) {
        incAdditionalInfo = incAdditionalInfoRef.current.value.replace(
          /\n/g,
          "\\n"
        );
      }

      let incTravelUpdate = "";
      if (incTravelUpdateInputRef?.current?.value != null) {
        incTravelUpdate = incTravelUpdateInputRef.current.value;
      }

      let incContactInfo = "";
      if (incContactInfoRef?.current?.value != null) {
        incContactInfo = incContactInfoRef.current.value.replace(/\n/g, "\\n");
      }

      let incSituation = "";
      if (incSituationRef?.current?.value != null) {
        incSituation = incSituationRef.current.value.replace(/\n/g, "\\n");
      }

      // let incTypeOneTime = false;
      // if (incTypeOneTimeRef?.current && incTypeOneTimeRef?.current?.checked) {
      //   incTypeOneTime = incTypeOneTimeRef.current.checked;
      // }

      let EnableSendReminders = false;
      if (
        EnableSendRemindersRef?.current &&
        EnableSendRemindersRef?.current?.checked
      ) {
        EnableSendReminders = EnableSendRemindersRef.current.checked;
      }
      //EnableSendReminders=EnablesendremainderChecked;
      let SendRemindersCount = "";
      if (SendRemindersCountRef?.current) {
        SendRemindersCount = SendRemindersCountRef.current.value;
      }
      // SendRemindersCount=SendRemindersCountvalue;

      let SendRemindersTime = "";
      if (SendRemindersTimeRef?.current) {
        SendRemindersTime = SendRemindersTimeRef.current.value;
      }
      //SendRemindersTime=SendRemindersTimevalue;
      let incTypeRecurr = false;
      if (incTypeRecurrRef?.current && incTypeRecurrRef?.current?.checked) {
        incTypeRecurr = incTypeRecurrRef.current.checked;
      }

      let incStartDate = null;
      if (incStartDateRef?.current) {
        incStartDate = incStartDateRef.current.value;
      }

      let incStartTime = null;
      if (incStartTimeRef?.current) {
        incStartTime = incStartTimeRef.current.value;
      }

      let incEndDate = null;
      if (incEndDateRef?.current) {
        incEndDate = incEndDateRef.current.value;
      }

      let incEndTime = null;
      if (incEndTimeRef?.current) {
        incEndTime = incEndTimeRef.current.value;
      }

      let selectedMembers = [];
      console.log(incidentMembers.current);
      if (incidentMembers != null && incidentMembers.current.length > 0) {
        selectedMembers = incidentMembers.current.map((item) => {
          return item.value;
        });
      }
      let responseSelectedMembers = [];
      if (
        incidentResponseMember != null &&
        incidentResponseMember.current.length > 0
      ) {
        responseSelectedMembers = incidentResponseMember.current.map((item) => {
          return item.value;
        });
      }

      let responseSelectedTeams = [];
      if (
        incidentResponseTeam != null &&
        incidentResponseTeam.current.length > 0
      ) {
        responseSelectedTeams = incidentResponseTeam.current.map((item) => {
          return item.channelId;
        });
      }

      let ouccursEvery = [];
      if (
        incidentOccursEvery != null &&
        incidentOccursEvery.current.length > 0
      ) {
        ouccursEvery = incidentOccursEvery.current.map((item) => {
          return item.value;
        });
      }

      let teamId = "",
        incCreatedBy = "",
        incCreatedByName = "";

      if (props.teamId != null) {
        teamId = props.teamId;
      } else if (incSelectedTeam && incSelectedTeam.current) {
        teamId = incSelectedTeam.current;
      } else if (userTeamInfo && userTeamInfo.length === 1) {
        teamId = userTeamInfo[0].teamId;
      }

      if (props.botUserInfo != null) {
        incCreatedBy = props.botUserInfo.user_id;
        incCreatedByName = props.botUserInfo.user_name;
      }
      let incSubType = "onetime";
      if (props.incType == "Safety Check" && incTypeRecurr) {
        incSubType = "recurringIncident";
      }

      const incData = {
        incTitle,
        incType: incSubType,
        channelId: teamId,
        teamId,
        selectedMembers: selectedMembers.join(","),
        incCreatedBy,
        createdDate: createdDate,
        occursEvery: "",
        startDate: "",
        startTime: "",
        endDate: "",
        endTime: "",
        incCreatedByName,
        guidance: incGuidance,
        incStatusId: 1,
        incTypeId: incTypeObj[props.incType],
        additionalInfo: incAdditionalInfo,
        travelUpdate: incTravelUpdate,
        contactInfo: incContactInfo,
        situation: incSituation,
        isTestRecord: false,
        isSavedAsDraft: saveIncAsDraft == 1 ? true : false,
        isSaveAsTemplate: saveIncAsDraft == 2 ? true : false,
        updatedOn,
        incTemplate,
        EnableSendReminders,
        SendRemindersCount,
        SendRemindersTime,
      };
      let incRecurrData = null;
      if (
        incSubType === "recurringIncident" &&
        props.incType == "Safety Check"
      ) {
        incRecurrData = {
          occursEvery: ouccursEvery.join(","),
          startDate: incStartDate,
          startTime: incStartTime,
          endDate: incEndDate,
          endTime: incEndTime,
        };
      }
      incDataObj.current = {
        incData,
        incRecurrData,
        responseSelectedMembers: responseSelectedMembers.join(","),
        responseSelectedTeams: responseSelectedTeams.join(","),
        incMembers,
        userTeamInfo,
        incId,
        tempfileincId,
      };
    } catch (err) {
      showError(err, "Error", "Error setting incident object");
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setIncObj saveIncAsDraft=" + JSON.stringify(saveIncAsDraft)
      );
    }
  };

  const toggleBtnDisabledAttr = (btnId, isDisabled) => {
    if (btnId != null) {
      const btnCtl = document.getElementById(btnId);
      if (btnCtl != null) {
        btnCtl.disabled = isDisabled;
      }
    }
  };

  const incActionBtnOnclick = async (e, saveIncAsDraft) => {
    if (
      EnablesendremainderChecked &&
      (isFollowUpBlank || isFollowUpTimerBlank)
    ) {
      return;
    }
    const eventTarget = e.target;
    //eventTarget.disabled = true;
    //toggleBtnDisabledAttr("btnPreviewInc", true);
    let incTitle = null;

    if (incTitleInputRef?.current?.value) {
      incTitle = incTitleInputRef.current.value;
    }
    // $("#incTemplate").value = incTitle;
    setTitalNameValue(incTitle);

    if (incTitle == null || incTitle === "") {
      setIsTitleRequired(true);
      toggleBtnDisabledAttr("btnPreviewInc", false);
      return;
    } else {
      setIsTitleRequired(false);
    }
    let isDuplicateInc: boolean = false;
    let teamId = "";
    if (props.teamId != null) {
      teamId = props.teamId;
    } else if (incSelectedTeam && incSelectedTeam.current) {
      teamId = incSelectedTeam.current;
    } else if (userTeamInfo && userTeamInfo.length === 1) {
      teamId = userTeamInfo[0].teamId;
    }
    if (!(props.isSavedAsDraft && props.incId > 0)) {
      const duplicateIncResp = await checkDuplicateInc(
        incTitle,
        props.userId,
        teamId
      );
      if (duplicateIncResp != null) {
        if (duplicateIncResp.error) {
          alert(duplicateIncResp.error);
        } else if (duplicateIncResp) {
          isDuplicateInc = true;
        }
      }
    }

    if (isDuplicateInc) {
      setIsDuplicateInc(true);
      eventTarget.removeAttribute("disabled");
      return;
    } else {
      setIsDuplicateInc(false);
    }

    setIncObj(saveIncAsDraft);

    const incData = {
      ...incDataObj.current,
      drpSelectedIncidentMembers: incidentMembers.current,
      drpSelectedIncidentResponseMember: incidentResponseMember.current,
      drpSelectedIncidentResponseTeam: incidentResponseTeam.current,
      drpIncidentOccursEvery: incidentOccursEvery.current,
      incPreviewGuidanceText: incPreviewGuidanceText.current,
      incPreviewAdditionalInfoText: incPreviewAdditionalInfoText.current,
      incPreviewTravelUpdateText: incPreviewTravelUpdateText.current,
      incPreviewContactInfoText: incPreviewContactInfoText.current,
      incPreviewSituationText: incPreviewSituationText.current,
      incPreviewSafetyCheckMessageText:
        incPreviewSafetyCheckMessageText.current,
    };
    if (
      saveIncAsDraft == 2 &&
      (!selectTemplateId || selectTemplateId == "-1")
    ) {
      setShowIncTemplatePopUp(true);
    } else {
      if (selectTemplateId && saveIncAsDraft == 2) {
        incData.incId = selectTemplateId;
        if (incData?.incData) incData.incData.incTemplate = selectTemplateText;
        if (incData) incData.incTemplate = selectTemplateText;
      }
      console.log({ incData });

      props.incActionBtnOnclick(incData);
    }

    //props.incActionBtnOnclick(incData);
  };

  const handleTemplatePopupClose = (e) => {
    if (e?.target?.id === "btnConfirmClose") {
      e.target.disabled = true;
    }
    //setShowIncConfirmPopUp(false);
    //setShowIncPopUp(true);
    setShowIncTemplatePopUp(false);
  };

  const onBtnSaveClick = () => {
    let incTemplate = null;
    if (incTemplateInputRef?.current?.value) {
      incTemplate = incTemplateInputRef.current.value;
    }
    if (incTemplate == null || incTemplate === "") {
      setIsTemplateRequired(true);
      toggleBtnDisabledAttr("btnSave", false);
      return;
    } else {
      setIsTemplateRequired(false);
    }

    const incdata1 = incDataObj.current.incData;
    if (incDataObj?.current?.incData)
      incDataObj.current.incData.incTemplate = incTemplate;
    const incData = {
      ...incDataObj.current,
      drpSelectedIncidentMembers: incidentMembers.current,
      drpSelectedIncidentResponseMember: incidentResponseMember.current,
      drpSelectedIncidentResponseTeam: incidentResponseTeam.current,
      drpIncidentOccursEvery: incidentOccursEvery.current,
      incPreviewGuidanceText: incPreviewGuidanceText.current,
      incPreviewAdditionalInfoText: incPreviewAdditionalInfoText.current,
      incPreviewTravelUpdateText: incPreviewTravelUpdateText.current,
      incPreviewContactInfoText: incPreviewContactInfoText.current,
      incPreviewSituationText: incPreviewSituationText.current,
      incPreviewSafetyCheckMessageText:
        incPreviewSafetyCheckMessageText.current,
    };
    console.log({ incData });
    props.incActionBtnOnclick(incData);
  };

  const onUserTeamDrpIndexChange = (item: type.drpItemType) => {
    if (item.selectedValue != null) {
      const wasTeamDropdownFocused =
        (document.activeElement as HTMLElement | null)?.id === "drpTeam";
      bindIncMemberDropdown(item.selectedValue);
      // Keyboard selection can momentarily detach focus during rerender.
      // Keep focus inside the modal by restoring focus to team dropdown.
      if (wasTeamDropdownFocused) {
        window.setTimeout(() => {
          const teamDropdown = document.getElementById(
            "drpTeam",
          ) as HTMLSelectElement | null;
          teamDropdown?.focus();
        }, 0);
      }
    }
  };

  const onIncMemberSelectDeselect = useCallback(
    (selectedList, selectedItem) => {
      incidentMembers.current = selectedList;
      setIncSelectedMembers(selectedList);
      props.membercount(selectedList.length);
    },
    []
  );

  const onIncResponseSelectDeselect = useCallback(
    (selectedList, selectedItem) => {
      incidentResponseMember.current = selectedList;
      setSafetyCheckMessageText();
    },
    []
  );

  const onIncTeamResponseSelectDeselect = useCallback(
    (selectedList, selectedItem) => {
      incidentResponseTeam.current = selectedList;
      setSafetyCheckMessageText();
    },
    []
  );

  const onIncOccursEverySelectDeselect = (selectedList, selectedItem) => {
    incidentOccursEvery.current = selectedList;
  };

  const updateGuidancePreview = (guidance) => {
    if (guidance != null) {
      guidance = guidance.replace(/\n/g, "\\n");
      // const lblGuidance = getCtlById("lblGuidanceText");
      // if (lblGuidance !== null) {
      //    lblGuidance.innerText = guidance;
      // }
      incPreviewGuidanceText.current = guidance;
      setPreviewGuidance(guidance);
    }
  };

  const updateAdditionalInfoPreview = (additionalInfo) => {
    if (additionalInfo != null) {
      additionalInfo = additionalInfo.replace(/\n/g, "\\n");
      // const lblAdditionalInfoText = getCtlById("lblAdditionalInfoText");
      // if (lblAdditionalInfoText !== null) {
      //   lblAdditionalInfoText.innerText = additionalInfo;
      // }
      incPreviewAdditionalInfoText.current = additionalInfo;
      setPreviewAdditionalInfo(additionalInfo);
    }
  };

  const updateTravelUpdatePreview = (travelUpdate) => {
    if (travelUpdate != null) {
      // const lblTravelUpdateText = getCtlById("lblTravelUpdateText");
      // if (lblTravelUpdateText !== null) {
      //   lblTravelUpdateText.innerText = travelUpdate;
      // }
      incPreviewTravelUpdateText.current = travelUpdate;
      setPreviewTravelUpdate(travelUpdate);
    }
  };

  const updateContactInfoPreview = (contactInfoPreview) => {
    if (contactInfoPreview != null) {
      contactInfoPreview = contactInfoPreview.replace(/\n/g, "\\n");
      // const lblContactInfoText = getCtlById("lblContactInfoText");
      // if (lblContactInfoText !== null) {
      //   lblContactInfoText.innerText = contactInfoPreview;
      // }
      incPreviewContactInfoText.current = contactInfoPreview;
      setPreviewContactInfo(contactInfoPreview);
    }
  };

  const updateSituationPreview = (situation) => {
    if (situation != null) {
      situation = situation.replace(/\n/g, "\\n");
      // const lblSituationText = getCtlById("lblSituationText");
      // if (lblSituationText !== null) {
      //   lblSituationText.innerText = situation;
      // }
      incPreviewSituationText.current = situation.replace(/\n/g, "\\n");
      setPreviewSituation(situation);
    }
  };

  const txtGuidanceOnChange = (e) => {
    if (props.incType != "Safety Check") {
      const guidance = e.currentTarget.value || "";
      updateGuidancePreview(guidance);
    }
  };

  const EnableOnChange = (e) => {
    setEnablesendremainderChecked(e.currentTarget.checked);
    SendRemindersCountRef.current.focus();
  };
  const SendRemindersCountOnChange = (e) => {
    const { value, maxLength } = e.target;
    let message = value.slice(0, maxLength);
    if (Number(message) < 0) message = 0;
    setIsFollowUpBlank(!message?.length);

    setSendRemindersCountvalue(message);
  };

  const SendRemindersTimeOnChange = (e) => {
    const { value, maxLength } = e.target;
    let message = value.slice(0, maxLength);
    if (Number(message) < 0) message = 0;
    setIsFollowUpTimerBlank(!message?.length);
    setSendRemindersTimevalue(message);
  };
  const txtAdditionalInfoOnChange = (e) => {
    const additionalInfo = e.currentTarget.value || "";
    updateAdditionalInfoPreview(additionalInfo);
  };

  const txtTravelUpdateOnChange = (e) => {
    const travelUpdate = e.currentTarget.value || "";
    updateTravelUpdatePreview(travelUpdate);
  };

  const txtContactInfoOnChange = (e) => {
    const contactInfo = e.currentTarget.value || "";
    updateContactInfoPreview(contactInfo);
  };

  const txtSituationOnChange = (e) => {
    const situation = e.currentTarget.value || "";
    updateSituationPreview(situation);
  };

  const getTitlePlaceHolder = useCallback(() => {
    switch (props.incType) {
      case "Safety Check":
        return "For example - Fire in zone 5 and zone 6 - Bayview Refinery.";
      case "Safety Alert":
        return "For example - Snowstorm approaching the Green Bay area.";
      case "Important Bulletin":
        return "For example - Update on production line accident at the manufacturing facility.";
      case "Travel Advisory":
        return "For example - Employees on business travel to Ukraine.";
      case "Stakeholder Notice":
        return "For example - Equipment malfunction at Greenwood industries manufacturing plant.";
      default:
        return "";
    }
  }, []);

  const getGuidancePlaceHolder = useCallback(() => {
    switch (props.incType) {
      case "Safety Check":
        return "For example - \n- Zone 5 personnel need to reach evacuation area 14 (water tower in the guest parking lot).\n- Zone 6 personnel proceed to evacuation area 9 (Open field across from the cafeteria).\n- Do not attempt to enter any restricted areas or use elevators during evacuation.";
      case "Safety Alert":
        return "For example - Shelter in place: Secure all equipment, shut down non-critical operations, and move to a designated safe area until the weather clears. Do not attempt to leave the premises until it is declared safe.";
      case "Important Bulletin":
        return "For example - If you have been affected by the production line accident at our manufacturing facility, please reach out our human resources (HR) department.";
      case "Travel Advisory":
        return "For example - If you are currently in Ukraine, we recommend that you leave immediately and make necessary arrangements to ensure your safety. If you must travel to Ukraine, please take extreme caution, be vigilant, and avoid large gatherings and protests.";
      default:
        return "";
    }
  }, []);

  const getAdditionalInfoPlaceHolder = useCallback(() => {
    switch (props.incType) {
      case "Important Bulletin":
        return "For example - We are currently working with local authorities and conducting an internal investigation to determine the cause of the incident and identify any opportunities for improvement in our safety protocols. We will keep you updated as more information becomes available.";
      case "Stakeholder Notice":
        return "For example - Impact on operations: We had to halt production on the affected line. This may result in delays in fulfilling customer orders.\n\nSafety and environmental concerns: Equipment malfunction did not cause injuries or environmental damage.\n\nContingency plan: Our engineering team is working to diagnose the issue and repair equipment as quickly as possible. In the meantime, we have implemented alternative production methods to meet promised deliverables.";
      default:
        return "";
    }
  }, []);

  const getSituationPlaceHolder = useCallback(() => {
    switch (props.incType) {
      case "Stakeholder Notice":
        return "For example - On [date], an equipment malfunction caused a power surge that damaged several pieces of equipment on the production line. Our team is investigating the root cause of the issue to prevent similar incidents from happening in the future.";
      default:
        return "";
    }
  }, []);

  const getContactInfoPlaceHolder = useCallback(() => {
    switch (props.incType) {
      case "Travel Advisory":
        return "For example - For help while abroad, contact us at +1-343-555-1212 or email at travelerhelp@example.com.";
      default:
        return "";
    }
  }, []);

  const getTravelUpdatePlaceHolder = useCallback(() => {
    switch (props.incType) {
      case "Travel Advisory":
        return "For example - Due to recent political unrest and security concerns in Ukraine, we advise you to avoid non-essential travel to the area until further notice.";
      default:
        return "";
    }
  }, []);
  const fillTemplates = async (e) => {
    let selectedItem = null;
    if (
      e.target.selectedOptions != null &&
      e.target.selectedOptions.length > 0
    ) {
      const item = e.target.selectedOptions[0];
      await getIncDataToCopyIncRec(item.value);
      setSelectTemplateId(item.value);
      setSelectTemplateText(item.text);
      setSafetyCheckMessageText();
    }
  };
  const [showemoji, setshowemoji] = useState(false);
  const [hidemojiform, sethideemojiform] = useState(false);
  const [textboxvalue, settextboxvalue] = useState("");
  let [selectionstart, setselectionstart] = useState();

  const onDeleteTempalte = () => {
    if (props.openIncModalCallbackFn) props.openIncModalCallbackFn(false);
  };

  const onclickopenemojiform = () => {
    setshowemoji(!showemoji);
  };

  // const [aicon, seticon] = useState(false);
  // const abc = () => {
  //   seticon(true);
  // };
  const onselecticonclick = (e) => {
    var a = incTitleInputRef.current.value;
    var b = e.target.textContent;

    // var position =selectionstart;
    // var output=[a.slice(0, position), b, a.slice(position)].join('');
    var output = insertAtCursor(incTitleInputRef.current, b);
    settextboxvalue(output);
    incTitleInputRef.current.focus();

    //
    setshowemoji(false);
  };

  const insertAtCursor = (myField, myValue) => {
    let sel;
    //IE support
    // if (document.getSelection) {
    //     myField.focus();
    //     sel = document.getSelection.createRange();
    //     sel.text = myValue;
    // }
    //MOZILLA and others
    if (myField.selectionStart || myField.selectionStart == "0") {
      var startPos = myField.selectionStart;
      var endPos = myField.selectionEnd;
      myField.value =
        myField.value.substring(0, startPos) +
        myValue +
        myField.value.substring(endPos, myField.value.length);
    } else {
      myField.value += myValue;
    }
    return myField.value;
  };

  useEffect(() => {
    if (textboxvalue != undefined) {
      incTitleInputRef.current.value = textboxvalue;
    }
    setSafetyCheckMessageText();
  }, [textboxvalue]);

  const onclicksetemoji = (e) => {
    setselectionstart(e.currentTarget.selectionStart);
  };
  const [numtexbox, setnumtexbox] = useState(false);
  const [FileSize, setFileSize] = useState<number>(0);

  const openfilecontrolref = React.useRef("");
  const openfilecontrolonclick = () => {
    openfilecontrolref.current.click();
  };

  const [displayfile, setdisplayfile] = useState<any>();
  const [OnlyImageUpload, setOnlyImageUpload] = useState(false);
  const filecontrolchange = (e) => {
    const filedata = e.target.files;
    console.log(filedata);
    if (filedata[0].type == "image/jpeg" || filedata[0].type == "image/png") {
      setOnlyImageUpload(false);
      if (filedata[0].size <= 5990000) {
        setIsImg25MB(false);
        //var FileSize = 0;
        console.log(global.FileSize);
        global.FileSize = global.FileSize + filedata.length;
        global.FilesDataSize = global.FilesDataSize - filedata.length;
        setAttachmentLimit(global.FilesDataSize);

        Array.from(filedata).map((fileinfo, i) => {
          console.log(fileinfo);

          //global.FileSize = global.FileSize + fileinfo.size;

          //setFileSize(fileinfo.size);

          //var size = (fileinfo.size / (1024 * 1024)).toFixed(3) + " MB";

          //console.log(size);
          var reader = new FileReader();
          reader.readAsDataURL(filedata[i]);
          reader.onload = (evt) => {
            let imgData = evt.target.result;
            console.log(imgData);

            let fileinfodata = {
              inc_id: tempfileincId,
              name: fileinfo.name,
              filesize: fileinfo.size,
              blobdata: imgData,
            };

            setdisplayfile((file: any) =>
              file ? [...file, fileinfodata] : [fileinfodata]
            );
            console.log(fileinfodata);
            const result = FileSave(fileinfodata, props.userId);
            console.log(result);
          };
        });
      } else {
        setIsImg25MB(true);
      }
    } else {
      setOnlyImageUpload(true);
    }
  };

  const removeFile = (fileDetails) => {
    const filterdFiles = displayfile.filter(
      (item) => item.name !== fileDetails.name
    );
    let deletedata = {
      inc_id: fileDetails.inc_id,
      filename: fileDetails.name,
    };
    global.FileSize = filterdFiles.length;

    global.FilesDataSize = global.FilesDataSize + 1;
    setAttachmentLimit(global.FilesDataSize);
    //global.FileSize = global.FileSize - fileDetails.filesize;
    console.log(global.FileSize);
    const filedeletedata = DeleteFile(deletedata, props.userId);
    console.log(filedeletedata);
    setdisplayfile(filterdFiles);
  };
  const [TitalNameValue, setTitalNameValue] = useState("");
  const showRadioButton: boolean = props.incType == "Safety Check";
  const showDrpMemberResponse: boolean = props.incType == "Safety Check";
  return (
    <>
      <Row>
        <Col id="incFieldCol" className="incInput" xl={8} lg={7}>
          <Form>
            {props.teamId == null &&
              userTeamInfo &&
              userTeamInfo.length > 1 && (
                <Form.Group className="mb-3" controlId="formBasicUserTeam">
                  <Form.Label>
                    <b>Select a team</b>
                  </Form.Label>
                  <DropdownComponent
                    drpId="drpTeam"
                    data={userTeamInfo}
                    dataTextField="teamName"
                    dataValueField="teamId"
                    onChange={onUserTeamDrpIndexChange}
                  />
                </Form.Group>
              )}
            {!isTemplate && templateList.length > 1 && (
              <Form.Group className="mb-3" controlId="frmGroupTemplate">
                <Row>
                  <Col>
                    <Form.Label>
                      <b>Template</b>
                    </Form.Label>
                    <OverlayTrigger
                      placement="top"
                      overlay={
                        <Tooltip id="template-select-tooltip">
                          Choose a predefined template for the incident message.
                        </Tooltip>
                      }
                    >
                      <span
                        style={{
                          marginLeft: "6px",
                          cursor: "pointer",
                          fontSize: "12px",
                          color: "#6c757d",
                          textDecoration: "underline dotted",
                        }}
                      >
                        ?
                      </span>
                    </OverlayTrigger>
                  </Col>
                </Row>
                <Row>
                  <Col
                    sm={
                      selectTemplateId != "-1" && parseInt(selectTemplateId) > 0
                        ? 11
                        : 12
                    }
                  >
                    <Form.Select
                      id="drpTemplate"
                      placeholder="Select template"
                      onChange={fillTemplates}
                    >
                      {templateList && templateList.length > 0 ? (
                        templateList.map((item, index) => {
                          return (
                            <option key={index} value={item["incId"]}>
                              {item["incTemplate"]}
                            </option>
                          );
                        })
                      ) : (
                        <option>None</option>
                      )}
                    </Form.Select>
                  </Col>
                  {selectTemplateId != "-1" &&
                    parseInt(selectTemplateId) > 0 && (
                      <Col sm={1}>
                        <DeleteComp
                          incId={parseInt(selectTemplateId)}
                          incTitle={selectTemplateText}
                          onDeleteTempalteCallback={onDeleteTempalte}
                          isTemplate={true}
                        />
                      </Col>
                    )}
                </Row>
              </Form.Group>
            )}
            <Form.Group className="mb-3">
              <Row>
                <Col>
                  <Form.Label>
                    <b>Title</b>
                  </Form.Label>
                </Col>
              </Row>
              <Row>
                <Col sm={1} style={{ width: "5%" }}>
                  <Icon.EmojiSmile
                    style={{ marginTop: "10px", fontSize: "19px" }}
                    onClick={onclickopenemojiform}
                  ></Icon.EmojiSmile>
                </Col>
                <Col sm={10} style={{ width: "86%" }}>
                  <Form.Control
                    style={{
                      borderColor: isTitleRequired
                        ? "red"
                        : "rgb(206, 212, 218)",
                    }}
                    type="text"
                    id="incTitle"
                    ref={incTitleInputRef}
                    maxLength={200}
                    placeholder={getTitlePlaceHolder()}
                    onChange={(e) => setSafetyCheckMessageText()}
                    onClick={(e) => onclicksetemoji(e)}
                    onBlur={(e) => setSafetyCheckMessageText()}
                  />
                </Col>
                <Col
                  sm={1}
                  style={{
                    padding: "5px 0px 0px 5px",
                    width: "5px",
                    textAlign: "center",
                    cursor: "pointer",
                  }}
                >
                  <IconContext.Provider
                    value={{ size: "2rem", style: { margin: "1rem" } }}
                  >
                    <OverlayTrigger
                      placement="bottom"
                      overlay={
                        <Tooltip id="icon-tooltip">
                          Text entered in this field will appear in the Incident
                          message and notification sent to team members
                        </Tooltip>
                      }
                    >
                      <Icon.InfoCircle
                        // title="Text entered in this field will appear in the Incident message and notification sent to team members"
                        className="iconBoxShadowOnHover"
                      ></Icon.InfoCircle>
                    </OverlayTrigger>
                  </IconContext.Provider>
                </Col>
              </Row>

              {showemoji && (
                <Form.Group>
                  <div style={{ marginTop: "10px" }}>
                    <tr>
                      <th>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Bell" relationship="label">
                            <span>🔔</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Fire" relationship="label">
                            <span>🔥</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Thunderstorm" relationship="label">
                            <span>⛈️</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Warning" relationship="label">
                            <span>⚠️</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="SOS" relationship="label">
                            <span>🆘</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="No Entry" relationship="label">
                            <span>⛔</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Radioactive" relationship="label">
                            <span>☢️</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Biohazard" relationship="label">
                            <span>☣️</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Cyclone" relationship="label">
                            <span>🌪️</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Snow" relationship="label">
                            <span>❄️</span>
                          </FluentTooltip>
                        </td>
                        <td
                          style={{ cursor: "pointer", fontSize: "20px" }}
                          onClick={onselecticonclick}
                        >
                          <FluentTooltip content="Stop" relationship="label">
                            <span>🛑</span>
                          </FluentTooltip>
                        </td>
                      </th>
                    </tr>
                  </div>
                </Form.Group>
              )}

              <div style={{ padding: "5px", color: "red" }}>
                {isTitleRequired && (
                  <Form.Label>
                    <span className="redLabel">
                      <b>* Title is required.</b>
                    </span>
                  </Form.Label>
                )}
                {isDuplicateInc && (
                  <Form.Label>
                    <span className="redLabel">
                      <b>
                        The incident with the same name already exists! Please
                        enter another incident name
                      </b>
                    </span>
                  </Form.Label>
                )}
              </div>
            </Form.Group>
            {props.showTravelUpdate && (
              <>
                <Form.Group className="mb-3">
                  <Form.Label>
                    <b>Travel Update</b>
                  </Form.Label>
                  <Row>
                    <Col sm={11} className="mbWidth">
                      <Form.Control
                        type="text"
                        as="textarea"
                        id="incTravelUpdate"
                        rows={6}
                        ref={incTravelUpdateInputRef}
                        maxLength={255}
                        placeholder={getTravelUpdatePlaceHolder()}
                        onChange={(e) => txtTravelUpdateOnChange(e)}
                      />
                    </Col>
                    <Col
                      sm={1}
                      style={{
                        padding: "5px 0px 0px 5px",
                        width: "5px",
                        textAlign: "center",
                        cursor: "pointer",
                      }}
                    >
                      <IconContext.Provider
                        value={{ size: "2rem", style: { margin: "1rem" } }}
                      >
                        <OverlayTrigger
                          placement="bottom"
                          overlay={
                            <Tooltip id="icon-tooltip">
                              Provide relevant details that may impact travel
                              plans.
                            </Tooltip>
                          }
                        >
                          <Icon.InfoCircle
                            // title="Provide relevant details that may impact travel plans."
                            className="iconBoxShadowOnHover"
                          ></Icon.InfoCircle>
                        </OverlayTrigger>
                      </IconContext.Provider>
                    </Col>
                  </Row>
                </Form.Group>
              </>
            )}
            {props.showGuidance && (
              <Form.Group className="mb-3">
                <Form.Label>
                  <b>Guidance</b>
                </Form.Label>
                <Row>
                  <Col sm={11} className="mbWidth">
                    <Form.Control
                      as="textarea"
                      ref={incGuidanceRef}
                      rows={6}
                      placeholder={getGuidancePlaceHolder()}
                      maxLength="4000"
                      onChange={(e) => txtGuidanceOnChange(e)}
                    />
                  </Col>

                  <Col
                    sm={1}
                    style={{
                      padding: "5px 0px 0px 5px",
                      width: "5px",
                      textAlign: "center",
                      cursor: "pointer",
                    }}
                  >
                    <IconContext.Provider
                      value={{ size: "2rem", style: { margin: "1rem" } }}
                    >
                      <OverlayTrigger
                        placement="bottom"
                        overlay={
                          <Tooltip id="icon-tooltip">
                            Provide instructions or helpful information on the
                            incident to guide the team members
                          </Tooltip>
                        }
                      >
                        <Icon.InfoCircle
                          // title="Provide instructions or helpful information on the incident to guide the team members"
                          className="iconBoxShadowOnHover"
                        ></Icon.InfoCircle>
                      </OverlayTrigger>
                    </IconContext.Provider>
                  </Col>
                </Row>
              </Form.Group>
            )}
            {props.incType == "Safety Check" && (
              <Form.Group className="mb-3">
                <Row>
                  <Col sm={11} className="mbWidth">
                    <Form.Check
                      style={{ display: "inline-block", marginTop: "8px" }}
                      type="checkbox"
                      ref={EnableSendRemindersRef}
                      checked={EnablesendremainderChecked}
                      label="Send a maximum of "
                      onChange={(e) => EnableOnChange(e)}
                    />
                    <Form.Control
                      style={{
                        display: "inline-block",
                        minWidth: "55px",
                        width: "8%",
                        marginLeft: "9px",
                        padding: ".375rem .75rem",
                        fontSize: "1rem",
                        lineHeight: "1.5",
                        color: "#212529",
                        borderColor: isFollowUpBlank
                          ? "red"
                          : "rgb(206, 212, 218)",
                        backgroundClip: "padding-box",
                        border: "1px solid " + tokens.colorNeutralStroke1,
                        paddingTop: "0px",
                        paddingBottom: "0px",

                        paddingRight: "0px",
                        paddingLeft: "10.75px",
                      }}
                      type="number"
                      maxLength={2}
                      disabled={!EnablesendremainderChecked}
                      ref={SendRemindersCountRef}
                      value={SendRemindersCountvalue}
                      onChange={(e) => SendRemindersCountOnChange(e)}
                    ></Form.Control>
                    <Form.Label
                      style={{
                        marginRight: "10px",
                        marginLeft: "10px",
                        marginTop: "8px",
                        display: "inline-block",
                      }}
                    >
                      follow-up messages every
                    </Form.Label>

                    <Form.Control
                      style={{
                        display: "inline-block",
                        minWidth: "55px",
                        width: "8%",
                        marginLeft: "5px",
                        padding: ".375rem .75rem",
                        fontSize: "1rem",
                        lineHeight: "1.5",
                        borderColor: isFollowUpTimerBlank
                          ? "red"
                          : "rgb(206, 212, 218)",
                        paddingTop: "0px",
                        paddingRight: "0px",
                        paddingLeft: "10.75px",
                        paddingBottom: "0px",
                        color: "#212529",
                        backgroundClip: "padding-box",
                        border: "1px solid " + tokens.colorNeutralStroke1,
                      }}
                      type="number"
                      maxLength={2}
                      disabled={!EnablesendremainderChecked}
                      ref={SendRemindersTimeRef}
                      value={SendRemindersTimevalue}
                      onChange={(e) => SendRemindersTimeOnChange(e)}
                    ></Form.Control>
                    <Form.Label
                      style={{
                        display: "inline-block",
                        marginRight: "10px",
                        marginLeft: "10px",
                        marginTop: "8px",
                      }}
                    >
                      minutes if user does not respond
                    </Form.Label>
                  </Col>
                  <Col
                    sm={1}
                    style={{
                      padding: "5px 0px 0px 5px",
                      width: "5px",
                      textAlign: "center",
                      cursor: "pointer",
                    }}
                  >
                    <IconContext.Provider
                      value={{ size: "2rem", style: { margin: "1rem" } }}
                    >
                      <OverlayTrigger
                        placement="bottom"
                        overlay={
                          <Tooltip id="icon-tooltip">
                            Check this box to send follow-up messages multiple
                            times to users that have not responded to the safety
                            check
                          </Tooltip>
                        }
                      >
                        <Icon.InfoCircle
                          //title=" Check this box to send follow-up messages multiple times to users that have not responded to the safety check"
                          className="iconBoxShadowOnHover"
                        ></Icon.InfoCircle>
                      </OverlayTrigger>
                    </IconContext.Provider>
                  </Col>
                </Row>
              </Form.Group>
            )}

            {/* <ul style={{listStyle:"none", paddingLeft:"0px"}}>
              <li style={{float: "left"}}>
                
                <Form.Check
                  style={{ display: "inline-block",    marginTop: "8px",marginRight: "8px"}}
                  type="checkbox"
                  ref={EnableSendRemindersRef}
                  checked={EnablesendremainderChecked}
                  
                  label="Send a maximum of "
                  onChange={(e) => EnableOnChange(e)}
                />
               
              </li>
              <li style={{float: "left"}}>
                <Form.Control
                  style={{
                 
                    width: "59px",
                   
                  }}
                  type="number"
                  
                  ref={SendRemindersCountRef}
                  value={SendRemindersCountvalue}
                  onChange={(e) => SendRemindersCountOnChange(e)}
                ></Form.Control>
              </li>
              <li style={{float: "left"}}>
                <Form.Label
                  style={{
                    marginRight: "10px",
                    marginLeft: "10px",
                    marginTop:"8px"
                    
                  }}
                >
                  follow-up messages every
                </Form.Label>
              </li>
              <li style={{float: "left"}}>
                <Form.Control
                  style={{
                   
                    width: "59px",
                    
                  }}
                  type="number"
                  ref={SendRemindersTimeRef}
                  value={SendRemindersTimevalue}
                  onChange={(e) => SendRemindersTimeOnChange(e)}
                ></Form.Control>
              </li>
              <li style={{float: "left"}}>
                <Form.Label
                  style={{
                    marginRight: "10px",
                    marginLeft: "10px",
                    marginTop:"8px"
                  }}
                >
                  minutes if user does not respond
                </Form.Label>
              </li>
             
              </ul> */}
            {/* <Form.Group className="mb-3">
            <Row>
              <Col sm={11}>
             

              </Col>

              <Col sm={1}> 
                <FluentTooltip
                  content=" Check this box to send follow-up messages multiple times to users that have not responded to the safety check."
                  relationship="label"
                >
                  <Icon.InfoCircle
                    style={{ marginTop: "8px"}}
                    className="iconBoxShadowOnHover"
                  ></Icon.InfoCircle>
                </FluentTooltip>
              </Col>
              </Row>
              
            </Form.Group> */}

            {props.showSituation && (
              <Form.Group className="mb-3">
                <Form.Label>
                  <b>Situation</b>
                </Form.Label>
                <Row>
                  <Col sm={11} className="mbWidth">
                    <Form.Control
                      as="textarea"
                      ref={incSituationRef}
                      rows={6}
                      placeholder={getSituationPlaceHolder()}
                      maxLength="2000"
                      onChange={(e) => txtSituationOnChange(e)}
                    />
                  </Col>
                  <Col
                    sm={1}
                    style={{
                      padding: "5px 0px 0px 5px",
                      width: "5px",
                      textAlign: "center",
                      cursor: "pointer",
                    }}
                  >
                    <IconContext.Provider
                      value={{ size: "2rem", style: { margin: "1rem" } }}
                    >
                      <OverlayTrigger
                        placement="bottom"
                        overlay={
                          <Tooltip id="icon-tooltip">
                            Describe the current circumstances.
                          </Tooltip>
                        }
                      >
                        <Icon.InfoCircle
                          // title="Describe the current circumstances."
                          className="iconBoxShadowOnHover"
                        ></Icon.InfoCircle>
                      </OverlayTrigger>
                    </IconContext.Provider>
                  </Col>
                </Row>
              </Form.Group>
            )}
            {props.showAdditionalInfo && (
              <Form.Group className="mb-3">
                <Form.Label>
                  <b>Additional Information</b>
                </Form.Label>
                <Row>
                  <Col sm={11} className="mbWidth">
                    <Form.Control
                      as="textarea"
                      ref={incAdditionalInfoRef}
                      rows={6}
                      placeholder={getAdditionalInfoPlaceHolder()}
                      maxLength="2000"
                      onChange={(e) => txtAdditionalInfoOnChange(e)}
                    />
                  </Col>
                  <Col
                    sm={1}
                    style={{
                      padding: "5px 0px 0px 5px",
                      width: "5px",
                      textAlign: "center",
                      cursor: "pointer",
                    }}
                  >
                    <IconContext.Provider
                      value={{ size: "2rem", style: { margin: "1rem" } }}
                    >
                      <OverlayTrigger
                        placement="bottom"
                        overlay={
                          <Tooltip id="icon-tooltip">
                            Enter key points or explanations for the Bulletin.
                          </Tooltip>
                        }
                      >
                        <Icon.InfoCircle
                          //title="Enter key points or explanations for the Bulletin."
                          className="iconBoxShadowOnHover"
                        ></Icon.InfoCircle>
                      </OverlayTrigger>
                    </IconContext.Provider>
                  </Col>
                </Row>
              </Form.Group>
            )}
            {props.showTravelUpdate && (
              <Form.Group className="mb-3">
                <Form.Label>
                  <b>Contact Information:</b>
                </Form.Label>
                <Row>
                  <Col sm={11} className="mbWidth">
                    <Form.Control
                      as="textarea"
                      ref={incContactInfoRef}
                      rows={6}
                      placeholder={getContactInfoPlaceHolder()}
                      maxLength="2000"
                      onChange={(e) => txtContactInfoOnChange(e)}
                    />
                  </Col>
                  <Col
                    sm={1}
                    style={{
                      padding: "5px 0px 0px 5px",
                      width: "5px",
                      textAlign: "center",
                      cursor: "pointer",
                    }}
                  >
                    <IconContext.Provider
                      value={{ size: "2rem", style: { margin: "1rem" } }}
                    >
                      <OverlayTrigger
                        placement="bottom"
                        overlay={
                          <Tooltip id="icon-tooltip">
                            Provide essential and up-to-date contact details.
                          </Tooltip>
                        }
                      >
                        <Icon.InfoCircle
                          // title="Provide essential and up-to-date contact details."
                          className="iconBoxShadowOnHover"
                        ></Icon.InfoCircle>
                      </OverlayTrigger>
                    </IconContext.Provider>
                  </Col>
                </Row>
              </Form.Group>
            )}

            <Form>
              {/* <Icon.Paperclip
                size={25}
                onClick={openfilecontrolonclick}
              ></Icon.Paperclip>

              <Form.Label>Attach File</Form.Label> */}
              <Button
                variant="outline-light"
                disabled={global.FileSize >= 5}
                style={{
                  backgroundColor: tokens.colorNeutralBackground1,
                  color: "#212529",
                  fontSize: "14px",
                  border: "none",
                  paddingLeft: "0px",
                  paddingTop: "0px",
                  paddingBottom: "0px",
                }}
                onClick={openfilecontrolonclick}
              >
                {" "}
                <Icon.Paperclip size={25}></Icon.Paperclip>Attach File
              </Button>
              {IsImg25MB && (
                <Form.Label style={{ color: "red" }}>
                  Your attachment size exceeds the allowed limit of 5MB.
                </Form.Label>
              )}
              {OnlyImageUpload && (
                <Form.Label style={{ color: "red" }}>
                  FileType not supported. You can only attach image files.
                </Form.Label>
              )}
              {global.FileSize >= 5 && (
                <Form.Label style={{ color: "red" }}>
                  {" "}
                  You've reached attachment limit.{" "}
                </Form.Label>
              )}
              <Form.Control
                style={{ display: "none" }}
                type="file"
                ref={openfilecontrolref}
                onChange={(e) => filecontrolchange(e)}
              ></Form.Control>
            </Form>
            {global.FileSize <= 4 && global.FileSize != 0 && (
              <Form.Label style={{ marginTop: "12px" }}>
                {" "}
                You can add {AttachmentLimit} more attachments.
              </Form.Label>
            )}
            {global.FileSize == 0 && (
              <Form.Label style={{ marginTop: "12px" }}>
                {" "}
                You can add {AttachmentLimit} attachments maximum.
              </Form.Label>
            )}

            <Form.Group className="mb-3" style={{ display: "flex" }}>
              <IncidentMediaAttachment
                files={displayfile}
                onRemoveFileClick={removeFile}
              ></IncidentMediaAttachment>
            </Form.Group>
            {showRadioButton && (
              <>
                <Form.Group className="mb-3">
                  <div key="inline-radio" className="mb-3">
                    {/* <Form.Check
                      inline
                      label="One Time"
                      name="group1"
                      onClick={(e) => {
                        onRBRecurringClick("onetime");
                      }}
                      type="radio"
                      id="rbOneTime"
                      ref={incTypeOneTimeRef}
                      defaultChecked
                    /> */}
                    <Form.Check
                      // onClick={(e) => {
                      //   onRBRecurringClick("recurring");
                      // }}
                      onClick={onRBRecurringClick}
                      inline
                      label="Recurring"
                      type="checkbox"
                      ref={incTypeRecurrRef}
                      id="rbRecurr"
                    />
                  </div>
                </Form.Group>
                {isRecurringInc && (
                  <>
                    <Form.Group
                      className="mb-3 recurringFG"
                      controlId="fgOccursEvery"
                    >
                      <Form.Label>
                        <b>Occurs Every</b>
                      </Form.Label>
                      <Multiselect
                        options={[
                          { title: "Sun", value: "0" },
                          { title: "Mon", value: "1" },
                          { title: "Tue", value: "2" },
                          { title: "Wed", value: "3" },
                          { title: "Thur", value: "4" },
                          { title: "Fri", value: "5" },
                          { title: "Sat", value: "6" },
                        ]}
                        selectedValues={selectedOccurDays}
                        closeOnSelect={false}
                        displayValue="title"
                        placeholder="Select days"
                        onSelect={(selectedList, selectedItem) => {
                          onIncOccursEverySelectDeselect(
                            selectedList,
                            selectedItem
                          );
                        }}
                        onRemove={(selectedList, selectedItem) => {
                          onIncOccursEverySelectDeselect(
                            selectedList,
                            selectedItem
                          );
                        }}
                      />
                    </Form.Group>
                    <Form.Group
                      className="mb-3 recurringFG"
                      controlId="fgRangeOfRecurrence"
                    >
                      <Row>
                        <Col>
                          <Form.Label>
                            <b>Range of Recurrence</b>
                          </Form.Label>
                        </Col>
                      </Row>
                      <Row>
                        <Col>
                          <Form.Label>Start Date and Time</Form.Label>
                        </Col>
                      </Row>
                      <Row>
                        <Col sm={3}>
                          <Form.Control
                            type="date"
                            ref={incStartDateRef}
                            id="startDate"
                            min={new Date().toJSON().slice(0, 10)}
                          />
                        </Col>
                        <Col sm={3}>
                          <Form.Control
                            type="time"
                            ref={incStartTimeRef}
                            id="startTime"
                          />
                        </Col>
                      </Row>
                      <br />
                      <Row>
                        <Col>
                          <Form.Label>End Date and Time</Form.Label>
                        </Col>
                      </Row>
                      <Row>
                        <Col sm={3}>
                          <Form.Control
                            type="date"
                            ref={incEndDateRef}
                            id="endDate"
                            min={new Date().toJSON().slice(0, 10)}
                          />
                        </Col>
                        <Col sm={3}>
                          <Form.Control
                            type="time"
                            ref={incEndTimeRef}
                            id="endTime"
                          />
                        </Col>
                      </Row>
                    </Form.Group>
                  </>
                )}
              </>
            )}
            <Form.Group className="mb-3" controlId="frmGroupRecipient">
              <Row>
                <Col>
                  <Form.Label>
                    <b>Recipients</b>
                  </Form.Label>
                </Col>
              </Row>
              <Row>
                <Col sm={11} className="mbWidth">
                  <MultiselectDropDownPopUp
                    key="drpRecipient"
                    label="Recipients"
                    displayValue="title"
                    dataId="userAadObjId"
                    btnText={
                      incSelectedMembers.length > 0
                        ? "Select Users"
                        : "Everyone"
                    }
                    placeholder="Select Users"
                    options={incMembers}
                    selectedValues={incSelectedMembers}
                    onSelect={onIncMemberSelectDeselect}
                    onRemove={onIncMemberSelectDeselect}
                  />
                </Col>
                <Col
                  sm={1}
                  style={{
                    padding: "5px 0px 0px 5px",
                    width: "5px",
                    textAlign: "center",
                    cursor: "pointer",
                  }}
                >
                  <IconContext.Provider
                    value={{ size: "2rem", style: { margin: "1rem" } }}
                  >
                    <OverlayTrigger
                      placement="bottom"
                      overlay={
                        <Tooltip id="icon-tooltip">
                          Ignore this field to send incident notifications to
                          all team members or select and send only to a few of
                          them
                        </Tooltip>
                      }
                    >
                      <Icon.InfoCircle
                        // title="Ignore this field to send incident notifications to all team members or select and send only to a few of them"
                        className="iconBoxShadowOnHover"
                      ></Icon.InfoCircle>
                    </OverlayTrigger>
                  </IconContext.Provider>
                </Col>
              </Row>
            </Form.Group>
            {showDrpMemberResponse && (
              <Form.Group className="mb-3" controlId="frmGroupResponses">
                <Row>
                  <Col>
                    <Form.Label>
                      <b>
                        Select Users where the incident responses should be
                        sent
                      </b>
                    </Form.Label>
                  </Col>
                </Row>
                <Row>
                  <Col sm={11} className="mbWidth">
                    <MultiselectDropDownPopUp
                      key="drpRespRecipient"
                      label="Select Users where the incident responses should be sent"
                      displayValue="title"
                      dataId="userAadObjId"
                      btnText="Select Users"
                      placeholder="Select Users"
                      options={incMembers}
                      selectedValues={incSelectedRespMembers}
                      onSelect={onIncResponseSelectDeselect}
                      onRemove={onIncResponseSelectDeselect}
                    />
                  </Col>
                  <Col
                    sm={1}
                    style={{
                      padding: "10px 0px 0px 5px",
                      width: "5px",
                      textAlign: "center",
                      cursor: "pointer",
                    }}
                  >
                    <IconContext.Provider
                      value={{ size: "2rem", style: { margin: "1rem" } }}
                    >
                      <OverlayTrigger
                        placement="bottom"
                        overlay={
                          <Tooltip id="icon-tooltip">
                            Safety check responses will be sent to these members
                          </Tooltip>
                        }
                      >
                        <Icon.InfoCircle
                          // title="Safety check responses will be sent to these members"
                          className="iconBoxShadowOnHover"
                        ></Icon.InfoCircle>
                      </OverlayTrigger>
                    </IconContext.Provider>
                  </Col>
                </Row>
              </Form.Group>
            )}
            {props.teamId == null &&
              props.incType == "Safety Check" &&
              userTeamInfo &&
              userTeamInfo.length > 1 && (
                <Form.Group className="mb-3" controlId="formBasicUserTeam">
                  <Form.Label>
                    <b>
                      Select Teams where the incident responses should be sent
                    </b>
                  </Form.Label>
                  <Row>
                    <Col sm={11} className="mbWidth">
                      <MultiselectDropDownPopUp
                        key="drpRespTeams"
                        label="Select Teams where the incident responses should be sent"
                        displayValue="channelName"
                        dataId="teamId"
                        btnText="Select Teams"
                        placeholder="Select Teams"
                        options={userTeamInfo}
                        selectedValues={incSelectedRespTeam}
                        onSelect={onIncTeamResponseSelectDeselect}
                        onRemove={onIncTeamResponseSelectDeselect}
                      />
                    </Col>
                    <Col
                      sm={1}
                      style={{
                        padding: "5px 0px 0px 5px",
                        width: "5px",
                        textAlign: "center",
                        cursor: "pointer",
                      }}
                    >
                      <IconContext.Provider
                        value={{ size: "2rem", style: { margin: "1rem" } }}
                      >
                        <OverlayTrigger
                          placement="bottom"
                          overlay={
                            <Tooltip id="icon-tooltip">
                              Safety check responses will be sent to these teams
                            </Tooltip>
                          }
                        >
                          <Icon.InfoCircle
                            // title="Safety check responses will be sent to these teams"
                            className="iconBoxShadowOnHover"
                          ></Icon.InfoCircle>
                        </OverlayTrigger>
                      </IconContext.Provider>
                    </Col>
                  </Row>
                </Form.Group>
              )}
            <div className="d-grid gap-2 inc-action-btn-div">
              <Form.Group className="sm-12">
                <Row>
                  <Col sm={11}>
                    {/* <Row>
                      <Col sm={isTemplate ? 6 : 4}>
                        <Button
                          variant="secondary"
                          size="lg"
                          id="btnSaveAsDraft"
                          onClick={(e) => incActionBtnOnclick(e, 1)}
                          className="create-inc-action-btn"
                          style={{ height: "100%" }}
                        >
                          Save as Draft
                        </Button>
                      </Col>
                      <Col sm={isTemplate ? 6 : 4}>
                        <Button
                          variant="secondary"
                          size="lg"
                          id="btnSaveAsDraft"
                          onClick={(e) => incActionBtnOnclick(e, 2)}
                          className="create-inc-action-btn"
                          style={{ height: "100%" }}
                        >
                          Save as Template
                        </Button>
                      </Col>
                      {!isTemplate && (
                        <Col sm={4}>
                          <Button
                            variant="primary"
                            size="lg"
                            id="btnPreviewInc"
                            onClick={(e) => incActionBtnOnclick(e, 3)}
                            className="create-inc-action-btn"
                            style={{ height: "100%" }}
                          >
                            Continue
                          </Button>
                        </Col>
                      )}
                    </Row> */}
                    <ul
                      style={{
                        listStyle: "none",
                        display: "flex",
                        justifyContent: "space-evenly",
                        paddingLeft: "0rem",
                        flexWrap: "wrap",
                      }}
                    >
                      <li style={{ margin: "5px" }}>
                        <Button
                          variant="secondary"
                          size="lg"
                          id="btnSaveAsDraft"
                          onClick={(e) => incActionBtnOnclick(e, 1)}
                          className="create-inc-action-btn"
                          style={{ height: "100%" }}
                        >
                          Save as Draft
                        </Button>
                      </li>
                      <li style={{ margin: "5px" }}>
                        <Button
                          variant="secondary"
                          size="lg"
                          id="btnSaveAsDraft"
                          onClick={(e) => incActionBtnOnclick(e, 2)}
                          className="create-inc-action-btn"
                          style={{ height: "100%" }}
                        >
                          Save as Template
                        </Button>
                      </li>
                      {!isTemplate && (
                        <li style={{ margin: "5px" }}>
                          <Button
                            variant="primary"
                            size="lg"
                            id="btnPreviewInc"
                            onClick={(e) => incActionBtnOnclick(e, 3)}
                            className="create-inc-action-btn"
                            style={{ height: "100%" }}
                          >
                            Continue
                          </Button>
                        </li>
                      )}
                    </ul>
                  </Col>
                  <Col sm={1}></Col>
                </Row>
              </Form.Group>
            </div>
          </Form>
        </Col>
        <Col className="incPreview" xl={4} lg={5}>
          <MessagePreviewComp
            incPreviewGuidanceText={previewGuidance}
            incPreviewAdditionalInfoText={previewAdditionalInfo}
            incPreviewTravelUpdateText={previewTravelUpdate}
            incPreviewContactInfoText={previewContactInfo}
            incPreviewSituationText={previewSituation}
            //incEnableSendReminders={EnableSendRemindersPreview}
            safetyCheckMessageText={incPreviewSafetyCheckMessageText.current}
            incType={props.incType}
            showTypeDescription
            showGuidance={props.showGuidance}
            showAdditionalInfo={props.showAdditionalInfo}
            showTravelUpdate={props.showTravelUpdate}
            showSituation={props.showSituation}
          />
        </Col>
      </Row>
      {showIncTemplatePopUp ? (
        <Modal
          show={showIncTemplatePopUp}
          onHide={() => setShowIncTemplatePopUp(false)}
          backdrop="static"
          keyboard={false}
          centered
          size="lg"
          className="modal-create-inc"
        >
          <Modal.Header closeButton>
            <Modal.Title></Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form>
              <Form.Group style={{ paddingLeft: "10px" }}>
                <Form.Label>
                  <b>Template name </b>
                </Form.Label>
                <Form.Control
                  style={{
                    borderColor: isTemplateRequired
                      ? "red"
                      : "rgb(206, 212, 218)",
                  }}
                  type="text"
                  id="incTemplate"
                  value={TitalNameValue}
                  onChange={() =>
                    setTitalNameValue(incTempInputRef.current.value)
                  }
                  ref={incTemplateInputRef}
                  maxLength={200}
                />
                <div style={{ padding: "5px" }}>
                  {isTemplateRequired && (
                    <Form.Label style={{ color: "red" }}>
                      <span className="redLabel">
                        <b>* Template is required.</b>
                      </span>
                    </Form.Label>
                  )}
                </div>
              </Form.Group>
            </Form>
          </Modal.Body>
          <Modal.Footer>
            <Button
              onClick={handleTemplatePopupClose}
              id="btnCancelUI"
              variant="secondary"
            >
              Cancel
            </Button>
            <Button onClick={onBtnSaveClick} id="btnSaveUI" variant="primary">
              Save
            </Button>
          </Modal.Footer>
        </Modal>
      ) : (
        ""
      )}
      <ErrorDialogComponent />
    </>
  );
};


