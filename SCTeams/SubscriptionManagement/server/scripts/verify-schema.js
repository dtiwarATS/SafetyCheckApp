// Read-only schema / data check (tenant model). Run with DB_* set in .env or the environment:
//   npm run verify-schema -- <tenantId>
// It only issues SELECT statements.
const { sql, getPool, getMissingEnv } = require("../db");
const { TENANT_TEAMS_SQL } = require("../licenseService");

const TABLES = [
  "Tenant",
  "TenantSubscription",
  "TenantSubscriptionEvent",
  "TenantUser",
  "TenantAdmin",
  "Team",
  "TeamMember",
];

const main = async () => {
  const missing = getMissingEnv();
  if (missing.length) {
    console.error(`Set these first (in .env or the environment): ${missing.join(", ")}`);
    process.exit(1);
  }
  const tenantId = process.argv[2];
  const pool = await getPool();

  for (const table of TABLES) {
    const cols = await pool
      .request()
      .input("t", sql.NVarChar(128), table)
      .query(
        `SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = 'dbo' AND TABLE_NAME = @t ORDER BY ORDINAL_POSITION`
      );
    console.log(`\n== ${table} ==`);
    console.log(
      cols.recordset.length
        ? cols.recordset.map((c) => `${c.COLUMN_NAME} (${c.DATA_TYPE})`).join(", ")
        : "MISSING: run the tenant-v1 migration on this database first"
    );
  }

  if (!tenantId) {
    console.log("\nPass a tenantId to also check one tenant: npm run verify-schema -- <tenantId>");
    return;
  }
  const req = () => pool.request().input("tenantId", sql.NVarChar(64), tenantId);

  const tenant = await req().query("SELECT TenantId, Status, InstalledOn, UninstalledOn FROM dbo.Tenant WHERE TenantId = @tenantId");
  console.log("\nTenant:");
  console.table(tenant.recordset);

  const subs = await req().query(
    `SELECT TenantSubscriptionId, MarketplaceSubscriptionId, PurchaserEmail, UserLimit, SubscriptionType, Status,
            SubscriptionDate, ExpiryDate, TermUnit, LastAction, IsCurrent
     FROM dbo.TenantSubscription WHERE TenantId = @tenantId ORDER BY IsCurrent DESC, UpdatedOn DESC`
  );
  console.log(`\nSubscription rows for tenant: ${subs.recordset.length} (exactly one should be current)`);
  console.table(subs.recordset);

  const teams = await req().query(TENANT_TEAMS_SQL);
  console.log(`\nInstalled teams for tenant: ${teams.recordset.length}`);

  const users = await req().query(
    `SELECT COUNT(*) AS users, SUM(CASE WHEN HasLicense = 1 THEN 1 ELSE 0 END) AS licensed,
            (SELECT COUNT(*) FROM dbo.TenantAdmin WHERE TenantId = @tenantId) AS admins
     FROM dbo.TenantUser WHERE TenantId = @tenantId AND IsActive = 1`
  );
  console.log("Users / licensed / admins:", users.recordset[0]);

  const events = await req().query(
    `SELECT TOP 10 ReceivedOn, Action, OperationStatus, Quantity, Result, LEFT(Error, 120) AS Error
     FROM dbo.TenantSubscriptionEvent WHERE TenantId = @tenantId ORDER BY ReceivedOn DESC`
  );
  console.log("\nLast webhook operations:");
  console.table(events.recordset);
};

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Schema check failed:", err.message);
    process.exit(1);
  });
