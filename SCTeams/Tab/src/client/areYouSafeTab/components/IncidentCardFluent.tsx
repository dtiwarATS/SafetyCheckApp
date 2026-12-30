import React from "react";
import {
  tokens, Card, Button, Tooltip, InfoLabel } from "@fluentui/react-components";
import {
  Dismiss24Regular,
  Copy24Regular,
  Delete24Regular,
  Info24Filled,
  ArrowRepeatAllFilled,
} from "@fluentui/react-icons";
import DeleteComp from "./DeleteComp";
import CloseReopenIncComp from "./CloseReopenIncComp";
import CopyIncComp from "./CopyIncComp";
import { SendIcon } from "@fluentui/react-northstar";
import EditIncComp from "./EditIncComp";
import ExportIncComp from "./ExportIncComp";
import OccurrenceDropdown, {
  areRunAtEqual,
  type OccurrenceData,
} from "./OccurrenceDropdown";
import { getIncOccurrenceData } from "../service/botService";
import { useTranslation } from "../utils/translations";
import { getIncidentTypeLabel } from "../utils/incidentTypeLabel";
import { formatDateLongForDisplay, formatNumberForLocale, localizeDigitsInText } from "../utils/localeFormat";
import { PILL_STYLES } from "./pillStyles";
import { formatDurationAbbreviation } from "../utils/formatDuration";
import { isDrillIncident, applyDrillPrefix, stripDrillPrefix } from "../utils/drillUtils";
import { useAppContext } from "../context/AppContext";
import { useIsSubscriptionOrTrialExpired } from "../hooks/useIsSubscriptionOrTrialExpired";
import { Spinner } from "@fluentui/react-components";
import { Warning16Filled } from "@fluentui/react-icons";
import DeviceDeliveryModal from "./integrations/devices/DeviceDeliveryModal";
import { ENABLE_DEVICE_INTEGRATIONS } from "./integrations/devices/deviceFeature";
// Types for props (adapted from Incident)
export type FluentIncident = {
  incId: number;
  status: string;
  title: string;
  createdBy: string;
  startDate: string;
  duration: string;
  teamName: string;
  responsePercentage: string;
  membersCount: number;
  messageDeliveredCount: number;
  incTypeId: number;
  incType: any;
  isSavedAsDraft: boolean;
  isSaveAsTemplate: boolean;
  isDrill?: boolean;
  updatedOn: string;
  responses: any;
  safe: any;
  needAssistance: any;
  notResponded: any;
  safeCount: any;
  needAssistanceCount: any;
  teamId: string;
  notDelivered: any;
  deliveryInProgress: any;
  delivered: any;
  notDeliveredCount: any;
  deliveryInProgressCount: any;
  deliveredCount: any;
  additionalInfo: any;
  travelUpdate: any;
  contactInfo: any;
  situation: any;
  notRespondedCount: number;
  resendSafetyCheck: any;
  onClose: (incId: number) => void;
  onCopy: (incId: number) => void;
  onDelete: (incId: number) => void;
  onResponseClick: any;
};

