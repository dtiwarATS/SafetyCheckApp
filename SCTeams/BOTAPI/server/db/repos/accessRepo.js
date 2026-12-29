// Tenant admins (D5) and seat rebalancing (D6 / Q1).
const { sql, q, one, json } = require("./sql");

const T = (tenantId) => ({ tenantId: { type: sql.NVarChar(64), value: tenantId } });

const isAdmin = async (tenantId, aad) =>
  !!(await one(
    `SELECT 1 AS ok FROM dbo.TenantAdmin a JOIN dbo.TenantUser u ON u.TenantUserId = a.TenantUserId
     WHERE a.TenantId = @tenantId AND u.AadObjectId = @aad`,
    { ...T(tenantId), aad: { type: sql.NVarChar(64), value: aad } },
  ));

/** Admin aad ids (legacy super_users list). */
const listAdminAads = async (tenantId) =>
  (await q(
    `SELECT u.AadObjectId, a.Role FROM dbo.TenantAdmin a JOIN dbo.TenantUser u ON u.TenantUserId = a.TenantUserId
     WHERE a.TenantId = @tenantId`, T(tenantId))).map((r) => r.AadObjectId);

/** Adds the installer as Owner (no-op if already admin). */
const addOwner = (tenantId, tenantUserId, by = null) =>
  q(
    `IF NOT EXISTS (SELECT 1 FROM dbo.TenantAdmin WHERE TenantId = @tenantId AND TenantUserId = @uid)
       INSERT dbo.TenantAdmin (TenantId, TenantUserId, Role, AddedBy) VALUES (@tenantId, @uid, 'Owner', @by);`,
    { ...T(tenantId), uid: { type: sql.Int, value: tenantUserId }, by: { type: sql.NVarChar(64), value: by } },
    "accessRepo.addOwner",
  );

/**
 * Replace the admin list from a legacy super_users CSV/array of aad ids.
 * Owners (installers) can be removed too, with two safeguards:
 *  - the person saving (`by`: aad id or bot user id) stays an admin if they are one now;
 *  - the tenant is never left without an admin: if no listed user is found, nothing changes.
 * Listed users who are already Owner/Admin keep their role; new ones are added as Admin.
 * Unknown aad ids are ignored. Returns true when the list was applied.
 */
const setAdmins = async (tenantId, aadIds, by = null) => {
  const ids = (Array.isArray(aadIds) ? aadIds : String(aadIds || "").split(","))
    .map((s) => String(s).trim()).filter(Boolean);
  const r = await one(
    `
SET XACT_ABORT ON;
BEGIN TRAN;
DECLARE @keep TABLE (TenantUserId int PRIMARY KEY);
INSERT @keep (TenantUserId)
SELECT DISTINCT u.TenantUserId FROM dbo.TenantUser u
WHERE u.TenantId = @tenantId AND u.AadObjectId IN (SELECT value FROM OPENJSON(@ids));
-- safeguard 1: the saver can not remove themselves
INSERT @keep (TenantUserId)
SELECT DISTINCT a.TenantUserId FROM dbo.TenantAdmin a WITH (UPDLOCK)
JOIN dbo.TenantUser u ON u.TenantUserId = a.TenantUserId
WHERE a.TenantId = @tenantId AND @by IS NOT NULL AND (u.AadObjectId = @by OR u.BotUserId = @by)
  AND NOT EXISTS (SELECT 1 FROM @keep k WHERE k.TenantUserId = a.TenantUserId);
DECLARE @applied bit = 0, @before nvarchar(max), @after nvarchar(max);
-- safeguard 2: at least one admin remains
IF EXISTS (SELECT 1 FROM @keep)
BEGIN
  SELECT @before = STRING_AGG(CAST(u.AadObjectId AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY u.AadObjectId)
  FROM dbo.TenantAdmin a JOIN dbo.TenantUser u ON u.TenantUserId = a.TenantUserId WHERE a.TenantId = @tenantId;
  DELETE a FROM dbo.TenantAdmin a
  WHERE a.TenantId = @tenantId AND a.TenantUserId NOT IN (SELECT TenantUserId FROM @keep);
  INSERT dbo.TenantAdmin (TenantId, TenantUserId, Role, AddedBy)
  SELECT @tenantId, k.TenantUserId, 'Admin', @by FROM @keep k
  WHERE NOT EXISTS (SELECT 1 FROM dbo.TenantAdmin a WHERE a.TenantId = @tenantId AND a.TenantUserId = k.TenantUserId);
  SET @applied = 1;
  SELECT @after = STRING_AGG(CAST(u.AadObjectId AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY u.AadObjectId)
  FROM dbo.TenantAdmin a JOIN dbo.TenantUser u ON u.TenantUserId = a.TenantUserId WHERE a.TenantId = @tenantId;
  -- audit trail (Settings > Audit trail): TenantAdmin has no audit trigger
  IF ISNULL(@before, N'') <> ISNULL(@after, N'')
    INSERT dbo.AUDIT_TRAIL (UPDATED_IN, ENTITY_ID, ACTION, TEAM_ID, TenantId, FIELD_NAME, [FROM], [TO], UPDATED_BY, UPDATED_DATETIME)
    VALUES ('TenantSetting', @tenantId, 'UPDATE', @tenantId, @tenantId, 'super_users', @before, @after, @by, SYSDATETIME());
END
COMMIT;
SELECT @applied AS applied;`,
    { ...T(tenantId), ids: json(ids), by: { type: sql.NVarChar(256), value: by } },
    "accessRepo.setAdmins",
  );
  return !!r?.applied;
};

