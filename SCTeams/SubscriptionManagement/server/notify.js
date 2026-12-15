const nodemailer = require("nodemailer");
const { getMissingSmtpEnv } = require("./config");

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

// Same SMTP settings and recipient as the old AnnounceBotService
// (sendNotificationsafetyCheck): the mail goes from and to SC_ADMIN_EMAIL.
const sendAdminEmail = async (subject, html) => {
  const missing = getMissingSmtpEnv();
  if (missing.length) {
    console.warn(`Admin email skipped. Missing: ${missing.join(", ")}`);
    return false;
  }
  const transporter = nodemailer.createTransport({
    host: process.env.SC_HOST_NAME,
    port: parseInt(process.env.SC_PORTS, 10),
    secure: true,
    auth: { user: process.env.SC_AUTH_USER, pass: process.env.SC_AUTH_PASS },
  });
  await transporter.sendMail({
    from: process.env.SC_ADMIN_EMAIL,
    to: process.env.SC_ADMIN_EMAIL,
    subject,
    html,
  });
  return true;
};

// Never throws: a failed notification must not fail the activation.
const notifyNewSubscription = async (subscription, saved) => {
  try {
    const subject =
      "Safety Check | Customer Subscription Status | Action - New Subscription";
    const rows = [
      ["Product", "Safety Check"],
      ["Action", "New Subscription"],
      ["Subscription Id", subscription.id],
      ["Tenant Id", subscription.beneficiary?.tenantId],
      ["Purchaser", subscription.purchaser?.emailId],
      ["Total license count", subscription.quantity],
      ["Subscription start date", saved.startDate],
      ["Subscription end date", saved.endDate],
      ["Subscription Status", subscription.saasSubscriptionStatus],
      ["Database rows updated", saved.rowsAffected],
    ];
    const html =
      "<div style='font-family:Calibri;font-size:16px;'>Hello,<br/><br/>" +
      "This is the details of customer subscription<br/><br/>" +
      rows.map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join("<br/>") +
      "<hr><pre>" +
      escapeHtml(JSON.stringify(subscription, null, 2)) +
      "</pre></div>";
    await sendAdminEmail(subject, html);
  } catch (err) {
    console.error("Admin notification failed:", err.message);
  }
};

// Admin email for every marketplace webhook event (same fields as the old service).
// Never throws.
const notifyWebhook = async (action, details) => {
  try {
    const subject = `Safety Check | Customer Subscription Status | Action - ${action}`;
    const rows = [
      ["Product", "Safety Check"],
      ["Action", action],
      ["Subscription Id", details.subscriptionId],
      ["User email id", details.purchaserEmail],
      ["Subscription Type", details.planType],
      ["Total license count", details.quantity],
      ["Previous license count", details.previousQuantity],
      ["Subscription start date", details.startDate],
      ["Subscription end date", details.endDate],
      ["Auto-renew", details.autoRenew],
      ["Database rows updated", details.rowsAffected],
      ["Test mode", details.testMode ? "yes" : "no"],
    ];
    if (details.rowsAffected === 0) {
      rows.push([
        "WARNING",
        "No subscription row matched this subscription id, so nothing was updated.",
      ]);
    }
    const html =
      "<div style='font-family:Calibri;font-size:16px;'>Hello,<br/><br/>" +
      "This is the details of customer subscription<br/><br/>" +
      rows.map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join("<br/>") +
      "<hr><pre>" +
      escapeHtml(JSON.stringify(details.payload, null, 2)) +
      "</pre></div>";
    await sendAdminEmail(subject, html);
  } catch (err) {
    console.error("Webhook notification failed:", err.message);
  }
};

module.exports = { notifyNewSubscription, notifyWebhook };
