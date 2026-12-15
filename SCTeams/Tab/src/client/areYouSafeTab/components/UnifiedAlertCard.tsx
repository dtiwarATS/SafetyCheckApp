/**
 * Travel-only presentation card for State Dept + FEMA IPAWS advisories.
 * Reuses Weather Alerts CSS classes; no Weather business logic.
 */
import React from "react";
import { Button, Text } from "@fluentui/react-components";
import {
  CalendarLtr20Regular,
  ChevronDown24Regular,
  ChevronUp24Regular,
  Delete24Regular,
  Location20Regular,
  Open16Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../utils/translations";
import { useIsSubscriptionOrTrialExpired } from "../hooks/useIsSubscriptionOrTrialExpired";
import { buildGoogleMapsUrl } from "../utils/mapsUrl";
import type { UnifiedAlertCardModel } from "../utils/travelAdvisoryCardModel";
import type { TravelAdvisoryTranslatedContent } from "../utils/travelAdvisoryTranslation";

const ALERT_CARD_BORDER_COLOR = "#5b5fc7";

export type UnifiedAlertCardProps = {
  model: UnifiedAlertCardModel;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onCreateSafetyCheck: () => void;
  /** Prompt/handle removing this alert. */
  onDelete?: () => void;
  /** Display texts (original or translated) for expandable fields. */
  displayTexts?: TravelAdvisoryTranslatedContent;
  canToggleOriginal?: boolean;
  showingOriginal?: boolean;
  onToggleOriginal?: () => void;
};

function displayOrDash(value: string | null | undefined): string {
  const v = String(value ?? "").trim();
  return v || "-";
}

export const UnifiedAlertCard: React.FC<UnifiedAlertCardProps> = ({
  model,
  isExpanded,
  onToggleExpand,
  onCreateSafetyCheck,
  onDelete,
  displayTexts,
  canToggleOriginal = false,
  showingOriginal = false,
  onToggleOriginal,
}) => {
  const { t } = useTranslation();
  const isSubscriptionOrTrialExpired = useIsSubscriptionOrTrialExpired();

  const titleText = displayOrDash(displayTexts?.title ?? model.title);
  const descriptionText = displayOrDash(
    displayTexts?.summary ?? model.summary,
  );
  const collapsedDescription =
    descriptionText !== "-" && descriptionText.length > 180
      ? `${descriptionText.slice(0, 180)}...`
      : descriptionText;
  const detailsText = displayOrDash(
    displayTexts?.details ?? model.additionalInformation,
  );
  const categoryText = displayOrDash(displayTexts?.category ?? model.category);
  const levelText = displayOrDash(displayTexts?.level ?? model.level);
  const officialWebsiteLabel =
    t("viewOnOfficialWebsite") ||
    model.sourceUrlLabel ||
    "View on Official Website";
  const mapsUrl = buildGoogleMapsUrl({
    latitude: model.latitude,
    longitude: model.longitude,
    query: model.locationLabel,
  });

  return (
    <div
      className={
        isExpanded ? "weather-alert-card is-expanded" : "weather-alert-card"
      }
    >
      <div
        className="weather-alert-card-bar"
        style={{ backgroundColor: ALERT_CARD_BORDER_COLOR }}
      />
      <div className="weather-alert-card-content">
        <div className="weather-alert-card-header">
          <div className="weather-alert-card-title-row">
            <Text as="strong" className="weather-alert-card-title">
              {titleText}
            </Text>
          </div>
          <div className="weather-alert-card-header-actions">
            <button
              type="button"
              className="weather-alert-card-expand-btn"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
              aria-label={
                isExpanded
                  ? t("collapseAll") || "Collapse"
                  : t("expandAll") || "Expand"
              }
            >
              {isExpanded ? <ChevronUp24Regular /> : <ChevronDown24Regular />}
            </button>
            {onDelete && (
              <button
                type="button"
                className="weather-alert-card-expand-btn weather-alert-card-delete-btn"
                onClick={onDelete}
                aria-label={t("delete") || "Delete"}
              >
                <Delete24Regular />
              </button>
            )}
          </div>
        </div>

        <div className="weather-alert-card-meta">
          {model.dateLabel && (
            <div className="weather-alert-card-meta-item">
              <CalendarLtr20Regular />
              <span>{model.dateLabel}</span>
            </div>
          )}
          {model.locationLabel && (
            <div className="weather-alert-card-meta-item">
              <Location20Regular />
              {mapsUrl ? (
                <a
                  className="weather-alert-card-meta-location is-link"
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {model.locationLabel}
                </a>
              ) : (
                <span className="weather-alert-card-meta-location">
                  {model.locationLabel}
                </span>
              )}
            </div>
          )}
        </div>

        {isExpanded ? (
          <>
            <div className="weather-alert-card-facts">
              <div className="weather-alert-card-fact">
                <span className="weather-alert-card-fact-label">
                  {t("weatherAlertCategoryLabel") || "Category"}:
                </span>{" "}
                <span className="weather-alert-card-fact-value">
                  {categoryText}
                </span>
              </div>
              <div className="weather-alert-card-fact">
                <span className="weather-alert-card-fact-label">
                  {t("weatherAlertLevelLabel") || "Level"}:
                </span>{" "}
                <span className="weather-alert-card-fact-value">
                  {levelText}
                </span>
              </div>
              <div className="weather-alert-card-fact">
                <span className="weather-alert-card-fact-label">
                  {t("sourceLabel")?.replace(/:$/, "") || "Source"}:
                </span>{" "}
                <span className="weather-alert-card-fact-value">
                  {displayOrDash(model.source)}
                </span>
              </div>
            </div>

            <p className="weather-alert-card-body">{descriptionText}</p>
          </>
        ) : (
          <p className="weather-alert-card-body">{collapsedDescription}</p>
        )}

        {model.sourceUrl && (
          <a
            className="weather-alert-card-original-link"
            href={model.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Open16Regular aria-hidden />
            {officialWebsiteLabel}
          </a>
        )}

        {isExpanded && (
          <>
            <div className="weather-alert-card-section">
              <h4 className="weather-alert-card-section-title">
                {t("additionalInformation") || "Additional Information"}
              </h4>
              <div className="weather-alert-card-additional">{detailsText}</div>
            </div>

            {canToggleOriginal && (
              <button
                type="button"
                className="weather-alert-card-original-link"
                onClick={onToggleOriginal}
              >
                {showingOriginal
                  ? t("showTranslatedText") || "Show Translated Text"
                  : t("viewOriginalMessage") || "View original message"}
              </button>
            )}
          </>
        )}

        <div className="weather-alert-card-footer">
          <Button
            appearance="primary"
            className="weather-alert-card-cta"
            disabled={isSubscriptionOrTrialExpired}
            onClick={() => {
              if (isSubscriptionOrTrialExpired) return;
              onCreateSafetyCheck();
            }}
            style={{
              opacity: isSubscriptionOrTrialExpired ? 0.6 : 1,
              pointerEvents: isSubscriptionOrTrialExpired ? "none" : "auto",
              cursor: isSubscriptionOrTrialExpired ? "not-allowed" : "pointer",
            }}
            title={
              isSubscriptionOrTrialExpired
                ? t("renewalBannerExpired") || t("trialBannerExpired")
                : undefined
            }
          >
            {t("createSafetyCheck") || "Create Safety Check"}
          </Button>
        </div>
      </div>
    </div>
  );
};

UnifiedAlertCard.displayName = "UnifiedAlertCard";
export default UnifiedAlertCard;
