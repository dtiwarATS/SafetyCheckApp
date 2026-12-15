const slackapi = require("../lib/api.js");
const MailServer = require("../lib/mailServer.js");
const axios = require("axios");
const { WebClient } = require("@slack/client");
const nodemailer = require("nodemailer");

const errorNotifyMailServer = new MailServer("html", true);

// Message templates for Slack (text only)
const SLACK_MESSAGE_TEXT_TEMPLATES = {
  "30_days": `👋 Hello

Your Safety Check subscription for {{workspace_name}} will expire on {{expiry_date}}.

If you'd like to renew or have questions, please reach out using the Contact Us option below.`,
  "15_days": `👋 Hello

This is a reminder that your Safety Check subscription for {{workspace_name}} is set to expire on {{expiry_date}}.

To continue with your subscription, please get in touch using the Contact Us option below.`,
  "1_day": `👋 Hello

Your Safety Check subscription for {{workspace_name}} expires tomorrow.

If you plan to renew or need more time, please reach out using the Contact Us option below.`,
  "after_expiry": `👋 Hello,

Your Safety Check subscription for {{workspace_name}} has now expired.

If you'd like to renew or need any assistance, please get in touch with us.`,
};

// Contact Us button block for Slack messages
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

// Email templates
const EMAIL_TEMPLATES = {
  "30_days": {
    subject: "Safety Check | Subscription Expires Soon",
    body: `👋 Hello,

Your Safety Check subscription for {{workspace_name}} will expire on {{expiry_date}}.

If you'd like to renew or need more details, please reply to this email or contact us at help@safetycheck.in.

Thank you,

Safety Check Team`,
  },
  "15_days": {
    subject: "Safety Check | Subscription Renewal Reminder",
    body: `👋 Hello,

Your Safety Check subscription for {{workspace_name}} is set to expire on {{expiry_date}}.

To proceed with renewal, please reply to this email or contact us at help@safetycheck.in.

Thank you,

Safety Check Team`,
  },
  "1_day": {
    subject: "Safety Check | Your Subscription Ends Tomorrow",
    body: `👋 Hello,

Your Safety Check subscription for {{workspace_name}} expires tomorrow.

If you'd like to renew or need additional time, please reply to this email or write to help@safetycheck.in.

Thank you,

Safety Check Team`,
  },
  "after_expiry": {
    subject: "Safety Check | Your Subscription Has Expired",
    body: `👋 Hello,

Your Safety Check subscription for {{workspace_name}} has now expired.

If you'd like to renew or have any questions, please reply to this email or reach us at help@safetycheck.in.

Thank you,

Safety Check Team`,
  },
};

// Helper function to format date
function formatDate(date) {
  const options = { year: "numeric", month: "long", day: "numeric" };
  return date.toLocaleDateString("en-US", options);
}

// Helper function to replace template placeholders
function replaceTemplate(template, workspaceName, expiryDate) {
  return template
    .replace(/\{\{workspace_name\}\}/g, workspaceName)
    .replace(/\{\{expiry_date\}\}/g, expiryDate);
}

// Calculate expiry date
// If subscription_end_date is present, use that as expiry date
// Otherwise, use installation_date + 45 days
function calculateExpiryDate(installationDate, subscriptionEndDate) {
  // If subscription_end_date is present, use it as the expiry date
  if (subscriptionEndDate) {
    const endDate = new Date(subscriptionEndDate);
    if (!isNaN(endDate.getTime())) {
      return endDate;
    }
  }

  // If no subscription_end_date, calculate from installation_date + 45 days
  if (!installationDate) return null;
  const installDate = new Date(installationDate);
  if (isNaN(installDate.getTime())) return null;
  const expiryDate = new Date(installDate);
  expiryDate.setDate(expiryDate.getDate() + 45);
  return expiryDate;
}

// Check if notification should be sent based on current date
function shouldSendNotification(expiryDate, notificationType) {
  if (!expiryDate) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);

  const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));

  switch (notificationType) {
    case "30_days":
      return daysUntilExpiry === 30;
    case "15_days":
      return daysUntilExpiry === 15;
    case "1_day":
      return daysUntilExpiry === 1;
    case "after_expiry":
      return daysUntilExpiry <= 0;
    default:
      return false;
  }
}

// Get user email from Slack API or team data
async function getUserEmailFromSlack(userId, botToken, teamData) {
  try {
    // First, check if email is available in team data
    if (teamData && teamData.usr_email) {
      return teamData.usr_email;
    }
    if (teamData && teamData.user_email) {
      return teamData.user_email;
    }
    if (teamData && teamData.email) {
      return teamData.email;
    }

    // Try to get email from Slack API (requires users:read.email scope)
    const AuthStr = "Bearer ".concat(botToken);
    const response = await axios.get(
      `https://slack.com/api/users.info?user=${userId}`,
      {
        headers: { Authorization: AuthStr },
      }
    );

    if (response.data && response.data.ok && response.data.user) {
      const email = response.data.user.profile?.email;
      if (email) {
        return email;
      }
      // Log if email is not available in profile
      console.log(`Email not available in Slack profile for user ${userId}. Profile data:`, {
        hasProfile: !!response.data.user.profile,
        profileKeys: response.data.user.profile ? Object.keys(response.data.user.profile) : [],
      });
    } else {
      console.log(`Slack API error for users.info:`, response.data?.error || "Unknown error");
    }
    
    return null;
  } catch (error) {
    console.log("Error fetching user email from Slack:", error.message);
    return null;
  }
}

