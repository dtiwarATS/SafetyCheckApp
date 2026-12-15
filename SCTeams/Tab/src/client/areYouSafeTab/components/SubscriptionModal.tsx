import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  tokens,
  Tooltip,
  Spinner,
  Button,
} from "@fluentui/react-components";
import {
  Dismiss20Regular,
  Info24Regular,
  Open16Regular,
} from "@fluentui/react-icons";
import { getSubscription } from "../service/botService";
import { openLicensePortal } from "../service/licensePortal";
import { useTranslation } from "../utils/translations";

export interface SubscriptionLicenses {
  used: number;
  total: number;
  expiryDate: string;
}

export interface SubscriptionSms {
  segmentsUsed: number;
  segmentsTotal: number;
  messagesSent?: number;
  expiryDate: string;
}

export interface SubscriptionData {
  licenses: SubscriptionLicenses;
  sms?: SubscriptionSms | null;
}

interface SubscriptionModalProps {
  show: boolean;
  onClose: () => void;
  teamId?: string;
  userId?: string;
  /** Not used: the portal never receives a tenant id. Kept so existing callers compile. */
  tenantId?: string;
}

const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  show,
  onClose,
  teamId,
  userId,
}) => {
  const { t } = useTranslation();
  const [data, setData] = useState<SubscriptionData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!show || !teamId || !userId) return;

    setLoading(true);
    setError(null);
    getSubscription(teamId, userId)
      .then((res) => {
        if (res && typeof res === "object") {
          setData(res as SubscriptionData);
        } else {
          setData(null);
        }
      })
      .catch((err) => {
        setError(err?.message || "Failed to load subscription data");
        setData(null);
      })
      .finally(() => setLoading(false));
  }, [show, teamId, userId]);

  // Opens the portal with a one-time key only; nothing identifying goes in the URL.
  // Spinner + disabled while the handoff POST runs; also stops a double-click from
  // requesting two single-use codes.
  const [openingPortal, setOpeningPortal] = useState(false);
  const openManageSubscription = () => {
    if (openingPortal) return;
    setOpeningPortal(true);
    openLicensePortal(teamId, userId).finally(() => setOpeningPortal(false));
  };

  const licensePercent =
    data?.licenses && data.licenses.total > 0
      ? Math.round((data.licenses.used / data.licenses.total) * 100)
      : 0;

  const smsPercent =
    data?.sms && data.sms.segmentsTotal > 0
      ? Math.round((data.sms.segmentsUsed / data.sms.segmentsTotal) * 100)
      : 0;

  const ProgressBarSegment = ({
    percent,
    fillColor,
    tooltip,
  }: {
    percent: number;
    fillColor: string;
    tooltip: string;
  }) => (
    <Tooltip content={tooltip} relationship="label" positioning="above">
      <div
        className="subscription-dialog-progress"
        style={{
          height: "10px",
          borderRadius: "9999px",
          backgroundColor: tokens.colorNeutralBackground3,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${percent}%`,
            height: "100%",
            backgroundColor: fillColor,
            borderRadius: "9999px",
            transition: "width 0.3s ease",
          }}
        />
      </div>
    </Tooltip>
  );

  return (
    <Dialog
      open={show}
      onOpenChange={(_, data) => {
        if (!data.open) onClose();
      }}
    >
      <DialogSurface
        className="subscription-dialog-surface"
        style={{
          maxWidth: "480px",
          borderRadius: "8px",
          boxShadow: "0 4px 16px rgba(0,0,0,0.12)",
        }}
      >
        <DialogBody>
          <DialogTitle
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontWeight: 700,
              fontSize: "18px",
              color: tokens.colorNeutralForeground1,
              paddingRight: "8px",
            }}
          >
            {t("subscription")}
            <Button
              appearance="subtle"
              icon={<Dismiss20Regular />}
              aria-label="Close"
              onClick={onClose}
              style={{ minWidth: "32px", padding: "4px" }}
            />
          </DialogTitle>
          <DialogContent style={{ padding: "24px 24px 0" }}>
            {loading && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                  gap: "12px",
                  padding: "32px 0",
                }}
              >
                <Spinner size="medium" label="Loading..." />
              </div>
            )}

            {error && !loading && (
              <div
                style={{
                  color: "#d13438",
                  padding: "16px 0",
                  textAlign: "center",
                }}
              >
                {error}
              </div>
            )}

            {!loading && !error && !data?.licenses && (
              <div
                style={{
                  padding: "24px 0",
                  textAlign: "center",
                  color: tokens.colorNeutralForeground2,
                  fontSize: "14px",
                }}
              >
                No subscription data available.
              </div>
            )}

            {!loading && !error && data?.licenses && (
              <>
                {/* Licenses Section */}
                <div style={{ marginBottom: "28px" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "10px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 700,
                        color: tokens.colorNeutralForeground1,
                       // textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      {t("licenses")}
                    </span>
                    <span style={{ fontSize: "15px" }}>
                      <strong style={{ fontWeight: 700, color: tokens.colorNeutralForeground1 }}>{data.licenses.used}</strong>
                      <span style={{ fontWeight: 400, color: tokens.colorNeutralForeground2 }}> / {data.licenses.total}</span>
                    </span>
                  </div>
                  <ProgressBarSegment
                    percent={licensePercent}
                    fillColor="#4f52b2"
                    tooltip={`${licensePercent}% used`}
                  />
                  <div
                    style={{
                      fontSize: "13px",
                      color: tokens.colorNeutralForeground2,
                      marginTop: "10px",
                      fontWeight: 400,
                    }}
                  >
                    {t("expiresOn")}: <strong style={{ fontWeight: 600, color: tokens.colorNeutralForeground1 }}>{data.licenses.expiryDate}</strong>
                  </div>
                </div>

                {/* SMS Usage Section */}
                <div style={{ marginBottom: "28px" }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "10px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "13px",
                        fontWeight: 700,
                        color: tokens.colorNeutralForeground1,
                        //textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      {t("smsUsage")}
                    </span>
                    {data.sms ? (
                      <span style={{ fontSize: "15px" }}>
                        <strong style={{ fontWeight: 700, color: tokens.colorNeutralForeground1 }}>{data.sms.segmentsUsed}</strong>
                        <span style={{ fontWeight: 400, color: tokens.colorNeutralForeground2 }}> / {data.sms.segmentsTotal}</span>
                      </span>
                    ) : null}
                  </div>

                  {data.sms ? (
                    <>
                      <ProgressBarSegment
                        percent={smsPercent}
                        fillColor="#4f52b2"
                        tooltip={`${smsPercent}% used`}
                      />
                      <div
                        style={{
                          fontSize: "13px",
                          color: tokens.colorNeutralForeground2,
                          marginTop: "8px",
                          fontWeight: 400,
                        }}
                      >
                        {t("messagesSent")}: <strong style={{ fontWeight: 600, color: tokens.colorNeutralForeground1 }}>{data.sms.messagesSent ?? "—"}</strong>
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          color: tokens.colorNeutralForeground2,
                          marginTop: "10px",
                          fontWeight: 400,
                        }}
                      >
                        {t("expiresOn")}: <strong style={{ fontWeight: 600, color: tokens.colorNeutralForeground1 }}>{data.sms.expiryDate}</strong>
                      </div>
                    </>
                  ) : (
                    <div
                      style={{
                        padding: "16px",
                        backgroundColor: tokens.colorNeutralBackground1,
                        borderRadius: "6px",
                        border: "1px solid " + tokens.colorNeutralStroke1,
                        textAlign: "center",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "13px",
                          fontWeight: 700,
                          color: tokens.colorNeutralForeground1,
                          marginBottom: "6px",
                          //textTransform: "uppercase",
                        }}
                      >
                        {t("noSmsPack")}
                      </div>
                      <div
                        style={{
                          fontSize: "13px",
                          color: tokens.colorNeutralForeground2,
                          fontStyle: "italic",
                          fontWeight: 400,
                        }}
                      >
                        {t("smsNotEnabledForAccount")}
                      </div>
                    </div>
                  )}
                </div>

                {/* Helper Text */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                    padding: "12px 16px",
                    backgroundColor: "#FEFCE8",
                    border: "1px solid #FDE047",
                    borderRadius: "6px",
                  }}
                >
                  <Info24Regular
                    style={{ flexShrink: 0, marginTop: "2px", color: "#CA8A04" }}
                  />
                  <span
                    style={{
                      fontSize: "13px",
                      color: "#92400E",
                      lineHeight: 1.5,
                      fontWeight: 400,
                    }}
                  >
                    {t("smsBillingHelper")}
                  </span>
                </div>
              </>
            )}
          </DialogContent>
          <DialogActions
            fluid
            style={{
              padding: "16px 24px 24px",
              width: "100%",
              boxSizing: "border-box",
              gridColumn: "1 / -1",
            }}
          >
            <Button
              appearance="primary"
              icon={openingPortal ? <Spinner size="tiny" /> : <Open16Regular />}
              iconPosition="after"
              disabled={openingPortal}
              aria-busy={openingPortal}
              onClick={openManageSubscription}
              style={{
                width: "100%",
                maxWidth: "none",
                flex: "1 1 100%",
                whiteSpace: "nowrap",
                justifyContent: "center",
                fontWeight: 600,
              }}
            >
              {openingPortal ? "Opening…" : t("manageSubscription")}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default SubscriptionModal;
