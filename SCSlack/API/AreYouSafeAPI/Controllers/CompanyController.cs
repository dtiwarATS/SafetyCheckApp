using Company.Data.Model;
using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Company.Data.Interface;
using Company.Data.Repository;

namespace AreYouSafeAPI.Controllers
{

    /// <summary>
    /// Retrieves Company details 
    /// </summary>
    [DisableCors]
    [ApiController]
    public class CompanyController : Controller
    {
        private static MyConfiguration myConfig;
        private ICompany cmp;
        public CompanyController(IOptions<MyConfiguration> myConfiguration)
        {
            myConfig = myConfiguration.Value;
            cmp=new CompanyRepository(myConfig.DB_SERVER, myConfig.DB_NAME, myConfig.DB_USR_NAME, myConfig.DB_PASSWORD);
        }

        /// <summary>
        /// Company info
        /// </summary>
        /// <param name="teamId" example="">The team id</param>
        /// <param name="userId" example="">The user id</param>
        /// <response code="200">Company retrieved</response>
        /// <response code="404">Company not found</response>
        /// <response code="500">Oops! Can't lookup your Company right now</response>
        [DisableCors]
        [HttpGet("/company")]
        public Companies getCompaniesData(string teamId, string userId, bool teamLevel = false)
        {
            try
            {
                return cmp.getCompaniesData(teamId, userId, teamLevel);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getCompaniesData), teamId: teamId, userId: userId);
                return null!;
            }
        }

        [DisableCors]
        [HttpGet("/")]
        public string baseAPI()
        {
            try
            {
                return "This is the base API Endpoint.";
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(baseAPI));
                return "";
            }
        }

        /// <summary>
        /// All Companies info
        /// </summary>
        /// <param name="teamId" example="">The team id</param>
        /// <param name="userId" example="">The user id</param>
        /// <response code="200">Company retrieved</response>
        /// <response code="404">Company not found</response>
        /// <response code="500">Oops! Can't lookup your Company right now</response>
        [DisableCors]
        [HttpGet("/company/all")]
        public List<Companies> getAllCompaniesData()
        {
            try
            {
                return cmp.getAllCompaniesData();
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getAllCompaniesData));
                return new List<Companies>();
            }
        }
        /// <summary>
        /// CompaniesForReminders
        /// </summary>        
        /// <response code="200">Company retrieved</response>
        /// <response code="404">Company not found</response>
        /// <response code="500">Oops! Can't lookup your Company right now</response>
        [DisableCors]
        [HttpGet("/company/forReminders")]
        public List<Companies> getTeamsForReminders()
        {
            try
            {
                return cmp.getTeamsForReminders();
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getTeamsForReminders));
                return new List<Companies>();
            }
        }

        /// <summary>
        /// Update Company info
        /// </summary>
        /// <param name="company" example="">Company object</param>
        /// <response code="200">Company updated</response>
        /// <response code="404">Company not updated</response>
        /// <response code="500">Oops! Can't update your Company right now</response>
        [DisableCors]
        [HttpPatch("/company")]
        public string updateCompanyData(Companies company)
        {
            try
            {
                return cmp.updateCompanyData(company);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateCompanyData), teamId: company?.team_id ?? "");
                return "false";
            }
        }
        /// <summary>
        /// Save the Settings modal for the whole team (all install rows of the team).
        /// </summary>
        /// <response code="200">Saved: { success: true, rowsAffected }</response>
        /// <response code="400">team_id missing</response>
        /// <response code="404">No install rows for the team</response>
        /// <response code="500">Save failed</response>
        [DisableCors]
        [HttpPatch("/company/settings")]
        public IActionResult updateTeamSettings([FromBody] TeamSettingsRequest req)
        {
            try
            {
                if (req == null || string.IsNullOrWhiteSpace(req.team_id))
                    return BadRequest(new TeamSettingsResult { Success = false, Message = "team_id is required" });

                var result = cmp.updateTeamSettings(req);
                if (result.Success) return Ok(result);
                if (result.RowsAffected == 0 && result.Message != null && result.Message.StartsWith("No installation"))
                    return NotFound(result);
                return StatusCode(500, result);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateTeamSettings), teamId: req?.team_id ?? "", userId: req?.lastupdatedby ?? "");
                return StatusCode(500, new TeamSettingsResult { Success = false, Message = ex.Message });
            }
        }

        /// <summary>
        /// Company info
        /// </summary>
        /// <param name="teamId" example="">The team id</param>
        /// <param name="userId" example="">The user id</param>
        /// <response code="200">Company retrieved</response>
        /// <response code="404">Company not found</response>
        /// <response code="500">Oops! Can't lookup your Company right now</response>
        [DisableCors]
        [HttpPost("/SmsLog")]
        public bool SaveSmsLog(string userid, string status,string smstext,string rawdata,string phoneno)
        {
            try
            {
                return cmp.SaveSmsLog(userid, status, smstext, rawdata, phoneno);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(SaveSmsLog), userId: userid);
                return false;
            }
        }
        /// <summary>
        /// Company info
        /// </summary>
        /// <param name="teamId" example="">The team id</param>
        /// <param name="userId" example="">The user id</param>
        /// <response code="200">Company retrieved</response>
        /// <response code="404">Company not found</response>
        /// <response code="500">Oops! Can't lookup your Company right now</response>
        [DisableCors]
        [HttpPost("/UpdateMessagesForTeam")]
        public string updateMessagesForTeam(MessagesForTeam messagesForTeam)
        {
            try
            {
                return cmp.updateMessagesForTeam(messagesForTeam.teamId, messagesForTeam.SafetyCheckMessage, 
                    messagesForTeam.MsgForPositiveResponse, messagesForTeam.MsgForNegativeResponse, messagesForTeam.MsgForComments,messagesForTeam.userid);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateMessagesForTeam), teamId: messagesForTeam?.teamId ?? "", userId: messagesForTeam?.userid ?? "");
                return "false";
            }
        }
        [DisableCors]
        [HttpGet("/GetMessagesForTeam")]
        public MessagesForTeam getMessagesForTeam(string teamId)
        {
            try
            {
                return cmp.GetMessagesForTeam(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getMessagesForTeam), teamId: teamId);
                return null!;
            }
        }

        // 1️⃣ Bulk Insert Channels
        [HttpPost("/company/insertOrUpdateChannel")]
        public List<ChannelMap> BulkInsertChannels([FromBody] List<ChannelPayload> channels)
        {
            try
            {
                return cmp.BulkInsertChannels(channels);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(BulkInsertChannels));
                return new List<ChannelMap>();
            }
        }

        // 2️⃣ Bulk Insert Channel Users
        [HttpPost("/company/insertMember")]
        public bool BulkInsertChannelUsers([FromBody] List<ChannelUserPayload> users)
        {
            try
            {
                return cmp.BulkInsertChannelUsers(users);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(BulkInsertChannelUsers));
                return false;
            }
        }

        // 3️⃣ Delete Missing Channels
        [HttpPost("/company/deleteMissingChannels")]
        public bool DeleteMissingChannels([FromBody] DeleteChannelRequest req)
        {
            try
            {
                return cmp.DeleteMissingChannels(req.teamId, req.channelIds);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(DeleteMissingChannels), teamId: req?.teamId ?? "");
                return false;
            }
        }

        // 4️⃣ Delete Missing Channel Users
        [HttpPost("/company/deleteMissingChannelUsers")]
        public bool DeleteMissingChannelUsers([FromBody] Dictionary<string, List<string>> map)
        {
            try
            {
                foreach (var entry in map)
                {
                    string teamChannelId = entry.Key;
                    List<string> slackUserIds = entry.Value;

                    cmp.DeleteMissingChannelUsers(teamChannelId, slackUserIds);
                }

                return true;
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(DeleteMissingChannelUsers));
                return false;
            }
        }

        [HttpPost("/company/deleteTrialTeams")]
        public IActionResult DeleteTrialTeams()
        {
            try
            {
                var result = cmp.DeleteTrialTeams();
                if (!result.Success)
                    return StatusCode(500, new { success = false, errorMessage = result.ErrorMessage, message = result.Message });
                return Ok(new { success = true, message = result.Message, teamsDeleted = result.TeamsDeleted });
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(DeleteTrialTeams));
                return StatusCode(500, new { success = false, errorMessage = ex.Message, message = ex.Message });
            }
        }

        [HttpGet("/company/getAll")]
        public List<TeamInstall> getAllTeams()
        {
            try
            {
                return cmp.getAllTeams();
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getAllTeams));
                return new List<TeamInstall>();
            }
        }


        [HttpPost("/company/getTeamChannelUsers")]
        public IActionResult GetTeamChannelUsers([FromBody] TeamChannelUserRequest req)
        {
            try
            {
                var data = cmp.GetTeamChannelUsers(req.TeamId, req.ChannelIds);
                return Ok(data);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(GetTeamChannelUsers), teamId: req?.TeamId ?? "");
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }

        [HttpPost("/company/updateNotificationTracking")]
        public IActionResult UpdateNotificationTracking([FromBody] NotificationTrackingRequest req)
        {
            try
            {
                if (req == null)
                    return BadRequest(new { success = false, message = "Invalid request" });

                bool result = cmp.UpdateNotificationTracking(req.TeamId, req.NotificationType, req.Status);

                return Ok(new { success = result });
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(UpdateNotificationTracking), teamId: req?.TeamId ?? "");
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }

        [HttpGet("/company/trialTeamsForNotifications")]
        public IActionResult GetTrialTeamsForNotifications()
        {
            try
            {
                var teams = cmp.GetTrialTeamsForNotifications();
                return Ok(teams);
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { success = false, error = ex.Message });
            }
        }

        [HttpPost("/company/trialNotificationTracking")]
        public IActionResult SaveTrialNotificationTracking([FromBody] TrialNotificationTrackingRequest req)
        {
            try
            {
                if (req == null)
                    return BadRequest(new { success = false, error = "Invalid request" });

                bool result = cmp.SaveTrialNotificationTracking(req);
                return Ok(new { success = result });
            }
            catch (ArgumentException ex)
            {
                return BadRequest(new { success = false, error = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { success = false, error = ex.Message });
            }
        }

        [DisableCors]
        [HttpPost("/GetAuditTrailForTeam")]
        public List<AuditTrailResponse> GetAuditTrailForTeam(AuditTrailRequest request)
        {
            try
            {
                return cmp.GetAuditTrailForTeam(request.TeamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(GetAuditTrailForTeam), teamId: request?.TeamId ?? "");
                return new List<AuditTrailResponse>();
            }
        }

        [DisableCors]
        [HttpPost("/company/billing/usage")]
        public IActionResult GetOrUpdateBillingUsageDetailsByEventId([FromBody] BillingUsageDetailsRequest request)
        {
            try
            {
                var result = cmp.GetOrUpdateBillingUsageDetailsByEventId(request);
                return Ok(result);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(GetOrUpdateBillingUsageDetailsByEventId));
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }

        [DisableCors]
        [HttpPost("/company/sms/trial/consume")]
        public IActionResult ConsumeTrialSmsQuota([FromBody] TrialSmsQuotaConsumeRequest request)
        {
            try
            {
                var result = cmp.ConsumeTrialSmsQuota(request);
                return Ok(result);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(ConsumeTrialSmsQuota), teamId: request?.TeamId ?? "");
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }

        [DisableCors]
        [HttpPost("/company/sms/trial/consumeBatch")]
        public IActionResult ConsumeTrialSmsQuotaBatch([FromBody] TrialSmsQuotaConsumeBatchRequest request)
        {
            try
            {
                var result = cmp.ConsumeTrialSmsQuotaBatch(request);
                return Ok(result);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(ConsumeTrialSmsQuotaBatch), teamId: request?.TeamId ?? "");
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }

    }
}