// Open a direct message conversation with admin user and get channel ID
async function openAdminDM(botToken, userId) {
  try {
    const url = "https://slack.com/api/conversations.open";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${botToken}`,
      },
      body: JSON.stringify({
        users: userId,
      }),
    });

    const result = await response.json();
    if (result.ok && result.channel) {
      return { success: true, channelId: result.channel.id };
    } else {
      console.log("Slack API Error opening DM:", result.error);
      return { success: false, error: result.error };
    }
  } catch (error) {
    console.log("Error opening admin DM:", error);
    return { success: false, error: error.message };
  }
}

// Send Slack message as direct message to admin user with Contact Us button
async function sendSlackMessageToAdmin(botToken, userId, messageText, notificationType) {
  try {
    // First, open a DM conversation with the admin user
    const dmResult = await openAdminDM(botToken, userId);
    if (!dmResult.success) {
      return { success: false, error: dmResult.error };
    }

    const channelId = dmResult.channelId;

    // Prepare blocks with message text and Contact Us button
    const blocks = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: messageText,
        },
      },
      CONTACT_US_BUTTON_BLOCK,
    ];

    // Now send the message to the DM channel with blocks
    const url = "https://slack.com/api/chat.postMessage";
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${botToken}`,
      },
      body: JSON.stringify({
        channel: channelId,
        text: messageText, // Fallback text for notifications
        blocks: blocks,
      }),
    });

    const result = await response.json();
    if (result.ok) {
      return { success: true };
    } else {
      console.log("Slack message send error:", result.error);
      return { success: false, error: result.error };
    }
  } catch (error) {
    console.log("Error sending Slack message to admin:", error);
    return { success: false, error: error.message };
  }
}

// Send email to admin using nodemailer directly
async function sendEmailToAdmin(email, workspaceName, expiryDate, notificationType) {
  try {
    if (!email) {
      console.log("No email address available for admin");
      return { success: false, error: "No email address" };
    }

    const template = EMAIL_TEMPLATES[notificationType];
    if (!template) {
      console.log("Invalid notification type for email:", notificationType);
      return { success: false, error: "Invalid notification type" };
    }

    const subject = template.subject;
    const body = replaceTemplate(template.body, workspaceName, expiryDate);

    // Create transporter using nodemailer directly
    const transporter = nodemailer.createTransport({
      host: process.env.HOST_NAME,
      port: process.env.PORTS,
      secure: process.env.SSL,
      auth: {
        user: process.env.AUTH_USER,
        pass: process.env.AUTH_PASS,
      },
    });

    // Email options
    const mailOptions = {
      from: process.env.ADMIN_EMAIL,
      to: email,
      subject: subject,
      html: body,
    };

    // Send email using promise-based approach
    const info = await transporter.sendMail(mailOptions);
    console.log("Email sent successfully: " + info.response);
    return { success: true };
  } catch (error) {
    console.log("Error sending email:", error);
    return { success: false, error: error.message };
  }
}

