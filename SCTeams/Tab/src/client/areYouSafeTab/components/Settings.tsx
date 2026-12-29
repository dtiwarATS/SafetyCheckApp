import React, {
  useEffect,
  useLayoutEffect,
  useState,
  useContext,
  useCallback,
  useRef,
  useMemo,
} from "react";
import {
  Form,
  Modal,
  Placeholder,
  Col,
  InputGroup,
  OverlayTrigger,
} from "react-bootstrap";
import * as Icon from "react-bootstrap-icons";
import * as type from "../type.tsx";
import {
  getUserTeamInfo,
  getTeamMembersByTeamId,
  saveUserSetting,
  getNAReapSelectedTeams,
  getenablecheck,
  getSendSMSDetails,
  setSendSMS,
  setSendEmail,
  setSendWhatsapp,
  getEmergencyContacts,
  saveFilterChecked,
  getFilterData,
  setavailableforapp,
  setSuperAdmin,
  SavesmsInfoDisplay,
  getUserPermission,
  setLanguagePreference,
  getAllLanguages,
  findLanguageOptionById,
  extractUserLanguageId,
  compareLanguageOptions,
  markLanguageSavePending,
  USER_CULTURE_CODE_STORAGE_KEY,
  USER_LANGUAGE_ID_STORAGE_KEY,
  type LanguageOption,
  saveManageColumns,
  setfields,
  getSubscription,
  getAuditTrail,
  getLocationConfigCountries,
  getLocationConfigCities,
  getManualLocations,
  saveManualLocations,
  deleteManualLocation,
  type LocationConfigCity,
  exportUserPhones,
  importUserPhonesInBatches,
  type PhoneImportRow,
  type PhoneImportSummary,
  getUserConsentStats,
  sendUserConsentRequest,
} from "../service/botService";
import ConsentStatusDialog from "./ConsentStatusDialog";
import { SendingDots } from "./SendingIndicator";
import Notification from "./Notification";
import { processError } from "../service/botService";
import { DashboardContext } from "../DashboardNew";
import { useAppContext, useUserPermissions } from "../context/AppContext";
import {
  ArrowUpRight20Regular,
  Add20Regular,
  Dismiss24Regular,
  ChevronDown16Regular,
  Info16Regular,
  Settings24Regular,
  SettingsRegular,
  Shield24Regular,
  Alert24Regular,
  Warning24Regular,
  CheckmarkCircle20Regular,
  ShieldPerson20Regular,
  LockClosed12Regular,
  PlugDisconnected24Regular,
  Connected24Regular,
  Location24Regular,
  Call24Regular,
  ArrowDownload24Regular,
  ArrowUpload24Regular,
  DocumentTable24Regular,
  PeopleSettings20Regular,
  PhoneDesktop24Regular,
  Eye24Regular,
  EyeOff24Regular,
  Speaker224Regular,
  SlideText24Regular,
} from "@fluentui/react-icons";
import { tabConfig } from "../tabConfig";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import Office365MappingTable from "./Office365MappingTable";
import RecipientSelector from "./RecipientSelector";
import DeviceIntegrations from "./integrations/devices/DeviceIntegrations";
import { ENABLE_DEVICE_INTEGRATIONS } from "./integrations/devices/deviceFeature";
import CheckStatus from "./CheckStatus";
import {
  tokens,
  OverlayDrawer,
  DrawerBody,
  DrawerHeader,
  DrawerHeaderTitle,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Checkbox,
  Dropdown,
  Option,
  Radio,
  RadioGroup,
  FluentProvider,
  Input,
  useRestoreFocusTarget,
  Badge,
  Tooltip,
  Spinner,
  Switch,
  MessageBar,
  MessageBarBody,
  NavDrawer,
  NavDrawerBody,
  NavItem,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
} from "@fluentui/react-components";
import {
  useTranslation,
  isCorruptedUnicodeText,
} from "../utils/translations";
import { useErrorHandler } from "../hooks/useErrorHandler";
import { localStorageCache } from "../utils/localStorageCache";
import {
  writeTenantLocationSource,
  writeTeamLocationSource,
  writeManualLocationsCache,
  parseLocationSourceFromIntegrationConfig,
} from "../utils/locationCache";
import { type PanelFieldErrors } from "../utils/connectionIntegrationHelpers";
import {
  writeTeamPhoneSource,
  isLegacyPhoneConfig,
  type PhoneSource,
} from "../utils/phoneCache";
import {
  isPhoneNumberEmpty,
  looksLikeScientificNotation,
  parsePhoneInput,
  validatePhoneNumber,
} from "../utils/phoneValidation";
import * as XLSX from "xlsx";
import AutoPlacedMultiSelect from "./AutoPlacedMultiSelect";
import { parseDisabledFlagFromCsv } from "../utils/userSettings";
import { isAllowUsersToSendSosRequest } from "../utils/teamSosSettings";
// @ts-ignore - asset module resolution handled by bundler
import voiceCallIcon from "../img/VoiceCall2.png";
// @ts-ignore - asset module resolution handled by bundler
import smsIcon from "../img/SMS2.png";
// @ts-ignore - asset module resolution handled by bundler
import whatsappIcon from "../img/WhatsApp2.png";
// @ts-ignore - asset module resolution handled by bundler
import emailIcon from "../img/email3.png";
// @ts-ignore - asset module resolution handled by bundler
import office365Icon from "../img/Office3652.png";

function collectTranslatedValues(
  _key: string,
  fallbacks: string[] = [],
): string[] {
  return Array.from(
    new Set(fallbacks.map((value) => value.trim()).filter(Boolean)),
  );
}

type SubscriptionChannelUsage = {
  totalBalance: number;
  usedBalance: number;
  totalSegment?: number;
  usedSegment?: number;
  totalMinutes?: number;
  usedMinutes?: number;
  totalMessages?: number;
  usedMessages?: number;
};

type SubscriptionUsage = {
  sms?: SubscriptionChannelUsage | null;
  voicecall?: SubscriptionChannelUsage | null;
  whatsapp?: SubscriptionChannelUsage | null;
};

type VisitorQuestionKey =
  | "doYouHaveAnyVisitorsOnSite"
  | "areAllYourVisitorsSafe"
  | "howCanIHelp";

const DEFAULT_VISITOR_QUESTION_TEXTS: Record<VisitorQuestionKey, string[]> = {
  doYouHaveAnyVisitorsOnSite: collectTranslatedValues(
    "doYouHaveAnyVisitorsOnSite",
    ["Do you have any visitors on-site?"],
  ),
  areAllYourVisitorsSafe: collectTranslatedValues("areAllYourVisitorsSafe", [
    "Are all your visitors safe?",
  ]),
  howCanIHelp: collectTranslatedValues("howCanIHelp", ["How can I help?"]),
};

const DEFAULT_SOS_INITIATOR_MESSAGE_TEXTS = collectTranslatedValues(
  "defaultSosInitiatorMessage",
  [
    "We tried contacting SOS responders, but did not receive a response.\nIf you need immediate help, please contact local emergency services or your safety team.",
  ],
);

const DEFAULT_SOS_ALL_RESPONDERS_MESSAGE_TEXTS = collectTranslatedValues(
  "defaultSosAllRespondersMessage",
  [
    "No confirmation has been received that the user is safe.\nAdditional assistance may be required.",
  ],
);

type SosFollowUpRowProps = {
  title: string;
  tooltip: string;
  enabled: boolean;
  configureButtonId: string;
  onToggle: (checked: boolean) => void;
  onConfigure: () => void;
};

const SosFollowUpRow: React.FC<SosFollowUpRowProps> = ({
  title,
  tooltip,
  enabled,
  configureButtonId,
  onToggle,
  onConfigure,
}) => {
  const { t } = useTranslation();
  return (
  <div
    style={{
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
      padding: "14px 14px",
      border: "1px solid " + tokens.colorNeutralStroke1,
      borderRadius: 8,
      marginBottom: 12,
      background: tokens.colorNeutralBackground1,
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontWeight: 600, color: tokens.colorNeutralForeground1 }}>{title}</div>
        <Tooltip
          withArrow
          positioning={"after"}
          content={<span className="two-line-tooltip">{tooltip}</span>}
          relationship="label"
        >
          <Info16Regular />
        </Tooltip>
      </div>
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <Switch checked={enabled} onChange={(_, data) => onToggle(!!data.checked)} />
      <Button
        id={configureButtonId}
        appearance="secondary"
        disabled={!enabled}
        onClick={onConfigure}
      >
        {t("configure") || "Configure"}
      </Button>
    </div>
  </div>
  );
};

function normalizeAuditTrailPayload(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.data)) return o.data;
    if (Array.isArray(o.Data)) return o.Data;
    if (Array.isArray(o.items)) return o.items;
  }
  return [];
}

function auditTrailCellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function formatAuditTrailFromToValue(rawValue: string): string {
  const normalized = (rawValue || "").trim().toLowerCase();
  if (normalized === "true") return "On";
  if (normalized === "false") return "Off";
  return rawValue;
}

function formatAuditTrailFromToValueForField(
  rawFieldName: string,
  rawValue: string,
): string {
  const fieldKey = (rawFieldName || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  const normalized = (rawValue || "").trim().toLowerCase();

  const showCheckedUnchecked =
    fieldKey === "NOTIFYINITIATORIFNORESPONSEBEFOREACKNOWLEDGEMENT" ||
    fieldKey === "NOTIFYINITIATORANDRESPONDERIFNORESPONSEAFTERACKNOWLEDGEMENT";

  if (showCheckedUnchecked) {
    if (normalized === "true") return "Checked";
    if (normalized === "false") return "Unchecked";
    return rawValue;
  }

  return formatAuditTrailFromToValue(rawValue);
}

function normalizeAuditTrailFieldKey(rawField: string): string {
  return (rawField || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
}

function extractAadObjectIds(value: string): string[] {
  const text = value || "";
  const ids = text.match(
    /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g,
  );
  return ids ? Array.from(new Set(ids)) : [];
}

function formatAuditTrailUserList(
  rawValue: string,
  members: type.membersType[] | undefined,
): string {
  const ids = extractAadObjectIds(rawValue);
  if (ids.length === 0) return rawValue;

  const byId = new Map<string, string>();
  (members || []).forEach((m) => {
    const id = (m.userAadObjId || m.value || "").trim();
    if (!id) return;
    const name = (m.title || m.userPrincipalName || m.email || id).trim();
    byId.set(id, name);
  });

  return ids.map((id) => byId.get(id) || id).join(", ");
}

function applyAuditTrailDisplayFormatting(
  row: type.AuditTrailRow,
  members: type.membersType[] | undefined,
): type.AuditTrailRow {
  console.log("Applying display formatting for audit trail row:", row);
  if (
    row.fieldKey === "super_users" ||
    row.fieldKey === "WHO_CAN_CREATE_INCIDENT" ||
    row.fieldKey === "EMERGENCY_CONTACTS"
  ) {
    return {
      ...row,
      from: formatAuditTrailUserList(row.from, members),
      to: formatAuditTrailUserList(row.to, members),
    };
  }
  return row;
}

function pickAuditField(row: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(row, k)) {
      return row[k];
    }
  }
  return undefined;
}

function formatAuditTrailFieldLabel(rawField: string): string {
  const normalized = (rawField || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  const labelByKey: Record<string, string> = {
    FILTERENABLED: "Sync users and data with Microsoft 365",
    ENABLESAFETYCHECKFORVISITORS:
      "Send follow-up questions after the initial safety check",
    SAFETYCHECKFORVISITORSQUESTION1:
      "Send follow-up questions after the initial safety check Q1",
    SAFETYCHECKFORVISITORSQUESTION2:
      "Send follow-up questions after the initial safety check Q2",
    SAFETYCHECKFORVISITORSQUESTION3:
      "Send follow-up questions after the initial safety check Q3",
    EMERGENCYCONTACTS: "Select users to be notified when the SOS button is clicked",
    AVAILABLEFOR: "Where do you want to use Safety Check?",
    SMSINFODISPLAY: "SMS CONTENT",
    LANGUAGE: "Choose your language preference",
    WHOCANCREATEINCIDENT: "Who can create/edit/delete incidents",
    SUPERUSERS: "Select users who can manage Safety Check settings",
    ISREMINDERENABLEDBEFOREACKNOWLEDGEMENT:
      "Send follow-ups after SOS is requested",
    MAXREMINDERCOUNTBEFOREACKNOWLEDGEMENT:
      "Send follow-ups after SOS is requested count",
    REMINDERINTERVALMINUTESBEFOREACKNOWLEDGEMENT:
      "Send follow-ups after SOS is requested minutes",
    NOTIFYINITIATORIFNORESPONSEBEFOREACKNOWLEDGEMENT:
      "before Notify initiator if no one responds",
    ISREMINDERENABLEDAFTERACKNOWLEDGEMENT:
      "Send follow-ups after SOS is accepted",
    MAXREMINDERCOUNTAFTERACKNOWLEDGEMENT:
      "Send follow-ups after SOS is accepted count",
    REMINDERINTERVALMINUTESAFTERACKNOWLEDGEMENT:
      "Send follow-ups after SOS is accepted minutes",
    NOTIFYINITIATORANDRESPONDERIFNORESPONSEAFTERACKNOWLEDGEMENT:
      "after Notify all responders if no one responds",
    NOTIFYNORESPONSEBEFOREACKNOWLEDGEMENTMESSAGE:
      "before Notify initiator if no one responds message",
    NOTIFYNORESPONSEAFTERACKNOWLEDGEMENTMESSAGE:
      "after Notify initiator if no one responds message",
    ALLOWUSERSTOSENDSOSREQUEST: "Allow users to send SOS request",
    SHOWSOSBUTTON: "Allow users to send SOS request",
  };

  return labelByKey[normalized] || rawField;
}

function formatAuditTrailLocalDateTime(rawValue: string): string {
  const value = (rawValue || "").trim();
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return rawValue;

  // Use user's local machine timezone/locale.
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function mapAuditTrailApiRow(row: unknown): type.AuditTrailRow {
  if (!row || typeof row !== "object") {
    return {
      field: "",
      from: "",
      to: "",
      updatedBy: "",
      updatedOn: "",
    };
  }
  const r = row as Record<string, unknown>;
  const rawField = auditTrailCellToString(
    pickAuditField(r, ["fieldName", "FIELD_NAME", "FieldName"]),
  );
  const rawFrom = auditTrailCellToString(pickAuditField(r, ["from", "FROM", "From"]));
  const rawTo = auditTrailCellToString(pickAuditField(r, ["to", "TO", "To"]));
  const rawUpdatedOn = auditTrailCellToString(
    pickAuditField(r, [
      "updatedDatetime",
      "UPDATED_DATETIME",
      "UpdatedDateTime",
    ]),
  );
  return {
    field: formatAuditTrailFieldLabel(rawField),
    from: formatAuditTrailFromToValueForField(rawField, rawFrom),
    to: formatAuditTrailFromToValueForField(rawField, rawTo),
    updatedBy: auditTrailCellToString(
      pickAuditField(r, ["updatedByName", "UPDATED_BY_NAME", "UpdatedByName"]),
    ),
    updatedOn: formatAuditTrailLocalDateTime(rawUpdatedOn),
    fieldKey:rawField
  };
}

const CITY_SEARCH_THRESHOLD = 20;
const CITY_SEARCH_MIN_CHARS = 3;
const DEFAULT_CONSENT_MESSAGE =
  "I hereby consent to receive messages from Safety Check through SMS, WhatsApp, Voice Calls, and Email.";
const PREVIOUS_DEFAULT_CONSENT_MESSAGE =
  "By clicking Submit, I consent to receive Safety Check notifications through the selected notification channels.";
const LEGACY_DEFAULT_CONSENT_MESSAGE_PREFIX =
  "Choose how you'd like to receive Safety Check notifications";
const DEFAULT_CONSENT_MESSAGE_PREFIX =
  "I hereby consent to receive messages from Safety Check";

const CONSENT_CHANNEL_LABELS: {
  id: "sms" | "whatsapp" | "voice" | "email";
  label: string;
}[] = [
  { id: "sms", label: "SMS" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "voice", label: "Voice Calls" },
  { id: "email", label: "Email" },
];

const formatConsentChannelList = (
  labels: string[],
  andWord: string = "and",
): string => {
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} ${andWord} ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, ${andWord} ${labels[labels.length - 1]}`;
};

type ConsentTranslateFn = (key: string) => string;

const resolveConsentTranslation = (
  tFn: ConsentTranslateFn | undefined,
  key: string,
  fallback: string,
): string => {
  if (!tFn) return fallback;
  const v = tFn(key);
  return !v || v === key ? fallback : v;
};

/** Build default consent copy from selected channels (order: SMS, WhatsApp, Voice, Email). */
const buildDefaultConsentMessage = (
  selectedChannelIds: Array<"sms" | "whatsapp" | "voice" | "email" | string>,
  tFn?: ConsentTranslateFn,
): string => {
  const selected = new Set(
    (selectedChannelIds || []).map((id) => String(id).toLowerCase()),
  );
  const labelById: Record<(typeof CONSENT_CHANNEL_LABELS)[number]["id"], string> =
    {
      sms: resolveConsentTranslation(tFn, "sms", "SMS"),
      whatsapp: resolveConsentTranslation(tFn, "whatsapp", "WhatsApp"),
      voice: resolveConsentTranslation(tFn, "voiceCalls", "Voice Calls"),
      email: resolveConsentTranslation(tFn, "email", "Email"),
    };
  const labels = CONSENT_CHANNEL_LABELS.filter((ch) =>
    selected.has(ch.id),
  ).map((ch) => labelById[ch.id]);

  // Prefer the full localized default when every channel is included.
  if (labels.length === CONSENT_CHANNEL_LABELS.length && tFn) {
    const full = resolveConsentTranslation(
      tFn,
      "defaultConsentMessage",
      DEFAULT_CONSENT_MESSAGE,
    );
    if (full) return full;
  }

  const prefix = resolveConsentTranslation(
    tFn,
    "defaultConsentMessagePrefix",
    DEFAULT_CONSENT_MESSAGE_PREFIX,
  );
  if (labels.length === 0) {
    return `${prefix}.`;
  }
  const andWord = resolveConsentTranslation(tFn, "and", "and");
  const channels = formatConsentChannelList(labels, andWord);
  const template = resolveConsentTranslation(
    tFn,
    "defaultConsentMessageThroughChannels",
    "I hereby consent to receive messages from Safety Check through {channels}.",
  );
  return template.replace(/\{channels\}/g, channels);
};

const ALL_BUILT_IN_CONSENT_MESSAGES = (() => {
  const ids = CONSENT_CHANNEL_LABELS.map((c) => c.id);
  const messages = new Set<string>([
    DEFAULT_CONSENT_MESSAGE,
    PREVIOUS_DEFAULT_CONSENT_MESSAGE,
    `${DEFAULT_CONSENT_MESSAGE_PREFIX}.`,
  ]);
  const n = ids.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const subset: string[] = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) subset.push(ids[i]);
    }
    messages.add(buildDefaultConsentMessage(subset));
  }
  return messages;
})();

const isBuiltInDefaultConsentMessage = (message: string | null | undefined) => {
  const text = String(message || "").trim();
  if (!text) return true;
  if (ALL_BUILT_IN_CONSENT_MESSAGES.has(text)) return true;
  if (text.startsWith(LEGACY_DEFAULT_CONSENT_MESSAGE_PREFIX)) return true;
  return false;
};

/** True only while the stored copy is still an untouched built-in default. */
const isUnchangedBuiltInConsentMessage = (
  message: string | null | undefined,
  defaultConsentMessage: string,
  cachedDefaults: string[],
) => {
  const raw = String(message ?? "");
  // Leading/trailing spaces mean the admin is editing, so keep the typed text.
  if (raw !== raw.trim()) return false;
  const text = raw.trim();
  if (!text) return false;
  if (isBuiltInDefaultConsentMessage(text)) return true;
  if (text === defaultConsentMessage) return true;
  return cachedDefaults.includes(text);
};

/** True when every eligible user for a channel has already opted in. */
const isChannelFullyConsentedStats = (
  s: { total?: number; optedIn?: number } | null | undefined,
) => !!s && Number(s.total) > 0 && Number(s.optedIn) >= Number(s.total);

/** No phone/email-eligible users for this channel (shows as "0 of 0"). */
const isChannelWithNoEligibleUsers = (
  s: { total?: number } | null | undefined,
) => s != null && Number(s.total) === 0;

const formatCityWithState = (city: string, state?: string | null) => {
  const cityName = String(city || "").trim();
  const stateName = String(state || "").trim();
  if (!cityName) return "";
  return stateName ? `${cityName} (${stateName})` : cityName;
};

const manualCityOptionValue = (
  countryCode: string,
  cityName: string,
  state?: string | null,
) =>
  `${String(countryCode || "").trim().toUpperCase()}|${String(cityName || "").trim()}|${String(state || "").trim()}`;

/** Stable row component so toggle re-renders do not remount the list (scroll jump). */
const IntegrationsChannelRow = React.memo(function IntegrationsChannelRow({
  iconUrl,
  icon,
  title,
  description,
  secondaryText,
  locked,
  enabled,
  onToggle,
  onConfigure,
  configureButtonId,
  configureDisabled,
  hideToggle,
  configureLabel = "Configure",
  busy,
}: {
  iconUrl?: string;
  icon?: React.ReactNode;
  title: string;
  description: string;
  secondaryText?: string;
  locked?: boolean;
  /** Temporarily disables the switch (e.g. while saving) without the PREMIUM badge. */
  busy?: boolean;
  enabled?: boolean;
  onToggle?: (checked: boolean) => void;
  onConfigure: () => void;
  configureButtonId: string;
  configureDisabled?: boolean;
  hideToggle?: boolean;
  configureLabel?: string;
}) {
  const baseId = `settings-integration-${String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")}`;
  const titleId = `${baseId}-title`;
  const descId = `${baseId}-desc`;
  const secondaryId = `${baseId}-secondary`;

  return (
    <div
      role="group"
      aria-labelledby={titleId}
      aria-describedby={secondaryText ? `${descId} ${secondaryId}` : descId}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        padding: "14px 14px",
        border: "1px solid " + tokens.colorNeutralStroke1,
        borderRadius: 8,
        marginBottom: 8,
        background: tokens.colorNeutralBackground1,
      }}
    >
      <div
        style={{
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          gap: 10,
        }}
      >
        {iconUrl ? (
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <img
              src={iconUrl}
              alt=""
              style={{ width: 26, height: 26, objectFit: "contain" }}
            />
          </div>
        ) : (
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
              color: "#5b5fc7",
            }}
            aria-hidden="true"
          >
            {icon || <CheckmarkCircle20Regular />}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              id={titleId}
              style={{
                fontWeight: 600,
                color: tokens.colorNeutralForeground1,
                lineHeight: 1.3,
              }}
            >
              {title}
            </div>
            {locked ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "2px 8px",
                  borderRadius: 5,
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.4px",
                  textTransform: "uppercase",
                  color: "#B45309",
                  backgroundColor: "#FEF3C7",
                  lineHeight: 1.6,
                }}
              >
                <LockClosed12Regular />
                PREMIUM
              </span>
            ) : null}
          </div>
          <div
            id={descId}
            style={{
              fontSize: 12,
              color: tokens.colorNeutralForeground2,
              marginTop: 0,
              lineHeight: 1.35,
              whiteSpace: "pre-line",
            }}
          >
            {description}
          </div>
          {locked ? (
            <div
              style={{
                fontSize: 12,
                color: tokens.colorNeutralForeground2,
                marginTop: 2,
              }}
            >
              Upgrade plan to unlock this feature
            </div>
          ) : secondaryText ? (
            <div
              id={secondaryId}
              style={{
                fontSize: 12,
                color: tokens.colorNeutralForeground2,
                marginTop: 2,
              }}
            >
              {secondaryText}
            </div>
          ) : null}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {!hideToggle ? (
          <Switch
            checked={!!enabled}
            onChange={(_, data) => onToggle?.(!!data.checked)}
            disabled={!!locked || !!busy}
            aria-label={`Enable ${title}`}
            aria-labelledby={titleId}
            aria-describedby={
              secondaryText ? `${descId} ${secondaryId}` : descId
            }
          />
        ) : null}
        <Button
          id={configureButtonId}
          appearance="secondary"
          size="small"
          disabled={!!configureDisabled || !!locked}
          onClick={onConfigure}
          aria-label={`${configureLabel} ${title}`}
          aria-haspopup="dialog"
        >
          {configureLabel}
        </Button>
      </div>
    </div>
  );
});

