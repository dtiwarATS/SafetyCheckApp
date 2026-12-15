/**
 * Seat rebalance for a tenant's current subscription (tenant model, decision D6).
 * Same rule as the API's accessRepo.rebalanceSeats:
 *  - under the limit: grant to unlicensed active users, admins first, then the oldest users (first come)
 *  - over the limit : revoke the most recently assigned first; admins and the purchaser are never revoked
 * `executor` is a pool or a transaction. Returns { granted, revoked }.
 */
const { sql } = require("./db");

const REBALANCE_SQL = `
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
        AND ISNULL(u.AadObjectId, '') <> ISNULL(@purchaser, '~')
      ORDER BY u.LicenseAssignedOn DESC, u.TenantUserId DESC)
    UPDATE u SET HasLicense = 0, LicenseAssignedOn = NULL, UpdatedOn = SYSUTCDATETIME()
    FROM dbo.TenantUser u JOIN c ON c.TenantUserId = u.TenantUserId;
    SET @revoked = @@ROWCOUNT;
  END
END
SELECT @granted AS granted, @revoked AS revoked;`;

const rebalanceSeats = async (executor, tenantId) => {
  const result = await executor
    .request()
    .input("tenantId", sql.NVarChar(64), tenantId)
    .query(`SET XACT_ABORT ON; BEGIN TRAN; ${REBALANCE_SQL} COMMIT;`);
  const row = result.recordset?.[0] || {};
  return { granted: row.granted || 0, revoked: row.revoked || 0 };
};

module.exports = { rebalanceSeats };
