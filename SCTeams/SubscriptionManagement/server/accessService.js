/**
 * Who may manage a tenant's subscription and licenses (tenant model):
 *  - a Safety Check admin of the tenant (dbo.TenantAdmin: installers = Owner, super users = Admin),
 *    while the tenant is still installed
 *  - the Marketplace purchaser (TenantSubscription.PurchaserAadObjectId, or PurchaserEmail as a fallback)
 */
const { sql, getPool } = require("./db");

const cleanId = (value, max) =>
  typeof value === "string" && value.trim() && value.trim().length <= max ? value.trim() : "";

// Object ids are GUIDs.
const OID_PATTERN = /^[0-9a-fA-F-]{36}$/;

// @tenantId / @oid: the user is an admin of an installed tenant.
const IS_TENANT_ADMIN = `
  EXISTS (
    SELECT 1
    FROM dbo.TenantAdmin A
    JOIN dbo.TenantUser U ON U.TenantUserId = A.TenantUserId
    JOIN dbo.Tenant T ON T.TenantId = A.TenantId
    WHERE A.TenantId = @tenantId AND U.AadObjectId = @oid AND T.Status <> 'Uninstalled'
  )
`;

/**
 * Tab handoff: the team must still have the bot installed and the user must be an admin
 * of the team's tenant. The tenant is looked up from the team in the DB, never taken from the caller.
 * Returns { tenantId, email, name } or null.
 */
const getTenantForTeamAdmin = async (teamId, oid) => {
  const team = cleanId(teamId, 500);
  const user = cleanId(oid, 100);
  if (!team || !OID_PATTERN.test(user)) return null;

  const pool = await getPool();
  const result = await pool
    .request()
    .input("teamId", sql.NVarChar(256), team)
    .input("oid", sql.NVarChar(100), user).query(`
      DECLARE @tenantId nvarchar(64) =
        (SELECT TenantId FROM dbo.Team WHERE TeamId = @teamId AND IsBotInstalled = 1);
      SELECT @tenantId AS tenantId, U.Email AS email, U.DisplayName AS name
      FROM dbo.TenantUser U
      WHERE @tenantId IS NOT NULL AND U.TenantId = @tenantId AND U.AadObjectId = @oid
        AND ${IS_TENANT_ADMIN}
    `);
  const row = result.recordset[0];
  if (!row) return null;
  return { tenantId: row.tenantId, email: row.email || "", name: row.name || "" };
};

/**
 * Microsoft sign-in and every license change / cancel: is this user an admin of the
 * (still installed) tenant, or the subscription's purchaser?
 */
const isTenantManager = async (tenantId, oid, email) => {
  const tid = cleanId(tenantId, 100);
  const user = cleanId(oid, 100);
  if (!tid || !OID_PATTERN.test(user)) return false;
  const mail = cleanId(email, 320).toLowerCase();

  const pool = await getPool();
  const result = await pool
    .request()
    .input("tenantId", sql.NVarChar(64), tid)
    .input("oid", sql.NVarChar(100), user)
    .input("email", sql.NVarChar(320), mail).query(`
      SELECT CASE
        WHEN ${IS_TENANT_ADMIN} THEN 1
        WHEN EXISTS (
          SELECT 1
          FROM dbo.TenantSubscription
          WHERE TenantId = @tenantId
            AND (
              PurchaserAadObjectId = @oid
              OR (@email <> '' AND LOWER(PurchaserEmail) = @email)
            )
        ) THEN 1
        ELSE 0
      END AS allowed
    `);
  return result.recordset[0]?.allowed === 1;
};

/**
 * Is this user the purchaser of the tenant's current subscription? Matched by the purchaser's
 * AAD object id, or by email as a fallback. The purchaser may not be in any team.
 */
const isPurchaser = async (tenantId, oid, email) => {
  const tid = cleanId(tenantId, 100);
  const user = cleanId(oid, 100);
  if (!tid || !OID_PATTERN.test(user)) return false;
  const mail = cleanId(email, 320).toLowerCase();

  const pool = await getPool();
  const result = await pool
    .request()
    .input("tenantId", sql.NVarChar(64), tid)
    .input("oid", sql.NVarChar(100), user)
    .input("email", sql.NVarChar(320), mail).query(`
      SELECT CASE WHEN EXISTS (
        SELECT 1
        FROM dbo.TenantSubscription
        WHERE TenantId = @tenantId AND IsCurrent = 1
          AND (
            PurchaserAadObjectId = @oid
            OR (@email <> '' AND LOWER(PurchaserEmail) = @email)
          )
      ) THEN 1 ELSE 0 END AS purchaser
    `);
  return result.recordset[0]?.purchaser === 1;
};

module.exports = { getTenantForTeamAdmin, isTenantManager, isPurchaser };
