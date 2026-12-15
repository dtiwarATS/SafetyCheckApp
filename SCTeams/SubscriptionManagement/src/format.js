export function fmtDate(v) {
  if (!v) return "—";
  // Dates from the server are plain YYYY-MM-DD; parse as UTC so they never shift a day.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00Z` : v);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function initials(name, email) {
  const src = (name || email || "?").trim();
  const parts = src.split(/[\s.@_-]+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "?";
}

/** "cancelled" once the subscription has been unsubscribed, "expired" once the term has ended. */
export function lifecycle(o) {
  if (o.status === "Expired") return "expired";
  if (o.status === "Unsubscribed") return "cancelled";
  return null;
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;

export const APP_NAME = "Safety Check";
export const APP_LOGO_URL = "https://safetycheck.in/img/logo.png";
export const ADD_USERS_HELP_URL = "https://support.microsoft.com/office/add-members-to-a-team-in-microsoft-teams-aff2249d-b456-4bc3-81e7-52327b6b38e9";

/** A friendly message for API errors. */
export function errorMessage(err) {
  return err?.body?.message || err?.message || "Something went wrong. Please try again.";
}
