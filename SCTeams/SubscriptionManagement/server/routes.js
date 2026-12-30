const express = require("express");
const {
  HttpError,
  getTenantLicenseData,
  updateTenantLicenses,
} = require("./licenseService");
const { MarketplaceError } = require("./marketplace");
const {
  activateFromMarketplaceToken,
  cancelTenantSubscription,
} = require("./subscriptionService");
const { handleWebhook } = require("./webhookService");
const { requireSession, requireVerified, requirePurchaser, isMicrosoftSignIn } = require("./auth");
const { isTenantManager, isPurchaser } = require("./accessService");

const router = express.Router();

const audit = (event, user, details = {}) =>
  console.info(
    `[audit] ${new Date().toISOString()} ${event} ${JSON.stringify({
      tid: user.tenantId,
      oid: user.oid,
      email: user.email,
      src: user.src,
      ...details,
    })}`
  );

// License changes and cancel re-check admin rights on every call, so someone whose
// admin access was removed loses it straight away instead of when the session expires.
const requireManagerNow = async (req, res, next) => {
  try {
    if (await isTenantManager(req.user.tenantId, req.user.oid, req.user.email)) return next();
    audit("access.revoked", req.user, { path: req.path });
    res.status(403).json({
      error: "Your account is no longer a Safety Check admin for this organization.",
      code: "not_admin",
    });
  } catch (err) {
    console.error("Admin re-check failed:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};

const handle = (fn) => async (req, res) => {
  try {
    res.json(await fn(req));
  } catch (err) {
    if (err instanceof HttpError) {
      return res
        .status(err.status)
        .json({ error: err.message, details: err.details });
    }
    if (err instanceof MarketplaceError) {
      // Log the details server side only; never return Microsoft's raw errors.
      console.error("Marketplace call failed:", err.message, err.status, err.code);
      return res.status(502).json({
        error: "The marketplace service could not complete the request. Please try again.",
      });
    }
    console.error("Request failed:", err.message);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};

// Landing page opened from the marketplace. Protected by the one-time
// marketplace token, which Microsoft validates in resolve. It only activates: the
// response carries no tenant id and no data; managing licenses needs a sign-in.
router.post(
  "/marketplace/activate",
  handle(async (req) => {
    const result = await activateFromMarketplaceToken(req.body?.marketplaceToken);
    return { status: result.status };
  })
);

// Marketplace connection webhook (Renew, ChangeQuantity, Suspend, Reinstate,
// Unsubscribe, ChangePlan). Microsoft does not sign these, so the service confirms
// each event with the marketplace operations API before changing anything.
// Replies 200 only after the DB update succeeded; errors make Microsoft retry.
const webhookHandler = handle((req) => handleWebhook(req.body));
router.post("/marketplace/webhook", webhookHandler);

// The old tenant-id-in-the-URL routes are gone for good.
router.all("/tenant/*", (req, res) =>
  res.status(410).json({ error: "This link is no longer supported. Open the portal from Safety Check or sign in." })
);

// Everything below needs a portal session; the tenant comes from the session only.
router.use("/me", requireSession);

router.get(
  "/me/licenses",
  handle(async (req) => {
    const data = await getTenantLicenseData(req.user.tenantId);
    // Only the purchaser, signed in with Microsoft, may cancel; the page shows others who to contact.
    const purchaser = await isPurchaser(req.user.tenantId, req.user.oid, req.user.email);
    return {
      ...data,
      viewer: { isPurchaser: purchaser, canCancel: purchaser && isMicrosoftSignIn(req.user) },
    };
  })
);

router.post(
  "/me/licenses",
  requireManagerNow,
  handle(async (req) => {
    const userList = req.body?.userList;
    const result = await updateTenantLicenses(req.user.tenantId, userList);
    audit("licenses.updated", req.user, {
      assigned: (userList || []).filter((u) => u && u.hasLicense === true).length,
      removed: (userList || []).filter((u) => u && u.hasLicense === false).length,
    });
    return result;
  })
);

// Cancelling needs a Microsoft sign-in (not a tab handoff), and only the purchaser may do it.
router.post(
  "/me/cancel",
  requireVerified,
  requirePurchaser,
  requireManagerNow,
  handle(async (req) => {
    audit("subscription.cancel.requested", req.user);
    const result = await cancelTenantSubscription(req.user.tenantId);
    audit("subscription.cancel.done", req.user, { status: result.status });
    return result;
  })
);

module.exports = router;
// Also mounted at the old path, so only the host changes in Partner Center.
module.exports.webhookHandler = webhookHandler;
