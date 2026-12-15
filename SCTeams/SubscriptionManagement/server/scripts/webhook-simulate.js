// Posts a dummy marketplace webhook event to a locally running server (started with
// WEBHOOK_TEST_MODE=true) and shows what changed in dbo.TenantSubscription (tenant model).
// Only works against a database whose name matches WEBHOOK_TEST_DB_PATTERN.
//
//   npm run test-webhook -- <name|file> [--url http://localhost:3001]
//   npm run test-webhook -- --restore        put the rows back exactly as they were
//   npm run test-webhook -- renew --seed     put the test subscription id on the tenant's current row
//                                            (the tenant must have installed Safety Check)
//   npm run test-webhook -- --cleanup        same as --restore
//
// The first time a file is posted for a subscription, the tenant's subscription row(s) and its
// licensed users are saved to server/test-data/.snapshots/<subscriptionId>.json, so --restore can
// undo every test, including the seat changes made by ChangeQuantity / Renew / Unsubscribe.
const fs = require("fs");
const path = require("path");
const { sql, getPool, getMissingEnv } = require("../db");
const { getWebhookTestMode } = require("../config");

const DATA_DIR = path.join(__dirname, "..", "test-data", "webhook");
const SNAPSHOT_DIR = path.join(__dirname, "..", "test-data", ".snapshots");
// Columns the webhook can change, with the SQL type used to put them back.
const COLUMNS = [
  ["MarketplaceSubscriptionId", sql.NVarChar(256)],
  ["UserLimit", sql.Int],
  ["LastAction", sql.NVarChar(128)],
  ["Status", sql.VarChar(20)],
  ["SubscriptionType", sql.Int],
  ["PreviousSubscriptionType", sql.Int],
  ["SubscriptionDate", sql.Date],
  ["ExpiryDate", sql.Date],
  ["TermUnit", sql.NVarChar(20)],
  ["Notified7Day", sql.Bit],
  ["Notified5Day", sql.Bit],
  ["Notified3Day", sql.Bit],
  ["NotifiedAfterExpiry", sql.Bit],
  ["SubJson", sql.NVarChar(sql.MAX)],
];
const DISPLAY = ["ID", "UserEmailId", "SubscriptionId", "UserLimit", "LastAction", "Status", "SubscriptionType", "SubscriptionDate", "ExpiryDate", "TermUnit"];

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const parseArgs = (argv) => {
  const args = { file: null, seed: false, cleanup: false, restore: false, url: "http://localhost:3001" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--seed") args.seed = true;
    else if (arg === "--cleanup") args.cleanup = true;
    else if (arg === "--restore") args.restore = true;
    else if (arg === "--url") args.url = argv[++i];
    else if (!arg.startsWith("--")) args.file = arg;
  }
  return args;
};

const resolveFile = (name) =>
  [name, path.join(DATA_DIR, name), path.join(DATA_DIR, `${name}.json`)].find(
    (p) => fs.existsSync(p) && fs.statSync(p).isFile()
  );

const identify = (payload) => {
  const event = payload.data && !payload.subscriptionId ? payload.data : payload;
  const subscription = event.subscription || {};
  return {
    subscriptionId: event.subscriptionId,
    tenantId: subscription.beneficiary?.tenantId || subscription.purchaser?.tenantId,
  };
};

const fmt = (value) =>
  value instanceof Date ? value.toISOString().slice(0, 10) : value === undefined ? null : value;

// Rows the webhook can touch (same SubscriptionId) plus the tenant's other rows for context.
const readRows = async (pool, subscriptionId, tenantId) => {
  const result = await pool
    .request()
    .input("subscriptionId", sql.NVarChar(256), subscriptionId)
    .input("tenantId", sql.NVarChar(64), tenantId || "")
    .query(
      `SELECT TenantSubscriptionId AS ID, PurchaserEmail AS UserEmailId, MarketplaceSubscriptionId AS SubscriptionId,
              TenantId, ${COLUMNS.map(([c]) => c).join(", ")},
              (SELECT COUNT(*) FROM dbo.TenantUser u WHERE u.TenantId = s.TenantId AND u.HasLicense = 1) AS LicensedUsers
       FROM dbo.TenantSubscription s
       WHERE MarketplaceSubscriptionId = @subscriptionId OR TenantId = @tenantId
       ORDER BY ID`
    );
  return result.recordset;
};

