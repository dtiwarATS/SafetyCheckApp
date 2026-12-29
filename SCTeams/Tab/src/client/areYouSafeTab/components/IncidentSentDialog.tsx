import React, { useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  ProgressBar,
  tokens,
} from "@fluentui/react-components";
import {
  CheckmarkCircle24Filled,
  Dismiss24Regular,
} from "@fluentui/react-icons";
import { getSafetyCheckProgress } from "../service/botService";
import { useTranslation } from "../utils/translations";

/**
 * "Incident created" confirmation with a live send counter.
 * Lives outside the create-incident form (mounted once on the dashboard), so the form can
 * close as soon as the incident is created. Sending runs on the server and does not depend
 * on this dialog being open.
 */
export type IncidentSentInfo = {
  incId: number;
  incType: string;
  teamId?: string;
  userId: string;
  title: string;
  /** Already-translated suffix, e.g. ", and 3 devices are being alerted." */
  deviceText?: string;
};

type Listener = (info: IncidentSentInfo | null) => void;
const listeners = new Set<Listener>();

export const showIncidentSentDialog = (info: IncidentSentInfo) => {
  listeners.forEach((l) => l(info));
};

type Progress = { total: number; processed: number; failed: number };

const POLL_MS = 2000;
const POLL_MAX_MS = 10 * 60 * 1000;

/** "1,200" style grouping in the user's locale. */
const fmt = (n: number) => n.toLocaleString();

/** deviceText arrives as a sentence tail (", and 3 devices are being alerted."): make it a sentence. */
const asSentence = (text?: string) => {
  const s = String(text || "").replace(/^[\s,]+/, "").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
};

export const IncidentSentDialogHost: React.FC = () => {
  const { t } = useTranslation();
  const [info, setInfo] = useState<IncidentSentInfo | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    const listener: Listener = (next) => {
      setProgress(null);
      setInfo(next);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  // Poll the send counter while the dialog is open (one-time incidents only).
  useEffect(() => {
    if (!info || info.incType !== "onetime" || !(info.incId > 0)) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const startedAt = Date.now();
    const poll = async () => {
      try {
        const r: any = await getSafetyCheckProgress(
          info.incId,
          "onetime",
          info.teamId || "",
          info.userId,
        );
        if (stopped) return;
        const total = Number(r?.messageCount) || 0;
        const processed = Math.min(Number(r?.deliveredMessageCount) || 0, total);
        const failed = Number(r?.failedMessageCount) || 0;
        setProgress({ total, processed, failed });
        if (total > 0 && processed >= total) return; // finished
      } catch {
        // keep polling; one failed poll should not stop the counter
      }
      if (!stopped && Date.now() - startedAt < POLL_MAX_MS) {
        timer = setTimeout(poll, POLL_MS);
      }
    };
    poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [info]);

  if (!info) return null;

  const close = () => {
    setInfo(null);
    setProgress(null);
  };

  const total = progress?.total ?? 0;
  const processed = progress?.processed ?? 0;
  const failed = progress?.failed ?? 0;
  const finished = total > 0 && processed >= total;
  const deviceSentence = asSentence(info.deviceText);

  return (
    <Dialog
      open={true}
      onOpenChange={(_e, data) => {
        if (!data.open) close();
      }}
    >
      <DialogSurface
        style={{
          width: "92vw",
          maxWidth: "560px",
          padding: "28px 32px 24px",
          borderRadius: "12px",
        }}
      >
        <DialogBody style={{ display: "block" }}>
          {/* Header: check icon + "Incident created", incident title below, close (X) on the right */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
            <CheckmarkCircle24Filled
              style={{
                color: tokens.colorBrandForeground1,
                flexShrink: 0,
                width: "28px",
                height: "28px",
                marginTop: "2px",
              }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <DialogTitle
                style={{
                  fontSize: "22px",
                  fontWeight: 600,
                  lineHeight: "30px",
                  color: tokens.colorNeutralForeground1,
                  margin: 0,
                }}
              >
                {t("incidentCreated")}
              </DialogTitle>
              {info.title && (
                <div
                  title={info.title}
                  style={{
                    marginTop: "2px",
                    fontSize: "14px",
                    color: tokens.colorNeutralForeground3,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {info.title}
                </div>
              )}
            </div>
            <Button
              appearance="subtle"
              icon={<Dismiss24Regular />}
              aria-label={t("close")}
              title={t("close")}
              onClick={close}
              style={{ marginTop: "-4px", marginRight: "-8px" }}
            />
          </div>

          <DialogContent style={{ marginTop: "28px" }}>
            {/* "Sending messages"  ........  "780 of 1,200 users" */}
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: "12px",
                fontSize: "14px",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  color: finished
                    ? tokens.colorPaletteGreenForeground1
                    : tokens.colorNeutralForeground1,
                }}
              >
                {finished ? t("messagesSent") : t("sendingMessages")}
              </span>
              {total > 0 && (
                <span
                  style={{
                    fontVariantNumeric: "tabular-nums",
                    color: tokens.colorNeutralForeground1,
                    whiteSpace: "nowrap",
                  }}
                >
                  {fmt(processed)} {t("of")} {fmt(total)}{" "}
                  {t("users").toLowerCase()}
                </span>
              )}
            </div>
            {/* no total yet -> indeterminate bar until the first progress answer */}
            <ProgressBar
              style={{ marginTop: "10px" }}
              thickness="large"
              shape="rounded"
              color={finished ? (failed > 0 ? "warning" : "success") : "brand"}
              value={total > 0 ? processed / total : undefined}
            />
            {failed > 0 && (
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "13px",
                  color: tokens.colorNeutralForeground2,
                }}
              >
                {t("delivered")}: {fmt(processed - failed)}
                {" · "}
                <span style={{ color: tokens.colorPaletteRedForeground1 }}>
                  {t("failed")}: {fmt(failed)}
                </span>
              </div>
            )}
            {deviceSentence && (
              <div
                style={{
                  marginTop: "8px",
                  fontSize: "13px",
                  color: tokens.colorNeutralForeground2,
                }}
              >
                {deviceSentence}
              </div>
            )}
            <div
              style={{
                marginTop: "14px",
                fontSize: "14px",
                lineHeight: 1.45,
                color: tokens.colorNeutralForeground2,
              }}
            >
              {t("youCanCloseThisAndContinueWorking")}
            </div>
          </DialogContent>

          <DialogActions style={{ marginTop: "24px", justifyContent: "flex-end" }}>
            <Button
              appearance="primary"
              size="large"
              style={{ minWidth: "120px" }}
              onClick={close}
            >
              {t("done")}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default IncidentSentDialogHost;
