using Company.Data.Interface;
using Company.Data.Model;
using Company.Data.Repository;
using Microsoft.AspNetCore.Cors;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using TeamMember.Data.Interface;
using TeamMember.Data.Model;
using TeamMember.Data.Repository;

namespace AreYouSafeAPI.Controllers
{

    /// <summary>
    /// Retrieves Company details 
    /// </summary>
    [DisableCors]
    [ApiController]
    public class UserController : Controller
    {
        private static MyConfiguration myConfig;
        private ITeamMember cmp;
        public UserController(IOptions<MyConfiguration> myConfiguration)
        {
            myConfig = myConfiguration.Value;
            cmp = new TeamMemberRepository(myConfig.DB_SERVER, myConfig.DB_NAME, myConfig.DB_USR_NAME, myConfig.DB_PASSWORD);
        }

        /// <summary>
        /// User info
        /// </summary>
        /// <param name="teamId" example="">The team id</param>
        /// <param name="userId" example="">The user id</param>
        /// <response code="200">Company retrieved</response>
        /// <response code="404">Company not found</response>
        /// <response code="500">Oops! Can't lookup your Company right now</response>
        [DisableCors]
        [HttpGet("/user")]
        public UserInfo getUserInfo(string teamId)
        {
            try
            {
                return cmp.getUserInfo(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getUserInfo), teamId: teamId);
                return null!;
            }
        }

        [DisableCors]
        [HttpGet("/userListFroCron")]
        public UserInfo getUserListForCron(string teamId)
        {
            try
            {
                return cmp.getUserListForCron(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getUserListForCron), teamId: teamId);
                return null!;
            }
        }

        
        [DisableCors]
        [HttpPost("/assignLicense")]
        public void assignLicense(LicenseData data)
        {
            try
            {
                cmp.assignLicensesToUsers(data.UserIds, data.TeamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(assignLicense), teamId: data?.TeamId ?? "");
            }
        }

        /// <summary>
        /// Update User info
        /// </summary>
        /// <param name="company" example="">Company object</param>
        /// <response code="200">Company updated</response>
        /// <response code="404">Company not updated</response>
        /// <response code="500">Oops! Can't update your Company right now</response>
        [DisableCors]
        [HttpPost("/user")]
        public bool saveTeamMembers(List<UserInfo> usrInfo)
        {
            try
            {
                return cmp.saveTeamMembers(usrInfo);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(saveTeamMembers));
                return false;
            }
        }
        [DisableCors]
        [HttpPost("/user/names")]
        public object? getTeamMemberNames(List<string> userIds)
        {
            try
            {
                return cmp.getTeamMemberNames(userIds);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getTeamMemberNames));
                return null;
            }
        }
        /// <summary>
        /// Update User info
        /// </summary>
        /// <param name="company" example="">Company object</param>
        /// <response code="200">Company updated</response>
        /// <response code="404">Company not updated</response>
        /// <response code="500">Oops! Can't update your Company right now</response>
        [DisableCors]
        [HttpPost("/userPhoneNumber")]
        public bool saveuserPhoneNumber(List<Userphone> Userphone)
        {
            try
            {
                return cmp.saveuserPhoneNumber(Userphone);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(saveuserPhoneNumber));
                return false;
            }
        }
        /// <summary>
        /// Update user phone number by user ID
        /// </summary>
        /// <param name="userId" example="">The user ID</param>
        /// <param name="phoneNumber" example="">The phone number to update</param>
        /// <response code="200">Phone number updated</response>
        /// <response code="404">User not found</response>
        /// <response code="500">Oops! Can't update phone number right now</response>
        [DisableCors]
        [HttpPut("/updateUserPhoneByUserId")]
        public bool updateUserPhoneByUserId(string userId, string phoneNumber)
        {
            try
            {
                return cmp.updateUserPhoneByUserId(userId, phoneNumber);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateUserPhoneByUserId), userId: userId);
                return false;
            }
        }
        /// <summary>
        /// get User data for SMS reply.
        /// </summary>
        /// <param name="fromNumber" example="+1738728748">Number from which reply is sent.</param>
        [DisableCors]
        [HttpGet("/getUserDataForSMS")]
        public object getUserDataForSMS(string fromNumber)
        {
            try
            {
                return cmp.getUserDataForSMS(fromNumber);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getUserDataForSMS));
                return null!;
            }
        }
        [DisableCors]
        [HttpGet("/getUserDataByUserId")]
        public object getUserDataByUserId(string userId)
        {
            try
            {
                return cmp.getUserDataByUserId(userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getUserDataByUserId), userId: userId);
                return null!;
            }
        }
        [DisableCors]
        [HttpGet("/getUserTeamDataByUserId")]
        public object getUserTeamDataByUserId(string userId)
        {
            try
            {
                return cmp.getUserTeamDataByUserId(userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getUserTeamDataByUserId), userId: userId);
                return null!;
            }
        }
        [DisableCors]
        [HttpPost("/updateuser")]
        public IActionResult updateUser(UpdateUserData data)
        {
            try
            {
                var result = cmp.updateTeamMembersData(data);
                if (result.success)
                    return Ok(result);
                return StatusCode(207, result);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(updateUser), teamId: data?.teamId ?? "");
                return StatusCode(500, new { success = false, message = ex.Message });
            }
        }
        [DisableCors]
        [HttpPost("/userWorkDayInfo")]
        public bool saveUserWorkDayInfo(List<UserWorkDayInfo> UserWorkDayInfo)
        {
            try
            {
                return cmp.saveUserWorkDayInfo(UserWorkDayInfo);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(saveUserWorkDayInfo));
                return false;
            }
        }
        
        [DisableCors]
        [HttpGet("/filteredTeamMembers")]
        public string getFilteredTeamMembers(string teamId, string? country="", string? city = "")
        {
            try
            {
                return cmp.getFilteredTeamMembers(teamId, country, city);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getFilteredTeamMembers), teamId: teamId);
                return "";
            }
        }

        /// <summary>
        /// Get team members for a team
        /// </summary>
        /// <param name="teamId" example="">The team id</param>
        /// <response code="200">Team members retrieved</response>
        /// <response code="404">Team not found</response>
        /// <response code="500">Oops! Can't lookup your team right now</response>
        [DisableCors]
        [HttpGet("/teamMembersWithLocationOptions")]
        public TeamMembersWithLocationOptions getTeamMembersWithLocationOptions(string teamId)
        {
            try
            {
                return cmp.getTeamMembersWithLocationOptions(teamId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getTeamMembersWithLocationOptions), teamId: teamId);
                return null!;
            }
        }

        /// <summary>
        /// Get team members by user ID (finds team from installation details)
        /// </summary>
        /// <param name="userId" example="">The user ID of the user who installed the team</param>
        /// <response code="200">Team members retrieved</response>
        /// <response code="404">Team not found</response>
        /// <response code="500">Oops! Can't lookup your team right now</response>
        [DisableCors]
        [HttpGet("/teamMembersByUserId")]
        public TeamMembersWithLocationOptions getTeamMembersByUserId(string userId)
        {
            try
            {
                return cmp.getTeamMembersByUserId(userId);
            }
            catch (Exception ex)
            {
                ApiErrorEmailHelper.Notify(ex, myConfig, nameof(getTeamMembersByUserId), userId: userId);
                return null!;
            }
        }
    }

}
