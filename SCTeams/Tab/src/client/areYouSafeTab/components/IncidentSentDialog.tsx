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
  Spinner,
  tokens,
} from "@fluentui/react-components";
import {
  AlertRegular,
  Checkmark20Regular,
  CheckmarkCircle48Filled,
  Info20Regular,
  Send20Regular,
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
  const [before, after] = t(
    "yourIncidentHasBeenCreatedAndMessagesAreBeingSent",
  ).split("{incidentTitle}");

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
          maxWidth: "440px",
          padding: "28px 28px 24px",
          borderRadius: "12px",
        }}
      >
        <DialogBody style={{ display: "block" }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                width: "64px",
                height: "64px",
                borderRadius: "50%",
                background: tokens.colorPaletteGreenBackground1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CheckmarkCircle48Filled
                style={{ color: tokens.colorPaletteGreenForeground1 }}
              />
            </div>
            <DialogTitle
              style={{
                fontSize: "20px",
                fontWeight: 600,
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
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  maxWidth: "100%",
                  padding: "4px 12px",
                  borderRadius: "999px",
                  background: tokens.colorNeutralBackground3,
                  color: tokens.colorNeutralForeground1,
                  fontWeight: 600,
                  fontSize: "14px",
                }}
              >
                <AlertRegular style={{ flexShrink: 0 }} />
                <span
                  style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {info.title}
                </span>
              </div>
            )}
          </div>

          <DialogContent style={{ marginTop: "20px" }}>
            <div
              style={{
                display: "flex",
                gap: "12px",
                padding: "14px 16px",
                borderRadius: "8px",
                background: tokens.colorBrandBackground2,
                border: `1px solid ${tokens.colorBrandStroke2}`,
              }}
            >
              <Send20Regular
                style={{
                  color: tokens.colorBrandForeground1,
                  flexShrink: 0,
                  marginTop: "2px",
                }}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: "14px",
                    lineHeight: 1.5,
                    color: tokens.colorNeutralForeground1,
                  }}
                >
                  {before}
                  <strong>{info.title}</strong>
                  {after || ""}
                  {info.deviceText || ""}
                </div>
                <div style={{ marginTop: "10px" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      fontSize: "12px",
                      fontWeight: 600,
                      color: finished
                        ? tokens.colorPaletteGreenForeground1
                        : tokens.colorBrandForeground1,
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      {finished ? (
                        <Checkmark20Regular />
                      ) : (
                        <Spinner size="extra-tiny" />
                      )}
                      {finished ? t("deviceStatusSent") : t("sending")}
                    </span>
                    {total > 0 && (
                      <span
                        style={{
                          fontVariantNumeric: "tabular-nums",
                          color: tokens.colorNeutralForeground2,
                        }}
                      >
                        {processed} {t("of")} {total}
                      </span>
                    )}
                  </div>
                  {total > 0 && (
                    <ProgressBar
                      style={{ marginTop: "6px" }}
                      thickness="large"
                      color={
                        finished ? (failed > 0 ? "warning" : "success") : "brand"
                      }
                      value={processed / total}
                    />
                  )}
                  {failed > 0 && (
                    <div
                      style={{
                        marginTop: "6px",
                        fontSize: "12px",
                        color: tokens.colorNeutralForeground2,
                      }}
                    >
                      {t("delivered")}: {processed - failed}
                      {" · "}
                      <span style={{ color: tokens.colorPaletteRedForeground1 }}>
                        {t("failed")}: {failed}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: "8px",
                marginTop: "12px",
                fontSize: "13px",
                lineHeight: 1.45,
                color: tokens.colorNeutralForeground3,
              }}
            >
              <Info20Regular style={{ flexShrink: 0 }} />
              <span>{t("youCanCloseThisPromptAndContinueWorking")}</span>
            </div>
          </DialogContent>

          <DialogActions style={{ marginTop: "24px", justifyContent: "stretch" }}>
            <Button appearance="primary" style={{ width: "100%" }} onClick={close}>
              {t("done")}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default IncidentSentDialogHost;