const printRows = (label, rows, subscriptionId) => {
  const matching = rows.filter((r) => r.SubscriptionId === subscriptionId);
  console.log(
    `\n${label}: ${matching.length} row(s) with this SubscriptionId` +
      ` (the tenant has ${rows.length - matching.length} other row(s) the webhook does not touch)`
  );
  console.table(matching.map((r) => Object.fromEntries(DISPLAY.map((c) => [c, fmt(r[c])]))));
};

const printChanges = (before, after) => {
  const beforeById = new Map(before.map((r) => [r.ID, r]));
  let changedRows = 0;
  for (const row of after) {
    const old = beforeById.get(row.ID);
    if (!old) continue;
    const changes = COLUMNS.map(([c]) => c)
      .filter((c) => c !== "SubJson" && String(fmt(old[c])) !== String(fmt(row[c])))
      .map((c) => `${c}: ${fmt(old[c])} -> ${fmt(row[c])}`);
    if (String(old.SubJson) !== String(row.SubJson)) changes.push("SubJson: updated");
    if (old.LicensedUsers !== row.LicensedUsers) changes.push(`licensed users: ${old.LicensedUsers} -> ${row.LicensedUsers}`);
    if (changes.length) {
      changedRows++;
      console.log(`  ID ${row.ID} (${row.UserEmailId}): ${changes.join(", ")}`);
    }
  }
  console.log(changedRows ? `\n${changedRows} row(s) changed.` : "\nNo row changed.");
};

const snapshotPath = (subscriptionId) => path.join(SNAPSHOT_DIR, `${subscriptionId}.json`);

const saveSnapshotOnce = async (pool, subscriptionId, rows) => {
  const file = snapshotPath(subscriptionId);
  if (fs.existsSync(file)) return;
  const tenantIds = [...new Set(rows.map((r) => r.TenantId))];
  const licensed = {};
  for (const tenantId of tenantIds) {
    const r = await pool.request().input("tenantId", sql.NVarChar(64), tenantId)
      .query("SELECT TenantUserId FROM dbo.TenantUser WHERE TenantId = @tenantId AND HasLicense = 1");
    licensed[tenantId] = r.recordset.map((x) => x.TenantUserId);
  }
  fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    rows: rows.map((r) => ({ ID: r.ID, ...Object.fromEntries(COLUMNS.map(([c]) => [c, fmt(r[c])])) })),
    licensed,
  }, null, 2));
  console.log(`Saved a snapshot of the original rows to ${path.relative(process.cwd(), file)}`);
};

const restore = async (pool, subscriptionId) => {
  const file = snapshotPath(subscriptionId);
  if (!fs.existsSync(file)) fail(`No snapshot for ${subscriptionId}; nothing to restore.`);
  const snap = JSON.parse(fs.readFileSync(file, "utf8"));
  const rows = Array.isArray(snap) ? snap : snap.rows;
  for (const row of rows) {
    const request = pool.request().input("id", sql.Int, row.ID);
    for (const [column, type] of COLUMNS) request.input(column, type, row[column] ?? null);
    await request.query(
      `UPDATE dbo.TenantSubscription SET ${COLUMNS.map(([c]) => `${c} = @${c}`).join(", ")} WHERE TenantSubscriptionId = @id`
    );
  }
  for (const [tenantId, ids] of Object.entries(snap.licensed || {})) {
    await pool.request().input("tenantId", sql.NVarChar(64), tenantId).input("ids", sql.NVarChar(sql.MAX), JSON.stringify(ids))
      .query(`UPDATE dbo.TenantUser
              SET HasLicense = CASE WHEN TenantUserId IN (SELECT CAST(value AS int) FROM OPENJSON(@ids)) THEN 1 ELSE 0 END
              WHERE TenantId = @tenantId`);
  }
  fs.unlinkSync(file);
  console.log(`Restored ${rows.length} subscription row(s) and the licensed users to their original values.`);
};

