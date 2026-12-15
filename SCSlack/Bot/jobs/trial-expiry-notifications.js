const slackapi = require("../lib/api.js");
const MailServer = require("../lib/mailServer.js");

const errorNotifyMailServer = new MailServer("html", true);

const SLACK_MESSAGE_TEXT_TEMPLATES = {
  "7_days": `⚠️ *Your Safety Check trial ends in 7 days.*

Your 45-day trial will end in 7 days. Contact us to purchase a subscription and continue using Safety Check.`,
  "3_days": `⚠️ *Your Safety Check trial ends in 3 days.*

Only 3 days remain in your trial. Purchase a subscription to continue sending Safety Checks to your team.`,
  "1_day": `⚠️ *Your Safety Check trial ends tomorrow.*

Your trial ends tomorrow. Purchase a subscription to avoid any interruption.`,
  on_expiry: `⚠️ *Your Safety Check trial has ended.*

Your 45-day trial has ended. Contact us to purchase a subscription and resume using Safety Check.`,
};

const CONTACT_US_BUTTON_BLOCK = {
  type: "actions",
  elements: [
    {
      type: "button",
      text: {
        type: "plain_text",
        text: "Contact Us",
        emoji: true,
      },
      value: "contactUs",
      action_id: "contactUs_btn_action",
    },
  ],
};

const NOTIFICATION_TYPES = ["7_days", "3_days", "1_day", "on_expiry"];

// JSON keys stored in TRIAL_NOTIFICATION_TRACKING (matches subscription flag naming style)
const NOTIFICATION_FLAG_KEYS = {
  "7_days": "is_before_7_day_trial_notif_sent",
  "3_days": "is_before_3_day_trial_notif_sent",
  "1_day": "is_before_1_day_trial_notif_sent",
  on_expiry: "is_on_trial_expiry_notif_sent",
};

const LEGACY_SHORT_FLAG_KEYS = {
  "7_days": "7_days",
  "3_days": "3_days",
  "1_day": "1_day",
  on_expiry: "on_expiry",
};

const DEFAULT_TRACKING_FLAGS = {
  is_before_7_day_trial_notif_sent: false,
  is_before_3_day_trial_notif_sent: false,
  is_before_1_day_trial_notif_sent: false,
  is_on_trial_expiry_notif_sent: false,
};

function formatDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function calculateTrialEndDate(installationDate) {
  if (!installationDate) return null;
  const installDate = new Date(installationDate);
  if (isNaN(installDate.getTime())) return null;
  const trialEndDate = new Date(installDate);
  trialEndDate.setDate(trialEndDate.getDate() + 45);
  return trialEndDate;
}

function getDaysUntilExpiry(expiryDate) {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);
  return Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
}

function getNotificationTypeForDays(daysUntilExpiry) {
  switch (daysUntilExpiry) {
    case 7:
      return "7_days";
    case 3:
      return "3_days";
    case 1:
      return "1_day";
    case 0:
      return "on_expiry";
    default:
      return null;
  }
}

function parseTrackingFlags(team) {
  const flagKeyForType = (type) => NOTIFICATION_FLAG_KEYS[type];

  // Top-level team columns from API (if returned separately)
  const fromColumns = {
    is_before_7_day_trial_notif_sent:
      team.is_before_7_day_trial_notif_sent === true,
    is_before_3_day_trial_notif_sent:
      team.is_before_3_day_trial_notif_sent === true,
    is_before_1_day_trial_notif_sent:
      team.is_before_1_day_trial_notif_sent === true,
    is_on_trial_expiry_notif_sent: team.is_on_trial_expiry_notif_sent === true,
  };

  const raw =
    team.trial_notification_tracking ||
    team.trialNotificationTracking ||
    team.TRIAL_NOTIFICATION_TRACKING;

  if (!raw) {
    return { ...DEFAULT_TRACKING_FLAGS, ...fromColumns };
  }

  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_TRACKING_FLAGS, ...fromColumns };
    }
    if (Array.isArray(parsed.records)) {
      return { ...DEFAULT_TRACKING_FLAGS, ...fromColumns };
    }

    const flags = { ...DEFAULT_TRACKING_FLAGS };
    for (const type of NOTIFICATION_TYPES) {
      const properKey = flagKeyForType(type);
      const legacyKey = LEGACY_SHORT_FLAG_KEYS[type];
      flags[properKey] =
        parsed[properKey] === true ||
        parsed[legacyKey] === true ||
        fromColumns[properKey] === true;
    }
    return flags;
  } catch {
    return { ...DEFAULT_TRACKING_FLAGS, ...fromColumns };
  }
}

function hasNotificationAlreadySent(team, notificationType) {
  const flags = parseTrackingFlags(team);
  const flagKey = NOTIFICATION_FLAG_KEYS[notificationType];
  return flags[flagKey] === true;
}

function getSuperUserIds(team) {
  const superUsers = team.super_usrs || team.superUsers;
  if (!superUsers) return [];
  try {
    const superUsersArray =
      typeof superUsers === "string" ? JSON.parse(superUsers) : superUsers;
    if (!Array.isArray(superUsersArray)) return [];
    return superUsersArray.map((su) => su.userid || su.userId).filter(Boolean);
  } catch {
    return [];
  }
}

