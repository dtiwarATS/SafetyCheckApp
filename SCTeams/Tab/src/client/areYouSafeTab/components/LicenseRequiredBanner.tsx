import { openSubscriptionLink, safeSubscriptionHref } from "../service/licensePortal";
import React, { useCallback } from "react";
import {
  tokens, Button, Link } from "@fluentui/react-components";
import {
  Dismiss20Regular,
  Open16Regular,
  Warning24Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";

export interface LicenseRequiredBannerProps {
  visible: boolean;
  unlicensedCount: number;
  purchasedLicenses: number;
  buyLicensesUrl: string;
  manageLicensesUrl: string;
  onClose: () => void;
}

const TEXT_PRIMARY = tokens.colorNeutralForeground1;
const ACCENT = "#0078d4";

const LicenseRequiredBanner: React.FC<LicenseRequiredBannerProps> = ({
  visible,
  unlicensedCount,
  purchasedLicenses,
  buyLicensesUrl,
  manageLicensesUrl,
  onClose,
}) => {
  const { t } = useTranslation();

  const handleBuyLicensesClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (buyLicensesUrl) {
        openSubscriptionLink(buyLicensesUrl);
      }
    },
    [buyLicensesUrl],
  );

  const handleManageLicensesClick = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      if (manageLicensesUrl) {
        openSubscriptionLink(manageLicensesUrl);
      }
    },
    [manageLicensesUrl],
  );

  if (!visible) {
    return null;
  }

  const userLabel =
    unlicensedCount === 1
      ? t("licenseAlertUserSingular")
      : t("licenseAlertUserPlural").replace("{count}", String(unlicensedCount));

  return (
    <div
      className="license-required-banner"
      role="alert"
      style={{
        marginLeft: "10px",
        marginRight: "10px",
        marginTop: "12px",
        padding: "12px 16px",
        backgroundColor: tokens.colorNeutralBackground1,
        border: "1px solid " + tokens.colorNeutralStroke1,
        borderRadius: "8px",
        display: "flex",
        alignItems: "center",
        gap: "12px",
        boxSizing: "border-box",
      }}
    >
      <Warning24Regular
        style={{ color: "#f2c94c", width: 24, height: 24, flexShrink: 0 }}
        aria-hidden
      />
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "6px 16px",
          color: TEXT_PRIMARY,
          fontSize: "14px",
          lineHeight: 1.5,
        }}
      >
        <span>
          {t("additionalLicensesRequired")}{" "}
          <strong style={{ color: "#5B5FC7" }}>{userLabel}</strong>{" "}
          {t("licenseAlertCannotAssignPrefix")}{" "}
          {purchasedLicenses}{" "}
          {t("licenseAlertCannotAssignSuffix")}
        </span>
        
        <Link
          href={safeSubscriptionHref(manageLicensesUrl)}
          onClick={handleManageLicensesClick}
          style={{
            color: "#5B5FC7",
            fontWeight: 700,
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            whiteSpace: "nowrap",
          }}
        >
          {t("manageLicenses")}
          <Open16Regular style={{ width: 16, height: 16 }} aria-hidden />
        </Link>
      </div>
      <Button
        appearance="subtle"
        icon={<Dismiss20Regular />}
        aria-label={t("close")}
        onClick={onClose}
        style={{ minWidth: "32px", flexShrink: 0 }}
      />
    </div>
  );
};

export default LicenseRequiredBanner;
