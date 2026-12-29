// Cron jobs only process "active" teams/tenants:
//   - the installation is not uninstalled, and
//   - the subscription is not an expired trial (2) or paid (3) plan.
// Free (type 1) and teams with no linked subscription count as active.
// Same expiry rule the SOS reminder jobs use.
// Paid (type 3) stays valid until ExpiryDate + 3 days; trial (type 2) expires on ExpiryDate.
//
// Each helper returns an EXISTS(...) predicate for a WHERE clause; pass the
// fully-qualified column of the outer query (e.g. "mst.team_id").

const PAID_EXPIRY_GRACE_DAYS = 3;

// SQL expression for the date used in expiry/access checks. Display still uses stored ExpiryDate.
const effectiveExpirySql = (alias) =>
  `CASE WHEN ${alias}.SubscriptionType = 3 THEN DATEADD(DAY, ${PAID_EXPIRY_GRACE_DAYS}, ${alias}.ExpiryDate) ELSE ${alias}.ExpiryDate END`;

const ACTIVE_SUBSCRIPTION_SQL = `NOT (asd.SubscriptionType IN (2, 3)
             AND asd.ExpiryDate IS NOT NULL
             AND GETDATE() > ${effectiveExpirySql("asd")})`;

const activeTeamSql = (teamIdColumn) => `EXISTS (
    SELECT 1 FROM dbo.vw_LegacyInstallation aid
    LEFT JOIN dbo.vw_LegacySubscription asd ON asd.ID = aid.SubscriptionDetailsId
    WHERE aid.team_id = ${teamIdColumn}
      AND aid.uninstallation_date IS NULL
      AND ${ACTIVE_SUBSCRIPTION_SQL})`;

const activeTenantSql = (tenantIdColumn) => `EXISTS (
    SELECT 1 FROM dbo.vw_LegacyInstallation aid
    LEFT JOIN dbo.vw_LegacySubscription asd ON asd.ID = aid.SubscriptionDetailsId
    WHERE aid.user_tenant_id = ${tenantIdColumn}
      -- tenant model: active while the tenant is installed (a team or a personal install);
      -- a tenant whose teams were all removed but still has personal installs stays active
      AND aid.TenantStatus <> 'Uninstalled'
      AND ${ACTIVE_SUBSCRIPTION_SQL})`;

module.exports = {
  activeTeamSql,
  activeTenantSql,
  effectiveExpirySql,
  PAID_EXPIRY_GRACE_DAYS,
};
