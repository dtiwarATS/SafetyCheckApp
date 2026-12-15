import { useMemo } from "react";
import { useAppContext } from "../context/AppContext";
import { isSubscriptionOrTrialExpired } from "../utils/subscriptionExpiry";

export function useIsSubscriptionOrTrialExpired(): boolean {
  const { state } = useAppContext();

  return useMemo(() => {
    const licenseDetails =
      state.botUserInfo?.userLicenseDetails ??
      state.userPermissionData?.botUserInfo?.userLicenseDetails;

    if (state.isSubscriptionOrTrialExpired === true) {
      return true;
    }

    return isSubscriptionOrTrialExpired(
      state.subscriptionBanner,
      licenseDetails,
    );
  }, [
    state.isSubscriptionOrTrialExpired,
    state.subscriptionBanner,
    state.botUserInfo?.userLicenseDetails,
    state.userPermissionData?.botUserInfo?.userLicenseDetails,
  ]);
}
