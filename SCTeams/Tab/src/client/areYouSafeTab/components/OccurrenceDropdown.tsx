import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Button,
  Popover,
  PopoverSurface,
  PopoverTrigger,
  Spinner,
  Tooltip,
} from "@fluentui/react-components";
import {
  Checkmark16Regular,
  ChevronDown16Regular,
} from "@fluentui/react-icons";
import {
  getRecurringOccurrences,
  getIncOccurrenceData,
} from "../service/botService";
import { useTranslation } from "../utils/translations";
import { formatDateLongForDisplay } from "../utils/localeFormat";
import { PILL_STYLES } from "./pillStyles";

export type OccurrenceItem = {
  runAt: string;
  status: string;
  isLatest: boolean;
};

export type OccurrenceData = {
  lastRunAt?: string | null;
  occurrences?: OccurrenceItem[];
};

type OccurrenceDropdownProps = {
  incId: number;
  userId: string;
  lastRunAt?: string | null;
  /** Already-formatted date to show immediately while lastRunAt/batch loads */
  fallbackDateLabel?: string | null;
  selectedRunAt: string | null;
  onOccurrenceChange: (data: any, runAt: string) => void;
  /** Notify parent of the actual DB runAt used for the visible date (needed for delete/export) */
  onResolvedRunAt?: (runAt: string | null) => void;
  disabled?: boolean;
  /** Preloaded batch data — skips per-incident API call when provided */
  preloadedData?: OccurrenceData | null;
  /** When true, never call getRecurringOccurrences (parent loads via batch) */
  disableFetch?: boolean;
};

function areRunAtEqual(a?: string | null, b?: string | null) {
  if (a == null || b == null || a === "" || b === "") return false;
  if (String(a).trim() === String(b).trim()) return true;
  const aTime = new Date(a).getTime();
  const bTime = new Date(b).getTime();
  if (!Number.isNaN(aTime) && !Number.isNaN(bTime)) {
    return aTime === bTime;
  }
  // Fallback: compare calendar day (handles format mismatches)
  const day = (v: string) => {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return String(v).slice(0, 10);
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  };
  return day(String(a)) === day(String(b));
}

const dateLabelStyle: React.CSSProperties = {
  minWidth: "auto",
  fontWeight: 600,
  color: "#5B5FC7",
  padding: "2px 6px",
  marginLeft: 0,
  fontSize: 16,
};

