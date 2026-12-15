using System;
using System.Collections.Generic;
using System.Diagnostics.SymbolStore;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using TeamMember.Data.Model;

namespace TeamMember.Data.Interface
{
    public interface ITeamMember
    {
        public UserInfo getUserInfo(string teamId);

        public UserInfo getUserListForCron(string teamId);
        
        public void assignLicensesToUsers(string[] UserIds, string TeamId);
        public string getFilteredTeamMembers(string teamId, string country, string city);
        public bool saveTeamMembers(List<UserInfo> usrInfo);
        public object? getTeamMemberNames(List<string> userIds);
        public bool saveuserPhoneNumber(List<Userphone> Userphone);
        public bool updateUserPhoneByUserId(string userId, string phoneNumber);
        public bool saveUserWorkDayInfo(List<UserWorkDayInfo> UserWorkDayInfo);
        public object? getUserDataForSMS(string fromNumber);
        public object? getUserDataByUserId(string userId);
        public object? getUserTeamDataByUserId(string userId);
        public TeamMembersWithLocationOptions getTeamMembersWithLocationOptions(string teamId);
        public TeamMembersWithLocationOptions getTeamMembersByUserId(string userId);
        public UpdateTeamMembersResult updateTeamMembersData(UpdateUserData data);
    }
}
