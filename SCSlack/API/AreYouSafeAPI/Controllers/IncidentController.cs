using Company.Data.Model;
using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Incident.Data.Interface;
using Incident.Data.Repository;
using Incident.Data.Model;
using DocumentFormat.OpenXml.Bibliography;
using System.Data;

namespace AreYouSafeAPI.Controllers
{

    /// <summary>
    /// Retrieves Company details 
    /// </summary>
    [DisableCors]
    [ApiController]
    public class IncidentController : Controller
    {
        private static MyConfiguration myConfig;
        private IIncident cmp;
        public IncidentController(IOptions<MyConfiguration> myConfiguration)
        {
            myConfig = myConfiguration.Value;
            cmp = new IncidentRepository(myConfig.DB_SERVER, myConfig.DB_NAME, myConfig.DB_USR_NAME, myConfig.DB_PASSWORD);
        }

        [DisableCors]
        [HttpPost("/feedback")]
        public bool addFeedbackData(Feedback feedbk)
        {
            try
            {
                return cmp.addFeedbackData(feedbk);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(addFeedbackData));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/AllTypeLog")]
        public bool AllTypeLog(SmsLogs feedbk)
        {
            try
            {
                return cmp.AllTypeLog(feedbk);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(AllTypeLog));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/incidentIncResponses")]
        public bool updateIncidentIncResponses(string id,string userResp,string channelResp)
        {
            try
            {
                return cmp.updateIncidentIncResponses(id, userResp, channelResp);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateIncidentIncResponses));
                return false;
            }
        }

        [DisableCors]
        [HttpPatch("/incidentStatus")]
        public bool updateIncidentStatus(string incId, int isClosed,string userId)
        {
            try
            {
                return cmp.updateIncidentStatus(incId, isClosed, userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateIncidentStatus), userId: userId);
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/incidentDraft")]
        public bool saveIncidentAsDraft(string incId,int isDraft,string userId)
        {
            try
            {
                return cmp.saveIncidentAsDraft(incId, isDraft, userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(saveIncidentAsDraft), userId: userId);
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/responsecomment")]
        public bool updateResposeComment(string eventId, string userId, string comment,string runAt)
        {
            try
            {
                return cmp.updateResposeComment(eventId, userId, comment, runAt);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateResposeComment), userId: userId);
                return false;
            }
        }

        [DisableCors]
        [HttpGet("/event")]
        public Incidents getEventData(string incId)
        {
            try
            {
                return cmp.getEventData(incId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getEventData));
                return null!;
            }
        }