const OccurrenceDropdown: React.FC<OccurrenceDropdownProps> = ({
  incId,
  userId,
  lastRunAt,
  fallbackDateLabel,
  selectedRunAt,
  onOccurrenceChange,
  onResolvedRunAt,
  disabled,
  preloadedData,
  disableFetch,
}) => {
  const { language, t } = useTranslation();
  const ongoingLabel = (() => {
    const v = t("ongoing");
    return !v || v === "ongoing" ? "Ongoing" : v;
  })();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [pendingRunAt, setPendingRunAt] = useState<string | null>(null);
  // Local list only used when NOT in batch mode
  const [fetchedOccurrences, setFetchedOccurrences] = useState<OccurrenceItem[]>(
    [],
  );
  const [fetchedLastRunAt, setFetchedLastRunAt] = useState<string | null>(null);
  const [fetchedLoadDone, setFetchedLoadDone] = useState(false);

  const useBatch = disableFetch === true;
  const batchReady = useBatch && preloadedData != null;

  // Batch mode: parent state is source of truth (updates immediately after delete)
  const occurrences: OccurrenceItem[] = useBatch
    ? preloadedData?.occurrences || []
    : fetchedOccurrences;

  const resolvedLastRunAt = useBatch
    ? preloadedData?.lastRunAt || lastRunAt || null
    : fetchedLastRunAt || lastRunAt || null;

  const initialLoadDone = useBatch ? batchReady : fetchedLoadDone;

  const effectiveLastRunAt = resolvedLastRunAt || lastRunAt || null;
  const activeRunAt =
    pendingRunAt ||
    selectedRunAt ||
    (occurrences.length > 0 ? effectiveLastRunAt : null) ||
    null;

  // Keep parent in sync with the same runAt used to render the date after title
  useEffect(() => {
    if (!onResolvedRunAt) return;
    if (occurrences.length === 0) {
      onResolvedRunAt(null);
      return;
    }
    const fromList =
      occurrences.find((o) => o.isLatest)?.runAt ||
      occurrences[0]?.runAt ||
      null;
    onResolvedRunAt(activeRunAt || fromList || null);
  }, [activeRunAt, occurrences, onResolvedRunAt]);

  const displayLabel = useMemo(() => {
    // After batch confirms zero occurrences, hide the date (do not use Created-on fallback)
    if (useBatch && batchReady && occurrences.length === 0) {
      return "";
    }
    if (activeRunAt) {
      return formatDateLongForDisplay(activeRunAt, language) || activeRunAt;
    }
    return fallbackDateLabel || "";
  }, [
    activeRunAt,
    language,
    fallbackDateLabel,
    useBatch,
    batchReady,
    occurrences.length,
  ]);

  const loadOccurrences = useCallback(async () => {
    if (!incId || !userId) return;
    // Batch mode — parent owns the list; never overwrite with a local fetch
    if (disableFetch || preloadedData != null) {
      return;
    }
    setLoading(true);
    try {
      const data = await getRecurringOccurrences(incId, userId);
      const list = data?.occurrences || [];
      setFetchedOccurrences(list);
      setFetchedLastRunAt(
        data?.lastRunAt ||
          list.find((o) => o.isLatest)?.runAt ||
          list[0]?.runAt ||
          null,
      );
    } catch (err) {
      console.log(err);
      setFetchedOccurrences([]);
      setFetchedLastRunAt(null);
    } finally {
      setLoading(false);
      setFetchedLoadDone(true);
    }
  }, [incId, userId, preloadedData, disableFetch]);

  useEffect(() => {
    if (incId && userId && !useBatch) {
      loadOccurrences();
    }
  }, [incId, userId, loadOccurrences, useBatch]);

  useEffect(() => {
    if (open && !useBatch) {
      loadOccurrences();
    }
  }, [open, loadOccurrences, useBatch]);

  const handleSelect = async (runAt: string, isLatest = false) => {
    if (!runAt || selecting) return;

    // Ongoing / latest — restore live editable view (do not require date equality)
    if (isLatest) {
      setOpen(false);
      setPendingRunAt(null);
      onOccurrenceChange({ isLatestOccurrence: true }, runAt);
      return;
    }

    // Already viewing this past occurrence
    if (selectedRunAt && areRunAtEqual(runAt, selectedRunAt)) {
      setOpen(false);
      return;
    }

    setOpen(false);
    setPendingRunAt(runAt);
    setSelecting(true);
    try {
      const data = await getIncOccurrenceData(incId, runAt, userId);
      if (data) {
        onOccurrenceChange(data, runAt);
      }
    } catch (err) {
      console.log(err);
    } finally {
      setSelecting(false);
      setPendingRunAt(null);
    }
  };

  // No date yet (still loading / no data) — show nothing, never "Occurrences"
  if (!displayLabel) {
    return null;
  }

  const showDropdown = initialLoadDone && occurrences.length > 1;

  // Single occurrence (or still loading with a known date) — date only, no dropdown
  if (!showDropdown) {
    return <span style={dateLabelStyle}>{displayLabel}</span>;
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      <Popover
        open={open}
        onOpenChange={(_, data) => {
          if (!disabled && !selecting) setOpen(data.open);
        }}
        positioning="below-start"
      >
        <PopoverTrigger disableButtonEnhancement>
          <Button
            appearance="transparent"
            disabled={disabled || selecting}
            icon={<ChevronDown16Regular />}
            iconPosition="after"
            style={dateLabelStyle}
            aria-label={displayLabel}
          >
            {displayLabel}
          </Button>
        </PopoverTrigger>
        <PopoverSurface
          style={{
            width: 260,
            maxHeight: 320,
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ overflowY: "auto", maxHeight: 260 }}>
            {loading ? (
              <div style={{ padding: 16, textAlign: "center" }}>
                <Spinner size="tiny" />
              </div>
            ) : (
              occurrences.map((occ) => {
                const isSelected = areRunAtEqual(occ.runAt, activeRunAt);
                const label =
                  formatDateLongForDisplay(occ.runAt, language) || occ.runAt;
                return (
                  <button
                    key={occ.runAt}
                    type="button"
                    onClick={() => handleSelect(occ.runAt, !!occ.isLatest)}
                    disabled={selecting}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      width: "100%",
                      border: "none",
                      background: isSelected ? "#EEF0FB" : "transparent",
                      color: "inherit",
                      padding: "8px 6px",
                      cursor: selecting ? "default" : "pointer",
                      borderRadius: 4,
                      textAlign: "left",
                      gap: 8,
                    }}
                  >
                    <span
                      style={{ width: 16, display: "flex", color: "#5B5FC7" }}
                    >
                      {isSelected ? <Checkmark16Regular /> : null}
                    </span>
                    <span style={{ flex: 1, fontSize: 13 }}>{label}</span>
                    {occ.isLatest && occ.status === "Ongoing" ? (
                      <Tooltip content={ongoingLabel} relationship="label">
                        <span
                          style={{
                            ...PILL_STYLES,
                            backgroundColor: "#EEF0FB",
                            color: "#5B5FC7",
                            border: "1px solid #5B5FC7",
                            fontSize: 11,
                            padding: "2px 8px",
                          }}
                        >
                          {ongoingLabel}
                        </span>
                      </Tooltip>
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </PopoverSurface>
      </Popover>
      {selecting ? <Spinner size="tiny" /> : null}
    </span>
  );
};

export default OccurrenceDropdown;
export { areRunAtEqual };
