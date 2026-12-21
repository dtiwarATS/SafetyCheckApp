/* eslint-disable multiline-ternary */
/* eslint-disable indent */
/* eslint-disable react/prop-types */
import React, {
  useEffect,
  useState,
  useContext,
  useMemo,
  useCallback,
  useRef,
} from "react";
import {
  tokens,
  Image,
  Checkbox,
  FluentProvider,
  Input,
  Label,
  TabList,
  SelectTabData,
  SelectTabEvent,
  TabValue,
  Tab,
  Field,
  Textarea,
  ToggleButton,
  Menu,
  MenuTrigger,
  MenuButtonProps,
  SplitButton,
  MenuPopover,
  MenuList,
  MenuItem,
  MenuButton,
  Combobox,
  Option,
  Dropdown,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogTrigger,
  Button,
  Tooltip,
  Card,
  CardPreview,
  CardHeader,
  CardFooter,
  ProgressBar,
  Popover,
  PopoverTrigger,
  PopoverSurface,
  useRestoreFocusTarget,
  MenuItemCheckbox,
  MenuItemRadio,
  MenuDivider,
  Badge,
  PopoverProps,
  Link,
  RadioGroup,
  Radio,
  Spinner,
  Switch,
} from "@fluentui/react-components";
import {
  getUserTeamInfo,
  getTeamMembersByTeamId,
  getIncDataToCopyInc,
  processError,
  deleteIncident,
  getTemplateList,
  FileSave,
  DeleteFile,
  uploadAttachmentToBlob,
  createNewIncident,
  sendSafetyCheckMessage,
  getSafetyCheckProgress,
  getFilterData,
  NewsendSafetyCheckMessage,
  generateIncidentContent,
  translateMessage,
  translateMessages,
  getAllLanguages,
} from "../service/botService";
import type { GenerateIncidentContentResult } from "../service/botService";
import {
  Add24Regular,
  Attach24Regular,
  ArrowRepeatAllFilled,
  CalendarLtr24Regular,
  Info16Regular,
  Delete20Regular,
  Emoji24Regular,
  Delete24Regular,
  Add20Regular,
  Dismiss20Regular,
  MoreHorizontal24Regular,
  AlertRegular,
  ChevronDownFilled,
  Checkmark20Regular,
  CheckmarkCircle24Regular,
  CheckmarkCircle48Filled,
  Send20Regular,
  Info20Regular,
  Sparkle24Regular,
  Copy24Regular,
  Checkmark24Regular,
} from "@fluentui/react-icons";
import { TimePicker, TimePickerProps } from "@fluentui/react-timepicker-compat";
import { DatePicker } from "@fluentui/react-datepicker-compat";
import * as utility from "../utility/utility";
import { IncidentType } from "../type";
import * as type from "../type";
import { DashboardContext } from "../DashboardNew";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import Notification from "./Notification";
import Calendar from "../img/Calendar.png";
import { log } from "console";
import { incTypeObj, tabConfig } from "../tabConfig";
import IncidentAttachmentSection from "./IncidentAttachmentSection";
import { logs } from "@microsoft/teams-js";
import DeleteComp from "./DeleteComp";
import { RecipientSelectorPopup } from "./RecipientSelector";
import {
  getIncidentDevicePreview,
  type IncidentDevicePreview,
} from "./integrations/devices/deviceApi";
import { ENABLE_DEVICE_INTEGRATIONS } from "./integrations/devices/deviceFeature";
import ResponseOptionsConfig from "./ResponseOptionsConfig";
import { useIncidentData } from "../hooks/useIncidentData";
import { cacheInvalidation } from "../utils/apiCache";
import { useAppContext } from "../context/AppContext";
import { useTranslation, isDefaultTranslationValue } from "../utils/translations";
import { showIncidentSentDialog } from "./IncidentSentDialog";
import {
  formatDateLongForDisplay,
  formatRecurrenceDateForDisplay,
  getLocalizedDatePickerStrings,
  getRecurrenceDayShortLabel,
  RECURRENCE_DAY_ORDER,
  RECURRENCE_DAY_TRANSLATION_KEYS,
  toLocalDateFromStorage,
} from "../utils/localeFormat";
import { useErrorHandler } from "../hooks/useErrorHandler";
import {
  applyDrillPrefix,
  stripDrillPrefix,
  titleHasDrillPrefix,
  resolveDrillLabel,
} from "../utils/drillUtils";
import {
  applyCopyOfPrefix,
  getCopyOfPrefix,
  getKnownCopyOfPrefixes,
  titleHasCopyOfPrefix,
} from "../utils/titlePrefixUtils";
import { parseDisabledFlagFromCsv } from "../utils/userSettings";
import {
  buildTranslatedMessagesByFieldJson,
  buildTranslatableFields,
  buildPlaceholderLabelMap,
  canonicalizePlaceholders,
  collectTranslationFailures,
  getRecipientTargetLanguages,
  getTranslatableResponseOptionTexts,
  localizePlaceholders,
  placeholderLabelsFromTranslator,
  PLACEHOLDER_INNER_LABELS,
  protectPlaceholders,
  restorePlaceholders,
  type ButtonTextTranslationGroup,
  type FieldTranslationGroup,
  type PlaceholderLabelMap,
  type TranslationEntry,
  type TargetLanguage,
} from "../utils/messageTranslation";
import TranslationPreviewModal from "./TranslationPreviewModal";
import {
  LOCATION_SOURCE_UPDATED_EVENT,
  parseLocationSourceFromIntegrationConfig,
  parseLocationSourceFromUserTeamCache,
  readTenantLocationSource,
  seedTenantLocationSourceFromIntegrationConfig,
  getIntegrationConfigureFromBotUserInfo,
  type LocationSource,
} from "../utils/locationCache";
import {
  ATTACHMENT_MAX_BYTES,
  getAcceptAttribute,
  isAllowedAttachment,
  isDocumentAttachment,
  isImageAttachment,
} from "../utils/attachmentConfig";

const normalizeIncidentTypeId = (value: unknown): number | null => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : null;
};

const getIncidentTypeConfigById = (
  typeId: number,
): { incType: string; tabValue: TabValue } => {
  switch (typeId) {
    case 2:
      return { incType: "Safety Alert", tabValue: "tab2" };
    case 3:
      return { incType: "Important Bulletin", tabValue: "tab3" };
    case 4:
      return { incType: "Travel Advisory", tabValue: "tab4" };
    case 5:
      return { incType: "Stakeholder Notice", tabValue: "tab5" };
    case 1:
    default:
      return { incType: "Safety Check", tabValue: "tab1" };
  }
};

/** Valid weekday tokens in `SelectDays` ("1" Monday … "7" Sunday). */
const parseRecurrenceDayTokens = (selectDays: unknown): string[] => {
  if (selectDays == null || selectDays === "") return [];
  return String(selectDays)
    .split(",")
    .map((d) => d.trim())
    .filter((d) => /^[1-7]$/.test(d));
};

const hasRecurrenceDays = (selectDays: unknown): boolean =>
  parseRecurrenceDayTokens(selectDays).length > 0;

/** Team display name from API is `teamName + ' - ' + channelName`; blank names become "-" / " - ". */
const getTeamDisplayName = (team: any): string =>
  String(team?.channelName || team?.teamName || "").trim();

const hasValidTeamName = (team: any): boolean => {
  const name = getTeamDisplayName(team);
  return !!name && name !== "-" && name !== "–";
};