        [DisableCors]
        [HttpGet("/event/byname")]
        public Incidents getEventDataByName(string incName)
        {
            try
            {
                return cmp.getEventDataByName(incName);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getEventDataByName));
                return null!;
            }
        }

        [DisableCors]
        [HttpGet("/template/byname")]
        public int getTemplateByName(string templateName)
        {
            try
            {
                return cmp.getTemplateByName(templateName);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getTemplateByName));
                return 0;
            }
        }

        [DisableCors]
        [HttpGet("/event/all")]
        public List<Incidents> getAllEventData(string teamId)
        {
            try
            {
                return cmp.getAllEventData(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getAllEventData), teamId: teamId);
                return new List<Incidents>();
            }
        }

        [DisableCors]
        [HttpGet("/event/all/byuserid")]
        public List<Incidents> getAllEventDataByUserId(string userId)
        {
            try
            {
                return cmp.getAllEventDataByUserId(userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getAllEventDataByUserId), userId: userId);
                return new List<Incidents>();
            }
        }

        [DisableCors]
        [HttpGet("/event/byindex")]
        public List<Incidents> getEventByIndex(string teamId,int eventIndex)
        {
            try
            {
                return cmp.getEventByIndex(teamId, eventIndex);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getEventByIndex), teamId: teamId);
                return new List<Incidents>();
            }
        }

        [DisableCors]
        [HttpGet("/event/list")]
        public string getEventList(string teamId)
        {
            try
            {
                return cmp.getEventList(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getEventList), teamId: teamId);
                return "";
            }
        }

        [DisableCors]
        [HttpGet("/event/template")]
        public string getTemplateList(string teamId)
        {
            try
            {
                return cmp.getTemplateList(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getTemplateList), teamId: teamId);
                return "";
            }
        }
        [DisableCors]
        [HttpGet("/event/CountryAndCityList")]
        public string getCountryAndCityList(string teamId)
        {
            try
            {
                return cmp.getCountryAndCityList(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getCountryAndCityList), teamId: teamId);
                return "";
            }
        }

        [DisableCors]
        [HttpGet("/event/count")]
        public string getEventCount(string teamId)
        {
            try
            {
                return cmp.getEventCount(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getEventCount), teamId: teamId);
                return "";
            }
        }

        [DisableCors]
        [HttpGet("/subevent")]
        public List<SubIncident> getSubEventData(string incId)
        {
            try
            {
                return cmp.getSubEventData(incId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getSubEventData));
                return new List<SubIncident>();
            }
        }

        [DisableCors]
        [HttpGet("/event/type")]
        public string getEventByType(string incId, string type)
        {
            try
            {
                return cmp.getEventByType(incId, type);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getEventByType));
                return "";
            }
        }

        [DisableCors]
        [HttpGet("/subevent/all")]
        public List<SubIncident> getAllSubEventData()
        {
            try
            {
                return cmp.getAllSubEventData();
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getAllSubEventData));
                return new List<SubIncident>();
            }
        }

        [DisableCors]
        [HttpPost("/event")]
        public Task<bool> addUpdateEventData(Incidents inc)
        {
            try
            {
                return cmp.addUpdateEventData(inc);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(addUpdateEventData), teamId: inc?.teamId ?? "");
                return Task.FromResult(false);
            }
        }

        [DisableCors]
        [HttpPost("/updateMemberResponseInEvent")]
        public async Task<bool> updateMemberResponseInEvent(string incId, List<MemberResponse> mrs)
        {
            try
            {
                return await cmp.updateMemberResponseInEvent(incId, mrs);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateMemberResponseInEvent));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/updateRecurringDashboardMetadata")]
        public bool updateRecurringDashboardMetadata(string incId, List<DashboardMetaData> dashboardMetaDataS)
        {
            try
            {
                return cmp.updateRecurringDashboardMetadata(incId, dashboardMetaDataS);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateRecurringDashboardMetadata));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/updateMemberResponseStatus")]
        public async Task<bool> updateMemberResponseStatus(string incId, string userId, string response,string runAt, string resp_via="slack")
        {
            try
            {
                return await cmp.updateMemberResponseStatus(incId, userId, response, runAt, resp_via);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateMemberResponseStatus), userId: userId);
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/updateMemberResponseReminder")]
        public async Task<bool> updateMemberResponseReminder(string memberResponseId)
        {
            try
            {
                return await cmp.updateMemberResponseReminder(memberResponseId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateMemberResponseReminder));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/insertMembersIntoEventData")]
        public async Task<bool> insertMembersIntoEventData(string incId,[FromBody] object mrs)
        {
            try
            {
                return await cmp.insertMemberResponseInEvent(incId, mrs.ToString());
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(insertMembersIntoEventData));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/updateOneTimeDashboardMetadata")]
        public bool updateOneTimeDashboardMetadata(string incId, string dashboardMetadata)
        {
            try
            {
                return cmp.updateOneTimeDashboardMetadata(incId, dashboardMetadata);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateOneTimeDashboardMetadata));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/subevent")]
        public bool addUpdateRecurSubEvent(RecurCron obj)
        {
            try
            {
                return cmp.addUpdateRecurSubEvent(obj.cron, obj.runAt, obj.lastRunAt, obj.incId, obj.completed);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(addUpdateRecurSubEvent));
                return false;
            }
        }

        [DisableCors]
        [HttpDelete("/event")]
        public bool deleteEventData(string incId)
        {
            try
            {
                return cmp.deleteEventData(incId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(deleteEventData));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/channelDashboardMetadata")]
        public bool updateChannelDashboardMetadata(List<ChannelDashboardMetaData> cdm, string incId)
        {
            try
            {
                return cmp.updateChannelDashboardMetadata(cdm, incId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateChannelDashboardMetadata));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/userDashboardMetadata")]
        public bool updateUserDashboardMetadata(List<UserDashboardMetaData> cdm, string incId)
        {
            try
            {
                return cmp.updateUserDashboardMetadata(cdm, incId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateUserDashboardMetadata));
                return false;
            }
        }

        [DisableCors]
        [HttpPost("/getDataForReminders")]
        public object? getDataForReminders(string teamId, bool fromResend = false)
        {
            try
            {
                return cmp.getDataForReminders(teamId, fromResend);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getDataForReminders), teamId: teamId);
                return null;
            }
        }

        [DisableCors]
        [HttpPost("/getDataForIncidentExport")]
        public object? getDataForIncidentExport(string incId)
        {
            try
            {
                return cmp.getDataForIncidentExport(incId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getDataForIncidentExport));
                return null;
            }
        }

        [DisableCors]
        [HttpPost("/updateMsgDeliveredStatus")]
        public bool updateMsgDeliveredStatus(string incId, string userId)
        {
            try
            {
                return cmp.updateMsgDeliveredStatus(incId, userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateMsgDeliveredStatus), userId: userId);
                return false;
            }
        }

        [DisableCors]
        [HttpGet("/ResponseTime")]
        public string ResponseTime(string userid, string eventid)
        {
            try
            {
                return cmp.ResponseTime(userid, eventid);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(ResponseTime), userId: userid);
                return "";
            }
        }
    }
}
