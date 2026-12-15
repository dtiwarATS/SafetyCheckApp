import { openSubscriptionLink, safeSubscriptionHref } from "../service/licensePortal";
import React, { useCallback } from "react";
import {
  tokens, Button, Label, Link } from "@fluentui/react-components";
import {
  Dismiss20Regular,
  Open16Regular,
  Warning24Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import { useDaysUntil } from "../hooks/useDaysUntil";

export interface SubscriptionRenewalBannerProps {
  visible: boolean;
  expiryDate: string | null;
  renewUrl: string;
  onClose: () => void;
}

const TEXT_PRIMARY = tokens.colorNeutralForeground1;

const SubscriptionRenewalBanner: React.FC<SubscriptionRenewalBannerProps> = ({
  visible,
  expiryDate,
  renewUrl,
  onClose,
}) => {
  const { t } = useTranslation();
  const daysRemaining = useDaysUntil(expiryDate);

  const handleRenewClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (renewUrl) {
        openSubscriptionLink(renewUrl);
      }
    },
    [renewUrl],
  );

  if (!visible) {
    return null;
  }

  const isExpired = daysRemaining <= 0;
  const message = isExpired
    ? t("renewalBannerExpired")
    : t("renewalBannerMessage").replace("{days}", String(daysRemaining));

  return (
    <div
      className="subscription-renewal-banner"
      role="alert"
      style={{
        position: "relative",
        marginLeft: "10px",
        marginRight: "10px",
        marginTop: "12px",
        padding: "12px 48px",
        backgroundColor: "#D9EDF7",
        border: "1px solid " + tokens.colorNeutralStroke1,
        borderRadius: "8px",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px 8px",
          color: TEXT_PRIMARY,
          fontSize: "14px",
          lineHeight: 1.5,
        }}
      >
        
        <Label style={{fontSize:"14px",fontWeight:600}}>{message}</Label>
        {/* <Link
          href={safeSubscriptionHref(renewUrl)}
          onClick={handleRenewClick}
          style={{
            color: "#5B5FC7",
            fontWeight: 700,
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            whiteSpace: "nowrap",
          }}
        >
          {t("renewalBannerRenew")}
          <Open16Regular style={{ width: 16, height: 16 }} aria-hidden />
        </Link> */}
      </div>
      <Button
        appearance="subtle"
        icon={<Dismiss20Regular />}
        aria-label={t("close")}
        onClick={onClose}
        style={{
          position: "absolute",
          right: "8px",
          top: "50%",
          transform: "translateY(-50%)",
          minWidth: "32px",
        }}
      />
    </div>
  );
};

export default SubscriptionRenewalBanner;