export const CreateIncidentUi: React.FC<IncidentType> = (props) => {
  const userTheme = useTeamsFluentTheme();
  const { t, language, getEnglishValue, getCachedValuesForKey } =
    useTranslation();

  const drillLabel = resolveDrillLabel(t("drill"));
  const drillLabelsForDetect = useMemo(() => {
    const cached = getCachedValuesForKey("drill") || [];
    const english = getEnglishValue("drill");
    return Array.from(
      new Set(
        [drillLabel, english, "DRILL", ...cached]
          .map((v) => String(v || "").trim())
          .filter(Boolean),
      ),
    );
  }, [drillLabel, getCachedValuesForKey, getEnglishValue]);
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: props?.teamId,
    userName: props?.userName,
    userAadObjId: props?.userId,
  });
  const initialIncidentTypeId =
    props.isCopy || props.isSavedAsDraft
      ? (normalizeIncidentTypeId(props.copyIncTypeId) ?? 1)
      : 1;
  const initialIncidentTypeConfig = getIncidentTypeConfigById(
    initialIncidentTypeId,
  );
  const [showIncPopUp, setShowIncPopUp] = useState<boolean>(false);
  const [userTeamInfo, setUserTeamInfo] = useState<type.UserTeamInfoType[]>([]);
  const [currentTeamInfo, setCurrentTeamInfo] = useState<any>();
  const [incType, setIncType] = useState<string>(
    props.isCopy || props.isSavedAsDraft
      ? initialIncidentTypeConfig.incType
      : (props.incMsgType ?? "Safety Check"),
  );
  const [incTypeId, setIncTypeId] = useState(initialIncidentTypeId);
  const [showIncConfirmPopUp, setShowIncConfirmPopUp] = useState(false);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [notificationText, setNotificationText] = useState<string>("");
  const [showProgressPopUp, setShowProgressPopUp] = useState(false);
  const [createdIncidentData, setCreatedIncidentData] = useState<any>(null); // Store created incident for immediate UI update
  const dashboardCtx: any = useContext(DashboardContext);
  const suppressModalRef = useRef(false);
  const autoSendRef = useRef(false);
  const hasAutoSentRef = useRef(false);
  const pendingAutoSendRecipientIdsRef = useRef<string[] | null>(null);
  const [incMembers, setIncMembers] = useState<type.membersType[]>([]);
  const [isRecurringInc, setIsRecurringInc] = useState<boolean>(false);
  const [RepeatEveryXXMin, setRepeatEveryXXMin] = useState<boolean>(false);
  const [DeleteTemplateDialog, setDeleteTemplateDialog] =
    useState<boolean>(false);
  const [isDuplicateInc, setIsDuplicateInc] = useState<boolean>(false);
  const [IsImg25MB, setIsImg25MB] = useState<boolean>(false);
  const [AttachmentLimit, setAttachmentLimit] = useState<number>(5);
  const [isTemplate, setIsTemplate] = useState<boolean>(false);
  const [selectTemplateId, setSelectTemplateId] = useState<string>("-1");
  const [selectTemplateText, setSelectTemplateText] = useState<string>("");
  const [showIncTemplatePopUp, setShowIncTemplatePopUp] = useState(false);
  const [EnablesendremainderChecked, setEnablesendremainderChecked] =
    useState(false);
  const [openEmoji, setOpenEmoji] = React.useState(false);
  const [SendRemindersCountvalue, setSendRemindersCountvalue] = useState(0);
  const [SendRemindersTimevalue, setSendRemindersTimevalue] = useState(0);

  const [DefaultRecurrenceSelected, setDefaultRecurrenceSelected] = useState<
    string[]
  >(["NotRepeat"]);
  const [DefaultSelectedRepeateveryxxMin, setDefaultSelectedRepeateveryxxMin] =
    useState<string[]>(["DoseNotRepeateveryxx"]);

  const [RecurrenceDropdownText, setRecurrenceDropdownText] =
    useState("Does Not Repeat");
  const [
    RepeateveryxxMinDropdownDefaultText,
    setRepeateveryxxMinDropdownDefaultText,
  ] = useState("Send 0 follow-up messages every 0 minutes");
  const [SafetyCheckRecurrenceStartDate, setSafetyCheckRecurrenceStartDate] =
    useState<any>();
  const [SafetyCheckRecurrenceStartTime, setSafetyCheckRecurrenceStartTime] =
    useState<any>();
  const [SafetyCheckRecurrenceEndTime, setSafetyCheckRecurrenceEndTime] =
    useState<any>();
  const [selectedTabValue, setSelectedTabValue] = useState<TabValue>(
    props.isCopy || props.isSavedAsDraft
      ? initialIncidentTypeConfig.tabValue
      : "tab1",
  );
  const [isTitleReq, setIsTitleReq] = useState(false);
  const [SafetyCheckRecurrenceEndDate, setSafetyCheckRecurrenceEndDate] =
    useState<any>();
  const [TitleSelectionstart, setTitleSelectionstart] = useState(0);
  const [isFollowUpBlank, setIsFollowUpBlank] = useState(false);
  const [isFollowUpTimerBlank, setIsFollowUpTimerBlank] = useState(false);
  const incTitleRef = React.useRef("");
  // Device integrations: Safety Check calls the selected users' desk phones; a Safety Alert
  // plays on all speakers + signage unless "Alert devices" is unticked.
  const [devicePreview, setDevicePreview] = useState<IncidentDevicePreview | null>(null);
  const [alertDevices, setAlertDevices] = useState(true);
  // Bumps when a draft/copy finishes loading, so the unsaved-changes baseline is taken after it.
  const [draftLoadedVersion, setDraftLoadedVersion] = useState(0);
  // Guards against a second Send while the incident is being created.
  const sendingRef = React.useRef(false);
  const [isSending, setIsSending] = useState(false);
  // Shown in the audience bar, Preview and "Incident created".
  const deviceCount = !ENABLE_DEVICE_INTEGRATIONS || !devicePreview
    ? 0
    : Number(incTypeId) === 2
      ? alertDevices
        ? devicePreview.total
        : 0
      : Number(incTypeId) === 1
        ? devicePreview.deskPhones
        : 0;
  const deviceCountText = (one: string, many: string) =>
    deviceCount === 1 ? t(one) : t(many).replace("{count}", String(deviceCount));
  const incTitleInputRef = React.useRef("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [incidentTitle, setIncidentTitle] = useState("");
  const [markAsDrill, setMarkAsDrill] = useState(false);
  const [incidentGuidance, setIncidentGuidance] = useState("");
  const [incidentAdditionalInfo, setIncidentAdditionalInfo] = useState("");
  const [incidentContactInfo, setIncidentContactInfo] = useState("");
  const [incidentSituation, setIncidentSituation] = useState("");
  const [incidentTravelUpdate, setIncidentTravelUpdate] = useState("");
  const incTemplateInputRef = React.useRef("");
  const incGuidanceRef = React.useRef("");
  const incAdditionalInfoRef = React.useRef("");
  const incTravelUpdateInputRef = React.useRef("");
  const incContactInfoRef = React.useRef("");
  const incSituationRef = React.useRef("");
  const incSelectedTeam = React.useRef("-1");
  const [TitalNameValue, setTitalNameValue] = useState("");
  const showRadioButton: boolean = incType == "Safety Check";
  const showDrpMemberResponse: boolean = incType
    ? incType == "Safety Check"
    : true;
  const [SelectDays, setSelectDays] = useState<any>("1,2,3,4,5");
  const incidentMembers = React.useRef([]);
  const incidentResponseMember = React.useRef([]);
  const incidentResponseTeam = React.useRef([]);
  const incidentOccursEvery = React.useRef([]);
  const incPreviewSafetyCheckMessageText = React.useRef("");
  const incPreviewGuidanceText = React.useRef("");
  const skipDefaultGuidanceFromPrefillRef = React.useRef(false);
  const pendingRecipientPrefillRef = React.useRef<string[] | null>(null);
  const incPreviewAdditionalInfoText = React.useRef("");
  const incPreviewTravelUpdateText = React.useRef("");
  const incPreviewContactInfoText = React.useRef("");
  const incPreviewSituationText = React.useRef("");
  const [previewGuidance, setPreviewGuidance] = useState(null);
  const [previewAdditionalInfo, setPreviewAdditionalInfo] = useState(null);
  const [previewTravelUpdate, setPreviewTravelUpdate] = useState(null);
  const [previewContactInfo, setPreviewContactInfo] = useState(null);
  const [previewSituation, setPreviewSituation] = useState(null);
  const [showemoji, setshowemoji] = useState(false);
  const restoreFocusTargetAttribute = useRestoreFocusTarget();
  const teamMenuRestoreFocusTarget = useRestoreFocusTarget();

  let [tempfileincId, settempfileincId] = useState<number>();
  let [DefaultUserNameDropdown, setDefaultUserNameDropdown] = useState<
    string[]
  >([]);
  let [DefaultUserName, setDefaultUserName] = useState<string>("");
  const [NewModalMessage, setNewModalMessage] = useState(String);
  const [TeamMembercount, setTeamMembercount] = useState(0);
  // Draft/copy opens with the full roster and the saved recipients resolving
  // on separate requests. Keep the banner on the saved audience so a later
  // roster response cannot flip the count.
  const incMembersCountRef = useRef(0);
  const specificRecipientAudienceRef = useRef(false);
  const draftAudienceResolvedRef = useRef(
    !(props.isCopy || props.isSavedAsDraft),
  );
  const draftLoadGenerationRef = useRef(0);
  const [audienceReady, setAudienceReady] = useState(
    !(props.isCopy || props.isSavedAsDraft),
  );
  // The form stays mounted behind the dialog, so a draft open must drop the
  // preloaded team-wide count before paint. Otherwise the banner shows the
  // full roster, then the saved recipients, then the roster again.
  const openingSavedAudience = Boolean(
    props.showPopup && (props.isCopy || props.isSavedAsDraft),
  );
  const savedAudienceKey = openingSavedAudience
    ? `${props.isSavedAsDraft ? "draft" : "copy"}:${String(props.incId ?? "")}`
    : "";
  const [trackedSavedAudienceKey, setTrackedSavedAudienceKey] =
    useState(savedAudienceKey);
  if (savedAudienceKey && trackedSavedAudienceKey !== savedAudienceKey) {
    setTrackedSavedAudienceKey(savedAudienceKey);
    specificRecipientAudienceRef.current = false;
    draftAudienceResolvedRef.current = false;
    setAudienceReady(false);
  } else if (!savedAudienceKey && trackedSavedAudienceKey) {
    setTrackedSavedAudienceKey("");
  }
  const publishExplicitAudienceCount = (
    count: number,
    isEntireRoster: boolean,
  ) => {
    specificRecipientAudienceRef.current = !isEntireRoster;
    draftAudienceResolvedRef.current = true;
    setTeamMembercount(count);
    setAudienceReady(true);
  };
  const setIncMemberRoster = (members: type.membersType[] | null | undefined) => {
    const list = Array.isArray(members) ? members : [];
    incMembersCountRef.current = list.length;
    setIncMembers(list);
    if (specificRecipientAudienceRef.current) return;
    if (!draftAudienceResolvedRef.current) return;
    setTeamMembercount(list.length);
    setAudienceReady(true);
  };
  const [DefaultMultipleTeamId, setDefaultMultipleTeamId] =
    useState<Record<string, string[]>>();
  const [TeamName, setTeamName] = useState("");
  const [TemplateName, setTemplateName] = useState("None");
  const [fullTemplateName, setfullTemplateName] = useState("None");
  const [displayfile, setdisplayfile] = useState<any>();
  const [recurrenceText, setRecurrenceText] = useState<string>("");
  const [isRecurrence, setIsRecurrence] = useState<boolean>(false);
  const [showRecipientPopup, setShowRecipientPopup] = useState(false);
  const [showResponseRecipientsPopup, setShowResponseRecipientsPopup] =
    useState(false);
  const [selectedRecipients, setSelectedRecipients] = useState<User[]>([]);
  const [countryList, setCountryList] = useState<any>([]);
  const [cityList, setCityList] = useState<any>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [translateForRecipients, setTranslateForRecipients] = useState(false);
  const [translationFieldGroups, setTranslationFieldGroups] = useState<
    FieldTranslationGroup[]
  >([]);
  const [translationResponseOptions, setTranslationResponseOptions] = useState<
    ButtonTextTranslationGroup[]
  >([]);
  const [translationLanguageCount, setTranslationLanguageCount] = useState(0);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showTranslationPreview, setShowTranslationPreview] = useState(false);

  // Dummy data for demonstration
  const users = [
    {
      id: "1",
      name: "Alice Smith",
      department: "HR",
      city: "London",
      country: "UK",
      display: "HR, London, UK",
    },
    {
      id: "2",
      name: "Bob Johnson",
      department: "Engineering",
      city: "New York",
      country: "USA",
      display: "Engineering, New York, USA",
    },
    // ... more users
  ];

  const [responseOptionValue, setResponseOptionValue] =
    useState<string>("buttons");
  //onclick weekdays value set
  const dayClick = (val) => {
    if (SelectDays.indexOf(val.toString()) != "-1") {
      let dayval = SelectDays.replace(val.toString(), "")
        .trim()
        .replace(/(^,)|(,$)/g, "")
        .replace(/(,,)/g, ",");
      if (!hasRecurrenceDays(dayval)) return;
      setSelectDays(dayval);
    } else {
      let dayval = SelectDays + "," + val.toString();
      dayval = dayval.replace(/(^,)|(,$)/g, "");
      setSelectDays(dayval);
    }
  };
  useEffect(() => {
    if (!isRecurrence) {
      setRecurrenceText("");
      return;
    }
    let dayString = "";
    if (SelectDays && SelectDays.length > 0) {
      const daysArray = SelectDays.split(",");
      dayString = daysArray
        .map((day) => t(RECURRENCE_DAY_TRANSLATION_KEYS[day] || ""))
        .filter(Boolean)
        .join(", ");
    }
    if (dayString !== "" && SafetyCheckRecurrenceEndDate) {
      setRecurrenceText(
        `${t("repeatEvery")} ${dayString} ${t("until")} ${formatRecurrenceDateForDisplay(SafetyCheckRecurrenceEndDate, language)}`,
      );
    }
  }, [isRecurrence, SelectDays, SafetyCheckRecurrenceEndDate, language, t]);
  useEffect(() => {
    // When dialog is opened
    if (props.showPopup) {
      const intentOnOpen = appState?.createIncidentIntent;
      if (!intentOnOpen?.suppressModal) {
        setShowIncPopUp(true);
      }
      getUsersData();

      // Check if it's copy or draft mode
      if (props.isCopy || props.isSavedAsDraft) {
        getIncDataToCopyIncRec(props.incId);
      } else {
        // Handle createIncidentIntent from Travel Alerts or Weather Alerts (direct incident creation)
        const intent = appState?.createIncidentIntent;
        if (intent && intent.incMsgType === "Travel Advisory") {
          setIncType("Travel Advisory");
          setIncTypeId(4);
          setSelectedTabValue("tab4");
          setResponseOptions([{ id: 1, option: t("acknowledged"), color: "" }]);
          setResponseOptionValue("buttons");
          // Apply prefill even if partial; fallback title when prefill.title is falsy
          const title =
            intent.prefill?.title?.trim() || t("travelAdvisory");
          const guidance = intent.prefill?.guidance ?? "";
          const travelUpdate = intent.prefill?.travelUpdate ?? "";
          setIncidentTitle(title);
          settextboxvalue(title);
          setIncidentGuidance(guidance);
          setIncidentTravelUpdate(travelUpdate);
          // Apply to inputs/preview after Travel Advisory fields mount (incTypeId === 4)
          window.setTimeout(() => {
            if (incGuidanceRef?.current) {
              incGuidanceRef.current.value = guidance;
              updateGuidancePreview(guidance);
            }
            if (incTravelUpdateInputRef?.current) {
              incTravelUpdateInputRef.current.value = travelUpdate;
              updateTravelUpdatePreview(travelUpdate);
            }
          }, 0);

          setCreateIncidentIntent(null);
        } else if (intent && intent.incMsgType === "Safety Check") {
          suppressModalRef.current = Boolean(intent.suppressModal);
          autoSendRef.current = Boolean(intent.autoSend);
          skipDefaultGuidanceFromPrefillRef.current = true;
          setIncType("Safety Check");
          setIncTypeId(1);
          setSelectedTabValue("tab1");
          const title = intent.prefill?.title?.trim() || "Fire Drill";
          const guidance = intent.prefill?.guidance ?? "";
          const recipientIds = (intent.prefill?.recipientIds || []).filter(
            Boolean,
          );
          setIncidentTitle(title);
          settextboxvalue(title);
          setIncidentGuidance(guidance);
          if (recipientIds.length > 0) {
            pendingRecipientPrefillRef.current = recipientIds;
            applySafetyCheckRecipientPrefill(recipientIds);
          }
          if (incGuidanceRef?.current) {
            incGuidanceRef.current.value = guidance;
            updateGuidancePreview(guidance);
          }
          setCreateIncidentIntent(null);

          if (suppressModalRef.current) {
            setShowIncPopUp(false);
          }

          if (
            autoSendRef.current &&
            !hasAutoSentRef.current &&
            recipientIds.length > 0
          ) {
            pendingAutoSendRecipientIdsRef.current = recipientIds;
          }
        }
      }
    } else {
      // When dialog is closed
      setNullCtl();
    }
  }, [
    props.showPopup,
    appState?.createIncidentIntent,
    setCreateIncidentIntent,
  ]);

  // Track when incident data is loaded for copy or draft mode
  const [copiedIncidentTeamId, setCopiedIncidentTeamId] = React.useState<
    string | null
  >(null);

  // Set team selection in copy or draft mode after both userTeamInfo and incident data are loaded
  useEffect(() => {
    if (
      (props.isCopy || props.isSavedAsDraft) &&
      userTeamInfo &&
      userTeamInfo.length > 0 &&
      copiedIncidentTeamId
    ) {
      const copiedTeamId = copiedIncidentTeamId;

      console.log("🔍 useEffect: Checking team selection in copy/draft mode", {
        copiedTeamId,
        userTeamInfo: userTeamInfo.map((t) => ({
          teamId: t.teamId,
          channelId: (t as any).channelId,
          channelName: (t as any).channelName,
          teamName: t.teamName,
        })),
        currentDefaultMultipleTeamId: DefaultMultipleTeamId,
        currentTeamName: TeamName,
      });

      // Try to find by teamId first, then by channelId if teamId doesn't match.
      // Skip blank team names only when the user has more than one team.
      const matchingTeam = userTeamInfo.find((team) => {
        const idMatches =
          team.teamId === copiedTeamId ||
          (team as any).channelId === copiedTeamId;
        if (!idMatches) return false;
        if (userTeamInfo.length > 1 && !hasValidTeamName(team)) return false;
        return true;
      });

      if (matchingTeam) {
        // Get the exact channelName from the matching team (must match exactly with MenuItemRadio name prop)
        const channelName =
          (matchingTeam as any).channelName || matchingTeam.teamName || "";
        // Get the exact teamId to use as value (must match MenuItemRadio value prop)
        const teamIdToUse = matchingTeam.teamId;

        // Check if team selection is already set correctly
        const isAlreadySet =
          DefaultMultipleTeamId &&
          Object.keys(DefaultMultipleTeamId).includes(channelName) &&
          DefaultMultipleTeamId[channelName]?.includes(teamIdToUse) &&
          TeamName === channelName;

        if (!isAlreadySet) {
          console.log(
            "🔍 useEffect: Setting team selection in copy/draft mode:",
            {
              copiedTeamId,
              channelName,
              teamIdToUse,
              matchingTeam,
              currentDefaultMultipleTeamId: DefaultMultipleTeamId,
              currentTeamName: TeamName,
            },
          );

          // Set the selected team ref
          incSelectedTeam.current = teamIdToUse;

          // Set the team name for display (use full channelName, not truncated)
          setTeamName(channelName);

          // Set the default multiple team ID state using exact channelName as the key
          // Format: { [channelName]: [teamId] } where channelName matches MenuItemRadio name and teamId matches value
          const newDefaultMultipleTeamId = {
            [channelName]: [teamIdToUse],
          };
          setDefaultMultipleTeamId(newDefaultMultipleTeamId);

          console.log("✅ useEffect: Set DefaultMultipleTeamId and TeamName:", {
            DefaultMultipleTeamId: newDefaultMultipleTeamId,
            TeamName: channelName,
          });

          // Also set currentTeamInfo for consistency
          setCurrentTeamInfo(matchingTeam);

          // Load team members for the selected team. The roster must not
          // replace a draft/copy audience that is limited to specific people.
          getTeamMembersByTeamId(teamIdToUse, props.userId, undefined, "tenant")
            .then((memberData: type.membersType[]) => {
              setIncMemberRoster(memberData);
            })
            .catch((err) => {
              console.error("Error loading team members:", err);
              showError(err, "Error", "Error loading team members");
            });
        } else {
          console.log("✅ Team selection already set correctly");
        }
      } else {
        console.warn(
          "⚠️ Could not find matching team for copied incident teamId:",
          copiedTeamId,
        );
      }
    }
  }, [props.isCopy, props.isSavedAsDraft, userTeamInfo, copiedIncidentTeamId]);
  useEffect(() => {
    setShowIncPopUp(true);
    getUsersData();

    // Check if it's copy or draft mode
    if (props.isCopy || props.isSavedAsDraft) {
      getIncDataToCopyIncRec(props.incId);
    } else {
      // Regular template handling - filter by isSaveAsTemplate flag and current incTypeId
      if (props && props.finalArray) {
        const templates = props.finalArray?.filter(
          (inc) =>
            (inc.isSaveAsTemplate === true || inc.isSaveAsTemplate === 1) &&
            inc.incTemplate &&
            (inc.incTypeId == incTypeId || inc.incId == -1),
        );
        const templatesWithNone = ensureNoneOptionInTemplateList(
          templates,
          incTypeId,
        );
        setTemplateList(templatesWithNone);
        if (templatesWithNone?.length) {
          setselectedTemplatevalue({
            [templatesWithNone[0]["incTemplate"]]: [
              templatesWithNone[0]["incId"],
            ],
          });
          setselectedTemplateId(templatesWithNone[0]["incId"]);
        }
      }
    }

    let incCreatedByName = props.botUserInfo.user_name;
    setDefaultUserNameDropdown([
      props.botUserInfo.user_aadobject_id || props.botUserInfo.user_id,
    ]);
    setDefaultUserName(props.botUserInfo.user_name);
    if (props.userId != null) {
      getUserTeamInfo(props.userId).then(
        (userTeamInfoResp: type.UserTeamInfoType[]) => {
          setUserTeamInfo(userTeamInfoResp[0]);

          // In copy mode, don't set default team - let getIncDataToCopyIncRec handle it
          if (!props.isCopy) {
            const teams = userTeamInfoResp[0] || [];
            const skipBlankNames = teams.length > 1;
            let curTeam = teams.filter(
              (team) =>
                team.teamId == props.teamId &&
                (!skipBlankNames || hasValidTeamName(team)),
            );
            const fallbackTeam = skipBlankNames
              ? teams.find(hasValidTeamName)
              : teams[0];
            setCurrentTeamInfo(
              curTeam.length ? curTeam[0] : fallbackTeam || null,
            );
          }

          if (props.showPopup) {
            setShowIncPopUp(true);
          }
        },
      );
    }
    setRecurringFieldValue();
    const tempIncTemplate =
      props.finalArray?.some((item: any) => item.incId === props.incId) ||
      false;

    setIsTemplate(tempIncTemplate);
    if (incDataObj.current == null) {
      incDataObj.current = {};
    }

    global.FileSize = 0;
    global.FilesDataSize = 5;
    setAttachmentLimit(global.FilesDataSize);

    const filedataid = new Date();
    var ticks = filedataid.getTime().toString().slice(7);
    //const milliseconds = filedataid.getMilliseconds();
    settempfileincId(ticks);
    return () => {
      // alert("unload tab page");
    };
  }, []);
  useEffect(() => {
    // if (incTypeId == 1) {
    //   setIncidentGuidance(`This is a safety check from <b>${props?.botUserInfo?.user_name}</b> on behalf of <b><selectedResponseMemberStr></b>. We think you may be affected by <b><Title></b>. Mark yourself as safe, or ask for assistance.`);
    // }
    if (incTypeId == 1) {
      if (skipDefaultGuidanceFromPrefillRef.current) {
        skipDefaultGuidanceFromPrefillRef.current = false;
      } else {
        setIncidentGuidance(
          localizePlaceholders(
            t("thisIsASafetyCheckFrom"),
            placeholderLabelsFromTranslator(t),
          ),
        );
      }
    } else {
      setIncidentGuidance("");
    }

    // Update templates when incTypeId changes (when user switches tabs)
    if (props && props.finalArray && !props.isCopy && !props.isSavedAsDraft) {
      const templates = props.finalArray?.filter(
        (inc) =>
          (inc.isSaveAsTemplate === true || inc.isSaveAsTemplate === 1) &&
          inc.incTemplate &&
          (inc.incTypeId == incTypeId || inc.incId == -1),
      );
      const templatesWithNone = ensureNoneOptionInTemplateList(
        templates,
        incTypeId,
      );
      setTemplateList(templatesWithNone);
      if (templatesWithNone?.length) {
        setselectedTemplatevalue({
          [templatesWithNone[0]["incTemplate"]]: [
            templatesWithNone[0]["incId"],
          ],
        });
        setselectedTemplateId(templatesWithNone[0]["incId"]);
      } else {
        // Reset template selection if no templates found
        setselectedTemplatevalue({});
        setselectedTemplateId("-1");
        setTemplateName("None");
      }
    }
  }, [incTypeId]);

  // Update templates when finalArray changes (e.g., after saving a new template)
  useEffect(() => {
    if (props && props.finalArray && !props.isCopy && !props.isSavedAsDraft) {
      const templates = props.finalArray?.filter(
        (inc) =>
          (inc.isSaveAsTemplate === true || inc.isSaveAsTemplate === 1) &&
          inc.incTemplate &&
          (inc.incTypeId == incTypeId || inc.incId == -1),
      );
      const templatesWithNone = ensureNoneOptionInTemplateList(
        templates,
        incTypeId,
      );
      setTemplateList(templatesWithNone);
      if (templatesWithNone?.length) {
        setselectedTemplatevalue({
          [templatesWithNone[0]["incTemplate"]]: [
            templatesWithNone[0]["incId"],
          ],
        });
        setselectedTemplateId(templatesWithNone[0]["incId"]);
      } else {
        // Reset template selection if no templates found
        setselectedTemplatevalue({});
        setselectedTemplateId("-1");
        setTemplateName("None");
      }
    }
  }, [props.finalArray, incTypeId]);

  const openfilecontrolref = React.useRef<HTMLInputElement>(null);
  const openfilecontrolonclick = () => {
    openfilecontrolref.current?.click();
  };

  // Helper function to ensure "None" option is always in template list
  const ensureNoneOptionInTemplateList = (
    templates: any[],
    currentIncTypeId: number,
  ): any[] => {
    const noneOption = {
      incId: -1,
      incTemplate: "None",
      incTypeId: currentIncTypeId,
      isSaveAsTemplate: false,
    };
    const hasNone = templates.some(
      (t) => t.incId === -1 && t.incTemplate === "None",
    );
    if (!hasNone) {
      return [noneOption, ...templates];
    }
    return templates;
  };

  const isGlobalTemplate = (
    templateId: string | number | null | undefined,
  ): boolean => {
    if (!templateId || String(templateId) === "-1") return false;
    const template =
      templateList.find((t) => String(t.incId) === String(templateId)) ??
      props.finalArray?.find(
        (t: any) => String(t.incId) === String(templateId),
      );
    if (!template) return false;
    return String(template.teamId ?? template.channelId ?? "") === "-1";
  };

  //default set DateTime For Recurrance
  const setRecurringFieldValue = () => {
    const startDate = utility.formatedDate("yyyy-MM-dd", new Date());
    setSafetyCheckRecurrenceStartDate(startDate);

    const nextWeekDate = new Date();
    nextWeekDate.setDate(nextWeekDate.getDate() + 7);
    const endDate = utility.formatedDate("yyyy-MM-dd", nextWeekDate);
    setSafetyCheckRecurrenceEndDate(endDate);

    setSafetyCheckRecurrenceStartTime("10:00");
    setSafetyCheckRecurrenceEndTime("10:00");
  };
  useEffect(() => {
    toggleBtnDisabledAttr("btnNewIncConfirm", false);
    if (showIncConfirmPopUp) {
      // Move focus to the message preview so screen readers announce it.
      setTimeout(() => {
        const el = document.getElementById("lblSafetyCheckMessageText");
        if (!el) return;
        try {
          (el as any).focus({ preventScroll: true });
        } catch {
          (el as any).focus?.();
        }
      }, 0);
    }
  }, [showIncConfirmPopUp]);

  const incDataObj = React.useRef(null);

  const toggleBtnDisabledAttr = (btnId, isDisabled) => {
    if (btnId != null) {
      const btnCtl = document.getElementById(btnId);
      if (btnCtl != null) {
        if (isDisabled) {
          btnCtl.disabled = isDisabled;
        } else {
          btnCtl.removeAttribute("disabled");
        }
      }
    }
  };

  // Import useIncidentData hook to refresh incident list with cache invalidation
  const { refreshIncidents } = useIncidentData(props.teamId, props.userId);
  const {
    state: appState,
    setIncidentList,
    setIncidentTemplates,
    markIncidentDeleted,
    setShowCreateIncident,
    setHideNewCreateIncidentForm,
    setCreateIncidentIntent,
    setHighlightedIncidentId,
  } = useAppContext();

  const isAIGenerateDisabled = useMemo(() => {
  const currentTeamId = String(props.teamId || "");

  if (!Array.isArray(appState?.userTeamData)) return false;

  let team:any = null;

  if (currentTeamId === "") {
    team = appState.userTeamData.find((t: any) => 
      t.DisableAIGenerateMessage === "1"||t.DisableAIGenerateMessage === "0"
    );
  } else {
    team = appState.userTeamData.find(
      (t: any) => String(t?.teamId) === currentTeamId
    );
  }

  return parseDisabledFlagFromCsv(
    team?.DisableAIGenerateMessage ?? true
  );
}, [appState?.userTeamData, props.teamId]);

  const [locationSource, setLocationSource] = useState<LocationSource | null>(
    null,
  );

  const resolveLocationSource = useCallback((): LocationSource | null => {
    const teamId = String(currentTeamInfo?.teamId ?? props.teamId ?? "").trim();
    const tenantId = String(
      currentTeamInfo?.tenant_id ??
        (appState?.botUserInfo as any)?.tenantid ??
        (appState?.botUserInfo as any)?.tenant_id ??
        "",
    ).trim();

    // Tenant cache is updated immediately in Settings (before save/reload).
    if (tenantId) {
      const cachedTenantSource = readTenantLocationSource(tenantId);
      if (cachedTenantSource) return cachedTenantSource;
    }

    if (!teamId) {
      return parseLocationSourceFromIntegrationConfig(
        getIntegrationConfigureFromBotUserInfo(appState?.botUserInfo),
      );
    }

    const fromUserTeamCache = parseLocationSourceFromUserTeamCache(
      props.userId,
      teamId,
    );
    if (fromUserTeamCache) return fromUserTeamCache;

    const teamRow = Array.isArray(appState?.userTeamData)
      ? appState.userTeamData.find(
          (t: any) => String(t?.teamId ?? "").trim() === teamId,
        )
      : null;
    const fromAppTeamRow = parseLocationSourceFromIntegrationConfig(
      (teamRow as any)?.INTEGRATION_CONFIGURE,
    );
    if (fromAppTeamRow) return fromAppTeamRow;

    const fromBot = parseLocationSourceFromIntegrationConfig(
      getIntegrationConfigureFromBotUserInfo(appState?.botUserInfo),
    );
    if (fromBot) return fromBot;

    return parseLocationSourceFromIntegrationConfig(
      currentTeamInfo?.INTEGRATION_CONFIGURE,
    );
  }, [
    appState?.userTeamData,
    appState?.botUserInfo,
    currentTeamInfo?.INTEGRATION_CONFIGURE,
    currentTeamInfo?.teamId,
    currentTeamInfo?.tenant_id,
    props.teamId,
    props.userId,
  ]);

  useEffect(() => {
    const teamId = String(currentTeamInfo?.teamId ?? props.teamId ?? "").trim();
    const tenantId = String(
      currentTeamInfo?.tenant_id ??
        (appState?.botUserInfo as any)?.tenantid ??
        (appState?.botUserInfo as any)?.tenant_id ??
        "",
    ).trim();
    const teamRow = Array.isArray(appState?.userTeamData)
      ? appState.userTeamData.find(
          (t: any) => String(t?.teamId ?? "").trim() === teamId,
        )
      : null;
    const integrationConfigure =
      (teamRow as any)?.INTEGRATION_CONFIGURE ??
      currentTeamInfo?.INTEGRATION_CONFIGURE ??
      getIntegrationConfigureFromBotUserInfo(appState?.botUserInfo);

    if (tenantId) {
      seedTenantLocationSourceFromIntegrationConfig(
        tenantId,
        integrationConfigure,
      );
    }
    setLocationSource(resolveLocationSource());
  }, [
    resolveLocationSource,
    appState?.userTeamData,
    appState?.botUserInfo,
    currentTeamInfo?.INTEGRATION_CONFIGURE,
    currentTeamInfo?.teamId,
    currentTeamInfo?.tenant_id,
    props.teamId,
  ]);

  // Keep currentTeamInfo in sync when Settings updates team data in AppContext.
  useEffect(() => {
    const teamId = String(currentTeamInfo?.teamId ?? props.teamId ?? "").trim();
    if (!teamId || !Array.isArray(appState?.userTeamData)) return;

    const teamRow = appState.userTeamData.find(
      (t: any) => String(t?.teamId ?? "").trim() === teamId,
    );
    if (!teamRow) return;

    setCurrentTeamInfo((prev: any) => {
      if (!prev || String(prev?.teamId ?? "").trim() !== teamId) {
        return teamRow;
      }
      if (
        prev.FILTER_ENABLED === teamRow.FILTER_ENABLED &&
        (prev as any).INTEGRATION_CONFIGURE ===
          (teamRow as any).INTEGRATION_CONFIGURE
      ) {
        return prev;
      }
      return { ...prev, ...teamRow };
    });
  }, [appState?.userTeamData, currentTeamInfo?.teamId, props.teamId]);

  useEffect(() => {
    const teamId = String(currentTeamInfo?.teamId ?? props.teamId ?? "").trim();
    const tenantId = String(
      currentTeamInfo?.tenant_id ??
        (appState?.botUserInfo as any)?.tenantid ??
        (appState?.botUserInfo as any)?.tenant_id ??
        "",
    ).trim();

    const onSourceUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          tenantId?: string;
          teamId?: string;
          source?: LocationSource | null;
        }>
      ).detail;
      if (detail?.tenantId && tenantId && detail.tenantId !== tenantId) return;
      if (
        !detail?.tenantId &&
        detail?.teamId &&
        teamId &&
        detail.teamId !== teamId
      ) {
        return;
      }

      if (detail?.source === "manual" || detail?.source === "office365") {
        setLocationSource(detail.source);
        return;
      }
      if (detail && "source" in detail && detail.source == null) {
        setLocationSource(null);
        return;
      }
      setLocationSource(resolveLocationSource());
    };

    window.addEventListener(LOCATION_SOURCE_UPDATED_EVENT, onSourceUpdated);
    return () => {
      window.removeEventListener(LOCATION_SOURCE_UPDATED_EVENT, onSourceUpdated);
    };
  }, [
    appState?.botUserInfo,
    currentTeamInfo?.teamId,
    currentTeamInfo?.tenant_id,
    props.teamId,
    resolveLocationSource,
  ]);

  const refreshIncList = () => {
    try {
      // Use the new hook to refresh with cache invalidation (skipCache: true)
      // This ensures fresh data is fetched after creating/updating an incident
      console.log("🔄 Refreshing incident list with cache invalidation...");
      refreshIncidents(true); // skipCache = true to force fresh fetch
    } catch (err) {
      showError(err, "Error", "Error refreshing incident list");
      processError(err, "", "", props.userId, "error in refreshIncList");
      // Fallback to old context if available
      if (
        dashboardCtx &&
        dashboardCtx.refreshIncidentList &&
        typeof dashboardCtx.refreshIncidentList === "function"
      ) {
        dashboardCtx.refreshIncidentList();
      }
    }
  };

  const handleProgressPopUpClose = (
    isRecurringInc = false,
    incidentOverride: any = null,
  ) => {
    if (showProgressPopUp || isRecurringInc) {
      const incidentSource = incidentOverride || createdIncidentData;
      // Immediately add the created incident to the list for instant UI update
      if (incidentSource && setIncidentList && appState?.incidentList) {
        try {
          // Construct the incident object in the expected format
          const newIncident = {
            incId: Number(incidentSource.incId),
            title:
              incidentSource.incTitle ||
              (incDataObj.current as any)?.incData?.incTitle ||
              incidentSource.title ||
              "",
            status: incidentSource.status || "In progress",
            createdBy:
              incidentSource.createdBy ||
              incidentSource.createdByName ||
              (props.botUserInfo as any)?.displayName ||
              (props.botUserInfo as any)?.user_name ||
              "",
            startDate: incidentSource.startDate || "",
            duration: incidentSource.duration || "",
            safe: incidentSource.safe || [],
            needAssistance: incidentSource.needAssistance || [],
            notResponded: incidentSource.notResponded || [],
            safeCount: incidentSource.safeCount || 0,
            needAssistanceCount: incidentSource.needAssistanceCount || 0,
            notRespondedCount:
              incidentSource.notRespondedCount ||
              incidentSource.membersCount ||
              0,
            responsePercentage: incidentSource.responsePercentage || "0%",
            teamName: incidentSource.teamName || "",
            membersCount: incidentSource.membersCount || incMembers.length,
            messageDeliveredCount:
              incidentSource.messageDeliveredCount || 0,
            incTypeId: incidentSource.incTypeId || incTypeId || 1,
            notDelivered: incidentSource.notDelivered || [],
            deliveryInProgress: incidentSource.deliveryInProgress || [],
            delivered: incidentSource.delivered || [],
            notDeliveredCount: incidentSource.notDeliveredCount || 0,
            deliveryInProgressCount:
              incidentSource.deliveryInProgressCount || 0,
            deliveredCount: incidentSource.deliveredCount || 0,
            additionalInfo:
              incidentSource.additionalInfo ||
              (incDataObj.current as any)?.incData?.additionalInfo ||
              "",
            travelUpdate:
              incidentSource.travelUpdate ||
              (incDataObj.current as any)?.incData?.travelUpdate ||
              "",
            contactInfo:
              incidentSource.contactInfo ||
              (incDataObj.current as any)?.incData?.contactInfo ||
              "",
            situation:
              incidentSource.situation ||
              (incDataObj.current as any)?.incData?.situation ||
              "",
            teamId: incidentSource.teamId || props.teamId || "",
            incType:
              incidentSource.incType ||
              (incDataObj.current as any)?.incData?.incType ||
              "onetime",
            isSavedAsDraft: incidentSource.isSavedAsDraft || false,
            isSaveAsTemplate: incidentSource.isSaveAsTemplate || false,
            isDrill:
              incidentSource.isDrill ??
              (incDataObj.current as any)?.incData?.isDrill ??
              markAsDrill,
            updatedOn:
              incidentSource.updatedOn || new Date().toISOString(),
            createByInfo:
              incidentSource.createByInfo || props.botUserInfo || null,
            userid: incidentSource.userid || props.userId || "",
            // Construct responses array from responseOptions used during creation
            // This ensures correct custom response text is shown immediately
            responses: (() => {
              // First, try to get responseOptions from the incident data that was sent
              let opts: { option: string; color?: string }[] = [];
              const responseOptionsData = (incDataObj.current as any)?.incData
                ?.responseOptions;

              if (responseOptionsData) {
                try {
                  opts =
                    typeof responseOptionsData === "string"
                      ? JSON.parse(responseOptionsData)
                      : Array.isArray(responseOptionsData)
                        ? responseOptionsData
                        : [];
                } catch (e) {
                  console.warn("Failed to parse responseOptions:", e);
                }
              }

              // If we have options, construct responses array from them
              if (opts.length > 0) {
                return opts.map((o) => ({
                  responseText: o.option || "",
                  responseCount: 0,
                  users: [],
                  color: o.color || "",
                }));
              }

              // Fallback to API responses if no responseOptions available
              return incidentSource.responses || [];
            })(),
            // Also preserve responseOptions for consistency
            responseOptions:
              (incDataObj.current as any)?.incData?.responseOptions ||
              incidentSource.responseOptions ||
              null,
            selectedMembersCount:
              incidentSource.selectedMembersCount ||
              TeamMembercount ||
              incMembers.length,
            // mark as optimistic to preserve in UI until API includes it
            isOptimistic: true,
            optimisticUntil: Date.now() + 60000,
          };

          // Check if incident already exists in the list (to prevent duplicates from polling)
          // Use normalized incId comparison to handle string/number mismatches
          const normalizeIncId = (id: any) => (id != null ? Number(id) : null);
          const newIncidentId = normalizeIncId(newIncident.incId);
          if (newIncidentId != null) {
            setHighlightedIncidentId(newIncidentId);
          }

          const existingIncidentIndex = (appState.incidentList || []).findIndex(
            (inc: any) => normalizeIncId(inc.incId) === newIncidentId,
          );

          if (existingIncidentIndex === -1) {
            // Incident doesn't exist, add it to the beginning of list (most recent first)
            const updatedList = [newIncident, ...(appState.incidentList || [])];
            setIncidentList(updatedList);
            console.log(
              "✅ Incident added immediately to list (total: " +
                updatedList.length +
                ", incId: " +
                newIncident.incId +
                ")",
            );
          } else {
            // Incident already exists (likely from polling), merge optimistic data if needed
            const existingIncident =
              appState.incidentList[existingIncidentIndex];
            // If existing incident doesn't have optimistic flag, or our optimistic data is newer, update it
            const shouldUpdate =
              !existingIncident.isOptimistic ||
              (newIncident.optimisticUntil &&
                existingIncident.optimisticUntil &&
                newIncident.optimisticUntil > existingIncident.optimisticUntil);

            if (shouldUpdate) {
              // Merge: keep existing data but update with optimistic fields
              const updatedList = [...(appState.incidentList || [])];
              updatedList[existingIncidentIndex] = {
                ...existingIncident,
                ...newIncident,
                // Preserve any fields from existing that might be more up-to-date
                safeCount: existingIncident.safeCount || newIncident.safeCount,
                needAssistanceCount:
                  existingIncident.needAssistanceCount ||
                  newIncident.needAssistanceCount,
                notRespondedCount:
                  existingIncident.notRespondedCount ||
                  newIncident.notRespondedCount,
              };
              setIncidentList(updatedList);
              console.log(
                "✅ Incident updated in list (was already present, merged optimistic data, incId: " +
                  newIncident.incId +
                  ")",
              );
            } else {
              console.log(
                "ℹ️ Incident already exists in list with newer/equal optimistic data, skipping update (incId: " +
                  newIncident.incId +
                  ")",
              );
            }
          }
        } catch (error) {
          console.error("Error adding incident to list:", error);
          showError(error, "Error", "Error adding incident to list");
        }
      }
      // Do not trigger immediate refresh; optimistic update already reflects the new incident

      // Clear the created incident data and close ALL modals
      baselineSnapshotRef.current = null;
      baselineReadyRef.current = false;
      props.onDirtyChange?.(false);
      setCreatedIncidentData(null);
      incDataObj.current = null;

      // Close all modals to show only the dashboard
      setShowProgressPopUp(false);
      setShowIncConfirmPopUp(false);
      setShowIncPopUp(false);
      setShowNotification(false);
      setShowIncTemplatePopUp(false);
      setOpenEmoji(false);

      // Close the create incident modal (parent modal wrapper) - use AppContext directly
      // The Dialog's open prop is controlled by hideNewCreateIncidentForm
      if (setHideNewCreateIncidentForm) {
        setHideNewCreateIncidentForm(false);
      }
      if (setShowCreateIncident) {
        setShowCreateIncident(false);
      }

      // Also call the callback if provided (for backward compatibility)
      if (props.openIncModalCallbackFn) {
        props.openIncModalCallbackFn(false);
      }
    }
  };

  const sendSafetyCheckMsgCallbackFn = () => {
    const isRecurringInc =
      incDataObj?.current?.incData?.incType === "recurringIncident";
    if (isRecurringInc) {
      handleProgressPopUpClose(isRecurringInc);
    }
  };

  const sendProactiveMessage = (
    incId: string,
    teamId: string,
    createByInfo: any,
  ) => {
    let responseOptionData = {
      responseType: responseOptionValue,
      responseOptions,
    };
    //console.log({ inside: "sendProactiveMessage", showProgressPopUp });
    sendSafetyCheckMessage(
      incId,
      teamId,
      createByInfo,
      sendSafetyCheckMsgCallbackFn,
      props.userId,
      false,
      responseOptionData,
    );
  };

  //sending saftey check on Preview confirm click
  const onNewIncConfirmClick = async (e) => {
    if (sendingRef.current) return; // already sending: ignore double clicks
    sendingRef.current = true;
    setIsSending(true);
    try {
      setPreviewConfirmBtn(true);
      // incDataObj.current.incData.isSavedAsDraft = false;
      const result = await createNewIncident(incDataObj.current, props.userId);
      const incResult = result.data;
      if (incResult != null && incResult.incId && Number(incResult.incId) > 0) {
        const createdIncId = Number(incResult.incId);
        // Make ID available to Get Started panel immediately (silent create skips progress popup).
        if (Number.isFinite(createdIncId) && createdIncId > 0) {
          setHighlightedIncidentId(createdIncId);
        }

        if (incDataObj?.current?.incData != null) {
          const currentDate = new Date();
          const formattedDate = formatDateLongForDisplay(currentDate, language);
          incDataObj.current.incData.incId = incResult.incId;

          incResult.startDate = formattedDate;
          incResult.status = "In progress";
          incResult.membersCount = incMembers.length;
          incResult.needAssistance = [];
          incResult.safe = [];
          incResult.notRespondedCount = TeamMembercount || incMembers.length;

          // Store the created incident data for immediate UI update when modal closes
          setCreatedIncidentData(incResult);
        }

        // dashboardCtx.setState((prev: any) => ({
        //   ...prev,
        //   incResult, // adds/updates the incResult key
        // }));
        if (!suppressModalRef.current) {
          setShowIncConfirmPopUp(false);
        }

        if (incDataObj?.current?.incData?.incType === "onetime") {
          if (incDataObj?.current.incData != null) {
            const incId = incDataObj.current.incData.incId;
            const teamId = incDataObj.current.incData.teamId;
            const incType = incDataObj.current.incData.incType;

            //sendProactiveMessage(incId, teamId, props.botUserInfo);
            //console.log(incMembers);
            //console.log(incResult.selectedMembers);
            if (!suppressModalRef.current) {
              // Confirmation + live counter is shown by the dashboard-level dialog, so the
              // create form closes right away. Sending runs on the server either way.
              showIncidentSentDialog({
                incId: Number(incResult.incId),
                incType: "onetime",
                teamId: incResult.teamId,
                userId: props.userId,
                title: incidentTitle,
                deviceText:
                  deviceCount > 0
                    ? `, ${deviceCountText("andOneDeviceIsBeingAlerted", "andDevicesAreBeingAlerted")}.`
                    : "",
              });
            }
            // Add the incident to the list and close the create form now.
            handleProgressPopUpClose(true, incResult);

            // Sleep helper
            const sleep = (ms: any) =>
              new Promise((resolve) => setTimeout(resolve, ms));
            const selectedmemdata = incResult.selectedMembers.split(",");
            const selectedMembers = selectedmemdata || [];
            const total = selectedMembers.length;

            attachTranslationDataToIncResult(incResult);

            if (total <= 100) {
              // Direct call with all selectedMembers
              NewsendSafetyCheckMessage(
                incResult.incId,
                incResult.teamId,
                props.botUserInfo,
                sendSafetyCheckMsgCallbackFn,
                props.userId,
                selectedmemdata, // <-- as it is
                false,
                incResult,
                true,
                true,
              );
            } else {
              // Batch processing with 5 sec delay
              const batchSize = Math.ceil(total * 0.1); // 10%

             // for (let i = 0; i < total; i += batchSize) {
                // const batchSelectedMembers = selectedMembers.slice(
                //   i,
                //   i + batchSize,
                // );
                // incResult.selectedMembers = batchSelectedMembers;
                // ✅ check if this is the last batch
               // const isLastBatch = i + batchSize >= total;
                //const isFirstBatch = i === 0;
                NewsendSafetyCheckMessage(
                  incResult.incId,
                  incResult.teamId,
                  props.botUserInfo,
                  sendSafetyCheckMsgCallbackFn,
                  props.userId,
                  incMembers, // <-- as it is
                  false,
                  incResult,
                  true,
                true,
                );

                // Wait 5 seconds before next batch, except after last batch
                // if (i + batchSize < total) {
                //   //  alert(`${i} batch complete`);
                //   await sleep(10000); // 5000 ms = 5 sec
                // }
              //}
            }
          }
        } else {
          sendProactiveMessage(
            incResult.incId,
            incResult.teamId,
            props.botUserInfo,
          );
        }

        localStorage.setItem("displayTour", "false");
      } else {
        toggleBtnDisabledAttr("btnNewIncConfirm", false);
        setNotificationText("An error occurred while saving the data.");
        setShowNotification(true);
        showError(
          new Error("An error occurred while saving the data."),
          "Error",
          "Error saving incident",
        );
      }
    } catch (err) {
      showError(err, "Error", "Error creating incident");
      processError(err, "", "", props.userId);
    } finally {
      // Re-enable Send (it used to stay disabled for good after a failed create).
      sendingRef.current = false;
      setIsSending(false);
      setPreviewConfirmBtn(false);
    }
  };

  //get user team data and there members with the help of user Id
  const getUsersData = () => {
    getUserTeamInfo(props.userId).then(
      (userTeamInfoResp: type.UserTeamInfoType[]) => {
        setUserTeamInfo(userTeamInfoResp[0]);
        //console.log({ userTeamInfo });

        // In copy mode, don't set default team - let getIncDataToCopyIncRec handle it
        if (props.isCopy) {
          // Just set userTeamInfo, but don't set default team selection
          // The team will be set from the copied incident data
          return;
        }

        var teamDetail = userTeamInfoResp[0];
        if (props.teamId != null&& props.teamId != "") {
          teamDetail = userTeamInfoResp[0].filter((team) => {
            return team.teamId == props.teamId;
          });
        }
        const allTeams = userTeamInfoResp[0] || [];
        // Skip blank team names only when more than one team is available
        let teamToSelect =
          allTeams.length > 1
            ? (teamDetail || []).find(hasValidTeamName) ||
              allTeams.find(hasValidTeamName)
            : (teamDetail || [])[0] || allTeams[0];
        if (!teamToSelect) {
          return;
        }
        const teamid = teamToSelect["teamId"];
        const teamDisplayName = getTeamDisplayName(teamToSelect);
        // Tenant model: the audience is every user of the tenant. The team id is kept on the
        // incident (the API uses it to find the tenant); filtering by team is done in the
        // Recipient picker.
        const scope = "tenant" as const;
        incSelectedTeam.current = teamid;
        setTeamName(teamDisplayName);
        setDefaultMultipleTeamId({ [teamDisplayName]: [teamid] });
        setCurrentTeamInfo(teamToSelect);
        const filterSource = parseLocationSourceFromIntegrationConfig(
          (teamToSelect as any)?.INTEGRATION_CONFIGURE,
        );
        //console.log({ teamid });

        getTeamMembersByTeamId(
          teamid,
          props.userId,
          (freshData) => {
            if (freshData && Array.isArray(freshData)) {
              console.log("✅ Team members updated with fresh data from DB");
              setIncMemberRoster(freshData);
            }
          },
          scope,
        ).then((memberData: type.membersType[]) => {
          //console.log({ memberData });
          if (memberData) {
            setIncMemberRoster(memberData);
          }
        });
        getFilterData(teamid, filterSource, undefined, scope).then((filterData: any) => {
          if (filterData && filterData.length > 0) {
            let department = filterData[1];
            let cityCountry = filterData[0];
            setDepartments(department ?? []);
            console.log({ cityCountry });
            let countries: any = [];
            countries = Array.from(
              new Set(cityCountry.map((item) => String(item?.country ?? "").trim()).filter(Boolean)),
            );
            let cities: any = [];
            cities = Array.from(
              new Map(
                cityCountry.map((item) => [String(item?.city ?? "").toLowerCase(), item]),
              ).values(),
            );
            cities = cities.filter((item) => String(item?.city ?? "").trim() !== "");
            console.log({ countries, cities });
            setCountryList(countries);
            setCityList(cities);
          }
        });
      },
    );
  };

  const OnNewIncContinueClick = async (e, saveIncAsDraft) => {
    if (!incidentTitle.trim()) setIsTitleReq(true);
    else setIsTitleReq(false);
    if (
      (EnablesendremainderChecked &&
        (isFollowUpBlank || isFollowUpTimerBlank)) ||
      !incidentTitle.trim()
    ) {
      return;
    }

    let incTitle = "";

    if (incidentTitle) {
      incTitle = incidentTitle;
    }
    if (incTitle) setTitalNameValue(incTitle);

    let isDuplicateInc: boolean = false;
    // Team scope: always use the tab's teamId. Personal scope: use selected/first team.
    let teamId = "";
    if (props.teamId != null && props.teamId !== "") {
      teamId = props.teamId;
    } else if (
      incSelectedTeam &&
      incSelectedTeam.current &&
      incSelectedTeam.current != "-1"
    ) {
      teamId = incSelectedTeam.current;
    } else if (DefaultMultipleTeamId) {
      const teamIds = Object.keys(DefaultMultipleTeamId);
      const teamValue = DefaultMultipleTeamId[teamIds[0]];
      teamId = Array.isArray(teamValue) ? teamValue[0] : teamValue;
    } else if (userTeamInfo && userTeamInfo.length >= 1) {
      teamId = userTeamInfo[0].teamId;
    }
    // Skip duplicate check when editing existing template (not global teamId -1 templates)
    const isEditingExistingTemplate =
      saveIncAsDraft == 2 &&
      selectTemplateId &&
      selectTemplateId != "-1" &&
      !isGlobalTemplate(selectTemplateId);
    if (
      !(props.isSavedAsDraft && props.incId > 0) &&
      !isEditingExistingTemplate
    ) {
      const incidentList = appState?.incidentList || [];
      const normalizedTitle = (incTitle || "").trim().toLowerCase();
      const duplicateFound = incidentList.some((inc: any) => {
        const existingTitle = (inc?.title || inc?.incTitle || "")
          .trim()
          .toLowerCase();
        const sameTeam = teamId
          ? inc?.teamId === teamId || inc?.channelId === teamId
          : true;
        return (
          sameTeam &&
          existingTitle !== "" &&
          existingTitle === normalizedTitle &&
          inc.isSaveAsTemplate != true
        );
      });
      if (duplicateFound) {
        isDuplicateInc = true;
      }
    }

    if (isDuplicateInc) {
      setIsDuplicateInc(true);
      return;
    } else {
      setIsDuplicateInc(false);
    }

    setIncObj(saveIncAsDraft);

    const incData = {
      ...incDataObj.current,
      drpSelectedIncidentMembers: TeamMembercount,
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
    const savingGlobalTemplateAsNew =
      saveIncAsDraft == 2 && isGlobalTemplate(selectTemplateId);
    if (
      saveIncAsDraft == 2 &&
      (!selectTemplateId ||
        selectTemplateId == "-1" ||
        savingGlobalTemplateAsNew)
    ) {
      setShowIncTemplatePopUp(true);
    } else {
      if (selectTemplateId && saveIncAsDraft == 2) {
        incData.incId = selectTemplateId;
        if (incData?.incData) incData.incData.incTemplate = selectTemplateText;
        if (incData) incData.incTemplate = selectTemplateText;
      }
      //console.log({ incData });

      incActionBtnOnclick(incData);
    }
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
      if (incidentTitle) {
        incTitle = incidentTitle;
        incTitleRef.current = incTitle;
      }

      let incGuidance = "";
      if (incGuidanceRef?.current) {
        incGuidance = incGuidanceRef.current?.value;
        if (incGuidance && incGuidance != "") {
          // Persist canonical English placeholder tags for replacement.
          incGuidance = canonicalizePlaceholders(
            incGuidance,
            placeholderLabelsFromTranslator(t),
          ).replace(/\n/g, "\\n");
        }
      }

      let incAdditionalInfo = "";
      if (incAdditionalInfoRef.current?.value != null) {
        incAdditionalInfo = incAdditionalInfoRef.current?.value.replace(
          /\n/g,
          "\\n",
        );
      }

      let incTravelUpdate = "";
      if (incTravelUpdateInputRef.current?.value != null) {
        incTravelUpdate = incTravelUpdateInputRef.current?.value;
      }

      let incContactInfo = "";
      if (incContactInfoRef.current?.value != null) {
        incContactInfo = incContactInfoRef.current?.value.replace(/\n/g, "\\n");
      }

      let incSituation = "";
      if (incSituationRef.current?.value != null) {
        incSituation = incSituationRef.current?.value.replace(/\n/g, "\\n");
      }

      // let incTypeOneTime = false;
      // if (incTypeOneTimeRef?.current && incTypeOneTimeRef?.current?.checked) {
      //   incTypeOneTime = incTypeOneTimeRef.current.checked;
      // }

      let EnableSendReminders = false;
      let Enablesendremaindervalue = DefaultSelectedRepeateveryxxMin;
      if (Enablesendremaindervalue[0] == "Repeateveryxx") {
        EnableSendReminders = true;
      }

      let SendRemindersCount: number;
      SendRemindersCount = SendRemindersCountvalue;
      // if (SendRemindersCountRef?.current) {
      //   SendRemindersCount = SendRemindersCountRef.current.value;
      // }

      let SendRemindersTime: number;
      SendRemindersTime = SendRemindersTimevalue;
      // if (SendRemindersTimeRef?.current) {
      //   SendRemindersTime = SendRemindersTimeRef.current.value;
      // }

      let incTypeRecurr = false;
      let selectedrecurrence = DefaultRecurrenceSelected;
      if (selectedrecurrence[0] == "DailyRepeat") {
        incTypeRecurr = true;
      }

      let incStartDate = null;
      if (SafetyCheckRecurrenceStartDate) {
        incStartDate = SafetyCheckRecurrenceStartDate;
      }

      let incStartTime = null;
      if (SafetyCheckRecurrenceStartTime) {
        incStartTime = SafetyCheckRecurrenceStartTime;
      }

      let incEndDate = null;
      if (SafetyCheckRecurrenceEndDate) {
        incEndDate = SafetyCheckRecurrenceEndDate;
      }

      let incEndTime = null;
      if (SafetyCheckRecurrenceEndTime) {
        incEndTime = SafetyCheckRecurrenceEndTime;
      }

      let selectedMembers: any = [];

      if (selectedMembersvalue != null && selectedMembersvalue.length > 0) {
        selectedMembers = selectedMembersvalue.filter((item) => {
          return item != "select-all";
        });
      }
      let responseSelectedMembers: any = [];

      if (
        DefaultUserNameDropdown != null &&
        DefaultUserNameDropdown.length > 0
      ) {
        responseSelectedMembers = DefaultUserNameDropdown.filter((item) => {
          return item != "select-all";
        });
      }

      let responseSelectedTeams: any = [];
      if (
        responseSelectedTeamData != null &&
        responseSelectedTeamData.length > 0
      ) {
        responseSelectedTeams = responseSelectedTeamData.filter((item) => {
          return item != "select-all";
        });
      }

      let teamId,
        incCreatedBy = "",
        incCreatedByName = "";

      // Team scope: always use the tab's teamId. Personal scope: use selected/first team.
      if (props.teamId != null && props.teamId !== "") {
        teamId = props.teamId;
      } else if (
        incSelectedTeam &&
        incSelectedTeam.current &&
        incSelectedTeam.current != "-1"
      ) {
        teamId = incSelectedTeam.current;
      } else if (DefaultMultipleTeamId) {
        const teamIds = Object.keys(DefaultMultipleTeamId);
        const teamValue = DefaultMultipleTeamId[teamIds[0]];
        teamId = Array.isArray(teamValue) ? teamValue[0] : teamValue;
      } else if (userTeamInfo && userTeamInfo.length >= 1) {
        teamId = userTeamInfo[0].teamId;
      }

      if (props.botUserInfo != null) {
        incCreatedBy = props.botUserInfo.user_id;
        incCreatedByName = props.botUserInfo.user_name;
      }
      let incSubType = "onetime";
      if (incType == "Safety Check" && isRecurrence) {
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
        incTypeId: incTypeId,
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
        responseType: responseOptionValue,
        responseOptions: JSON.stringify(responseOptions),
        isDrill: markAsDrill,
        translatedMessages: translateForRecipients
          ? buildTranslatedMessagesByFieldJson(
              translationFieldGroups,
              translationResponseOptions,
            )
          : "",
      };
      let incRecurrData = null;
      if (incSubType === "recurringIncident" && incType == "Safety Check") {
        incRecurrData = {
          occursEvery: SelectDays,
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
        // Safety Alert: play on speakers / show on signage (New Incident "Alert devices").
        alertDevices: Number(incTypeId) === 2 ? alertDevices : undefined,
      };
    } catch (err) {
      showError(err, "Error", "Error setting incident object");
      processError(err, "", "", props.userId, "error in setIncObj");
    }
  };

  //save as Template click
  const OnNewIncSaveAsTemplateClick = () => {
    setTempSaveConfirmBtn(true);
    let incTemplate = null;
    if (incTemplateInputRef?.current?.value) {
      incTemplate = incTemplateInputRef.current.value;
    }

    const incdata1 = incDataObj.current.incData;
    if (incdata1) incDataObj.current.incData.incTemplate = incTemplate;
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

    incActionBtnOnclick(incData);
  };
  const OnNewIncSaveAsTemplateCancelClick = () => {
    setShowIncTemplatePopUp(false);
  };
  //save as Template and draft function
  const incActionBtnOnclick = async (incObj) => {
    try {
      if (incObj.incData.isSavedAsDraft || incObj.incData.isSaveAsTemplate) {
        createNewIncident(incObj, props.userId)
          .then(() => {
            baselineSnapshotRef.current = null;
            baselineReadyRef.current = false;
            props.onDirtyChange?.(false);
            incDataObj.current = null;
            refreshIncList();
            setNotificationText(
              incObj.incData.isSaveAsTemplate
                ? t("yourIncidentHasBeenSavedAsTemplate")
                : t("yourIncidentHasBeenSavedToDrafts"),
            );
            localStorage.setItem("displayTour", "false");
            setShowNotification(true);
            setTimeout(() => {
              props.openIncModalCallbackFn(
                false,
                false,
                -1,
                -1,
                incObj.incData.isSavedAsDraft,
                incObj.incData.isSaveAsTemplate,
              );
            }, 3000);
          })
          .catch((err) => {
            toggleBtnDisabledAttr("btnSaveAsDraft", false);
            setNotificationText("An error occurred while saving the data.");
            setShowNotification(true);
            showError(err, "Error", "Error saving draft");
            processError(
              err,
              "",
              "",
              props.userId,
              "An error occurred while saving the data.",
            );
          });
      } else {
        incDataObj.current = incObj;
        setShowIncPopUp(false);

        if (suppressModalRef.current) {
          onNewIncConfirmClick({ target: { disabled: false } } as any);
        } else {
          setSafetyCheckMessageText(
            null,
            null,
            incidentTitle,
            "",
            "",
            incidentGuidance,
          );
          setShowIncConfirmPopUp(true);
        }
      }
    } catch (err) {
      showError(err, "Error", "Error in incident action button click");
      processError(err, "", "", props.userId, "error in incActionBtnOnclick");
    }
  };

  const getMessageType = () => {
    let msgType = "";
    switch (incType) {
      case "Safety Check":
        msgType = "safety check";
        break;
      case "Safety Alert":
        msgType = "safety alert";
        break;
      case "Important Bulletin":
        msgType = "important bulletin";
        break;
      case "Travel Advisory":
        msgType = "travel advisory";
        break;
      case "Stakeholder Notice":
        msgType = "stakeholder notice";
        break;
    }
    return msgType;
  };

  const showGuidance = useMemo(() => {
    return (
      incType == "Safety Check" ||
      incType == "Safety Alert" ||
      incType == "Important Bulletin" ||
      incType == "Travel Advisory"
    );
  }, [incType]);

  const hideNotificationFn = useCallback(() => {
    setShowNotification(false);
  }, []);

  const getTitlePlaceHolder = useCallback(() => {
    switch (incType) {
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

  const getCtlById = (ctlId) => {
    return document.getElementById(ctlId);
  };
  const escapeRegExp = (text) => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  };
  const handleMarkAsDrillChange = (checked: boolean) => {
    setMarkAsDrill(checked);
    const newTitle = checked
      ? applyDrillPrefix(incidentTitle, drillLabel)
      : stripDrillPrefix(incidentTitle, drillLabel, {
          stripLeadingBracket: true,
          extraLabels: drillLabelsForDetect,
        });
    setIncidentTitle(newTitle);
    setSafetyCheckMessageText(null, { value: newTitle }, newTitle);
  };

  const incTitleChange = (e, data, isBlur = false) => {
    const newTitle = data?.value ?? e?.target?.value ?? incidentTitle;
    if (
      isBlur &&
      markAsDrill &&
      !titleHasDrillPrefix(newTitle, drillLabel, drillLabelsForDetect)
    ) {
      setMarkAsDrill(false);
    }
    if (isBlur) {
      setSafetyCheckMessageText(e, null, newTitle);
    } else {
      setSafetyCheckMessageText(e, data, newTitle);
    }
  };

  const escapeRegex = (text) => {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  };
  const escapeHtml = (text: string) => {
    if (!text) return "";
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };
  const formatSafetyCheckMessagePreviewHtml = (text: string) => {
    if (!text) return "";
    return text
      .replace(/\\n/g, "\n")
      .replace(/\r\n/g, "\n")
      .replace(/\n/g, "<br/>")
      .replace(
        "ask for assistance.",
        "ask for assistance.<br><br>",
      );
  };
  const setSafetyCheckMessageText = (
    e,
    data,
    currIncTitle = "",
    currDefaultUserName = "",
    currresponseSelectedTeam = "",
    guidance = incidentGuidance,
  ) => {
    try {
      let msg = "";
      let incTitle = "",
        onBehalfOf = "",
        OnBehalfOfHtml = <></>;
      if (e?.currentTarget?.selectionStart)
        setTitleSelectionstart(e?.currentTarget?.selectionStart);
      if (incType == "Safety Check") {
        incTitle = "Fire in zone 5 and zone 6 - Bayview Refinery";
      } else if (incType == "Safety Alert") {
        incTitle = "Snowstorm approaching the Green Bay area";
      } else if (incType == "Important Bulletin") {
        incTitle =
          "Update on production line accident at the manufacturing facility";
      } else if (incType == "Travel Advisory") {
        incTitle = "Employees on business travel to Ukraine";
      } else if (incType == "Stakeholder Notice") {
        incTitle =
          "Equipment malfunction at Greenwood industries manufacturing plant";
      }
      if (data) setIncidentTitle(data.value);
      if (data && data.value != "") incTitle = data.value;
      else incTitle = currIncTitle;
      if (incType == "Safety Check") {
        let selectedResponseMemberStr = "";
        if (currDefaultUserName == "") currDefaultUserName = DefaultUserName;
        if (currresponseSelectedTeam == "")
          currresponseSelectedTeam = responseSelectedTeam;
        let behalfOf = currDefaultUserName;
        // .replace(props?.botUserInfo?.user_name + ", ", "")
        // .replace(props?.botUserInfo?.user_name, "");
        let lastUsr = 1;
        if (currresponseSelectedTeam)
          behalfOf += ", " + currresponseSelectedTeam;
        if (behalfOf) {
          let names = behalfOf
            .split(", ")
            .filter((name) => name !== props?.botUserInfo?.user_name);

          if (names.length > 1) {
            let last = names.pop();
            selectedResponseMemberStr = names.join(", ") + " and " + last;
          } else {
            selectedResponseMemberStr = names.join("");
          }

          if (selectedResponseMemberStr != "") {
            onBehalfOf = `<b>${selectedResponseMemberStr}</b>`;
            OnBehalfOfHtml = (
              <>
                <b>{selectedResponseMemberStr}</b>
              </>
            );
          }
        }
      }

      if (incType == "Safety Check") {
        const canonicalGuidance = canonicalizePlaceholders(
          guidance,
          placeholderLabelsFromTranslator(t),
        );
        let escaped = escapeRegex("<IncidentCreator>");
        let regex = new RegExp(escaped, "g");

        msg = canonicalGuidance.replace(regex, props?.botUserInfo?.user_name);

        escaped = escapeRegex("<IncidentTitle>");
        regex = new RegExp(escaped, "g");
        msg = msg.replace(regex, `<b>${escapeHtml(incTitle)}</b>`);

        //msg = guidance.replace('<IncidentTitle>', incTitle).replace('<IncidentCreator>', props?.botUserInfo?.user_name);
        msg = formatSafetyCheckMessagePreviewHtml(msg);
        incPreviewSafetyCheckMessageText.current = msg;
      } else if (incType == "Safety Alert") {
        msg = `This is a safety alert from <b>${
          props?.botUserInfo?.user_name
        }</b>. We think you may be affected by <b>${" " + incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is a safety alert from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            {OnBehalfOfHtml}. We think you may be affected by{" "}
            <b>{" " + incTitle}</b>.
          </>
        );
      } else if (incType == "Important Bulletin") {
        msg = `This is an important bulletin from <b>${props?.botUserInfo?.user_name}</b> <br /> <b>Important Bulletin: ${incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is an important bulletin from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            <br />
            <b>Important Bulletin: {" " + incTitle}</b>.
          </>
        );
      } else if (incType == "Travel Advisory") {
        msg = `This is a travel advisory from <b>${props?.botUserInfo?.user_name}</b> <br /> <b>Travel Advisory: ${incTitle}</b>.`;
        incPreviewSafetyCheckMessageText.current = (
          <>
            This is a travel advisory from{" "}
            <b>{props?.botUserInfo?.user_name + " "}</b>
            <br />
            <b>Travel Advisory: {" " + incTitle}</b>.
          </>
        );
      } else if (incType == "Stakeholder Notice") {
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
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setSafetyCheckMessageText",
      );
    }
  };
  const setSafetyCheckStartDate = (e, data) => {
    try {
      setSafetyCheckRecurrenceStartDate(data.value);
    } catch (err) {
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setSafetyCheckStartDate data:" + data,
      );
    }
  };
  const setSafetyCheckStartTime = (e, data) => {
    try {
      setSafetyCheckRecurrenceStartTime(data.value);
    } catch (err) {
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setSafetyCheckStartTime data:" + data,
      );
    }
  };

  const setSafetyCheckEndDate = (e, data) => {
    try {
      setSafetyCheckRecurrenceEndDate(data.value);
    } catch (err) {
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setSafetyCheckEndDate data:" + data,
      );
    }
  };
  const setSafetyCheckEndTime = (e, data) => {
    try {
      setSafetyCheckRecurrenceEndTime(data.value);
    } catch (err) {
      processError(
        err,
        "",
        "",
        props.userId,
        "error in setSafetyCheckEndTime data:" + data,
      );
    }
  };

  //onselect media function
  const arrayBufferToBase64 = (buffer: ArrayBuffer): string => {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const addAttachmentToState = (fileinfodata) => {
    setdisplayfile((file: any) =>
      file ? [...file, fileinfodata] : [fileinfodata],
    );
    FileSave(fileinfodata, props.userId);
  };

  const processImageAttachment = (file: File) => {
    setUploadingFileInfo({ name: file.name, size: file.size });
    setIsUploadingAttachment(true);
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (evt) => {
      const imgData = evt.target?.result;
      if (!imgData) {
        setIsUploadingAttachment(false);
        setUploadingFileInfo(null);
        return;
      }
      const fileinfodata = {
        inc_id: tempfileincId,
        name: file.name,
        filesize: file.size,
        blobdata: imgData,
      };
      addAttachmentToState(fileinfodata);
      setIsUploadingAttachment(false);
      setUploadingFileInfo(null);
    };
    reader.onerror = () => {
      setIsUploadingAttachment(false);
      setUploadingFileInfo(null);
      setAttachmentUploadFailed(true);
    };
  };

  const processDocumentAttachment = async (file: File) => {
    setIsUploadingAttachment(true);
    setUploadingFileInfo({ name: file.name, size: file.size });
    setAttachmentUploadFailed(false);
    try {
      const buffer = await file.arrayBuffer();
      const fileBase64 = arrayBufferToBase64(buffer);
      const uploadResult = await uploadAttachmentToBlob({
        fileBase64,
        contentType: file.type || "application/octet-stream",
        originalName: file.name,
      });
      const fileinfodata = {
        inc_id: tempfileincId,
        name: file.name,
        filesize: file.size,
        blobdata: uploadResult.url,
      };
      addAttachmentToState(fileinfodata);
    } catch (err) {
      setAttachmentUploadFailed(true);
      global.FileSize = Math.max(0, global.FileSize - 1);
      if (global.FilesDataSize !== 5) {
        global.FilesDataSize = global.FilesDataSize + 1;
      }
      setAttachmentLimit(global.FilesDataSize);
      processError(
        err,
        "",
        "",
        props.userId,
        "error uploading document attachment",
      );
    } finally {
      setIsUploadingAttachment(false);
      setUploadingFileInfo(null);
    }
  };

  const processAttachmentFiles = (files: FileList | File[] | null) => {
    if (!files || files.length === 0) {
      return;
    }
    if (global.FileSize >= 5 || isUploadingAttachment) {
      return;
    }

    const file = files[0];
    setOnlyImageUpload(false);
    setIsImg25MB(false);
    setAttachmentUploadFailed(false);

    if (!isAllowedAttachment(file)) {
      setOnlyImageUpload(true);
      return;
    }

    if (file.size > ATTACHMENT_MAX_BYTES) {
      setIsImg25MB(true);
      return;
    }

    global.FileSize = global.FileSize + 1;
    global.FilesDataSize = global.FilesDataSize - 1;
    setAttachmentLimit(global.FilesDataSize);

    if (isImageAttachment(file)) {
      processImageAttachment(file);
    } else if (isDocumentAttachment(file)) {
      processDocumentAttachment(file);
    }
  };

  const filecontrolchange = (e) => {
    processAttachmentFiles(e.target.files);
    e.target.value = "";
  };

  const handleAttachmentDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    setIsDragOver(true);
  };

  const handleAttachmentDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragOver(false);
    }
  };

  const handleAttachmentDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleAttachmentDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragOver(false);
    processAttachmentFiles(e.dataTransfer.files);
  };

  //delete selected media
  const removeFile = (fileDetails) => {
    const filterdFiles = displayfile.filter(
      (item) => item.name !== fileDetails.name,
    );
    let deletedata = {
      inc_id: fileDetails.inc_id,
      filename: fileDetails.name,
    };
    global.FileSize = filterdFiles.length;
    if (global.FilesDataSize != 5)
      global.FilesDataSize = global.FilesDataSize + 1;
    setAttachmentLimit(global.FilesDataSize);
    //global.FileSize = global.FileSize - fileDetails.filesize;
    console.log(global.FileSize);
    const filedeletedata = DeleteFile(deletedata, props.userId);
    console.log(filedeletedata);
    setdisplayfile(filterdFiles);
  };

  // const EnableOnChange = (e) => {
  //   setEnablesendremainderChecked(e.currentTarget.checked);
  // };
  const SendRemindersCountOnChange = (e) => {
    const { value, maxLength } = e.target;
    let message = value.slice(0, maxLength);
    if (Number(message) < 0) message = 0;
    setIsFollowUpBlank(!message?.length);

    setSendRemindersCountvalue(message);
  };

  const SendRemindersTimeOnChange = (e) => {
    const { value, maxLength } = e.target;
    const trimmed = value.slice(0, maxLength);

    // Allow any value while typing
    setIsFollowUpTimerBlank(!trimmed?.length);
    setSendRemindersTimevalue(trimmed);
  };

  // Validate when user leaves the input field
  const SendRemindersTimeOnBlur = () => {
    if (Number(SendRemindersTimevalue) < 5) {
      setSendRemindersTimevalue(0); // force minimum
    }
  };

  const txtGuidanceOnChange = (e) => {
    //if (incType != "Safety Check") {
    const guidance = e.currentTarget.value || "";
    updateGuidancePreview(guidance);
    //}
    setIncidentGuidance(e.currentTarget.value);
    if (incTypeId === 1) {
      setSafetyCheckMessageText(null, null, incidentTitle, "", "", guidance);
    }
  };
  let [selectionstart, setselectionstart] = useState();
  // const onclicksetemoji = (e) => {
  //   setselectionstart(e.currentTarget.selectionStart);
  // };
  const updateGuidancePreview = (guidance) => {
    if (guidance != null) {
      guidance = guidance.replace(/\n/g, "\\n");
      // const lblGuidance = getCtlById("lblGuidanceText");
      // if (lblGuidance !== null) {
      //    lblGuidance.innerText = guidance;
      // }
      incPreviewGuidanceText.current = guidance;
      //setPreviewGuidance(guidance);
    }
  };

  const [selectedMembersvalue, setselectedMembersvalue] = useState<string[]>(
    [],
  );
  const [selectedMembersText, setSelectedMembersText] = React.useState("");
  const [selectedDefaultMembersvalue, setselectedDefaultMembersvalue] =
    useState<string[]>([]);
  const [responseOptions, setResponseOptions] = useState<any>([
    { id: 1, option: t("iAmSafe"), color: "#4CAF50" },
    { id: 2, option: t("iNeedAssistance"), color: "#F44336" },
  ]);

  const translateCopiedGuidanceToSelectedLanguage = useCallback(
    (guidance: string | null | undefined): string => {
      const labels = placeholderLabelsFromTranslator(t);
      const normalized = (guidance || "").replace(/\n\n/g, "\n");
      const canonical = canonicalizePlaceholders(normalized, labels);
      const english = getEnglishValue("thisIsASafetyCheckFrom");
      const known = [
        ...(getCachedValuesForKey("thisIsASafetyCheckFrom") || []),
        english || "",
      ]
        .filter(Boolean)
        .map((value) => canonicalizePlaceholders(value, labels));

      if (
        isDefaultTranslationValue(
          "thisIsASafetyCheckFrom",
          canonical,
          english ? canonicalizePlaceholders(english, labels) : null,
          known,
        )
      ) {
        return localizePlaceholders(t("thisIsASafetyCheckFrom"), labels);
      }
      return localizePlaceholders(canonical || normalized, labels);
    },
    [t, getEnglishValue, getCachedValuesForKey],
  );

  const translateCopiedResponseOptionsToSelectedLanguage = useCallback(
    (options: any[]): any[] => {
      return (options || []).map((opt) => {
        const text = opt?.option ?? opt?.responseText ?? "";
        if (
          isDefaultTranslationValue(
            "iAmSafe",
            text,
            getEnglishValue("iAmSafe"),
            getCachedValuesForKey("iAmSafe"),
          )
        ) {
          return { ...opt, option: t("iAmSafe") };
        }
        if (
          isDefaultTranslationValue(
            "iNeedAssistance",
            text,
            getEnglishValue("iNeedAssistance"),
            getCachedValuesForKey("iNeedAssistance"),
          )
        ) {
          return { ...opt, option: t("iNeedAssistance") };
        }
        if (
          isDefaultTranslationValue(
            "acknowledged",
            text,
            getEnglishValue("acknowledged"),
            getCachedValuesForKey("acknowledged"),
          )
        ) {
          return { ...opt, option: t("acknowledged") };
        }
        return opt;
      });
    },
    [t, getEnglishValue, getCachedValuesForKey],
  );

  // Re-translate default guidance text / response options when the UI language
  // changes mid-session (they were previously only translated when the incident
  // type tab was switched, so a language change left already-set defaults stale).
  const prevLanguageRef = useRef(language);
  const placeholderLabelsRef = useRef<PlaceholderLabelMap>(
    placeholderLabelsFromTranslator(t),
  );
  useEffect(() => {
    const nextLabels = placeholderLabelsFromTranslator(t);
    const prevLabels = placeholderLabelsRef.current;
    placeholderLabelsRef.current = nextLabels;

    if (prevLanguageRef.current === language) return;
    prevLanguageRef.current = language;

    let remappedGuidance: string | null = null;
    if (incTypeId === 1 && (incidentGuidance || "").trim()) {
      if (
        isDefaultTranslationValue(
          "thisIsASafetyCheckFrom",
          canonicalizePlaceholders(incidentGuidance, prevLabels),
          getEnglishValue("thisIsASafetyCheckFrom"),
          getCachedValuesForKey("thisIsASafetyCheckFrom"),
        )
      ) {
        remappedGuidance = localizePlaceholders(
          t("thisIsASafetyCheckFrom"),
          nextLabels,
        );
      } else {
        // Keep custom message body, but refresh placeholder tag language.
        remappedGuidance = localizePlaceholders(
          canonicalizePlaceholders(incidentGuidance, prevLabels),
          nextLabels,
        );
      }
      setIncidentGuidance(remappedGuidance);
    }

    setResponseOptions((prevOptions) =>
      (prevOptions || []).map((opt) => {
        if (
          isDefaultTranslationValue(
            "iAmSafe",
            opt.option,
            getEnglishValue("iAmSafe"),
            getCachedValuesForKey("iAmSafe"),
          )
        ) {
          return { ...opt, option: t("iAmSafe") };
        }
        if (
          isDefaultTranslationValue(
            "iNeedAssistance",
            opt.option,
            getEnglishValue("iNeedAssistance"),
            getCachedValuesForKey("iNeedAssistance"),
          )
        ) {
          return { ...opt, option: t("iNeedAssistance") };
        }
        if (
          isDefaultTranslationValue(
            "acknowledged",
            opt.option,
            getEnglishValue("acknowledged"),
            getCachedValuesForKey("acknowledged"),
          )
        ) {
          return { ...opt, option: t("acknowledged") };
        }
        return opt;
      }),
    );

    // Keep "Copy of" / default type titles / [DRILL] prefix in sync with language.
    const nextDrillLabel = resolveDrillLabel(t("drill"));
    let nextTitle = markAsDrill
      ? stripDrillPrefix(incidentTitle, nextDrillLabel, {
          stripLeadingBracket: true,
        })
      : incidentTitle;

    const knownCopyPrefixes = getKnownCopyOfPrefixes(
      t,
      getEnglishValue,
      getCachedValuesForKey,
    );

    if (titleHasCopyOfPrefix(nextTitle, knownCopyPrefixes)) {
      nextTitle = applyCopyOfPrefix(
        nextTitle,
        getCopyOfPrefix(t),
        knownCopyPrefixes,
      );
    } else {
      const defaultTitleKeys = [
        "travelAdvisory",
        "safetyAlert",
        "importantBulletin",
        "stakeholderNotice",
        "safetyCheck",
      ] as const;
      const trimmed = (nextTitle || "").trim();
      for (const key of defaultTitleKeys) {
        if (
          isDefaultTranslationValue(
            key,
            trimmed,
            getEnglishValue(key),
            getCachedValuesForKey(key),
          )
        ) {
          nextTitle = t(key);
          break;
        }
      }
    }

    if (markAsDrill) {
      nextTitle = applyDrillPrefix(nextTitle, nextDrillLabel);
    }

    if (nextTitle !== incidentTitle) {
      setIncidentTitle(nextTitle);
    }

    if (
      incTypeId === 1 &&
      (remappedGuidance != null || nextTitle !== incidentTitle)
    ) {
      setSafetyCheckMessageText(
        null,
        nextTitle !== incidentTitle ? { value: nextTitle } : null,
        nextTitle,
        "",
        "",
        remappedGuidance ?? incidentGuidance,
      );
    }
  }, [language]);

  function applySafetyCheckRecipientPrefill(recipientIds: string[]) {
    const normalizedRecipientIds = Array.from(
      new Set(
        (recipientIds || [])
          .map((id) => String(id || "").trim())
          .filter((id) => id !== "" && id !== "select-all"),
      ),
    );

    if (normalizedRecipientIds.length === 0) return;

    setselectedMembersvalue(normalizedRecipientIds);
    setSelectedRecipients(normalizedRecipientIds as any);
    publishExplicitAudienceCount(normalizedRecipientIds.length, false);
    setSelectedMembersText(
      normalizedRecipientIds.length === 1
        ? `1 ${t("userSelected")}`
        : `${normalizedRecipientIds.length} ${t("usersSelected")}`,
    );
  }

  useEffect(() => {
    if (!pendingRecipientPrefillRef.current) return;
    applySafetyCheckRecipientPrefill(pendingRecipientPrefillRef.current);
  }, [incMembers]);

  useEffect(() => {
    if (!autoSendRef.current) return;
    if (hasAutoSentRef.current) return;
    const recipientIds = pendingAutoSendRecipientIdsRef.current || [];
    if (recipientIds.length === 0) return;

    // Wait until team context is ready so we don't save under the wrong/personal teamId.
    const resolvedTeamId =
      (props.teamId != null && props.teamId !== "" && String(props.teamId)) ||
      (incSelectedTeam.current &&
        incSelectedTeam.current !== "-1" &&
        String(incSelectedTeam.current)) ||
      (() => {
        if (!DefaultMultipleTeamId) return "";
        const keys = Object.keys(DefaultMultipleTeamId);
        if (!keys.length) return "";
        const teamValue = DefaultMultipleTeamId[keys[0]];
        return String(
          (Array.isArray(teamValue) ? teamValue[0] : teamValue) || "",
        );
      })() ||
      String(userTeamInfo?.[0]?.teamId || "");
    if (!resolvedTeamId) return;

    const normalizedSelected = Array.from(
      new Set((selectedMembersvalue || []).map((id) => String(id || "").trim())),
    ).filter(Boolean);

    const normalizedRecipients = Array.from(
      new Set(recipientIds.map((id) => String(id || "").trim())),
    ).filter(Boolean);

    const hasAllRecipientsSelected = normalizedRecipients.every((id) =>
      normalizedSelected.includes(id),
    );

    if (!hasAllRecipientsSelected) return;
    if ((incidentTitle || "").trim() === "") return;

    hasAutoSentRef.current = true;
    window.setTimeout(() => {
      OnNewIncContinueClick({ target: { disabled: false } } as any, 0);
    }, 0);
  }, [
    incidentTitle,
    selectedMembersvalue,
    DefaultMultipleTeamId,
    userTeamInfo,
    props.teamId,
  ]);

  const buildTranslationEntries = (
    targetLangs: TargetLanguage[],
    translations: Record<
      string,
      { text?: string; texts?: string[]; error?: string }
    >,
    placeholderLabelsByLang: Record<string, PlaceholderLabelMap> = {},
  ): TranslationEntry[] =>
    targetLangs.map((lang) => {
      const translation = translations?.[lang.code];
      if (!translation?.text || translation.error) {
        return {
          languageCode: lang.code,
          languageLabel: lang.label,
          languageId: lang.id,
          text: "",
          error:
            translation?.error ||
            "Translation not available for this language",
        };
      }
      const canonical = restorePlaceholders(translation.text);
      const labels = placeholderLabelsByLang[lang.code];
      return {
        languageCode: lang.code,
        languageLabel: lang.label,
        languageId: lang.id,
        text: canonical,
        displayText: localizePlaceholders(canonical, labels),
      };
    });

  const runMessageTranslation = useCallback(async () => {
    if (!translateForRecipients) {
      setTranslationFieldGroups([]);
      setTranslationResponseOptions([]);
      setTranslationLanguageCount(0);
      return;
    }

    const fieldLabels: Record<string, string> = {
      guidance: incTypeId === 1 ? t("message") : t("guidance"),
      additionalInfo: t("additionalInformation"),
      travelUpdate: t("travelUpdate"),
      contactInfo: t("contactInformation"),
      situation: t("situation"),
    };
    const fields = buildTranslatableFields(
      incTypeId,
      {
        // Canonicalize so MT always sees English placeholder tags.
        guidance: canonicalizePlaceholders(
          incidentGuidance,
          placeholderLabelsFromTranslator(t),
        ),
        additionalInfo: incidentAdditionalInfo,
        travelUpdate: incidentTravelUpdate,
        contactInfo: incidentContactInfo,
        situation: incidentSituation,
      },
      fieldLabels,
    );
    const responseButtonTexts =
      getTranslatableResponseOptionTexts(responseOptions);

    if (fields.length === 0 && responseButtonTexts.length === 0) {
      setTranslationFieldGroups([]);
      setTranslationResponseOptions([]);
      setTranslationLanguageCount(0);
      return;
    }

    setIsTranslating(true);
    let targetLangs: TargetLanguage[] = [];
    try {
      const languageOptions = await getAllLanguages();
      targetLangs = getRecipientTargetLanguages(
        incMembers,
        selectedMembersvalue,
        languageOptions,
      );
      if (targetLangs.length === 0) {
        setTranslationFieldGroups([]);
        setTranslationResponseOptions([]);
        setTranslationLanguageCount(0);
        return;
      }

      setTranslationLanguageCount(targetLangs.length);
      const targetCodes = targetLangs.map((lang) => lang.code);

      // Translate placeholder tag labels so preview shows <...> in the target language.
      const placeholderLabelResult = await translateMessages(
        PLACEHOLDER_INNER_LABELS,
        targetCodes,
      );
      const placeholderLabelsByLang: Record<string, PlaceholderLabelMap> = {};
      for (const lang of targetLangs) {
        const item = placeholderLabelResult.translations?.[lang.code];
        placeholderLabelsByLang[lang.code] = buildPlaceholderLabelMap(
          item?.texts ||
            (item?.text
              ? PLACEHOLDER_INNER_LABELS.map((_, i) =>
                  i === 0 ? item.text : "",
                )
              : null),
        );
      }

      const groups: FieldTranslationGroup[] = [];
      const responseGroups: ButtonTextTranslationGroup[] = [];

      for (const field of fields) {
        const result = await translateMessage(
          protectPlaceholders(field.text),
          targetCodes,
        );
        groups.push({
          fieldKey: field.key,
          fieldLabel: field.label,
          originalText: field.text,
          entries: buildTranslationEntries(
            targetLangs,
            result.translations || {},
            placeholderLabelsByLang,
          ),
        });
      }

      for (const buttonText of responseButtonTexts) {
        const result = await translateMessage(
          protectPlaceholders(buttonText),
          targetCodes,
        );
        responseGroups.push({
          buttonText,
          entries: buildTranslationEntries(
            targetLangs,
            result.translations || {},
            placeholderLabelsByLang,
          ),
        });
      }

      setTranslationFieldGroups(groups);
      setTranslationResponseOptions(responseGroups);
    } catch (err) {
      console.error("Translation failed:", err);
      if (targetLangs.length > 0) {
        const failedEntries = targetLangs.map((lang) => ({
          languageCode: lang.code,
          languageLabel: lang.label,
          languageId: lang.id,
          text: "",
          error: "Translation not available for this language",
        }));
        setTranslationFieldGroups(
          fields.map((field) => ({
            fieldKey: field.key,
            fieldLabel: field.label,
            originalText: field.text,
            entries: failedEntries,
          })),
        );
        setTranslationResponseOptions(
          responseButtonTexts.map((buttonText) => ({
            buttonText,
            entries: failedEntries,
          })),
        );
        setTranslationLanguageCount(targetLangs.length);
      }
    } finally {
      setIsTranslating(false);
    }
  }, [
    translateForRecipients,
    incTypeId,
    incidentGuidance,
    incidentAdditionalInfo,
    incidentTravelUpdate,
    incidentContactInfo,
    incidentSituation,
    responseOptions,
    incMembers,
    selectedMembersvalue,
    t,
  ]);

  useEffect(() => {
    if (!translateForRecipients) {
      setTranslationFieldGroups([]);
      setTranslationResponseOptions([]);
      setTranslationLanguageCount(0);
      setIsTranslating(false);
      return;
    }

    const timer = window.setTimeout(() => {
      runMessageTranslation();
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    translateForRecipients,
    incTypeId,
    incidentGuidance,
    incidentAdditionalInfo,
    incidentTravelUpdate,
    incidentContactInfo,
    incidentSituation,
    responseOptions,
    incMembers,
    selectedMembersvalue,
    runMessageTranslation,
  ]);

  const attachTranslationDataToIncResult = (incResult: any) => {
    if (!translateForRecipients) return;

    const translatedJson = buildTranslatedMessagesByFieldJson(
      translationFieldGroups,
      translationResponseOptions,
    );
    if (translatedJson === "{}") return;

    incResult.translateMessage = true;
    incResult.originalLanguage = "en";
    incResult.translatedMessages = translatedJson;
    incResult.translationFailures = collectTranslationFailures(
      translationFieldGroups,
    );
  };

  const onSelectResponseOption = (event, option) => {
    setResponseOptionText(option.selectedOptions);
    setResponseOptionValue(option.optionText);
  };
  const handleClick = (index, e) => {
    if (index != 5 && index === responseOptions.length - 1) {
      setResponseOptions([
        ...responseOptions.map((item, i) =>
          i === index
            ? {
                ...item,
                option:
                  item.option == ""
                    ? `Option ${responseOptions.length}`
                    : item.option,
              }
            : item,
        ),
        { id: responseOptions.length + 1, option: "" },
      ]);
    }
  };
  const addOption = () => {
    let newOption = {
      id: responseOptions.length + 1,
      option: "Option " + (responseOptions.length + 1),
    };
    let temp = Object.assign([], responseOptions);
    temp.push(newOption);
    setResponseOptions(temp);
  };
  const removeOption = (index) => {
    const updatedOptions = responseOptions.filter((_, i) => i !== index);
    setResponseOptions(updatedOptions);
  };
  const handleChange = (index, value) => {
    const updatedOptions = [...responseOptions];
    updatedOptions[index].option = value;
    setResponseOptions(updatedOptions);
  };
  const onselectdropdownvalue = (event, option) => {
    const { optionValue, selectedOptions } = option;
    let selectedMembers: any = [];
    if (optionValue === "select-all") {
      if (selectedOptions.includes("select-all")) {
        // Select all members
        const allMemberValues = incMembers.map((member) => member.value);
        selectedMembers = [...allMemberValues, "select-all"];
        setTeamMembercount(incMembers.length);
      } else {
        selectedMembers = [];
        setTeamMembercount(0);
      }
    } else {
      // Handle individual selections
      selectedMembers = selectedOptions;
      setTeamMembercount(selectedOptions?.length || incMembers.length);
    }
    if (
      selectedMembers.includes("select-all") &&
      selectedMembers.length !== incMembers.length + 1
    ) {
      selectedMembers = selectedMembers.filter((item) => item !== "select-all");
      setTeamMembercount(selectedMembers?.length);
    } else if (
      !selectedMembers.includes("select-all") &&
      selectedMembers.length == incMembers.length
    ) {
      selectedMembers.push("select-all");
    }
    setselectedMembersvalue(selectedMembers);

    // Update selected members text - show count instead of all names
    const selectedCount =
      selectedMembers?.filter((selectedValue) => selectedValue !== "select-all")
        .length || 0;
    let selectedMembersDataText = "";
    if (selectedCount === 0) {
      selectedMembersDataText = "";
    } else if (selectedCount === 1) {
      selectedMembersDataText = `1 ${t("userSelected")}`;
    } else {
      selectedMembersDataText = `${selectedCount} ${t("usersSelected")}`;
    }

    setSelectedMembersText(selectedMembersDataText);
  };
  const [responseSelectedMembersData, setresponseSelectedMembersData] =
    useState<string[]>([]);
  const [responseSelectedTeamData, setresponseSelectedTeamData] = useState<
    string[]
  >([]);
  const [responseSelectedTeam, setResponseSelectedTeam] = useState("");
  const applyTeamSelection = (selectedTeamId: string) => {
    if (!selectedTeamId) return;
    const matchedTeam = userTeamInfo.find(
      (team) =>
        team.teamId === selectedTeamId || (team as any).channelId === selectedTeamId,
    );
    // Block blank team names only when more than one team is available
    if (
      !matchedTeam ||
      (userTeamInfo.length > 1 && !hasValidTeamName(matchedTeam))
    )
      return;

    const fullTeamName = getTeamDisplayName(matchedTeam);
    const displayTeamName =
      fullTeamName.length > 30 ? `${fullTeamName.substring(0, 30)}...` : fullTeamName;

    setteamid(selectedTeamId as any);
    incSelectedTeam.current = selectedTeamId;
    setTeamName(displayTeamName);
    setDefaultMultipleTeamId({ [fullTeamName]: [selectedTeamId] });
    setTeamMenuOpen(false);
    setCurrentTeamInfo(matchedTeam);
    loadAudienceData(matchedTeam, "tenant");
  };

  // Roster + department/location lists for a team, or for the whole tenant ("All teams").
  const loadAudienceData = (team: any, scope?: "tenant") => {
    getTeamMembersByTeamId(team.teamId, props.userId, undefined, scope).then(
      (memberData: type.membersType[]) => {
        setIncMemberRoster(memberData);
      },
    );
    const filterSource = parseLocationSourceFromIntegrationConfig(
      (team as any)?.INTEGRATION_CONFIGURE,
    );
    getFilterData(team.teamId, filterSource, undefined, scope).then((filterData: any) => {
      if (filterData && filterData.length > 0) {
        let department = filterData[1];
        let cityCountry = filterData[0];
        setDepartments(department ?? []);
        console.log({ cityCountry });
        let countries: any = [];
        countries = Array.from(new Set(cityCountry.map((item) => String(item?.country ?? "").trim()).filter(Boolean)));
        let cities: any = [];
        cities = Array.from(
          new Map(cityCountry.map((item) => [String(item?.city ?? "").toLowerCase(), item])).values(),
        );
        cities = cities.filter((item) => String(item?.city ?? "").trim() !== "");
        console.log({ countries, cities });
        setCountryList(countries);
        setCityList(cities);
      }
    });
  };
  const onselectTeams = (event, option) => {
    const { optionValue, selectedOptions } = option;
    let selectedTeams: any = [];

    if (optionValue === "select-all") {
      if (selectedOptions.includes("select-all")) {
        // Select all teams
        const allTeamValues = userTeamInfo.map((team) => team.channelId);
        selectedTeams = [...allTeamValues, "select-all"];
      } else {
        selectedTeams = [];
      }
    } else {
      // Handle individual selections
      selectedTeams = selectedOptions;
    }

    if (
      selectedTeams.includes("select-all") &&
      selectedTeams.length !== userTeamInfo.length + 1
    ) {
      selectedTeams = selectedTeams.filter((item) => item !== "select-all");
    } else if (
      !selectedTeams.includes("select-all") &&
      selectedTeams.length == userTeamInfo.length
    ) {
      selectedTeams.push("select-all");
    }
    setresponseSelectedTeamData(selectedTeams);

    // Update selected teams text
    const selectedTeamsDataText = selectedTeams
      ?.filter((selectedValue) => selectedValue !== "select-all")
      .map((selectedValue) => {
        const team = userTeamInfo.find((t) => t.channelId === selectedValue);
        return team?.channelName || "";
      })
      .filter(Boolean)
      .join(", ");

    setResponseSelectedTeam(selectedTeamsDataText);
    setSafetyCheckMessageText(
      null,
      null,
      incidentTitle,
      DefaultUserName,
      selectedTeamsDataText,
    );
  };
  const [teamid, setteamid] = useState("");
  const onselectTeamsMenuListItams = (event, option) => {
    console.log({ option });
    const selectedTeamId =
      option?.checkedItems && option.checkedItems.length > 0
        ? option.checkedItems[0]
        : "";
    applyTeamSelection(selectedTeamId);
  };
  const RecurrenceOnSelected = (event, option) => {
    setIsRecurringInc(option.selectedOptions == "DailyRepeat");
    setDefaultRecurrenceSelected(option.selectedOptions);
    setRecurrenceDropdownText(option.optionText);
  };
  const onSendFollowupClick = () => {
    setRepeatEveryXXMin(true);
    setDefaultSelectedRepeateveryxxMin(["Repeateveryxx"]);
  };
  const handleOpenEmojiChange: PopoverProps["onOpenChange"] = (e, data) =>
    setOpenEmoji(data.open || false);
  const fillTemplates = async (event, option) => {
    let Temp_name =
      option.optionText.length > 30
        ? `${option.optionText.substring(0, 30)}...`
        : option.optionText;
    setTemplateName(Temp_name);
    setfullTemplateName(option.optionText);
    let selectedItem = null;
    if (option.selectedOptions != null && option.selectedOptions.length > 0) {
      setselectedTemplatevalue(option.selectedOptions);
      setselectedTemplateId(option.optionValue);
      await getIncDataToCopyIncRec(option.selectedOptions);
      setSelectTemplateId(option.selectedOptions);
      setSelectTemplateText(option.optionText);
    }
  };

  const fillTemplatesMenuButton = async (event, option) => {
    const selectedTemplateId =
      option?.checkedItems && option.checkedItems.length > 0
        ? String(option.checkedItems[0])
        : "";
    if (!selectedTemplateId) return;
    const selectedTemplate = templateList.find(
      (item) => String(item.incId) === selectedTemplateId,
    );
    if (!selectedTemplate) return;

    const templateName = selectedTemplate.incTemplate || "";
    const tempDisplayName =
      templateName.length > 30
        ? `${templateName.substring(0, 30)}...`
        : templateName;
    setTemplateName(tempDisplayName);
    setfullTemplateName(templateName);
    if (selectedTemplateId) {
      setselectedTemplatevalue({ [templateName]: [selectedTemplateId] });
      setselectedTemplateId(selectedTemplateId);
      await getIncDataToCopyIncRec(selectedTemplateId);
      setSelectTemplateId(selectedTemplateId);
      setSelectTemplateText(templateName);
    }
  };

  //delete Template onclick
  const DeleteTemplateOnClick = () => {
    if (TemplateName == "None" || isGlobalTemplate(selectTemplateId)) return;
    const deletedId = String(
      selectedTemplatevalue?.[fullTemplateName]?.[0] ?? selectTemplateId,
    );
    if (!deletedId || deletedId === "-1") return;
    const deletedName = fullTemplateName;
    setTempDeleteConfirmBtn(true);
    deleteIncident(deletedId, props.botUserInfo.user_aadobject_id)
      .then((resp) => {
        if (resp?.data) {
          setTemplateList((current) =>
            current.filter((item) => String(item.incId) !== deletedId),
          );
          setIncidentTemplates(
            (appState?.incidentTemplates || []).filter(
              (item: any) => String(item.incId) !== deletedId,
            ),
          );
          if (Array.isArray(appState?.incidentList)) {
            setIncidentList(
              appState.incidentList.filter(
                (item: any) => String(item.incId) !== deletedId,
              ),
            );
          }
          markIncidentDeleted(Number(deletedId));
          cacheInvalidation.invalidateIncidents();
          setselectedTemplatevalue({ None: ["-1"] });
          setselectedTemplateId("-1");
          setfullTemplateName("None");
          setNullCtl();
          setDeleteTemplateDialog(false);
          setNotificationText(
            `The '${deletedName}' was deleted successfully.`,
          );
          setShowNotification(true);
          refreshIncidents(true);
        } else {
          setNotificationText(`Failed to delete the '${deletedName}'`);
          setShowNotification(true);
        }
      })
      .catch(() => {
        setNotificationText(`Failed to delete the ${deletedName}`);
        setShowNotification(true);
      })
      .finally(() => {
        setTempDeleteConfirmBtn(false);
      });
  };
  const openDeleteTempAlert = () => {
    if (isGlobalTemplate(selectTemplateId)) return;
    setDeleteTemplateDialog(true);
  };

  //binding data for save temp and draft
  const getIncDataToCopyIncRec = async (incId) => {
    const loadGeneration = ++draftLoadGenerationRef.current;
    try {
      if (incId == "-1") {
        setNullCtl();
        setSafetyCheckMessageText(null, null, incidentTitle);
        return;
      }

      const resp = await getIncDataToCopyInc(incId, props.userId);
      if (loadGeneration !== draftLoadGenerationRef.current) return;
      if (resp?.incData) {
        const incData = resp.incData;

        // Store data in incDataObj for immediate access
        if (!incDataObj.current) {
          incDataObj.current = {};
        }
        incDataObj.current.incData = incData;

        // Set incident type and tab FIRST so correct fields are shown.
        // Normalize type IDs from API/props to avoid string-vs-number mismatches.
        const normalizeIncTypeId = (value: unknown): number | null => {
          const parsed = Number(value);
          return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5
            ? parsed
            : null;
        };
        const draftIncTypeId =
          normalizeIncTypeId(incData.incTypeId) ??
          normalizeIncTypeId(props.copyIncTypeId) ??
          normalizeIncTypeId(incTypeId) ??
          1;
        setIncTypeId(draftIncTypeId);

        // Map incTypeId to tab value
        let tabValue: TabValue = "tab1";
        let incTypeName = "Safety Check";
        switch (draftIncTypeId) {
          case 1:
            tabValue = "tab1";
            incTypeName = "Safety Check";
            break;
          case 2:
            tabValue = "tab2";
            incTypeName = "Safety Alert";
            break;
          case 3:
            tabValue = "tab3";
            incTypeName = "Important Bulletin";
            break;
          case 4:
            tabValue = "tab4";
            incTypeName = "Travel Advisory";
            break;
          case 5:
            tabValue = "tab5";
            incTypeName = "Stakeholder Notice";
            break;
        }
        setIncType(incTypeName);
        setSelectedTabValue(tabValue);

        // Handle media attachments
        if (resp.incidentMediafiles) {
          const MediaData = resp.incidentMediafiles;
          MediaData.forEach((element) => {
            element.inc_id = tempfileincId;
          });
          setdisplayfile((mediaInfo: any) => {
            if (MediaData && MediaData?.length) {
              global.FileSize = MediaData.length;
              setAttachmentLimit(AttachmentLimit - MediaData.length);
            } else {
              setAttachmentLimit(5);
              global.FileSize = 0;
            }
            return MediaData;
          });

          // Save file data for each attachment
          MediaData?.forEach((fileData) => {
            const fileinfodata = {
              inc_id: tempfileincId,
              name: fileData.name,
              filesize: fileData.File_size,
              blobdata: fileData.blobdata,
            };
            FileSave(fileinfodata, props.userId);
          });
        }

        // Handle incident title (localize "Copy of" for the selected UI language)
        let newTitle = props.isCopy
          ? getCopyOfPrefix(t) + (incData.incTitle || "")
          : incData.incTitle;
        const drillFromApi =
          incData.isDrill === true || incData.isDrill === 1;
        const drillFromTitle = titleHasDrillPrefix(
          newTitle,
          drillLabel,
          drillLabelsForDetect,
        );
        const isDrill = drillFromApi || drillFromTitle;
        setMarkAsDrill(isDrill);
        newTitle = isDrill
          ? applyDrillPrefix(newTitle, drillLabel)
          : stripDrillPrefix(newTitle, drillLabel, {
              extraLabels: drillLabelsForDetect,
            });
        setIncidentTitle(newTitle);
        incData.incTitle = newTitle;

        // Handle text fields — re-translate default templates into the selected UI language
        setIncidentGuidance(
          translateCopiedGuidanceToSelectedLanguage(incData.incGuidance),
        );
        setIncidentAdditionalInfo(
          incData.additionalInfo?.replace(/\n\n/g, "\n") || "",
        );
        setIncidentContactInfo(
          incData.contactInfo?.replace(/\n\n/g, "\n") || "",
        );
        setIncidentSituation(incData.situation?.replace(/\n\n/g, "\n") || "");
        setIncidentTravelUpdate(incData.travelUpdate || "");

        // Handle recurrence settings
        if (incData.incType === "recurringIncident") {
          setDefaultRecurrenceSelected(["DailyRepeat"]);
          setRecurrenceDropdownText("Daily");
          setSelectDays(incData.occursEvery);
          setSafetyCheckRecurrenceStartDate(incData.startDate);
          setSafetyCheckRecurrenceStartTime(incData.startTime);
          setSafetyCheckRecurrenceEndTime(incData.endTime);
          setSafetyCheckRecurrenceEndDate(incData.endDate);
          // Persist flag used by setIncObj; do not open the recurrence dialog
          setIsRecurrence(true);
        }

        // Restore follow-up / reminder settings (SQL BIT may be true or 1)
        const enableSendReminders =
          incData.EnableSendReminders == true ||
          incData.EnableSendReminders == 1;
        if (enableSendReminders) {
          setDefaultSelectedRepeateveryxxMin(["Repeateveryxx"]);
          setEnablesendremainderChecked(true);
          setSendRemindersCountvalue(incData.SendRemindersCount);
          setSendRemindersTimevalue(incData.SendRemindersTime);
          setRepeateveryxxMinDropdownDefaultText(
            `Send ${incData.SendRemindersCount} follow-up messages every ${incData.SendRemindersTime} minutes`,
          );
        }

        // Handle selected members
        if (resp.incSelectedMembersData?.length) {
          const selectedMembers = resp.incSelectedMembersData.map(
            (item) => item.value,
          );
          // Show count instead of all names
          const selectedCount = selectedMembers.length;
          let selectedMembersText = "";
          if (selectedCount === 0) {
            selectedMembersText = "";
          } else if (selectedCount === 1) {
            selectedMembersText = `1 ${t("userSelected")}`;
          } else {
            selectedMembersText = `${selectedCount} ${t("usersSelected")}`;
          }
          setselectedMembersvalue(selectedMembers);
          setSelectedMembersText(selectedMembersText);
          // Saved recipients are the audience. Do not replace this with the
          // full roster when that list arrives later.
          publishExplicitAudienceCount(selectedMembers.length, false);
        } else {
          // No specific members — everyone on the team
          setselectedMembersvalue([]);
          setSelectedMembersText("");
          specificRecipientAudienceRef.current = false;
          draftAudienceResolvedRef.current = true;
          const rosterCount = incMembersCountRef.current;
          if (rosterCount > 0) {
            setTeamMembercount(rosterCount);
            setAudienceReady(true);
          }
        }

        // Handle response members
        if (resp.incResponseMembersData?.length) {
          const responseMembers = resp.incResponseMembersData.map(
            (item) => item.value,
          );
          const responseMembersText = resp.incResponseMembersData
            .map((item) => item.title)
            .join(", ");
          setDefaultUserNameDropdown(normalizeToAadUserIds(responseMembers));
          setDefaultUserName(responseMembersText);
        }

        // Handle team selection
        if (resp.incResponseTeamsData?.length) {
          const selectedTeams = resp.incResponseTeamsData.map(
            (item) => item.channelId,
          );
          const selectedTeamsText = resp.incResponseTeamsData
            .map((item) => item.channelName)
            .join(", ");
          setresponseSelectedTeamData(selectedTeams);
          setResponseSelectedTeam(selectedTeamsText);
        }

        // Pre-select the team from which the incident is being copied or drafted
        // Set the teamId so the useEffect can pick it up
        if ((props.isCopy || props.isSavedAsDraft) && incData.teamId) {
          console.log(
            "📋 getIncDataToCopyIncRec: Incident data loaded, setting teamId for selection:",
            incData.teamId,
          );
          setCopiedIncidentTeamId(incData.teamId);
          // Team selection will be set by the useEffect hook once userTeamInfo is loaded
        }

        if (incData.responseOptions) {
          let respOptions = JSON.parse(incData.responseOptions);
          setResponseOptions(
            translateCopiedResponseOptionsToSelectedLanguage(respOptions),
          );
          setResponseOptionValue(incData.responseType);
        }
        // Update message preview
        const localizedGuidance = translateCopiedGuidanceToSelectedLanguage(
          incData.incGuidance,
        );
        setSafetyCheckMessageText(
          null,
          null,
          newTitle,
          "",
          "",
          localizedGuidance,
        );
      }
    } catch (err) {
      if (
        loadGeneration === draftLoadGenerationRef.current &&
        !draftAudienceResolvedRef.current
      ) {
        draftAudienceResolvedRef.current = true;
        if (incMembersCountRef.current > 0) {
          setTeamMembercount(incMembersCountRef.current);
        }
        setAudienceReady(true);
      }
      console.error(err);
      showError(err, "Error", "Error populating form data");
      processError(err, "", "", props.userId, "Error populating form data");
    } finally {
      if (loadGeneration === draftLoadGenerationRef.current) {
        setDraftLoadedVersion((v) => v + 1);
      }
    }
  };
  const reBindData = () => {
    try {
      if (incDataObj?.current?.incData) {
        const incData = incDataObj?.current?.incData;
        console.log({
          incData: incData,
          // incTitleInputRef: incTitleInputRef,
          // value: incTitleInputRef.current.value,
        });

        const drillFromApi =
          incData.isDrill === true || incData.isDrill === 1;
        const drillFromTitle = titleHasDrillPrefix(
          incData.incTitle || "",
          drillLabel,
          drillLabelsForDetect,
        );
        const isDrill = drillFromApi || drillFromTitle;
        setMarkAsDrill(isDrill);
        setIncidentTitle(
          isDrill
            ? applyDrillPrefix(incData.incTitle || "", drillLabel)
            : stripDrillPrefix(incData.incTitle || "", drillLabel, {
                extraLabels: drillLabelsForDetect,
              }),
        );

        if (incGuidanceRef?.current) {
          let guidance = null;
          if (incData.guidance) {
            guidance = incData.guidance.replace(/\\n/g, "\n");
          } else if (incData.incGuidance) {
            guidance = incData.incGuidance.replace(/\\n/g, "\n");
          }
          if (guidance) {
            guidance = translateCopiedGuidanceToSelectedLanguage(guidance);
          }
          incGuidanceRef.current.value = guidance;
          updateGuidancePreview(guidance);
          setIncidentGuidance(guidance ? guidance : "");
        }

        if (incSituationRef?.current) {
          let situation = null;
          if (incData.situation) {
            situation = incData.situation.replace(/\\n/g, "\n");
          } else if (incData.incSituation) {
            situation = incData.incSituation.replace(/\\n/g, "\n");
          }
          incSituationRef.current.value = situation;
          updateSituationPreview(situation);
          setIncidentSituation(situation ? situation : "");
        }

        if (incContactInfoRef?.current) {
          let contactInfo = null;
          if (incData.contactInfo) {
            contactInfo = incData.contactInfo.replace(/\\n/g, "\n");
          } else if (incData.incContactInfo) {
            contactInfo = incData.incContactInfo.replace(/\\n/g, "\n");
          }
          incContactInfoRef.current.value = contactInfo;
          updateContactInfoPreview(contactInfo);
          setIncidentContactInfo(contactInfo ? contactInfo : "");
        }

        if (incTravelUpdateInputRef?.current) {
          let travelUpdate = null;
          if (incData.travelUpdate) {
            travelUpdate = incData.travelUpdate.replace(/\\n/g, "\n");
          } else if (incData.incTravelUpdate) {
            travelUpdate = incData.incTravelUpdate.replace(/\\n/g, "\n");
          }
          incTravelUpdateInputRef.current.value = travelUpdate;
          updateTravelUpdatePreview(travelUpdate);
          setIncidentTravelUpdate(travelUpdate ? travelUpdate : "");
        }

        if (incAdditionalInfoRef?.current) {
          let additionalInfo = null;
          if (incData.additionalInfo) {
            additionalInfo = incData.additionalInfo.replace(/\\n/g, "\n");
          } else if (incData.incAdditionalInfo) {
            additionalInfo = incData.incAdditionalInfo.replace(/\\n/g, "\n");
          }
          incAdditionalInfoRef.current.value = additionalInfo;
          updateAdditionalInfoPreview(additionalInfo);
          setIncidentAdditionalInfo(additionalInfo ? additionalInfo : "");
        }

        if (incData.EnableSendReminders == true) {
          setDefaultSelectedRepeateveryxxMin(["Repeateveryxx"]);
          setRepeateveryxxMinDropdownDefaultText("Repeat every xx");
        }
        setEnablesendremainderChecked(incData.EnableSendReminders);
        setSendRemindersCountvalue(incData.SendRemindersCount);
        setSendRemindersTimevalue(incData.SendRemindersTime);
        if (incData.EnableSendReminders == true)
          setRepeateveryxxMinDropdownDefaultText(
            `Send ${incData.SendRemindersCount} follow-up messages every ${incData.SendRemindersTime} minutes`,
          );
        // if (incTypeOneTimeRef?.current) {
        //   if (incData.incType === "onetime") {
        //     incTypeOneTimeRef?.current.checked = true;
        //   }
        // }

        //setUserTeam(incData.teamId);
        //bindIncMemberDropdown(incData.teamId, true);

        // if (incidentResponseTeam?.current) {
        //   setIncSelectedRespTeam(incidentResponseTeam.current);
        // }

        // if (
        //   incTypeRecurrRef?.current &&
        //   incData.incType === "recurringIncident"
        // ) {
        //   setIsRecurringInc(true);
        // }
      } else {
        const selectedTeamId = userTeamInfo[0]["teamId"];
        // bindIncMemberDropdown(selectedTeamId);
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
          // incTitleInputRef: incTitleInputRef,
          // value: incTitleInputRef.current.value,
        });
        if (incidentTitle) {
          setIncidentTitle("");
          incData.incTitle = null;
        }

        if (incGuidanceRef?.current) {
          incGuidanceRef.current.value = "";
          updateGuidancePreview("");
          setIncidentGuidance("");
        }
        if (incSituationRef?.current) {
          incSituationRef.current.value = "";
          updateSituationPreview("");
          setIncidentSituation("");
        }

        if (incContactInfoRef?.current) {
          incContactInfoRef.current.value = "";
          updateContactInfoPreview("");
          setIncidentContactInfo("");
        }

        if (incTravelUpdateInputRef?.current) {
          incTravelUpdateInputRef.current.value = "";
          updateTravelUpdatePreview("");
          setIncidentTravelUpdate("");
        }

        if (incAdditionalInfoRef?.current) {
          incAdditionalInfoRef.current.value = "";
          updateAdditionalInfoPreview("");
          setIncidentAdditionalInfo("");
        }
      }
      setIncidentTitle("");
      setMarkAsDrill(false);
      setIncidentGuidance("");
      setSelectedMembersText("");
      setIncidentContactInfo("");
      setIncidentAdditionalInfo("");
      setIncidentSituation("");
      setIncidentTravelUpdate("");
      setdisplayfile(null);
      setselectedMembersvalue([]);
      specificRecipientAudienceRef.current = false;
      draftAudienceResolvedRef.current = !(props.isCopy || props.isSavedAsDraft);
      draftLoadGenerationRef.current += 1;
      setAudienceReady(!(props.isCopy || props.isSavedAsDraft));
      setTeamMembercount(0);
      setDefaultRecurrenceSelected(["NotRepeat"]);
      setRecurrenceDropdownText("Does Not Repeat");
      setEnablesendremainderChecked(false);
      setSendRemindersCountvalue(0);
      setSendRemindersTimevalue(0);
      setRepeateveryxxMinDropdownDefaultText(
        "Send 0 follow-up messages every 0 minutes",
      );
      setDefaultUserNameDropdown([]);
      setDefaultUserName("");
      setresponseSelectedTeamData([]);
      setResponseSelectedTeam("");
      setSelectTemplateId("-1");
      setSelectTemplateText("");
      setTemplateName("None");
      setRecurringFieldValue();
      setIsImg25MB(false);
      setOnlyImageUpload(false);
      setAttachmentUploadFailed(false);
      setIsUploadingAttachment(false);
      setUploadingFileInfo(null);
      global.FileSize = 0;
      global.FilesDataSize = 5;
      setAttachmentLimit(global.FilesDataSize);
    } catch (err) {
      showError(err, "Error", "Error setting null controls");
      processError(err, "", "", props.userId, "error in setNullCtl");
    }
  };
  const SaveEveryRepeatOnClick = () => {
    setRepeatEveryXXMin(false);
    setRepeateveryxxMinDropdownDefaultText(
      `Send ${SendRemindersCountvalue} follow-up messages every ${SendRemindersTimevalue} minutes`,
    );
  };
  const cancleEveryRepeatOnClick = () => {
    setRepeatEveryXXMin(false);
    // setDefaultSelectedRepeateveryxxMin(["DoseNotRepeateveryxx"]);
    // setRepeateveryxxMinDropdownDefaultText(`Send 0 Messages every 0 minutes`);
    // setEnablesendremainderChecked(false);
    // setSendRemindersCountvalue(0);
    // setSendRemindersTimevalue(0);
  };
  const SaveRecurrenceOnClick = (discardRecurrence = false) => {
    if (!discardRecurrence) {
      const startDt = toDateTime(
        SafetyCheckRecurrenceStartDate || "",
        SafetyCheckRecurrenceStartTime || "00:00",
      );
      const endDt = toDateTime(
        SafetyCheckRecurrenceEndDate || "",
        SafetyCheckRecurrenceEndTime || "00:00",
      );
      if (startDt && endDt && endDt.getTime() < startDt.getTime()) {
        showError(
          new Error(t("endDateCannotBeBeforeStartDate")),
          "Validation",
          t("endDateCannotBeBeforeStartDate"),
        );
        return;
      }
      if (!hasRecurrenceDays(SelectDays)) {
        showError(
          new Error(t("selectAtLeastOneRecurrenceDay")),
          "Validation",
          t("selectAtLeastOneRecurrenceDay"),
        );
        return;
      }
    }
    setIsRecurrence(!discardRecurrence);
    setIsRecurringInc(false);
  };

  const cancleRecurrenceOnClick = () => {
    setIsRecurringInc(false);
    setDefaultRecurrenceSelected(["NotRepeat"]);
    setRecurrenceDropdownText("Does Not Repeat");
  };
  const onclickCancelTempPopUp = () => {
    setDeleteTemplateDialog(false);
  };
  const onclickopenemojiform = () => {
    setshowemoji(!showemoji);
  };

  // const [aicon, seticon] = useState(false);
  // const abc = () => {
  //   seticon(true);
  // };
  const [textboxvalue, settextboxvalue] = useState("");

  //-----------------------------select emoji onclick
  const onselecticonclick = (e) => {
    var a = incidentTitle;
    var b = e.target.textContent;

    // var position =selectionstart;
    // var output=[a.slice(0, position), b, a.slice(position)].join('');
    var output = insertAtCursor(a, b);
    settextboxvalue(output);
    setSafetyCheckMessageText(e, null, output);
    //
    setshowemoji(false);
  };

  const insertAtCursor = (myField, myValue) => {
    if (inputRef.current) {
      // Check if the input reference exists
      const input = inputRef.current;
      const { selectionStart, selectionEnd } = input;

      if (selectionStart !== null && selectionEnd !== null) {
        // Get the current cursor position
        const currentText = input?.value;

        // Insert the text at the cursor position
        const newText =
          currentText.substring(0, selectionStart) +
          myValue +
          currentText.substring(selectionEnd);
        input.value = newText;
        // Set the new cursor position after the inserted text
        // const newCursorPosition = selectionStart + 1;
        // input.setSelectionRange(newCursorPosition, newCursorPosition);
        setOpenEmoji(false);
        return input.value;
      }
    }
    return "";
    let sel;
    //IE support
    // if (document.getSelection) {
    //     myField.focus();
    //     sel = document.getSelection.createRange();
    //     sel.text = myValue;
    // }
    //MOZILLA and others
    // if (TitleSelectionstart) {
    //   var startPos = TitleSelectionstart;
    //   var endPos = TitleSelectionstart;
    //   if (myField == "" || endPos == myField.toWellFormed().length)
    //     myField = myField.toWellFormed() + myValue;
    //   else
    //     myField =
    //       myField.toWellFormed().substring(0, startPos) +
    //       myValue +
    //       myField.toWellFormed().substring(endPos, myField.length);
    //   if (myField == myValue) setTitleSelectionstart(1);
    //   else setTitleSelectionstart(endPos + 1);
    // } else {
    //   myField += myValue;
    //   setTitleSelectionstart(1);
    // }
    // return myField;
  };
  const onTabSelect = (event: SelectTabEvent, data: SelectTabData) => {
    setSelectedTabValue(data.value);
    onTabChange(data.value);
  };
  const onTabChange = (tabId) => {
    var typeId = 1;
    switch (tabId) {
      case "tab1":
        setIncType("Safety Check");
        setIncTypeId(1);
        typeId = 1;
        break;
      case "tab2":
        setIncType("Safety Alert");
        setIncTypeId(2);
        typeId = 2;
        break;
      case "tab3":
        setIncType("Important Bulletin");
        setIncTypeId(3);
        typeId = 3;
        break;
      case "tab4":
        setIncType("Travel Advisory");
        setIncTypeId(4);
        typeId = 4;
        break;
      case "tab5":
        setIncType("Stakeholder Notice");
        setIncTypeId(5);
        typeId = 5;
        break;
    }
    if (props && props.finalArray) {
      // Filter templates by isSaveAsTemplate flag, incTemplate field, and matching incTypeId
      const templates = props.finalArray?.filter(
        (inc) =>
          (inc.isSaveAsTemplate === true || inc.isSaveAsTemplate === 1) &&
          inc.incTemplate &&
          (inc.incTypeId == typeId || inc.incId == -1),
      );
      const templatesWithNone = ensureNoneOptionInTemplateList(
        templates,
        typeId,
      );
      setTemplateList(templatesWithNone);
      if (templatesWithNone.length) {
        setselectedTemplatevalue({
          [templatesWithNone[0]["incTemplate"]]: [
            templatesWithNone[0]["incId"],
          ],
        });
        setselectedTemplateId(templatesWithNone[0]["incId"]);
      }
    }
    // Each incident type has its own title. Travel Advisory starts from its default.
    if (tabId === "tab4") {
      setIncidentTitle(t("travelAdvisory"));
    } else {
      setIncidentTitle("");
    }
    setMarkAsDrill(false);
    if (typeId == 1) {
      setIncidentGuidance(
        localizePlaceholders(
          t("thisIsASafetyCheckFrom"),
          placeholderLabelsFromTranslator(t),
        ),
      );
      setResponseOptions([
        { id: 1, option: t("iAmSafe"), color: "#4CAF50" },
        { id: 2, option: t("iNeedAssistance"), color: "#F44336" },
      ]);
      setResponseOptionValue("buttons");
    } else if (typeId >= 2 && typeId <= 5) {
      setIncidentGuidance("");
      setResponseOptions([{ id: 1, option: t("acknowledged"), color: "" }]);
      setResponseOptionValue("buttons");
    } else {
      setIncidentGuidance("");
    }
    setSelectedMembersText("");
    setIncidentContactInfo("");
    setIncidentAdditionalInfo("");
    setIncidentSituation("");
    setIncidentTravelUpdate("");
    setdisplayfile(null);
    setselectedMembersvalue([]);
    setDefaultRecurrenceSelected(["NotRepeat"]);
    setRecurrenceDropdownText("Does Not Repeat");
    setEnablesendremainderChecked(false);
    setSendRemindersCountvalue(0);
    setSendRemindersTimevalue(0);
    setRepeateveryxxMinDropdownDefaultText(
      "Send 0 follow-up messages every 0 minutes",
    );
    setDefaultUserNameDropdown([]);
    setDefaultUserName("");
    setresponseSelectedTeamData([]);
    setResponseSelectedTeam("");
    setSelectTemplateId("-1");
    setSelectTemplateText("");
    setTemplateName("None");
    setRecurringFieldValue();
    setIsImg25MB(false);
    setOnlyImageUpload(false);
    setAttachmentUploadFailed(false);
    setIsUploadingAttachment(false);
    setUploadingFileInfo(null);
    global.FileSize = 0;
    global.FilesDataSize = 5;
    setAttachmentLimit(global.FilesDataSize);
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
  const txtAdditionalInfoOnChange = (e) => {
    const additionalInfo = e.currentTarget.value || "";
    updateAdditionalInfoPreview(additionalInfo);
    setIncidentAdditionalInfo(additionalInfo);
  };

  const txtTravelUpdateOnChange = (e) => {
    const travelUpdate = e.currentTarget.value || "";
    updateTravelUpdatePreview(travelUpdate);
    setIncidentTravelUpdate(travelUpdate);
  };

  const txtContactInfoOnChange = (e) => {
    const contactInfo = e.currentTarget.value || "";
    updateContactInfoPreview(contactInfo);
    setIncidentContactInfo(contactInfo);
  };
  const OnMenuTabClick = (e, tabId) => {
    setSelectedTabValue(tabId);
    onTabChange(tabId);
    // console.log({ navigator: window.navigator.userAgentData.platform });
  };
  const txtSituationOnChange = (e) => {
    const situation = e.currentTarget.value || "";
    updateSituationPreview(situation);
    setIncidentSituation(situation);
  };
  useEffect(() => {
    if (textboxvalue != undefined) {
      let tital = incidentTitle;
      setIncidentTitle(textboxvalue);
      if (incTypeId === 1 && textboxvalue != "") {
        incTitleChange(null, { value: textboxvalue }, false);
      } else {
        setSafetyCheckMessageText(null, null, textboxvalue);
      }
    }
  }, [textboxvalue]);

  const formatDate = (date: Date): string => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };
  const toDateTime = (dateStr: string, timeStr: string): Date | null => {
    if (!dateStr || !timeStr) return null;
    const [h, m] = timeStr.split(":").map(Number);
    const d = new Date(dateStr);
    d.setHours(isNaN(h) ? 0 : h, isNaN(m) ? 0 : m, 0, 0);
    return d;
  };
  const isRecurrenceInvalid = useMemo(() => {
    if (!hasRecurrenceDays(SelectDays)) return true;
    const startDt = toDateTime(
      SafetyCheckRecurrenceStartDate || "",
      SafetyCheckRecurrenceStartTime || "00:00",
    );
    const endDt = toDateTime(
      SafetyCheckRecurrenceEndDate || "",
      SafetyCheckRecurrenceEndTime || "00:00",
    );
    return !!(startDt && endDt && endDt.getTime() < startDt.getTime());
  }, [
    SelectDays,
    SafetyCheckRecurrenceStartDate,
    SafetyCheckRecurrenceStartTime,
    SafetyCheckRecurrenceEndDate,
    SafetyCheckRecurrenceEndTime,
  ]);
  const recurrenceDatePickerFormat = useCallback(
    (dt?: Date) => (dt ? formatRecurrenceDateForDisplay(dt, language) : ""),
    [language],
  );
  const recurrenceDatePickerStrings = useMemo(
    () => getLocalizedDatePickerStrings(language),
    [language],
  );
  const onDeleteTempalte = () => {
    if (props.openIncModalCallbackFn) props.openIncModalCallbackFn(false);
  };
  const normalizeToAadUserIds = useCallback(
    (ids: Array<string | number | null | undefined>) => {
      const normalized = (ids || [])
        .map((id) => String(id ?? "").trim())
        .filter((id) => id !== "" && id !== "select-all");

      return Array.from(
        new Set(
          normalized.map((id) => {
            const matched = incMembers.find(
              (m: any) =>
                String(m?.userAadObjId || "") === id ||
                String(m?.value || "") === id ||
                String(m?.userId || "") === id ||
                String(m?.id || "") === id,
            );
            return String(matched?.userAadObjId || id);
          }),
        ),
      );
    },
    [incMembers],
  );

  const applyFilteredData = (selText, selValue) => {
    if (selValue) {
      // Show count instead of all names
      const selectedCount = selValue.length;
      let selectedMembersText = "";
      if (selectedCount === 0) {
        selectedMembersText = "";
      } else if (selectedCount === 1) {
        selectedMembersText = `1 ${t("userSelected")}`;
      } else {
        selectedMembersText = `${selectedCount} ${t("usersSelected")}`;
      }
      setSelectedMembersText(selectedMembersText);
      setSelectedRecipients(selValue);
      setselectedMembersvalue(selValue);
      publishExplicitAudienceCount(selValue.length, false);
    }
  };

  const applyResponseRecipients = (_selText: string, selValue: string[]) => {
    const ids = normalizeToAadUserIds(selValue ?? []);
    setDefaultUserNameDropdown(ids);
    const namesText = ids
      .map(
        (id) =>
          incMembers.find(
            (m: any) =>
              String(m?.userAadObjId || "") === String(id) ||
              String(m?.value || "") === String(id),
          )?.title || "",
      )
      .filter(Boolean)
      .join(", ");
    setDefaultUserName(namesText);
    setSafetyCheckMessageText(
      null,
      null,
      incidentTitle,
      namesText,
      responseSelectedTeam,
    );
  };
  const [PreviewConfirmBtn, setPreviewConfirmBtn] = useState(false);
  const [TempDeleteConfirmBtn, setTempDeleteConfirmBtn] = useState(false);
  const [TempSaveConfirmBtn, setTempSaveConfirmBtn] = useState(false);
  const [selectedTemplatevalue, setselectedTemplatevalue] =
    useState<Record<string, string[]>>();
  const [selectedTemplateId, setselectedTemplateId] = useState("");
  const [value, setValue] = React.useState(0);
  const [templateList, setTemplateList] = useState<any[]>([]);
  const [teamMenuOpen, setTeamMenuOpen] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const teamMenuListRef = useRef<HTMLDivElement | null>(null);
  const templateMenuListRef = useRef<HTMLDivElement | null>(null);
  const [OnlyImageUpload, setOnlyImageUpload] = useState(false);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [uploadingFileInfo, setUploadingFileInfo] = useState<{
    name: string;
    size: number;
  } | null>(null);
  const [attachmentUploadFailed, setAttachmentUploadFailed] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const dragCounterRef = useRef(0);
  const [showResponseOptionsDialog, setShowResponseOptionsDialog] =
    useState(false);
  const [customResponseOptions, setCustomResponseOptions] = useState([
    { id: 1, text: t("iAmSafe"), color: "#4CAF50" },
    { id: 2, text: t("iNeedAssistance"), color: "#F44336" },
  ]);
  const [customResponseDisplayType, setCustomResponseDisplayType] =
    useState("buttons");
  const normalizedResponseSelectedUsers = React.useMemo(() => {
    const selectedIds = (DefaultUserNameDropdown || []).filter(
      (id) => id !== "select-all",
    );
    const normalized = selectedIds
      .map((id) => {
        const sid = String(id);
        const matched = incMembers.find(
          (m: any) =>
            String(m?.userAadObjId || "") === sid ||
            String(m?.value || "") === sid,
        );
        return String(matched?.userAadObjId || sid);
      })
      .filter((id) => id && id !== "undefined" && id !== "null");
    return Array.from(new Set(normalized));
  }, [DefaultUserNameDropdown, incMembers]);

  // Generate message with AI dialog
  const [showAIGenerateDialog, setShowAIGenerateDialog] = useState(false);
  const [aiDescription, setAIDescription] = useState("");
  const [aiLoading, setAILoading] = useState(false);
  const [aiResult, setAIResult] =
    useState<GenerateIncidentContentResult | null>(null);
  const [aiError, setAIError] = useState<string>("");

  // // If AI generation is disabled by settings, ensure the dialog cannot stay open.
  // useEffect(() => {
  //   if (isAIGenerateDisabled && showAIGenerateDialog) {
  //     setShowAIGenerateDialog(false);
  //   }
  // }, [isAIGenerateDisabled, showAIGenerateDialog]);

  const handleAIGenerate = useCallback(async () => {
    if (!aiDescription.trim()) return;
    setAIError("");
    setAILoading(true);
    setAIResult(null);
    try {
      const result = await generateIncidentContent(
        aiDescription.trim(),
        incTypeId,
        props.userId,
      );
      if (result.status === "invalid") {
        setAIError(
          "* Please describe an emergency, safety incident, or crisis situation so an appropriate message can be generated.",
        );
      } else {
        setAIResult(result);
      }
    } catch (err: any) {
      setAIError(err?.message || t("failedToGenerateContent"));
    } finally {
      setAILoading(false);
    }
  }, [aiDescription, incTypeId, t]);

  const handleAIRegenerate = useCallback(() => {
    setAIError("");
    handleAIGenerate();
  }, [handleAIGenerate]);

  useEffect(() => {
    if (!teamMenuOpen) return;
    const timerId = window.setTimeout(() => {
      const listEl = teamMenuListRef.current;
      if (!listEl) return;
      const selectedItem = listEl.querySelector(
        "[role='menuitemradio'][aria-checked='true']",
      ) as HTMLElement | null;
      const firstItem = listEl.querySelector(
        "[role='menuitemradio']",
      ) as HTMLElement | null;
      (selectedItem || firstItem)?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [teamMenuOpen]);

  useEffect(() => {
    if (!templateMenuOpen) return;
    const timerId = window.setTimeout(() => {
      const listEl = templateMenuListRef.current;
      if (!listEl) return;
      const selectedItem = listEl.querySelector(
        "[role='menuitemradio'][aria-checked='true']",
      ) as HTMLElement | null;
      const firstItem = listEl.querySelector(
        "[role='menuitemradio']",
      ) as HTMLElement | null;
      (selectedItem || firstItem)?.focus();
    }, 0);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [templateMenuOpen]);

  const fieldLabelKey: Record<string, string> = {
    title: t("title"),
    message: t("message"),
    situation_message: t("message"),
    guidance: t("guidance"),
    travelUpdate: t("travelUpdate"),
    contactInfo: t("contactInformation"),
    situation: t("situation"),
    additionalInfo: t("additionalInformation"),
  };

  const handleAIInsertField = useCallback(
    (key: string, value: string) => {
      switch (key) {
        case "title": {
          const titleValue = markAsDrill
            ? applyDrillPrefix(value, drillLabel)
            : value;
          setIncidentTitle(titleValue);
          setSafetyCheckMessageText(
            null,
            null,
            titleValue || incidentTitle,
            "",
            "",
            incidentGuidance,
          );
          break;
        }
        case "message":
        case "guidance":
          setIncidentGuidance(value);
          updateGuidancePreview(value || "");
          if (incTypeId === 1) {
            setSafetyCheckMessageText(
              null,
              null,
              incidentTitle,
              "",
              "",
              value || "",
            );
          }
          break;
        case "situation_message": {
          // Safety Check: append AI content to existing message
          const nextGuidance = (incidentGuidance || "") + (value || "");
          setIncidentGuidance(
            (prev) => (prev || "") + "\n" + "\n" + (value || ""),
          );
          updateGuidancePreview(nextGuidance);
          if (incTypeId === 1) {
            setSafetyCheckMessageText(
              null,
              null,
              incidentTitle,
              "",
              "",
              nextGuidance,
            );
          }
          break;
        }
        case "travelUpdate":
          setIncidentTravelUpdate(value);
          updateTravelUpdatePreview(value || "");
          break;
        case "contactInfo":
          setIncidentContactInfo(value);
          updateContactInfoPreview(value || "");
          break;
        case "situation":
          setIncidentSituation(value);
          updateSituationPreview(value || "");
          break;
        case "additionalInfo":
          setIncidentAdditionalInfo(value);
          updateAdditionalInfoPreview(value || "");
          break;
        default:
          break;
      }
    },
    [
      incidentTitle,
      incidentGuidance,
      incTypeId,
      markAsDrill,
      setIncidentTitle,
      setIncidentGuidance,
      setIncidentTravelUpdate,
      setIncidentContactInfo,
      setIncidentSituation,
      setIncidentAdditionalInfo,
      setSafetyCheckMessageText,
      updateGuidancePreview,
      updateTravelUpdatePreview,
      updateContactInfoPreview,
      updateSituationPreview,
      updateAdditionalInfoPreview,
    ],
  );

  const handleAIClose = useCallback(() => {
    setShowAIGenerateDialog(false);
    setAIDescription("");
    setAIResult(null);
    setAIError("");
  }, []);

  const handleAIInsertAll = useCallback(() => {
    if (!aiResult) return;
    const rawTitle = aiResult.title || incidentTitle;
    const nextTitle = markAsDrill
      ? applyDrillPrefix(rawTitle, drillLabel)
      : rawTitle;
    if (aiResult.title) {
      setIncidentTitle(nextTitle);
    }
    let nextGuidance = "";
    // Safety Check (type 1): append situation_message to existing message; others replace
    if (incTypeId === 1 && aiResult.situation_message != null) {
      nextGuidance =
        (incidentGuidance || "") + (aiResult.situation_message ?? "");
      setIncidentGuidance(
        (prev) =>
          (prev || "") + "\n" + "\n" + (aiResult.situation_message ?? ""),
      );
    } else {
      nextGuidance = aiResult.message ?? aiResult.guidance ?? "";
      setIncidentGuidance(nextGuidance);
    }
    updateGuidancePreview(nextGuidance);
    setSafetyCheckMessageText(null, null, nextTitle, "", "", nextGuidance);
    if (aiResult.travelUpdate) {
      setIncidentTravelUpdate(aiResult.travelUpdate);
      updateTravelUpdatePreview(aiResult.travelUpdate);
    }
    if (aiResult.contactInfo) {
      setIncidentContactInfo(aiResult.contactInfo);
      updateContactInfoPreview(aiResult.contactInfo);
    }
    if (aiResult.situation) {
      setIncidentSituation(aiResult.situation);
      updateSituationPreview(aiResult.situation);
    }
    if (aiResult.additionalInfo) {
      setIncidentAdditionalInfo(aiResult.additionalInfo);
      updateAdditionalInfoPreview(aiResult.additionalInfo);
    }
    handleAIClose();
  }, [
    aiResult,
    incTypeId,
    incidentTitle,
    incidentGuidance,
    markAsDrill,
    setIncidentTitle,
    setIncidentGuidance,
    setIncidentTravelUpdate,
    setIncidentContactInfo,
    setIncidentSituation,
    setIncidentAdditionalInfo,
    setSafetyCheckMessageText,
    updateGuidancePreview,
    updateTravelUpdatePreview,
    updateContactInfoPreview,
    updateSituationPreview,
    updateAdditionalInfoPreview,
    handleAIClose,
  ]);

  // When incident type changes, clear AI generated data and close modal so user can enter new message for the new type
  useEffect(() => {
    setAIDescription("");
    setAIResult(null);
    setAIError("");
    setShowAIGenerateDialog(false);
  }, [incTypeId]);

  const baselineSnapshotRef = useRef<string | null>(null);
  const baselineReadyRef = useRef(false);
  const formSnapshot = useMemo(() => {
    const fileNames = Array.isArray(displayfile)
      ? displayfile
          .map((f: any) => String(f?.name || f?.File_name || f || ""))
          .join(",")
      : displayfile
        ? String((displayfile as any)?.name || "file")
        : "";
    return JSON.stringify({
      incTypeId,
      incidentTitle,
      markAsDrill,
      incidentGuidance,
      incidentAdditionalInfo,
      incidentContactInfo,
      incidentSituation,
      incidentTravelUpdate,
      selectedMembersvalue: (selectedMembersvalue || []).filter(
        (id) => id && id !== "select-all",
      ),
      DefaultUserNameDropdown: (DefaultUserNameDropdown || []).filter(
        (id) => id && id !== "select-all",
      ),
      responseSelectedTeamData: (responseSelectedTeamData || []).filter(
        (id) => id && id !== "select-all",
      ),
      DefaultRecurrenceSelected,
      SafetyCheckRecurrenceStartDate: SafetyCheckRecurrenceStartDate || "",
      SafetyCheckRecurrenceEndDate: SafetyCheckRecurrenceEndDate || "",
      SafetyCheckRecurrenceStartTime: SafetyCheckRecurrenceStartTime || "",
      SafetyCheckRecurrenceEndTime: SafetyCheckRecurrenceEndTime || "",
      SelectDays: SelectDays || "",
      EnablesendremainderChecked: !!EnablesendremainderChecked,
      SendRemindersCountvalue: Number(SendRemindersCountvalue) || 0,
      SendRemindersTimevalue: Number(SendRemindersTimevalue) || 0,
      fileNames,
      responseOptionValue,
      responseOptions,
      translateForRecipients: !!translateForRecipients,
      alertDevices,
    });
  }, [
    incTypeId,
    incidentTitle,
    markAsDrill,
    incidentGuidance,
    incidentAdditionalInfo,
    incidentContactInfo,
    incidentSituation,
    incidentTravelUpdate,
    selectedMembersvalue,
    DefaultUserNameDropdown,
    responseSelectedTeamData,
    DefaultRecurrenceSelected,
    SafetyCheckRecurrenceStartDate,
    SafetyCheckRecurrenceEndDate,
    SafetyCheckRecurrenceStartTime,
    SafetyCheckRecurrenceEndTime,
    SelectDays,
    EnablesendremainderChecked,
    SendRemindersCountvalue,
    SendRemindersTimevalue,
    displayfile,
    responseOptionValue,
    responseOptions,
    translateForRecipients,
    alertDevices,
  ]);
  const formSnapshotRef = useRef(formSnapshot);
  formSnapshotRef.current = formSnapshot;

  useEffect(() => {
    if (!props.showPopup) {
      baselineSnapshotRef.current = null;
      baselineReadyRef.current = false;
      props.onDirtyChange?.(false);
      return;
    }
    if ((props.isCopy || props.isSavedAsDraft) && draftLoadedVersion === 0) {
      return;
    }
    baselineReadyRef.current = false;
    const timer = window.setTimeout(() => {
      baselineSnapshotRef.current = formSnapshotRef.current;
      baselineReadyRef.current = true;
      props.onDirtyChange?.(false);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [props.showPopup, props.isCopy, props.isSavedAsDraft, draftLoadedVersion]);

  useEffect(() => {
    if (!props.showPopup || !baselineReadyRef.current) return;
    const dirty =
      baselineSnapshotRef.current !== null &&
      formSnapshot !== baselineSnapshotRef.current;
    props.onDirtyChange?.(dirty);
  }, [formSnapshot, props.showPopup, props.onDirtyChange]);

  const selectedRecipientCount = (selectedMembersvalue || []).filter(
    (id) => id && String(id) !== "select-all",
  ).length;

  // Device counts for the audience bar (desk phones of the selected users / speakers + signage).
  const devicePreviewKey = React.useMemo(() => {
    if (!ENABLE_DEVICE_INTEGRATIONS) return "";
    const type = Number(incTypeId);
    if (type !== 1 && type !== 2) return "";
    if (type === 2) return "2";
    const picked = (selectedMembersvalue || []).filter((id) => id && String(id) !== "select-all");
    const ids = picked.length ? picked : (incMembers || []).map((m: any) => m?.value).filter(Boolean);
    return `1|${ids.map(String).sort().join(",")}`;
  }, [incTypeId, selectedMembersvalue, incMembers]);

  useEffect(() => {
    if (!devicePreviewKey) {
      setDevicePreview(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      const [type, list] = devicePreviewKey.split("|");
      getIncidentDevicePreview(
        {
          userId: props.userId,
          teamId: String(currentTeamInfo?.teamId ?? props.teamId ?? "").trim(),
        },
        Number(type),
        list ? list.split(",") : [],
      )
        .then((r) => {
          if (!cancelled) setDevicePreview(r);
        })
        .catch(() => {
          if (!cancelled) setDevicePreview(null);
        });
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devicePreviewKey, props.userId, currentTeamInfo?.teamId, props.teamId]);
  const audienceCount =
    selectedRecipientCount > 0
      ? selectedRecipientCount
      : Number(TeamMembercount) || 0;
  const audienceMessage =
    audienceCount === 1
      ? t("personWillSeeYourMessage")
      : t("peopleWillSeeYourMessage");

  return (
    <FluentProvider
      theme={userTheme}
      style={{
        backgroundColor: tokens.colorNeutralBackground3,
      }}
    >
      {isRecurringInc && (
        <Dialog
          open={isRecurringInc}
          onOpenChange={(_, data) => {
            if (!data.open) {
              cancleRecurrenceOnClick();
            }
          }}
        >
          <DialogSurface
            id="dvsetRecurrance"
            style={{
              width: "min(560px, calc(100vw - 32px))",
              maxWidth: "min(560px, calc(100vw - 32px))",
              minWidth: 0,
              boxSizing: "border-box",
            }}
          >
            <DialogBody id="setRecurrence">
              <DialogTitle
                style={{
                  position: "relative",
                  paddingRight: 40,
                }}
              >
                {t("setRecurrence")}
                <button
                  type="button"
                  className="dialog-close-x"
                  aria-label={t("close") || "Close"}
                  onClick={cancleRecurrenceOnClick}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 32,
                    height: 32,
                    border: 0,
                    background: "transparent",
                    cursor: "pointer",
                    fontSize: 20,
                    lineHeight: 1,
                    color: tokens.colorNeutralForeground1,
                  }}
                >
                  ×
                </button>
              </DialogTitle>
              <DialogContent>
                <div className="field">
                  <Field
                    className="fLabel1"
                    label={t("start")}
                    orientation="horizontal"
                  >
                    <div className="recurrence-form-controls">
                    <DatePicker
                      key={`recurrence-start-${language}`}
                      id="startInput"
                      style={{
                        backgroundColor: tokens.colorNeutralBackground3,
                        height: "34px",
                        width: "145px",
                      }}
                      formatDate={recurrenceDatePickerFormat}
                      strings={recurrenceDatePickerStrings}
                      placeholder={t("selectADate")}
                      value={toLocalDateFromStorage(
                        SafetyCheckRecurrenceStartDate,
                      )}
                      maxDate={toLocalDateFromStorage(
                        SafetyCheckRecurrenceEndDate,
                      )}
                      onSelectDate={(date) => {
                        if (date) {
                          setSafetyCheckRecurrenceStartDate(formatDate(date));
                        }
                      }}
                    />

                    <TimePicker
                      style={{
                        marginLeft: "10px",
                        backgroundColor: tokens.colorNeutralBackground3,
                        height: "34px",
                        width: "100px",
                        minWidth: "100px",
                      }}
                      positioning={{
                        position: "below",
                        align: "start",
                        fallbackPositions: ["above"],
                        autoSize: "height",
                        overflowBoundary: "window",
                        flipBoundary: "window",
                        overflowBoundaryPadding: 8,
                      }}
                      listbox={{
                        className: "recurrence-timepicker-listbox",
                        style: {
                          overflowY: "auto",
                          overflowX: "hidden",
                        },
                      }}
                      freeform={true}
                      value={SafetyCheckRecurrenceStartTime}
                      onTimeChange={(e, data) => {
                        setSafetyCheckRecurrenceStartTime(
                          data?.selectedTimeText || "",
                        );
                      }}
                    />
                    </div>
                  </Field>

                  <Field
                    className="fLabel1"
                    label={t("repeatEvery")}
                    orientation="horizontal"
                  >
                    <div id="dvBadge" key={`recurrence-days-${language}`}>
                      {RECURRENCE_DAY_ORDER.map((day, index) => (
                        <Badge
                          key={day}
                          size="extra-large"
                          appearance={
                            SelectDays.indexOf(String(day)) != -1
                              ? "filled"
                              : "outline"
                          }
                          onClick={() => dayClick(day)}
                          tabIndex={0}
                          role="checkbox"
                          aria-checked={SelectDays.indexOf(String(day)) != -1}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              dayClick(day);
                            }
                          }}
                          style={index > 0 ? { marginLeft: "5px" } : undefined}
                        >
                          {getRecurrenceDayShortLabel(day, language)}
                        </Badge>
                      ))}
                    </div>
                  </Field>

                  <Field
                    className="fLabel1"
                    label={t("end")}
                    orientation="horizontal"
                  >
                    <div className="recurrence-form-controls">
                    <DatePicker
                      key={`recurrence-end-${language}`}
                      style={{
                        backgroundColor: tokens.colorNeutralBackground3,
                        height: "34px",
                        width: "145px",
                      }}
                      formatDate={recurrenceDatePickerFormat}
                      strings={recurrenceDatePickerStrings}
                      placeholder={t("selectADate")}
                      value={toLocalDateFromStorage(
                        SafetyCheckRecurrenceEndDate,
                      )}
                      minDate={toLocalDateFromStorage(
                        SafetyCheckRecurrenceStartDate,
                      )}
                      onSelectDate={(date) => {
                        if (date) {
                          setSafetyCheckRecurrenceEndDate(formatDate(date));
                        }
                      }}
                    />

                    <TimePicker
                      style={{
                        marginLeft: "10px",
                        backgroundColor: tokens.colorNeutralBackground3,
                        height: "34px",
                        width: "100px",
                        minWidth: "100px",
                      }}
                      positioning={{
                        position: "below",
                        align: "start",
                        fallbackPositions: ["above"],
                        autoSize: "height",
                        overflowBoundary: "window",
                        flipBoundary: "window",
                        overflowBoundaryPadding: 8,
                      }}
                      listbox={{
                        className: "recurrence-timepicker-listbox",
                        style: {
                          overflowY: "auto",
                          overflowX: "hidden",
                        },
                      }}
                      freeform={true}
                      value={SafetyCheckRecurrenceEndTime}
                      onTimeChange={(e, data) => {
                        setSafetyCheckRecurrenceEndTime(
                          data?.selectedTimeText || "",
                        );
                      }}
                    />
                    </div>
                  </Field>
                </div>
              </DialogContent>
              <DialogActions>
                <DialogTrigger>
                  <Button
                    id="btnCancelUI"
                    appearance="secondary"
                    onClick={cancleRecurrenceOnClick}
                  >
                    {t("cancel")}
                  </Button>
                </DialogTrigger>
                {isRecurrence && (
                  <Button
                    id="btnSaveUI"
                    appearance="secondary"
                    onClick={() => SaveRecurrenceOnClick(true)}
                  >
                    {t("discard")}
                  </Button>
                )}
                <Button
                  id="btnSaveUI"
                  appearance="primary"
                  disabled={isRecurrenceInvalid}
                  onClick={() => SaveRecurrenceOnClick()}
                >
                  {t("save")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
      <div
        className="TabBorder"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          rowGap: "8px",
          columnGap: "8px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            minWidth: 0,
            rowGap: "6px",
          }}
        >
          {/* <div style={{width: "3.2rem",height: "3.2rem",backgroundColor:"rgb(91, 95, 199)"}}>
            <CalendarLtr24Regular></CalendarLtr24Regular>
          </div> */}
          {/* <> */}
          <Image
            alt="New Incident"
            src={Calendar}
            height={32}
            width={32}
            style={{ marginLeft: "15px" }}
          />
          {window.innerWidth > 1017 && (
            <Label
              style={{
                fontSize: "18px",
                marginLeft: "10px",
                fontWeight: "700",
              }}
            >
              <b>{t("newIncident")}</b>
            </Label>
            // </>
          )}
          <TabList
            style={{ alignItems: "center", flexWrap: "wrap", minWidth: 0 }}
            selectedValue={selectedTabValue}
            onTabSelect={onTabSelect}
            {...restoreFocusTargetAttribute}
          >
            <Tab
              value="tab1"
              style={{
                paddingTop: "20px",
                paddingBottom: "20px",
                display:
                  window.innerWidth < 768 && selectedTabValue != "tab1"
                    ? "none"
                    : "",
              }}
            >
              {t("safetyCheckLabel")}
            </Tab>
            <Tab
              value="tab2"
              style={{
                paddingTop: "20px",
                paddingBottom: "20px",
                display:
                  window.innerWidth < 768 && selectedTabValue != "tab2"
                    ? "none"
                    : "",
              }}
            >
              {t("safetyAlert")}
            </Tab>
            <Tab
              value="tab3"
              style={{
                paddingTop: "20px",
                paddingBottom: "20px",
                display:
                  window.innerWidth < 768 && selectedTabValue != "tab3"
                    ? "none"
                    : "",
              }}
            >
              {t("importantBulletin")}
            </Tab>
            <Tab
              value="tab4"
              style={{
                paddingTop: "20px",
                paddingBottom: "20px",
                display:
                  window.innerWidth < 1017 && selectedTabValue != "tab4"
                    ? "none"
                    : "",
              }}
            >
              {t("travelAdvisory")}
            </Tab>
            <Tab
              value="tab5"
              style={{
                paddingTop: "20px",
                paddingBottom: "20px",
                display:
                  window.innerWidth < 1017 && selectedTabValue != "tab5"
                    ? "none"
                    : "",
              }}
            >
              {t("stakeholderNotice")}
            </Tab>
          </TabList>
          {window.innerWidth < 1017 && (
            <Menu {...restoreFocusTargetAttribute}>
              <MenuTrigger disableButtonEnhancement>
                <MoreHorizontal24Regular />
              </MenuTrigger>

              <MenuPopover>
                <MenuList>
                  <MenuItem
                    style={{
                      display:
                        (window.innerWidth >= 768 &&
                          window.innerWidth < 1017) ||
                        selectedTabValue == "tab1"
                          ? "none"
                          : "",
                    }}
                    onClick={(e) => OnMenuTabClick(e, "tab1")}
                  >
                    {t("safetyCheck")}
                  </MenuItem>
                  <MenuItem
                    style={{
                      display:
                        (window.innerWidth >= 768 &&
                          window.innerWidth < 1017) ||
                        selectedTabValue == "tab2"
                          ? "none"
                          : "",
                    }}
                    onClick={(e) => OnMenuTabClick(e, "tab2")}
                  >
                    {t("safetyAlert")}
                  </MenuItem>
                  <MenuItem
                    style={{
                      display:
                        (window.innerWidth >= 768 &&
                          window.innerWidth < 1017) ||
                        selectedTabValue == "tab3"
                          ? "none"
                          : "",
                    }}
                    onClick={(e) => OnMenuTabClick(e, "tab3")}
                  >
                    {t("importantBulletin")}
                  </MenuItem>
                  <MenuItem
                    style={{
                      display: selectedTabValue == "tab4" ? "none" : "",
                    }}
                    onClick={(e) => OnMenuTabClick(e, "tab4")}
                  >
                    {t("travelAdvisory")}
                  </MenuItem>
                  <MenuItem
                    style={{
                      display: selectedTabValue == "tab5" ? "none" : "",
                    }}
                    onClick={(e) => OnMenuTabClick(e, "tab5")}
                  >
                    {t("stakeholderNotice")}
                  </MenuItem>
                </MenuList>
              </MenuPopover>
            </Menu>
          )}
        </div>
        {/* {incidentTitle != "" && ( */}
        <Menu positioning="below-end" {...restoreFocusTargetAttribute}>
          <MenuTrigger>
            {(triggerProps: MenuButtonProps) => (
              <SplitButton
                style={{ marginRight: "1%" }}
                menuButton={triggerProps}
                appearance="primary"
                primaryActionButton={{
                  onClick: (e) => OnNewIncContinueClick(e, 3),
                }}
              >
                {t("continue")}
              </SplitButton>
            )}
          </MenuTrigger>

          <MenuPopover>
            <MenuList>
              <MenuItem onClick={(e) => OnNewIncContinueClick(e, 1)}>
                {t("saveAsDraft")}
              </MenuItem>
              <MenuItem onClick={(e) => OnNewIncContinueClick(e, 2)}>
                {t("saveAsTemplate")}
              </MenuItem>
            </MenuList>
          </MenuPopover>
        </Menu>
        {/* )} */}
      </div>
      {!isTemplate && (
        <ul
          className="TabBorder2"
          style={{
            paddingLeft: "23px",
            paddingRight: "32px",
            listStyle: "none",
            display: "flex",
            justifyContent: "start",
            flexWrap: "wrap",
            minHeight: "40px",
          }}
        >
          {!isTemplate && templateList.length > 0 && (
            <li>
              <Menu
                open={templateMenuOpen}
                onOpenChange={(_, data) => setTemplateMenuOpen(data.open)}
              >
                <MenuTrigger disableButtonEnhancement>
                  <Tooltip
                    content={t("choosePredefinedTemplate")}
                    relationship="label"
                    positioning={{
                      position: "below",
                      align: "start",
                      pinned: true,
                    }}
                  >
                    <MenuButton
                      appearance="transparent"
                      style={{
                        fontWeight: "normal",
                        paddingTop: "10px",
                        paddingLeft: "5px",
                      }}
                    >
                      {t("selectTemplateColon")}{" "}
                      {TemplateName
                        ? TemplateName.length > 30
                          ? `${TemplateName.substring(0, 30)}...`
                          : TemplateName
                        : ""}
                    </MenuButton>
                  </Tooltip>
                </MenuTrigger>

                <MenuPopover
                  
                >
                  <MenuList
                    ref={templateMenuListRef}
                    style={{ minWidth: 285, overflowX: "hidden",padding:"5px" }}
                    checkedValues={selectedTemplatevalue}
                    onCheckedValueChange={(event, option) =>
                      fillTemplatesMenuButton(event, option)
                    }
                  >
                    {templateList.map((option, i) => (
                      <MenuItemRadio
                        key={`template-${i}-${option.incId}`}
                        name={option.incTemplate}
                        value={option.incId}
                        style={{ width: "100%", minHeight: 36 }}
                        onClick={() =>
                          fillTemplatesMenuButton(null, {
                            checkedItems: [String(option.incId)],
                          })
                        }
                      >
                        {option.incTemplate}
                      </MenuItemRadio>
                    ))}
                  </MenuList>
                </MenuPopover>
              </Menu>
            </li>
          )}
          {TemplateName != "None" && (
            <li>
              <button
                type="button"
                aria-label={t("delete") || "Delete"}
                disabled={isGlobalTemplate(selectTemplateId)}
                onClick={openDeleteTempAlert}
                style={{
                  background: "transparent",
                  border: 0,
                  padding: 0,
                  cursor: isGlobalTemplate(selectTemplateId)
                    ? "not-allowed"
                    : "pointer",
                  opacity: isGlobalTemplate(selectTemplateId) ? 0.4 : 1,
                  display: "inline-flex",
                  alignItems: "center",
                }}
              >
                <Delete24Regular
                  aria-hidden="true"
                  style={{ margin: "7px", width: 20, marginLeft: "-10px" }}
                />
              </button>
            </li>
          )}
          <li
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              paddingTop: "6px",
              paddingLeft: "8px",
            }}
          >
            <Switch
              checked={markAsDrill}
              onChange={(_, data) => handleMarkAsDrillChange(!!data.checked)}
            />
            <Label style={{ fontWeight: "normal", margin: 0 }}>
              {t("markAsDrill")}
            </Label>
          </li>
            <li>
              <Link
                onClick={() => setShowAIGenerateDialog(true)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  paddingTop: "10px",
                  paddingLeft: "8px",
                  cursor: "pointer",
                  fontSize: "14px",
                }}
                disabled={!isAIGenerateDisabled}
              >
                <Sparkle24Regular style={{ width: 20, color: "#6264A7" }} />
                {t("generateMessageWithAI")}
              </Link>
            </li>
          
        </ul>
      )}
      {audienceReady && (
      <div
        style={{
          marginBottom: "10px",
          backgroundColor: "#424242",
          marginTop: "10px",
          marginLeft: "5px",
          marginRight: "5px",
        }}
      >
        <Label
          style={{
            marginTop: "8px",
            paddingLeft: "22px",
            color: "white",
            fontSize: "12px",
            marginBottom: "8px",
          }}
        >
          {audienceCount} {audienceMessage}
          {deviceCount > 0
            ? ` ${deviceCountText("andOneDeviceWillBeAlerted", "andDevicesWillBeAlerted")}`
            : ""}
        </Label>
      </div>
      )}

      <div
        className="field"
        id="newIncidentForm"
        style={{
          paddingLeft: "14px",
          paddingRight: "14px",
          paddingBottom: "14px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <Field
          className="fLabel fldTitle"
          label={t("title")}
          orientation="horizontal"
          style={{ marginBottom: "0px", color: "red" }}
          required
        >
          {/* <div style={{ width: "calc(100% - 90px)", display: "inline-block" }}> */}
          <Input
            style={{ width: "calc(100% - 90px)", height: "34px" }}
            type="text"
            id="incTitle"
            value={incidentTitle}
            maxLength={200}
            onChange={(e, data) => incTitleChange(e, data)}
            onBlur={(e) => incTitleChange(e, e.target, true)}
            ref={inputRef}
            contentAfter={
              <Popover
                open={openEmoji}
                onOpenChange={handleOpenEmojiChange}
                positioning={{ position: "before" }}
              >
                <PopoverTrigger disableButtonEnhancement>
                  <Tooltip content={t("insertEmoji")} relationship="label">
                    <span style={{ display: "inline-flex" }}>
                      <Button
                        //onMouseDown={(e) => emojimouseover(e)}
                        // style={{ marginBottom: "5px" }}
                        style={{
                          // fontWeight: "normal",
                          // paddingLeft: "15px",
                          // paddingTop: "0px",
                          color: tokens.colorNeutralForeground2,
                        }}
                        appearance="transparent"
                        icon={<Emoji24Regular></Emoji24Regular>}
                      ></Button>
                    </span>
                  </Tooltip>
                </PopoverTrigger>

                <PopoverSurface
                  className="popoverEmoji"
                  style={{
                    position: "absolute",
                    top: "75px !important",
                    padding: "8px 5px 8px 5px",
                  }}
                >
                  <div
                    role="group"
                    aria-label={t("insertEmoji") || "Insert emoji"}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(6, 1fr)",
                      gap: 6,
                      padding: 4,
                    }}
                  >
                    {[
                      { label: "Bell", emoji: "🔔" },
                      { label: "Fire", emoji: "🔥" },
                      { label: "Thunderstorm", emoji: "⛈️" },
                      { label: "Warning", emoji: "⚠️" },
                      { label: "SOS", emoji: "🆘" },
                      { label: "No Entry", emoji: "⛔" },
                      { label: "Radioactive", emoji: "☢️" },
                      { label: "Biohazard", emoji: "☣️" },
                      { label: "Cyclone", emoji: "🌪️" },
                      { label: "Snow", emoji: "❄️" },
                      { label: "Stop", emoji: "🛑" },
                    ].map((item) => (
                      <Tooltip
                        key={item.label}
                        content={item.label}
                        relationship="label"
                      >
                        <button
                          type="button"
                          onClick={onselecticonclick}
                          aria-label={item.label}
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 6,
                            border: "1px solid rgba(0,0,0,0.08)",
                            background: tokens.colorNeutralBackground1,
                            cursor: "pointer",
                            fontSize: 20,
                            lineHeight: 1,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <span aria-hidden="true">{item.emoji}</span>
                        </button>
                      </Tooltip>
                    ))}
                  </div>
                </PopoverSurface>
              </Popover>
            }
          />
        </Field>
        {isDuplicateInc && (
          <Field
            id="redDv"
            className="fLabel fldAttach"
            label=""
            orientation="horizontal"
            style={{ marginBottom: "0px", color: "red" }}
          >
            <span className="redLabel">
              <b>{t("theIncidentWithTheSameNameAlreadyExists")}</b>
            </span>
          </Field>
        )}
        {isTitleReq && (
          <Field
            className="fLabel fldAttach"
            label=""
            orientation="horizontal"
            style={{ marginBottom: "0px", color: "red" }}
          >
            <span className="redLabel">
              <b>{t("titleIsRequired")}</b>
            </span>
          </Field>
        )}
        {incTypeId == 4 && (
          <Field
            className="fLabel lblLarge"
            label={t("travelUpdate")}
            orientation="horizontal"
            style={{ display: "flex" }}
          >
            <Textarea
              style={{ width: "calc(100% - 90px)" }}
              ref={incTravelUpdateInputRef}
              rows={4}
              maxLength={4000}
              onChange={(e) => txtTravelUpdateOnChange(e)}
              value={incidentTravelUpdate}
            />
          </Field>
        )}
        {incTypeId != 5 && (
          <Field
            className="fLabel fldGuidance"
            label={incTypeId == 1 ? t("message") : t("guidance")}
            orientation="horizontal"
            style={{ display: "block" }}
          >
            <Textarea
              style={{ width: "calc(100% - 90px)" }}
              ref={incGuidanceRef}
              rows={4}
              maxLength={4000}
              onChange={(e) => txtGuidanceOnChange(e)}
              value={incidentGuidance}
            />
          </Field>
        )}
        {incTypeId == 5 && (
          <Field
            className="fLabel"
            label={t("situation")}
            orientation="horizontal"
            style={{ display: "block" }}
          >
            <Textarea
              style={{ width: "calc(100% - 90px)" }}
              ref={incSituationRef}
              rows={4}
              maxLength={2000}
              onChange={(e) => txtSituationOnChange(e)}
              value={incidentSituation}
            />
          </Field>
        )}
        {(incTypeId == 3 || incTypeId == 5) && (
          <Field
            className="fLabel lblLarge"
            label={t("additionalInformation")}
            orientation="horizontal"
            style={{ display: "flex" }}
          >
            <Textarea
              style={{ width: "calc(100% - 90px)" }}
              ref={incAdditionalInfoRef}
              rows={4}
              maxLength={2000}
              onChange={(e) => txtAdditionalInfoOnChange(e)}
              value={incidentAdditionalInfo}
            />
          </Field>
        )}
        {incTypeId == 4 && (
          <Field
            className="fLabel lblLarge"
            label={t("contactInformation")}
            orientation="horizontal"
            style={{ display: "flex" }}
          >
            <Textarea
              style={{ width: "calc(100% - 90px)" }}
              ref={incContactInfoRef}
              rows={4}
              maxLength={2000}
              onChange={(e) => txtContactInfoOnChange(e)}
              value={incidentContactInfo}
            />
          </Field>
        )}
        {incTypeId >= 1 && incTypeId <= 5 && (
          <div
            className="fldTranslateMessage"
            style={{ marginBottom: "12px", paddingLeft: "90px" }}
          >
            <Checkbox
              checked={translateForRecipients}
              onChange={(_, data) =>
                setTranslateForRecipients(!!data.checked)
              }
              label={t("translateMessageForRecipients")}
            />
            {translateForRecipients && (
              <div style={{ marginTop: "8px", marginLeft: "7px" }}>
                {isTranslating ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "13px",
                      color: tokens.colorNeutralForeground2,
                    }}
                  >
                    <Spinner size="tiny" />
                    <span>{t("detectingLanguagesAndTranslating")}</span>
                  </div>
                ) : translationFieldGroups.length > 0 &&
                  translationLanguageCount > 0 ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "6px",
                      fontSize: "13px",
                      color: tokens.colorNeutralForeground2,
                    }}
                  >
                    <Info16Regular />
                    <span>
                      {t("translatedIntoXLanguages").replace(
                        "{count}",
                        String(translationLanguageCount),
                      )}
                    </span>
                    <Link onClick={() => setShowTranslationPreview(true)}>
                      {t("viewTranslations")}
                    </Link>
                  </div>
                ) : (
                  <div style={{ fontSize: "13px", color: tokens.colorNeutralForeground2 }}>
                    {t("noAdditionalLanguagesDetected")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        <Field
          className="fLabel fldRecipient"
          label={t("recipient")}
          orientation="horizontal"
          id="fieldRecipient"
        >
          <Input
            style={{
              width: "calc(100% - 90px)",
              minHeight: "34px",
              minWidth: "50%",
              cursor: "pointer",
            }}
            placeholder={t("everyone")}
            readOnly
            root={{ onClick: () => setShowRecipientPopup(true) }}
            onClick={() => setShowRecipientPopup(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setShowRecipientPopup(true);
              }
            }}
            aria-haspopup="dialog"
            value={selectedMembersText}
            {...restoreFocusTargetAttribute}
            contentAfter={
              <button
                type="button"
                aria-label={t("recipient")}
                onClick={() => setShowRecipientPopup(true)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  border: 0,
                  background: "transparent",
                  padding: 0,
                  margin: 0,
                  cursor: "pointer",
                  color: "inherit",
                }}
              >
                <ChevronDownFilled />
              </button>
            }
          ></Input>
        </Field>
        {ENABLE_DEVICE_INTEGRATIONS &&
          Number(incTypeId) === 2 &&
          !!devicePreview &&
          devicePreview.total > 0 && (
            <Checkbox
              id="new-incident-alert-devices"
              checked={alertDevices}
              onChange={(_, d) => setAlertDevices(!!d.checked)}
              label={`${t("alertDevicesLabel")} (${[
                devicePreview.speakers > 0
                  ? devicePreview.speakers === 1
                    ? t("oneSpeaker")
                    : t("speakersCount").replace("{count}", String(devicePreview.speakers))
                  : "",
                devicePreview.signage ? t("digitalSignageLower") : "",
              ]
                .filter(Boolean)
                .join(", ")})`}
              style={{ marginTop: "8px", marginLeft: "-8px" }}
            />
          )}

        {(showDrpMemberResponse ||
          (incTypeId == 1 && userTeamInfo && userTeamInfo.length > 1)) && (
          <Label
            weight="semibold"
            style={{ marginBottom: "10px", marginTop: "10px" }}
          >
            {t("whereShouldTheIncidentResponsesBeSent")}
          </Label>
        )}
        <ul id="ulResponsesSendTo">
          {showDrpMemberResponse && (
            <li>
              <Field
                label={t("users")}
                orientation="horizontal"
                className="fLabel"
              >
                <Input
                  readOnly
                  style={{
                    width: "calc(100% - 90px)",
                    minHeight: "34px",
                    minWidth: "50%",
                    cursor: "pointer",
                  }}
                  placeholder={t("selectUsers")}
                  root={{
                    onClick: () => setShowResponseRecipientsPopup(true),
                  }}
                  onClick={() => setShowResponseRecipientsPopup(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setShowResponseRecipientsPopup(true);
                    }
                  }}
                  aria-haspopup="dialog"
                  value={(() => {
                    const n = DefaultUserNameDropdown.filter(
                      (id) => id !== "select-all",
                    ).length;
                    if (n === 0) return "";
                    if (n === 1) return `1 ${t("userSelected")}`;
                    return `${n} ${t("usersSelected")}`;
                  })()}
                  {...restoreFocusTargetAttribute}
                  contentAfter={
                    <button
                      type="button"
                      aria-label={t("users")}
                      onClick={() => setShowResponseRecipientsPopup(true)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: 0,
                        background: "transparent",
                        padding: 0,
                        margin: 0,
                        cursor: "pointer",
                        color: "inherit",
                      }}
                    >
                      <ChevronDownFilled />
                    </button>
                  }
                />
              </Field>
            </li>
          )}
          {incTypeId == 1 && userTeamInfo && userTeamInfo.length > 1 && (
            <li>
              <Field
                label={t("teams")}
                orientation="horizontal"
                className="fLabel"
              >
                <Dropdown
                  positioning="below"
                  multiselect={true}
                  placeholder={t("selectTeams")}
                  selectedOptions={responseSelectedTeamData}
                  onOptionSelect={onselectTeams}
                  {...restoreFocusTargetAttribute}
                  style={{ minWidth: "50%" }}
                  aria-label={t("selectTeams")}
                >
                  <Option value="select-all">{t("selectAll")}</Option>
                  {userTeamInfo.filter(hasValidTeamName).map((option, i) => (
                    <Option key={i} value={option.channelId}>
                      {option.channelName}
                    </Option>
                  ))}
                </Dropdown>
              </Field>
            </li>
          )}
        </ul>

        {incTypeId == 1 && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginLeft: "100px",
            }}
            className="incActionLinks"
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
                marginLeft: "-15px",
              }}
            >
              <Tooltip content={t("makeRecurringTooltip")} relationship="label">
                <Button
                  {...restoreFocusTargetAttribute}
                  style={{
                    textAlign: "start",
                    alignItems: "start",
                    textDecoration: "underline",
                    color: tokens.colorBrandForegroundLink,
                    fontWeight: "normal",
                    fontSize: "14px",
                  }}
                  appearance="subtle"
                  icon={<ArrowRepeatAllFilled style={{ width: 20 }} />}
                  onClick={() => setIsRecurringInc(true)}
                >
                  {isRecurrence ? recurrenceText : t("makeRecurring")}
                </Button>
              </Tooltip>
              <Tooltip content={t("followUpTooltip")} relationship="label">
                <Button
                  style={{
                    textAlign: "start",
                    alignItems: "start",
                    textDecoration: "underline",
                    color: tokens.colorBrandForegroundLink,
                    fontWeight: "normal",
                    fontSize: "14px",
                  }}
                  {...restoreFocusTargetAttribute}
                  icon={<AlertRegular style={{ width: 20 }} />}
                  appearance="subtle"
                  onClick={onSendFollowupClick}
                >
                  {SendRemindersCountvalue > 0 && SendRemindersTimevalue > 0
                    ? RepeateveryxxMinDropdownDefaultText
                    : t("followUp")}
                </Button>
              </Tooltip>
              <Tooltip content={t("attachmentsTooltip")} relationship="label">
                <Button
                  {...restoreFocusTargetAttribute}
                  style={{
                    // fontWeight: "normal",
                    // paddingTop: "0px",
                    textDecoration: "underline",
                    color: tokens.colorBrandForegroundLink,
                    fontWeight: "normal",
                    fontSize: "14px",
                  }}
                  appearance="subtle"
                  icon={<Attach24Regular style={{ width: 20 }} />}
                  onClick={openfilecontrolonclick}
                  disabled={global.FileSize >= 5 || isUploadingAttachment}
                >
                  {isUploadingAttachment ? (
                    <>
                      <Spinner size="tiny" style={{ marginRight: 6 }} />
                      {t("attachments")}
                    </>
                  ) : (
                    t("attachments")
                  )}
                </Button>
              </Tooltip>

              <Tooltip
                content={t("manageResponsesTooltip")}
                relationship="label"
              >
                <Button
                  style={{
                    textDecoration: "underline",
                    color: tokens.colorBrandForegroundLink,
                    fontWeight: "normal",
                    fontSize: "14px",
                  }}
                  {...restoreFocusTargetAttribute}
                  appearance="subtle"
                  icon={<Add24Regular style={{ width: 20 }} />}
                  onClick={() => setShowResponseOptionsDialog(true)}
                >
                  {t("manageResponses")}
                </Button>
              </Tooltip>

              <input
                style={{ display: "none" }}
                type="file"
                multiple={false}
                accept={getAcceptAttribute()}
                ref={openfilecontrolref}
                onChange={(e) => filecontrolchange(e)}
              />
            </div>
            <IncidentAttachmentSection
              files={displayfile || []}
              isDragOver={isDragOver}
              isUploading={isUploadingAttachment}
              uploadingFile={uploadingFileInfo}
              disabled={global.FileSize >= 5 || isUploadingAttachment}
              onBrowseClick={openfilecontrolonclick}
              onDragEnter={handleAttachmentDragEnter}
              onDragLeave={handleAttachmentDragLeave}
              onDragOver={handleAttachmentDragOver}
              onDrop={handleAttachmentDrop}
              onRemoveFile={removeFile}
              onViewFile={(file) =>
                window.open(file.blobdata, "_blank", "noopener,noreferrer")
              }
              showSizeError={IsImg25MB}
              showTypeError={OnlyImageUpload}
              showUploadError={attachmentUploadFailed}
              showLimitError={global.FileSize >= 5}
            />
          </div>
        )}

        {/* Types 2-5: only Manage Responses */}
        {(incTypeId == 2 ||
          incTypeId == 3 ||
          incTypeId == 4 ||
          incTypeId == 5) && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginLeft: "100px",
            }}
            className="incActionLinks"
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                flexWrap: "wrap",
                marginLeft: "-15px",
                marginTop: "10px",
              }}
            >
              <Tooltip
                content={t("manageResponsesTooltip")}
                relationship="label"
              >
                <Button
                  style={{
                    textDecoration: "underline",
                    color: tokens.colorBrandForegroundLink,
                    fontWeight: "normal",
                    fontSize: "14px",
                  }}
                  {...restoreFocusTargetAttribute}
                  appearance="subtle"
                  icon={<Add24Regular style={{ width: 20 }} />}
                  onClick={() => setShowResponseOptionsDialog(true)}
                >
                  {t("manageResponses")}
                </Button>
              </Tooltip>
            </div>
          </div>
        )}
      </div>

      {showIncTemplatePopUp && (
        <Dialog
          open={showIncTemplatePopUp}
          onOpenChange={(event, data) => setShowIncTemplatePopUp(data.open)}
        >
          <DialogSurface>
            <DialogBody id="dialBodySaveAsTemplate">
              <DialogTitle>{t("saveAsTemplate")}</DialogTitle>
              <DialogContent>
                <div className="field">
                  <Field
                    className="fLabel"
                    style={{
                      color: tokens.colorNeutralForeground2,
                      fontWeight: "600",
                      fontSize: "14px",
                      display: "block",
                    }}
                    required
                    label={t("templateName")}
                    orientation="horizontal"
                  >
                    <Input
                      style={{
                        height: "34px",
                        width: "100%",
                        backgroundColor: tokens.colorNeutralBackground3,
                      }}
                      type="text"
                      id="incTemplate"
                      defaultValue={TitalNameValue}
                      onChange={() => setTitalNameValue(incidentTitle)}
                      ref={incTemplateInputRef}
                      maxLength={200}
                    />
                  </Field>
                </div>
              </DialogContent>
              <DialogActions>
                <DialogTrigger>
                  <Button
                    id="btnCancelUI"
                    appearance="secondary"
                    onClick={OnNewIncSaveAsTemplateCancelClick}
                  >
                    {t("cancel")}
                  </Button>
                </DialogTrigger>
                <Button
                  id="btnSaveUI"
                  disabled={TempSaveConfirmBtn}
                  appearance="primary"
                  onClick={OnNewIncSaveAsTemplateClick}
                >
                  {t("save")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
      {showIncConfirmPopUp && (
        <Dialog
          modalType="modal"
          open={showIncConfirmPopUp}
          onOpenChange={(event, data) => setShowIncConfirmPopUp(data.open)}
        >
          <DialogSurface id="previewDialogSurface" style={{ maxWidth: "65vw" }}>
            <DialogBody>
              <DialogTitle>{t("preview")}</DialogTitle>
              <DialogContent>
                <Card>
                  <CardHeader
                    style={{
                      borderBottom: "1px",
                      borderBottomColor: "rgb(211, 211, 211)",
                      borderBottomStyle: "solid",
                      marginBottom: "0px",
                    }}
                    header={<h4>{t("hello")}</h4>}
                  />

                  <CardPreview
                    style={{ marginLeft: "0px", marginRight: "0px" }}
                  >
                    {typeof incPreviewSafetyCheckMessageText.current ===
                    "string" ? (
                      <div
                        id="lblSafetyCheckMessageText"
                        tabIndex={-1}
                        role="region"
                        aria-label={t("message") || "Message"}
                        style={{ display: "block", marginBottom: "12px" }}
                        dangerouslySetInnerHTML={{
                          __html: incPreviewSafetyCheckMessageText.current,
                        }}
                      />
                    ) : (
                      <label
                        id="lblSafetyCheckMessageText"
                        tabIndex={-1}
                        role="region"
                        aria-label={t("message") || "Message"}
                        style={{ display: "block", marginBottom: "12px" }}
                      >
                        {incPreviewSafetyCheckMessageText.current}
                      </label>
                    )}
                    {incTypeId == 4 && incPreviewTravelUpdateText.current && (
                      <>
                        <label>
                          <b>{t("travelUpdateColon")}</b>
                        </label>

                        <div
                          id="lblTravelUpdateText"
                          style={{ marginBottom: "12px" }}
                        >
                          {incPreviewTravelUpdateText.current}
                        </div>
                      </>
                    )}
                    {incTypeId != 5 &&
                      incTypeId != 1 &&
                      incPreviewGuidanceText?.current && (
                        <div
                          style={{
                            display:
                              props.incType == "Safety Check"
                                ? "none"
                                : "block",
                          }}
                        >
                          <label>
                            <b>{t("guidanceColon")}</b>
                          </label>

                          <div
                            id="lblGuidanceText"
                            style={{ marginBottom: "12px" }}
                            dangerouslySetInnerHTML={{
                              __html: incPreviewGuidanceText.current.replaceAll(
                                "\\n",
                                "<br/>",
                              ),
                            }}
                          ></div>
                        </div>
                      )}
                    {incTypeId == 5 && incPreviewSituationText.current && (
                      <>
                        <label>
                          <b>{t("situationColon")}</b>
                        </label>

                        <div
                          id="lblSituationText"
                          style={{ marginBottom: "12px" }}
                          dangerouslySetInnerHTML={{
                            __html: incPreviewSituationText.current.replaceAll(
                              "\\n",
                              "<br/>",
                            ),
                          }}
                        ></div>
                      </>
                    )}
                    {(incTypeId == 3 || incTypeId == 5) &&
                      incPreviewAdditionalInfoText.current && (
                        <>
                          <label>
                            <b>{t("additionalInformationColon")}</b>
                          </label>

                          <div
                            id="lblAdditionalInfoText"
                            style={{ marginBottom: "12px" }}
                            dangerouslySetInnerHTML={{
                              __html:
                                incPreviewAdditionalInfoText.current.replaceAll(
                                  "\\n",
                                  "<br/>",
                                ),
                            }}
                          ></div>
                        </>
                      )}
                    {incTypeId == 4 && incPreviewContactInfoText.current && (
                      <>
                        <label>
                          <b>{t("contactInformationColon")}</b>
                        </label>

                        <div
                          id="lblContactInfoText"
                          style={{ marginBottom: "12px" }}
                          dangerouslySetInnerHTML={{
                            __html:
                              incPreviewContactInfoText.current.replaceAll(
                                "\\n",
                                "<br/>",
                              ),
                          }}
                        ></div>
                      </>
                    )}
                    {/* <Label>
                      This is a safety check from{" "}
                      <b>{props?.botUserInfo?.user_name + " "}</b>
                      {DefaultUserName.replace(
                        props?.botUserInfo?.user_name,
                        ""
                      ).indexOf(",") > -1
                        ? " on behalf of "
                        : ""}{" "}
                      <b>
                        {DefaultUserName.replace(
                          props?.botUserInfo?.user_name,
                          ""
                        ).indexOf(",") > -1
                          ? DefaultUserName.replace(
                              props?.botUserInfo?.user_name + ", ",
                              ""
                            )
                          : ""}
                      </b>
                      . We think you may be affected by
                      <b>{" " + incidentTitle}</b>. Mark yourself as safe, or
                      ask for assistance.
                    </Label> */}
                  </CardPreview>
                  {(incTypeId == 1 ||
                    incTypeId == 2 ||
                    incTypeId == 3 ||
                    incTypeId == 4 ||
                    incTypeId == 5) && (
                    <CardFooter style={{ flexWrap: "wrap" }}>
                      {responseOptionValue.toLowerCase() == "dropdown" ? (
                        <div
                          style={{ display: "flex", flexDirection: "column" }}
                        >
                          <Dropdown
                            positioning="above"
                            placeholder={t("selectResponse")}
                            style={{ minWidth: "50%" }}
                          >
                            {responseOptions.map((option, i) => {
                              return (
                                option.option != "" && (
                                  <Option key={i} value={option.option}>
                                    {option.option}
                                  </Option>
                                )
                              );
                            })}
                          </Dropdown>
                          <br />
                          <Button
                            style={{
                              borderColor: "#5b5fc7",
                              color: "#5b5fc7",
                              width: "50%",
                            }}
                          >
                            {t("confirm")}
                          </Button>
                        </div>
                      ) : (
                        responseOptions.map((option) => {
                          return (
                            option.option != "" && (
                              <Button
                                style={{
                                  borderColor: "#5b5fc7",
                                  color: "#5b5fc7",
                                }}
                              >
                                {option.option}
                              </Button>
                            )
                          );
                        })
                      )}
                      {/* <Button
                        style={{ borderColor: "#5b5fc7", color: "#5b5fc7" }}
                      >
                        I am safe
                      </Button>
                      <Button
                        style={{ borderColor: "#5b5fc7", color: "#5b5fc7" }}
                      >
                        I need assistance
                      </Button> */}
                    </CardFooter>
                  )}
                </Card>
                <Label style={{ marginTop: "10px" }}>
                  {" "}
                  <b>
                    {(() => {
                      const q = t("doYouWantToSendThisMessageToAllSelectedUsers")
                        .replace("{messageType}", getMessageType())
                        .replace(
                          "{count}",
                          incDataObj.current.drpSelectedIncidentMembers,
                        );
                      if (!deviceCount) return q;
                      const extra = deviceCountText("andAlertOneDevice", "andAlertDevices");
                      return q.endsWith("?") ? `${q.slice(0, -1)} ${extra}?` : `${q} ${extra}`;
                    })()}
                  </b>
                </Label>
              </DialogContent>
              <DialogActions>
                <DialogTrigger disableButtonEnhancement>
                  <Button appearance="secondary" disabled={isSending}>
                    {t("cancel")}
                  </Button>
                </DialogTrigger>
                <Button
                  disabled={PreviewConfirmBtn || isSending}
                  appearance="primary"
                  aria-busy={isSending}
                  icon={isSending ? <Spinner size="tiny" /> : undefined}
                  style={{ minWidth: 96 }}
                  onClick={onNewIncConfirmClick}
                >
                  {isSending ? t("sendingEllipsis") : t("send")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}

      {DeleteTemplateDialog && (
        <Dialog
          open={DeleteTemplateDialog}
          onOpenChange={(event, data) => setDeleteTemplateDialog(data.open)}
        >
          <DialogSurface>
            <DialogBody>
              <DialogTitle>{t("deleteTemplate")}</DialogTitle>
              <DialogContent>
                <Label>
                  {t("areYouSureYouWantToPermanentlyDelete").replace(
                    "{templateName}",
                    TemplateName,
                  )}
                </Label>
              </DialogContent>
              <DialogActions id="DvDialogContent">
                <DialogTrigger>
                  <Button
                    appearance="secondary"
                    onClick={onclickCancelTempPopUp}
                  >
                    {t("cancel")}
                  </Button>
                </DialogTrigger>
                <Button
                  appearance="primary"
                  disabled={TempDeleteConfirmBtn}
                  onClick={DeleteTemplateOnClick}
                >
                  {t("deleteTemplateButton")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
      {RepeatEveryXXMin && (
        <Dialog
          open={RepeatEveryXXMin}
          onOpenChange={(event, data) => setRepeatEveryXXMin(data.open)}
        >
          <DialogSurface
            id="dvFollowUpSurface"
            style={{ maxWidth: "25w", minWidth: "460px" }}
          >
            <DialogBody>
              <DialogTitle
                style={{
                  position: "relative",
                  paddingRight: 40,
                }}
              >
                {t("followUp")}
                <button
                  type="button"
                  className="dialog-close-x"
                  aria-label={t("close") || "Close"}
                  onClick={cancleEveryRepeatOnClick}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 32,
                    height: 32,
                    border: 0,
                    background: "transparent",
                    cursor: "pointer",
                    fontSize: 20,
                    lineHeight: 1,
                    color: tokens.colorNeutralForeground1,
                  }}
                >
                  ×
                </button>
              </DialogTitle>
              <DialogContent
                id="dvFollowUpContent"
                style={{ marginLeft: "30%" }}
              >
                <div className="field">
                  <Field
                    className="fLabel_Reminders"
                    label={t("sendFollowUpMessages")}
                    orientation="horizontal"
                  >
                    <Input
                      aria-label={`${t("sendFollowUpMessages")} ${t("followUpMessages")}`}
                      className="Inputsize"
                      style={{
                        backgroundColor: tokens.colorNeutralBackground3,
                        display: "inline-block",
                        minWidth: "40px",
                        width: "4%",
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
                      }}
                      type="number"
                      maxLength={2}
                      min={0}
                      max={3}
                      value={SendRemindersCountvalue}
                      onChange={(e) => SendRemindersCountOnChange(e)}
                    ></Input>{" "}
                    <span id="followUpMessagesSuffix">{t("followUpMessages")}</span>
                  </Field>
                  <Field
                    className="fLabel_Reminders"
                    label={t("every")}
                    orientation="horizontal"
                  >
                    {Number(SendRemindersTimevalue) >= 5 ||
                    SendRemindersTimevalue === "" ||
                    SendRemindersTimevalue === "0" ? (
                      <span style={{ display: "inline-block" }}>
                        <Input
                          aria-label={`${t("every")} ${t("minutes")}`}
                          className="Inputsize"
                          style={{
                            backgroundColor: tokens.colorNeutralBackground3,
                            display: "inline-block",
                            minWidth: "40px",
                            width: "4%",
                            fontSize: "1rem",
                            lineHeight: "1.5",
                            borderColor: isFollowUpTimerBlank
                              ? "red"
                              : "rgb(206, 212, 218)",
                            paddingTop: "0px",
                            paddingRight: "0px",
                            paddingBottom: "0px",
                            color: "#212529",
                            backgroundClip: "padding-box",
                            border: "1px solid " + tokens.colorNeutralStroke1,
                          }}
                          type="number"
                          maxLength={2}
                          value={SendRemindersTimevalue}
                          onChange={(e) => SendRemindersTimeOnChange(e)}
                          onBlur={() => SendRemindersTimeOnBlur()}
                        ></Input>
                      </span>
                    ) : (
                      <Tooltip
                        content={t("valueMustBeAtLeast5")}
                        positioning="after"
                        relationship="label"
                      >
                        <span style={{ display: "inline-block" }}>
                          <Input
                            aria-label={`${t("every")} ${t("minutes")}`}
                            className="Inputsize"
                            style={{
                              backgroundColor: tokens.colorNeutralBackground3,
                              display: "inline-block",
                              minWidth: "40px",
                              width: "4%",
                              fontSize: "1rem",
                              lineHeight: "1.5",
                              borderColor: isFollowUpTimerBlank
                                ? "red"
                                : "rgb(206, 212, 218)",
                              paddingTop: "0px",
                              paddingRight: "0px",
                              paddingBottom: "0px",
                              color: "#212529",
                              backgroundClip: "padding-box",
                              border: "1px solid " + tokens.colorNeutralStroke1,
                            }}
                            type="number"
                            maxLength={2}
                            title=""
                            min={5}
                            value={SendRemindersTimevalue}
                            onChange={(e) => SendRemindersTimeOnChange(e)}
                            onBlur={() => SendRemindersTimeOnBlur()}
                          ></Input>
                        </span>
                      </Tooltip>
                    )}{" "}
                    <span id="followUpMinutesSuffix">{t("minutes")}</span>
                  </Field>
                  <Field
                    className="fLabel_Reminders"
                    label={t("ifUserDoesNotRespond")}
                    orientation="horizontal"
                  ></Field>
                </div>
              </DialogContent>
              <DialogActions id="dvButtons">
                <DialogTrigger disableButtonEnhancement>
                  <Button
                    id="btnClose"
                    appearance="secondary"
                    onClick={cancleEveryRepeatOnClick}
                  >
                    {t("close")}
                  </Button>
                </DialogTrigger>
                <Button
                  id="btnSave"
                  appearance="primary"
                  onClick={SaveEveryRepeatOnClick}
                >
                  {t("save")}
                </Button>
              </DialogActions>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}
      <Notification
        notificationText={notificationText}
        showNotification={showNotification}
        hideNotificationFn={hideNotificationFn}
      ></Notification>
      <ErrorDialogComponent />
      <TranslationPreviewModal
        open={showTranslationPreview}
        onOpenChange={setShowTranslationPreview}
        fieldGroups={translationFieldGroups}
        languageCount={translationLanguageCount}
      />
      {showRecipientPopup && (
        <RecipientSelectorPopup
          currTeamInfo={currentTeamInfo}
          openPopup={showRecipientPopup}
          onClose={() => setShowRecipientPopup(false)}
          onSave={applyFilteredData}
          onFilterSaved={() => {
            setNotificationText(t("filterSavedSuccessfully"));
            setShowNotification(true);
          }}
          teams={(userTeamInfo || [])
            .filter(hasValidTeamName)
            .map((tm: any) => ({ teamId: tm.teamId, name: getTeamDisplayName(tm) }))}
          user={incMembers}
          countries={countryList}
          cities={cityList}
          departments={departments}
          selectedUsers={selectedMembersvalue}
          userid={props.botUserInfo.user_id}
          userAadObjId={props.userId}
          locationSource={locationSource}
        />
      )}
      {showResponseRecipientsPopup && (
        <RecipientSelectorPopup
          currTeamInfo={currentTeamInfo}
          openPopup={showResponseRecipientsPopup}
          onClose={() => setShowResponseRecipientsPopup(false)}
          onSave={applyResponseRecipients}
          onFilterSaved={() => {
            setNotificationText(t("filterSavedSuccessfully"));
            setShowNotification(true);
          }}
          teams={(userTeamInfo || [])
            .filter(hasValidTeamName)
            .map((tm: any) => ({ teamId: tm.teamId, name: getTeamDisplayName(tm) }))}
          user={incMembers}
          countries={countryList}
          cities={cityList}
          departments={departments}
          selectedUsers={normalizedResponseSelectedUsers}
          userid={props.botUserInfo.user_id}
          userAadObjId={props.userId}
          dialogTitle={t("selectUsers")}
          locationSource={locationSource}
        />
      )}
      {/* You can display selectedRecipients somewhere */}
      {showResponseOptionsDialog && (
        <Dialog
          open={showResponseOptionsDialog}
          modalType="non-modal"
          onOpenChange={(_, data) => {
            // Prevent closing via escape or overlay; use footer buttons instead
            setShowResponseOptionsDialog(data.open);
          }}
        >
          <DialogSurface
            style={{ maxWidth: "95vw", minWidth: "350px", width: "40%" }}
          >
            <DialogBody id="dvCustomResponseBody">
              <DialogTitle
                style={{
                  position: "relative",
                  paddingRight: 40,
                }}
              >
                {t("manageResponses")}
                <button
                  type="button"
                  className="dialog-close-x"
                  aria-label={t("close") || "Close"}
                  onClick={() => setShowResponseOptionsDialog(false)}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    width: 32,
                    height: 32,
                    border: 0,
                    background: "transparent",
                    cursor: "pointer",
                    fontSize: 20,
                    lineHeight: 1,
                    color: tokens.colorNeutralForeground1,
                  }}
                >
                  ×
                </button>
              </DialogTitle>
              <DialogContent>
                <ResponseOptionsConfig
                  initialOptions={responseOptions}
                  initialDisplayType={responseOptionValue}
                  onSave={(opts, displayType) => {
                    setResponseOptions(opts);
                    setResponseOptionValue(displayType);
                    setShowResponseOptionsDialog(false);
                  }}
                  onClose={() => setShowResponseOptionsDialog(false)}
                />
              </DialogContent>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      )}

      {/* Generate message with AI dialog */}
        {/* Generate message with AI dialog */}
      <Dialog
        open={showAIGenerateDialog}
        onOpenChange={(_, data) => {
          if (!data.open) handleAIClose();
        }}
      >
        <DialogSurface
          style={{
            width: "min(950px, calc(100vw - 32px))",
            maxWidth: "min(950px, calc(100vw - 32px))",
            minWidth: 0,
            boxSizing: "border-box",
          }}
        >
          <DialogBody>
            <DialogTitle
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                paddingRight: "36px",
                borderBottom: "1px solid #ccc",
                paddingBottom: "19px",
              }}
            >
              <Sparkle24Regular
                style={{ fontSize: "20px", color: "#6264A7" }}
              />
              {t("generateMessageWithAI")}
            </DialogTitle>
            <Button
              appearance="subtle"
              icon={<Dismiss20Regular />}
              aria-label={t("close")}
              style={{
                position: "absolute",
                top: "12px",
                right: "12px",
              }}
              onClick={handleAIClose}
            />
            <DialogContent style={{ paddingTop: "8px" }}>
              {!aiResult ? (
                <>
                  <div
                    style={{
                      padding: "10px 12px",
                      marginBottom: "12px",
                      backgroundColor: tokens.colorNeutralBackground3,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      borderRadius: "4px",
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "8px",
                    }}
                  >
                    <Info16Regular
                      style={{
                        flexShrink: 0,
                        marginTop: "2px",
                        color: "#0078D4",
                      }}
                    />
                    <span style={{ fontSize: "14px" }}>
                      {t("describeSituationForAI")}
                    </span>
                  </div>
                  <Textarea
                    className="newtest"
                    placeholder={t("generatePlaceholder")}
                    value={aiDescription}
                    onChange={(_, data) => setAIDescription(data.value)}
                    style={{
                      width: "100%",
                      minHeight: "80px",
                      marginBottom: "16px",
                      backgroundColor: tokens.colorNeutralBackground1,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      borderRadius: "4px",
                    }}
                    disabled={aiLoading}
                  />
                  {aiError && (
                    <div
                      style={{
                        color: "#c00",
                        fontSize: "13px",
                        marginBottom: "12px",
                        marginTop: -9,
                      }}
                    >
                      {aiError}
                    </div>
                  )}
                </>
              ) : (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "16px",
                  }}
                >
                  {(
                    [
                      "title",
                      "message",
                      "situation_message",
                      "guidance",
                      "travelUpdate",
                      "contactInfo",
                      "situation",
                      "additionalInfo",
                    ] as const
                  ).map((key) => {
                    const value =
                      aiResult[key as keyof GenerateIncidentContentResult];
                    if (value == null || value === "") return null;
                    const label = fieldLabelKey[key] || key;
                    return (
                      <div key={key}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: "4px",
                          }}
                        >
                          <Label
                            style={{
                              fontWeight: 600,
                              color: "#626466",
                              fontSize: 14,
                            }}
                          >
                            {label}
                          </Label>
                          <div style={{ display: "flex", gap: "8px" }}>
                            <Button
                              size="small"
                              appearance="subtle"
                              icon={<Copy24Regular style={{ fontSize: 14 }} />}
                              style={{ fontSize: 14 }}
                              onClick={() => {
                                navigator.clipboard?.writeText(value);
                              }}
                            >
                              {t("copy")}
                            </Button>
                            <Button
                              size="small"
                              appearance="subtle"
                              icon={
                                <Checkmark24Regular
                                  style={{ fontSize: 14, color: "#6264A7" }}
                                />
                              }
                              style={{ fontSize: 14, color: "#6264A7" }}
                              onClick={() => handleAIInsertField(key, value)}
                            >
                              {t("insert")}
                            </Button>
                          </div>
                        </div>
                        <div
                          style={{
                            width: "100%",
                            minHeight: label == "title" ? "34px" : "60px",
                            fontSize: "13px",
                            backgroundColor: tokens.colorNeutralBackground3,
                            border: "1px solid " + tokens.colorNeutralStroke1,
                            borderRadius: "4px",
                            marginBottom: "25px",
                            padding: "8px 12px",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                          }}
                        >
                          {value}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  justifyContent: aiResult ? "space-between" : "flex-end",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  width: "100%",
                  marginTop: 12,
                }}
              >
                {!aiResult ? (
                  <>
                    <Button onClick={handleAIClose}>{t("cancel")}</Button>
                    <Button
                      appearance="primary"
                      onClick={handleAIGenerate}
                      style={{
                        border:
                          aiLoading || !aiDescription.trim()
                            ? "1px solid #ccc"
                            : "none",
                      }}
                      disabled={aiLoading || !aiDescription.trim()}
                    >
                      {aiLoading ? (
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <Spinner size="tiny" />
                          {t("generate")}
                        </span>
                      ) : (
                        t("generate")
                      )}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button onClick={handleAIClose} style={{ padding: 8 }}>
                      {t("cancel")}
                    </Button>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "flex-end",
                        gap: 8,
                        marginLeft: "auto",
                      }}
                    >
                      <Button
                        appearance="secondary"
                        onClick={handleAIRegenerate}
                        disabled={aiLoading}
                        style={{ padding: "8px" }}
                      >
                        {t("regenerate")}
                      </Button>
                      <Button
                        appearance="primary"
                        onClick={handleAIInsertAll}
                        style={{ padding: "8px" }}
                      >
                        {t("insertAll")}
                      </Button>
                    </div>
                  </>
                )}
              </div>
              <p
                style={{
                  fontSize: "14px",
                  color: "#6b7280",
                  textAlign: "center",
                  marginTop: "29px",
                  marginBottom: 0,
                  whiteSpace: "normal",
                  overflowWrap: "anywhere",
                }}
              >
                {t("aiDisclaimer")}
                <br></br>
                Report inappropriate AI content:{" "}
                <a href="mailto:help@safetycheck.in">help@safetycheck.in</a>
              </p>
            </DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </FluentProvider>
  );
};

export default CreateIncidentUi;