async function openAdminDM(botToken, userId) {
  try {
    const response = await fetch("https://slack.com/api/conversations.open", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${botToken}`,
      },
      body: JSON.stringify({ users: userId }),
    });
    const result = await response.json();
    if (result.ok && result.channel) {
      return { success: true, channelId: result.channel.id };
    }
    return { success: false, error: result.error };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function sendSlackMessageToAdmin(botToken, userId, messageText) {
  const dmResult = await openAdminDM(botToken, userId);
  if (!dmResult.success) {
    return { success: false, error: dmResult.error };
  }

  const blocks = [
    {
      type: "section",
      text: { type: "mrkdwn", text: messageText },
    },
    CONTACT_US_BUTTON_BLOCK,
  ];

  try {
    const response = await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${botToken}`,
      },
      body: JSON.stringify({
        channel: dmResult.channelId,
        text: messageText,
        blocks,
      }),
    });
    const result = await response.json();
    if (result.ok) {
      return { success: true };
    }
    return { success: false, error: result.error };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function persistTracking(teamId, notificationType) {
  return slackapi.saveTrialNotificationTracking({
    teamId,
    notificationFlag: NOTIFICATION_FLAG_KEYS[notificationType],
  });
}

async function checkAndSendTrialExpiryNotifications() {
  console.log("Starting trial expiry notification check...");

  try {
    const trialTeams = await slackapi.getTrialTeamsForNotifications();
    if (!trialTeams || trialTeams.length === 0) {
      console.log("No trial teams found (SUBSCRIPTION_END_DATE IS NULL)");
      return;
    }

    console.log(`Found ${trialTeams.length} trial teams`);

    for (const team of trialTeams) {
      try {
        const teamId = team.team_id || team.teamId;
        const teamName = team.team_name || team.teamName;
        const userId = team.usr_id || team.userId;
        const installationDate = team.installation_date || team.installationDate;
        const botToken = team.bot_access_token || team.accesstoken;
        const subscriptionEndDate =
          team.subscription_end_date || team.subscriptionEndDate;

        if (subscriptionEndDate) {
          console.log(`Skipping team ${teamId}: has subscription end date`);
          continue;
        }

        if (!botToken || !teamId || !installationDate) {
          console.log(`Skipping team ${teamId}: missing required fields`);
          continue;
        }

        const trialEndDate = calculateTrialEndDate(installationDate);
        if (!trialEndDate) {
          console.log(`Skipping team ${teamId}: invalid installation date`);
          continue;
        }

        const daysUntilExpiry = getDaysUntilExpiry(trialEndDate);
        const notificationType = getNotificationTypeForDays(daysUntilExpiry);

        console.log(
          `Team ${teamName} (${teamId}): trialEnd=${formatDateKey(trialEndDate)}, daysUntil=${daysUntilExpiry}, tracking=${JSON.stringify(parseTrackingFlags(team))}`,
        );

        if (!notificationType) {
          console.log(
            `  -> No notification window today (only 7/3/1/0 days trigger sends)`,
          );
          continue;
        }

        if (hasNotificationAlreadySent(team, notificationType)) {
          console.log(
            `Notification ${notificationType} already sent for team ${teamId}, skipping`,
          );
          continue;
        }

        const allUserIds = [...new Set([userId, ...getSuperUserIds(team)].filter(Boolean))];
        if (allUserIds.length === 0) {
          console.log(`No recipients for team ${teamId}, skipping`);
          continue;
        }

        const messageText = SLACK_MESSAGE_TEXT_TEMPLATES[notificationType];
        console.log(
          `Sending ${notificationType} trial notification for team ${teamName} (${teamId})`,
        );

        let successCount = 0;
        for (const targetUserId of allUserIds) {
          const sendResult = await sendSlackMessageToAdmin(
            botToken,
            targetUserId,
            messageText,
          );
          if (sendResult.success) {
            successCount++;
            console.log(`Trial notification sent to user ${targetUserId}`);
          } else {
            console.log(
              `Failed to send trial notification to user ${targetUserId}: ${sendResult.error}`,
            );
          }
        }

        if (successCount > 0) {
          const trackingResult = await persistTracking(teamId, notificationType);
          if (trackingResult?.success !== false) {
            console.log(
              `Tracking updated: ${NOTIFICATION_FLAG_KEYS[notificationType]}=true for team ${teamId}`,
            );
          } else {
            console.log(
              `Failed to update tracking for team ${teamId}: ${trackingResult?.error || "Unknown error"}`,
            );
          }
        } else {
          console.log(`All sends failed for team ${teamId}, tracking not updated`);
        }
      } catch (error) {
        console.log(`Error processing trial team ${team.team_id || team.teamId}:`, error);
        errorNotifyMailServer.sendEmail(
          error,
          team.team_name || team.teamName || "",
          team.usr_id || team.userId || "",
          `Error processing trial expiry notification for team ${team.team_id || team.teamId}`,
        );
      }
    }

    console.log("Trial expiry notification check completed");
  } catch (error) {
    console.log("Fatal error in trial expiry notification check:", error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      "Fatal error in trial expiry notification check",
    );
  }
}

module.exports = {
  checkAndSendTrialExpiryNotifications,
  calculateTrialEndDate,
  getDaysUntilExpiry,
  getNotificationTypeForDays,
  hasNotificationAlreadySent,
  parseTrackingFlags,
  NOTIFICATION_TYPES,
  NOTIFICATION_FLAG_KEYS,
  DEFAULT_TRACKING_FLAGS,
};

if (require.main === module) {
  checkAndSendTrialExpiryNotifications()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
