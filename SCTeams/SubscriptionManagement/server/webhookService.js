const { sql, getPool } = require("./db");
const marketplace = require("./marketplace");
const { getWebhookTestMode } = require("./config");
const { notifyWebhook } = require("./notify");
const { HttpError } = require("./licenseService");
const { rebalanceSeats } = require("./seatService");

const FREE_PLAN_USER_LIMIT = 10;
const FREE_SUBSCRIPTION_TYPE = 1;
const PAID_SUBSCRIPTION_TYPE = 3;
const ACK_ACTIONS = new Set(["ChangePlan", "ChangeQuantity"]);

const toDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().split("T")[0];
};

// The body may arrive as posted by Microsoft, or wrapped as { data: {...} }.
const normalizePayload = (body) => {
  if (!body || typeof body !== "object") return null;
  if (body.data && typeof body.data === "object" && !body.subscriptionId) {
    return body.data;
  }
  return body;
};

// Updates the current subscription row(s) carrying this marketplace subscription id.
// Returns { rowsAffected, tenantIds }.
const runUpdate = async (setClause, subscriptionId, params = []) => {
  const pool = await getPool();
  const request = pool
    .request()
    .input("subscriptionId", sql.NVarChar(256), String(subscriptionId));
  for (const [name, type, value] of params) request.input(name, type, value);
  const result = await request.query(`
    DECLARE @t TABLE (TenantId nvarchar(64));
    UPDATE dbo.TenantSubscription
    SET ${setClause}, UpdatedOn = SYSUTCDATETIME()
    OUTPUT inserted.TenantId INTO @t
    WHERE MarketplaceSubscriptionId = @subscriptionId AND IsCurrent = 1;
    SELECT DISTINCT TenantId FROM @t;
  `);
  const tenantIds = result.recordset.map((r) => r.TenantId);
  return { rowsAffected: tenantIds.length, tenantIds };
};

// Seats follow the new limit (decision D6): more seats are handed out first come,
// fewer seats revoke the most recently assigned (admins and purchaser kept).
const rebalance = async (update) => {
  const pool = await getPool();
  const seats = { granted: 0, revoked: 0 };
  for (const tenantId of update.tenantIds) {
    const r = await rebalanceSeats(pool, tenantId);
    seats.granted += r.granted;
    seats.revoked += r.revoked;
  }
  return { ...update, seats };
};

const getCurrentRow = async (subscriptionId) => {
  try {
    const pool = await getPool();
    const result = await pool
      .request()
      .input("subscriptionId", sql.NVarChar(256), String(subscriptionId))
      .query(
        `SELECT TOP 1 TenantId, UserLimit FROM dbo.TenantSubscription
         WHERE MarketplaceSubscriptionId = @subscriptionId ORDER BY IsCurrent DESC, UpdatedOn DESC`
      );
    return result.recordset[0] || null;
  } catch (err) {
    return null;
  }
};

// One handler per marketplace action. Each updates the tenant's current subscription row.
const actionHandlers = {
  ChangeQuantity: async ({ subscriptionId, quantity }) => {
    if (!Number.isFinite(quantity)) {
      throw new HttpError(400, "ChangeQuantity needs a quantity.");
    }
    return rebalance(
      await runUpdate("UserLimit = @quantity", subscriptionId, [["quantity", sql.Int, quantity]])
    );
  },

  Reinstate: ({ subscriptionId }) =>
    runUpdate("LastAction = @action, Status = 'Active'", subscriptionId, [
      ["action", sql.NVarChar(128), "ReInstate"],
    ]),

  Suspend: ({ subscriptionId }) =>
    runUpdate("LastAction = @action, Status = 'Suspended'", subscriptionId, [
      ["action", sql.NVarChar(128), "Suspend"],
    ]),

  // Back to the free plan; seats are trimmed to the free limit.
  Unsubscribe: async ({ subscriptionId }) =>
    rebalance(
      await runUpdate(
        `PreviousSubscriptionType = CASE WHEN SubscriptionType <> @subscriptionType THEN SubscriptionType ELSE PreviousSubscriptionType END,
         UserLimit = @userLimit, SubscriptionType = @subscriptionType,
         LastAction = @action, Status = 'Unsubscribed'`,
        subscriptionId,
        [
          ["userLimit", sql.Int, FREE_PLAN_USER_LIMIT],
          ["subscriptionType", sql.Int, FREE_SUBSCRIPTION_TYPE],
          ["action", sql.NVarChar(128), "Unsubscribe"],
        ]
      )
    ),

  // New term: dates, quantity and plan; the expiry reminders start again.
  Renew: async ({ subscriptionId, subscription }) => {
    const term = subscription?.term;
    const quantity = parseInt(subscription?.quantity, 10);
    const startDate = toDateOnly(term?.startDate);
    const endDate = toDateOnly(term?.endDate);
    if (!Number.isFinite(quantity) || !startDate || !endDate) {
      throw new HttpError(400, "Renew needs a subscription with quantity and term dates.");
    }
    return rebalance(
      await runUpdate(
        `UserLimit = @quantity, SubscriptionDate = @startDate, ExpiryDate = @endDate,
         LastAction = @action, SubJson = @subJson, TermUnit = @termUnit,
         SubscriptionType = @paid, Status = 'Active',
         Notified7Day = 0, Notified5Day = 0, Notified3Day = 0, NotifiedAfterExpiry = 0`,
        subscriptionId,
        [
          ["quantity", sql.Int, quantity],
          ["startDate", sql.Date, startDate],
          ["endDate", sql.Date, endDate],
          ["action", sql.NVarChar(128), "Renew"],
          ["subJson", sql.NVarChar(sql.MAX), JSON.stringify(subscription)],
          ["termUnit", sql.NVarChar(20), term?.termUnit || null],
          ["paid", sql.Int, PAID_SUBSCRIPTION_TYPE],
        ]
      )
    );
  },

  // Only one plan exists, so there is nothing to change in the DB.
  ChangePlan: async () => null,
};

