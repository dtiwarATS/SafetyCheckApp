using Company.Data.Model;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Xml;

namespace Company.Data.Interface
{
    public interface ICompany
    {
        public List<Companies> getTeamsForReminders();
        public Companies getCompaniesData(string teamId, string userId, bool teamLevel = false);
        public List<Companies> getAllCompaniesData();
        public string updateCompanyData(Companies company);
        public TeamSettingsResult updateTeamSettings(TeamSettingsRequest req);
        public bool SaveSmsLog(string userid, string status, string smstext, string rawdata, string phoneno);
        public string updateMessagesForTeam(string teamId, string safetyCheckMsg, string msgForPositiveRes, string msgForNegativeRes, string msgForComments,string userid);
        public MessagesForTeam GetMessagesForTeam(string teamId);
        public List<Companies> GetTeamForMessage();
        public List<ChannelMap> BulkInsertChannels(List<ChannelPayload> channels);
        public bool BulkInsertChannelUsers(List<ChannelUserPayload> users);
        public bool DeleteMissingChannels(string teamId, List<string> slackChannelIds);
        public bool DeleteMissingChannelUsers(string teamChannelId, List<string> slackUserIds);
        // in ICompany interface
        public List<TeamInstall> getAllTeams();

        public List<object> GetTeamChannelUsers(string teamId,List<string> ChannelIds);

        public bool UpdateNotificationTracking(string TeamId, string NotificationType, string Status);

        public List<TrialTeamForNotification> GetTrialTeamsForNotifications();

        public bool SaveTrialNotificationTracking(TrialNotificationTrackingRequest req);

        public List<AuditTrailResponse> GetAuditTrailForTeam(string teamId);

        public BillingUsageDetailsResponse GetOrUpdateBillingUsageDetailsByEventId(BillingUsageDetailsRequest req);

        public TrialSmsQuotaConsumeResponse ConsumeTrialSmsQuota(TrialSmsQuotaConsumeRequest req);

        public TrialSmsQuotaConsumeBatchResponse ConsumeTrialSmsQuotaBatch(TrialSmsQuotaConsumeBatchRequest req);

        public DeleteTrialTeamsResult DeleteTrialTeams();

    }
}
