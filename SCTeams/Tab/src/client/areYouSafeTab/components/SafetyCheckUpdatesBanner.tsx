import React, { useCallback, useState } from "react";
import {
  tokens, Button, Link } from "@fluentui/react-components";
import SafetyCheckUpdatesModal from "./SafetyCheckUpdatesModal";
import {
  Checkmark12Filled,
  ChevronRight16Regular,
  Dismiss20Regular,
  Alert24Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";

export interface SafetyCheckUpdatesBannerProps {
  visible: boolean;
  onClose: () => void;
  onDontShowAgain: () => void;
}

const BANNER_BG = "#E1F5FE";
/** Slightly deeper sky blue behind the bell icon */
const ICON_TILE_BG = "#B3E5FC";
const TEXT_PRIMARY = tokens.colorNeutralForeground1;
const ACCENT = "#0078d4";

const SafetyCheckUpdatesBanner: React.FC<SafetyCheckUpdatesBannerProps> = ({
  visible,
  onClose,
  onDontShowAgain,
}) => {
  const { t } = useTranslation();
  const [modalOpen, setModalOpen] = useState(false);
  const [doNotShowAgainChecked, setDoNotShowAgainChecked] = useState(false);
  const [isWhatsNewHovered, setIsWhatsNewHovered] = useState(false);
  const [isWhatsNewFocused, setIsWhatsNewFocused] = useState(false);

  const openModal = useCallback(() => setModalOpen(true), []);
  const closeModal = useCallback(() => setModalOpen(false), []);

  const toggleDoNotShowAgain = useCallback(() => {
    setDoNotShowAgainChecked((prev) => {
      const next = !prev;
      // Match expected UX: checking "Do not show again" immediately hides permanently.
      if (next) {
        onDontShowAgain();
      }
      return next;
    });
  }, [onDontShowAgain]);

  const handleCloseBanner = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (doNotShowAgainChecked) {
        onDontShowAgain();
      } else {
        onClose();
      }
    },
    [doNotShowAgainChecked, onClose, onDontShowAgain],
  );

  if (!visible) {
    return null;
  }

  return (
    <>
      <div
        className="safety-check-updates-banner"
        style={{
          marginLeft: "10px",
          marginRight: "10px",
          marginTop: "12px",
          padding: "0px 22px",
          backgroundColor: BANNER_BG,
          borderRadius: "8px",
          display: "flex",
          gap: "20px",
          boxSizing: "border-box",
        }}
      >
        <div
          className="safety-check-updates-banner__message"
          style={{
            display: "flex",
            gap: "10px",
            minWidth: 0,
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "8px",
              //backgroundColor: ICON_TILE_BG,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
            aria-hidden
          >
            <Alert24Regular
              style={{ color: "#5145cd", width: 22, height: 22 }}
            />
          </div>
          <div
            className="safety-check-updates-banner__text"
            style={{
              color: TEXT_PRIMARY,
              fontSize: "14px",
              lineHeight: 1.5,
              minWidth: 0,
            }}
          >
            <span id="safetyCheckUpdatesBannerIntro" style={{ marginRight: "6px" }}>
              {t("safetyCheckUpdatesBannerIntro")}
            </span>
            <Link
            aria-hidden={false}
            className="whatsNewFocusLink"
            aria-labelledby="safetyCheckUpdatesBannerIntro"
            onClick={(e) => {
                e.stopPropagation();
                openModal();
              }}
              onMouseEnter={() => setIsWhatsNewHovered(true)}
              onMouseLeave={() => setIsWhatsNewHovered(false)}
              onFocus={() => {
                setIsWhatsNewHovered(true);
                setIsWhatsNewFocused(true);
              }}
              onBlur={() => {
                setIsWhatsNewHovered(false);
                setIsWhatsNewFocused(false);
              }}
              style={{
                // background: "none",
                // border: "none",
                // padding: 0,
                // margin: 0,
                // color: ACCENT,
                // cursor: "pointer",
                // font: "inherit",
                // fontWeight: 700,
                // display: "inline-flex",
                // alignItems: "center",
                // gap: "4px",
                // verticalAlign: "baseline",
                textDecoration: isWhatsNewHovered ? "underline" : "none",
                outline: isWhatsNewFocused ? "2px solid #000" : "none",
                outlineOffset: "2px",
                borderRadius: "2px",
              }}>
                <span>{t("safetyCheckUpdatesBannerClickHere")}</span>
              <ChevronRight16Regular
                style={{
                  width: 16,
                  height: 16,
                  flexShrink: 0,
                  color: ACCENT,
                }}
                aria-hidden="true"
                />
            </Link>
            {/* <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openModal();
              }}
              onMouseEnter={() => setIsWhatsNewHovered(true)}
              onMouseLeave={() => setIsWhatsNewHovered(false)}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                margin: 0,
                color: ACCENT,
                cursor: "pointer",
                font: "inherit",
                fontWeight: 700,
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                verticalAlign: "baseline",
                textDecoration: isWhatsNewHovered ? "underline" : "none",
              }}
            >
              <span>{t("safetyCheckUpdatesBannerClickHere")}</span>
              <ChevronRight16Regular
                style={{
                  width: 16,
                  height: 16,
                  flexShrink: 0,
                  color: ACCENT,
                }}
                aria-hidden
              />
            </button> */}
          </div>
        </div>

        <div
          className="safety-check-updates-banner__actions"
          style={{
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
            gap: "0",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              paddingRight: "16px",
            }}
          >
          <span
            id="safetyCheckUpdatesDontShowLabel"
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
            {t("doNotShowAgain")}
          </span>
            <button
              type="button"
              role="checkbox"
              aria-checked={doNotShowAgainChecked}
              aria-labelledby="safetyCheckUpdatesDontShowLabel"
              onClick={(e) => {
                e.stopPropagation();
                toggleDoNotShowAgain();
              }}
              style={{
                width: 16,
                height: 16,
                border: `2px solid ${TEXT_PRIMARY}`,
                borderRadius: "2px",
                background: doNotShowAgainChecked ? ACCENT : "transparent",
                padding: 0,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                boxSizing: "border-box",
              }}
            >
              {doNotShowAgainChecked && (
                <Checkmark12Filled
                  style={{ color: "#fff", width: 12, height: 12 }}
                />
              )}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleDoNotShowAgain();
              }}
              style={{
                color: TEXT_PRIMARY,
                fontSize: "14px",
                cursor: "pointer",
                userSelect: "none",
                whiteSpace: "normal",
                textAlign: "left",
                background: "transparent",
                border: 0,
                padding: 0,
                maxWidth: "100%",
              }}
            >
              {t("safetyCheckUpdatesDontShowAgain")}
            </button>
          </div>

          <div
            style={{
              width: "1px",
              height: "28px",
              backgroundColor: "rgba(0, 0, 0, 0.12)",
              marginRight: "12px",
              flexShrink: 0,
            }}
            aria-hidden
          />

          <Button
            appearance="transparent"
            icon={<Dismiss20Regular style={{ color: TEXT_PRIMARY }} />}
            aria-label={t("safetyCheckUpdatesDismiss")}
            onClick={handleCloseBanner}
            style={{
              minWidth: "36px",
              minHeight: "36px",
              padding: "4px",
              color: TEXT_PRIMARY,
            }}
          />
        </div>
      </div>

      <SafetyCheckUpdatesModal
        open={modalOpen}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) closeModal();
        }}
      />
    </>
  );
};

export default SafetyCheckUpdatesBanner;
