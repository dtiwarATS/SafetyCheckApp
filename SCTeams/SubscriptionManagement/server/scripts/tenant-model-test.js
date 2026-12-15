// Tenant-model test for the portal services (access, licenses, activation, every webhook action,
// cancel) against a MIGRATED Safety Check database (tenant-v1). Everything runs in ONE transaction
// that is always rolled back; Microsoft calls and e-mails are stubbed.
//
//   node server/scripts/tenant-model-test.js <path-to-.env-with-a-dev-database>
//
// The .env needs DB_SERVER/DB_NAME/DB_USER/DB_PASSWORD (or the API's SERVER/DB_USER/DB_PASS).
// Refuses any database whose name does not contain "development" or "staging".
const path = require("path");
const envFile = process.argv[2];
if (!envFile) {
  console.error("Usage: node server/scripts/tenant-model-test.js <path-to-.env>");
  process.exit(1);
}
require("dotenv").config({ path: path.resolve(envFile), override: true });
process.env.DB_SERVER = process.env.DB_SERVER || process.env.SERVER;
process.env.DB_PASSWORD = process.env.DB_PASSWORD || process.env.DB_PASS;
if (!/development|staging/i.test(process.env.DB_NAME || "")) {
  console.error(`Refusing: DB_NAME "${process.env.DB_NAME}" is not a development/staging database.`);
  process.exit(2);
}
const sql = require("mssql");
const srv = path.join(__dirname, "..");
const stub = (file, exports) => {
  const f = require.resolve(path.join(srv, file));
  require.cache[f] = { id: f, filename: f, loaded: true, exports };
};