/**
 * Seat rebalance for the tenant's current subscription.
 *  - under the limit: grant to unlicensed active users, admins first, then oldest users (first-come)
 *  - over the limit : revoke last-assigned first; admins and the purchaser are never revoked
 * UserLimit NULL = no automatic change (legacy behaviour). Returns { granted, revoked }.
 */
const rebalanceSeats = async (tenantId) => {
  const r = await one(
    `
SET XACT_ABORT ON;
BEGIN TRAN;
DECLARE @limit int, @purchaser nvarchar(256), @used int, @granted int = 0, @revoked int = 0;
SELECT @limit = UserLimit, @purchaser = PurchaserAadObjectId
FROM dbo.TenantSubscription WITH (UPDLOCK) WHERE TenantId = @tenantId AND IsCurrent = 1;
IF @limit IS NOT NULL
BEGIN
  SELECT @used = COUNT(*) FROM dbo.TenantUser WITH (UPDLOCK) WHERE TenantId = @tenantId AND HasLicense = 1;
  IF @used < @limit
  BEGIN
    ;WITH c AS (
      SELECT TOP (@limit - @used) u.TenantUserId FROM dbo.TenantUser u
      LEFT JOIN dbo.TenantAdmin a ON a.TenantUserId = u.TenantUserId
      WHERE u.TenantId = @tenantId AND u.IsActive = 1 AND u.HasLicense = 0
      ORDER BY CASE WHEN a.TenantUserId IS NULL THEN 1 ELSE 0 END, u.CreatedOn, u.TenantUserId)
    UPDATE u SET HasLicense = 1, LicenseAssignedOn = SYSUTCDATETIME(), UpdatedOn = SYSUTCDATETIME()
    FROM dbo.TenantUser u JOIN c ON c.TenantUserId = u.TenantUserId;
    SET @granted = @@ROWCOUNT;
  END
  ELSE IF @used > @limit
  BEGIN
    ;WITH c AS (
      SELECT TOP (@used - @limit) u.TenantUserId FROM dbo.TenantUser u
      WHERE u.TenantId = @tenantId AND u.HasLicense = 1
        AND NOT EXISTS (SELECT 1 FROM dbo.TenantAdmin a WHERE a.TenantUserId = u.TenantUserId)
        AND ISNULL(u.AadObjectId,'') <> ISNULL(@purchaser,'~')
      ORDER BY u.LicenseAssignedOn DESC, u.TenantUserId DESC)
    UPDATE u SET HasLicense = 0, LicenseAssignedOn = NULL, UpdatedOn = SYSUTCDATETIME()
    FROM dbo.TenantUser u JOIN c ON c.TenantUserId = u.TenantUserId;
    SET @revoked = @@ROWCOUNT;
  END
END
COMMIT;
SELECT @granted AS granted, @revoked AS revoked;`,
    T(tenantId),
    "accessRepo.rebalanceSeats",
  );
  return { granted: r?.granted || 0, revoked: r?.revoked || 0 };
};

module.exports = { isAdmin, listAdminAads, addOwner, setAdmins, rebalanceSeats };
