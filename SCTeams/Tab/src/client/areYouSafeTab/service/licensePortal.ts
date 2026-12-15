import axios from "axios";
import { app } from "@microsoft/teams-js";
import { tabConfig } from "../tabConfig";

/**
 * Opens the Safety Check subscription / license portal.
 *
 * The URL never carries a tenant id or any other identifier. The tab server asks the portal
 * for a one-time key (60 s, single use) and the portal is opened with only ?code=<key>.
 * If no key can be had (not an admin, no team, portal unreachable), the plain portal URL
 * is opened, where the user signs in with Microsoft instead.
 */
const PROD_LICENSE_PORTAL_URL = "https://subscription.safetycheck.in/";

/** Portal URL from SUBSCRIPTION_PORTAL_URL (App Settings / .env, via runtime config); prod by default. */
export const LICENSE_PORTAL_URL =
  (tabConfig.subscriptionPortalUrl || PROD_LICENSE_PORTAL_URL).replace(/\/+$/, "") + "/";

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
};

// The configured portal (host incl. port, e.g. localhost:3000) plus the prod host, so banner
// URLs the API still sends with the prod host keep going through the handoff.
const LICENSE_PORTAL_HOSTS = new Set(
  [hostOf(LICENSE_PORTAL_URL), hostOf(PROD_LICENSE_PORTAL_URL)].filter(
    (h): h is string => !!h,
  ),
);

let portalContext: { teamId?: string | null; userId?: string | null } = {};

/** Called once the tab knows the current team and user (Teams context). */
export const setLicensePortalContext = (
  teamId: string | null | undefined,
  userId: string | null | undefined,
): void => {
  portalContext = { teamId, userId };
};

export const isLicensePortalUrl = (url?: string | null): boolean => {
  if (!url) return false;
  const host = hostOf(url);
  return host != null && LICENSE_PORTAL_HOSTS.has(host);
};

const isInTeams = (): boolean => {
  try {
    return app.isInitialized();
  } catch {
    return false;
  }
};

const fetchPortalLink = async (
  teamId?: string | null,
  userId?: string | null,
): Promise<string> => {
  if (!teamId || !userId || teamId === "null") return LICENSE_PORTAL_URL;
  try {
    const response = await axios.post(
      "/areyousafetabhandler/subscriptionPortalLink/",
      { teamId, userId },
      { timeout: 20000 },
    );
    const url = response.data?.url;
    return isLicensePortalUrl(url) ? url : LICENSE_PORTAL_URL;
  } catch (error) {
    console.warn("Could not get a license portal link; opening sign-in instead.", error);
    return LICENSE_PORTAL_URL;
  }
};

/** The portal page shown at once while the key is fetched; it waits for #code= (see AuthGate). */
const PORTAL_OPENING_URL = `${LICENSE_PORTAL_URL}#opening`;

/**
 * Moves the one-time key from ?code= (as the tab server returns it) to #code=. A fragment is
 * never sent to a server, so the key stays out of server/proxy logs and the Referer header.
 */
const toFragmentLink = (url: string): string => {
  try {
    const parsed = new URL(url);
    const code = parsed.searchParams.get("code");
    if (!code) return url;
    parsed.searchParams.delete("code");
    parsed.hash = `code=${encodeURIComponent(code)}`;
    return parsed.toString();
  } catch {
    return url;
  }
};

export const openLicensePortal = async (
  teamId: string | null | undefined = portalContext.teamId,
  userId: string | null | undefined = portalContext.userId,
): Promise<void> => {
  if (isInTeams()) {
    const url = toFragmentLink(await fetchPortalLink(teamId, userId));
    try {
      await app.openLink(url);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    return;
  }

  // Browser: open the portal itself during the click (so popup blockers allow it and the user
  // sees the real address at once); it shows "Signing you in…" until we send it the key.
  const newWindow = window.open(PORTAL_OPENING_URL, "_blank");
  const url = toFragmentLink(await fetchPortalLink(teamId, userId));
  if (newWindow && !newWindow.closed) {
    // Same page + #code= is a fragment navigation: the portal picks it up without reloading.
    // Without a key this is the plain portal URL, which loads the sign-in page.
    newWindow.location.href = url;
  } else if (!newWindow) {
    window.location.href = url;
  }
};

/**
 * For banner links whose URL may come from the API: license portal links (with or without
 * old query strings) go through the handoff; anything else opens as is.
 */
export const openSubscriptionLink = (url?: string | null): void => {
  if (isLicensePortalUrl(url)) {
    void openLicensePortal();
    return;
  }
  if (url) window.open(url, "_blank", "noopener,noreferrer");
};

/** href shown on portal links: never the old URL with a tenant id. */
export const safeSubscriptionHref = (url?: string | null): string =>
  isLicensePortalUrl(url) ? LICENSE_PORTAL_URL : url || "";