(async () => {
  const pool = await sql.connect({
    server: process.env.DB_SERVER, database: process.env.DB_NAME, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    port: 1433, requestTimeout: 300000, options: { encrypt: true, trustServerCertificate: true }, pool: { max: 1, min: 1 },
  });
  console.log("DB:", (await pool.request().query("SELECT DB_NAME() d")).recordset[0].d);
  if (!(await pool.request().query("SELECT OBJECT_ID('dbo.TenantSubscriptionEvent') v")).recordset[0].v) {
    console.log("ABORT: run the tenant-v1 migration on this database first");
    return pool.close();
  }
  const t = new sql.Transaction(pool);
  await t.begin();
  let chain = Promise.resolve();
  const run = (fn) => (chain = chain.then(fn, fn));
  class FakeRequest {
    constructor() { this.inputs = []; }
    input(k, a, b) { this.inputs.push([k, a, b]); return this; }
    query(q) {
      return run(() => {
        const r = new sql.Request(t);
        for (const [k, a, b] of this.inputs) (b === undefined ? r.input(k, a) : r.input(k, a, b));
        return r.query(q);
      });
    }
  }
  const fakePool = { request: () => new FakeRequest() };
  class FakeTransaction {
    constructor() {}
    async begin() {}
    async commit() {}
    async rollback() {}
    request() { return new FakeRequest(); }
  }
  const sqlProxy = new Proxy(sql, { get: (o, k) => (k === "Transaction" ? FakeTransaction : o[k]) });
  stub("db.js", { sql: sqlProxy, getPool: async () => fakePool, getMissingEnv: () => [] });
  const calls = [];
  class MarketplaceError extends Error {}
  let operation = null;
  stub("marketplace.js", {
    MarketplaceError,
    getOperation: async () => operation,
    updateOperation: async (s, o, st) => calls.push(`ack:${st}`),
    getSubscription: async () => operation?.subscription,
    cancel: async (s) => calls.push(`cancel:${s}`),
    resolve: async () => ({ expired: false, resolved: { id: "SUB-T", planId: "premium", quantity: 3, subscription: {} } }),
    activate: async () => calls.push("activate"),
  });
  stub("notify.js", { notifyNewSubscription: async () => {}, notifyWebhook: () => {} });

  const ok = (c, m) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
  const Q = async (s) => (await run(() => new sql.Request(t).query(s))).recordset;
  const one = async (s) => (await Q(s))[0];

  try {
    const access = require(path.join(srv, "accessService.js"));
    const lic = require(path.join(srv, "licenseService.js"));
    const subs = require(path.join(srv, "subscriptionService.js"));
    const hook = require(path.join(srv, "webhookService.js"));

    // ---- a tenant with 4 users (u1 owner), one installed team, free plan
    const TID = "00000000-test-0000-0000-0000000000dd", TEAM = "19:portal-a@thread.tacv2";
    const aad = (n) => `0000000${n}-aaaa-bbbb-cccc-00000000000${n}`;
    await Q(`
      INSERT dbo.Tenant (TenantId, Status, InstalledOn, InstalledByAadObjectId) VALUES ('${TID}', 'Active', SYSUTCDATETIME(), '${aad(1)}');
      INSERT dbo.TenantSetting (TenantId) VALUES ('${TID}'); INSERT dbo.TenantUsage (TenantId) VALUES ('${TID}');
      INSERT dbo.TenantSubscription (TenantId, SubscriptionType, Status, UserLimit, IsCurrent, PurchaserEmail, PurchaserAadObjectId)
        VALUES ('${TID}', 1, 'Active', 10, 1, 'u1@x.com', '${aad(1)}');
      INSERT dbo.TenantUser (TenantId, AadObjectId, BotUserId, DisplayName, Email, HasLicense, CreatedOn) VALUES
        ('${TID}', '${aad(1)}', '29:p1', 'P One', 'u1@x.com', 1, '2026-01-01'),
        ('${TID}', '${aad(2)}', '29:p2', 'P Two', 'u2@x.com', 1, '2026-01-02'),
        ('${TID}', '${aad(3)}', '29:p3', 'P Three', 'u3@x.com', 0, '2026-01-03'),
        ('${TID}', '${aad(4)}', NULL, 'P Four', 'u4@x.com', 0, '2026-01-04');
      INSERT dbo.Team (TeamId, TenantId, Name, IsBotInstalled) VALUES ('${TEAM}', '${TID}', 'Portal A', 1);
      INSERT dbo.TeamMember (TeamId, TenantUserId) SELECT '${TEAM}', TenantUserId FROM dbo.TenantUser WHERE TenantId = '${TID}' AND BotUserId IS NOT NULL;
      INSERT dbo.TenantAdmin (TenantId, TenantUserId, Role) SELECT '${TID}', TenantUserId, 'Owner' FROM dbo.TenantUser WHERE TenantId = '${TID}' AND AadObjectId = '${aad(1)}';
    `);

    // ---- access
    const h = await access.getTenantForTeamAdmin(TEAM, aad(1));
    ok(h && h.tenantId === TID && h.email === "u1@x.com", "handoff: tenant admin of the team's tenant");
    ok((await access.getTenantForTeamAdmin(TEAM, aad(2))) === null, "handoff: non-admin refused");
    ok((await access.isTenantManager(TID, aad(1), "")) === true, "manager: admin");
    ok((await access.isTenantManager(TID, aad(3), "")) === false, "manager: plain user refused");
    ok((await access.isTenantManager(TID, aad(9), "U1@X.com")) === true, "manager: purchaser by e-mail");

    // ---- activation (landing page)
    const subscription = {
      id: "SUB-T", quantity: 3, saasSubscriptionStatus: "Subscribed",
      beneficiary: { tenantId: TID }, purchaser: { emailId: "u1@x.com" },
      term: { startDate: "2026-01-01", endDate: "2026-12-31", termUnit: "P1Y" },
    };
    operation = { subscription };
    const act = await subs.activateFromMarketplaceToken("token");
    let s = await one(`SELECT * FROM dbo.TenantSubscription WHERE TenantId = '${TID}' AND IsCurrent = 1`);
    ok(act.status === "activated" && act.subscriptionSaved && s.SubscriptionType === 3 && s.UserLimit === 3 &&
      s.MarketplaceSubscriptionId === "SUB-T" && s.Status === "Active" && s.PreviousSubscriptionType === 1, "activate: current row becomes paid");

    // ---- license page
    let data = await lic.getTenantLicenseData(TID);
    ok(data.status === "Active" && data.teamCount === 1 && data.teamMemberCount === 4 && data.usedLicense === 2 &&
      data.totalLicensePurchased === 3 && data.userInfo.find((u) => u.aadObjectId === aad(1)).isAdmin, "license data (users once per tenant)");
    ok(data.userInfo.find((u) => u.aadObjectId === aad(4)).teamCount === 0, "user without a team is listed");
    data = await lic.updateTenantLicenses(TID, [{ aadObjectId: aad(3), hasLicense: true }]);
    ok(data.usedLicense === 3, "assign a seat");
    let err = null;
    try { await lic.updateTenantLicenses(TID, [{ aadObjectId: aad(4), hasLicense: true }]); } catch (e) { err = e; }
    ok(err && err.status === 409, "over the limit refused");
    err = null;
    try { await lic.updateTenantLicenses(TID, [{ aadObjectId: aad(1), hasLicense: false }]); } catch (e) { err = e; }
    ok(err && err.status === 400, "admin keeps the seat");

    // ---- webhook (real mode with stubbed Microsoft calls)
    process.env.WEBHOOK_TEST_MODE = "false";
    const post = (action, extra = {}) => {
      const body = { id: `op-${action}-${Math.random()}`, subscriptionId: "SUB-T", action, status: "InProgress", subscription, ...extra };
      operation = { ...body };
      return hook.handleWebhook(body).then((r) => ({ r, body }));
    };
    const cur = () => one(`SELECT * FROM dbo.TenantSubscription WHERE TenantId = '${TID}' AND IsCurrent = 1`);
    const licensed = async () => (await one(`SELECT COUNT(*) n FROM dbo.TenantUser WHERE TenantId = '${TID}' AND HasLicense = 1`)).n;

    calls.length = 0;
    let { r, body } = await post("ChangeQuantity", { quantity: 2 });
    ok(r.status === "ok" && (await cur()).UserLimit === 2 && (await licensed()) === 2 && calls.includes("ack:Success"),
      "ChangeQuantity 2: limit, seats trimmed, acknowledged");
    const admin1 = await one(`SELECT HasLicense h FROM dbo.TenantUser WHERE TenantId = '${TID}' AND AadObjectId = '${aad(1)}'`);
    ok(admin1.h === true, "trim keeps the admin's seat");
    calls.length = 0;
    operation = { ...body };
    const dup = await hook.handleWebhook(body);
    ok(dup.duplicate === true && calls.includes("ack:Success"), "retried operation is not applied twice (only re-acked)");
    ({ r } = await post("ChangeQuantity", { quantity: 4 }));
    ok((await cur()).UserLimit === 4 && (await licensed()) === 4, "ChangeQuantity 4: seats handed out first come");

    await post("Suspend", { status: "Succeeded" });
    ok((await cur()).Status === "Suspended" && (await lic.getTenantLicenseData(TID)).status === "Suspended", "Suspend");
    err = null;
    try { await lic.updateTenantLicenses(TID, [{ aadObjectId: aad(3), hasLicense: false }]); } catch (e) { err = e; }
    ok(err && err.status === 409, "no license changes while suspended");
    await post("Reinstate", { status: "Succeeded" });
    ok((await cur()).Status === "Active", "Reinstate");

    await Q(`UPDATE dbo.TenantSubscription SET Notified3Day = 1, NotifiedAfterExpiry = 1 WHERE TenantId = '${TID}' AND IsCurrent = 1`);
    const renewed = { ...subscription, quantity: 5, term: { startDate: "2027-01-01", endDate: "2027-12-31", termUnit: "P1Y" } };
    await post("Renew", { status: "Succeeded", subscription: renewed });
    s = await cur();
    ok(s.UserLimit === 5 && String(s.ExpiryDate.toISOString()).startsWith("2027-12-31") && !s.Notified3Day && !s.NotifiedAfterExpiry,
      "Renew: term, quantity, reminders reset");

    ({ r } = await post("ChangePlan", { planId: "premium" }));
    ok(r.status === "ok", "ChangePlan acknowledged");
    ({ r } = await post("Reinstall", { status: "Succeeded" }));
    ok(r.status === "ignored", "unknown action ignored");

    // ---- cancel (portal button) then the Unsubscribe webhook
    calls.length = 0;
    const c = await subs.cancelTenantSubscription(TID);
    ok(c.status === "unsubscribed" && calls.includes("cancel:SUB-T"), "cancel calls Microsoft");
    await post("Unsubscribe", { status: "Succeeded" });
    s = await cur();
    ok(s.SubscriptionType === 1 && s.UserLimit === 10 && s.Status === "Unsubscribed" && s.PreviousSubscriptionType === 3, "Unsubscribe: back to free");
    ok((await lic.getTenantLicenseData(TID)).status === "Unsubscribed", "portal shows Unsubscribed");

    const ev = await Q(`SELECT Action, Result FROM dbo.TenantSubscriptionEvent WHERE MarketplaceSubscriptionId = 'SUB-T' ORDER BY Id`);
    ok(ev.length === 8 && ev.filter((e) => e.Result === "ok").length === 7 && ev.some((e) => e.Result === "ignored"),
      `operation log: ${ev.map((e) => `${e.Action}:${e.Result}`).join(", ")}`);

    // ---- test mode (simulator) re-runs the same operation
    process.env.WEBHOOK_TEST_MODE = "true";
    process.env.WEBHOOK_TEST_DB_PATTERN = "staging,development";
    const tbody = { id: "op-test-1", subscriptionId: "SUB-T", action: "ChangeQuantity", quantity: 6, status: "InProgress" };
    await hook.handleWebhook(tbody);
    const again = await hook.handleWebhook(tbody);
    ok(again.testMode && !again.duplicate && (await cur()).UserLimit === 6, "test mode: same test file can be re-posted");
  } catch (e) {
    console.log("ERROR", e.stack);
    process.exitCode = 1;
  } finally {
    await chain.catch(() => {});
    try { await t.rollback(); console.log("ROLLED BACK"); } catch (e) { console.log("rb", e.message); }
    const chk = await pool.request().query("SELECT COUNT(*) n FROM dbo.Tenant WHERE TenantId LIKE '00000000-test%'");
    console.log("post-check test tenants (expect 0):", chk.recordset[0].n);
    await pool.close();
    process.exit();
  }
})();