// Tenant model: one current subscription per tenant, so --seed turns the tenant's current row into
// a paid test subscription (after the snapshot was saved, so --restore undoes it).
const seedRow = async (pool, subscriptionId, tenantId) => {
  const existing = await pool
    .request()
    .input("subscriptionId", sql.NVarChar(256), subscriptionId)
    .query("SELECT COUNT(*) AS n FROM dbo.TenantSubscription WHERE MarketplaceSubscriptionId = @subscriptionId");
  if (existing.recordset[0].n > 0) {
    console.log("A row with this subscription id already exists; not seeding.");
    return;
  }
  const result = await pool
    .request()
    .input("subscriptionId", sql.NVarChar(256), subscriptionId)
    .input("tenantId", sql.NVarChar(64), tenantId).query(`
      UPDATE dbo.TenantSubscription
      SET MarketplaceSubscriptionId = @subscriptionId, LastAction = 'Subscribed', Status = 'Active',
          SubscriptionType = 3, UserLimit = 20, TermUnit = 'P1Y', SubscriptionDate = '2026-01-01', ExpiryDate = '2026-12-31'
      WHERE TenantId = @tenantId AND IsCurrent = 1
    `);
  if (!result.rowsAffected[0]) fail(`Tenant ${tenantId} has no subscription row: install Safety Check in that tenant first.`);
  console.log("Seeded: the tenant's current row is now a paid test subscription (UserLimit 20).");
};

const main = async () => {
  const args = parseArgs(process.argv.slice(2));
  const missing = getMissingEnv();
  if (missing.length) fail(`Set these first (in .env or the environment): ${missing.join(", ")}`);

  const testMode = getWebhookTestMode();
  if (!testMode.dbAllowed) {
    fail(
      `Refusing to run: DB_NAME "${process.env.DB_NAME}" does not match WEBHOOK_TEST_DB_PATTERN ` +
        `(${testMode.patterns.join(", ")}). This script only works against a non-production database.`
    );
  }
  const pool = await getPool();

  const file = args.file ? resolveFile(args.file) : null;
  if (args.file && !file) {
    fail(`Test file not found: ${args.file}. Available: ${fs.readdirSync(DATA_DIR).filter((f) => f.endsWith(".json")).join(", ")}`);
  }

  // --restore on its own: use the subscription id from a given file, or the only snapshot.
  if (args.restore || args.cleanup) {
    let subscriptionId = file && identify(JSON.parse(fs.readFileSync(file, "utf8"))).subscriptionId;
    if (!subscriptionId) {
      const snaps = fs.existsSync(SNAPSHOT_DIR) ? fs.readdirSync(SNAPSHOT_DIR).filter((f) => f.endsWith(".json")) : [];
      if (snaps.length !== 1) fail("Pass a test file name so I know which subscription to restore.");
      subscriptionId = snaps[0].replace(/\.json$/, "");
    }
    return restore(pool, subscriptionId);
  }

  if (!file) fail("Usage: npm run test-webhook -- <name|file> | --restore | --cleanup");

  const body = fs.readFileSync(file, "utf8");
  const { subscriptionId, tenantId } = identify(JSON.parse(body));
  if (!subscriptionId) fail("The test file has no subscriptionId.");
  console.log(`Event: ${path.basename(file)}   subscription ${subscriptionId}   tenant ${tenantId}`);
  console.log(`Database: ${process.env.DB_NAME}`);

  try {
    const health = await (await fetch(`${args.url}/health`)).json();
    if (!health.webhookTestMode) {
      fail("The server is not in webhook test mode, so it would try to verify with Microsoft. Restart it with WEBHOOK_TEST_MODE=true and a matching WEBHOOK_TEST_DB_PATTERN.");
    }
  } catch (err) {
    fail(`Could not reach the server at ${args.url}. Start it with: npm run start:server`);
  }

  let before = await readRows(pool, subscriptionId, tenantId);
  await saveSnapshotOnce(pool, subscriptionId, before);
  if (args.seed) {
    await seedRow(pool, subscriptionId, tenantId);
    before = await readRows(pool, subscriptionId, tenantId);
  }
  if (!before.some((r) => r.SubscriptionId === subscriptionId)) {
    console.warn("\nNo row has this subscription id, so the webhook will update 0 rows. Use --seed to put it on the tenant.");
  }
  printRows("Before", before, subscriptionId);

  const response = await fetch(`${args.url}/managesafetybotsubscriptionwebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
  console.log(`\nPOST ${path.basename(file)} -> HTTP ${response.status}  ${await response.text()}`);

  const after = await readRows(pool, subscriptionId, tenantId);
  printRows("After", after, subscriptionId);
  printChanges(before, after);
  console.log(`\nUndo with: npm run test-webhook -- ${path.basename(file, ".json")} --restore`);
};

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Simulation failed:", err.message);
    process.exit(1);
  });