// ---- operation log (dbo.TenantSubscriptionEvent): history + idempotency for Microsoft retries
const startEvent = async ({ operationId, subscriptionId, tenantId, action, status, quantity, planId, payload, testMode }) => {
  const pool = await getPool();
  const result = await pool
    .request()
    .input("op", sql.NVarChar(256), operationId)
    .input("subscriptionId", sql.NVarChar(256), String(subscriptionId))
    .input("tenantId", sql.NVarChar(64), tenantId || null)
    .input("action", sql.NVarChar(50), String(action || "").slice(0, 50))
    .input("status", sql.NVarChar(50), status || null)
    .input("quantity", sql.Int, Number.isFinite(quantity) ? quantity : null)
    .input("planId", sql.NVarChar(100), planId || null)
    .input("payload", sql.NVarChar(sql.MAX), JSON.stringify(payload))
    .input("retest", sql.Bit, testMode ? 1 : 0).query(`
      DECLARE @prev varchar(20) = (SELECT Result FROM dbo.TenantSubscriptionEvent WITH (UPDLOCK, HOLDLOCK) WHERE OperationId = @op);
      IF @prev IS NULL AND NOT EXISTS (SELECT 1 FROM dbo.TenantSubscriptionEvent WHERE OperationId = @op)
        INSERT dbo.TenantSubscriptionEvent (TenantId, MarketplaceSubscriptionId, OperationId, Action, OperationStatus, Quantity, PlanId, PayloadJson)
        VALUES (@tenantId, @subscriptionId, @op, @action, @status, @quantity, @planId, @payload);
      ELSE IF ISNULL(@prev, '') <> 'ok' OR @retest = 1
        UPDATE dbo.TenantSubscriptionEvent
        SET ReceivedOn = SYSUTCDATETIME(), ProcessedOn = NULL, Result = NULL, Error = NULL,
            OperationStatus = @status, PayloadJson = @payload, TenantId = COALESCE(@tenantId, TenantId)
        WHERE OperationId = @op;
      SELECT CASE WHEN @prev = 'ok' AND @retest = 0 THEN 1 ELSE 0 END AS alreadyDone;
    `);
  return result.recordset[0]?.alreadyDone === 1;
};

const finishEvent = async (operationId, resultText, error) => {
  try {
    const pool = await getPool();
    await pool
      .request()
      .input("op", sql.NVarChar(256), operationId)
      .input("result", sql.VarChar(20), resultText)
      .input("error", sql.NVarChar(sql.MAX), error || null)
      .query(
        "UPDATE dbo.TenantSubscriptionEvent SET ProcessedOn = SYSUTCDATETIME(), Result = @result, Error = @error WHERE OperationId = @op"
      );
  } catch (err) {
    console.error("Could not record webhook result:", err.message);
  }
};

// Confirms with Microsoft that the event is real (the body is never trusted) and
// returns the operation. In guarded test mode the posted body is used instead.
const verifyOperation = async (payload, testMode) => {
  if (testMode) return payload;
  const operationId = payload.id || payload.activityId;
  if (!operationId) throw new HttpError(400, "Webhook payload has no operation id.");
  try {
    const operation = await marketplace.getOperation(payload.subscriptionId, operationId);
    if (operation.subscriptionId && operation.subscriptionId !== payload.subscriptionId) {
      throw new HttpError(400, "Operation does not belong to this subscription.");
    }
    return { ...operation, id: operation.id || operationId };
  } catch (err) {
    if (err instanceof marketplace.MarketplaceError && [400, 404].includes(err.status)) {
      // Not a real operation: reject without making Microsoft retry.
      throw new HttpError(400, "The operation could not be verified.");
    }
    throw err; // other Microsoft errors -> 502, so Microsoft retries
  }
};

