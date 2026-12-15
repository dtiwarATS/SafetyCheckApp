const { sql, getPool } = require("./db");
const marketplace = require("./marketplace");
const { notifyNewSubscription } = require("./notify");
const { HttpError, getTenantSubscription } = require("./licenseService");

const PAID_SUBSCRIPTION_TYPE = 3;

const toDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().split("T")[0];
};

// Prefer the term Microsoft returns; fall back to the old calculation
// (today + 365 days for yearly, + 31 days otherwise).
const resolveTerm = (subscription) => {
  const term = subscription.term || {};
  const today = new Date();
  const startDate = toDateOnly(term.startDate) || today.toISOString().split("T")[0];
  let endDate = toDateOnly(term.endDate);
  if (!endDate) {
    const end = new Date(today);
    end.setDate(end.getDate() + (term.termUnit === "P1Y" ? 365 : 31));
    endDate = end.toISOString().split("T")[0];
  }
  return { startDate, endDate, termUnit: term.termUnit || null };
};

// Writes the marketplace subscription onto the tenant's current subscription row
// (tenant model: one subscription per tenant, dbo.TenantSubscription).
const saveSubscription = async (subscription) => {
  const tenantId = subscription.beneficiary?.tenantId;
  if (!tenantId) throw new HttpError(400, "Subscription has no tenant id.");
  const purchaserEmail = subscription.purchaser?.emailId || "";
  const { startDate, endDate, termUnit } = resolveTerm(subscription);

  const pool = await getPool();

  let purchaserAadId = "";
  if (purchaserEmail) {
    try {
      const aad = await pool
        .request()
        .input("tenantId", sql.NVarChar(64), tenantId)
        .input("email", sql.NVarChar(320), purchaserEmail)
        .query(
          `SELECT TOP 1 AadObjectId FROM dbo.TenantUser
           WHERE TenantId = @tenantId AND Email = @email ORDER BY IsActive DESC`
        );
      purchaserAadId = aad.recordset[0]?.AadObjectId || subscription.purchaser?.objectId || "";
    } catch (err) {
      console.error("Could not look up purchaser AAD id:", err.message);
    }
  }

  // PurchaserEmail / PurchaserAadObjectId hold the first known purchaser (the installer for
  // free/trial rows), so they are only filled in when empty.
  const result = await pool
    .request()
    .input("tenantId", sql.NVarChar(64), tenantId)
    .input("action", sql.NVarChar(100), subscription.saasSubscriptionStatus || "")
    .input("startDate", sql.NVarChar(50), startDate)
    .input("endDate", sql.NVarChar(50), endDate)
    .input("subJson", sql.NVarChar(sql.MAX), JSON.stringify(subscription))
    .input("subscriptionId", sql.NVarChar(100), String(subscription.id))
    .input("subscriptionType", sql.Int, PAID_SUBSCRIPTION_TYPE)
    .input("userLimit", sql.Int, parseInt(subscription.quantity, 10) || 0)
    .input("termUnit", sql.NVarChar(20), termUnit)
    .input("email", sql.NVarChar(320), purchaserEmail)
    .input("aadId", sql.NVarChar(100), purchaserAadId).query(`
      SET XACT_ABORT ON;
      BEGIN TRAN;
      DECLARE @n int = 0;
      UPDATE dbo.TenantSubscription WITH (UPDLOCK, HOLDLOCK)
      SET PreviousSubscriptionType = CASE WHEN SubscriptionType <> @subscriptionType THEN SubscriptionType ELSE PreviousSubscriptionType END,
          LastAction = @action,
          Status = 'Active',
          SubscriptionDate = @startDate,
          ExpiryDate = @endDate,
          SubJson = @subJson,
          MarketplaceSubscriptionId = @subscriptionId,
          SubscriptionType = @subscriptionType,
          UserLimit = @userLimit,
          TermUnit = @termUnit,
          IsTrialExpired = 0,
          PurchaserEmail = CASE WHEN PurchaserEmail IS NULL OR PurchaserEmail = '' THEN @email ELSE PurchaserEmail END,
          PurchaserAadObjectId = CASE WHEN PurchaserAadObjectId IS NULL OR PurchaserAadObjectId = '' THEN @aadId ELSE PurchaserAadObjectId END,
          UpdatedOn = SYSUTCDATETIME()
      WHERE TenantId = @tenantId AND IsCurrent = 1;
      SET @n = @@ROWCOUNT;
      -- tenant installed but without a subscription row: create the current row
      IF @n = 0 AND EXISTS (SELECT 1 FROM dbo.Tenant WHERE TenantId = @tenantId)
      BEGIN
        INSERT dbo.TenantSubscription (TenantId, MarketplaceSubscriptionId, SubscriptionType, Status, LastAction, UserLimit,
          TermUnit, SubscriptionDate, ExpiryDate, PurchaserEmail, PurchaserAadObjectId, SubJson, IsCurrent)
        VALUES (@tenantId, @subscriptionId, @subscriptionType, 'Active', @action, @userLimit, @termUnit,
          @startDate, @endDate, @email, @aadId, @subJson, 1);
        SET @n = 1;
      END
      COMMIT;
      SELECT @n AS rowsAffected;
    `);

  const rowsAffected = result.recordset[0]?.rowsAffected || 0;
  if (rowsAffected === 0) {
    console.warn(
      `saveSubscription: tenant ${tenantId} has not installed Safety Check yet; nothing was saved.`
    );
  }
  return { tenantId, startDate, endDate, rowsAffected };
};

// Landing page flow: marketplace token -> resolve -> activate -> read -> save -> notify.
const activateFromMarketplaceToken = async (marketplaceToken) => {
  if (typeof marketplaceToken !== "string" || !marketplaceToken.trim()) {
    throw new HttpError(400, "marketplaceToken is required.");
  }

  const { expired, resolved } = await marketplace.resolve(marketplaceToken);
  if (expired) return { status: "expired" };
  if (resolved.subscription?.saasSubscriptionStatus === "Unsubscribed") {
    return { status: "unsubscribed" };
  }

  await marketplace.activate(resolved.id, resolved.planId, resolved.quantity);
  const subscription = await marketplace.getSubscription(resolved.id);
  const saved = await saveSubscription(subscription);
  await notifyNewSubscription(subscription, saved);

  return {
    status: "activated",
    tenantId: saved.tenantId,
    subscriptionId: subscription.id,
    subscriptionSaved: saved.rowsAffected > 0,
  };
};

// Cancels the tenant's subscription with Microsoft. The subscription id comes from
// the DB, never from the browser. The Unsubscribe webhook downgrades the DB rows.
const cancelTenantSubscription = async (tenantId) => {
  const pool = await getPool();
  const subscription = await getTenantSubscription(pool, tenantId);
  if (!subscription) {
    throw new HttpError(404, "No subscription found for this tenant.");
  }
  if (!subscription.subscriptionId) {
    throw new HttpError(409, "This tenant has no marketplace subscription to cancel.");
  }
  if (subscription.status === "Unsubscribed") {
    return { status: "unsubscribed" };
  }
  await marketplace.cancel(subscription.subscriptionId);
  return { status: "unsubscribed" };
};

module.exports = {
  activateFromMarketplaceToken,
  cancelTenantSubscription,
  saveSubscription,
};