export const Settings: React.FC<any> = (props) => {
  const userTheme = useTeamsFluentTheme();
  // Translation hook
  const { language, languageId, setLanguage, t, getEnglishValue, getCachedValuesForKey, isLoadingTranslations } =
    useTranslation();
  const { setUserPermissionData, setUserTeamData, allTenantUsers, state: appState } =
    useAppContext();
  const { showError, ErrorDialogComponent } = useErrorHandler({
    teamId: props?.teamId,
    userName: props?.userName,
    userAadObjId: props?.userId,
  });
  const [userTeamInfo, setUserTeamInfo] = useState<type.UserTeamInfoType[]>([]);
  const [sosResponderData, setSosResponderData] = useState<any>([]);
  const [currentTeamInfo, setCurrentTeamInfo] = useState<any>({});
  type IntegrationChannelId =
    | "sms"
    | "whatsapp"
    | "email"
    | "voice";
  type LocationSource = "office365" | "manual";
  type ManualLocation = {
    id?: number;
    country: string;
    city: string;
    state?: string | null;
    department?: string | null;
  };
  type IntegrationEvents = {
    incident: boolean;
    sos: boolean;
    incidentFollowUp: boolean;
  };
  type IntegrationsConfig = {
    office365: { enabled: boolean };
    channels: Record<
      IntegrationChannelId,
      {
        enabled: boolean;
        events: IntegrationEvents;
        optInRequired?: boolean;
        sms?: {
          messageFormat?: "includeHyperlink" | "displayFullMessage";
          preferredNumber?: "businessPhones" | "mobilePhone" | "homePhones";
        };
      }
    >;
    location?: {
      source: LocationSource | null;
    };
    phone?: {
      source: PhoneSource | null;
    };
    userConsent?: {
      message?: string;
    };
  };

  type ConsentChannelStats = {
    optedIn: number;
    pending: number;
    optedOut: number;
    total: number;
  };

  // Integrations config is stored in DB column INTEGRATION_CONFIGURE.
  const [incMembers, setIncMembers] = useState<type.membersType[]>([]);
  const [incSelectedMembers, setIncSelectedMembers] = useState<
    type.membersType[]
  >([]);
  const [incSelectedCrudMembers, setIncSelectedCrudMembers] = useState<
    type.membersType[]
  >([]);
  const [selectedMembersText, setSelectedMembersText] = React.useState("");
  const [incSelectedRespTeams, setIncSelectedRespTeams] = useState([]);
  const [emergencyContacts, setEmergencyContacts] = useState<
    type.membersType[]
  >([]);
  const [open, setOpen] = useState(false);
  const [selectedEmergencyContacts, setSelectedEmergencyContacts] =
    useState<any>([]);
  const [phoneNumberField, setPhoneNumberField] =
    useState<any>("businessPhones");
  const [smsInfoDisplayOption, setSmsInfoDisplayOption] =
    useState<any>("includeHyperlink");
  const [showRecipientPopup, setShowRecipientPopup] = useState(false);
  const [openSettingModal, setOpenSettingModal] = React.useState(false);
  const [settingsModalShow, setSettingModalShow] = React.useState(false);
  const settingsLauncherRef = useRef<HTMLButtonElement | null>(null);
  const settingsDialogSurfaceRef = useRef<HTMLDivElement | null>(null);
  /** Tracks language MultiSelect open state without React setState (avoids remount/close). */
  const languageDropdownOpenRef = useRef(false);
  const checkStatusGroupListOpenRef = useRef(false);
  const languageMultiselectRootRef = useRef<HTMLDivElement | null>(null);
  const lastSettingsFocusedRef = useRef<HTMLElement | null>(null);
  const sosEmergencyContactsInputRef = useRef<HTMLInputElement | null>(null);
  const integrationPanelTitleRef = useRef<HTMLDivElement | null>(null);
  const integrationPanelRef = useRef<HTMLDivElement | null>(null);
  const integrationReturnFocusRef = useRef<HTMLElement | null>(null);
  const integrationReturnFocusIdRef = useRef<string | null>(null);
  const integrationRestoreFocusPendingRef = useRef(false);
  const sosFollowUpPanelRef = useRef<HTMLDivElement | null>(null);
  const sosFollowUpReturnFocusRef = useRef<HTMLElement | null>(null);
  const sosFollowUpCountInputRef = useRef<HTMLInputElement | null>(null);
  const previousIntegrationPanelRef = useRef<string | null>(null);
  const previousSosFollowUpPanelRef = useRef<string | null>(null);
  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [notificationText, setNotificationText] = useState<string>("");
  const [notificationAutohide, setNotificationAutohide] = useState(true);
  const [notificationDelay, setNotificationDelay] = useState(3000);
  const [showVisitorSafetyCheckQuestion, setShowVisitorSafetyCheckQuestion] =
    useState<boolean>(false);
  const [sendSMSchecked, setSendSMSchecked] = useState<boolean>(false);
  const [sendEmailChecked, setSendEmailChecked] = useState(false);
  const [filterEnabled, setFilterChecked] = useState<boolean>(false);
  const [phoneExportLoading, setPhoneExportLoading] = useState<boolean>(false);
  const [phoneImportLoading, setPhoneImportLoading] = useState<boolean>(false);
  const phoneImportInputRef = useRef<HTMLInputElement | null>(null);
  const [sendWhatsappchecked, setSendWhatsappchecked] =
    useState<boolean>(false);
  const [isRefTokenPresent, setIsRefTokenPresent] = useState<boolean>(false);
  const [checkVisitorSafetyCheckbox, setCheckVisitorSafetyCheckbox] =
    useState<boolean>(false);
  const isDefaultVisitorQuestionText = useCallback(
    (question: string, key: VisitorQuestionKey): boolean => {
      if (isCorruptedUnicodeText(question)) return true;
      const normalized = (question || "").trim();
      if (!normalized) return true;
      if (DEFAULT_VISITOR_QUESTION_TEXTS[key].includes(normalized)) return true;
      if (getEnglishValue(key)?.trim() === normalized) return true;
      if (getCachedValuesForKey(key).includes(normalized)) return true;
      if (knownVisitorDefaultsRef.current[key].has(normalized)) return true;
      if (previousVisitorDefaultsRef.current[key]?.trim() === normalized) {
        return true;
      }
      if (t(key)?.trim() === normalized) return true;
      return false;
    },
    [getCachedValuesForKey, getEnglishValue, t],
  );

  const getTranslatedDefaultVisitorQuestion = useCallback(
    (key: VisitorQuestionKey): string => t(key),
    [t],
  );

  const translateQuestionIfDefault = useCallback(
    (question: string, defaultKey: VisitorQuestionKey): string => {
      const normalized = (question || "").trim();
      const english = getEnglishValue(defaultKey)?.trim() || "";
      const looksLikeTruncatedDefault =
        !!english &&
        !!normalized &&
        normalized.length < 16 &&
        english.toLowerCase().includes(normalized.toLowerCase());

      if (
        isCorruptedUnicodeText(question) ||
        isDefaultVisitorQuestionText(question, defaultKey) ||
        looksLikeTruncatedDefault
      ) {
        if (normalized) {
          knownVisitorDefaultsRef.current[defaultKey].add(normalized);
        }
        return getTranslatedDefaultVisitorQuestion(defaultKey);
      }
      return question;
    },
    [
      getTranslatedDefaultVisitorQuestion,
      getEnglishValue,
      isDefaultVisitorQuestionText,
    ],
  );

  const isDefaultSosInitiatorMessage = useCallback(
    (message: string): boolean => {
      if (isCorruptedUnicodeText(message)) return true;
      const normalized = (message || "").trim();
      if (DEFAULT_SOS_INITIATOR_MESSAGE_TEXTS.includes(normalized)) return true;
      if (getEnglishValue("defaultSosInitiatorMessage")?.trim() === normalized)
        return true;
      return getCachedValuesForKey("defaultSosInitiatorMessage").includes(
        normalized,
      );
    },
    [getCachedValuesForKey, getEnglishValue],
  );

  const isDefaultSosAllRespondersMessage = useCallback(
    (message: string): boolean => {
      if (isCorruptedUnicodeText(message)) return true;
      const normalized = (message || "").trim();
      if (DEFAULT_SOS_ALL_RESPONDERS_MESSAGE_TEXTS.includes(normalized))
        return true;
      if (
        getEnglishValue("defaultSosAllRespondersMessage")?.trim() === normalized
      )
        return true;
      return getCachedValuesForKey("defaultSosAllRespondersMessage").includes(
        normalized,
      );
    },
    [getCachedValuesForKey, getEnglishValue],
  );

  const translateSosInitiatorMessageIfDefault = useCallback(
    (message: string): string => {
      if (!message || isDefaultSosInitiatorMessage(message)) {
        return t("defaultSosInitiatorMessage");
      }
      return message;
    },
    [isDefaultSosInitiatorMessage, t],
  );

  const translateSosAllRespondersMessageIfDefault = useCallback(
    (message: string): string => {
      if (!message || isDefaultSosAllRespondersMessage(message)) {
        return t("defaultSosAllRespondersMessage");
      }
      return message;
    },
    [isDefaultSosAllRespondersMessage, t],
  );

  const [visitorSafetyCheckQuestion1, setVisitorSafetyCheckQuestion1] =
    useState<string>(t("doYouHaveAnyVisitorsOnSite"));
  const [visitorSafetyCheckQuestion2, setVisitorSafetyCheckQuestion2] =
    useState<string>(t("areAllYourVisitorsSafe"));
  const [visitorSafetyCheckQuestion3, setVisitorSafetyCheckQuestion3] =
    useState<string>(t("howCanIHelp"));
  /** Remembers the last language's default question texts so we can detect
   *  saved defaults after a language switch (including page reload via DB). */
  const previousVisitorDefaultsRef = useRef<Record<VisitorQuestionKey, string>>({
    doYouHaveAnyVisitorsOnSite: "",
    areAllYourVisitorsSafe: "",
    howCanIHelp: "",
  });
  const knownVisitorDefaultsRef = useRef<Record<VisitorQuestionKey, Set<string>>>({
    doYouHaveAnyVisitorsOnSite: new Set(
      DEFAULT_VISITOR_QUESTION_TEXTS.doYouHaveAnyVisitorsOnSite,
    ),
    areAllYourVisitorsSafe: new Set(
      DEFAULT_VISITOR_QUESTION_TEXTS.areAllYourVisitorsSafe,
    ),
    howCanIHelp: new Set(DEFAULT_VISITOR_QUESTION_TEXTS.howCanIHelp),
  });
  const [openPermissionDialog, setOpenPermissionDialog] =
    useState<boolean>(false);
  const [countryList, setCountryList] = useState<any>([]);
  const [cityList, setCityList] = useState<any>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [safetyCheckScope, setSafetyCheckScope] = useState<"Team" | "Tenant">(
    "Tenant",
  );
  const [openOrgGuideDialog, setOpenOrgGuideDialog] = useState<boolean>(false);
  const [auditTrailDialogOpen, setAuditTrailDialogOpen] =
    useState<boolean>(false);
  const [auditTrailLoading, setAuditTrailLoading] = useState<boolean>(false);
  const [auditTrailError, setAuditTrailError] = useState<string | null>(null);
  const auditTrailRequestIdRef = useRef(0);
  const [auditTrailRows, setAuditTrailRows] = useState<type.AuditTrailRow[]>(
    [],
  );
  const [auditTrailColumnWidths, setAuditTrailColumnWidths] = useState<
    Record<"field" | "from" | "to" | "updatedBy" | "updatedOn", number>
  >({
    field: 220,
    from: 320,
    to: 320,
    updatedBy: 200,
    updatedOn: 200,
  });
  const auditTrailResizeStateRef = useRef<{
    key: "field" | "from" | "to" | "updatedBy" | "updatedOn";
    startX: number;
    startWidth: number;
  } | null>(null);
  const [isTeamAdmin, setIsTeamAdmin] = useState<boolean | null>(null);
  const [isCheckingPermissions, setIsCheckingPermissions] =
    useState<boolean>(false);
  const [isLoadingSettingsData, setIsLoadingSettingsData] =
    useState<boolean>(false);
  const [enableAIGenerateMessage, setEnableAIGenerateMessage] =
    useState<any>(true);
  type SettingsSection =
    | "general"
    | "security"
    | "integrations"
    | "location"
    | "phoneNumbers"
    | "incident"
    | "sos";
  const [selectedSection, setSelectedSection] =
    useState<SettingsSection>("general");
  const settingsA11yIdPrefixRef = useRef(
    `settings-a11y-${Math.random().toString(36).slice(2, 10)}`,
  );
  const settingsDialogTitleId = `${settingsA11yIdPrefixRef.current}-dialog-title`;
  const settingsDialogDescriptionId = `${settingsA11yIdPrefixRef.current}-dialog-description`;
  const settingsSectionPanelId = `${settingsA11yIdPrefixRef.current}-section-panel`;
  const settingsSectionTabIds: Record<SettingsSection, string> = {
    general: `${settingsA11yIdPrefixRef.current}-tab-general`,
    security: `${settingsA11yIdPrefixRef.current}-tab-security`,
    integrations: `${settingsA11yIdPrefixRef.current}-tab-integrations`,
    location: `${settingsA11yIdPrefixRef.current}-tab-location`,
    phoneNumbers: `${settingsA11yIdPrefixRef.current}-tab-phone-numbers`,
    incident: `${settingsA11yIdPrefixRef.current}-tab-incident`,
    sos: `${settingsA11yIdPrefixRef.current}-tab-sos`,
  };

  const [allowUsersToSendSosRequest, setAllowUsersToSendSosRequest] =
    useState<boolean>(true);

  // SOS Follow-up settings - Section 1 (before acknowledgment)
  const [enableSOSFollowUps, setEnableSOSFollowUps] = useState<boolean>(false);
  const [sosFollowUpCount, setSosFollowUpCount] = useState<number>(3);
  const [sosFollowUpInterval, setSosFollowUpInterval] = useState<number>(5);
  const [notifyInitiatorIfNoResponse, setNotifyInitiatorIfNoResponse] =
    useState<boolean>(false);
  const [sosInitiatorMessage, setSosInitiatorMessage] = useState<string>("");

  // SOS Follow-up settings - Section 2 (after acknowledgment)
  const [enableSOSFollowUpsSection2, setEnableSOSFollowUpsSection2] =
    useState<boolean>(false);
  const [sosFollowUpCountSection2, setSosFollowUpCountSection2] =
    useState<number>(3);
  const [sosFollowUpIntervalSection2, setSosFollowUpIntervalSection2] =
    useState<number>(5);
  const [notifyAllRespondersIfNoResponse, setNotifyAllRespondersIfNoResponse] =
    useState<boolean>(false);
  const [sosAllRespondersMessage, setSosAllRespondersMessage] =
    useState<string>("");

  type SosFollowUpPanelKey = "before" | "after";
  type SosFollowUpDraft = {
    count: number;
    intervalMinutes: number;
    notifyIfNoResponse: boolean;
    message: string;
  };
  const [openSosFollowUpPanel, setOpenSosFollowUpPanel] = useState<
    null | SosFollowUpPanelKey
  >(null);
  const [sosFollowUpDraft, setSosFollowUpDraft] = useState<SosFollowUpDraft | null>(
    null,
  );
  const sosFollowUpConfigureButtonIds: Record<SosFollowUpPanelKey, string> = {
    before: "sos-before-followup-configure-btn",
    after: "sos-after-followup-configure-btn",
  };

  // Get global admin status
  const { isAdminUser } = useUserPermissions();

  const userLanguageIdRef = useRef<string | number | null>(
    (() => {
      try {
        return localStorage.getItem(USER_LANGUAGE_ID_STORAGE_KEY);
      } catch {
        return null;
      }
    })(),
  );
  /** Draft language id from dropdown; committed only on Save. */
  const pendingLanguageIdRef = useRef<string | number | null>(null);

  const applySelectedLanguageFromUserId = useCallback(
    (languageId: string | number | null | undefined, options: LanguageOption[]) => {
      if (languageId == null || options.length === 0) return;
      const option = findLanguageOptionById(languageId, options);
      if (option) {
        setCurrentLanguage(option.value);
        pendingLanguageIdRef.current = option.id;
      }
    },
    [],
  );

  const [currentLanguage, setCurrentLanguage] = useState<string>(() => {
    try {
      const cachedCulture = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
      if (cachedCulture) return cachedCulture;
    } catch (e) {
      console.warn("Failed to read culture code from localStorage", e);
    }
    return language;
  });
  const [languageOptions, setLanguageOptions] = useState<LanguageOption[]>(() => {
    const cached = localStorageCache.get<LanguageOption[]>("allLanguages", {});
    // Require a full SYS_LANGUAGE list (old cache had only 6 UI languages).
    if (cached && cached.length >= 10) {
      return [...cached].sort(compareLanguageOptions);
    }
    return [];
  });
  const [isLoadingLanguages, setIsLoadingLanguages] = useState(() => {
    const cached = localStorageCache.get<LanguageOption[]>("allLanguages", {});
    return !(cached && cached.length >= 10);
  });

  const resetLanguageDraftToCommitted = useCallback(() => {
    if (userLanguageIdRef.current != null && languageOptions.length > 0) {
      applySelectedLanguageFromUserId(
        userLanguageIdRef.current,
        languageOptions,
      );
      return;
    }
    try {
      const cachedCulture = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
      if (cachedCulture) {
        setCurrentLanguage(cachedCulture);
        const opt = languageOptions.find((o) => o.value === cachedCulture);
        pendingLanguageIdRef.current = opt?.id ?? null;
        return;
      }
    } catch (e) {
      console.warn("Failed to read culture code from localStorage", e);
    }
    setCurrentLanguage(language);
    const opt = languageOptions.find((o) => o.value === language);
    pendingLanguageIdRef.current = opt?.id ?? null;
  }, [applySelectedLanguageFromUserId, language, languageOptions]);

  const commitPendingLanguagePreference = useCallback(async () => {
    const selectedLang = String(currentLanguage || "").trim();
    if (!selectedLang) return;

    const opt =
      languageOptions.find((o) => o.value === selectedLang) ||
      (pendingLanguageIdRef.current != null
        ? findLanguageOptionById(pendingLanguageIdRef.current, languageOptions)
        : null);

    const languageId = opt?.id ?? pendingLanguageIdRef.current ?? null;

    let committedCulture = language;
    try {
      committedCulture =
        localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY) || language;
    } catch {
      committedCulture = language;
    }
    const committedId = userLanguageIdRef.current;
    const cultureChanged =
      selectedLang.toLowerCase() !== String(committedCulture || "").toLowerCase();
    const idChanged =
      languageId != null &&
      languageId !== "" &&
      String(languageId) !== String(committedId ?? "");

    if (!cultureChanged && !idChanged) return;

    const teamId =
      incSelectedTeam.current !== "-1"
        ? incSelectedTeam.current
        : currentTeamInfo?.teamId || props.teamId;
    const tenantId =
      currentTeamInfo?.tenant_id || dashboardCtx?.botUserInfo?.tenant_id;

    setLanguage(selectedLang, teamId, languageId);

    try {
      localStorage.setItem(USER_CULTURE_CODE_STORAGE_KEY, selectedLang);
      if (languageId != null && languageId !== "") {
        localStorage.setItem(USER_LANGUAGE_ID_STORAGE_KEY, String(languageId));
        userLanguageIdRef.current = languageId;
        markLanguageSavePending(languageId);
      }
    } catch (e) {
      console.warn("Failed to persist selected culture code", e);
    }

    pendingLanguageIdRef.current = languageId;

   // if (teamId && teamId !== "-1") {
      try {
        const languageName = opt?.label || selectedLang;
        await setLanguagePreference(
          teamId,
          languageName,
          tenantId,
          props?.userId,
          languageId ?? undefined,
        );
        console.log(
          `Language preference saved to database: ${languageName} (id: ${languageId}) for team: ${teamId}`,
        );
      } catch (err) {
        console.error("Failed to save language preference to database:", err);
      }
    //}
  }, [
    currentLanguage,
    language,
    languageOptions,
    setLanguage,
    currentTeamInfo?.teamId,
    currentTeamInfo?.tenant_id,
    dashboardCtx?.botUserInfo?.tenant_id,
    props.teamId,
    props?.userId,
  ]);

  // Keep settings draft aligned with committed UI language from Settings/DB.
  useEffect(() => {
    if (!language) return;
    setCurrentLanguage(language);
    if (languageId != null && languageId !== "") {
      userLanguageIdRef.current = languageId;
      pendingLanguageIdRef.current = languageId;
    }
  }, [language, languageId]);

  // Initialize currentLanguage from login LANGUAGE_ID when modal opens
  useEffect(() => {
    if (!openSettingModal) return;
    resetLanguageDraftToCommitted();
  }, [openSettingModal, resetLanguageDraftToCommitted]);

  useEffect(() => {
    if (userLanguageIdRef.current == null || languageOptions.length === 0) return;
    // Only sync draft from committed id when Settings is closed (avoid overwriting pending).
    if (openSettingModal) return;
    applySelectedLanguageFromUserId(
      userLanguageIdRef.current,
      languageOptions,
    );
  }, [languageOptions, applySelectedLanguageFromUserId, openSettingModal]);

  // Load languages once (uses cache from dashboard preload when available)
  useEffect(() => {
    let cancelled = false;

    getAllLanguages((freshLanguages) => {
      if (cancelled || freshLanguages.length === 0) return;
      setLanguageOptions(freshLanguages);
    })
      .then((languages) => {
        if (cancelled) return;
        if (languages.length > 0) {
          setLanguageOptions(languages);
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLanguages(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Always re-translate the visitor follow-up question fields when UI language changes.
  useEffect(() => {
    if (isLoadingTranslations) return;

    const d1 = t("doYouHaveAnyVisitorsOnSite");
    const d2 = t("areAllYourVisitorsSafe");
    const d3 = t("howCanIHelp");
    if (!d1 || !d2 || !d3) return;

    // Keep prior-language defaults so a later DB reload can still be recognized.
    const prev = previousVisitorDefaultsRef.current;
    (
      [
        "doYouHaveAnyVisitorsOnSite",
        "areAllYourVisitorsSafe",
        "howCanIHelp",
      ] as VisitorQuestionKey[]
    ).forEach((key) => {
      const previous = prev[key];
      if (previous) knownVisitorDefaultsRef.current[key].add(previous);
      for (const value of getCachedValuesForKey(key)) {
        const trimmed = value.trim();
        if (trimmed) knownVisitorDefaultsRef.current[key].add(trimmed);
      }
    });

    knownVisitorDefaultsRef.current.doYouHaveAnyVisitorsOnSite.add(d1.trim());
    knownVisitorDefaultsRef.current.areAllYourVisitorsSafe.add(d2.trim());
    knownVisitorDefaultsRef.current.howCanIHelp.add(d3.trim());

    setVisitorSafetyCheckQuestion1(d1);
    setVisitorSafetyCheckQuestion2(d2);
    setVisitorSafetyCheckQuestion3(d3);

    previousVisitorDefaultsRef.current = {
      doYouHaveAnyVisitorsOnSite: d1,
      areAllYourVisitorsSafe: d2,
      howCanIHelp: d3,
    };
    // Only when language identity changes — not on every new `t` function identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, languageId, isLoadingTranslations]);

  // If Settings loads saved questions after language sync (or visitor defaults arrive
  // later from the API), re-translate any values that are known defaults.
  useEffect(() => {
    if (isLoadingTranslations) return;

    const syncDefaultQuestion = (
      currentValue: string,
      key: VisitorQuestionKey,
      setter: (value: string) => void,
    ) => {
      const translatedDefault = getTranslatedDefaultVisitorQuestion(key);
      if (!translatedDefault) return;

      for (const value of getCachedValuesForKey(key)) {
        const trimmed = value.trim();
        if (trimmed) knownVisitorDefaultsRef.current[key].add(trimmed);
      }
      const english = getEnglishValue(key);
      if (english) knownVisitorDefaultsRef.current[key].add(english.trim());
      knownVisitorDefaultsRef.current[key].add(translatedDefault.trim());

      if (!isDefaultVisitorQuestionText(currentValue, key)) {
        return;
      }
      if (currentValue !== translatedDefault) {
        setter(translatedDefault);
      }
    };

    syncDefaultQuestion(
      visitorSafetyCheckQuestion1,
      "doYouHaveAnyVisitorsOnSite",
      setVisitorSafetyCheckQuestion1,
    );
    syncDefaultQuestion(
      visitorSafetyCheckQuestion2,
      "areAllYourVisitorsSafe",
      setVisitorSafetyCheckQuestion2,
    );
    syncDefaultQuestion(
      visitorSafetyCheckQuestion3,
      "howCanIHelp",
      setVisitorSafetyCheckQuestion3,
    );
  }, [
    language,
    languageId,
    isLoadingTranslations,
    getTranslatedDefaultVisitorQuestion,
    getCachedValuesForKey,
    getEnglishValue,
    isDefaultVisitorQuestionText,
    visitorSafetyCheckQuestion1,
    visitorSafetyCheckQuestion2,
    visitorSafetyCheckQuestion3,
  ]);

  useEffect(() => {
    const syncDefaultSosMessage = (
      currentValue: string,
      isDefault: (value: string) => boolean,
      getTranslated: () => string,
      setter: (value: string) => void,
    ) => {
      if (!currentValue || isDefault(currentValue)) {
        const translated = getTranslated();
        if (currentValue !== translated) {
          setter(translated);
        }
      }
    };

    syncDefaultSosMessage(
      sosInitiatorMessage,
      isDefaultSosInitiatorMessage,
      () => t("defaultSosInitiatorMessage"),
      setSosInitiatorMessage,
    );
    syncDefaultSosMessage(
      sosAllRespondersMessage,
      isDefaultSosAllRespondersMessage,
      () => t("defaultSosAllRespondersMessage"),
      setSosAllRespondersMessage,
    );
  }, [
    language,
    t,
    isDefaultSosInitiatorMessage,
    isDefaultSosAllRespondersMessage,
    sosInitiatorMessage,
    sosAllRespondersMessage,
  ]);

  // Incident/SOS channel dropdowns removed (now configured under Integrations)

  const buildDefaultIntegrationsConfig = useCallback(
    (_teamId?: string): IntegrationsConfig => ({
      office365: { enabled: !!filterEnabled },
      location: {
        source: filterEnabled ? "office365" : null,
      },
      phone: {
        source: null,
      },
      channels: {
        sms: {
          enabled: true,
          optInRequired: false,
          events: { incident: true, sos: true, incidentFollowUp: true },
          sms: {
            messageFormat:
              smsInfoDisplayOption === "displayFullMessage"
                ? "displayFullMessage"
                : "includeHyperlink",
            preferredNumber: (phoneNumberField || "businessPhones") as any,
          },
        },
        whatsapp: {
          enabled: true,
          optInRequired: false,
          events: { incident: true, sos: true, incidentFollowUp: true },
        },
        email: {
          enabled: true,
          optInRequired: false,
          events: { incident: true, sos: true, incidentFollowUp: true },
        },
        voice: {
          enabled: true,
          optInRequired: false,
          events: { incident: true, sos: true, incidentFollowUp: true },
        },
      },
      userConsent: {
        message:
          DEFAULT_CONSENT_MESSAGE,
      },
    }),
    [
      filterEnabled,
      phoneNumberField,
      smsInfoDisplayOption,
    ],
  );

  const normalizeIntegrationsConfig = useCallback(
    (config: IntegrationsConfig): IntegrationsConfig => {
      const normalizeChannel = (
        id: IntegrationChannelId,
        channel: IntegrationsConfig["channels"][IntegrationChannelId] | undefined,
      ) => {
        // New channels for existing tenants: first-time defaults all event
        // checkboxes to true when the channel/events were never saved.
        const firstTimeEventDefaults = false;
        const eventOrDefault = (value: boolean | undefined) =>
          value === undefined
            ? firstTimeEventDefaults
              ? true
              : false
            : !!value;

        return {
        enabled: !!channel?.enabled,
        optInRequired:
          channel?.optInRequired === undefined
            ? false
            : !!channel.optInRequired,
        events: {
          incident: eventOrDefault(channel?.events?.incident),
          sos: eventOrDefault(channel?.events?.sos),
          incidentFollowUp: eventOrDefault(channel?.events?.incidentFollowUp),
        },
        ...(id === "sms"
          ? {
              sms: {
                messageFormat:
                  channel?.sms?.messageFormat === "displayFullMessage"
                    ? ("displayFullMessage" as const)
                    : ("includeHyperlink" as const),
                preferredNumber:
                  channel?.sms?.preferredNumber === "mobilePhone" ||
                  channel?.sms?.preferredNumber === "homePhones"
                    ? channel.sms.preferredNumber
                    : ("businessPhones" as const),
              },
            }
          : {}),
      };
      };

      return {
        ...config,
        office365: {
          enabled: !!config.office365?.enabled,
        },
        channels: {
          sms: normalizeChannel("sms", config.channels?.sms),
          whatsapp: normalizeChannel("whatsapp", config.channels?.whatsapp),
          email: normalizeChannel("email", config.channels?.email),
          voice: normalizeChannel("voice", config.channels?.voice),
        },
        location: {
          source:
            config.location?.source === "office365" ||
            config.location?.source === "manual"
              ? config.location.source
              : config.office365?.enabled || filterEnabled
                ? "office365"
                : null,
        },
        phone: {
          source:
            config.phone?.source === "office365" ||
            config.phone?.source === "spreadsheet"
              ? config.phone.source
              : null,
        },
        userConsent: {
          message:
            config.userConsent?.message ||
            DEFAULT_CONSENT_MESSAGE,
        },
      };
    },
    [filterEnabled],
  );

  const parseIntegrationsConfig = useCallback((raw: any): IntegrationsConfig | null => {
    try {
      if (raw == null) return null;
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!parsed || typeof parsed !== "object") return null;
      if (!parsed.office365 || !parsed.channels) return null;
      return normalizeIntegrationsConfig(parsed as IntegrationsConfig);
    } catch {
      return null;
    }
  }, [normalizeIntegrationsConfig]);

  const [integrationsConfig, setIntegrationsConfig] =
    useState<IntegrationsConfig>(() =>
      buildDefaultIntegrationsConfig(props?.teamId),
    );
  const [openIntegrationConfigPanel, setOpenIntegrationConfigPanel] = useState<
    null | "office365" | "userConsent" | IntegrationChannelId
  >(null);
  const [integrationPanelDraft, setIntegrationPanelDraft] =
    useState<IntegrationsConfig | null>(null);
  const [consentStats, setConsentStats] = useState<Record<
    IntegrationChannelId,
    ConsentChannelStats
  > | null>(null);
  const [consentEligibleIds, setConsentEligibleIds] = useState<{
    phone: string[];
    email: string[];
  }>({ phone: [], email: [] });
  const [consentStatsLoading, setConsentStatsLoading] = useState(false);
  const [integrationPanelFieldErrors, setIntegrationPanelFieldErrors] =
    useState<PanelFieldErrors>({});
  const [integrationPanelNotificationError, setIntegrationPanelNotificationError] =
    useState<string | null>(null);
  const [integrationPanelSaving, setIntegrationPanelSaving] = useState(false);
  const integrationsListScrollRef = useRef<HTMLDivElement | null>(null);
  const integrationsListScrollTopRef = useRef(0);
  const restoreIntegrationsScrollPendingRef = useRef(false);
  const [consentSending, setConsentSending] = useState(false);

  // Keep Integrations list scroll when toggles update state (Fluent Switch can scrollIntoView).
  useLayoutEffect(() => {
    if (!restoreIntegrationsScrollPendingRef.current) return;
    if (selectedSection !== "integrations") {
      restoreIntegrationsScrollPendingRef.current = false;
      return;
    }
    const el = integrationsListScrollRef.current;
    const top = integrationsListScrollTopRef.current;
    if (el) el.scrollTop = top;
    restoreIntegrationsScrollPendingRef.current = false;
    const t1 = window.requestAnimationFrame(() => {
      if (integrationsListScrollRef.current) {
        integrationsListScrollRef.current.scrollTop = top;
      }
    });
    const t2 = window.setTimeout(() => {
      if (integrationsListScrollRef.current) {
        integrationsListScrollRef.current.scrollTop = top;
      }
    }, 0);
    return () => {
      window.cancelAnimationFrame(t1);
      window.clearTimeout(t2);
    };
  }, [integrationsConfig, filterEnabled, selectedSection]);
  const [consentStatusDialog, setConsentStatusDialog] = useState<{
    channel: IntegrationChannelId;
  } | null>(null);
  const [consentPreviewOpen, setConsentPreviewOpen] = useState(false);
  const consentMessageTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const CONSENT_MESSAGE_MAX_LENGTH = 500;

  const resizeConsentMessageTextarea = useCallback(() => {
    const el = consentMessageTextareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const maxHeight = 160;
    const next = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    if (openIntegrationConfigPanel !== "userConsent") return;
    resizeConsentMessageTextarea();
  }, [
    openIntegrationConfigPanel,
    integrationPanelDraft?.userConsent?.message,
    resizeConsentMessageTextarea,
  ]);

  const [subscriptionUsage, setSubscriptionUsage] =
    useState<SubscriptionUsage | null>(null);
  const [openLocationConfigDialog, setOpenLocationConfigDialog] =
    useState<boolean>(false);
  const [manualLocationDraft, setManualLocationDraft] = useState<
    ManualLocation[]
  >([]);
  const [manualLocationCountry, setManualLocationCountry] = useState("");
  const [manualLocationCountryCode, setManualLocationCountryCode] =
    useState("");
  const [manualLocationCity, setManualLocationCity] = useState("");
  const [manualLocationState, setManualLocationState] = useState<string | null>(
    null,
  );
  const [editingManualLocationIndex, setEditingManualLocationIndex] =
    useState<number | null>(null);
  const [availableCountries, setAvailableCountries] = useState<
    Array<{ name: string; code: string }>
  >([]);
  const [locationConfigCities, setLocationConfigCities] = useState<
    LocationConfigCity[]
  >([]);
  const [isLoadingCountries, setIsLoadingCountries] = useState(false);
  const [isLoadingLocationCities, setIsLoadingLocationCities] = useState(false);
  const [isLoadingManualLocations, setIsLoadingManualLocations] =
    useState(false);
  const [isSavingManualLocations, setIsSavingManualLocations] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  // Snapshot of values just saved so reopen before the API finishes still shows updates.
  const pendingSavedSettingsRef = useRef<{
    teamId: string;
    teamPatch: Record<string, any>;
    integrationsConfig: any;
    enableAIGenerateMessage: boolean;
    checkVisitorSafetyCheckbox: boolean;
    visitorSafetyCheckQuestion1: string;
    visitorSafetyCheckQuestion2: string;
    visitorSafetyCheckQuestion3: string;
    enableSOSFollowUps: boolean;
    sosFollowUpCount: number;
    sosFollowUpInterval: number;
    notifyInitiatorIfNoResponse: boolean;
    sosInitiatorMessage: string;
    enableSOSFollowUpsSection2: boolean;
    sosFollowUpCountSection2: number;
    sosFollowUpIntervalSection2: number;
    notifyAllRespondersIfNoResponse: boolean;
    sosAllRespondersMessage: string;
    allowUsersToSendSosRequest: boolean;
    sendEmailChecked: boolean;
  } | null>(null);
  const [deletingManualLocationId, setDeletingManualLocationId] = useState<
    number | null
  >(null);

  // Ensure office365 flag is reflected in integrations JSON (Office365 toggle remains backed by existing flow).
  useEffect(() => {
    setIntegrationsConfig((prev) => {
      const base =
        prev ||
        buildDefaultIntegrationsConfig(currentTeamInfo?.teamId || props?.teamId);
      const currentSource = base.location?.source ?? null;
      const nextSource =
        // Don't override manual selection just because O365 integration is on.
        currentSource === "manual"
          ? "manual"
          : filterEnabled
            ? "office365"
          : !filterEnabled && currentSource === "office365"
            ? null
            : currentSource;

      return {
        ...base,
        office365: { enabled: !!filterEnabled },
        location: {
          source: nextSource,
        },
      };
    });
  }, [
    buildDefaultIntegrationsConfig,
    currentTeamInfo?.teamId,
    filterEnabled,
    props?.teamId,
  ]);

  useEffect(() => {
    let cancelled = false;
    const teamId = currentTeamInfo?.teamId || props?.teamId;
    const userId = props?.userId;
    if (!openSettingModal || !teamId || !userId) return;

    getSubscription(teamId, userId)
      .then((res: any) => {
        if (cancelled) return;
        if (res && typeof res === "object" && ("sms" in res || "voicecall" in res || "whatsapp" in res)) {
          setSubscriptionUsage(res as SubscriptionUsage);
        } else {
          setSubscriptionUsage(null);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setSubscriptionUsage(null);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTeamInfo?.teamId, openSettingModal, props?.teamId, props?.userId]);

  useEffect(() => {
    if (!openLocationConfigDialog) return;

    let cancelled = false;
    setIsLoadingCountries(true);
    setLocationConfigCities([]);

    getLocationConfigCountries()
      .then((countries) => {
        if (cancelled) return;
        setAvailableCountries(countries);
      })
      .catch(() => {
        if (!cancelled) setAvailableCountries([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingCountries(false);
      });

    return () => {
      cancelled = true;
    };
  }, [openLocationConfigDialog]);

  useEffect(() => {
    if (!openLocationConfigDialog) return;

    const countryName = manualLocationCountry.trim();
    const countryCode = manualLocationCountryCode.trim();
    if (!countryName && !countryCode) {
      setLocationConfigCities([]);
      setIsLoadingLocationCities(false);
      return;
    }

    let cancelled = false;
    setIsLoadingLocationCities(true);
    setLocationConfigCities([]);

    getLocationConfigCities({
      countryCode: countryCode || undefined,
      countryName: countryName || undefined,
    })
      .then((cities) => {
        if (!cancelled) setLocationConfigCities(cities);
      })
      .catch(() => {
        if (!cancelled) setLocationConfigCities([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingLocationCities(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    manualLocationCountry,
    manualLocationCountryCode,
    openLocationConfigDialog,
  ]);

  useEffect(() => {
    if (!openLocationConfigDialog) return;

    const tenantId = currentTeamInfo?.tenant_id;
    if (!tenantId) {
      setIsLoadingManualLocations(false);
      setManualLocationDraft([]);
      return;
    }

    let cancelled = false;
    setIsLoadingManualLocations(true);
    getManualLocations(String(tenantId))
      .then((locations) => {
        if (!cancelled) {
          setManualLocationDraft(locations);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setManualLocationDraft([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingManualLocations(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentTeamInfo?.tenant_id, openLocationConfigDialog]);

  const incSelectedTeam = React.useRef("-1");
  const incidentMembers = React.useRef([]);
  const incidentCrudMembers = React.useRef([]);
  const incidentResponseTeam = React.useRef([]);
  const incMemberObjRef = React.useRef({});
  const triggerForPermission = React.useRef("");
  const phoneLegacyConfigRef = React.useRef(false);
  const restoreFocusTargetAttribute = useRestoreFocusTarget();

  const dashboardCtx: any = useContext(DashboardContext);

  let userAadObjId: any = null;
  if (dashboardCtx?.botUserInfo?.user_aadobject_id != null) {
    userAadObjId = dashboardCtx.botUserInfo.user_aadobject_id;
  }

  const getAdminAadObjId = () => {
    if (dashboardCtx?.botUserInfo?.userLicenseDetails?.adminAadObjId != null) {
      return dashboardCtx.botUserInfo.userLicenseDetails.adminAadObjId;
    }
    return null;
  };

  const bindIncMemberDropdown = (
    teamId: string,
    opts?: { skipEnableCheck?: boolean },
  ): Promise<void> => {
    try {
      const teamData = incMemberObjRef.current[teamId];
      if (
        teamData != null &&
        teamData.memberData != null &&
        teamData.memberData.length > 0
      ) {
        setIncMembers(teamData.memberData);
        const superUsers = teamData.superUsers;
        if (superUsers != null) {
          setIncSelectedMembers(superUsers);
        }
        // Load "Who can create/edit/delete incidents" selection from teamData
        const iscreateIncidentUser = teamData.iscreateIncidentUser;
        if (
          iscreateIncidentUser != null &&
          Array.isArray(iscreateIncidentUser)
        ) {
          setIncSelectedCrudMembers(iscreateIncidentUser);
          incidentCrudMembers.current = iscreateIncidentUser;
          incMemberObjRef.current[teamId]["iscreateIncidentUser"] =
            iscreateIncidentUser;
        } else {
          setIncSelectedCrudMembers([]);
          incidentCrudMembers.current = [];
          incMemberObjRef.current[teamId]["iscreateIncidentUser"] = [];
        }
        const selectedTeams = teamData.selectedTeams;
        if (selectedTeams != null) {
          setIncSelectedRespTeams(selectedTeams);
          incidentResponseTeam.current = selectedTeams;
        }
        const emergencyContacts = teamData.emergencyContacts;
        if (emergencyContacts != null) {
          setEmergencyContacts(emergencyContacts);
          setSelectedEmergencyContacts(emergencyContacts);
        }
        if (teamData.usrPhoneField != null && teamData.usrPhoneField !== "") {
          setPhoneNumberField(teamData.usrPhoneField);
        }
        setSettingModalShow(true);
        return Promise.resolve();
      } else {
        // tenant model: admins, SOS contacts and emergency contacts are tenant-wide, so the
        // picker lists every user of the tenant (not only this team)
        const membersAndContactsPromise = getTeamMembersByTeamId(
          teamId,
          userAadObjId,
          undefined,
          "tenant",
        )
          .then(async (memberData: type.membersType[]) => {
            console.log(memberData);
            setIncSelectedMembers([]);
            setIncSelectedCrudMembers([]);
            incSelectedTeam.current = teamId;
            incMemberObjRef.current[teamId]["memberData"] = memberData;
            if (memberData && memberData.length > 0) {
              setIncMembers(memberData);

              const superUsers = memberData.filter((member) => {
                return member.isSuperUser || member.isAdmin;
              });
              if (superUsers && superUsers.length > 0) {
                setIncSelectedMembers(superUsers);
                incidentMembers.current = superUsers;
                incMemberObjRef.current[teamId]["superUsers"] = superUsers;
              } else {
                incidentMembers.current = [];
                incMemberObjRef.current[teamId]["superUsers"] = null;
              }

              // Load "Who can create/edit/delete incidents" from API or default to superUsers
              // Note: This should be loaded from API response similar to superUsers
              // For now, defaulting to superUsers if not available
              const defaultCrudMembers = memberData.filter((member) => {
                return member.iscreateIncidentUser;
              });
              setIncSelectedCrudMembers(defaultCrudMembers as any);
              incidentCrudMembers.current = defaultCrudMembers as any;
              incMemberObjRef.current[teamId]["iscreateIncidentUser"] =
                defaultCrudMembers;
              try {
                const data: any = await getEmergencyContacts(teamId);
                if (
                  data &&
                  data.EMERGENCY_CONTACTS &&
                  data.EMERGENCY_CONTACTS.trim() !== ""
                ) {
                  let emCont = data.EMERGENCY_CONTACTS.split(",")
                    .map((id: string) => id.trim())
                    .filter((id: string) => id);
                  const emergencyContacts = memberData.filter((member) => {
                    return emCont.includes(member.userAadObjId);
                  });
                  setEmergencyContacts(emergencyContacts);
                  setSelectedEmergencyContacts(emergencyContacts);
                  incMemberObjRef.current[teamId]["emergencyContacts"] =
                    emergencyContacts;
                } else {
                  setEmergencyContacts([]);
                  setSelectedEmergencyContacts([]);
                  incMemberObjRef.current[teamId]["emergencyContacts"] = [];
                }
              } catch (err) {
                processError(
                  err,
                  teamId,
                  "",
                  userAadObjId,
                  "error in get Emergency Contacts",
                );
              }
              setSettingModalShow(true);
            }
          })
          .catch((err) => {
            processError(
              err,
              teamId,
              "",
              userAadObjId,
              "error in bindIncMemberDropdown getTeamMembersByTeamId then ",
            );
          });

        const enableCheckPromise = opts?.skipEnableCheck
          ? Promise.resolve()
          : getenablecheck(teamId, userAadObjId)
              .then((data: any) => {
                if (data) {
                  // Use DB value if exists, otherwise use translated default
                  const defaultQ1 = t("doYouHaveAnyVisitorsOnSite");
                  const defaultQ2 = t("areAllYourVisitorsSafe");
                  const defaultQ3 = t("howCanIHelp");

                  const question1 =
                    data.SafetycheckForVisitorsQuestion1 &&
                    data.SafetycheckForVisitorsQuestion1 !== undefined
                      ? translateQuestionIfDefault(
                          data.SafetycheckForVisitorsQuestion1,
                          "doYouHaveAnyVisitorsOnSite",
                        )
                      : defaultQ1;
                  setVisitorSafetyCheckQuestion1(question1);

                  const question2 = data.SafetycheckForVisitorsQuestion2
                    ? translateQuestionIfDefault(
                        data.SafetycheckForVisitorsQuestion2,
                        "areAllYourVisitorsSafe",
                      )
                    : defaultQ2;
                  setVisitorSafetyCheckQuestion2(question2);

                  const question3 = data.SafetycheckForVisitorsQuestion3
                    ? translateQuestionIfDefault(
                        data.SafetycheckForVisitorsQuestion3,
                        "howCanIHelp",
                      )
                    : defaultQ3;
                  setVisitorSafetyCheckQuestion3(question3);
                  setCheckVisitorSafetyCheckbox(
                    data.EnableSafetycheckForVisitors,
                  );
                  setShowVisitorSafetyCheckQuestion(
                    data.EnableSafetycheckForVisitors,
                  );
                }
              })
              .catch((err) => {
                processError(
                  err,
                  teamId,
                  "",
                  userAadObjId,
                  "error in bindIncMemberDropdown getenablecheck ",
                );
              });

        const respTeamsPromise = getNAReapSelectedTeams(teamId, userAadObjId)
          .then((data) => {
            if (data) {
              setIncSelectedRespTeams(data);
              incidentResponseTeam.current = data;
              incMemberObjRef.current[teamId]["selectedTeams"] = data;
            }
          })
          .catch((err) => {
            processError(
              err,
              teamId,
              "",
              userAadObjId,
              "error in bindIncMemberDropdown getNAReapSelectedTeams",
            );
          });

        return Promise.all([
          membersAndContactsPromise,
          enableCheckPromise,
          respTeamsPromise,
        ]).then(() => undefined);
      }
    } catch (err) {
      processError(
        err,
        teamId,
        "",
        userAadObjId,
        "error in bindIncMemberDropdown",
      );
      return Promise.resolve();
    }
  };

  const handleOpenAuditTrail = useCallback(async () => {
    const teamId =
      incSelectedTeam.current && incSelectedTeam.current !== "-1"
        ? incSelectedTeam.current
        : currentTeamInfo?.teamId || props.teamId;
    const userAadObjId = props.userId;
    if (!userAadObjId) {
      return;
    }
    const requestId = ++auditTrailRequestIdRef.current;
    setAuditTrailDialogOpen(true);
    setAuditTrailLoading(true);
    setAuditTrailError(null);
    setAuditTrailRows([]);
    try {
      const membersPromise: Promise<type.membersType[]> =
        incMembers && incMembers.length > 0
          ? Promise.resolve(incMembers)
          : (getTeamMembersByTeamId(teamId, userAadObjId, undefined, "tenant")
              .then((res) => (Array.isArray(res) ? res : []))
              .catch(() => []) as Promise<type.membersType[]>);

      const [membersForLookup, raw] = await Promise.all([
        membersPromise,
        getAuditTrail(teamId, userAadObjId),
      ]);
      if (requestId !== auditTrailRequestIdRef.current) return;

      const list = normalizeAuditTrailPayload(raw);
      const filteredRaw = list.filter((row) => {
        const rawFieldName = auditTrailCellToString(
          pickAuditField(row as Record<string, unknown>, [
            "fieldName",
            "FIELD_NAME",
            "FieldName",
          ]),
        );
        const key = normalizeAuditTrailFieldKey(rawFieldName);
        return (
          key !== "INTEGRATIONCONFIGURE" &&
          key !== "SOSREMINDERAFTERACKNOWLEDGEMENTUPDATEDAT" &&
          key !== "SOSREMINDERBEFOREACKNOWLEDGEMENTUPDATEDAT"
        );
      });

      const normalized = filteredRaw
        .map(mapAuditTrailApiRow)
        .map((r) => applyAuditTrailDisplayFormatting(r, membersForLookup))
        .filter((r) => {
          // Do not display specific internal audit fields
          const normalizedField =
            r.fieldKey || normalizeAuditTrailFieldKey(r.field);
          return (
            normalizedField !== "INTEGRATIONCONFIGURE" &&
            normalizedField !== "SOSREMINDERAFTERACKNOWLEDGEMENTUPDATEDAT" &&
            normalizedField !== "SOSREMINDERBEFOREACKNOWLEDGEMENTUPDATEDAT"
          );
        });
      setAuditTrailRows(normalized);
    } catch (err) {
      if (requestId !== auditTrailRequestIdRef.current) return;
      setAuditTrailError(
        t("auditTrailLoadError") ||
          "Unable to load audit trail. Please try again.",
      );
      processError(
        err,
        teamId,
        "",
        userAadObjId,
        "error loading audit trail",
      );
    } finally {
      if (requestId === auditTrailRequestIdRef.current) {
        setAuditTrailLoading(false);
      }
    }
  }, [currentTeamInfo?.teamId, props.teamId, props.userId, incMembers, t]);

  const beginAuditTrailResize = useCallback(
    (
      key: "field" | "from" | "to" | "updatedBy" | "updatedOn",
      e: React.MouseEvent,
    ) => {
      e.preventDefault();
      e.stopPropagation();
      auditTrailResizeStateRef.current = {
        key,
        startX: e.clientX,
        startWidth: auditTrailColumnWidths[key],
      };

      const onMove = (ev: MouseEvent) => {
        const state = auditTrailResizeStateRef.current;
        if (!state) return;
        const delta = ev.clientX - state.startX;
        const nextWidth = Math.max(120, state.startWidth + delta);
        setAuditTrailColumnWidths((prev) => ({
          ...prev,
          [state.key]: nextWidth,
        }));
      };

      const onUp = () => {
        auditTrailResizeStateRef.current = null;
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    },
    [auditTrailColumnWidths],
  );

  // === Tab components (nested to reuse state/handlers) ===

  const canAccessFullSettings =
    props.teamId != null ? isTeamAdmin === true : isAdminUser;

  const languageMultiSelectOptions = useMemo(
    () =>
      languageOptions.map((option) => ({
        id: option.id,
        label: option.label,
        value: option.value,
        // Keep nativeName separate — never copy English label into grey line.
        nativeName: option.nativeName || "",
      })),
    [languageOptions],
  );

  const languageMultiSelectValue = useMemo(() => {
    if (!currentLanguage) return [];
    const opt = languageOptions.find((o) => o.value === currentLanguage);
    return [
      {
        id: opt?.id ?? currentLanguage,
        label: opt?.label || currentLanguage,
        value: currentLanguage,
        nativeName: opt?.nativeName || "",
      },
    ];
  }, [currentLanguage, languageOptions]);

  const markLanguageDropdownClosed = useCallback(() => {
    languageDropdownOpenRef.current = false;
  }, []);

  const closeLanguageDropdownUi = useCallback(() => {
    const root = languageMultiselectRootRef.current;
    const isExpanded = !!root?.querySelector(
      '.dropdown-container[aria-expanded="true"]',
    );
    if (isExpanded) {
      (root?.querySelector(".dropdown-heading") as HTMLElement | null)?.click();
    }
    markLanguageDropdownClosed();
  }, [markLanguageDropdownClosed]);

  // Render helpers (NOT nested component types) to avoid unmount/remount of the
  // tab subtree on every `Settings` re-render (which closes open dropdowns).
  const renderLanguagePreferenceField = () => (
    <Form.Group className="mb-3">
      <Form.Label id="settings-language-multiselect-label">
        <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          {t("selectLanguage")}
          <Tooltip
            withArrow
            positioning={"after"}
            content={
              <span className="two-line-tooltip">
                {t("selectLanguageTooltip")}
              </span>
            }
            relationship="label"
          >
            <Info16Regular />
          </Tooltip>
        </span>
      </Form.Label>
      <div
        ref={languageMultiselectRootRef}
        className="settings-language-multiselect-wrap"
      >
      <AutoPlacedMultiSelect
        className="settings-language-multiselect"
        fixedMenu
        options={languageMultiSelectOptions}
        value={languageMultiSelectValue}
        hasSelectAll={false}
        closeOnChangedValue={false}
        labelledBy="settings-language-multiselect-label"
        disabled={isLoadingLanguages}
        ClearSelectedIcon={null}
        onMenuToggle={(isOpen: boolean) => {
          // DOM-only — React setState here re-renders Settings and closes the menu.
          languageDropdownOpenRef.current = !!isOpen;
        }}
        filterOptions={(options, filter) => {
          const q = String(filter || "")
            .trim()
            .toLowerCase();
          if (!q) return options;
          return options.filter((opt: any) => {
            const label = String(opt?.label || "").toLowerCase();
            const native = String(opt?.nativeName || "").toLowerCase();
            const value = String(opt?.value || "").toLowerCase();
            return (
              label.includes(q) || native.includes(q) || value.includes(q)
            );
          });
        }}
        ItemRenderer={({ checked, option, onClick, disabled }: any) => {
          const fromList = languageOptions.find(
            (o) =>
              o.value === option?.value ||
              String(o.id) === String(option?.id),
          );
          const english = String(option?.label || fromList?.label || "").trim();
          const native =
            (option?.nativeName && String(option.nativeName).trim()) ||
            (fromList?.nativeName && String(fromList.nativeName).trim()) ||
            english;
          return (
            <div
              className={`item-renderer settings-language-item${checked ? " selected" : ""}${disabled ? " disabled" : ""}`}
              onMouseDown={(e) => {
                // Prevent blur on the MultiSelect container so option clicks
                // do not close the dropdown before selection.
                e.preventDefault();
              }}
              onClick={disabled ? undefined : onClick}
              role="option"
              aria-selected={!!checked}
            >
              <span className="settings-language-check" aria-hidden>
                {checked ? "✓" : ""}
              </span>
              <span className="settings-language-text">
                <span className="settings-language-native">{native}</span>
                {english ? (
                  <span className="settings-language-english">{english}</span>
                ) : null}
              </span>
            </div>
          );
        }}
        valueRenderer={(selected) => {
          if (isLoadingLanguages) {
            return t("selectLanguage");
          }
          if (!selected || selected.length === 0) {
            return t("selectLanguage");
          }
          return selected[0].label;
        }}
        onChange={(selected: any[]) => {
          if (!selected || selected.length === 0) {
            return;
          }
          const last = selected[selected.length - 1];
          const selectedLang = String(last.value || "");

          // Close only after a real selection (do not use closeOnChangedValue —
          // that closes on every parent re-render when `value` is a new array).
          closeLanguageDropdownUi();

          // Draft only — UI language / localStorage / API apply on Save.
          setCurrentLanguage(selectedLang);
          pendingLanguageIdRef.current =
            last.id ??
            languageOptions.find((o) => o.value === selectedLang)?.id ??
            null;
        }}
        disableSearch={false}
        overrideStrings={{
          search: t("search") || "Search",
          selectSomeItems: t("selectLanguage") || "Select language",
          noOptions: (() => {
            const msg = t("noLanguagesFound");
            return msg && msg !== "noLanguagesFound"
              ? msg
              : "No languages found";
          })(),
        }}
        style={{ width: "100%" }}
      />
      </div>
    </Form.Group>
  );

  const renderGeneralTab = () => (
    <>
          {!canAccessFullSettings ? (
            renderLanguagePreferenceField()
          ) : (
          <>
          <Form.Group className="mb-3">
            <div style={{ marginTop: "0px" }}>
              {renderLanguagePreferenceField()}
            </div>

            {/* Check Deployment Status - Admin only */}
            {isAdminUser && (
              <Form.Group className="mb-3">
                <Form.Label>
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    {t("VerifyTeamsAppInstallation(byADGroup)")}
                    <Tooltip
                      withArrow
                      positioning={"after"}
                      content={
                        <span className="two-line-tooltip">
                          {t("VerifyTeamsAppInstallationTooltip")}
                        </span>
                      }
                      relationship="label"
                    >
                      <Info16Regular />
                    </Tooltip>
                  </span>
                </Form.Label>
                <div style={{ marginTop: "8px" }}>
                  <Tooltip
                    content={t("checkDeploymentStatusTooltip")}
                    relationship="label"
                    position="after"
                  >
                    <Button
                      className="collapsible"
                      appearance="secondary"
                      style={{
                        height: "41px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        padding: "0 16px",
                        borderRadius: "6px",
                      }}
                      onClick={(e) => {
                        {
                          setOpen(true);
                        }
                      }}
                    >
                      <CheckmarkCircle20Regular />
                      <span
                        className="spnBtnText"
                        style={{
                          fontSize: "14px",
                          fontWeight: "600",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {t("checkDeploymentStatus")}
                      </span>
                    </Button>
                  </Tooltip>
                </div>
              </Form.Group>
            )}
            <Form.Group className="mb-3" style={{ marginTop: "16px" }}>
              
              <div style={{ marginTop: "8px" }}>
                <Button
                  appearance="secondary"
                  disabled={
                    !props.userId ||
                    !(incSelectedTeam.current !== "-1"
                      ? incSelectedTeam.current
                      : currentTeamInfo?.teamId || props.teamId) ||
                    (incSelectedTeam.current !== "-1"
                      ? incSelectedTeam.current
                      : currentTeamInfo?.teamId || props.teamId) === "-1"
                  }
                  onClick={() => {
                    void handleOpenAuditTrail();
                  }}
                  style={{
                    height: "41px",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                    padding: "0 16px",
                    borderRadius: "6px",
                  }}
                >
                  {t("auditTrail")}
                </Button>
              </div>
            </Form.Group>
          </Form.Group>
          </>
          )}
    </>
  );

  const renderPermissionsTab = () => (
    <>
      {/* tenant model: settings and admins are tenant-wide, so there is no team picker here */}

      <Form.Group className="mb-3">
        <Form.Label id="settings-admin-users-multiselect-label">
          <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {t("selectUsersWhoCanManageSafetyCheckSettings")}
            <Tooltip
              withArrow
              positioning={"after"}
              content={
                <span className="two-line-tooltip">
                  {t("selectUsersWhoCanManageSafetyCheckSettingsTooltip")}
                </span>
              }
              relationship="label"
            >
              <Info16Regular />
            </Tooltip>
          </span>
        </Form.Label>
        <AutoPlacedMultiSelect
          options={incMembers.map((m) => ({
            label: m.title,
            value: m.value || m.userAadObjId,
          }))}
          value={incSelectedMembers.map((m) => ({
            label: m.title,
            value: m.value || m.userAadObjId,
          }))}
          onChange={(selected: any[]) => {
            if (!selected || selected.length === 0) {
              setNotificationText(t("atLeastOneAdminMustBeSelected"));
              setShowNotification(true);
              return;
            }
            const selectedValues = selected.map((s) => s.value);
            const selectedList = incMembers.filter((m) => {
              const memberValue = m.value || m.userAadObjId;
              return selectedValues.includes(memberValue);
            });
            onIncMemberSelectDeselect(selectedList, null);
          }}
          labelledBy="settings-admin-users-multiselect-label"
          valueRenderer={(selected) => {
            if (selected.length === 0) return t("selectUsers");
            return selected.map((s) => s.label).join(", ");
          }}
          disableSearch={false}
          overrideStrings={{
            search: t("search") || "Search",
          }}
          style={{ minWidth: "100%" }}
        />
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label id="settings-crud-users-multiselect-label">
          <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {t("whoCanCreateEditDeleteIncidents")}
            <Tooltip
              withArrow
              positioning={"after"}
              content={
                <span className="two-line-tooltip">
                  {t("whoCanCreateEditDeleteIncidentsTooltip")}
                </span>
              }
              relationship="label"
            >
              <Info16Regular />
            </Tooltip>
          </span>
        </Form.Label>
        <AutoPlacedMultiSelect
          options={incMembers.map((m) => ({
            label: m.title,
            value: m.value || m.userAadObjId,
          }))}
          value={incSelectedCrudMembers.map((m) => ({
            label: m.title,
            value: m.value || m.userAadObjId,
          }))}
          onChange={(selected: any[]) => {
            const selectedList = incMembers.filter((m) =>
              selected.some(
                (s) => s.value === m.value || s.value === m.userAadObjId,
              ),
            );
            onIncCrudMemberSelectDeselect(selectedList, null);
          }}
          labelledBy="settings-crud-users-multiselect-label"
          valueRenderer={(selected) => {
            if (selected.length === 0) return t("selectUsers");
            return selected.map((s) => s.label).join(", ");
          }}
          disableSearch={false}
          overrideStrings={{
            search: t("search") || "Search",
          }}
          style={{ minWidth: "100%" }}
        />
      </Form.Group>

    </>
  );

  const getLocationSource = useCallback((): LocationSource | null => {
    const source = integrationsConfig?.location?.source;
    // Manual selection should win even if Office 365 integration is enabled.
    if (source === "manual") return "manual";

    // If Office 365 integration is enabled and no manual choice is selected,
    // default to Office 365.
    if (filterEnabled) return "office365";

    // If Office 365 integration is off, do not pre-select Office 365 even if
    // older saved config still has location.source = "office365".
    if (source === "office365") return null;
    return null;
  }, [filterEnabled, integrationsConfig?.location?.source]);

  const updateLocationConfig = useCallback(
    (source: LocationSource | null) => {
      const resolvedTenantId = String(
        currentTeamInfo?.tenant_id ||
          dashboardCtx?.botUserInfo?.tenantid ||
          dashboardCtx?.botUserInfo?.tenant_id ||
          "",
      ).trim();
      const resolvedTeamId = String(
        currentTeamInfo?.teamId || props?.teamId || "",
      ).trim();
      // Location source is tenant-scoped (INTEGRATION_CONFIGURE saved per tenant).
      if (resolvedTenantId) {
        writeTenantLocationSource(resolvedTenantId, source);
      } else if (resolvedTeamId) {
        writeTeamLocationSource(resolvedTeamId, source);
      }
      setIntegrationsConfig((prev) => {
        const base =
          prev ||
          buildDefaultIntegrationsConfig(currentTeamInfo?.teamId || props?.teamId);

        return {
          ...base,
          location: {
            source,
          },
        };
      });
    },
    [
      buildDefaultIntegrationsConfig,
      currentTeamInfo?.teamId,
      currentTeamInfo?.tenant_id,
      dashboardCtx?.botUserInfo?.tenant_id,
      dashboardCtx?.botUserInfo?.tenantid,
      props?.teamId,
    ],
  );

  const selectOffice365LocationSource = useCallback(() => {
    if (isRefTokenPresent) {
      saveFilterChecked(incSelectedTeam.current, 1);
      setFilterChecked(true);
      updateLocationConfig("office365");
      return;
    }

    triggerForPermission.current = "Filter";
    setOpenPermissionDialog(true);
  }, [isRefTokenPresent, updateLocationConfig]);

  const selectManualLocationSource = useCallback(() => {
    updateLocationConfig("manual");
  }, [updateLocationConfig]);

  const getPhoneSource = useCallback((): PhoneSource | null => {
    const source = integrationsConfig?.phone?.source;
    if (source === "spreadsheet") return "spreadsheet";
    if (source === "office365") return "office365";
    return null;
  }, [integrationsConfig?.phone?.source]);

  /**
   * Apply integrations config from DB. Legacy configs (no phone.key) with Graph
   * permission are migrated to phone.source=office365 in draft so the Phone
   * Numbers UI matches consent stats (and Save persists the source).
   */
  const applyIntegrationsConfigFromRaw = useCallback(
    (rawIntegrationConfig: unknown, teamId: string) => {
      const isLegacy = isLegacyPhoneConfig(rawIntegrationConfig);
      phoneLegacyConfigRef.current = isLegacy;
      const fromDb = parseIntegrationsConfig(rawIntegrationConfig);
      if (!fromDb) {
        phoneLegacyConfigRef.current = false;
        setIntegrationsConfig(buildDefaultIntegrationsConfig(teamId));
        return;
      }

      const hasExplicitSource =
        fromDb.phone?.source === "spreadsheet" ||
        fromDb.phone?.source === "office365";

      if (isLegacy && isRefTokenPresent && !hasExplicitSource) {
        const migrated = {
          ...fromDb,
          phone: { source: "office365" as PhoneSource },
        };
        writeTeamPhoneSource(teamId, "office365");
        phoneLegacyConfigRef.current = false;
        setIntegrationsConfig(migrated);
        return;
      }

      setIntegrationsConfig(fromDb);
    },
    [
      buildDefaultIntegrationsConfig,
      isRefTokenPresent,
      parseIntegrationsConfig,
    ],
  );

  const updatePhoneConfig = useCallback(
    (source: PhoneSource | null) => {
      phoneLegacyConfigRef.current = false;
      const resolvedTeamId = String(
        currentTeamInfo?.teamId || props?.teamId || "",
      ).trim();
      if (resolvedTeamId) {
        writeTeamPhoneSource(resolvedTeamId, source);
      }
      setIntegrationsConfig((prev) => {
        const base =
          prev ||
          buildDefaultIntegrationsConfig(currentTeamInfo?.teamId || props?.teamId);
        return {
          ...base,
          phone: {
            source,
          },
        };
      });
    },
    [buildDefaultIntegrationsConfig, currentTeamInfo?.teamId, props?.teamId],
  );

  const selectOffice365PhoneSource = useCallback(() => {
    if (isRefTokenPresent) {
      updatePhoneConfig("office365");
      return;
    }
    triggerForPermission.current = "Phone";
    setOpenPermissionDialog(true);
  }, [isRefTokenPresent, updatePhoneConfig]);

  const selectSpreadsheetPhoneSource = useCallback(() => {
    updatePhoneConfig("spreadsheet");
  }, [updatePhoneConfig]);

  // Legacy configs lack phone.source; once Graph permission is known, migrate
  // draft to office365 so Phone Numbers UI matches consent denominator.
  useEffect(() => {
    if (!isRefTokenPresent) return;
    if (!phoneLegacyConfigRef.current) return;
    const source = integrationsConfig?.phone?.source;
    if (source === "spreadsheet" || source === "office365") {
      phoneLegacyConfigRef.current = false;
      return;
    }
    updatePhoneConfig("office365");
  }, [
    isRefTokenPresent,
    integrationsConfig?.phone?.source,
    updatePhoneConfig,
  ]);

  const handlePhoneExport = useCallback(async () => {
    const tenantId = String(currentTeamInfo?.tenant_id || "").trim();
    if (!tenantId) {
      setNotificationText(
        t("phoneExportFailed") || "Unable to export phone numbers for this team.",
      );
      setShowNotification(true);
      return;
    }

    setPhoneExportLoading(true);
    try {
      const users = await exportUserPhones(tenantId);
      const rows = [
        ["User Name", "User ID", "Email", "Phone Number"],
        ...users.map((user) => [
          user.userName || "",
          user.userAadObjId || "",
          user.email || "",
          user.phoneNumber || "",
        ]),
      ];
      const worksheet = XLSX.utils.aoa_to_sheet(rows);
      for (let rowIndex = 1; rowIndex < rows.length; rowIndex += 1) {
        for (const columnIndex of [1, 3]) {
          const cellRef = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
          const cell = worksheet[cellRef];
          if (!cell) continue;
          cell.t = "s";
          cell.v = String(cell.v ?? "");
          cell.z = "@";
        }
      }
      worksheet["!cols"] = [
        { wch: 24 },
        { hidden: true, wch: 38 },
        { wch: 32 },
        { wch: 16 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Phone Numbers");
      const today = new Date();
      const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      XLSX.writeFile(workbook, `SafetyCheck_EmployeePhoneNumbers_${dateStr}.xlsx`);
      setNotificationText(
        t("phoneExportSuccess") || "Phone numbers exported successfully.",
      );
      setShowNotification(true);
    } catch (error: any) {
      setNotificationText(
        error?.message ||
          t("phoneExportFailed") ||
          "Failed to export phone numbers.",
      );
      setShowNotification(true);
    } finally {
      setPhoneExportLoading(false);
    }
  }, [currentTeamInfo?.tenant_id, t]);

  const parsePhoneImportRows = useCallback((file: File) => {
    const phoneHeaderKeys = new Set(["phone number", "phonenumber", "phone"]);
    const emailHeaderKeys = new Set(["email", "e-mail"]);
    const userIdHeaderKeys = new Set([
      "user id",
      "userid",
      "user_aadobject_id",
      "user aad object id",
      "useraadobjid",
      "aadobjectid",
    ]);
    const findColumnIndex = (headers: string[], keys: Set<string>) =>
      headers.findIndex((header) => keys.has(header));
    const readWorksheetTextValue = (
      worksheet: XLSX.WorkSheet,
      row: number,
      column: number,
    ) => {
      if (column < 0) return "";
      const cellRef = XLSX.utils.encode_cell({ r: row, c: column });
      const cell = worksheet[cellRef];
      if (!cell) return "";
      return String(cell.w ?? cell.v ?? "").trim();
    };
    const readWorksheetPhoneValue = (
      worksheet: XLSX.WorkSheet,
      row: number,
      column: number,
    ) => {
      if (column < 0) return "";
      const cellRef = XLSX.utils.encode_cell({ r: row, c: column });
      const cell = worksheet[cellRef];
      if (!cell) return "";
      if (cell.t === "n") {
        return parsePhoneInput(cell.v);
      }
      return parsePhoneInput(cell.w ?? cell.v ?? "");
    };

    return new Promise<PhoneImportRow[]>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const data = event.target?.result;
          const workbook = XLSX.read(data, { type: "binary" });
          const sheetName = workbook.SheetNames[0];
          const worksheet = workbook.Sheets[sheetName];
          const tableRows = XLSX.utils.sheet_to_json<(string | number)[]>(
            worksheet,
            { header: 1, defval: "", raw: true },
          );
          const headerRow = (tableRows[0] || []).map((header) =>
            String(header).trim().toLowerCase(),
          );
          const emailCol = findColumnIndex(headerRow, emailHeaderKeys);
          const userIdCol = findColumnIndex(headerRow, userIdHeaderKeys);
          const phoneCol = findColumnIndex(headerRow, phoneHeaderKeys);

          const normalizedRows = tableRows.slice(1).map((_, index) => {
            const sheetRow = index + 1;
            return {
              email: readWorksheetTextValue(worksheet, sheetRow, emailCol),
              userAadObjId: readWorksheetTextValue(worksheet, sheetRow, userIdCol),
              phoneNumber: readWorksheetPhoneValue(worksheet, sheetRow, phoneCol),
            };
          });

          resolve(
            normalizedRows.filter(
              (row) =>
                row.email || row.userAadObjId || row.phoneNumber,
            ),
          );
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error("Failed to read import file"));
      reader.readAsBinaryString(file);
    });
  }, []);

  const handlePhoneImportFile = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      const tenantId = String(currentTeamInfo?.tenant_id || "").trim();
      const resolvedUserAadObjId = String(
        userAadObjId || props?.userId || "",
      ).trim();

      if (!tenantId) {
        setNotificationText(
          t("phoneImportFailed") || "Unable to import phone numbers for this team.",
        );
        setShowNotification(true);
        return;
      }

      setPhoneImportLoading(true);
      try {
        const rows = await parsePhoneImportRows(file);
        if (!rows.length) {
          throw new Error(
            t("phoneImportNoRows") || "No rows found in the imported file.",
          );
        }

        const clientErrors: PhoneImportSummary["errors"] = [];
        const validRows: PhoneImportRow[] = [];

        rows.forEach((row, index) => {
          const hasEmail = Boolean(String(row.email || "").trim());
          const userIdValue = String(row.userAadObjId || "").trim();
          const hasUserId = Boolean(userIdValue);
          const guidPattern =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
          if (
            !hasEmail &&
            hasUserId &&
            (looksLikeScientificNotation(userIdValue) ||
              !guidPattern.test(userIdValue))
          ) {
            clientErrors.push({
              row: index + 2,
              email: row.email,
              userAadObjId: row.userAadObjId,
              error:
                t("phoneImportInvalidUserId") ||
                "User ID looks invalid. Re-export the file and do not edit the User ID column in Excel.",
            });
            return;
          }
          if (!hasEmail && !hasUserId) {
            clientErrors.push({
              row: index + 2,
              email: row.email,
              userAadObjId: row.userAadObjId,
              error:
                t("phoneImportMissingIdentity") ||
                "Row must include Email or User ID",
            });
            return;
          }

          if (isPhoneNumberEmpty(row.phoneNumber)) {
            return;
          }

          const validation = validatePhoneNumber(row.phoneNumber);
          if (!validation.valid) {
            clientErrors.push({
              row: index + 2,
              email: row.email,
              userAadObjId: row.userAadObjId,
              error: validation.error,
            });
            return;
          }
          validRows.push({
            ...row,
            phoneNumber: validation.normalized,
          });
        });

        if (!validRows.length) {
          setNotificationText(
            t("phoneImportNoValidRows") ||
              "No phone numbers to import. Fill in the Phone Number column for users you want to update.",
          );
          setShowNotification(true);
          return;
        }

        const summary = await importUserPhonesInBatches(
          tenantId,
          resolvedUserAadObjId,
          validRows,
        );
        summary.errors = [...clientErrors, ...(summary.errors || [])];
        summary.invalid += clientErrors.length;
        if (summary.updated > 0) {
          setNotificationText(
            t("phoneImportSuccess") || "Phone numbers imported successfully.",
          );
          setShowNotification(true);
        }

        try {
          localStorageCache.delete("userPhoneData", {
            userId: props?.userId,
            teamId: currentTeamInfo?.teamId,
          });
        } catch {
          // ignore cache clear errors
        }
      } catch (error: any) {
        // Generic failures (no specific server-provided reason) should always
        // show the localized message instead of the raw fallback error text.
        const isGenericFailure = !error?.code || error.code === "GENERIC";
        const message = isGenericFailure
          ? t("phoneImportFailed") || error?.message
          : error?.message || t("phoneImportFailed");
        setNotificationText(message || "Failed to import phone numbers.");
        setShowNotification(true);
      } finally {
        setPhoneImportLoading(false);
      }
    },
    [
      currentTeamInfo?.teamId,
      currentTeamInfo?.tenant_id,
      parsePhoneImportRows,
      props?.userId,
      t,
      userAadObjId,
    ],
  );

  const openManualLocationConfigDialog = useCallback(() => {
    setManualLocationDraft([]);
    setManualLocationCountry("");
    setManualLocationCountryCode("");
    setManualLocationCity("");
    setManualLocationState(null);
    setEditingManualLocationIndex(null);
    setOpenLocationConfigDialog(true);
  }, []);

  const resetManualLocationForm = useCallback(() => {
    setManualLocationCountry("");
    setManualLocationCountryCode("");
    setManualLocationCity("");
    setManualLocationState(null);
    setEditingManualLocationIndex(null);
  }, []);

  const manualCountryMultiSelectOptions = useMemo(
    () =>
      availableCountries.map((country) => ({
        label: country.name,
        value: country.code || country.name,
        name: country.name,
        code: country.code,
      })),
    [availableCountries],
  );

  const manualCountrySelectValue = useMemo(() => {
    if (!manualLocationCountry.trim()) return [];
    return [
      {
        label: manualLocationCountry,
        value: manualLocationCountryCode || manualLocationCountry,
        name: manualLocationCountry,
        code: manualLocationCountryCode,
      },
    ];
  }, [manualLocationCountry, manualLocationCountryCode]);

  const citiesForSelectedManualCountry = useMemo(() => {
    return locationConfigCities
      .map((city) => {
        const cityName = String(city.cityName || "").trim();
        const state =
          city.state != null && String(city.state).trim() !== ""
            ? String(city.state).trim()
            : null;
        const countryCode =
          String(city.countryCode || "").trim() ||
          manualLocationCountryCode.trim() ||
          manualLocationCountry.trim();
        return {
          label: formatCityWithState(cityName, state),
          value: manualCityOptionValue(countryCode, cityName, state),
          cityName,
          state,
        };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [
    locationConfigCities,
    manualLocationCountry,
    manualLocationCountryCode,
  ]);

  const manualCountryRequiresCitySearch =
    citiesForSelectedManualCountry.length > CITY_SEARCH_THRESHOLD;

  const manualCitySelectValue = useMemo(() => {
    if (!manualLocationCity.trim()) return [];
    return [
      {
        label: formatCityWithState(manualLocationCity, manualLocationState),
        value: manualCityOptionValue(
          manualLocationCountryCode || manualLocationCountry,
          manualLocationCity,
          manualLocationState,
        ),
        cityName: manualLocationCity,
        state: manualLocationState,
      },
    ];
  }, [
    manualLocationCity,
    manualLocationCountry,
    manualLocationCountryCode,
    manualLocationState,
  ]);

  // Match Weather Alert: for large countries only keep the current selection in
  // `options`; search results come from filterOptions (avoids mounting huge lists).
  const manualCityMultiSelectOptions = useMemo(() => {
    if (!manualCountryRequiresCitySearch) {
      return citiesForSelectedManualCountry;
    }
    return manualCitySelectValue;
  }, [
    citiesForSelectedManualCountry,
    manualCitySelectValue,
    manualCountryRequiresCitySearch,
  ]);

  const filterManualCityOptions = useCallback(
    (
      options: { label: string; value: string }[],
      filter: string,
    ) => {
      const q = filter.trim().toLowerCase();
      if (!manualCountryRequiresCitySearch) {
        if (!q) return options;
        return options.filter((o) => o.label.toLowerCase().includes(q));
      }
      // Large country (>20 cities): require 3+ characters before listing matches.
      // Return [] so the "Type at least 3 characters..." noOptions message shows.
      if (q.length < CITY_SEARCH_MIN_CHARS) {
        return [];
      }
      return citiesForSelectedManualCountry
        .filter((o) => o.label.toLowerCase().includes(q))
        .slice(0, 100);
    },
    [citiesForSelectedManualCountry, manualCountryRequiresCitySearch],
  );

  const saveManualLocationRow = useCallback(() => {
    const country = manualLocationCountry.trim();
    const city = manualLocationCity.trim();
    const state = String(manualLocationState || "").trim() || null;
    if (!country || !city) return;

    setManualLocationDraft((prev) => {
      const duplicateIndex = prev.findIndex(
        (location, index) =>
          index !== editingManualLocationIndex &&
          location.country.toLowerCase() === country.toLowerCase() &&
          location.city.toLowerCase() === city.toLowerCase() &&
          String(location.state || "").toLowerCase() ===
            String(state || "").toLowerCase(),
      );

      if (duplicateIndex >= 0) return prev;

      if (editingManualLocationIndex != null) {
        return prev.map((location, index) =>
          index === editingManualLocationIndex
            ? {
                ...location,
                country,
                city,
                state,
              }
            : location,
        );
      }

      return [...prev, { country, city, state }];
    });
    resetManualLocationForm();
  }, [
    editingManualLocationIndex,
    manualLocationCity,
    manualLocationCountry,
    manualLocationState,
    resetManualLocationForm,
  ]);

  const saveManualLocationDialog = useCallback(async () => {
    const tenantId = String(currentTeamInfo?.tenant_id || "").trim();
    if (!tenantId) {
      setNotificationText("tenantId is required");
      setShowNotification(true);
      return;
    }

    setIsSavingManualLocations(true);
    try {
      await saveManualLocations(tenantId, manualLocationDraft, props?.userId);
      const resolvedTeamId = String(
        currentTeamInfo?.teamId || props?.teamId || "",
      ).trim();
      writeManualLocationsCache(
        resolvedTeamId,
        tenantId,
        manualLocationDraft,
      );
      updateLocationConfig("manual");
      setOpenLocationConfigDialog(false);
      resetManualLocationForm();
    } catch (err: any) {
      setNotificationText(
        err?.message || "Failed to save manual locations",
      );
      setShowNotification(true);
    } finally {
      setIsSavingManualLocations(false);
    }
  }, [
    currentTeamInfo?.tenant_id,
    manualLocationDraft,
    props?.userId,
    resetManualLocationForm,
    updateLocationConfig,
  ]);

  const deleteManualLocationRow = useCallback(
    async (location: ManualLocation, index: number) => {
      const tenantId = String(currentTeamInfo?.tenant_id || "").trim();
      const resolvedTeamId = String(
        currentTeamInfo?.teamId || props?.teamId || "",
      ).trim();

      if (location.id == null) {
        setManualLocationDraft((prev) => {
          const next = prev.filter((_, rowIndex) => rowIndex !== index);
          writeManualLocationsCache(resolvedTeamId, tenantId, next);
          return next;
        });
        if (editingManualLocationIndex === index) {
          resetManualLocationForm();
        }
        return;
      }

      setDeletingManualLocationId(location.id);
      try {
        await deleteManualLocation(location.id);
        setManualLocationDraft((prev) => {
          const next = prev.filter((_, rowIndex) => rowIndex !== index);
          writeManualLocationsCache(resolvedTeamId, tenantId, next);
          return next;
        });
        if (editingManualLocationIndex === index) {
          resetManualLocationForm();
        }
      } catch (err: any) {
        setNotificationText(
          err?.message || "Failed to delete manual location",
        );
        setShowNotification(true);
      } finally {
        setDeletingManualLocationId(null);
      }
    },
    [
      currentTeamInfo?.teamId,
      currentTeamInfo?.tenant_id,
      editingManualLocationIndex,
      props?.teamId,
      resetManualLocationForm,
    ],
  );

  const renderLocationCard = ({
    title,
    description,
    icon,
    selected,
    onSelect,
    action,
    radioGroupName = "locationSource",
    actionPlacement = "right",
  }: {
    title: string;
    description: string;
    icon: React.ReactNode;
    selected: boolean;
    onSelect: () => void;
    action?: React.ReactNode;
    radioGroupName?: string;
    actionPlacement?: "right" | "below";
  }) => (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      style={{
        display: "flex",
        alignItems: actionPlacement === "below" ? "flex-start" : "center",
        justifyContent:
          actionPlacement === "below" ? "flex-start" : "space-between",
        gap: 16,
        border: selected ? "1px solid #8f7bd9" : "1px solid #e6e6e6",
        borderRadius: 8,
        padding: "18px 16px",
        marginBottom: 14,
        background: tokens.colorNeutralBackground1,
        cursor: "pointer",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 14, flex: 1 }}>
        <input
          type="radio"
          name={radioGroupName}
          checked={selected}
          onChange={onSelect}
          aria-label={title}
          style={{ marginTop: 5 }}
        />
        <div
          aria-hidden="true"
          style={{
            width: 34,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#5b3fd6",
            flexShrink: 0,
          }}
        >
          {icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: tokens.colorNeutralForeground1 }}>
            {title}
          </div>
          <div style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginTop: 4 }}>
            {description}
          </div>
          {actionPlacement === "below" && action ? (
            <div
              style={{
                display: "flex",
                gap: 8,
                flexWrap: "wrap",
                marginTop: 14,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {action}
            </div>
          ) : null}
        </div>
      </div>
      {actionPlacement === "right" ? <div>{action}</div> : null}
    </div>
  );

  const renderLocationTab = () => {
    const selectedSource = getLocationSource();

    return (
      <div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 16px",
            borderRadius: 6,
            background: tokens.colorNeutralBackground3,
            color: tokens.colorNeutralForeground1,
            border: "1px solid " + tokens.colorNeutralStroke1,
            marginBottom: 24,
          }}
        >
          <Info16Regular />
          <span style={{ fontSize: 13 }}>
            {t("locationSettingsHelp") ||
              "Use locations to filter incident recipients and configure emergency contacts by country or city."}
          </span>
        </div>

        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 14 }}>
          {t("chooseLocationSource") ||
            "Choose how you want to get locations for your users."}
        </div>

        {renderLocationCard({
          title: t("getFromOffice365") || "Get from Office 365",
          description:
            t("getFromOffice365Description") ||
            "To get from Office 365, we prompt the users to grant permissions, and once done, we display their country and city.",
          icon: (
            <img
              src={office365Icon}
              alt=""
              style={{ width: 28, height: 28, objectFit: "contain" }}
            />
          ),
          selected: selectedSource === "office365",
          onSelect: selectOffice365LocationSource,
          action:
            selectedSource === "office365" ? (
              <Button
                type="button"
                appearance="secondary"
                icon={<SettingsRegular />}
                onClick={selectOffice365LocationSource}
              >
                {filterEnabled
                  ? t("enabled") || "Enabled"
                  : t("enableIntegration") || "Enable Integration"}
              </Button>
            ) : null,
        })}

        {renderLocationCard({
          title: t("getFromUsers") || "Get from users",
          description:
            t("getFromUsersDescription") ||
            "Users will select their country and city from locations configured by the organization.",
          icon: <Location24Regular />,
          selected: selectedSource === "manual",
          onSelect: selectManualLocationSource,
          action:
            selectedSource === "manual" ? (
              <Button
                type="button"
                appearance="secondary"
                icon={<SettingsRegular />}
                onClick={openManualLocationConfigDialog}
              >
                {t("configure") || "Configure"}
              </Button>
            ) : null,
        })}

      </div>
    );
  };

  const renderPhoneNumbersTab = () => {
    const selectedSource = getPhoneSource();

    return (
      <div>
        <input
          ref={phoneImportInputRef}
          type="file"
          accept=".xlsx,.xls"
          style={{ display: "none" }}
          onChange={handlePhoneImportFile}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 16px",
            borderRadius: 6,
            background: tokens.colorNeutralBackground3,
            color: tokens.colorNeutralForeground1,
            border: "1px solid " + tokens.colorNeutralStroke1,
            marginBottom: 24,
          }}
        >
          <Info16Regular />
          <span style={{ fontSize: 13 }}>
            {t("phoneNumbersSettingsHelp") ||
              "Phone numbers are used for SMS and WhatsApp notifications."}
          </span>
        </div>

        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 14 }}>
          {t("choosePhoneSource") ||
            "Choose how you want to get phone numbers for your users."}
        </div>

        {renderLocationCard({
          title: t("getPhoneFromOffice365") || "Get from Office 365",
          description:
            t("getPhoneFromOffice365Description") ||
            "We will prompt the admin to grant permission to read phone numbers from Office 365.",
          icon: (
            <img
              src={office365Icon}
              alt=""
              style={{ width: 28, height: 28, objectFit: "contain" }}
            />
          ),
          selected: selectedSource === "office365",
          onSelect: selectOffice365PhoneSource,
          action:
            selectedSource === "office365" ? (
              <Button
                type="button"
                appearance="secondary"
                icon={<SettingsRegular />}
                onClick={(e) => {
                  e.stopPropagation();
                  selectOffice365PhoneSource();
                }}
              >
                {isRefTokenPresent
                  ? t("enabled") || "Enabled"
                  : t("enableIntegration") || "Enable Integration"}
              </Button>
            ) : null,
          radioGroupName: "phoneSource",
        })}

        {renderLocationCard({
          title: t("useSpreadsheetImport") || "Use Spreadsheet import",
          description:
            t("useSpreadsheetImportDescription") ||
            "Export the user list, add phone numbers, and import it back.",
          icon: <DocumentTable24Regular />,
          selected: selectedSource === "spreadsheet",
          onSelect: selectSpreadsheetPhoneSource,
          radioGroupName: "phoneSource",
          actionPlacement: "below",
          action:
            selectedSource === "spreadsheet" ? (
              <>
                <Button
                  type="button"
                  appearance="secondary"
                  icon={
                    phoneExportLoading ? (
                      <Spinner size="tiny" />
                    ) : (
                      <ArrowDownload24Regular />
                    )
                  }
                  disabled={phoneExportLoading || phoneImportLoading}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handlePhoneExport();
                  }}
                >
                  {phoneExportLoading
                    ? t("loading")
                    : t("export") || "Export"}
                </Button>
                <Button
                  type="button"
                  appearance="primary"
                  icon={
                    phoneImportLoading ? (
                      <Spinner size="tiny" />
                    ) : (
                      <ArrowUpload24Regular />
                    )
                  }
                  disabled={phoneExportLoading || phoneImportLoading}
                  onClick={(e) => {
                    e.stopPropagation();
                    phoneImportInputRef.current?.click();
                  }}
                >
                  {phoneImportLoading
                    ? t("loading")
                    : t("import") || "Import"}
                </Button>
              </>
            ) : null,
        })}
      </div>
    );
  };

  const renderLocationConfigDialog = () => {
    if (!openLocationConfigDialog) return null;

    const close = () => {
      setOpenLocationConfigDialog(false);
      resetManualLocationForm();
    };

    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 30,
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <div
          role="presentation"
          aria-hidden="true"
          onClick={close}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(0,0,0,0.16)",
          }}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="location-config-panel-title"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            position: "relative",
            zIndex: 1,
            width: 430,
            maxWidth: "92vw",
            height: "100%",
            background: tokens.colorNeutralBackground1,
            borderLeft: "1px solid #e5e5e5",
            boxShadow: "0 16px 40px rgba(0,0,0,0.18)",
            padding: "24px 22px 30px",
            display: "flex",
            flexDirection: "column",
            overflow: "visible",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              id="location-config-panel-title"
              style={{ flex: 1, fontSize: 20, fontWeight: 700, color: "#111" }}
            >
              {t("configureLocations") || "Configure Locations"}
            </div>
            {/* <Button
              appearance="subtle"
              icon={<Dismiss24Regular />}
              aria-label={t("close")}
              onClick={close}
            /> */}
          </div>

          <div style={{ flex: 1, overflowY: "auto", overflowX: "visible", paddingTop: 16 }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                marginBottom: 18,
                position: "relative",
                zIndex: 2,
              }}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div
                style={{
                  flex: "1 1 0",
                  minWidth: 0,
                }}
              >
                <span
                  id="manual-location-country-select-label"
                  style={{ display: "none" }}
                >
                  {t("selectCountry") || "Select Country"}
                </span>
                <AutoPlacedMultiSelect
                  className="configure-locations-multiselect"
                  options={manualCountryMultiSelectOptions}
                  value={manualCountrySelectValue}
                  onChange={(
                    selected: {
                      label: string;
                      value: string;
                      name?: string;
                      code?: string;
                    }[],
                  ) => {
                    if (!selected || selected.length === 0) {
                      setManualLocationCountry("");
                      setManualLocationCountryCode("");
                      setManualLocationCity("");
                      setManualLocationState(null);
                      return;
                    }
                    const country = selected[selected.length - 1];
                    const name = String(
                      country.name || country.label || "",
                    ).trim();
                    const code = String(
                      country.code ||
                        (availableCountries.find(
                          (c) =>
                            c.name === name ||
                            c.code === country.value,
                        )?.code ?? ""),
                    ).trim();
                    setManualLocationCountry(name || String(country.value));
                    setManualLocationCountryCode(code);
                    setManualLocationCity("");
                    setManualLocationState(null);
                  }}
                  hasSelectAll={false}
                  closeOnChangedValue={true}
                  labelledBy="manual-location-country-select-label"
                  valueRenderer={(selected) => {
                    if (!selected || selected.length === 0) {
                      return isLoadingCountries
                        ? t("loading")
                        : t("selectCountry") || "Select Country";
                    }
                    return selected[0].label;
                  }}
                  disableSearch={false}
                  overrideStrings={{
                    search: t("search") || "Search",
                  }}
                  disabled={isLoadingCountries}
                  style={{ width: "100%" }}
                />
              </div>

              <div
                style={{
                  position: "relative",
                  flex: "1 1 0",
                  minWidth: 0,
                }}
              >
                <span
                  id="manual-location-city-select-label"
                  style={{ display: "none" }}
                >
                  {t("selectCity") || "Select City"}
                </span>
                <AutoPlacedMultiSelect
                  className="configure-locations-multiselect"
                  options={manualCityMultiSelectOptions}
                  value={manualCitySelectValue}
                  onChange={(
                    selected: {
                      label: string;
                      value: string;
                      cityName?: string;
                      state?: string | null;
                    }[],
                  ) => {
                    if (!selected || selected.length === 0) {
                      setManualLocationCity("");
                      setManualLocationState(null);
                      return;
                    }
                    const city = selected[selected.length - 1];
                    const parts = String(city.value || "").split("|");
                    const cityName = String(
                      city.cityName || parts[1] || city.label || "",
                    ).trim();
                    const stateFromValue =
                      parts.length >= 3 ? parts.slice(2).join("|") : "";
                    const state =
                      city.state != null && String(city.state).trim() !== ""
                        ? String(city.state).trim()
                        : stateFromValue || null;
                    setManualLocationCity(cityName);
                    setManualLocationState(state);
                  }}
                  filterOptions={filterManualCityOptions}
                  hasSelectAll={false}
                  labelledBy="manual-location-city-select-label"
                  disabled={
                    !manualLocationCountry.trim() ||
                    isLoadingCountries ||
                    isLoadingLocationCities
                  }
                  overrideStrings={{
                    selectSomeItems: t("selectCity") || "Select City",
                    search: t("search") || "Search",
                    ...(manualCountryRequiresCitySearch
                      ? {
                          noOptions:
                            t("typeAtLeast3CharsToSearchCities") ||
                            "Type at least 3 characters to search for a location.",
                        }
                      : {}),
                  }}
                  valueRenderer={(selected) => {
                    if (isLoadingLocationCities) {
                      return t("loading") || "Loading...";
                    }
                    if (!selected || selected.length === 0) {
                      return t("selectCity") || "Select City";
                    }
                    return selected[0].label;
                  }}
                  disableSearch={false}
                  style={{ width: "100%" }}
                />
              </div>

              <button
                type="button"
                aria-label={t("addLocation") || "Add Location"}
                disabled={
                  !manualLocationCountry.trim() || !manualLocationCity.trim()
                }
                onClick={saveManualLocationRow}
                style={{
                  flexShrink: 0,
                  width: 36,
                  minWidth: 36,
                  height: 36,
                  padding: 0,
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: tokens.colorNeutralBackground3,
                  border: "1px solid " + tokens.colorNeutralStroke1,
                  borderRadius: 6,
                  cursor:
                    !manualLocationCountry.trim() || !manualLocationCity.trim()
                      ? "not-allowed"
                      : "pointer",
                  opacity:
                    !manualLocationCountry.trim() || !manualLocationCity.trim()
                      ? 0.5
                      : 1,
                }}
              >
                <Add20Regular style={{ color: "#616161" }} />
              </button>
            </div>

              {isLoadingManualLocations ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Spinner size="tiny" />
                  <span>{t("loading")}</span>
                </div>
              ) : (
                <div
                  style={{
                    border: "1px solid #e3e0ef",
                    borderRadius: 6,
                    overflow: "hidden",
                    background: tokens.colorNeutralBackground1,
                  }}
                >
                <Table
                  aria-label={t("configureLocations") || "Configure Locations"}
                  style={{ width: "100%", tableLayout: "fixed" }}
                >
                  <TableHeader>
                    <TableRow style={{ background: "#f4efff", height: 42 }}>
                      <TableHeaderCell
                        style={{
                          fontWeight: 700,
                          paddingLeft: 12,
                          width: "calc(50% - 22px)",
                        }}
                      >
                        {t("country") || "Country"}
                      </TableHeaderCell>
                      <TableHeaderCell
                        style={{
                          fontWeight: 700,
                          width: "calc(50% - 22px)",
                        }}
                      >
                        {t("city") || "City"}
                      </TableHeaderCell>
                      <TableHeaderCell
                        style={{
                          width: 44,
                          minWidth: 44,
                          maxWidth: 44,
                          padding: 0,
                        }}
                      />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {manualLocationDraft.map((location, index) => (
                      <TableRow
                        key={`${location.country}-${location.city}-${location.state || ""}-${index}`}
                        style={{ height: 54, borderBottom: "1px solid #e8e8e8" }}
                      >
                        <TableCell
                          style={{
                            paddingLeft: 12,
                            width: "calc(50% - 22px)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {location.country}
                        </TableCell>
                        <TableCell
                          style={{
                            width: "calc(50% - 22px)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {formatCityWithState(location.city, location.state)}
                        </TableCell>
                        <TableCell
                          style={{
                            width: 44,
                            minWidth: 44,
                            maxWidth: 44,
                            padding: "0 4px 0 0",
                            textAlign: "right",
                            verticalAlign: "middle",
                          }}
                        >
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "flex-end",
                              alignItems: "center",
                            }}
                          >
                          {/* <Button
                            type="button"
                            appearance="subtle"
                            size="small"
                            icon={<Icon.Pencil size={15} />}
                            aria-label={`${t("edit") || "Edit"} ${formatCityWithState(location.city, location.state)}`}
                            onClick={() => {
                              setManualLocationCountry(location.country);
                              setManualLocationCity(location.city);
                              setManualLocationState(location.state ?? null);
                              setEditingManualLocationIndex(index);
                            }}
                          /> */}
                          <Button
                            type="button"
                            appearance="subtle"
                            size="small"
                            icon={<Icon.Trash size={15} />}
                            aria-label={`${t("delete") || "Delete"} ${formatCityWithState(location.city, location.state)}`}
                            disabled={deletingManualLocationId === location.id}
                            onClick={() => deleteManualLocationRow(location, index)}
                          />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}

              {!isLoadingManualLocations &&
                manualLocationDraft.length === 0 && (
                <div style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginTop: 12 }}>
                  {t("noLocationsConfigured") || "No locations configured."}
                </div>
              )}

            {!isLoadingManualLocations &&
              manualLocationDraft.length > 0 && (
              <div style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginTop: 12 }}>
                {(t("showingLocationsCount") ||
                  "Showing 1 to {count} of {count} locations").replace(
                  /\{count\}/g,
                  String(manualLocationDraft.length),
                )}
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 12,
              paddingTop: 18,
            }}
          >
              <Button
                type="button"
                appearance="secondary"
                onClick={close}
                style={{ minWidth: 94, height: 36 }}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                appearance="primary"
                onClick={saveManualLocationDialog}
                disabled={isSavingManualLocations || isLoadingManualLocations}
                style={{ minWidth: 94, height: 36 }}
              >
                {isSavingManualLocations ? t("loading") : t("save")}
              </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderIntegrationsTab = () => {
    const canConfigureChannel = (id: IntegrationChannelId) =>
      !!integrationsConfig?.channels?.[id]?.enabled;

    const integrationConfigureButtonIds: Record<
      "office365" | "userConsent" | IntegrationChannelId,
      string
    > = {
      office365: "settings-integration-office365-configure-btn",
      email: "settings-integration-email-configure-btn",
      sms: "settings-integration-sms-configure-btn",
      whatsapp: "settings-integration-whatsapp-configure-btn",
      voice: "settings-integration-voice-configure-btn",
      userConsent: "settings-integration-user-consent-configure-btn",
    };

    const openPanel = (
      panel: "office365" | "userConsent" | IntegrationChannelId,
    ) => {
      const triggerEl = document.getElementById(
        integrationConfigureButtonIds[panel],
      );
      integrationReturnFocusRef.current =
        triggerEl instanceof HTMLElement ? triggerEl : null;
      integrationReturnFocusIdRef.current =
        integrationConfigureButtonIds[panel];
      setIntegrationPanelFieldErrors({});
      setIntegrationPanelNotificationError(null);
      setOpenIntegrationConfigPanel(panel);
      // Start draft from current config so Cancel can discard changes
      if (panel === "voice") {
        setIntegrationPanelDraft({
          ...integrationsConfig,
          channels: {
            ...integrationsConfig.channels,
            voice: {
              ...integrationsConfig.channels.voice,
              events: {
                ...integrationsConfig.channels.voice.events,
                sos: false,
              },
            },
          },
        });
      } else {
        setIntegrationPanelDraft(integrationsConfig);
      }

      if (panel === "userConsent") {
        const tenantId = String(
          currentTeamInfo?.tenant_id ||
            dashboardCtx?.botUserInfo?.tenantid ||
            "",
        ).trim();
        // Until stats load (or if no request has been sent), start with all
        // channels selected so the admin can send with one click.
        setConsentStats(null);
        setConsentEligibleIds({ phone: [], email: [] });
        setConsentStatsLoading(!!tenantId);
        if (tenantId) {
          getUserConsentStats(tenantId)
            .then((stats) => {
              if (!stats) return;
              const phoneIds = Array.isArray((stats as any).phoneEligibleIds)
                ? ((stats as any).phoneEligibleIds as string[])
                    .map((id) => String(id || "").trim())
                    .filter(Boolean)
                : [];
              const emailIds = Array.isArray((stats as any).emailEligibleIds)
                ? ((stats as any).emailEligibleIds as string[])
                    .map((id) => String(id || "").trim())
                    .filter(Boolean)
                : [];
              setConsentEligibleIds({ phone: phoneIds, email: emailIds });
              const channelIds: IntegrationChannelId[] = [
                "sms",
                "whatsapp",
                "voice",
                "email",
              ];
              const channelStats = {} as Record<
                IntegrationChannelId,
                ConsentChannelStats
              >;
              for (const id of channelIds) {
                const s = stats[id];
                channelStats[id] = {
                  optedIn: Number(s?.optedIn || 0),
                  pending: Number(s?.pending || 0),
                  optedOut: Number(s?.optedOut || 0),
                  total: Number(s?.total || 0),
                };
              }
              setConsentStats(channelStats);
            })
            .finally(() => {
              setConsentStatsLoading(false);
            });
        }
      }
    };

    const captureIntegrationsScroll = () => {
      const el = integrationsListScrollRef.current;
      if (el) integrationsListScrollTopRef.current = el.scrollTop;
      restoreIntegrationsScrollPendingRef.current = true;
    };

    const toggleChannelEnabled = (id: IntegrationChannelId, checked: boolean) => {
      captureIntegrationsScroll();
      // Toggle only enables/disables the channel. Configure panel opens
      // only when the user clicks Configure.
      setIntegrationsConfig((prev) => ({
        ...(prev || buildDefaultIntegrationsConfig(currentTeamInfo?.teamId)),
        channels: {
          ...(prev?.channels || {}),
          [id]: {
            ...(prev?.channels?.[id] || {}),
            enabled: checked,
          },
        },
      }));
    };

    // const smsLocked = subscriptionUsage?.sms == null;
    // const whatsappLocked = subscriptionUsage?.whatsapp == null;
    // const voiceLocked = subscriptionUsage?.voicecall == null;

    const smsLocked = false;
    const whatsappLocked = false;
    const voiceLocked = false;
    const configureLabel = t("configure") || "Configure";

    return (
      <div>
        <IntegrationsChannelRow
          title={t("office365")}
          description={t("syncUsersAndDataWithMicrosoft365")}
          iconUrl={office365Icon}
          enabled={!!filterEnabled}
          onToggle={(checked) => {
            captureIntegrationsScroll();
            onFilterCheck({ target: { checked } } as any);
          }}
          onConfigure={() => openPanel("office365")}
          configureButtonId={integrationConfigureButtonIds.office365}
          configureDisabled={!filterEnabled}
          configureLabel={configureLabel}
        />
        <IntegrationsChannelRow
          title={t("email")}
          description={t("sendMessagesViaEmail")}
          iconUrl={emailIcon}
          enabled={!!integrationsConfig?.channels?.email?.enabled}
          onToggle={(checked) => toggleChannelEnabled("email", checked)}
          onConfigure={() => openPanel("email")}
          configureButtonId={integrationConfigureButtonIds.email}
          configureDisabled={!canConfigureChannel("email")}
          configureLabel={configureLabel}
        />
        <IntegrationsChannelRow
          title={t("sms")}
          description={t("sendMessagesViaSms")}
          iconUrl={smsIcon}
          secondaryText={
            subscriptionUsage?.sms?.usedBalance != null
              ? `${subscriptionUsage.sms.usedBalance} ${t("messagesUsed")}`
              : undefined
          }
          locked={!!smsLocked}
          enabled={!!integrationsConfig?.channels?.sms?.enabled}
          onToggle={(checked) => toggleChannelEnabled("sms", checked)}
          onConfigure={() => openPanel("sms")}
          configureButtonId={integrationConfigureButtonIds.sms}
          configureDisabled={!canConfigureChannel("sms")}
          configureLabel={configureLabel}
        />

        <IntegrationsChannelRow
          title={t("whatsapp")}
          description={t("sendMessagesViaWhatsapp")}
          iconUrl={whatsappIcon}
          secondaryText={
            subscriptionUsage?.whatsapp?.usedBalance != null
              ? `${subscriptionUsage.whatsapp.usedBalance} ${t("messagesUsed")}`
              : undefined
          }
          locked={!!whatsappLocked}
          enabled={!!integrationsConfig?.channels?.whatsapp?.enabled}
          onToggle={(checked) => toggleChannelEnabled("whatsapp", checked)}
          onConfigure={() => openPanel("whatsapp")}
          configureButtonId={integrationConfigureButtonIds.whatsapp}
          configureDisabled={!canConfigureChannel("whatsapp")}
          configureLabel={configureLabel}
        />

        <IntegrationsChannelRow
          title={t("voiceCall")}
          description={t("sendAlertsViaVoiceCalls")}
          iconUrl={voiceCallIcon}
          secondaryText={
            subscriptionUsage?.voicecall?.usedBalance != null
              ? `${subscriptionUsage.voicecall.usedBalance} ${t("minutesUsed")}`
              : undefined
          }
          locked={!!voiceLocked}
          enabled={!!integrationsConfig?.channels?.voice?.enabled}
          onToggle={(checked) => toggleChannelEnabled("voice", checked)}
          onConfigure={() => openPanel("voice")}
          configureButtonId={integrationConfigureButtonIds.voice}
          configureDisabled={!canConfigureChannel("voice")}
          configureLabel={configureLabel}
        />

        {ENABLE_DEVICE_INTEGRATIONS && (
          <DeviceIntegrations
            userId={props?.userId}
            teamId={currentTeamInfo?.teamId || props?.teamId}
            Row={IntegrationsChannelRow}
            configureLabel={configureLabel}
          />
        )}

        <IntegrationsChannelRow
          title={(() => {
            const title = t("userConsent");
            return !title || title === "userConsent" ? "User Consent" : title;
          })()}
          description={(() => {
            const desc = t("requestConsentForNotifications");
            const english =
              "Request consent from users to receive notifications via SMS,\nWhatsApp, Email, and Voice Calls.";
            if (!desc || desc === "requestConsentForNotifications") {
              return english;
            }
            // Stale English short copy from before the wording update
            if (desc === "Request consent for notifications") {
              return english;
            }
            // Keep WhatsApp on the next line when the English wording is used.
            if (desc.includes("via SMS, WhatsApp")) {
              return desc.replace("via SMS, WhatsApp", "via SMS,\nWhatsApp");
            }
            return desc;
          })()}
          icon={
            <ShieldPerson20Regular style={{ width: 24, height: 24 }} />
          }
          hideToggle
          onConfigure={() => openPanel("userConsent")}
          configureButtonId={integrationConfigureButtonIds.userConsent}
          configureLabel={configureLabel}
        />
      </div>
    );
  };

  const renderIntegrationConfigSidePanel = () => {
    if (!openIntegrationConfigPanel || !integrationPanelDraft) return null;

    const panel = openIntegrationConfigPanel;

    const close = () => {
      setIntegrationPanelFieldErrors({});
      setIntegrationPanelNotificationError(null);
      closeIntegrationConfigPanel();
    };

    const handleIntegrationPanelKeyDown = (
      e: React.KeyboardEvent<HTMLDivElement>,
    ) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    const isUserConsentPanel = panel === "userConsent";
    const isChannelPanel = panel !== "office365" && panel !== "userConsent";
    const channelId = (isChannelPanel ? panel : null) as
      | IntegrationChannelId
      | null;

    const integrationChannelTitleKeys: Record<IntegrationChannelId, string> = {
      email: "email",
      sms: "sms",
      whatsapp: "whatsapp",
      voice: "voiceCall",
    };

    const borderedFieldStyle: React.CSSProperties = {
      width: "100%",
      padding: "10px",
      borderRadius: 6,
      border: "1px solid " + tokens.colorNeutralStroke1,
      fontSize: 14,
      boxSizing: "border-box",
      background: tokens.colorNeutralBackground1,
      color: tokens.colorNeutralForeground1,
      outline: "none",
    };
    const onBorderedFocus = (
      e: React.FocusEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      e.currentTarget.style.borderColor = tokens.colorNeutralStroke1;
    };
    const onBorderedBlur = (
      e: React.FocusEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => {
      e.currentTarget.style.borderColor = tokens.colorNeutralStroke1;
    };
    const passwordWrapStyle: React.CSSProperties = {
      display: "flex",
      alignItems: "center",
      width: "100%",
      borderRadius: 6,
      border: "1px solid " + tokens.colorNeutralStroke1,
      boxSizing: "border-box",
      background: tokens.colorNeutralBackground1,
      paddingRight: 8,
    };
    const passwordInnerStyle: React.CSSProperties = {
      flex: 1,
      border: "none",
      outline: "none",
      padding: "10px",
      fontSize: 14,
      background: "transparent",
      color: tokens.colorNeutralForeground1,
      minWidth: 0,
    };

    const title =
      panel === "office365"
        ? t("office365Configuration")
        : panel === "userConsent"
          ? t("userConsent")
          : `${t(integrationChannelTitleKeys[channelId!])} ${t("configuration")}`;

    const panelWidth = isUserConsentPanel ? 720 : 360;

    const updateDraftEvents = (key: keyof IntegrationEvents, checked: boolean) => {
      if (!channelId) return;
      setIntegrationPanelDraft((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          channels: {
            ...prev.channels,
            [channelId]: {
              ...prev.channels[channelId],
              events: {
                ...prev.channels[channelId].events,
                [key]: checked,
              },
            },
          },
        };
      });
    };

    const save = async () => {
      const draft = integrationPanelDraft;
      if (!draft) {
        close();
        return;
      }


      setIntegrationsConfig(draft);
      closeIntegrationConfigPanel();
    };

    const sendConsent = async () => {
      const draft = integrationPanelDraft;
      if (!draft) return;
      const allChannelIds: IntegrationChannelId[] = [
        "sms",
        "whatsapp",
        "voice",
        "email",
      ];
      // Always send for every channel that still needs consent (no checkbox selection).
      const selectedChannels = allChannelIds.filter(
        (id) =>
          !isChannelFullyConsentedStats(consentStats?.[id]) &&
          !isChannelWithNoEligibleUsers(consentStats?.[id]),
      );
      if (!selectedChannels.length) {
        setNotificationText(
          t("selectAtLeastOneChannel") ||
            "Select at least one channel to request consent.",
        );
        setShowNotification(true);
        return;
      }

      const channels = { ...draft.channels };
      for (const id of allChannelIds) {
        channels[id] = {
          ...channels[id],
          optInRequired: selectedChannels.includes(id),
        };
      }
      const draftToPersist = { ...draft, channels };

      const teamId = String(
        currentTeamInfo?.teamId || currentTeamInfo?.team_id || props?.teamId || "",
      ).trim();
      const tenantId = String(
        currentTeamInfo?.tenant_id ||
          dashboardCtx?.botUserInfo?.tenantid ||
          "",
      ).trim();
      if (!teamId) {
        setNotificationText("teamId is required");
        setShowNotification(true);
        return;
      }

      setConsentSending(true);
      // Keep "sending" visible until all cards finish (do not auto-hide).
      setNotificationAutohide(false);
      setNotificationText(
        t("sendingConsentRequests") ||
          "Consent requests are being sent. You can continue doing other things in the meantime.",
      );
      setShowNotification(true);
      try {
        // Prefer tenant members already loaded in UI (GetAllMembersByTenantid /
        // AppContext / localStorage) so conversationId can be reused when present.
        // Send ONLY eligible users for the selected channels (not the full tenant).
        const cachedTenantUsers =
          (Array.isArray(allTenantUsers) && allTenantUsers.length > 0
            ? allTenantUsers
            : null) ||
          (tenantId
            ? localStorageCache.get<any[]>("tenantUsers", {
                Tenantid: tenantId,
              })
            : null) ||
          [];

        const needsPhone = selectedChannels.some((ch) =>
          ch === "sms" || ch === "whatsapp" || ch === "voice",
        );
        const needsEmail = selectedChannels.includes("email");
        const eligibleIdSet = new Set<string>();
        if (needsPhone) {
          for (const id of consentEligibleIds.phone || []) {
            if (id) eligibleIdSet.add(String(id).trim());
          }
        }
        if (needsEmail) {
          for (const id of consentEligibleIds.email || []) {
            if (id) eligibleIdSet.add(String(id).trim());
          }
        }

        const mappedUsers = (Array.isArray(cachedTenantUsers)
          ? cachedTenantUsers
          : []
        )
          .map((m: any) => {
            const userId = String(m?.userAadObjId || m?.userId || "").trim();
            if (!userId) return null;
            return {
              userId,
              userName: String(m?.title || m?.userName || "").trim(),
              teamsUserId: String(m?.value || m?.teamsUserId || userId).trim(),
              conversationId: m?.conversationId ?? null,
            };
          })
          .filter(Boolean) as {
          userId: string;
          userName: string;
          teamsUserId: string;
          conversationId: string | null;
        }[];

        // If we have eligible IDs from stats, send only those; otherwise fall back
        // to full mapped list (server will filter) or omit users.
        const consentUsers =
          eligibleIdSet.size > 0
            ? mappedUsers.filter((u) => eligibleIdSet.has(u.userId))
            : mappedUsers;

        // If eligible IDs exist but member cache is missing some, still send bare IDs
        // so the server can resolve conversation details.
        const missingEligibleIds =
          eligibleIdSet.size > 0
            ? [...eligibleIdSet].filter(
                (id) => !consentUsers.some((u) => u.userId === id),
              )
            : [];
        const consentUsersWithMissing = [
          ...consentUsers,
          ...missingEligibleIds.map((userId) => ({
            userId,
            userName: "",
            teamsUserId: userId,
            conversationId: null as string | null,
          })),
        ];

        // Prefer AppContext botUserInfo (from getUserPermission). DashboardContext
        // no longer carries botUserInfo — reading it there always looked empty.
        const teamsServiceUrl = String(
          appState?.botUserInfo?.companyData?.serviceUrl ||
            (appState?.botUserInfo as any)?.serviceUrl ||
            "",
        ).trim();
        if (!teamsServiceUrl) {
          setNotificationAutohide(true);
          setNotificationDelay(3000);
          setNotificationText(
            "Teams serviceUrl is missing. Please refresh and try again.",
          );
          setShowNotification(true);
          setConsentSending(false);
          return;
        }

        const result = await sendUserConsentRequest({
          teamId,
          tenantId,
          channels: selectedChannels,
          message: (() => {
            const stored = String(draft.userConsent?.message || "").trim();
            const translated = t("defaultConsentMessage");
            const translatedDefault =
              !translated || translated === "defaultConsentMessage"
                ? DEFAULT_CONSENT_MESSAGE
                : translated;
            const useDynamic =
              isBuiltInDefaultConsentMessage(stored) ||
              stored === translatedDefault ||
              getCachedValuesForKey("defaultConsentMessage").includes(stored);
            const msg = useDynamic
              ? buildDefaultConsentMessage(selectedChannels, t)
              : stored || buildDefaultConsentMessage(selectedChannels, t);
            return msg.slice(0, CONSENT_MESSAGE_MAX_LENGTH);
          })(),
          userAadObjId: props?.userId || getAdminAadObjId() || undefined,
          ...(consentUsersWithMissing.length > 0
            ? { users: consentUsersWithMissing }
            : eligibleIdSet.size > 0
              ? { userIds: [...eligibleIdSet] }
              : {}),
          serviceUrl: teamsServiceUrl,
          integrationConfigure: draftToPersist,
        });
        if (result?.error) {
          setNotificationAutohide(true);
          setNotificationDelay(3000);
          setNotificationText(result.error);
          setShowNotification(true);
        } else {
          setIntegrationsConfig(draftToPersist);
          setIntegrationPanelDraft(draftToPersist);
          setNotificationAutohide(true);
          setNotificationDelay(3000);
          setNotificationText(t("consentRequestsSentSuccessfully"));
          setShowNotification(true);
        }
      } catch (err: any) {
        setNotificationAutohide(true);
        setNotificationDelay(3000);
        setNotificationText(
          err?.message || "Error sending consent request",
        );
        setShowNotification(true);
      } finally {
        // Only clear loading after API returns (all cards sent on server).
        setConsentSending(false);
      }
      // Refresh counts after loading ends (stats can be slow; don't block the button).
      if (tenantId) {
        try {
          const stats = await getUserConsentStats(tenantId);
          if (stats) {
            const phoneIds = Array.isArray((stats as any).phoneEligibleIds)
              ? ((stats as any).phoneEligibleIds as string[])
                  .map((id) => String(id || "").trim())
                  .filter(Boolean)
              : [];
            const emailIds = Array.isArray((stats as any).emailEligibleIds)
              ? ((stats as any).emailEligibleIds as string[])
                  .map((id) => String(id || "").trim())
                  .filter(Boolean)
              : [];
            setConsentEligibleIds({ phone: phoneIds, email: emailIds });
            const channelIds: IntegrationChannelId[] = [
              "sms",
              "whatsapp",
              "voice",
              "email",
            ];
            const channelStats = {} as Record<
              IntegrationChannelId,
              ConsentChannelStats
            >;
            for (const id of channelIds) {
              const s = stats[id];
              channelStats[id] = {
                optedIn: Number(s?.optedIn || 0),
                pending: Number(s?.pending || 0),
                optedOut: Number(s?.optedOut || 0),
                total: Number(s?.total || 0),
              };
            }
            setConsentStats(channelStats);
          }
        } catch (_) {}
      }
    };

    const CheckboxRow = ({
      label,
      helper,
      checked,
      disabled,
      onChange,
      trailing,
    }: {
      label: string;
      helper?: string;
      checked: boolean;
      disabled?: boolean;
      onChange?: (checked: boolean) => void;
      trailing?: React.ReactNode;
    }) => (
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            justifyContent: "space-between",
          }}
        >
          <Checkbox
            checked={checked}
            disabled={disabled}
            onChange={(_e, data) => onChange?.(!!data.checked)}
            label={
              <span
                style={{
                  fontSize: 14,
                  color: disabled
                    ? tokens.colorNeutralForeground3
                    : tokens.colorNeutralForeground1,
                }}
              >
                {label}
              </span>
            }
          />
          {trailing}
        </div>
        {helper && (
          <div
            style={{
              marginLeft: 26,
              fontSize: 11,
              color: tokens.colorNeutralForeground3,
            }}
          >
            {helper}
          </div>
        )}
      </div>
    );

    const FormLabel = ({ children }: { children: React.ReactNode }) => (
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          color: tokens.colorNeutralForeground2,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          marginTop: 18,
          marginBottom: 10,
        }}
      >
        {children}
      </div>
    );

    const consentChannelRows: {
      id: IntegrationChannelId;
      label: string;
      iconUrl: string;
    }[] = [
      { id: "sms", label: t("sms"), iconUrl: smsIcon },
      { id: "whatsapp", label: t("whatsapp"), iconUrl: whatsappIcon },
      { id: "voice", label: t("voiceCalls"), iconUrl: voiceCallIcon },
      { id: "email", label: t("email"), iconUrl: emailIcon },
    ];

    const defaultConsentMessage = (() => {
      const translated = t("defaultConsentMessage");
      return !translated || translated === "defaultConsentMessage"
        ? DEFAULT_CONSENT_MESSAGE
        : translated;
    })();
    const checkedConsentChannelIds = (
      ["sms", "whatsapp", "voice", "email"] as IntegrationChannelId[]
    );
    const storedConsentMessage = String(
      integrationPanelDraft?.userConsent?.message ?? "",
    );
    const useDynamicDefaultConsentMessage = isUnchangedBuiltInConsentMessage(
      storedConsentMessage,
      defaultConsentMessage,
      getCachedValuesForKey("defaultConsentMessage"),
    );
    const consentMessageValue = useDynamicDefaultConsentMessage
      ? buildDefaultConsentMessage(checkedConsentChannelIds, t)
      : storedConsentMessage;
    const isChannelFullyConsented = (id: IntegrationChannelId) =>
      isChannelFullyConsentedStats(consentStats?.[id]);
    const isChannelNoEligibleUsers = (id: IntegrationChannelId) =>
      isChannelWithNoEligibleUsers(consentStats?.[id]);
    const selectedConsentChannels = consentChannelRows
      .map(({ id }) => id)
      .filter(
        (id) =>
          !isChannelFullyConsented(id) && !isChannelNoEligibleUsers(id),
      );
    const showConsentSendBanner =
      selectedConsentChannels.length > 0 &&
      selectedConsentChannels.some((id) => {
        const stats = consentStats?.[id];
        if (!stats) return false;
        const hadRequest = stats.optedIn + stats.pending + stats.optedOut > 0;
        const hasOutstanding = stats.total - stats.optedIn > 0;
        return hadRequest && hasOutstanding;
      });

    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 30,
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <button
          type="button"
          onClick={close}
          aria-label={t("close") || "Close"}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(0,0,0,0.10)",
            backdropFilter: "blur(1px)",
            border: "none",
            padding: 0,
          }}
        />
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          ref={integrationPanelRef}
          className={
            isUserConsentPanel
              ? "settings-integration-side-panel settings-consent-panel"
              : "settings-integration-side-panel"
          }
          style={{
            position: "relative",
            width: panelWidth,
            maxWidth: "100%",
            height: "100%",
            minHeight: 0,
            background: tokens.colorNeutralBackground1,
            borderLeft: "1px solid #e5e5e5",
            boxShadow: "0 16px 40px rgba(0,0,0,0.18)",
            padding: isUserConsentPanel ? 16 : 24,
            display: "flex",
            flexDirection: "column",
            boxSizing: "border-box",
            overflowX: "hidden",
            overflowY: isUserConsentPanel ? "auto" : "hidden",
            minWidth: 0,
            zIndex: 31,
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="integration-config-panel-title"
          tabIndex={-1}
          onKeyDown={handleIntegrationPanelKeyDown}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              minWidth: 0,
              flexShrink: 0,
              paddingBottom: isUserConsentPanel ? 8 : 0,
              borderBottom: isUserConsentPanel ? "1px solid #ebebeb" : undefined,
              marginBottom: 0,
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                id="integration-config-panel-title"
                ref={integrationPanelTitleRef}
                tabIndex={-1}
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: tokens.colorNeutralForeground1,
                  minWidth: 0,
                  outline: "none",
                  boxShadow: "none",
                  border: "none",
                }}
              >
                {title}
              </div>
              {/* {isUserConsentPanel ? (
                <div
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    lineHeight: "18px",
                    color: "#616161",
                  }}
                >
                  {t("sendConsentRequestsSubtitle") ||
                    "Send consent requests for the notification channels you select."}
                </div>
              ) : null} */}
            </div>
            {!isUserConsentPanel ? (
              <Button
                appearance="subtle"
                icon={<Dismiss24Regular />}
                aria-label={t("close")}
                onClick={close}
              />
            ) : null}
          </div>

          <div
            style={{
              flex: 1,
              overflowY: "auto",
              overflowX: "hidden",
              paddingTop: isUserConsentPanel ? 8 : 16,
              paddingRight: isUserConsentPanel ? 4 : 0,
              minWidth: 0,
              minHeight: isUserConsentPanel ? 140 : 0,
              // Prevent scroll from chaining to the Settings dialog behind the drawer.
              overscrollBehavior: "contain",
            }}
          >
            {isUserConsentPanel ? (
              <div style={{ minWidth: 0, width: "100%", boxSizing: "border-box" }}>
                {/* Channels */}
                <div style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 600,
                      color: tokens.colorNeutralForeground1,
                      lineHeight: "20px",
                      marginBottom: 4,
                    }}
                  >
                    {(() => {
                      const title = t("channelsSectionTitle");
                      if (!title || title === "channelsSectionTitle") {
                        return "Channels";
                      }
                      return String(title).replace(/^\d+\.\s*/, "");
                    })()}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: tokens.colorNeutralForeground2,
                      lineHeight: "16px",
                      marginBottom: 7,
                    }}
                  >
                    {(() => {
                      const copy = t("selectChannelsThatRequireConsent");
                      if (
                        !copy ||
                        copy === "selectChannelsThatRequireConsent" ||
                        /select the channels that require/i.test(copy)
                      ) {
                        return "Consent will be requested for all the available channels.";
                      }
                      return copy;
                    })()}
                  </div>

                  <div
                    style={{
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      borderRadius: 12,
                      overflow: "hidden",
                      background: tokens.colorNeutralBackground1,
                      boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
                    }}
                  >
                    {consentChannelRows.map(({ id, label, iconUrl }, index) => {
                      const stats = consentStats?.[id];
                      const hasConsentActivity =
                        stats != null &&
                        stats.optedIn + stats.pending + stats.optedOut > 0;
                      const optedInCount = hasConsentActivity
                        ? stats!.optedIn
                        : 0;
                      const totalCount = stats?.total ?? 0;
                      const consentedTpl = (() => {
                        const tpl = t("usersConsentedCount");
                        return !tpl || tpl === "usersConsentedCount"
                          ? "{optedIn} of {total} users consented"
                          : tpl;
                      })();
                      const statusLabel = consentedTpl
                        .replace("{optedIn}", String(optedInCount))
                        .replace("{total}", String(totalCount));
                      return (
                        <div
                          key={id}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = tokens.colorNeutralBackground3;
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "transparent";
                          }}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 10,
                            minHeight: 40,
                            padding: "8px 12px",
                            boxSizing: "border-box",
                            minWidth: 0,
                            width: "100%",
                            borderTop:
                              index === 0 ? "none" : "1px solid " + tokens.colorNeutralStroke1,
                            transition: "background 0.12s ease",
                            cursor: "default",
                          }}
                        >
                          <img
                            src={iconUrl}
                            alt=""
                            aria-hidden="true"
                            style={{
                              width: 20,
                              height: 20,
                              objectFit: "contain",
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              flex: 1,
                              fontSize: 14,
                              fontWeight: 500,
                              color: tokens.colorNeutralForeground1,
                              lineHeight: "20px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              minWidth: 0,
                            }}
                          >
                            {label}
                          </span>
                          <span
                            style={{
                              color: hasConsentActivity
                                ? tokens.colorNeutralForeground1
                                : tokens.colorNeutralForeground2,
                              fontSize: 12,
                              lineHeight: "16px",
                              flexShrink: 0,
                              whiteSpace: "nowrap",
                              textAlign: "right",
                              display: "inline-flex",
                              alignItems: "center",
                              minHeight: 16,
                            }}
                          >
                            {consentStatsLoading ? (
                              <span
                                className="consent-stats-loading-dots"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  lineHeight: 0,
                                }}
                              >
                                <SendingDots />
                                <style>{`
                                  .consent-stats-loading-dots .sending-dots {
                                    padding-top: 0 !important;
                                  }
                                  .consent-stats-loading-dots .sending-dots .dot {
                                    background-color: #8a8886;
                                  }
                                `}</style>
                              </span>
                            ) : (
                              statusLabel
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* {hasAnyConsentRequestSent ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (firstChannelWithConsentActivity) {
                          setConsentStatusDialog({
                            channel: firstChannelWithConsentActivity,
                          });
                        }
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        marginTop: 14,
                        background: "none",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                        color: "#0f6cbd",
                        fontSize: 13,
                        fontWeight: 600,
                        lineHeight: "18px",
                      }}
                    >
                      <PeopleSettings20Regular />
                      {t("viewConsentStatus") || "View consent status"}
                    </button>
                  ) : null} */}
                </div>

                {/* Message */}
                <div style={{ marginBottom: 8 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      marginBottom: 4,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        color: tokens.colorNeutralForeground1,
                        lineHeight: "20px",
                      }}
                    >
                      {(() => {
                        const title = t("messageSectionTitle");
                        if (!title || title === "messageSectionTitle") {
                          return "Message";
                        }
                        return String(title).replace(/^\d+\.\s*/, "");
                      })()}
                    </div>
                    {/* <button
                      type="button"
                      onClick={() => setConsentPreviewOpen(true)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        cursor: "pointer",
                        color: "#0f6cbd",
                        fontSize: 12,
                       
                        whiteSpace: "nowrap",
                        flexShrink: 0,
                      }}
                    >
                      {t("previewMessage") || "Preview"}
                    </button> */}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: tokens.colorNeutralForeground2,
                      lineHeight: "16px",
                      marginBottom: 0,
                    }}
                  >
                    {t("usersWillReceiveConsentMessage") ||
                      "Users will receive this message in the Safety Check chat."}
                  </div>

                  <textarea
                    ref={consentMessageTextareaRef}
                    aria-label={t("message")}
                    value={consentMessageValue}
                    maxLength={CONSENT_MESSAGE_MAX_LENGTH}
                    onChange={(e) => {
                      const value = e.target.value.slice(
                        0,
                        CONSENT_MESSAGE_MAX_LENGTH,
                      );
                      setIntegrationPanelDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              userConsent: {
                                ...(prev.userConsent || {}),
                                message: value,
                              },
                            }
                          : prev,
                      );
                      requestAnimationFrame(() =>
                        resizeConsentMessageTextarea(),
                      );
                    }}
                    rows={3}
                    style={{
                      width: "100%",
                      maxWidth: "100%",
                      minHeight: 83,
                      marginTop: 7,
                      padding: "12px 14px",
                      borderRadius: 8,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      background: tokens.colorNeutralBackground1,
                      fontSize: 14,
                      lineHeight: "20px",
                      color: tokens.colorNeutralForeground1,
                      resize: "none",
                      overflowY: "hidden",
                      boxSizing: "border-box",
                      fontFamily: "inherit",
                      outline: "none",
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.borderColor = tokens.colorNeutralStroke1;
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = tokens.colorNeutralStroke1;
                    }}
                  />
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "flex-end",
                      marginTop: 6,
                      marginBottom: 4,
                      fontSize: 12,
                      color: tokens.colorNeutralForeground2,
                    }}
                  >
                    {consentMessageValue.length} / {CONSENT_MESSAGE_MAX_LENGTH}
                  </div>
                </div>
                {showConsentSendBanner ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      background: tokens.colorStatusWarningBackground1,
                      color: tokens.colorNeutralForeground1,
                      borderRadius: 4,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      padding: "10px 12px",
                      marginTop: 8,
                      fontSize: 13,
                      lineHeight: "18px",
                      boxSizing: "border-box",
                      width: "100%",
                    }}
                  >
                    <Info16Regular style={{ flexShrink: 0, marginTop: 1 }} />
                    <span>
                      {(() => {
                        const banner = t(
                          "consentMessageOnlySentToUsersWhoHaveNotConsented",
                        );
                        return banner &&
                          banner !==
                            "consentMessageOnlySentToUsersWhoHaveNotConsented"
                          ? banner
                          : "Consent requests will only be sent to users who have not consented.";
                      })()}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : panel === "office365" ? (
              <div>
                <CheckboxRow
                  label={t("country")}
                  helper={t("countryUsedToFilterRecipientsAndEmergencyContacts")}
                  checked
                  disabled
                />
                <CheckboxRow
                  label={t("city")}
                  helper={t("cityUsedToFilterRecipientsAndEmergencyContacts")}
                  checked
                  disabled
                />
                <CheckboxRow
                  label={t("department")}
                  helper={t("departmentUsedToFilterRecipients")}
                  checked
                  disabled
                />
                <CheckboxRow
                  label={t("phoneNumbers")}
                  helper={t("phoneNumbersUsedToSendMessagesNotStored")}
                  checked
                  disabled
                />
              </div>
            ) : (
              <div>
                  <FormLabel>{t("sendNotificationsFor")}</FormLabel>
                <CheckboxRow
                  label={t("incident")}
                  checked={!!integrationPanelDraft.channels[channelId!].events.incident}
                  onChange={(c) => {
                    setIntegrationPanelNotificationError(null);
                    updateDraftEvents("incident", c);
                  }}
                />
                {channelId !== "voice" && (
                  <CheckboxRow
                    label={t("sos")}
                    checked={!!integrationPanelDraft.channels[channelId!].events.sos}
                    onChange={(c) => {
                      setIntegrationPanelNotificationError(null);
                      updateDraftEvents("sos", c);
                    }}
                  />
                )}
                <CheckboxRow
                  label={t("incidentFollowUp")}
                  checked={!!integrationPanelDraft.channels[channelId!].events.incidentFollowUp}
                  onChange={(c) => {
                    setIntegrationPanelNotificationError(null);
                    updateDraftEvents("incidentFollowUp", c);
                  }}
                />
                {integrationPanelNotificationError ? (
                  <div
                    style={{
                      color: tokens.colorPaletteRedForeground1,
                      fontSize: 12,
                      marginTop: 4,
                      marginBottom: 8,
                    }}
                  >
                    {integrationPanelNotificationError}
                  </div>
                ) : null}

                {channelId === "sms" && (
                  <>
                      <FormLabel>{t("smsContent")}</FormLabel>
                    <div style={{ marginBottom: 18 }}>
                      <RadioGroup
                        value={
                          integrationPanelDraft.channels.sms.sms?.messageFormat ||
                          "includeHyperlink"
                        }
                        onChange={(_e, data) => {
                          const value = data.value as
                            | "includeHyperlink"
                            | "displayFullMessage";
                          setIntegrationPanelDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  channels: {
                                    ...prev.channels,
                                    sms: {
                                      ...prev.channels.sms,
                                      sms: {
                                        ...prev.channels.sms.sms,
                                        messageFormat: value,
                                      },
                                    },
                                  },
                                }
                              : prev,
                          );
                        }}
                      >
                        <Radio
                          value="includeHyperlink"
                          label={t("includeHyperlink")}
                        />
                        <Radio
                          value="displayFullMessage"
                          label={t("displayFullMessage")}
                        />
                      </RadioGroup>
                    </div>

                    <FormLabel>{t("preferredNumber")}</FormLabel>
                    <Dropdown
                      aria-label={t("preferredNumber")}
                      style={{ width: "100%" }}
                      value={
                        (integrationPanelDraft.channels.sms.sms?.preferredNumber ||
                          "businessPhones") === "mobilePhone"
                          ? t("mobilePhone")
                          : t("businessPhone")
                      }
                      selectedOptions={[
                        integrationPanelDraft.channels.sms.sms?.preferredNumber ||
                          "businessPhones",
                      ]}
                      onOptionSelect={(_e, data) => {
                        const value = data.optionValue;
                        if (value == null) return;
                        setIntegrationPanelDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                channels: {
                                  ...prev.channels,
                                  sms: {
                                    ...prev.channels.sms,
                                    sms: {
                                      ...prev.channels.sms.sms,
                                      preferredNumber: value as any,
                                    },
                                  },
                                },
                              }
                            : prev,
                        );
                      }}
                    >
                      <Option value="businessPhones">{t("businessPhone")}</Option>
                      <Option value="mobilePhone">{t("mobilePhone")}</Option>
                    </Dropdown>
                  </>
                )}

              </div>
            )}
          </div>

          {isUserConsentPanel ? (
            <div
              style={{
                flexShrink: 0,
                display: "flex",
                flexDirection: "column",
                gap: 12,
                paddingTop: 12,
                borderTop: "1px solid " + tokens.colorNeutralStroke1,
                background: tokens.colorNeutralBackground1,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 12,
                }}
              >
                <Button appearance="secondary" onClick={close}>
                  {t("cancel")}
                </Button>
                <Button
                  appearance="primary"
                  onClick={sendConsent}
                  disabled={
                    consentSending ||
                    consentStatsLoading ||
                    selectedConsentChannels.length === 0
                  }
                  style={{ borderRadius: 4, minWidth: 110 }}
                >
                  {consentSending ? (
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Spinner size="tiny" />
                      {t("sending") || "Sending"}
                    </span>
                  ) : (
                    t("send")
                  )}
                </Button>
              </div>
            </div>
          ) : panel !== "office365" ? (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 10,
                paddingTop: 16,
              }}
            >
                <div style={{ display: "flex", gap: 10 }}>
                  <Button
                    appearance="secondary"
                    style={{ flex: 1 }}
                    onClick={close}
                  >
                    {t("cancel")}
                  </Button>
                  <Button
                    appearance="primary"
                    style={{ flex: 1 }}
                    onClick={save}
                  >
                    {t("save")}
                  </Button>
                </div>
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  const renderSosFollowUpConfigSidePanel = () => {
    if (!openSosFollowUpPanel || !sosFollowUpDraft) return null;

    const panel = openSosFollowUpPanel;

    const close = () => {
      closeSosFollowUpConfigPanel();
    };

    const handlePanelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };

    const save = () => {
      const draft = sosFollowUpDraft;
      if (!draft) {
        close();
        return;
      }

      if (panel === "before") {
        setSosFollowUpCount(Math.max(1, Math.min(99, draft.count)));
        setSosFollowUpInterval(Math.max(5, Math.min(1440, draft.intervalMinutes)));
        setNotifyInitiatorIfNoResponse(!!draft.notifyIfNoResponse);
        setSosInitiatorMessage(draft.message);
      } else {
        setSosFollowUpCountSection2(Math.max(1, Math.min(10, draft.count)));
        setSosFollowUpIntervalSection2(Math.max(5, Math.min(60, draft.intervalMinutes)));
        setNotifyAllRespondersIfNoResponse(!!draft.notifyIfNoResponse);
        setSosAllRespondersMessage(draft.message);
      }

      close();
    };

    const title =
      panel === "before"
         ? t("section1BeforeSOSAcknowledged")
        : t("section2AfterSOSAcknowledged");
    const notifyLabel =
      panel === "before"
        ? t("ifNoOneRespondsAfterFollowUpsNotifyInitiator")
        : t("ifSOSInitiatorAndResponderDoNotRespondNotifyAllResponders");
    const notifyTooltip =
      panel === "before"
        ? t("ifNoOneRespondsAfterFollowUpsNotifyInitiatorTooltip")
        : t("ifSOSInitiatorAndResponderDoNotRespondNotifyAllRespondersTooltip");
    const messageLabel =
      panel === "before" ? t("messageToSOSInitiator") : t("messageToAllResponders");
    const messagePlaceholder =
      panel === "before"
        ? t("enterMessageForSOSInitiator")
        : t("enterMessageForAllResponders");
    const countMax = panel === "before" ? 99 : 10;
    const intervalMax = panel === "before" ? 1440 : 60;
    const minutesSuffix =
      panel === "before"
        ? t("minutesToAllSOSResponders")
        : t("minutesToSOSInitiatorAndFirstResponder");

    const labelColor = tokens.colorNeutralForeground1;
    const helperColor = tokens.colorNeutralForeground1;
    const dividerColor = tokens.colorNeutralStroke1;
    const inputWidth = 64;

    return (
      <div
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 30,
          display: "flex",
          justifyContent: "flex-end",
        }}
      >
        <button
          type="button"
          onClick={close}
          aria-label={t("close") || "Close"}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(0,0,0,0.10)",
            backdropFilter: "blur(1px)",
            border: "none",
            padding: 0,
          }}
        />
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
        <div
          ref={sosFollowUpPanelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-followup-panel-title"
          tabIndex={-1}
          onKeyDown={handlePanelKeyDown}
          style={{
            position: "relative",
            width: 360,
            height: "100%",
            background: tokens.colorNeutralBackground1,
            borderLeft: "1px solid " + tokens.colorNeutralStroke1,
            boxShadow: "0 16px 40px rgba(0,0,0,0.18)",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "16px 16px",
              borderBottom: `1px solid ${dividerColor}`,
            }}
          >
            <div
              id="sos-followup-panel-title"
              style={{
                flex: 1,
                fontSize: 14,
                fontWeight: 700,
                color: labelColor,
              }}
            >
              {title}
            </div>
            <Button
              appearance="subtle"
              icon={<Dismiss24Regular />}
              aria-label={t("close")}
              onClick={close}
            />
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px" }}>
            <div style={{ marginBottom: 14 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "120px 1fr",
                  rowGap: 20,
                 // columnGap: 16,
                  alignItems: "center",
                }}
              >
                <div style={{ fontSize: 14, color: tokens.colorNeutralForeground1,fontWeight: 600 }}>{t("followUps")}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Input
                  className="sosinput"
                    ref={sosFollowUpCountInputRef}
                    type="number"
                    appearance="outline"
                    min={1}
                    max={countMax}
                    value={String(sosFollowUpDraft.count)}
                    onChange={(e) => {
                      const val = parseInt((e.target as any).value) || 1;
                      setSosFollowUpDraft((prev) =>
                        prev
                          ? { ...prev, count: Math.max(1, Math.min(countMax, val)) }
                          : prev,
                      );
                    }}
                    style={{
                      minWidth: inputWidth,
                      width: inputWidth,
                      borderRadius: 6,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      backgroundColor: tokens.colorNeutralBackground1,
                      color: tokens.colorNeutralForeground1,
                      boxShadow: "none",
                    }}
                  />
                  <span style={{ fontSize: 14, color: helperColor }}>{t("times")}</span>
                </div>

                <div style={{ fontSize: 14, color: tokens.colorNeutralForeground1,fontWeight: 600 }}>{t("interval")}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Input
                  className="sosinput"
                    type="number"
                    appearance="outline"
                    min={5}
                    max={intervalMax}
                    value={String(sosFollowUpDraft.intervalMinutes)}
                    onChange={(e) => {
                      const val = parseInt((e.target as any).value) || 5;
                      setSosFollowUpDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              intervalMinutes: Math.max(5, Math.min(intervalMax, val)),
                            }
                          : prev,
                      );
                    }}
                    style={{
                      minWidth: inputWidth,
                      width: inputWidth,
                      borderRadius: 6,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      backgroundColor: tokens.colorNeutralBackground1,
                      color: tokens.colorNeutralForeground1,
                      boxShadow: "none",
                    }}
                  />
                  <span style={{ fontSize: 14, color: helperColor }}>{t("minutes")}</span>
                </div>

                <div style={{ fontSize: 14, color: tokens.colorNeutralForeground1,fontWeight: 600 }}>{t("recipients")}</div>
                <div style={{ fontSize: 14, color: labelColor }}>
                  {panel === "before"
                    ? t("sosResponders")
                    : t("sosInitiatorAndFirstResponder")}
                </div>
              </div>
            </div>

            <div
              style={{
                borderTop: `1px solid ${dividerColor}`,
                margin: "14px 0",
              }}
            />

            <div style={{ marginTop: 24 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  checked={!!sosFollowUpDraft.notifyIfNoResponse}
                  onChange={(e) => {
                    const checked = !!(e?.target as any)?.checked;
                    setSosFollowUpDraft((prev) =>
                      prev ? { ...prev, notifyIfNoResponse: checked } : prev,
                    );
                  }}
                  style={{ width: 16, height: 16 }}
                />
                <span style={{ fontSize: 14, color: labelColor, fontWeight: 500 }}>
                  {notifyLabel}
                </span>
                <Tooltip
                  withArrow
                  positioning={"after"}
                  content={<span className="two-line-tooltip">{notifyTooltip}</span>}
                  relationship="label"
                >
                  <Info16Regular />
                </Tooltip>
              </label>
            </div>

            {sosFollowUpDraft.notifyIfNoResponse && (
              <div style={{ marginTop: 12 }}>
                <div
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: helperColor,
                    letterSpacing: 0.6,
                    textTransform: "uppercase",
                    marginBottom: 8,
                  }}
                >
                  {t("message")}
                </div>
                <Form.Control
                  as="textarea"
                  rows={4}
                  value={sosFollowUpDraft.message}
                  onChange={(e) =>
                    setSosFollowUpDraft((prev) =>
                      prev ? { ...prev, message: e.target.value } : prev,
                    )
                  }
                  placeholder={messagePlaceholder}
                  style={{
                    width: "100%",
                    resize: "vertical",
                    minHeight: 110,
                    padding: "12px 12px",
                    fontSize: 14,
                    lineHeight: 1.45,
                    color: tokens.colorNeutralForeground1,
                    backgroundColor: tokens.colorNeutralBackground1,
                    borderRadius: 6,
                    border: "1px solid " + tokens.colorNeutralStroke1,
                    boxShadow: "none",
                  }}
                />
              </div>
            )}
          </div>

          <div style={{ display: "flex", gap: 10, paddingTop: 16,paddingLeft:10,justifyContent:'flex-end'}}>
            {/* <Button appearance="secondary" style={{ flex: 1 }} onClick={close}>
              Discard
            </Button> */}
            <Button appearance="primary" style={{ flex:'none' }} onClick={save}>
              {t("save")}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderIncidentTab = () => (
    <>
      <Form.Group className="mb-3">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <Form.Label style={{ marginBottom: 0 }}>
              {t("enableGenerateMessageWithAI")}
            </Form.Label>
            <Tooltip
              withArrow
              positioning={"after"}
              content={
                <span className="two-line-tooltip">
                  {t("enableGenerateMessageWithAIDescription")}
                </span>
              }
              relationship="label"
            >
              <Info16Regular />
            </Tooltip>
          </div>
          <Switch
            checked={enableAIGenerateMessage}
            onChange={(_, data) => setEnableAIGenerateMessage(!!data.checked)}
          />
        </div>
      </Form.Group>

      <div key="inline-radio" className="mb-3">
        <div
          id="lblFollowUp"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {t("sendFollowUpQuestionsAfterInitialSafetyCheck")}
            <Tooltip
              withArrow
              positioning={"after"}
              content={
                <span className="two-line-tooltip">
                  {t("sendFollowUpQuestionsAfterInitialSafetyCheckTooltip")}
                </span>
              }
              relationship="label"
            >
              <Info16Regular />
            </Tooltip>
          </span>
          <Switch
            checked={checkVisitorSafetyCheckbox}
            onChange={(_, data) =>
              OnEnableSafetyCheckVisitorclick({
                target: { checked: data.checked },
              } as any)
            }
          />
        </div>
      </div>

      {showVisitorSafetyCheckQuestion && (
        <>
          <InputGroup className="mb-3">
            {/* <InputGroup.Text>1.</InputGroup.Text> */}
            <Form.Control
              type="text"
              value={visitorSafetyCheckQuestion1}
              ref={refSafetycheckForVisitorsQuestion1}
              onChange={handleVisitorSafetyCheckQuestion1Change}
              style={{
                backgroundColor: tokens.colorNeutralBackground1,
                color: tokens.colorNeutralForeground1,
                borderColor: tokens.colorNeutralStroke1,
              }}
            />
          </InputGroup>
          <div className="mb-3">
            <Button
              variant="outline-primary"
              style={{
                marginRight: "4px",
                lineHeight: "normal",
                marginLeft: "4px",
                marginBottom: "4px",
                marginTop: "4px",
                borderBottomColor: "rgb(146 153 223)",
                borderLeftColor: "rgb(146 153 223)",
                borderRightColor: "rgb(146 153 223)",
                borderTopColor: "rgb(146 153 223)",
                paddingLeft: "1rem",
                paddingRight: "1rem",
                color: "rgb(146 153 223)",
                borderLeftWidth: "1px",
                borderBottomWidth: "1px",
                borderRightWidth: "1px",
                borderTopWidth: "1px",
                height: "2.2rem",
                borderRadius: "4px",
                fontFamily: "inherit",
                fontSize: "100%",
                backgroundColor: tokens.colorNeutralBackground1,
              }}
            >
              {t("yes")}
            </Button>{" "}
            <Button
              variant="outline-primary"
              style={{
                lineHeight: "normal",
                marginLeft: "4px",
                marginBottom: "4px",
                marginRight: "4px",

                marginTop: "4px",
                borderBottomColor: "rgb(146 153 223)",
                borderLeftColor: "rgb(146 153 223)",
                borderRightColor: "rgb(146 153 223)",
                borderTopColor: "rgb(146 153 223)",
                paddingLeft: "1rem",
                paddingRight: "1rem",
                color: "rgb(146 153 223)",
                borderLeftWidth: "1px",
                borderBottomWidth: "1px",
                borderRightWidth: "1px",
                borderTopWidth: "1px",
                height: "2.2rem",
                backgroundColor: tokens.colorNeutralBackground1,
                fontFamily: "inherit",
                fontSize: "100%",
              }}
            >
              {t("no")}
            </Button>
          </div>
          <InputGroup className="mb-3">
            {/* <InputGroup.Text>2.</InputGroup.Text> */}
            <Form.Control
              type="text"
              ref={refSafetycheckForVisitorsQuestion2}
              value={visitorSafetyCheckQuestion2}
              onChange={handleVisitorSafetyCheckQuestion2Change}
              style={{
                backgroundColor: tokens.colorNeutralBackground1,
                color: tokens.colorNeutralForeground1,
                borderColor: tokens.colorNeutralStroke1,
              }}
            />
          </InputGroup>
          <div className="mb-3">
            <Button
              variant="outline-primary"
              style={{
                lineHeight: "normal",
                marginLeft: "4px",
                marginBottom: "4px",
                marginRight: "4px",

                marginTop: "4px",
                borderBottomColor: "rgb(146 153 223)",
                borderLeftColor: "rgb(146 153 223)",
                borderRightColor: "rgb(146 153 223)",
                borderTopColor: "rgb(146 153 223)",
                paddingLeft: "1rem",
                paddingRight: "1rem",
                color: "rgb(146 153 223)",
                borderLeftWidth: "1px",
                borderBottomWidth: "1px",
                borderRightWidth: "1px",
                borderTopWidth: "1px",
                height: "2.2rem",
                backgroundColor: tokens.colorNeutralBackground1,
                fontFamily: "inherit",
                fontSize: "100%",
              }}
            >
              {t("yes")}
            </Button>{" "}
            <Button
              variant="outline-primary"
              style={{
                lineHeight: "normal",
                marginLeft: "4px",
                marginBottom: "4px",
                marginRight: "4px",

                marginTop: "4px",
                borderBottomColor: "rgb(146 153 223)",
                borderLeftColor: "rgb(146 153 223)",
                borderRightColor: "rgb(146 153 223)",
                borderTopColor: "rgb(146 153 223)",
                paddingLeft: "1rem",
                paddingRight: "1rem",
                color: "rgb(146 153 223)",
                borderLeftWidth: "1px",
                borderBottomWidth: "1px",
                borderRightWidth: "1px",
                borderTopWidth: "1px",
                height: "2.2rem",
                backgroundColor: tokens.colorNeutralBackground1,
                fontFamily: "inherit",
                fontSize: "100%",
              }}
            >
              {t("no")}
            </Button>
          </div>
          <InputGroup className="mb-3">
            {/* <InputGroup.Text>3.</InputGroup.Text> */}
            <Form.Control
              type="text"
              ref={refSafetycheckForVisitorsQuestion3}
              value={visitorSafetyCheckQuestion3}
              onChange={handleVisitorSafetyCheckQuestion3Change}
              style={{
                backgroundColor: tokens.colorNeutralBackground1,
                color: tokens.colorNeutralForeground1,
                borderColor: tokens.colorNeutralStroke1,
              }}
            />
          </InputGroup>
          <div className="form-group">
            <textarea
              className="form-control"
              rows={3}
              disabled
              value={t("userWillHaveTheAbilityToEnterTextInThisBox")}
              style={{
                backgroundColor: tokens.colorNeutralBackground3,
                color: tokens.colorNeutralForeground1,
                borderColor: tokens.colorNeutralStroke1,
              }}
            ></textarea>
          </div>
        </>
      )}
    </>
  );

  const closeEmergencyRecipientPopup = () => {
    setShowRecipientPopup(false);
    window.setTimeout(() => {
      const target = sosEmergencyContactsInputRef.current;
      if (!target) return;
      if (!document.contains(target)) return;
      if (document.activeElement === target) return;
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    }, 0);
  };

  const renderSosTab = () => {
    // Teams that can receive the need-assistance message (old personal-install rows have no channel and showed as "-").
    const sosChannelTeams = (userTeamInfo || []).filter((team) => !!String((team as any).channelId || "").trim());
    const openEmergencyRecipientPopup = () => {
      if (
        userTeamInfo &&
        userTeamInfo.length > 0 &&
        incSelectedTeam.current !== "-1"
      ) {
        const matchedIndex = userTeamInfo.findIndex(
          (ut) => ut.teamId === incSelectedTeam.current,
        );
        if (matchedIndex >= 0) {
          setCurrentTeamInfo(userTeamInfo[matchedIndex]);
        }
      }
      setShowRecipientPopup(true);
    };
    const openSosFollowUpPanelFrom = (key: SosFollowUpPanelKey) => {
      const triggerEl = document.getElementById(sosFollowUpConfigureButtonIds[key]);
      sosFollowUpReturnFocusRef.current =
        triggerEl instanceof HTMLElement ? triggerEl : null;
      setOpenSosFollowUpPanel(key);
    };

    return (
    <>
      <Form.Group className="mb-3">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <Form.Label style={{ marginBottom: 0 }}>
              {t("allowUsersToSendSosRequest")}
            </Form.Label>
            <Tooltip
              withArrow
              positioning={"after"}
              content={
                <span className="two-line-tooltip">
                  {t("allowUsersToSendSosRequestTooltip")}
                </span>
              }
              relationship="label"
            >
              <Info16Regular />
            </Tooltip>
          </div>
          <Switch
            checked={allowUsersToSendSosRequest}
            onChange={(_, data) =>
              setAllowUsersToSendSosRequest(!!data.checked)
            }
          />
        </div>
      </Form.Group>

      <Form.Group className="mb-3">
        <Form.Label
          id="sos-emergency-contacts-multiselect-label"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {t("selectTheUsersWhoWillBeNotifiedWhenSOSButtonIsClicked")}

          <Tooltip
            withArrow
            positioning={"after"}
            content={t("selectTheIndividualsYouWantToNotifyInAnEmergency")}
            relationship="label"
          >
            <Info16Regular />
          </Tooltip>
        </Form.Label>
        {
        currentTeamInfo?.FILTER_ENABLED ||
        integrationsConfig?.location?.source === "manual" ? (
          <Input
            id="txtEmergencyContacts"
            ref={sosEmergencyContactsInputRef}
            readOnly
            aria-haspopup="dialog"
            aria-expanded={showRecipientPopup}
            aria-labelledby="sos-emergency-contacts-multiselect-label"
            style={{
              width: "100%",
              border: "1px solid #ced4da !important",
              minHeight: "34px",
              cursor: "pointer",
            }}
            placeholder={t("selectEmergencyContacts")}
            onClick={openEmergencyRecipientPopup}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openEmergencyRecipientPopup();
              }
            }}
            value={selectedMembersText}
            {...restoreFocusTargetAttribute}
          ></Input>
        ) : (
          <AutoPlacedMultiSelect
            options={incMembers.map((m) => ({
              label: m.title,
              value: m.value || m.userAadObjId,
            }))}
            value={selectedEmergencyContacts.map((m) => ({
              label: m.title,
              value: m.value || m.userAadObjId,
            }))}
            onChange={(selected: any[]) => {
              const selectedList = incMembers.filter((m) =>
                selected.some(
                  (s) => s.value === m.value || s.value === m.userAadObjId,
                ),
              );
              onEmergencyContactsSelectDeselect(selectedList, null);
            }}
            labelledBy="sos-emergency-contacts-multiselect-label"
            valueRenderer={(selected) => {
              if (selected.length === 0) return t("selectEmergencyContacts");
              return selected.map((s) => s.label).join(", ");
            }}
            disableSearch={false}
            overrideStrings={{
              search: t("search") || "Search",
            }}
            style={{ minWidth: "100%" }}
          />
        )}
      </Form.Group>

      {sosChannelTeams.length > 1 && (
        <Form.Group className="mb-3">
          <Form.Label id="sos-need-assistance-teams-multiselect-label">
            {t("selectTeamWhereNeedAssistanceMessagesShouldBeSent")}
          </Form.Label>
          <AutoPlacedMultiSelect
            options={sosChannelTeams.map((team) => ({
              label: (team as any).channelName || (team as any).teamName,
              value: (team as any).channelId || (team as any).teamId,
            }))}
            value={incSelectedRespTeams.map((t: any) => ({
              label: t.channelName || t.teamName,
              value: t.channelId || t.teamId,
            }))}
            labelledBy="sos-need-assistance-teams-multiselect-label"
            valueRenderer={(selected) => {
              if (!selected || selected.length === 0) {
                return t("selectTeams");
              }
              return selected.map((s) => s.label).join(", ");
            }}
            onChange={(selected: any[]) => {
              const selectedValues = selected.map((s) => s.value);
              const selectedList = sosChannelTeams.filter((t) => {
                const teamValue = (t as any).channelId || (t as any).teamId;
                return selectedValues.includes(teamValue);
              });
              onIncResponseSelectDeselect(selectedList, null);
            }}
            disableSearch={false}
            overrideStrings={{
              search: t("search") || "Search",
            }}
            style={{ minWidth: "100%" }}
          />
        </Form.Group>
      )}

      <Form.Group className="mb-4">
        <div style={{ marginTop: 8 }}>
          <SosFollowUpRow
            title={t("section1BeforeSOSAcknowledged")}
            tooltip={t("section1BeforeSOSAcknowledgedTooltip")}
            enabled={enableSOSFollowUps}
            configureButtonId={sosFollowUpConfigureButtonIds.before}
            onToggle={(checked) => {
              setEnableSOSFollowUps(checked);
              if (!checked) setNotifyInitiatorIfNoResponse(false);
            }}
            onConfigure={() => {
              openSosFollowUpPanelFrom("before");
              setSosFollowUpDraft({
                count: sosFollowUpCount,
                intervalMinutes: sosFollowUpInterval,
                notifyIfNoResponse: notifyInitiatorIfNoResponse,
                message: sosInitiatorMessage,
              });
            }}
          />
          <SosFollowUpRow
            title={t("section2AfterSOSAcknowledged")}
            tooltip={t("section2AfterSOSAcknowledgedTooltip")}
            enabled={enableSOSFollowUpsSection2}
            configureButtonId={sosFollowUpConfigureButtonIds.after}
            onToggle={(checked) => {
              setEnableSOSFollowUpsSection2(checked);
              if (!checked) setNotifyAllRespondersIfNoResponse(false);
            }}
            onConfigure={() => {
              openSosFollowUpPanelFrom("after");
              setSosFollowUpDraft({
                count: sosFollowUpCountSection2,
                intervalMinutes: sosFollowUpIntervalSection2,
                notifyIfNoResponse: notifyAllRespondersIfNoResponse,
                message: sosAllRespondersMessage,
              });
            }}
          />
        </div>
      </Form.Group>
    </>
  );
  };

  useEffect(() => {
    console.log({ incSelectedMembers: incSelectedMembers });
  }, [incSelectedMembers]);

  useEffect(() => {
    if (props.userId != null) {
      // Load team info with cache-first pattern: show cache immediately, then fetch fresh
      getUserTeamInfo(props.userId, false, (freshData: any) => {
        // Callback when fresh data arrives - update state with fresh data
        if (freshData && freshData[0] && Array.isArray(freshData[0])) {
          let teamsToSet = freshData[0];

          // If teamId is provided, filter to only show that specific team
          if (
            props.teamId != null &&
            props.teamId !== undefined &&
            props.teamId !== ""
          ) {
            teamsToSet = freshData[0].filter(
              (team: any) => team.teamId === props.teamId,
            );
          }

          setUserTeamInfo(teamsToSet);
          if (freshData[1]) {
            setSosResponderData(freshData[1]);
          }
          console.log(
            "✅ Settings: userTeamInfo updated with fresh data from DB",
            {
              teamCount: teamsToSet.length,
            },
          );
        }
      })
        .then((userTeamInfoResp: any) => {
          // This returns cached data immediately (if available) or fresh data
          // userTeamInfoResp is an array: [teamsArray, sosResponderData]
          // userTeamInfoResp[0] should be an array of teams
          if (
            userTeamInfoResp &&
            userTeamInfoResp[0] &&
            Array.isArray(userTeamInfoResp[0])
          ) {
            let teamsToSet = userTeamInfoResp[0];

            // If teamId is provided, filter to only show that specific team
            if (
              props.teamId != null &&
              props.teamId !== undefined &&
              props.teamId !== ""
            ) {
              teamsToSet = userTeamInfoResp[0].filter(
                (team: any) => team.teamId === props.teamId,
              );
              console.log("📋 Settings: Filtered teams for teamId", {
                requestedTeamId: props.teamId,
                filteredTeamsCount: teamsToSet.length,
                filteredTeams: teamsToSet.map((t: any) => ({
                  teamId: t.teamId,
                  teamName: t.teamName,
                })),
              });
            }

            setUserTeamInfo(teamsToSet);
            setSosResponderData(userTeamInfoResp[1]);
            console.log("📋 Settings: userTeamInfo loaded", {
              teamCount: teamsToSet.length,
              teams: teamsToSet.map((t: any) => ({
                teamId: t.teamId,
                teamName: t.teamName,
              })),
              propsTeamId: props.teamId,
              shouldShowDropdown: teamsToSet.length > 1 && props.teamId == null,
            });
          } else {
            console.warn(
              "⚠️ Settings: Invalid userTeamInfo response structure",
              userTeamInfoResp,
            );
            setUserTeamInfo([]);
          }
        })
        .catch((err) => {
          console.error("❌ Settings: Error loading userTeamInfo", err);
          setUserTeamInfo([]);
        });
    }
  }, [props.userId, props.teamId]);

  // Check team-specific admin permissions when teamId is provided
  useEffect(() => {
    if (props.teamId != null && props.userId != null) {
      setIsCheckingPermissions(true);
      let permissionCheckCompleted = false;

      getUserPermission(props.teamId, props.userId, (responseData) => {
        // Callback when cached or fresh data arrives
        if (responseData) {
          // DB first; localStorage only when DB has no LANGUAGE_ID.
          // (Committed UI language is driven by TranslationProvider / Teams sync.)
          let languageId = extractUserLanguageId(responseData);
          if (languageId == null || languageId === "") {
            try {
              languageId = localStorage.getItem(USER_LANGUAGE_ID_STORAGE_KEY);
            } catch {
              languageId = null;
            }
          }
          if (languageId != null) {
            userLanguageIdRef.current = languageId;
            applySelectedLanguageFromUserId(languageId, languageOptions);
          }

          if (!permissionCheckCompleted) {
            const isAdmin = responseData.isAdmin === true;
            setIsTeamAdmin(isAdmin);
            setIsCheckingPermissions(false);
            permissionCheckCompleted = true;
            console.log(
              "📋 Settings: Team-specific admin check (from callback)",
              {
                teamId: props.teamId,
                userId: props.userId,
                isAdmin: isAdmin,
              },
            );
          }
        }
      })
        .then((userPermissionData) => {
          // Promise resolves with cached or fresh data
          if (userPermissionData) {
            let languageId = extractUserLanguageId(userPermissionData);
            if (languageId == null || languageId === "") {
              try {
                languageId = localStorage.getItem(USER_LANGUAGE_ID_STORAGE_KEY);
              } catch {
                languageId = null;
              }
            }
            if (languageId != null) {
              userLanguageIdRef.current = languageId;
              applySelectedLanguageFromUserId(languageId, languageOptions);
            }

            if (!permissionCheckCompleted) {
              const isAdmin = userPermissionData.isAdmin === true;
              setIsTeamAdmin(isAdmin);
              setIsCheckingPermissions(false);
              permissionCheckCompleted = true;
              console.log(
                "📋 Settings: Team-specific admin check (from promise)",
                {
                  teamId: props.teamId,
                  userId: props.userId,
                  isAdmin: isAdmin,
                },
              );
            }
          } else if (!permissionCheckCompleted) {
            // No data returned
            setIsTeamAdmin(false);
            setIsCheckingPermissions(false);
            permissionCheckCompleted = true;
            console.warn(
              "⚠️ Settings: No permission data returned for team",
              props.teamId,
            );
          }
        })
        .catch((err) => {
          console.error("❌ Settings: Error checking team permissions", err);
          setIsTeamAdmin(false);
          setIsCheckingPermissions(false);
          permissionCheckCompleted = true;
        });

      // Fallback timeout - if permission check takes too long, assume not admin
      setTimeout(() => {
        if (!permissionCheckCompleted) {
          console.warn(
            "⚠️ Settings: Permission check timeout, defaulting to not admin",
          );
          setIsTeamAdmin(false);
          setIsCheckingPermissions(false);
          permissionCheckCompleted = true;
        }
      }, 5000); // 5 second timeout
    } else {
      // If no teamId, use global admin status
      setIsTeamAdmin(null);
      setIsCheckingPermissions(false);
    }
  }, [props.teamId, props.userId]);

  const refEnableSafetycheckForVisitors = React.useRef(false);
  const refSafetycheckForVisitorsQuestion1 = React.useRef("");
  const refSafetycheckForVisitorsQuestion2 = React.useRef("");
  const refSafetycheckForVisitorsQuestion3 = React.useRef("");

  useEffect(() => {
    if (!openSettingModal || !props.userId) {
      setIncSelectedCrudMembers([]);
      incidentCrudMembers.current = [];
      setSettingModalShow(false);
      setIsLoadingSettingsData(false);
      return;
    }

    if (props.teamId != null && isCheckingPermissions) {
      return;
    }

    const fullAccess =
      props.teamId != null ? isTeamAdmin === true : isAdminUser;

    let cancelled = false;

    const loadSettingsWithFreshData = async () => {
      if (!fullAccess) {
        if (props.teamId) {
          incSelectedTeam.current = props.teamId;
          setCurrentTeamInfo({
            teamId: props.teamId,
            tenant_id: dashboardCtx?.botUserInfo?.tenant_id,
          } as type.UserTeamInfoType);
        }
        setSettingModalShow(true);
        setIsLoadingSettingsData(false);
        return;
      }

      setIsLoadingSettingsData(true);
      try {
        // Serve cached team info immediately while refreshing in the background
        // so opening Settings does not block on a slow userTeamInfo query.
        const pendingSave = pendingSavedSettingsRef.current;
        const userTeamInfoResp = await getUserTeamInfo(
          props.userId,
          false,
          (freshData: any) => {
            if (cancelled || pendingSavedSettingsRef.current) return;
            if (freshData && freshData[0] && Array.isArray(freshData[0])) {
              let freshTeams = freshData[0];
              if (
                props.teamId != null &&
                props.teamId !== undefined &&
                props.teamId !== ""
              ) {
                freshTeams = freshData[0].filter(
                  (team: any) => team.teamId === props.teamId,
                );
              }
              setUserTeamInfo(freshTeams);
              if (freshData[1]) {
                setSosResponderData(freshData[1]);
              }
            }
          },
        );

        if (cancelled) return;

        if (
          !userTeamInfoResp ||
          !userTeamInfoResp[0] ||
          !Array.isArray(userTeamInfoResp[0])
        ) {
          setUserTeamInfo([]);
          setIsLoadingSettingsData(false);
          return;
        }

        let teamsToSet = userTeamInfoResp[0];
        if (
          props.teamId != null &&
          props.teamId !== undefined &&
          props.teamId !== ""
        ) {
          teamsToSet = userTeamInfoResp[0].filter(
            (team: any) => team.teamId === props.teamId,
          );
        }

        // Overlay pending optimistic save onto team rows before binding the form.
        if (pendingSave) {
          teamsToSet = teamsToSet.map((team: any) =>
            team.teamId === pendingSave.teamId
              ? { ...team, ...pendingSave.teamPatch }
              : team,
          );
        }

        setUserTeamInfo(teamsToSet);
        if (userTeamInfoResp[1]) {
          setSosResponderData(userTeamInfoResp[1]);
        }

        if (teamsToSet.length === 0) {
          setIsLoadingSettingsData(false);
          return;
        }

        // Derive selectedteamdata from the fresh data
        let selectedTeamId = "";
        let selectedteamdata: any;
        if (props.teamId != null) {
          const currentteamdata = teamsToSet.find(
            (team: any) => team.teamId === props.teamId,
          );
          if (currentteamdata) {
            selectedTeamId = currentteamdata.teamId;
            setCurrentTeamInfo(currentteamdata);
            selectedteamdata = currentteamdata;
          } else {
            selectedTeamId = teamsToSet[0].teamId;
            setCurrentTeamInfo(teamsToSet[0]);
            selectedteamdata = teamsToSet[0];
          }
        } else {
          selectedTeamId = teamsToSet[0].teamId;
          setCurrentTeamInfo(teamsToSet[0]);
          selectedteamdata = teamsToSet[0];
        }

        if (
          pendingSave &&
          pendingSave.teamId === selectedTeamId
        ) {
          selectedteamdata = {
            ...selectedteamdata,
            ...pendingSave.teamPatch,
          };
        }

        incSelectedTeam.current = selectedTeamId;
        setSettingModalShow(true);

        if (cancelled) return;

        // Check if data is already cached for this team
        const isCached =
          incMemberObjRef.current[selectedTeamId] &&
          incMemberObjRef.current[selectedTeamId].memberData &&
          incMemberObjRef.current[selectedTeamId].memberData.length > 0;

        // Only show loading indicator if data is not cached
        if (!isCached) {
          setIsLoadingSettingsData(true);
          console.log(
            "🔄 Settings: Starting to load settings data for first time...",
          );
        } else {
          console.log("✅ Settings: Using cached data, no loading needed");
        }

        // Only clear ref if it doesn't exist or we need fresh data
        // Don't clear it unnecessarily as it contains cached emergency contacts
        if (!incMemberObjRef.current[selectedTeamId]) {
          incMemberObjRef.current[selectedTeamId] = {};
        }

        // Set initial state from selectedteamdata
        const pendingForTeam =
          pendingSavedSettingsRef.current?.teamId === selectedTeamId
            ? pendingSavedSettingsRef.current
            : null;

        setSafetyCheckScope(selectedteamdata.AVAILABLE_FOR);
        setSmsInfoDisplayOption(selectedteamdata.SMS_INFO_DISPLAY);
        setSendEmailChecked(
          pendingForTeam
            ? pendingForTeam.sendEmailChecked
            : selectedteamdata.SEND_EMAIL,
        );
        if (userLanguageIdRef.current != null) {
          applySelectedLanguageFromUserId(
            userLanguageIdRef.current,
            languageOptions,
          );
        } else {
          try {
            const cachedCulture = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
            if (cachedCulture) setCurrentLanguage(cachedCulture);
          } catch (e) {
            console.warn("Failed to read culture code from localStorage", e);
          }
        }
        // Initialize Integrations from DB JSON column (or pending optimistic save)
        const rawIntegrationConfig = pendingForTeam
          ? JSON.stringify(pendingForTeam.integrationsConfig)
          : (selectedteamdata as any).INTEGRATION_CONFIGURE;
        if (pendingForTeam?.integrationsConfig) {
          phoneLegacyConfigRef.current = false;
          setIntegrationsConfig(pendingForTeam.integrationsConfig);
        } else {
          applyIntegrationsConfigFromRaw(
            rawIntegrationConfig,
            selectedTeamId,
          );
        }
        // Team-level flag returned by getUserTeamInfo: DisableAIGenerateMessage ("true"/"false")
        // If it's "true" => disabled, so enable toggle should be false.
        setEnableAIGenerateMessage(
          pendingForTeam
            ? pendingForTeam.enableAIGenerateMessage
            : parseDisabledFlagFromCsv(
                selectedteamdata?.DisableAIGenerateMessage || true,
              ),
        );

        setAllowUsersToSendSosRequest(
          pendingForTeam
            ? pendingForTeam.allowUsersToSendSosRequest
            : isAllowUsersToSendSosRequest(selectedteamdata),
        );

        // Initialize SOS follow-up settings from team data - Section 1
        setEnableSOSFollowUps(
          pendingForTeam
            ? pendingForTeam.enableSOSFollowUps
            : selectedteamdata.ENABLE_SOS_FOLLOW_UPS === true ||
                selectedteamdata.ENABLE_SOS_FOLLOW_UPS === 1,
        );
        setSosFollowUpCount(
          pendingForTeam
            ? pendingForTeam.sosFollowUpCount
            : selectedteamdata.SOS_FOLLOW_UP_COUNT || 3,
        );
        setSosFollowUpInterval(
          pendingForTeam
            ? Math.max(5, pendingForTeam.sosFollowUpInterval)
            : Math.max(5, selectedteamdata.SOS_FOLLOW_UP_INTERVAL || 5),
        );
        setNotifyInitiatorIfNoResponse(
          pendingForTeam
            ? pendingForTeam.notifyInitiatorIfNoResponse
            : selectedteamdata.NOTIFY_INITIATOR_IF_NO_RESPONSE === true ||
                selectedteamdata.NOTIFY_INITIATOR_IF_NO_RESPONSE === 1,
        );
        setSosInitiatorMessage(
          translateSosInitiatorMessageIfDefault(
            pendingForTeam
              ? pendingForTeam.sosInitiatorMessage
              : selectedteamdata.SOS_INITIATOR_MESSAGE || "",
          ),
        );

        // Initialize SOS follow-up settings from team data - Section 2

        setEnableSOSFollowUpsSection2(
          pendingForTeam
            ? pendingForTeam.enableSOSFollowUpsSection2
            : selectedteamdata.ENABLE_SOS_FOLLOW_UPS_SECTION2 === true ||
                selectedteamdata.ENABLE_SOS_FOLLOW_UPS_SECTION2 === 1,
        );
        setSosFollowUpCountSection2(
          pendingForTeam
            ? pendingForTeam.sosFollowUpCountSection2
            : selectedteamdata.SOS_FOLLOW_UP_COUNT_SECTION2 || 3,
        );
        setSosFollowUpIntervalSection2(
          pendingForTeam
            ? Math.max(5, pendingForTeam.sosFollowUpIntervalSection2)
            : Math.max(5, selectedteamdata.SOS_FOLLOW_UP_INTERVAL_SECTION2 || 5),
        );
        setNotifyAllRespondersIfNoResponse(
          pendingForTeam
            ? pendingForTeam.notifyAllRespondersIfNoResponse
            : selectedteamdata.NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE === true ||
                selectedteamdata.NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE === 1,
        );
        setSosAllRespondersMessage(
          translateSosAllRespondersMessageIfDefault(
            pendingForTeam
              ? pendingForTeam.sosAllRespondersMessage
              : selectedteamdata.SOS_ALL_RESPONDERS_MESSAGE || "",
          ),
        );

        // SOS/Incident channel dropdowns removed (now configured under Integrations)

        const filterSource = parseLocationSourceFromIntegrationConfig(
          (selectedteamdata as any)?.INTEGRATION_CONFIGURE,
        );

        // Track all async data loading operations
        const loadAllData = async () => {
          try {
            // Check if this is first load or using cached data
            const isCached =
              incMemberObjRef.current[selectedTeamId] &&
              incMemberObjRef.current[selectedTeamId].memberData &&
              incMemberObjRef.current[selectedTeamId].memberData.length > 0;

            if (isCached) {
              // Use cached data - bindIncMemberDropdown will load from cache
              console.log(
                "✅ Settings: Using cached data for team",
                selectedTeamId,
              );
              bindIncMemberDropdown(selectedTeamId);
              void getFilterData(selectedTeamId, filterSource);
              setIsLoadingSettingsData(false);
              return;
            }

            // First time loading - fetch all data in parallel
            console.log(
              "🔄 Settings: Fetching fresh data for team",
              selectedTeamId,
            );

            await Promise.all([
              bindIncMemberDropdown(selectedTeamId, { skipEnableCheck: true }),
              Promise.all([
                getenablecheck(selectedTeamId, userAadObjId),
                getSendSMSDetails(selectedTeamId, userAadObjId, phoneNumberField),
                getFilterData(selectedTeamId, filterSource),
              ]).then(([enableCheckData, smsData, filterData]) => {
                // Process enablecheck data
                const pendingVisitor =
                  pendingSavedSettingsRef.current?.teamId === selectedTeamId
                    ? pendingSavedSettingsRef.current
                    : null;
                if (pendingVisitor) {
                  setVisitorSafetyCheckQuestion1(
                    pendingVisitor.visitorSafetyCheckQuestion1,
                  );
                  setVisitorSafetyCheckQuestion2(
                    pendingVisitor.visitorSafetyCheckQuestion2,
                  );
                  setVisitorSafetyCheckQuestion3(
                    pendingVisitor.visitorSafetyCheckQuestion3,
                  );
                  setCheckVisitorSafetyCheckbox(
                    pendingVisitor.checkVisitorSafetyCheckbox,
                  );
                  setShowVisitorSafetyCheckQuestion(
                    pendingVisitor.checkVisitorSafetyCheckbox,
                  );
                } else if (enableCheckData) {
                  const defaultQ1 = t("doYouHaveAnyVisitorsOnSite");
                  const defaultQ2 = t("areAllYourVisitorsSafe");
                  const defaultQ3 = t("howCanIHelp");

                  const question1 =
                    enableCheckData.SafetycheckForVisitorsQuestion1 &&
                    enableCheckData.SafetycheckForVisitorsQuestion1 !== undefined
                      ? translateQuestionIfDefault(
                          enableCheckData.SafetycheckForVisitorsQuestion1,
                          "doYouHaveAnyVisitorsOnSite",
                        )
                      : defaultQ1;
                  setVisitorSafetyCheckQuestion1(question1);

                  const question2 =
                    enableCheckData.SafetycheckForVisitorsQuestion2
                      ? translateQuestionIfDefault(
                          enableCheckData.SafetycheckForVisitorsQuestion2,
                          "areAllYourVisitorsSafe",
                        )
                      : defaultQ2;
                  setVisitorSafetyCheckQuestion2(question2);

                  const question3 =
                    enableCheckData.SafetycheckForVisitorsQuestion3
                      ? translateQuestionIfDefault(
                          enableCheckData.SafetycheckForVisitorsQuestion3,
                          "howCanIHelp",
                        )
                      : defaultQ3;
                  setVisitorSafetyCheckQuestion3(question3);
                  setCheckVisitorSafetyCheckbox(
                    enableCheckData.EnableSafetycheckForVisitors,
                  );
                  setShowVisitorSafetyCheckQuestion(
                    enableCheckData.EnableSafetycheckForVisitors,
                  );
                }

                // Process SMS data
                if (smsData) {
                  setFilterChecked(
                    smsData.filterEnabled &&
                      smsData.IS_APP_PERMISSION_GRANTED &&
                      smsData.IS_APP_PERMISSION_GRANTED != "" &&
                      smsData.IS_APP_PERMISSION_GRANTED != false,
                  );
                  setSendSMSchecked(
                    smsData.send_sms &&
                      smsData.IS_APP_PERMISSION_GRANTED &&
                      smsData.IS_APP_PERMISSION_GRANTED != "" &&
                      smsData.IS_APP_PERMISSION_GRANTED != false,
                  );
                  setSendWhatsappchecked(
                    smsData.send_whatsapp &&
                      smsData.IS_APP_PERMISSION_GRANTED &&
                      smsData.IS_APP_PERMISSION_GRANTED != "" &&
                      smsData.IS_APP_PERMISSION_GRANTED != false,
                  );
                  setIsRefTokenPresent(
                    smsData.IS_APP_PERMISSION_GRANTED &&
                      smsData.IS_APP_PERMISSION_GRANTED != "",
                  );
                  setPhoneNumberField(smsData.PHONE_FIELD || "businessPhones");
                }

                // Process filter data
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
              }),
            ]);

            if (!cancelled) {
              console.log("✅ Settings: All settings data loaded");
              setIsLoadingSettingsData(false);
            }
          } catch (error) {
            console.error("❌ Settings: Error loading settings data", error);
            setIsLoadingSettingsData(false);
          }
        };

        loadAllData();
      } catch (error) {
        if (!cancelled) {
          console.error(
            "❌ Settings: Error loading settings with fresh data",
            error,
          );
          setIsLoadingSettingsData(false);
        }
      }
    };

    loadSettingsWithFreshData();

    return () => {
      cancelled = true;
    };
  }, [
    openSettingModal,
    props.userId,
    props.teamId,
    isTeamAdmin,
    isAdminUser,
    isCheckingPermissions,
  ]);

  const onUserTeamDrpIndexChange = (item: type.drpItemType) => {
    if (item.selectedValue != null) {
      if (!incMemberObjRef.current[item.selectedValue]) {
        incMemberObjRef.current[item.selectedValue] = {};
      }
      let curent = userTeamInfo.filter(
        (ut) => ut.teamId === item.selectedValue,
      );
      setCurrentTeamInfo(curent[0]);
      setSafetyCheckScope(curent[0].AVAILABLE_FOR);
      setSmsInfoDisplayOption(curent[0].SMS_INFO_DISPLAY);
      // Initialize Integrations from DB JSON column
      const rawIntegrationConfig = (curent[0] as any).INTEGRATION_CONFIGURE;
      applyIntegrationsConfigFromRaw(
        rawIntegrationConfig,
        item.selectedValue,
      );

      // Keep selected language based on login LANGUAGE_ID / cached culture code
      if (userLanguageIdRef.current != null) {
        applySelectedLanguageFromUserId(
          userLanguageIdRef.current,
          languageOptions,
        );
      } else {
        try {
          const cachedCulture = localStorage.getItem(USER_CULTURE_CODE_STORAGE_KEY);
          if (cachedCulture) setCurrentLanguage(cachedCulture);
        } catch (e) {
          console.warn("Failed to read culture code from localStorage", e);
        }
      }

      setAllowUsersToSendSosRequest(isAllowUsersToSendSosRequest(curent[0]));

      // Initialize SOS follow-up settings from team data - Section 1
      setEnableSOSFollowUps(
        curent[0].ENABLE_SOS_FOLLOW_UPS === true ||
          curent[0].ENABLE_SOS_FOLLOW_UPS === 1,
      );
      setSosFollowUpCount(curent[0].SOS_FOLLOW_UP_COUNT || 3);
      setSosFollowUpInterval(
        Math.max(5, curent[0].SOS_FOLLOW_UP_INTERVAL || 5),
      );
      setNotifyInitiatorIfNoResponse(
        curent[0].NOTIFY_INITIATOR_IF_NO_RESPONSE === true ||
          curent[0].NOTIFY_INITIATOR_IF_NO_RESPONSE === 1,
      );
      setSosInitiatorMessage(
        translateSosInitiatorMessageIfDefault(
          curent[0].SOS_INITIATOR_MESSAGE || "",
        ),
      );

      // Initialize SOS follow-up settings from team data - Section 2

      setEnableSOSFollowUpsSection2(
        curent[0].ENABLE_SOS_FOLLOW_UPS_SECTION2 === true ||
          curent[0].ENABLE_SOS_FOLLOW_UPS_SECTION2 === 1,
      );
      setSosFollowUpCountSection2(curent[0].SOS_FOLLOW_UP_COUNT_SECTION2 || 3);
      setSosFollowUpIntervalSection2(
        Math.max(5, curent[0].SOS_FOLLOW_UP_INTERVAL_SECTION2 || 5),
      );
      setNotifyAllRespondersIfNoResponse(
        curent[0].NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE === true ||
          curent[0].NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE === 1,
      );
      setSosAllRespondersMessage(
        translateSosAllRespondersMessageIfDefault(
          curent[0].SOS_ALL_RESPONDERS_MESSAGE || "",
        ),
      );

      // SOS/Incident channel dropdowns removed (now configured under Integrations)
      bindIncMemberDropdown(item.selectedValue);
      incSelectedTeam.current = item.selectedValue;
      getenablecheck(item.selectedValue, userAadObjId).then((data: any) => {
        if (data) {
          // Use DB value if exists, otherwise use translated default
          const defaultQ1 = t("doYouHaveAnyVisitorsOnSite");
          const defaultQ2 = t("areAllYourVisitorsSafe");
          const defaultQ3 = t("howCanIHelp");

          const question1 =
            data.SafetycheckForVisitorsQuestion1 &&
            data.SafetycheckForVisitorsQuestion1 !== undefined
              ? translateQuestionIfDefault(
                  data.SafetycheckForVisitorsQuestion1,
                  "doYouHaveAnyVisitorsOnSite",
                )
              : defaultQ1;
          setVisitorSafetyCheckQuestion1(question1);

          const question2 = data.SafetycheckForVisitorsQuestion2
            ? translateQuestionIfDefault(
                data.SafetycheckForVisitorsQuestion2,
                "areAllYourVisitorsSafe",
              )
            : defaultQ2;
          setVisitorSafetyCheckQuestion2(question2);

          const question3 = data.SafetycheckForVisitorsQuestion3
            ? translateQuestionIfDefault(
                data.SafetycheckForVisitorsQuestion3,
                "howCanIHelp",
              )
            : defaultQ3;
          setVisitorSafetyCheckQuestion3(question3);
          setCheckVisitorSafetyCheckbox(data.EnableSafetycheckForVisitors);
          setShowVisitorSafetyCheckQuestion(data.EnableSafetycheckForVisitors);
        }
      });
      getSendSMSDetails(
        item.selectedValue,
        userAadObjId,
        phoneNumberField,
      ).then((data: any) => {
        console.log(data);
        if (data) {
          setFilterChecked(
            data.filterEnabled &&
              data.IS_APP_PERMISSION_GRANTED &&
              data.IS_APP_PERMISSION_GRANTED != "" &&
              data.IS_APP_PERMISSION_GRANTED != false,
          );
          setSendSMSchecked(
            data.send_sms &&
              data.IS_APP_PERMISSION_GRANTED &&
              data.IS_APP_PERMISSION_GRANTED != "" &&
              data.IS_APP_PERMISSION_GRANTED != false,
          );
          setSendWhatsappchecked(
            data.send_whatsapp &&
              data.IS_APP_PERMISSION_GRANTED &&
              data.IS_APP_PERMISSION_GRANTED != "" &&
              data.IS_APP_PERMISSION_GRANTED != false,
          );
          setIsRefTokenPresent(
            data.IS_APP_PERMISSION_GRANTED &&
              data.IS_APP_PERMISSION_GRANTED != "" &&
              data.IS_APP_PERMISSION_GRANTED != false,
          );
          setPhoneNumberField(data.PHONE_FIELD || "businessPhones");
        }
      });

      const teamFilterSource = parseLocationSourceFromIntegrationConfig(
        (curent[0] as any)?.INTEGRATION_CONFIGURE,
      );

      getFilterData(item.selectedValue, teamFilterSource).then((filterData: any) => {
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
      let rows = sosResponderData.filter(
        (s) => s.TEAM_ID === item.selectedValue,
      );
      if (rows && rows.length > 0) {
        setSelectedMembersText(`${rows.length} ${t("mappingSAdded")}`);
      }
    }
  };

  const onIncMemberSelectDeselect = (selectedList, selectedItem) => {
    // You can't remove yourself from the admins (the API keeps you anyway): put yourself back.
    const me = props.userId;
    const meRow = (incidentMembers.current || []).find((m) => m?.userAadObjId === me);
    if (me && meRow && !(selectedList || []).some((m) => m?.userAadObjId === me)) {
      selectedList = [...(selectedList || []), meRow];
    }
    setIncSelectedMembers(selectedList);
    incidentMembers.current = selectedList;
    incMemberObjRef.current[incSelectedTeam.current]["superUsers"] =
      selectedList;
    if (selectedList && selectedList.length > 0) {
      var superUsers = selectedList.map((member) => member.userAadObjId);
      const superUserStr =
        superUsers && superUsers.length > 0 ? superUsers.join(",") : "";
      setSuperAdmin(incSelectedTeam.current, superUserStr,props.userId);
    }
  };

  const onIncCrudMemberSelectDeselect = (selectedList, selectedItem) => {
    setIncSelectedCrudMembers(selectedList);
    incidentCrudMembers.current = selectedList;
    if (!incMemberObjRef.current[incSelectedTeam.current]) {
      incMemberObjRef.current[incSelectedTeam.current] = {};
    }
    incMemberObjRef.current[incSelectedTeam.current]["iscreateIncidentUser"] =
      selectedList;
  };

  const onIncResponseSelectDeselect = (selectedList, selectedItem) => {
    setIncSelectedRespTeams(selectedList);
    incidentResponseTeam.current = selectedList;
    incMemberObjRef.current[incSelectedTeam.current]["selectedTeams"] =
      selectedList;
  };

  const onEmergencyContactsSelectDeselect = (selectedList, selectedItem) => {
    setSelectedEmergencyContacts(selectedList);
    incMemberObjRef.current[incSelectedTeam.current]["emergencyContacts"] =
      selectedList;
  };

  const handleSubmit = () => {
    if (isSavingSettings) {
      return;
    }
    try {
      // Non-admin: language preference only (no full team settings path).
      if (!canAccessFullSettings) {
        setIsSavingSettings(true);
        void (async () => {
          try {
            await commitPendingLanguagePreference();
            handleCloseSettingsDrawer();
          } catch (err) {
            showError(err, "Error", "Error saving language preference");
            processError(err, "", "", userAadObjId, "error in language-only save");
          } finally {
            setIsSavingSettings(false);
          }
        })();
        return;
      }

      const teamId = incSelectedTeam.current;
      let superUsers = [],
        selectedTeams = [],
        emergencyContactIds = [],
        iscreateIncidentUserIds = [];

      if (
        incidentResponseTeam?.current &&
        incidentResponseTeam?.current?.length > 0
      ) {
        selectedTeams = incidentResponseTeam.current;
      }
      if (
        incidentMembers &&
        incidentMembers.current &&
        incidentMembers.current.length > 0
      ) {
        superUsers = incidentMembers.current.map(
          (member) => member.userAadObjId,
        );

        // Owners/installers can be removed; the person saving always stays an admin.
        const myAadObjId = props.userId;
        if (myAadObjId != null && !superUsers.includes(myAadObjId)) {
          superUsers.push(myAadObjId);
        }
      }

      if (!superUsers || superUsers.length === 0) {
        setNotificationText(t("atLeastOneAdminMustBeSelected"));
        setShowNotification(true);
        return;
      }

      if (
        incidentCrudMembers &&
        incidentCrudMembers.current &&
        incidentCrudMembers.current.length > 0
      ) {
        iscreateIncidentUserIds = incidentCrudMembers.current.map(
          (member) => member.userAadObjId,
        );
      }

      if (selectedEmergencyContacts && selectedEmergencyContacts.length > 0) {
        emergencyContactIds = selectedEmergencyContacts.map(
          (contact) => contact.userAadObjId,
        );
      }

      const superUserStr =
        superUsers && superUsers.length > 0 ? superUsers.join(",") : "";
      const iscreateIncidentUserStr =
        iscreateIncidentUserIds && iscreateIncidentUserIds.length > 0
          ? iscreateIncidentUserIds.join(",")
          : "";
      const emergencyContactsStr =
        emergencyContactIds && emergencyContactIds.length > 0
          ? emergencyContactIds.join(",")
          : "";

      if (teamId) {
        setIsSavingSettings(true);

        // Apply pending language before close so UI switches with Save.
        void commitPendingLanguagePreference();

        // Optimistic local updates + close immediately so the UI is not blocked
        // by the (often slow) saveUserSetting API.
        pendingSavedSettingsRef.current = {
          teamId,
          teamPatch: {
            ENABLE_SOS_FOLLOW_UPS: enableSOSFollowUps,
            ENABLE_SOS_FOLLOW_UPS_SECTION2: enableSOSFollowUpsSection2,
            SOS_FOLLOW_UP_COUNT: sosFollowUpCount,
            SOS_FOLLOW_UP_INTERVAL: sosFollowUpInterval,
            NOTIFY_INITIATOR_IF_NO_RESPONSE: notifyInitiatorIfNoResponse,
            SOS_INITIATOR_MESSAGE: sosInitiatorMessage,
            SOS_FOLLOW_UP_COUNT_SECTION2: sosFollowUpCountSection2,
            SOS_FOLLOW_UP_INTERVAL_SECTION2: sosFollowUpIntervalSection2,
            NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE:
              notifyAllRespondersIfNoResponse,
            SOS_ALL_RESPONDERS_MESSAGE: sosAllRespondersMessage,
            SEND_EMAIL: sendEmailChecked,
            ALLOW_USERS_TO_SEND_SOS_REQUEST: allowUsersToSendSosRequest,
            INTEGRATION_CONFIGURE: JSON.stringify(integrationsConfig),
            DisableAIGenerateMessage: enableAIGenerateMessage
              ? "false"
              : "true",
          },
          integrationsConfig: JSON.parse(JSON.stringify(integrationsConfig)),
          enableAIGenerateMessage,
          checkVisitorSafetyCheckbox,
          visitorSafetyCheckQuestion1,
          visitorSafetyCheckQuestion2,
          visitorSafetyCheckQuestion3,
          enableSOSFollowUps,
          sosFollowUpCount,
          sosFollowUpInterval,
          notifyInitiatorIfNoResponse,
          sosInitiatorMessage,
          enableSOSFollowUpsSection2,
          sosFollowUpCountSection2,
          sosFollowUpIntervalSection2,
          notifyAllRespondersIfNoResponse,
          sosAllRespondersMessage,
          allowUsersToSendSosRequest,
          sendEmailChecked,
        };

        if (incMemberObjRef.current[teamId]) {
          incMemberObjRef.current[teamId]["emergencyContacts"] =
            selectedEmergencyContacts;
          incMemberObjRef.current[teamId]["iscreateIncidentUser"] =
            incidentCrudMembers.current;
        }

        setUserTeamInfo((prevUserTeamInfo) => {
          const updatedTeams = prevUserTeamInfo.map((team: any) => {
            if (team.teamId === teamId) {
              return {
                ...team,
                ENABLE_SOS_FOLLOW_UPS: enableSOSFollowUps,
                ENABLE_SOS_FOLLOW_UPS_SECTION2: enableSOSFollowUpsSection2,
                SOS_FOLLOW_UP_COUNT: sosFollowUpCount,
                SOS_FOLLOW_UP_INTERVAL: sosFollowUpInterval,
                NOTIFY_INITIATOR_IF_NO_RESPONSE: notifyInitiatorIfNoResponse,
                SOS_INITIATOR_MESSAGE: sosInitiatorMessage,
                SOS_FOLLOW_UP_COUNT_SECTION2: sosFollowUpCountSection2,
                SOS_FOLLOW_UP_INTERVAL_SECTION2: sosFollowUpIntervalSection2,
                NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE:
                  notifyAllRespondersIfNoResponse,
                SOS_ALL_RESPONDERS_MESSAGE: sosAllRespondersMessage,
                SEND_EMAIL: sendEmailChecked,
                ALLOW_USERS_TO_SEND_SOS_REQUEST: allowUsersToSendSosRequest,
                INTEGRATION_CONFIGURE: JSON.stringify(integrationsConfig),
              };
            }
            return team;
          });
          try {
            localStorageCache.set(
              "userTeamData",
              [updatedTeams, sosResponderData],
              {
                userAadObjId: props.userId,
              },
            );
            const locationSource = integrationsConfig?.location?.source;
            const saveTenantId = String(
              currentTeamInfo?.tenant_id ||
                dashboardCtx?.botUserInfo?.tenantid ||
                dashboardCtx?.botUserInfo?.tenant_id ||
                "",
            ).trim();
            if (
              locationSource === "manual" ||
              locationSource === "office365"
            ) {
              if (saveTenantId) {
                writeTenantLocationSource(saveTenantId, locationSource);
              } else if (teamId) {
                writeTeamLocationSource(teamId, locationSource);
              }
            }
            const phoneSource = integrationsConfig?.phone?.source;
            if (
              teamId &&
              (phoneSource === "spreadsheet" || phoneSource === "office365")
            ) {
              writeTeamPhoneSource(teamId, phoneSource);
            }
          } catch (e) {
            console.warn("Settings: Failed to update userTeamData cache", e);
          }
          setUserTeamData(updatedTeams);
          return updatedTeams;
        });

        setCurrentTeamInfo((prevCurrentTeamInfo: any) => {
          if (prevCurrentTeamInfo.teamId === teamId) {
            return {
              ...prevCurrentTeamInfo,
              ENABLE_SOS_FOLLOW_UPS: enableSOSFollowUps,
              ENABLE_SOS_FOLLOW_UPS_SECTION2: enableSOSFollowUpsSection2,
              SOS_FOLLOW_UP_COUNT: sosFollowUpCount,
              SOS_FOLLOW_UP_INTERVAL: sosFollowUpInterval,
              NOTIFY_INITIATOR_IF_NO_RESPONSE: notifyInitiatorIfNoResponse,
              SOS_INITIATOR_MESSAGE: sosInitiatorMessage,
              SOS_FOLLOW_UP_COUNT_SECTION2: sosFollowUpCountSection2,
              SOS_FOLLOW_UP_INTERVAL_SECTION2: sosFollowUpIntervalSection2,
              NOTIFY_ALL_RESPONDERS_IF_NO_RESPONSE:
                notifyAllRespondersIfNoResponse,
              SOS_ALL_RESPONDERS_MESSAGE: sosAllRespondersMessage,
              SEND_EMAIL: sendEmailChecked,
              ALLOW_USERS_TO_SEND_SOS_REQUEST: allowUsersToSendSosRequest,
              INTEGRATION_CONFIGURE: JSON.stringify(integrationsConfig),
            };
          }
          return prevCurrentTeamInfo;
        });

        handleCloseSettingsDrawer();

        saveUserSetting(
          teamId,
          superUserStr,
          props.userId,
          selectedTeams,
          checkVisitorSafetyCheckbox,
          visitorSafetyCheckQuestion1,
          visitorSafetyCheckQuestion2,
          visitorSafetyCheckQuestion3,
          emergencyContactsStr,
          iscreateIncidentUserStr,
          enableSOSFollowUps,
          sosFollowUpCount,
          sosFollowUpInterval,
          notifyInitiatorIfNoResponse,
          sosInitiatorMessage,
          sosFollowUpCountSection2,
          sosFollowUpIntervalSection2,
          notifyAllRespondersIfNoResponse,
          sosAllRespondersMessage,
          enableSOSFollowUpsSection2,
          JSON.stringify(integrationsConfig),
          allowUsersToSendSosRequest,
        )
          .then((resp: any) => {
            console.log(resp);
            const saveFailed =
              !resp ||
              (resp.data &&
                typeof resp.data === "object" &&
                resp.data.error);
            if (saveFailed) {
              pendingSavedSettingsRef.current = null;
              showError(
                resp?.data?.error || "Error: Please try again",
                "Error",
                "Error saving user settings",
              );
              return;
            }

            void (async () => {
              try {
                const tenantId = currentTeamInfo?.tenant_id;
                if (tenantId) {
                  const messageFormat =
                    integrationsConfig?.channels?.sms?.sms?.messageFormat ||
                    "includeHyperlink";
                  const preferredNumber =
                    integrationsConfig?.channels?.sms?.sms?.preferredNumber ||
                    "businessPhones";
                  await setfields(
                    tenantId,
                    messageFormat,
                    preferredNumber,
                    userAadObjId || props?.userId,
                  );
                }
              } catch (err: any) {
                console.error(
                  "Error saving integrations config via setfields:",
                  err,
                );
              }

              try {
                await saveManageColumns(
                  String(props.userId),
                  String(teamId),
                  "DisableAIGenerateMessage",
                  enableAIGenerateMessage ? "1" : "0",
                );

                const [refreshed, refreshedTeamInfo] = await Promise.all([
                  getUserPermission(
                    String(teamId),
                    String(props.userId),
                    (responseData) => {
                      if (responseData) setUserPermissionData(responseData);
                    },
                  ),
                  getUserTeamInfo(props.userId, true),
                ]);
                if (refreshed) setUserPermissionData(refreshed);
                if (
                  refreshedTeamInfo?.[0] &&
                  Array.isArray(refreshedTeamInfo[0])
                ) {
                  setUserTeamData(refreshedTeamInfo[0]);
                }
              } catch (err: any) {
                console.error(
                  "Error saving AI-generate disable setting:",
                  err,
                );
              } finally {
                // Server + cache are caught up; reopen can safely force-refresh.
                if (pendingSavedSettingsRef.current?.teamId === teamId) {
                  pendingSavedSettingsRef.current = null;
                }
              }
            })();
          })
          .catch((err) => {
            pendingSavedSettingsRef.current = null;
            processError(
              err,
              props?.teamId,
              props?.userName,
              userAadObjId,
              "error in saveUserSetting",
            );
            showError(err, "Error", "Error saving user settings");
          })
          .finally(() => {
            setIsSavingSettings(false);
          });
      }
    } catch (err) {
      setIsSavingSettings(false);
      showError(err, "Error", "Error in handleSubmit");
      processError(err, "", "", userAadObjId, "error in handleSubmit");
    }
  };

  const onFilterCheck = (e) => {
    if (e.target.checked) {
      if (isRefTokenPresent) {
        saveFilterChecked(incSelectedTeam.current, 1);
        setFilterChecked(true);
        updateLocationConfig("office365");
      } else {
       // e.stopPropagation();
        triggerForPermission.current = "Filter";
        setOpenPermissionDialog(true);
      }
    } else {
      saveFilterChecked(incSelectedTeam.current, 0);
      setFilterChecked(false);
      if (getLocationSource() === "office365") {
        updateLocationConfig(null);
      }
    }
  };
  const onSendSMSCheck = (e) => {
    if (e.target.checked) {
      if (isRefTokenPresent) {
        setSendSMS(incSelectedTeam.current, 1, phoneNumberField);
        setSendSMSchecked(true);
      } else {
        e.stopPropagation();
        triggerForPermission.current = "SMS";
        setOpenPermissionDialog(true);
      }
    } else {
      setSendSMS(incSelectedTeam.current, 0, phoneNumberField);
      setSendSMSchecked(false);
    }
  };
  const onSendEmailCheck = (e) => {
    setSendEmailChecked(e.target.checked);
    setSendEmail(incSelectedTeam.current, e.target.checked);
  };
  const onSendWhatsappCheck = (e) => {
    if (e.target.checked) {
      if (isRefTokenPresent) {
        setSendWhatsapp(incSelectedTeam.current, 1, phoneNumberField);
        setSendWhatsappchecked(true);
      } else {
        e.stopPropagation();
        triggerForPermission.current = "Whatsapp";
        setOpenPermissionDialog(true);
      }
    } else {
      setSendWhatsapp(incSelectedTeam.current, 0, phoneNumberField);
      setSendWhatsappchecked(false);
    }
  };
  const OnEnableSafetyCheckVisitorclick = (e) => {
    const flag = e.target.checked;
    setShowVisitorSafetyCheckQuestion(flag);
    setCheckVisitorSafetyCheckbox(flag);
  };
  const handleVisitorSafetyCheckQuestion1Change = (event) => {
    setVisitorSafetyCheckQuestion1(event.target.value);
  };
  const handleVisitorSafetyCheckQuestion2Change = (event) => {
    setVisitorSafetyCheckQuestion2(event.target.value);
  };
  const handleVisitorSafetyCheckQuestion3Change = (event) => {
    setVisitorSafetyCheckQuestion3(event.target.value);
  };

  const onCancel = () => {
    handleCloseSettingsDrawer();
    const selectedTeamId = userTeamInfo[0]["teamId"];
    incMemberObjRef.current[selectedTeamId] = {};
  };
  const handleMappingSave = (rows) => {
    // Force refresh after saving mapping to get updated data
    getUserTeamInfo(props.userId, true, (freshData: any) => {
      if (freshData && freshData[0] && Array.isArray(freshData[0])) {
        let teamsToSet = freshData[0];
        if (
          props.teamId != null &&
          props.teamId !== undefined &&
          props.teamId !== ""
        ) {
          teamsToSet = freshData[0].filter(
            (team: any) => team.teamId === props.teamId,
          );
        }
        setUserTeamInfo(teamsToSet);
        if (freshData[1]) {
          setSosResponderData(freshData[1]);
        }
      }
    }).then((userTeamInfoResp: any) => {
      if (userTeamInfoResp && userTeamInfoResp[0]) {
        let teamsToSet = userTeamInfoResp[0];
        if (
          props.teamId != null &&
          props.teamId !== undefined &&
          props.teamId !== ""
        ) {
          teamsToSet = userTeamInfoResp[0].filter(
            (team: any) => team.teamId === props.teamId,
          );
        }
        setUserTeamInfo(teamsToSet);
        if (userTeamInfoResp[1]) {
          setSosResponderData(userTeamInfoResp[1]);
        }
      }
    });
    setSelectedMembersText(`${rows.length} ${t("mappingSAdded")}`);
  };

  const handleSettingsClick = () => {
    if (props.disabled) {
      return;
    }

    console.log("🔧 Settings button clicked", {
      teamId: props.teamId,
      userId: props.userId,
      isAdminUser,
      isTeamAdmin,
      isCheckingPermissions,
    });

    // Clear any prior toast (e.g. success from last save); avoids replay when reopening.
    setShowNotification(false);
    setNotificationText("");
    setNotificationAutohide(true);
    setNotificationDelay(3000);

    console.log("✅ Settings: Opening modal");
    setSelectedSection("general");
    setOpenSettingModal(true);
  };

  const restoreFocusToElement = (target: HTMLElement | null) => {
    if (!openSettingModal || !target) return;
    if (!document.contains(target)) return;
    if (document.activeElement === target) return;
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
  };

  const closeIntegrationConfigPanel = () => {
    integrationRestoreFocusPendingRef.current = true;
    setOpenIntegrationConfigPanel(null);
    setIntegrationPanelDraft(null);
    window.setTimeout(() => {
      const resolveTriggerEl = (): HTMLElement | null => {
        const targetId = integrationReturnFocusIdRef.current;
        if (targetId) {
          const byId = document.getElementById(targetId);
          if (byId instanceof HTMLElement) return byId;
        }
        return integrationReturnFocusRef.current;
      };
      const tryRestoreFocus = (attempt: number) => {
        const triggerEl = resolveTriggerEl();
        if (!triggerEl || !document.contains(triggerEl)) {
          integrationReturnFocusRef.current = null;
          integrationReturnFocusIdRef.current = null;
          integrationRestoreFocusPendingRef.current = false;
          return;
        }

        const isDisabled =
          triggerEl.getAttribute("aria-disabled") === "true" ||
          ((triggerEl as HTMLButtonElement).disabled ?? false);
        const style = window.getComputedStyle(triggerEl);
        const isHidden =
          style.display === "none" || style.visibility === "hidden";
        if (isDisabled || isHidden) {
          integrationReturnFocusRef.current = null;
          integrationReturnFocusIdRef.current = null;
          integrationRestoreFocusPendingRef.current = false;
          return;
        }

        restoreFocusToElement(triggerEl);
        if (document.activeElement === triggerEl || attempt > 0) {
          integrationReturnFocusRef.current = null;
          integrationReturnFocusIdRef.current = null;
          integrationRestoreFocusPendingRef.current = false;
          return;
        }
        window.setTimeout(() => {
          tryRestoreFocus(attempt + 1);
        }, 0);
      };

      tryRestoreFocus(0);
    }, 0);
  };

  const closeSosFollowUpConfigPanel = () => {
    setOpenSosFollowUpPanel(null);
    setSosFollowUpDraft(null);
    window.setTimeout(() => {
      const triggerEl = sosFollowUpReturnFocusRef.current;
      sosFollowUpReturnFocusRef.current = null;
      restoreFocusToElement(triggerEl);
    }, 0);
  };

  const handleCloseSettingsDrawer = () => {
    // Discard unsaved language draft (committed preference stays as-is).
    resetLanguageDraftToCommitted();
    setOpenSettingModal(false);
    // Toast lives inside this Dialog; closing unmounts it before autohide onClose runs,
    // so we must clear notification state here or it replays when Settings reopens.
    setShowNotification(false);
    setNotificationText("");
    setNotificationAutohide(true);
    setNotificationDelay(3000);
    setSelectedSection("general");
    setOpenIntegrationConfigPanel(null);
    setIntegrationPanelDraft(null);
    integrationReturnFocusRef.current = null;
    integrationReturnFocusIdRef.current = null;
    setOpenSosFollowUpPanel(null);
    setSosFollowUpDraft(null);
    sosFollowUpReturnFocusRef.current = null;
    setShowRecipientPopup(false);
    props.onClose();
    window.setTimeout(() => {
      const launcher = settingsLauncherRef.current;
      if (!launcher) return;
      if (document.activeElement === launcher) return;
      try {
        launcher.focus({ preventScroll: true });
      } catch {
        launcher.focus();
      }
    }, 0);
  };

  useEffect(() => {
    if (!openIntegrationConfigPanel) {
      previousIntegrationPanelRef.current = null;
      return;
    }
    const panelJustOpened =
      previousIntegrationPanelRef.current !== openIntegrationConfigPanel;
    previousIntegrationPanelRef.current = openIntegrationConfigPanel;

    if (!panelJustOpened) return;

    // Move focus into the panel so keyboard users can reach it immediately.
    const t = window.setTimeout(() => {
      const panelEl = integrationPanelRef.current;
      const activeEl = document.activeElement as HTMLElement | null;
      if (panelEl && activeEl && (activeEl === panelEl || panelEl.contains(activeEl))) {
        return;
      }
      if (panelEl) {
        try {
          panelEl.focus({ preventScroll: true });
          return;
        } catch {
          panelEl.focus();
          return;
        }
      }
      const titleEl = integrationPanelTitleRef.current;
      if (!titleEl) return;
      if (activeEl && (activeEl === titleEl || titleEl.contains(activeEl))) return;
      titleEl.focus({ preventScroll: true });
    }, 0);
    return () => {
      window.clearTimeout(t);
    };
  }, [openIntegrationConfigPanel]);

  useEffect(() => {
    if (!openSosFollowUpPanel) {
      previousSosFollowUpPanelRef.current = null;
      return;
    }
    const panelJustOpened =
      previousSosFollowUpPanelRef.current !== openSosFollowUpPanel;
    previousSosFollowUpPanelRef.current = openSosFollowUpPanel;
    if (!panelJustOpened) return;

    const t = window.setTimeout(() => {
      const inputEl = sosFollowUpCountInputRef.current;
      if (!inputEl) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && activeEl === inputEl) return;
      try {
        inputEl.focus({ preventScroll: true });
      } catch {
        inputEl.focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(t);
    };
  }, [openSosFollowUpPanel]);

  useEffect(() => {
    if (!openSettingModal) {
      languageDropdownOpenRef.current = false;
      return;
    }

    const onPointerDownCapture = (event: PointerEvent) => {
      if (!languageDropdownOpenRef.current) return;
      const root = languageMultiselectRootRef.current;
      const target = event.target as Node | null;
      if (!root || !target) return;
      if (root.contains(target)) return;
      closeLanguageDropdownUi();
    };

    const onKeyDownCapture = (event: KeyboardEvent) => {
      if (!languageDropdownOpenRef.current) return;
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeLanguageDropdownUi();
    };

    document.addEventListener("pointerdown", onPointerDownCapture, true);
    document.addEventListener("keydown", onKeyDownCapture, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDownCapture, true);
      document.removeEventListener("keydown", onKeyDownCapture, true);
      markLanguageDropdownClosed();
    };
  }, [openSettingModal, closeLanguageDropdownUi, markLanguageDropdownClosed]);

  useEffect(() => {
    if (!openSettingModal) return;
    // Nested Configure Locations MultiSelect search loses focus when Settings
    // steals it back (interval / focusin). Pause the trap while that panel is open.
    if (openLocationConfigDialog) return;

    const bringFocusBackInsideSettings = () => {
      // Do not fight the language dropdown (search input / list focus).
      if (languageDropdownOpenRef.current) return;
      if (checkStatusGroupListOpenRef.current) return;
      const surface = settingsDialogSurfaceRef.current;
      if (!surface) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && surface.contains(activeEl)) return;

      if (integrationRestoreFocusPendingRef.current) return;

      if (
        openIntegrationConfigPanel &&
        activeEl &&
        integrationPanelRef.current?.contains(activeEl)
      ) {
        return;
      }

      // Allow focus in nested top-level dialogs opened from Settings.
      // Check Status (`open`) uses a Combobox whose listbox is portaled outside the
      // settings surface; pulling focus back here closes the dropdown (~250ms tick).
      if (
        openOrgGuideDialog ||
        auditTrailDialogOpen ||
        openPermissionDialog ||
        showRecipientPopup ||
        open
      ) {
        return;
      }

      if (
        activeEl &&
        (activeEl.closest('[data-check-status-dialog="true"]') ||
          activeEl.closest("#checkStatusGroupCombobox") ||
          activeEl.closest(".check-status-group-picker") ||
          activeEl.closest('[role="listbox"][id*="checkStatus"]'))
      ) {
        return;
      }

      const lastFocusedInsideSurface = (() => {
        const lastFocused = lastSettingsFocusedRef.current;
        if (!lastFocused) return null;
        if (surface.contains(lastFocused)) return lastFocused;
        const lastFocusedId = lastFocused.id;
        if (!lastFocusedId) return null;
        const replacement = document.getElementById(lastFocusedId);
        if (!replacement || !surface.contains(replacement)) return null;
        lastSettingsFocusedRef.current = replacement as HTMLElement;
        return replacement as HTMLElement;
      })();

      const fallbackTarget =
        lastFocusedInsideSurface ||
        (surface.querySelector(
          "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
        ) as HTMLElement | null);

      if (!fallbackTarget) return;
      if (document.activeElement === fallbackTarget) return;
      try {
        fallbackTarget.focus({ preventScroll: true });
      } catch {
        fallbackTarget.focus();
      }
    };

    const onDocumentFocusIn = (event: FocusEvent) => {
      const surface = settingsDialogSurfaceRef.current;
      if (!surface) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;

      if (surface.contains(target)) {
        lastSettingsFocusedRef.current = target;
        return;
      }

      window.setTimeout(() => {
        if (!openSettingModal) return;
        bringFocusBackInsideSettings();
      }, 0);
    };

    const intervalId = window.setInterval(() => {
      if (!openSettingModal) return;
      bringFocusBackInsideSettings();
    }, 250);

    document.addEventListener("focusin", onDocumentFocusIn);
    return () => {
      document.removeEventListener("focusin", onDocumentFocusIn);
      window.clearInterval(intervalId);
    };
  }, [
    openSettingModal,
    openOrgGuideDialog,
    auditTrailDialogOpen,
    openPermissionDialog,
    showRecipientPopup,
    openIntegrationConfigPanel,
    openLocationConfigDialog,
    open,
  ]);

  const isSettingsDrawerOpen = Boolean(
    openIntegrationConfigPanel ||
      openLocationConfigDialog ||
      openSosFollowUpPanel,
  );

  return (
    <>
      <FluentProvider
        theme={userTheme}
        style={{ display: "inline-block" }}
      >
        <Tooltip
          content={
            props.disabled
              ? props.disabledTooltip || t("renewalBannerExpired")
              : t("settingsTitle")
          }
          relationship="label"
        >
          <span
            style={{
              display: "inline-flex",
              cursor: props.disabled ? "not-allowed" : "pointer",
            }}
          >
            <Button
              ref={settingsLauncherRef}
              aria-label={t("settingsTitle")}
              data-track-module="Settings"
              data-track-action="Open Settings"
              disabled={!!props.disabled}
              style={{
                margin: 0,
                backgroundColor: tokens.colorNeutralBackground1,
                borderColor: tokens.colorNeutralBackground1,
                width: "41px",
                height: "41px",
                padding: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: "41px",
                opacity: props.disabled ? 0.45 : 1,
                pointerEvents: props.disabled ? "none" : "auto",
              }}
              onClick={handleSettingsClick}
              className="topNavBarBtnLight spnBtn"
            >
              <Settings24Regular style={{ fontSize: "20px", color: tokens.colorNeutralForeground1 }} />
            </Button>
          </span>
        </Tooltip>

        <Dialog
          open={openSettingModal}
          onOpenChange={(_, data) => {
            if (data.open) {
              setOpenSettingModal(true);
              return;
            }
            // Prevent dismissing while a save is in flight.
            if (isSavingSettings) {
              return;
            }
            // Installation Guide sits on top of Settings. Esc should close the guide only.
            if (openOrgGuideDialog) {
              setOpenOrgGuideDialog(false);
              return;
            }
            if (auditTrailDialogOpen) {
              auditTrailRequestIdRef.current += 1;
              setAuditTrailDialogOpen(false);
              setAuditTrailRows([]);
              setAuditTrailLoading(false);
              setAuditTrailError(null);
              return;
            }
            // Nested recipient dialog is open: keep parent settings dialog active.
            if (showRecipientPopup) {
              return;
            }
            if (openSosFollowUpPanel) {
              closeSosFollowUpConfigPanel();
              return;
            }
            if (openIntegrationConfigPanel) {
              closeIntegrationConfigPanel();
              return;
            }
            if (openLocationConfigDialog) {
              setOpenLocationConfigDialog(false);
              resetManualLocationForm();
              return;
            }
            handleCloseSettingsDrawer();
          }}
        >
          <DialogSurface
            ref={settingsDialogSurfaceRef}
            className="settings-dialog-surface"
            aria-labelledby={settingsDialogTitleId}
            aria-describedby={settingsDialogDescriptionId}
            style={{
              maxWidth: 880,
              width: "90vw",
              maxHeight: "min(780px, calc(100vh - 24px))",
              height: "min(780px, calc(100vh - 24px))",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <DialogBody
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
                maxHeight: "95vh",
                overflow: "hidden",
                width: "100%",
              }}
            >
              <DialogTitle
                id={settingsDialogTitleId}
                style={{
                  marginBottom: "5px",
                  flexShrink: 0,
                  fontFamily: '"Segoe UI", Helvetica, Arial, sans-serif',
                }}
                action={
                  <Button
                    appearance="subtle"
                    icon={<Dismiss24Regular />}
                    aria-label={t("close")}
                    disabled={isSavingSettings}
                    onClick={() => {
                      if (isSavingSettings) {
                        return;
                      }
                      handleCloseSettingsDrawer();
                    }}
                  />
                }
              >
                {t("settingsTitle")}
              </DialogTitle>

              <DialogContent
                style={{
                  borderTop: "1px solid #d1d1d1",
                  position: "relative",
                  flex: 1,
                  minHeight: 0,
                  display: "flex",
                  flexDirection: "column",
                  // Dialog itself never scrolls; only the settings list or drawer body scrolls.
                  overflow: "hidden",
                  paddingBottom: 0,
                }}
              >
                <div
                  id={settingsDialogDescriptionId}
                  style={{
                    position: "absolute",
                    width: 1,
                    height: 1,
                    padding: 0,
                    margin: -1,
                    overflow: "hidden",
                    clip: "rect(0, 0, 0, 0)",
                    whiteSpace: "nowrap",
                    border: 0,
                  }}
                >
                  Settings dialog. Use tab to move through controls.
                  {canAccessFullSettings
                    ? " Use the left section menu to switch between General, Security, Integrations, Incident, and SOS settings."
                    : " Choose your language preference."}
                </div>
                {/* Main pane: settings list OR drawer overlay. Save footer stays below this. */}
                <div
                  id="settings-drawer-host"
                  style={{
                    position: "relative",
                    flex: 1,
                    minHeight: 0,
                    overflow: "hidden",
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                {isCheckingPermissions ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "12px",
                      padding: "40px 20px",
                      flex: 1,
                      minHeight: 0,
                    }}
                  >
                    <Spinner size="medium" />
                    <span style={{ fontSize: "14px", color: tokens.colorNeutralForeground2 }}>
                      {t("loading")}
                    </span>
                  </div>
                ) : canAccessFullSettings && isLoadingSettingsData ? (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "12px",
                      padding: "40px 20px",
                      flex: 1,
                      minHeight: 0,
                    }}
                  >
                    <Spinner size="medium" />
                    <span style={{ fontSize: "14px", color: tokens.colorNeutralForeground2 }}>
                      {t("loadingSettings")}
                    </span>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      flex: 1,
                      minHeight: 0,
                      overflow: "hidden",
                    }}
                  >
                    <NavDrawer
                      className="navDrawer"
                      open
                      type="inline"
                      selectedValue={selectedSection}
                      aria-label={t("settingsTitle")}
                      style={{
                        width: "220px",
                        flexShrink: 0,
                        borderRight: "1px solid #e5e5e5",
                        backgroundColor: tokens.colorNeutralBackground1,
                        overflowY: "auto",
                      }}
                    >
                      <NavDrawerBody style={{paddingTop:"5px"}} className="navbarrow">
                        <NavItem
                          id={settingsSectionTabIds.General}
                          icon={<Settings24Regular />}
                          value="general"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "general" ? "page" : undefined
                          }
                          onClick={() => setSelectedSection("general")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          {t("general")}
                        </NavItem>
                        {canAccessFullSettings && (
                          <>
                        <NavItem
                          id={settingsSectionTabIds.Security}
                          icon={<Shield24Regular />}
                          value="security"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "security" ? "page" : undefined
                          }
                          onClick={() => setSelectedSection("security")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          {t("security")}
                        </NavItem>
                        <NavItem
                          id={settingsSectionTabIds.Integrations}
                                icon={<Connected24Regular />}
                          value="integrations"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "integrations"
                              ? "page"
                              : undefined
                          }
                          onClick={() => setSelectedSection("integrations")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          {t("integrations")}
                        </NavItem>
                        <NavItem
                          id={settingsSectionTabIds.Location}
                          icon={<Location24Regular />}
                          value="location"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "location" ? "page" : undefined
                          }
                          onClick={() => setSelectedSection("location")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          {t("location") || "Location"}
                        </NavItem>
                        <NavItem
                          id={settingsSectionTabIds["Phone Numbers"]}
                          icon={<Call24Regular />}
                          value="phoneNumbers"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "phoneNumbers"
                              ? "page"
                              : undefined
                          }
                          onClick={() => setSelectedSection("phoneNumbers")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          {t("phoneNumbers") || "Phone Numbers"}
                        </NavItem>
                        <NavItem
                          id={settingsSectionTabIds.Incident}
                          icon={<Alert24Regular />}
                          value="incident"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "incident" ? "page" : undefined
                          }
                          onClick={() => setSelectedSection("incident")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          {t("incident")}
                        </NavItem>
                        <NavItem
                          id={settingsSectionTabIds.SOS}
                          icon={<Warning24Regular />}
                          value="sos"
                          aria-controls={settingsSectionPanelId}
                          aria-current={
                            selectedSection === "sos" ? "page" : undefined
                          }
                          onClick={() => setSelectedSection("sos")}
                          style={{ backgroundColor: tokens.colorNeutralBackground1 }}
                        >
                          SOS
                        </NavItem>
                          </>
                        )}
                      </NavDrawerBody>
                    </NavDrawer>
                    <div
                      id={settingsSectionPanelId}
                      ref={integrationsListScrollRef}
                      role="region"
                      aria-labelledby={settingsSectionTabIds[selectedSection]}
                      className="settings-section-panel"
                      onScroll={(e) => {
                        integrationsListScrollTopRef.current = (
                          e.currentTarget as HTMLDivElement
                        ).scrollTop;
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        minHeight: 0,
                        paddingLeft: "4px",
                        paddingBottom: "8px",
                        // Lock settings list scroll while a drawer is open.
                        overflowY: isSettingsDrawerOpen ? "hidden" : "auto",
                        overflowX: "hidden",
                      }}
                    >
                      <div
                        aria-live="polite"
                        aria-atomic="true"
                        style={{
                          marginBottom: "24px",
                          paddingBottom: "10px",
                          borderBottom: "1px solid #e5e5e5",
                        }}
                      >
                        <h2
                          style={{
                            fontSize: "20px",
                            fontWeight: 600,
                            color: tokens.colorNeutralForeground1,
                            marginTop: 10,
                            marginBottom: "0",
                            paddingBottom: "0",
                          }}
                        >
                          {canAccessFullSettings ? t(selectedSection) : t("general")}
                        </h2>
                      </div>

                      <Form>
                        {(canAccessFullSettings
                          ? selectedSection === "general"
                          : true) && renderGeneralTab()}
                        {canAccessFullSettings &&
                          selectedSection === "security" &&
                          renderPermissionsTab()}
                        {canAccessFullSettings &&
                          selectedSection === "integrations" &&
                          renderIntegrationsTab()}
                        {canAccessFullSettings &&
                          selectedSection === "location" &&
                          renderLocationTab()}
                        {canAccessFullSettings &&
                          selectedSection === "phoneNumbers" &&
                          renderPhoneNumbersTab()}
                        {canAccessFullSettings &&
                          selectedSection === "incident" &&
                          renderIncidentTab()}
                        {canAccessFullSettings &&
                          selectedSection === "sos" &&
                          renderSosTab()}
                      </Form>
                    </div>
                  </div>
                )}
                {/* Drawers only cover the main pane — not the Save footer. */}
                {renderIntegrationConfigSidePanel()}
                {renderLocationConfigDialog()}
                {renderSosFollowUpConfigSidePanel()}
                </div>
                {/* Settings Save footer: hidden while any drawer is open; shown again on close. */}
                {!isCheckingPermissions &&
                  !isLoadingSettingsData &&
                  !isSettingsDrawerOpen && (
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      justifyContent: "flex-end",
                      padding: "12px 16px",
                      alignItems: "center",
                      width: "100%",
                      borderTop: "1px solid #e0e0e0",
                      background: tokens.colorNeutralBackground1,
                      flexShrink: 0,
                      position: "relative",
                      zIndex: 5,
                    }}
                  >
                    <div style={{ flex: 1 }}></div>

                    <Button
                      appearance="primary"
                      disabled={isLoadingSettingsData || isSavingSettings}
                      onClick={() => {
                        handleSubmit();
                      }}
                    >
                      {isSavingSettings ? (
                        <>
                          <Spinner size="tiny" style={{ marginRight: 6 }} />
                          {t("loading")}
                        </>
                      ) : (
                        t("save")
                      )}
                    </Button>
                  </div>
                )}
                {/* Office 365 Mapping Table - only show when filterEnabled is true */}
                {showRecipientPopup && (
                  <RecipientSelector
                    openPopup={showRecipientPopup}
                    currTeamInfo={currentTeamInfo}
                    onClose={closeEmergencyRecipientPopup}
                    onSave={handleMappingSave}
                    user={incMembers}
                    countries={countryList}
                    cities={cityList}
                    departments={departments}
                    fromSettings={true}
                    locationSource={integrationsConfig?.location?.source ?? null}
                    sosResponderData={sosResponderData}
                    userid={props?.userId}
                    userAadObjId={props.userId}
                  ></RecipientSelector>
                )}
                <CheckStatus
                  teamId={
                    incSelectedTeam.current ||
                    currentTeamInfo?.teamId ||
                    props.teamId
                  }
                  userId={props.userId}
                  botUserInfo={dashboardCtx?.botUserInfo || {}}
                  open={open}
                  setOpen={setOpen}
                  onGroupComboboxOpenChange={(isOpen) => {
                    checkStatusGroupListOpenRef.current = isOpen;
                  }}
                />
                <Notification
        notificationText={notificationText}
        showNotification={showNotification}
        autohide={notificationAutohide}
        delay={notificationDelay}
        hideNotificationFn={() => setShowNotification(false)}
      ></Notification>
                <ConsentStatusDialog
                  open={!!consentStatusDialog}
                  onClose={() => setConsentStatusDialog(null)}
                  tenantId={String(
                    currentTeamInfo?.tenant_id ||
                      dashboardCtx?.botUserInfo?.tenantid ||
                      "",
                  ).trim()}
                  channel={consentStatusDialog?.channel || "sms"}
                />
                {/* <Dialog
                  open={consentPreviewOpen}
                  onOpenChange={(_, data) => setConsentPreviewOpen(!!data.open)}
                >
                  <DialogSurface style={{ maxWidth: 580, width: "100%" }}>
                    <DialogBody>
                      <DialogTitle>
                        {t("previewMessage") || "Preview"}
                      </DialogTitle>
                      <DialogContent>
                        {(() => {
                          const draft =
                            integrationPanelDraft || integrationsConfig;
                          const rawMessage = isBuiltInDefaultConsentMessage(
                            draft?.userConsent?.message,
                          )
                            ? (() => {
                                const translated = t("defaultConsentMessage");
                                return !translated ||
                                  translated === "defaultConsentMessage"
                                  ? DEFAULT_CONSENT_MESSAGE
                                  : translated;
                              })()
                            : draft?.userConsent?.message ||
                              DEFAULT_CONSENT_MESSAGE;
                          const paragraphs = String(rawMessage)
                            .split(/\n\s*\n/)
                            .map((p) => p.trim())
                            .filter(Boolean);
                          const isMultiParagraph = paragraphs.length >= 2;
                          const cardTitle = isMultiParagraph
                            ? paragraphs[0]
                            : paragraphs[0] || DEFAULT_CONSENT_MESSAGE;
                          const cardInstruction = isMultiParagraph
                            ? paragraphs.slice(1).join("\n\n")
                            : "";
                          const previewChannels: {
                            id: IntegrationChannelId;
                            label: string;
                          }[] = [
                            { id: "sms", label: t("sms") },
                            { id: "whatsapp", label: t("whatsapp") },
                            { id: "voice", label: t("voiceCalls") },
                            { id: "email", label: t("email") },
                          ];
                          const channelsToShow = previewChannels;
                          return (
                            <div
                              style={{
                                background: tokens.colorNeutralBackground1,
                                border: "1px solid " + tokens.colorNeutralStroke1,
                                borderRadius: 8,  boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
                                padding: "16px 20px 20px",
                                fontFamily:
                                  '"Segoe UI", "Helvetica Neue", sans-serif',
                                boxSizing: "border-box",
                              }}
                            >
                              <div
                                style={{
                                  fontSize: 16,
                                  fontWeight: isMultiParagraph ? 700 : 400,
                                  color: tokens.colorNeutralForeground1,
                                  lineHeight: "22px",
                                  marginBottom: isMultiParagraph ? 8 : 14,
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {cardTitle}
                              </div>
                              {cardInstruction ? (
                              <div
                                style={{
                                  fontSize: 14,
                                  color: tokens.colorNeutralForeground1,
                                  lineHeight: "20px",
                                  marginBottom: 14,
                                  whiteSpace: "pre-wrap",
                                }}
                              >
                                {cardInstruction}
                              </div>
                              ) : null}
                              {channelsToShow.map((ch) => (
                                <div
                                  key={ch.id}
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: 10,
                                    minHeight: 32,
                                    marginBottom: 6,
                                  }}
                                >
                                  <Checkbox checked={true} disabled />
                                  <span
                                    style={{
                                      fontSize: 14,
                                      color: tokens.colorNeutralForeground1,
                                    }}
                                  >
                                    {ch.label}
                                  </span>
                                </div>
                              ))}
                              <div style={{ marginTop: 16 }}>
                                <button
                                  type="button"
                                  disabled
                                  style={{
                                    border: "none",
                                    borderRadius: 4,
                                    background: tokens.colorNeutralBackground3,
                                    color: tokens.colorNeutralForeground1,
                                    fontSize: 14,
                                    fontWeight: 600,
                                    lineHeight: "20px",
                                    padding: "8px 16px",
                                    fontFamily: "inherit",
                                    cursor: "default",
                                  }}
                                >
                                  {t("submit") || "Submit"}
                                </button>
                              </div>
                            </div>
                          );
                        })()}
                      </DialogContent>
                      <DialogActions>
                        <Button
                          appearance="secondary"
                          onClick={() => setConsentPreviewOpen(false)}
                        >
                          {t("close") || "Close"}
                        </Button>
                      </DialogActions>
                    </DialogBody>
                  </DialogSurface>
                </Dialog> */}
              </DialogContent>
            </DialogBody>
          </DialogSurface>
        </Dialog>
      </FluentProvider>
      <Dialog
        open={openOrgGuideDialog}
        onOpenChange={(_, data) => setOpenOrgGuideDialog(data.open)}
      >
        <DialogSurface style={{ maxWidth: 880 }}>
          <DialogBody>
            <DialogTitle>{t("installationGuide")}</DialogTitle>
            <DialogContent>
              <div style={{ lineHeight: 1.7 }}>
                <div
                  style={{
                    background: tokens.colorNeutralBackground3,
                    border: "1px solid " + tokens.colorNeutralStroke1,
                    color: tokens.colorNeutralForeground1,
                    borderRadius: 8,
                    padding: 12,
                    marginBottom: 12,
                  }}
                >
                  <b>{t("tip")}</b>{" "}
                  {t("useTheAdminStepsToRollOutTheAppToEveryone")}
                </div>
                <h5 style={{ marginBottom: 6 }}>
                  {t("personalScopeInstallationForUsers")}
                </h5>
                <ol>
                  <li>
                    {t("openMicrosoftTeams")} <b>{t("teams")}</b>
                    <ul>
                      <li>{t("goToAppsInTheSidebar")}</li>
                    </ul>
                  </li>
                  <li>
                    {t("searchFor")} <b>{t("safetyCheck")}</b>.
                  </li>
                  <li>
                    {t("selectThe")} <b>{t("safetyCheck")}</b>
                    {t("installationGuideSelectTheAppSuffix")}
                  </li>
                  <li>{t("clickAddAndThenOpen")}</li>
                </ol>
                <h5 style={{ marginTop: 16, marginBottom: 6 }}>
                  {t("adminCenterDeploymentForAdmins")}
                </h5>
                <ol>
                  <li>
                    {t("open")}{" "}
                    <a
                      href="https://admin.microsoft.com"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {t("openMicrosoft365AdminCenter")}
                    </a>
                  </li>
                  <li>{t("navigateToTeamsApps")}</li>
                  <li>{t("clickOnManageApps")}</li>
                  <li>
                    {t("searchFor")} <b>{t("safetyCheck")}</b>.
                  </li>
                  <li>
                    {t("selectThe")} <b>{t("safetyCheck")}</b>
                    {t("installationGuideSelectTheAppSuffix")}
                  </li>
                  <li>{t("clickOnInstallForEveryoneAndThenClickOnInstall")}</li>
                  <li>{t("clickOnDone")}</li>
                </ol>
              </div>
            </DialogContent>
            <DialogActions style={{ justifyContent: "flex-end" }}>
              <Button
                appearance="secondary"
                onClick={() => setOpenOrgGuideDialog(false)}
              >
                {t("close")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <Dialog
        open={auditTrailDialogOpen}
        onOpenChange={(_, data) => {
          setAuditTrailDialogOpen(data.open);
          if (!data.open) {
            auditTrailRequestIdRef.current += 1;
            setAuditTrailRows([]);
            setAuditTrailLoading(false);
            setAuditTrailError(null);
          }
        }}
      >
        <DialogSurface style={{ maxWidth: "960px", width: "min(960px, 94vw)" }}>
          <DialogBody>
            <DialogTitle>{t("auditTrail")}</DialogTitle>
            <DialogContent
              style={{ maxHeight: "70vh", overflowY: "auto", paddingTop: 8 }}
            >
              {auditTrailLoading ? (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    padding: "24px 0",
                  }}
                >
                  <Spinner size="medium" label={t("loading")} />
                </div>
              ) : auditTrailError ? (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "12px 0",
                    color: tokens.colorPaletteRedForeground1,
                  }}
                >
                  <span>{auditTrailError}</span>
                  <Button
                    appearance="secondary"
                    onClick={() => {
                      void handleOpenAuditTrail();
                    }}
                  >
                    {t("retry") || "Retry"}
                  </Button>
                </div>
              ) : auditTrailRows.length === 0 ? (
                <div style={{ color: tokens.colorNeutralForeground2, padding: "8px 0" }}>
                  {t("auditTrailEmpty")}
                </div>
              ) : (
                <div style={{ overflowX: "auto",height:"500px" }}>
                  <Table style={{ tableLayout: "fixed", width: "max-content", minWidth: "100%" }}>
                    <TableHeader>
                      <TableRow>
                        {(
                          [
                            { key: "field", label: t("auditTrailField") },
                            { key: "from", label: t("auditTrailFrom") },
                            { key: "to", label: t("auditTrailTo") },
                            { key: "updatedBy", label: t("auditTrailUpdatedBy") },
                            { key: "updatedOn", label: t("auditTrailUpdatedOn") },
                          ] as const
                        ).map((col) => (
                          <TableHeaderCell
                            key={col.key}
                            style={{
                              width: auditTrailColumnWidths[col.key],
                              position: "relative",
                              userSelect: "none",
                            }}
                          >
                            <div style={{ paddingRight: 10 }}>{col.label}</div>
                            <button
                              type="button"
                              aria-label={`Resize ${col.label} column`}
                              onMouseDown={(e) => beginAuditTrailResize(col.key, e)}
                              style={{
                                position: "absolute",
                                top: 0,
                                right: 0,
                                width: 6,
                                height: "100%",
                                cursor: "col-resize",
                                border: 0,
                                background: "transparent",
                                padding: 0,
                              }}
                            />
                          </TableHeaderCell>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditTrailRows.map((row, idx) => (
                        <TableRow key={`${row.field}-${row.updatedOn}-${idx}`}>
                          <TableCell style={{ width: auditTrailColumnWidths.field, wordBreak: "break-word", verticalAlign: "top" }}>
                            {row.field}
                          </TableCell>
                          <TableCell style={{ width: auditTrailColumnWidths.from, wordBreak: "break-word", verticalAlign: "top" }}>
                            {row.from}
                          </TableCell>
                          <TableCell style={{ width: auditTrailColumnWidths.to, wordBreak: "break-word", verticalAlign: "top" }}>
                            {row.to}
                          </TableCell>
                          <TableCell style={{ width: auditTrailColumnWidths.updatedBy, wordBreak: "break-word", verticalAlign: "top" }}>
                            {row.updatedBy}
                          </TableCell>
                          <TableCell style={{ width: auditTrailColumnWidths.updatedOn, wordBreak: "break-word", verticalAlign: "top" }}>
                            {row.updatedOn}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </DialogContent>
            <DialogActions style={{ justifyContent: "flex-end" }}>
              <Button
                appearance="secondary"
                onClick={() => setAuditTrailDialogOpen(false)}
              >
                {t("close")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <Dialog
        open={openPermissionDialog}
        onOpenChange={(_, data) => setOpenPermissionDialog(data.open)}
        modalType="alert"
      >
        <DialogSurface style={{ maxWidth: 700 }}>
          <DialogBody>
            <DialogTitle>{t("enableOffice365IntegrationDialog")}</DialogTitle>
            <DialogContent>
              {t("safetyCheckNeedsPermissionToReadTeamMembersPhoneNumbers")}
            </DialogContent>
            <DialogActions style={{ justifyContent: "flex-end" }}>
              <Button
                appearance="secondary"
                onClick={() => {
                  setOpenPermissionDialog(false);
                  if (triggerForPermission.current == "Whatsapp") {
                    setSendWhatsappchecked(false);
                  } else if (triggerForPermission.current == "SMS") {
                    setSendSMSchecked(false);
                  } else if (triggerForPermission.current == "Filter") {
                    setFilterChecked(false);
                  } else if (triggerForPermission.current == "Phone") {
                    // no checkbox state to reset
                  }
                  triggerForPermission.current = "";
                }}
              >
                {t("cancel")}
              </Button>
              <Tooltip
                content={t(
                  "youWillBeRedirectedToAnExternalWebpageToGrantPermissions",
                )}
                relationship="label"
              >
                <Button
                  appearance="primary"
                  onClick={() => {
                    if (triggerForPermission.current == "Whatsapp") {
                      setSendWhatsappchecked(true);
                    } else if (triggerForPermission.current == "SMS") {
                      setSendSMSchecked(true);
                    } else if (triggerForPermission.current == "Filter") {
                      setFilterChecked(false);
                    } else if (triggerForPermission.current == "Phone") {
                      updatePhoneConfig("office365");
                    }
                    //const url = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${tabConfig.client_id}&response_type=code&redirect_uri=${tabConfig.consentRedirectBaseUrl}/areyousafetabhandler/AdminConsentInfo&response_mode=query&scope=User.Read email openid profile offline_access User.ReadBasic.All User.Read.All&state=${incSelectedTeam.current}$$$${triggerForPermission.current}`;
                    const url = `https://login.microsoftonline.com/${currentTeamInfo?.tenant_id}/adminconsent?client_id=${tabConfig.client_id}&redirect_uri=${tabConfig.consentRedirectBaseUrl}/areyousafetabhandler/AllAdminConsentInfo&state=${incSelectedTeam.current}$$$${triggerForPermission.current}`;
                    const newTab = window.open(
                      url,
                      "_blank",
                      "noopener,noreferrer",
                    );
                    if (newTab) newTab.opener = null;
                    setOpenPermissionDialog(false);
                    setIsRefTokenPresent(true);
                  }}
                  icon={<ArrowUpRight20Regular />}
                >
                  {t("continue")}
                </Button>
              </Tooltip>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      
      <ErrorDialogComponent />
    </>
  );
};

export default Settings;