/**
 * Acknowledge a ChangeQuantity / ChangePlan operation. Marketplace answers 400/409 "Conflict:
 * PATCH Operation API called while operation is not in progress" when the operation is already
 * closed (Microsoft completes it itself after a few seconds, or an earlier delivery acknowledged it),
 * even when GET still says InProgress. Nothing is left to acknowledge: carry on, instead of failing
 * the webhook and making Microsoft retry for hours.
 */
const acknowledgeSuccess = async (subscriptionId, operationId) => {
  try {
    await marketplace.updateOperation(subscriptionId, operationId, "Success");
  } catch (err) {
    const closed = (err?.status === 400 || err?.status === 409) && err?.code === "Conflict";
    if (!closed) throw err;
    console.warn(`Webhook: operation ${operationId} was already closed; not acknowledged again.`);
  }
};

const handleWebhook = async (body) => {
  const payload = normalizePayload(body);
  if (!payload || typeof payload.subscriptionId !== "string" || !payload.subscriptionId) {
    throw new HttpError(400, "Webhook payload has no subscriptionId.");
  }

  const testMode = getWebhookTestMode().enabled;
  const { subscriptionId } = payload;
  const operation = await verifyOperation(payload, testMode);
  const action = operation.action || payload.action;
  const status = operation.status || payload.status;
  const handler = actionHandlers[action];
  const quantity = parseInt(operation.quantity ?? payload.quantity, 10);
  const operationId = String(operation.id || payload.id || payload.activityId || `test-${Date.now()}`);
  const current = await getCurrentRow(subscriptionId);
  const previousQuantity = current?.UserLimit;
  const needsAck = !testMode && ACK_ACTIONS.has(action) && status === "InProgress";

  const alreadyDone = await startEvent({
    operationId, subscriptionId, tenantId: current?.TenantId, action, status, quantity,
    planId: operation.planId || payload.planId, payload, testMode,
  });
  if (alreadyDone) {
    // Microsoft retried an operation we already applied: only (re)send the acknowledgement.
    if (needsAck) await acknowledgeSuccess(subscriptionId, operation.id);
    return { status: "ok", action, duplicate: true, rowsAffected: 0 };
  }

  if (!handler) {
    console.warn(`Webhook: ignoring unknown action "${action}" for ${subscriptionId}`);
    await finishEvent(operationId, "ignored");
    return { status: "ignored", action };
  }

  let subscription = payload.subscription;
  let outcome;
  try {
    if (action === "Renew" && !testMode) {
      subscription = await marketplace.getSubscription(subscriptionId);
    }
    outcome = await handler({ subscriptionId, quantity, subscription });
  } catch (err) {
    await finishEvent(operationId, "failed", err.message);
    if (needsAck) {
      try {
        await marketplace.updateOperation(subscriptionId, operation.id, "Failure");
      } catch (ackErr) {
        console.error("Could not mark operation as Failure:", ackErr.message);
      }
    }
    throw err;
  }

  const rowsAffected = outcome?.rowsAffected;
  if (rowsAffected === 0) {
    console.warn(`Webhook ${action}: no TenantSubscription row has MarketplaceSubscriptionId ${subscriptionId}.`);
  }
  if (needsAck) {
    await acknowledgeSuccess(subscriptionId, operation.id);
  }
  await finishEvent(operationId, "ok");

  if (testMode) {
    // Test events never send the admin email.
    console.log(`Webhook TEST ${action} for ${subscriptionId}: ${rowsAffected ?? 0} row(s) updated.`);
    return { status: "ok", action, rowsAffected: rowsAffected ?? 0, seats: outcome?.seats, testMode: true };
  }

  // Fire and forget: notify never throws, and must not delay the reply.
  notifyWebhook(action, {
    subscriptionId,
    purchaserEmail: subscription?.purchaser?.emailId || subscription?.beneficiary?.emailId,
    planType: subscription?.term?.termUnit,
    quantity: Number.isFinite(quantity) ? quantity : subscription?.quantity,
    previousQuantity,
    startDate: subscription?.term?.startDate,
    endDate: subscription?.term?.endDate,
    autoRenew: subscription?.autoRenew,
    rowsAffected: rowsAffected ?? undefined,
    testMode,
    payload,
  });

  return { status: "ok", action, rowsAffected: rowsAffected ?? 0 };
};

module.exports = { handleWebhook, normalizePayload };
