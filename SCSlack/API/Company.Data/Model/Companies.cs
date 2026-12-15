using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace Company.Data.Model
{
    public class Companies
    {
        /// <summary>
        /// team_id
        /// </summary>
        /// <example></example>
        public string team_id { get; set; }
        /// <summary>
        /// team_name
        /// </summary>
        /// <example>Avista</example>
        public string team_name { get; set; }

        /// <summary>
        /// user_id
        /// </summary>
        /// <example></example>
        public string user_id { get; set; }

        /// <summary>
        /// user_name
        /// </summary>
        /// <example></example>
        public string user_name { get; set; }
        /// <summary>
        /// access_token
        /// </summary>
        /// <example></example>
        public string access_token { get; set; }
        /// <summary>
        /// bot_user_id
        /// </summary>
        /// <example></example>
        public string bot_user_id { get; set; }

        /// <summary>
        /// bot_access_token
        /// </summary>
        /// <example></example>
        public string bot_access_token { get; set; }

        /// <summary>
        /// superUsers
        /// </summary>
        /// <example></example>
        public string superUsers { get; set; }
        public bool isDisabled { get; set; }
        //public bool sendInSlack { get; set; }
        //public bool sendSMS { get; set; }
        public string sendOgMsgVia { get; set; }
        public string sendFollowupMsgVia { get; set; }
        public bool sendReminders { get; set; }
        public int reminderCount { get; set; }
        public int reminderPeriod { get; set; }
        public string app_id { get; set; }
        public string  InstallationDate { get; set; }
        public string safe_btn_text { get; set; }
        public string assistance_btn_txt { get; set; }
        public string Nearby_btn_txt { get; set; }
        public bool enableWorkdayIntegration { get; set; }
        public string? subscriptionEndDate { get; set; }

        public bool useSingleSmsLinkInSms { get; set; }
        public string lastupdatedby { get; set; }

        public string? BILLING_USAGE_DETAILS { get; set; }

        public string? USER_COUNT { get; set; }

        /// <summary>
        /// Comma separated USR_IDs of every INSTALLATION_DETAILS row for this team.
        /// Only filled when getCompaniesData is called with teamLevel=true.
        /// </summary>
        public string? installerIds { get; set; }


    }

    /// <summary>
    /// Team-level settings saved from the Slack Settings modal.
    /// Applied to every INSTALLATION_DETAILS row of the team so multi-install teams stay in sync.
    /// </summary>
    public class TeamSettingsRequest
    {
        public string? team_id { get; set; }
        /// <summary>JSON array string: [{"userid":"U..","username":".."}]</summary>
        public string? superUsers { get; set; }
        public string? sendOgMsgVia { get; set; }
        public string? sendFollowupMsgVia { get; set; }
        public bool sendReminders { get; set; }
        public int? reminderCount { get; set; }
        public int? reminderPeriod { get; set; }
        public bool useSingleSmsLinkInSms { get; set; }
        public string? safe_btn_text { get; set; }
        public string? assistance_btn_txt { get; set; }
        public string? lastupdatedby { get; set; }
    }

    public class TeamSettingsResult
    {
        public bool Success { get; set; }
        public int RowsAffected { get; set; }
        public string? Message { get; set; }
    }

    public class MessagesForTeam
    {
        public string teamId { get; set; }
        public string SafetyCheckMessage { get; set; }
        public string MsgForPositiveResponse { get; set; }
        public string MsgForNegativeResponse { get; set; }
        public string MsgForComments { get; set; }

        public string userid { get; set; }
    }
    public class ChannelPayload
    {
        public string team_id { get; set; }
        public string channel_id { get; set; }
        public string channel_name { get; set; }
        public bool is_private { get; set; }
        public bool is_archived { get; set; }
    }

    public class ChannelUserPayload
    {
        public string team_id { get; set; }
        public int team_channel_id { get; set; }
        public string slack_user_id { get; set; }
    }

    public class ChannelMap
    {
        public string channel_id { get; set; }
        public int team_channel_id { get; set; }
    }
    public class TeamInstall
    {
        public int? installation_details_id { get; set; }
        public string usr_id { get; set; }
        public string usr_name { get; set; }
        public string team_id { get; set; }
        public string team_name { get; set; }
        public string bot_usr_id { get; set; }
        public string bot_access_token { get; set; }
        public string access_token { get; set; }
        public string super_usrs { get; set; }
        public bool? is_disabled { get; set; }
        public bool? send_in_slack { get; set; }
        public bool? send_sms { get; set; }
        public bool? send_reminders { get; set; }
        public int? reminder_count { get; set; }
        public int? reminder_period { get; set; }
        public string app_id { get; set; }
        public DateTime? installation_date { get; set; }
        public DateTime? subscription_end_date { get; set; }
        public DateTime? send_reminder_enabled_at { get; set; }
        public string send_og_msg_via { get; set; }
        public string send_followup_msg_via { get; set; }
        public string safety_check_message { get; set; }
        public string msg_for_positive_response { get; set; }
        public string msg_for_negative_response { get; set; }
        public string msg_for_comment { get; set; }
        public bool? enable_workday_integration { get; set; }
        public DateTime? subscription_start_date { get; set; }
        public int? user_count { get; set; }
        public DateTime? lastupdateddatetime { get; set; }
        public bool? is_before_30_day_expiry_notif_sent { get; set; }
        public bool? is_before_15_day_expiry_notif_sent { get; set; }
        public bool? is_before_1_day_expiry_notif_sent { get; set; }
        public bool? is_after_expiry_notif_sent { get; set; }

        // old variables (you can keep these if frontend requires)
        public string teamId { get; set; }
        public string accesstoken { get; set; }
    }


    public class NotificationTrackingRequest
    {
        public string TeamId { get; set; }
        public string NotificationType { get; set; }  // "30_days", "15_days", "1_day", "after_expiry"
        public string Status { get; set; }
    }

    public class TrialNotificationTrackingFlags
    {
        public bool is_before_7_day_trial_notif_sent { get; set; }
        public bool is_before_3_day_trial_notif_sent { get; set; }
        public bool is_before_1_day_trial_notif_sent { get; set; }
        public bool is_on_trial_expiry_notif_sent { get; set; }
    }

    public class TrialTeamForNotification
    {
        public string team_id { get; set; }
        public string team_name { get; set; }
        public string usr_id { get; set; }
        public DateTime? installation_date { get; set; }
        public string bot_access_token { get; set; }
        public string super_usrs { get; set; }
        public DateTime? subscription_end_date { get; set; }
        public TrialNotificationTrackingFlags trial_notification_tracking { get; set; }
    }

    public class TrialNotificationTrackingRequest
    {
        public string TeamId { get; set; }
        public string NotificationFlag { get; set; }
    }


    public class DeleteChannelRequest
    {
        public string teamId { get; set; }
        public List<string> channelIds { get; set; }
    }

    public class TeamChannelUserRequest
    {
        public string TeamId { get; set; }
        public List<string> ChannelIds { get; set; }
    }

    public class AuditTrailResponse
    {
        public long AUDIT_TRAIL_ID { get; set; }
        public string UPDATED_IN { get; set; }
        public string ENTITY_ID { get; set; }
        public string ACTION { get; set; }
        public string TEAM_ID { get; set; }
        public string FIELD_NAME { get; set; }
        public string FROM { get; set; }
        public string TO { get; set; }
        public string UPDATED_BY { get; set; }
        public DateTime UPDATED_DATETIME { get; set; }

        public string username { get; set; }
    }
    public class AuditTrailRequest
    {
        public string TeamId { get; set; }
    }

    public class BillingUsageDetailsRequest
    {
        public string EventId { get; set; }
        // Can be a JSON string or a JSON object; we normalize it server-side.
        public JsonElement? BillingUsageDetailsJson { get; set; }
    }

    public class BillingUsageDetailsResponse
    {
        public bool Success { get; set; }
        public string? TeamId { get; set; }
        public long? InstallationDetailsId { get; set; }
        public string? BillingUsageDetailsJson { get; set; }
        public string? Message { get; set; }
    }

    public class TrialSmsQuotaConsumeRequest
    {
        public string TeamId { get; set; }
        public string? EventId { get; set; }
        public string? UserId { get; set; }
    }

    public class TrialSmsQuotaConsumeResponse
    {
        public bool Success { get; set; }
        public bool Allowed { get; set; }
        public bool IsTrial { get; set; }
        public int Limit { get; set; }
        public int CurrentCount { get; set; }
        public int Remaining { get; set; }
        public string? TeamId { get; set; }
        public string? Message { get; set; }
    }

    public class TrialSmsQuotaConsumeBatchRequest
    {
        public string TeamId { get; set; }
        public int Count { get; set; }
        public string? EventId { get; set; }
        public string? UserId { get; set; }
    }

    public class TrialSmsQuotaConsumeBatchResponse
    {
        public bool Success { get; set; }
        public bool IsTrial { get; set; }
        public int Limit { get; set; }
        public int CurrentCount { get; set; }
        public int AllowedCount { get; set; }
        public int RequestedCount { get; set; }
        public int Remaining { get; set; }
        public string? TeamId { get; set; }
        public string? Message { get; set; }
    }

    public class DeleteTrialTeamsResult
    {
        public bool Success { get; set; }
        public string? Message { get; set; }
        public string? ErrorMessage { get; set; }
        public int TeamsDeleted { get; set; }
    }
}