const responseColorMap: Record<string, string> = {
  "i need assistance": "#F44336",
  "Not Responded": "#FFB300",
  "i am safe": "#4CAF50",
  "Not impacted": "#2196F3",
  "Need medical help": "#7C3AED",
  // Add more as needed
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderHighlightedText(text: string, query: string) {
  if (!query) return text;

  const regex = new RegExp(`(${escapeRegex(query)})`, "gi");
  const parts = text.split(regex);

  return parts.map((part, index) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={index} className="incidentSearchHighlight">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

/** Only response/status fields change when switching occurrence dates */
const RESPONSE_OVERRIDE_KEYS = [
  "responsePercentage",
  "responses",
  "safe",
  "needAssistance",
  "notResponded",
  "safeCount",
  "needAssistanceCount",
  "notRespondedCount",
  "membersCount",
  "messageDeliveredCount",
  "selectedMembersCount",
  "responseOptions",
  "notDelivered",
  "deliveryInProgress",
  "delivered",
  "notDeliveredCount",
  "deliveryInProgressCount",
  "deliveredCount",
  "status",
  "parentStatus",
  "occurrenceDate",
  "runAt",
] as const;

function pickResponseOverride(data: any) {
  if (!data) return null;
  const out: Record<string, unknown> = {};
  for (const key of RESPONSE_OVERRIDE_KEYS) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out;
}

function resolveBatchLastRunAt(
  occurrenceData?: OccurrenceData | null,
): string | null {
  if (!occurrenceData) return null;
  if (occurrenceData.lastRunAt) return occurrenceData.lastRunAt;
  const occurrences = occurrenceData.occurrences || [];
  const latest = occurrences.find((occ) => occ.isLatest);
  return latest?.runAt || occurrences[0]?.runAt || null;
}

const IncidentCardFluent: React.FC<any> = (props) => {
  const { t, language } = useTranslation();
  const { state: appState } = useAppContext();
  const isSubscriptionOrTrialExpired = useIsSubscriptionOrTrialExpired();
  const subscriptionDisabledTooltip =
    t("renewalBannerExpired") || t("trialBannerExpired");
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const isHighlighted = !!props.isHighlighted;
  // Incident › Devices line (device integrations): counts from Incident.tsx, dialog on View.
  const deviceSummary = props.deviceSummary as
    | { total: number; sent: number; failed: number; pending: number }
    | undefined;
  const [showDevices, setShowDevices] = React.useState(false);
  const baseIncident = props.incident || {};
  const [selectedRunAt, setSelectedRunAt] = React.useState<string | null>(null);
  const [occurrenceOverride, setOccurrenceOverride] = React.useState<any>(null);
  const selectedRunAtRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    selectedRunAtRef.current = selectedRunAt;
  }, [selectedRunAt]);

  const incident = occurrenceOverride
    ? { ...baseIncident, ...occurrenceOverride }
    : baseIncident;

  const {
    incId,
    status,
    title,
    createdBy,
    startDate,
    duration,
    teamName,
    responsePercentage,
    membersCount,
    messageDeliveredCount,
    isSavedAsDraft,
    isSaveAsTemplate,
    updatedOn,
    responses,
    safe,
    needAssistance,
    notResponded,
    safeCount,
    needAssistanceCount,
    teamId,
    notDelivered,
    deliveryInProgress,
    delivered,
    notDeliveredCount,
    deliveryInProgressCount,
    deliveredCount,
    additionalInfo,
    travelUpdate,
    contactInfo,
    situation,
    incTypeId,
    incType,
    notRespondedCount,
    selectedMembersCount,
    responseOptions,
    isDrill,
    lastRunAt,
  } = incident;

  const isRecurring = incType === "recurringIncident";
  const parentStatus =
    baseIncident.status === "Closed"
      ? "Closed"
      : occurrenceOverride?.parentStatus || baseIncident.status;
  const isPastOccurrence = isRecurring && occurrenceOverride != null;
  const resendDisabled =
    isPastOccurrence ||
    parentStatus == "Closed" ||
    isSubscriptionOrTrialExpired;
  const batchLastRunAt = resolveBatchLastRunAt(props.occurrenceData);
  const batchLoadedEmpty =
    props.occurrenceData != null &&
    (props.occurrenceData.occurrences?.length ?? 0) === 0;
  // After all occurrences deleted, ignore stale lastRunAt on the incident payload
  const effectiveLastRunAt = batchLoadedEmpty
    ? null
    : lastRunAt || baseIncident.lastRunAt || batchLastRunAt || null;
  // Exact runAt currently shown in the occurrence dropdown (selected date, else latest)
  const displayedOccurrenceRunAt =
    selectedRunAt ||
    occurrenceOverride?.runAt ||
    incident.runAt ||
    baseIncident.runAt ||
    effectiveLastRunAt ||
    batchLastRunAt ||
    null;

  // runAt that OccurrenceDropdown actually uses to show the date after title
  const [dropdownResolvedRunAt, setDropdownResolvedRunAt] = React.useState<
    string | null
  >(null);

  const handleResolvedRunAt = React.useCallback((runAt: string | null) => {
    setDropdownResolvedRunAt((prev) => (prev === runAt ? prev : runAt));
  }, []);

  // Prefer the same runAt that powers the visible date after the title
  const deleteOccurrenceRunAt =
    displayedOccurrenceRunAt || dropdownResolvedRunAt || null;

  // Seed latest runAt only when nothing is selected yet.
  // Do NOT overwrite a user-selected past occurrence.
  React.useEffect(() => {
    if (!isRecurring || isSavedAsDraft || isSaveAsTemplate) return;
    if (selectedRunAtRef.current) return;

    const resolvedRunAt =
      baseIncident.lastRunAt ||
      baseIncident.runAt ||
      batchLastRunAt ||
      dropdownResolvedRunAt ||
      null;

    if (resolvedRunAt) {
      setSelectedRunAt(resolvedRunAt);
    }
  }, [
    isRecurring,
    isSavedAsDraft,
    isSaveAsTemplate,
    baseIncident.lastRunAt,
    baseIncident.runAt,
    batchLastRunAt,
    dropdownResolvedRunAt,
  ]);

  // If LAST_RUN_AT moved forward but title date is still on an older auto-seeded
  // runAt (and user is not viewing a past occurrence), snap title date to latest.
  React.useEffect(() => {
    if (!isRecurring || isSavedAsDraft || isSaveAsTemplate) return;
    if (occurrenceOverride != null) return; // user is viewing a past occurrence
    const latest =
      baseIncident.lastRunAt || batchLastRunAt || dropdownResolvedRunAt || null;
    const current = selectedRunAtRef.current;
    if (!latest || !current) return;
    if (areRunAtEqual(current, latest)) return;
    setSelectedRunAt(latest);
  }, [
    isRecurring,
    isSavedAsDraft,
    isSaveAsTemplate,
    baseIncident.lastRunAt,
    batchLastRunAt,
    dropdownResolvedRunAt,
    occurrenceOverride,
  ]);
  const userId =
    appState?.botUserInfo?.user_aadobject_id ||
    baseIncident.userid ||
    "";

  const handleOccurrenceChange = React.useCallback(
    (data: any, runAt: string) => {
      // Latest/Ongoing — restore live editable card, but keep this runAt for delete/export
      if (
        !data ||
        data.isLatestOccurrence === true ||
        areRunAtEqual(runAt, baseIncident.lastRunAt)
      ) {
        setSelectedRunAt(runAt || null);
        setOccurrenceOverride(null);
        return;
      }
      setSelectedRunAt(runAt);
      setOccurrenceOverride(pickResponseOverride(data));
    },
    [baseIncident.lastRunAt],
  );

  // Keep past-occurrence view in sync when the list polls, without snapping back to latest
  React.useEffect(() => {
    if (!isRecurring) return;
    const currentSelected = selectedRunAtRef.current;
    const listLastRunAt =
      baseIncident.lastRunAt || resolveBatchLastRunAt(props.occurrenceData);

    if (!currentSelected || areRunAtEqual(currentSelected, listLastRunAt)) {
      setOccurrenceOverride(null);
      return;
    }

    let cancelled = false;
    (async () => {
      const data = await getIncOccurrenceData(
        baseIncident.incId,
        currentSelected,
        userId,
      );
      if (!cancelled && data) {
        setOccurrenceOverride(pickResponseOverride(data));
      }
    })();

    return () => {
      cancelled = true;
    };
    // Re-run when list payload for this card changes (poll)
  }, [
    isRecurring,
    baseIncident.incId,
    baseIncident.lastRunAt,
    props.occurrenceData,
    baseIncident.responsePercentage,
    baseIncident.safeCount,
    baseIncident.needAssistanceCount,
    baseIncident.notRespondedCount,
    baseIncident.status,
    userId,
  ]);

  const showDrillBadge = isDrillIncident({ isDrill, title });
  const incidentTypeLabel = getIncidentTypeLabel(incTypeId, t);
  const effectiveStartDate =
    isRecurring && displayedOccurrenceRunAt ? displayedOccurrenceRunAt : startDate;
  const displayStartDate = formatDateLongForDisplay(effectiveStartDate, language);
  const displayUpdatedOn = formatDateLongForDisplay(updatedOn, language);
  const effectiveDurationTokens = React.useMemo(() => {
    if (!(isRecurring && displayedOccurrenceRunAt)) return duration;
    const parsed = new Date(displayedOccurrenceRunAt);
    if (Number.isNaN(parsed.getTime())) return duration;
    const diffSec = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 1000));
    const totalDays = Math.floor(diffSec / 86400);
    if (totalDays >= 7) {
      const weeks = Math.floor(totalDays / 7);
      const remDays = totalDays % 7;
      return remDays > 0 ? `${weeks}w ${remDays}d` : `${weeks}w`;
    }
    if (totalDays >= 1) return `${totalDays}d`;
    const hrs = Math.floor(diffSec / 3600);
    if (hrs >= 1) return `${hrs}h`;
    const mins = Math.floor(diffSec / 60);
    if (mins >= 1) return `${mins}m`;
    return `${diffSec}s`;
  }, [isRecurring, displayedOccurrenceRunAt, duration]);
  const localizedTitle = showDrillBadge
    ? applyDrillPrefix(stripDrillPrefix(String(title || ""), null, {
        stripLeadingBracket: true,
      }), t("drill"))
    : String(title || "");
  const displayTitle = localizeDigitsInText(localizedTitle, language);
  const formatCount = (value: any) =>
    formatNumberForLocale(Number(value) || 0, language);
  const formatPercentText = (value: string | number) =>
    localizeDigitsInText(String(value ?? ""), language);
  // Compose details

  const displayDuration =
    isSavedAsDraft || isSaveAsTemplate
      ? "-"
      : formatDurationAbbreviation(effectiveDurationTokens, t, language);

  React.useEffect(() => {
    if (!isHighlighted) return;

    const timeoutId = window.setTimeout(() => {
      props.onHighlightCleared?.();
    }, 4500);

    try {
      cardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      cardRef.current?.focus({ preventScroll: true });
    } catch {
      cardRef.current?.scrollIntoView();
      cardRef.current?.focus();
    }

    return () => window.clearTimeout(timeoutId);
  }, [isHighlighted, props.onHighlightCleared]);

  const displayResponses =
    incTypeId >= 2 && incTypeId <= 5
      ? responses && Array.isArray(responses) && responses.length > 0
        ? responses
        : (() => {
            // Try to get options from responseOptions (JSON string from API)
            let opts: { option: string; color?: string }[] = [];
            if (responseOptions) {
              try {
                opts =
                  typeof responseOptions === "string"
                    ? JSON.parse(responseOptions)
                    : Array.isArray(responseOptions)
                      ? responseOptions
                      : [];
              } catch {}
            }
            // Default to Acknowledged if no options
            if (opts.length === 0) {
              opts = [{ option: "Acknowledged", color: "" }];
            }
            return opts.map((o) => ({
              responseText: o.option,
              responseCount: 0,
              users: [],
              color: o.color || "",
            }));
          })()
      : responses;

  // Derive not responded from latest counts: notResponded = totalSelected - safeCount - needAssistanceCount
  const totalSelected =
    typeof selectedMembersCount === "number" && selectedMembersCount >= 0
      ? selectedMembersCount
      : typeof membersCount === "number"
        ? membersCount
        : 0;
  const derivedNotResponded = Math.max(
    0,
    (totalSelected || 0) -
      (responses || []).reduce(
        (sum: any, resp: any) => sum + (resp?.users?.length || 0),
        0,
      ),
  );
  const details = [
    {
      label: "Status",
      value: isSavedAsDraft
        ? t("draft")
        : isSaveAsTemplate
          ? t("template")
          : status,
    },
    // { label: t("team"), value: teamName??"-" },
    { label: t("createdBy"), value: createdBy },
    {
      label:
        isSavedAsDraft || isSaveAsTemplate
          ? updatedOn
            ? t("updatedOn")
            : t("createdOn")
          : t("createdOn"),
      value:
        isSavedAsDraft || isSaveAsTemplate
          ? updatedOn
            ? displayUpdatedOn || updatedOn
            : displayStartDate || startDate
          : displayStartDate || startDate,
    },
    {
      label: t("duration"),
      value: displayDuration,
    },
    {
      label: t("responseRate"),
      value:
        isSavedAsDraft || isSaveAsTemplate
          ? "-"
          : formatPercentText(responsePercentage),
    },
    {
      label: t("deliveryRate"),
      value:
        isSavedAsDraft || isSaveAsTemplate
          ? "-"
          : formatPercentText(
              `${Math.floor((messageDeliveredCount / membersCount) * 100)}%`,
            ),
    },
  ];

  return (
    <Card
      ref={cardRef as any}
      tabIndex={isHighlighted ? 0 : undefined}
      className={parentStatus == "Closed" ? "closeinc" : "incident-card"}
      aria-label={`${incidentTypeLabel}: ${title}`}
      style={
        isHighlighted
          ? {
              border: "2px solid #4f35c6",
              boxShadow: "0 0 0 4px rgba(79, 53, 198, 0.16)",
              transition: "box-shadow 200ms ease, border-color 200ms ease",
            }
          : undefined
      }
    >
      <div className="incident-card-header">
        <span
          className="inc-card-title sc-section-title"
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 4,
            color: tokens.colorNeutralForeground1,
          }}
        >
          <span className="inc-card-title-text">
            {incidentTypeLabel}:{" "}
            {props.searchHighlight
              ? renderHighlightedText(displayTitle, props.searchHighlight)
              : displayTitle}
          </span>
          {isRecurring && !isSavedAsDraft && !isSaveAsTemplate ? (
            <Tooltip content="Recurring incident" relationship="label">
              <ArrowRepeatAllFilled
                style={{
                  color: "inherit",
                  flexShrink: 0,
                  width: 16,
                  height: 16,
                  marginLeft: 0,
                  marginTop:2
                }}
              />
            </Tooltip>
          ) : null}
          {isRecurring && !isSavedAsDraft && !isSaveAsTemplate ? (
            <OccurrenceDropdown
              key={`occ-${incId}-${(props.occurrenceData?.occurrences || [])
                .map((o: { runAt: string }) => o.runAt)
                .join("|")}`}
              incId={incId}
              userId={userId}
              lastRunAt={effectiveLastRunAt}
              fallbackDateLabel={
                baseIncident.occurrenceDate || displayStartDate || startDate
              }
              selectedRunAt={selectedRunAt}
              onOccurrenceChange={handleOccurrenceChange}
              onResolvedRunAt={handleResolvedRunAt}
              preloadedData={props.occurrenceData}
              disableFetch={props.useBatchedOccurrences === true}
            />
          ) : null}
        </span>
        <div className="incident-card-actions">
          {showDrillBadge && (
            <span
              style={{
                ...PILL_STYLES,
                backgroundColor: tokens.colorStatusWarningBackground1,
                color: tokens.colorNeutralForeground1,
                border: "1px solid " + tokens.colorStatusWarningBorder1,
                marginRight: "8px",
                cursor: "default",
              }}
            >
              {t("drill")}
            </span>
          )}
          {details.map((d, i) => {
            if (d.label == "Status") {
              const statusPill = (
                <span
                  style={{
                    ...PILL_STYLES,
                    backgroundColor:
                      d.value == "Closed"
                        ? tokens.colorNeutralBackground3
                        : tokens.colorBrandBackground2,
                    color:
                      d.value == "Closed"
                        ? tokens.colorNeutralForeground2
                        : tokens.colorBrandForeground1,
                    border:
                      "1px solid " +
                      (d.value == "Closed"
                        ? tokens.colorNeutralStroke1
                        : tokens.colorBrandStroke1),
                    cursor: "default",
                  }}
                >
                  {d.value == "Closed" ? (
                    <span>{t("closed")}</span>
                  ) : (
                    <span>
                      {d.value == "In progress" ? t("inProgress") : d.value}
                    </span>
                  )}
                </span>
              );

              return (
                <React.Fragment key={i}>
                  {d.value == "In progress" ? (
                    <Tooltip
                      content={t("incidentCurrentlyInProgress")}
                      relationship="label"
                      positioning="above"
                    >
                      {statusPill}
                    </Tooltip>
                  ) : d.value == "Closed" ? (
                    <Tooltip
                      content={t("incidentClosed")}
                      relationship="label"
                      positioning="above"
                    >
                      {statusPill}
                    </Tooltip>
                  ) : (
                    statusPill
                  )}
                  <br />
                </React.Fragment>
              );
            }
          })}

          {isSavedAsDraft || isSaveAsTemplate ? (
            <EditIncComp
              incId={incId}
              incTypeId={incTypeId}
              status={status}
            ></EditIncComp>
          ) : (
            <CloseReopenIncComp
              incId={incId}
              incTitle={title}
              status={status}
              incTypeId={incTypeId}
              isPastOccurrence={isPastOccurrence}
              onStatusChanged={() => {
                setSelectedRunAt(null);
                setOccurrenceOverride(null);
              }}
            />
          )}
          <CopyIncComp
            incId={incId}
            incTypeId={incTypeId}
            status={parentStatus}
          ></CopyIncComp>
          <DeleteComp
            incId={incId}
            incTitle={title}
            status={parentStatus}
            isRecurring={isRecurring}
            selectedRunAt={deleteOccurrenceRunAt}
            lastRunAt={effectiveLastRunAt || dropdownResolvedRunAt}
            onDeleteTempalteCallback={() => {}}
            onOccurrenceDeletedCallback={(deletedRunAt) => {
              setSelectedRunAt(null);
              setOccurrenceOverride(null);
              setDropdownResolvedRunAt(null);
              if (typeof props.onOccurrenceDeleted === "function") {
                props.onOccurrenceDeleted(incId, deletedRunAt);
              }
            }}
          />
          <ExportIncComp
            incident={incident}
            status={parentStatus}
            selectedRunAt={isRecurring ? deleteOccurrenceRunAt : null}
            lastRunAt={
              isRecurring
                ? effectiveLastRunAt || dropdownResolvedRunAt
                : null
            }
          />
        </div>
      </div>
      <div className="incident-card-body">
        <div className="incident-card-info">
          <div>
            {details.map((d, i) => {
              if (d.label != "Status") {
                return (
                  <div
                    key={i}
                    style={{
                      marginBottom: "6px",
                      display: "flex",
                      flexWrap: "wrap",
                    }}
                  >
                    <span
                      className="sc-text-normal"
                      style={{
                        color: tokens.colorNeutralForeground1,
                        fontWeight: 600,
                        marginRight: "4px",
                      }}
                    >
                      {d.label}:
                    </span>
                    <span
                      className="sc-text-normal"
                      style={{
                        color: tokens.colorNeutralForeground1,
                      }}
                    >
                      {d.value}
                    </span>
                  </div>
                );
              }
              return null; // 👈 required to avoid undefined return
            })}
            {ENABLE_DEVICE_INTEGRATIONS &&
              deviceSummary &&
              deviceSummary.total > 0 &&
              !isSavedAsDraft &&
              !isSaveAsTemplate && (
              <div
                style={{ marginBottom: "6px", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}
              >
                <span
                  className="sc-text-normal"
                  style={{ color: tokens.colorNeutralForeground1, fontWeight: 600 }}
                >
                  {t("devicesLabel")}:
                </span>
                <span className="sc-text-normal" style={{ color: tokens.colorNeutralForeground1 }}>
                  {deviceSummary.pending > 0
                    ? t("deviceSendingTo").replace("{total}", String(deviceSummary.total))
                    : t("deviceSentOfTotal")
                        .replace("{sent}", String(deviceSummary.sent))
                        .replace("{total}", String(deviceSummary.total))}
                </span>
                {deviceSummary.failed > 0 && (
                  <Tooltip content={t("someDevicesFailed")} relationship="label">
                    <Warning16Filled style={{ color: "#C50F1F" }} />
                  </Tooltip>
                )}
                {deviceSummary.pending > 0 && <Spinner size="extra-tiny" aria-label={t("deviceStatusSending")} />}
                <Button
                  appearance="transparent"
                  size="small"
                  onClick={() => setShowDevices(true)}
                  style={{
                    padding: 0,
                    minWidth: 0,
                    height: "auto",
                    color: tokens.colorBrandForegroundLink,
                    textDecoration: "underline",
                    fontWeight: 400,
                  }}
                >
                  {t("viewDevices")}
                </Button>
              </div>
            )}
          </div>
        </div>
        {ENABLE_DEVICE_INTEGRATIONS && showDevices && (
          <DeviceDeliveryModal
            open={showDevices}
            userId={userId}
            incId={Number(incId)}
            onClose={() => setShowDevices(false)}
            onLoaded={(d) =>
              props.onDeviceSummaryChange?.({ total: d.total, sent: d.sent, failed: d.failed, pending: d.sending })
            }
          />
        )}
        {incTypeId == 1 ? (
          <div
            className={
              responses?.length > 2
                ? "incident-card-responses"
                : "incident-card-responses-big"
            }
          >
            {incTypeId == 1 && typeof derivedNotResponded === "number" && (
              <Button
                style={{
                  borderColor: "#FFB300",
                  backgroundColor: "rgb(255, 249, 230)",
                }}
                onClick={(e) => {
                  if (parentStatus == "Closed") return;
                  props.onResponseClick(
                    e,
                    notResponded,
                    "Not Responded",
                    teamId,
                    incType,
                    incId,
                    { isOccurrenceReadOnly: isPastOccurrence },
                  );
                }}
                className="userResponseCard userResponseCard--filled"
              >
                <>
                  <Tooltip content={t("notResponded")} relationship="label">
                    <span className="spnText">{t("notResponded")}</span>
                  </Tooltip>
                  <span
                    className="spnCount"
                    style={{
                      color: "#854D0E",
                      fontSize: "20px",
                      backgroundColor: "rgb(255, 249, 230)",
                    }}
                  >
                    {!isSavedAsDraft ? formatCount(derivedNotResponded) : formatCount(0)}
                  </span>

                  {derivedNotResponded &&
                  incType === "onetime" &&
                  !isSavedAsDraft ? (
                    <Tooltip
                      content={
                        isSubscriptionOrTrialExpired
                          ? subscriptionDisabledTooltip
                          : t(
                              "clickHereToResendTheSafetyCheckMessageToUsersThatHaveNotResponded",
                            )
                      }
                      relationship="label"
                      positioning="below"
                    >
                      <span
                        style={{
                          display: "inline-flex",
                          position: "absolute",
                          right: "10px",
                          bottom: "10px",
                          cursor: resendDisabled ? "not-allowed" : "pointer",
                          opacity: resendDisabled ? 0.45 : 1,
                        }}
                        role="button"
                        tabIndex={resendDisabled ? -1 : 0}
                        aria-disabled={resendDisabled}
                        onClick={(e) => {
                          if (resendDisabled) return;
                          e.stopPropagation();
                          props.resendSafetyCheck();
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            if (!resendDisabled) props.resendSafetyCheck();
                          }
                        }}
                      >
                        <SendIcon
                          style={{
                            transform: "rotate(307deg)",
                            marginLeft: "auto",
                            color: "#374151",
                            width: "20px",
                          }}
                        />
                      </span>
                    </Tooltip>
                  ) : (
                    ""
                  )}
                </>
              </Button>
            )}
            {responses && responses?.length > 0 ? (
              responses.map(
                (resp: any, idx: any) =>
                  resp.responseText !== "" && (
                    <Button
                      style={{
                        borderColor: resp.color || "#000",
                        backgroundColor:
                          resp.responseText == "I am safe"
                            ? "rgb(232, 249, 233)"
                            : resp.responseText == "I need assistance"
                              ? "#FFEEEE"
                              : "",
                      }}
                      className={
                        resp.responseText == "I am safe" ||
                        resp.responseText == "I need assistance"
                          ? "userResponseCard userResponseCard--filled"
                          : "userResponseCard"
                      }
                      appearance="outline"
                      key={idx}
                      onClick={(e) => {
                        if (parentStatus == "Closed") return;
                        props.onResponseClick(
                          e,
                          resp.users,
                          resp.responseText,
                          teamId,
                          incType,
                          incId,
                          { isOccurrenceReadOnly: isPastOccurrence },
                        );
                      }}
                    >
                      <Tooltip content={resp.responseText} relationship="label">
                        <span className="spnText">
                          {resp.responseText == "I am safe"
                            ? t("iAmSafe")
                            : resp.responseText == "I need assistance"
                              ? t("iNeedAssistance")
                              : resp.responseText == "Acknowledged"
                                ? t("acknowledged")
                                : resp.responseText}
                        </span>
                      </Tooltip>
                      <span
                        className="spnCount"
                        style={{
                          fontSize: "20px",
                          color:
                            resp.responseText == "I am safe"
                              ? "#166534"
                              : resp.responseText == "I need assistance"
                                ? "#D32F2F"
                                : resp.color || tokens.colorNeutralForeground1,
                        }}
                      >
                        {formatCount(resp.responseCount)}
                      </span>
                    </Button>
                  ),
              )
            ) : (
              <>
                <Button
                  style={{
                    borderColor: "#4CAF50",
                    backgroundColor: "rgb(232, 249, 233)",
                  }}
                  onClick={(e) => {
                    if (parentStatus == "Closed") return;
                    props.onResponseClick(
                      e,
                      safe,
                      "Safe",
                      teamId,
                      incType,
                      incId,
                      { isOccurrenceReadOnly: isPastOccurrence },
                    );
                  }}
                  className="userResponseCard userResponseCard--filled"
                >
                  <span className="spnText">{t("iAmSafe")}</span>
                  <span
                    className="spnCount"
                    style={{
                      color: "#166534",
                      fontSize: "20px",
                      backgroundColor: "rgb(232, 249, 233);",
                    }}
                  >
                    {formatCount(safeCount)}
                  </span>
                </Button>
                <Button
                  style={{ borderColor: "#F44336", backgroundColor: "#FFEEEE" }}
                  onClick={(e) => {
                    if (parentStatus == "Closed") return;
                    props.onResponseClick(
                      e,
                      needAssistance,
                      "Need assistance",
                      teamId,
                      incType,
                      incId,
                      { isOccurrenceReadOnly: isPastOccurrence },
                    );
                  }}
                  className="userResponseCard userResponseCard--filled"
                >
                  <span className="spnText">{t("Needassistance")}</span>
                  <span
                    className="spnCount"
                    style={{
                      color: "#D32F2F",
                      backgroundColor: "#FFEEEE",
                      fontSize: "20px",
                    }}
                  >
                    {formatCount(needAssistanceCount)}
                  </span>
                </Button>
              </>
            )}
          </div>
        ) : (
          <div
            className={
              (displayResponses?.length || 0) + 2 > 2
                ? "incident-card-responses"
                : "incident-card-responses-big"
            }
          >
            <Button
              style={{
                borderColor: "#FFB300",
                backgroundColor: "rgb(255, 249, 230)",
              }}
              onClick={(e) => {
                        if (parentStatus == "Closed") return;
                props.onResponseClick(
                  e,
                  notDelivered,
                  "Not Delivered",
                  teamId,
                  incType,
                  incId,
                  { isOccurrenceReadOnly: isPastOccurrence },
                );
              }}
              className="userResponseCard userResponseCard--filled"
            >
              <span className="spnText">{t("notDelivered")}</span>
              <span
                className="spnCount"
                style={{
                  color: "#854D0E",
                  fontSize: "20px",
                  backgroundColor: "rgb(255, 249, 230)",
                }}
              >
                {formatCount(notDeliveredCount)}
              </span>
            </Button>
            <Button
              style={{
                borderColor: "#FFB300",
                backgroundColor: "rgb(255, 249, 230)",
              }}
              onClick={(e) => {
                        if (parentStatus == "Closed") return;
                props.onResponseClick(
                  e,
                  delivered,
                  "Delivered",
                  teamId,
                  incType,
                  incId,
                  { isOccurrenceReadOnly: isPastOccurrence },
                );
              }}
              className="userResponseCard userResponseCard--filled"
            >
              <span className="spnText">{t("delivered")}</span>
              <span
                className="spnCount"
                style={{
                  color: "#854D0E",
                  fontSize: "20px",
                  backgroundColor: "rgb(255, 249, 230)",
                }}
              >
                {formatCount(deliveredCount)}
              </span>
            </Button>
            {displayResponses &&
              displayResponses.length > 0 &&
              displayResponses.map(
                (resp: any, idx: any) =>
                  resp.responseText !== "" && (
                    <Button
                      key={idx}
                      style={{
                        borderColor: resp.color || "#000",
                        backgroundColor:
                          resp.responseText == "I am safe"
                            ? "rgb(232, 249, 233)"
                            : resp.responseText == "I need assistance"
                              ? "#FFEEEE"
                              : resp.color
                                ? `${resp.color}15`
                                : "",
                      }}
                      className={
                        resp.responseText == "I am safe" ||
                        resp.responseText == "I need assistance"
                          ? "userResponseCard userResponseCard--filled"
                          : "userResponseCard"
                      }
                      appearance="outline"
                      onClick={(e) => {
                        if (parentStatus == "Closed") return;
                        props.onResponseClick(
                          e,
                          resp.users,
                          resp.responseText,
                          teamId,
                          incType,
                          incId,
                          { isOccurrenceReadOnly: isPastOccurrence },
                        );
                      }}
                    >
                      <Tooltip content={resp.responseText} relationship="label">
                        <span className="spnText">
                          {resp.responseText == "I am safe"
                            ? t("iAmSafe")
                            : resp.responseText == "I need assistance"
                              ? t("iNeedAssistance")
                              : resp.responseText == "Acknowledged"
                                ? t("acknowledged")
                                : resp.responseText}
                        </span>
                      </Tooltip>
                      <span
                        className="spnCount"
                        style={{
                          fontSize: "20px",
                          color:
                            resp.responseText == "I am safe"
                              ? "#166534"
                              : resp.responseText == "I need assistance"
                                ? "#D32F2F"
                                : resp.color || tokens.colorNeutralForeground1,
                        }}
                      >
                        {formatCount(resp.responseCount)}
                      </span>
                    </Button>
                  ),
              )}
          </div>
        )}
      </div>
    </Card>
  );
};

export default IncidentCardFluent;
