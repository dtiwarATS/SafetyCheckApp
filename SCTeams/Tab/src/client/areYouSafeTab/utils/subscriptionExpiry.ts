import type { SubscriptionBannerData } from "../service/botService";

type UserLicenseDetails = {
  isTrialExpired?: boolean;
} | null | undefined;

function calculateDaysUntil(expiryDate: string | null | undefined): number {
  if (!expiryDate) {
    return 0;
  }

  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime())) {
    return 0;
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const expiryDay = new Date(
    expiry.getFullYear(),
    expiry.getMonth(),
    expiry.getDate(),
  );

  return Math.round(
    (expiryDay.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
}

export function isSubscriptionOrTrialExpired(
  banner: SubscriptionBannerData | null | undefined,
  licenseDetails?: UserLicenseDetails,
): boolean {
  if (licenseDetails?.isTrialExpired === true) {
    return true;
  }

  if (!banner) {
    return false;
  }

  if (banner.isSubscriptionExpired === true) {
    return true;
  }

  // Paid/renewal lockout follows the backend flag so the 3-day grace stays usable
  // even after the stored ExpiryDate (and daysRemaining) has passed.
  if (banner.bannerType === "renewal") {
    return false;
  }

  if (banner.bannerType !== "trial") {
    return false;
  }

  if (
    typeof banner.daysRemaining === "number" &&
    !Number.isNaN(banner.daysRemaining) &&
    banner.daysRemaining <= 0
  ) {
    return true;
  }

  return calculateDaysUntil(banner.expiryDate) <= 0;
}