// Main function to check and send expiry notifications
async function checkAndSendExpiryNotifications() {
  console.log("Starting subscription expiry notification check...");

  try {
    // Fetch all teams
    const allTeams = await slackapi.getAllTeams();

    if (!allTeams || allTeams.length === 0) {
      console.log("❌ No teams found");
      return;
    }

    console.log(`Found ${allTeams.length} teams`);

    // Filter teams: ONLY include those that have subscription_end_date
    const activeTeams = allTeams.filter((team) => {
      const hasEndDate = team.subscription_end_date;
      return hasEndDate && hasEndDate !== null && hasEndDate !== "";
    });

    console.log(`Processing ${activeTeams.length} teams (only teams with subscription_end_date)`);

        // Process each team
        for (const team of activeTeams) {
          try {
            const userId = team.usr_id;
            const userName = team.usr_name;
            const teamId = team.team_id || team.teamId;
            const teamName = team.team_name;
            const installationDate = team.installation_date;
            const subscriptionEndDate = team.subscription_end_date;
            const botToken = team.bot_access_token || team.accesstoken;
            const superUsers = team.super_usrs || team.superUsers;
            
            // Parse super users JSON string
            let superUserIds = [];
            if (superUsers) {
              try {
                const superUsersArray = typeof superUsers === 'string' ? JSON.parse(superUsers) : superUsers;
                if (Array.isArray(superUsersArray)) {
                  superUserIds = superUsersArray.map(su => su.userid || su.userId).filter(id => id);
                }
              } catch (parseError) {
                console.log(`⚠️ Error parsing super_users for team ${teamId}:`, parseError.message);
              }
            }
            
            // Combine admin user and super users
            const allUserIds = [userId, ...superUserIds].filter(id => id);

        // Skip if required fields are missing
        if (!botToken || !teamId) {
          console.log(`⚠️ Skipping team ${teamId}: Missing required fields (botToken or teamId)`);
          continue;
        }

        // Calculate expiry date
        // If subscription_end_date exists, use it; otherwise use installation_date + 45 days
        const expiryDate = calculateExpiryDate(installationDate, subscriptionEndDate);
        if (!expiryDate) {
          console.log(`⚠️ Skipping team ${teamId}: Invalid dates (installation_date: ${installationDate}, subscription_end_date: ${subscriptionEndDate})`);
          continue;
        }

        const formattedExpiryDate = formatDate(expiryDate);

        console.log(`\n============================================`);
        console.log(`Processing team: ${teamName} (${teamId})`);
        console.log(`Installation Date: ${installationDate}`);
        console.log(`Subscription End Date: ${subscriptionEndDate || "Not set (using installation_date + 45 days)"}`);
        console.log(`Expiry Date: ${formattedExpiryDate}`);

        // Get tracking status from team data (columns already in activeTeams)
        const trackingMap = {
          "30_days": team.is_before_30_day_expiry_notif_sent || false,
          "15_days": team.is_before_15_day_expiry_notif_sent || false,
          "1_day": team.is_before_1_day_expiry_notif_sent || false,
          "after_expiry": team.is_after_expiry_notif_sent || false,
        };

        // Check each notification type
        const notificationTypes = ["30_days", "15_days", "1_day", "after_expiry"];

        for (const notificationType of notificationTypes) {
          const shouldSend = shouldSendNotification(expiryDate, notificationType);
          const alreadySent = trackingMap[notificationType];

          if (shouldSend) {
            if (alreadySent) {
              console.log(`⏭️  Notification ${notificationType} already sent, skipping`);
              continue;
            }
            console.log(`\n📧 Notification needed: ${notificationType}`);

            // Send Slack message to admin user and all super users
            if (allUserIds.length === 0) {
              console.log(`⚠️ No user IDs available (admin or super users) for team ${teamId}, skipping Slack message`);
            } else {
              const slackMessageText = replaceTemplate(
                SLACK_MESSAGE_TEXT_TEMPLATES[notificationType],
                teamName,
                formattedExpiryDate
              );

              // Send messages to all users (admin + super users)
              let successCount = 0;
              let failCount = 0;
              
              for (const targetUserId of allUserIds) {
                const slackResult = await sendSlackMessageToAdmin(botToken, targetUserId, slackMessageText, notificationType);
                if (slackResult.success) {
                  successCount++;
                  console.log(`✅ Slack message sent successfully to user ${targetUserId}`);
                } else {
                  failCount++;
                  console.log(`❌ Failed to send Slack message to user ${targetUserId}: ${slackResult.error}`);
                }
              }

              // Only update tracking if at least one message was sent successfully
              if (successCount > 0) {
                console.log(`✅ Sent ${successCount} message(s) successfully (${failCount} failed)`);
                // Update tracking status
                const trackingResult = await slackapi.updateNotificationTracking(
                  teamId,
                  notificationType,
                  "sent"
                );
                if (trackingResult && trackingResult.success !== false) {
                  console.log(`✅ Tracking updated for ${notificationType}`);
                } else {
                  console.log(`⚠️ Failed to update tracking: ${trackingResult?.error || "Unknown error"}`);
                }
              } else {
                console.log(`❌ All messages failed, not updating tracking`);
              }
            }

            // Get admin email and send email
            // const adminEmail = await getUserEmailFromSlack(userId, botToken, team);
            // if (adminEmail) {
            //   const emailResult = await sendEmailToAdmin(
            //     adminEmail,
            //     teamName,
            //     formattedExpiryDate,
            //     notificationType
            //   );
            //   if (emailResult.success) {
            //     console.log(`✅ Email sent successfully to ${adminEmail}`);
            //   } else {
            //     console.log(`❌ Failed to send email: ${emailResult.error}`);
            //   }
            // } else {
            //   console.log(`⚠️ Could not fetch admin email for user ${userId}. Email may not be available in Slack API (requires users:read.email scope) or database.`);
            //   console.log(`   Consider storing admin email in database during installation.`);
            // }

            
           
          }
        }
      } catch (error) {
        console.log(`❌ Error processing team ${team.TEAM_ID}:`, error);
        errorNotifyMailServer.sendEmail(
          error,
          team.TEAM_NAME || "",
          team.USR_ID || "",
          `Error processing subscription expiry notification for team ${team.TEAM_ID}`
        );
        // Continue with next team
        continue;
      }
    }

    console.log("\n✔ Subscription expiry notification check completed");
  } catch (error) {
    console.log("❌ Fatal error in subscription expiry notification check:", error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      "Fatal error in subscription expiry notification check"
    );
  }
}

// Export the main function
module.exports = {
  checkAndSendExpiryNotifications,
};

// If run directly, execute the function
if (require.main === module) {
  checkAndSendExpiryNotifications().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

