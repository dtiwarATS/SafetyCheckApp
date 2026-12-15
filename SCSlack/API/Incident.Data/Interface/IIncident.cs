using Incident.Data.Model;
using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Interface
{
    public interface IIncident
    {
        public Incidents getEventData(string incId);
        public Incidents getEventDataByName(string incName);
        public int getTemplateByName(string templateName);
        public List<Incidents> getAllEventData(string teamId);
        public List<Incidents> getAllEventDataByUserId(string userId);
        public string getEventList(string teamId);
        public string getTemplateList(string teamId);        
        public string getCountryAndCityList(string teamId);        
        public string getEventCount(string teamId);
        public List<Incidents> getEventByIndex(string teamId, int eventIndex);
        public List<SubIncident> getSubEventData(string incId);
        public string getEventByType(string incId, string type);
        public List<SubIncident> getAllSubEventData();
        public Task<bool> addUpdateEventData(Incidents inc);
        public Task<bool> updateMemberResponseInEvent(string incId, List<MemberResponse> mrs);
        public Task<bool> insertMemberResponseInEvent(string incId, string mrs);
        public Task<bool> updateMemberResponseStatus(string incId, string userId, string response,string runAt, string resp_via = "slack");
        public bool updateOneTimeDashboardMetadata(string incId, string dashboardMetadata);
        public bool addUpdateRecurSubEvent(string cron, string runAt, string lastRunAt, string incId, string completed);
        public bool addFeedbackData(Feedback inc);
        public bool AllTypeLog(SmsLogs log);
        public bool updateIncidentStatus(string incId, int isClosed,string userId);
        public bool saveIncidentAsDraft(string incId, int isDraft, string userId);
        public bool updateIncidentIncResponses(string id, string userResp, string channelResp);
        public bool deleteEventData(string incId);
        public bool updateResposeComment(string eventId, string userId, string comment,string runAt);
        public bool updateChannelDashboardMetadata(List<ChannelDashboardMetaData> cdm, string incId);
        public bool updateUserDashboardMetadata(List<UserDashboardMetaData> cdm, string incId);
        public bool updateRecurringDashboardMetadata(string incId, List<DashboardMetaData> dashboardMetaDataS);
        public object? getDataForReminders(string teamId, bool fromResend);
        public Task<bool> updateMemberResponseReminder(string memberResponseId);
        public object? getDataForIncidentExport(string incId);
        public bool updateMsgDeliveredStatus(string incId, string userId);
        public string ResponseTime(string userid, string eventid);
    }
}
