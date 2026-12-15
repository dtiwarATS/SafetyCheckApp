using AreYouSafe.Common.Email;
using Microsoft.VisualBasic;
using Newtonsoft.Json;
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using TeamMember.Data.Interface;
using TeamMember.Data.Model;

namespace TeamMember.Data.Repository
{
    public class TeamMemberRepository : ITeamMember
    {
        private readonly string _dbName;
        public string connectionString { get; set; }
        public TeamMemberRepository(string DB_SERVER,string DB_NAME, string DB_USR_NAME, string DB_PASSWORD)
        {
            _dbName = DB_NAME;
            connectionString = "Server=" + DB_SERVER + ";Database=" + DB_NAME + ";User Id=" + DB_USR_NAME + ";Password=" + DB_PASSWORD + ";";
            connectionString = "Server=" + DB_SERVER + ";Initial Catalog=" + DB_NAME + ";Persist Security Info=False;User ID=" + DB_USR_NAME + ";Password=" + DB_PASSWORD + ";MultipleActiveResultSets=False;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;Max Pool Size=25;ConnectRetryCount=3;";
        }
        public UserInfo getUserInfo(string teamId)
        {
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {

                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                UserInfo u = new UserInfo();
                u.teamId = teamId;
                command.CommandText = $@"SELECT * FROM TEAM_MEMBERS WHERE TEAM_ID='" + teamId + "' AND  HAS_LICENSE = 1 ORDER BY USR_NAME";

                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataTable dtTeamUser = new DataTable();
                daTeamusers.Fill(dtTeamUser);
                List<TeamMembers> members = new List<TeamMembers>();
                foreach (DataRow drTeamUser in dtTeamUser.Rows)
                {
                    TeamMembers teamMembers = new TeamMembers();
                    teamMembers.userId = drTeamUser["USR_ID"].ToString();
                    teamMembers.userName = drTeamUser["USR_NAME"].ToString();
                    teamMembers.slackUserName = drTeamUser["SLACK_USER_NAME"].ToString();
                    teamMembers.timeZone = drTeamUser["TIME_ZONE"].ToString();
                    teamMembers.userPhone = drTeamUser["USR_PHONE"].ToString();
                    if (drTeamUser["IS_GUEST_USER"].ToString() != null && drTeamUser["IS_GUEST_USER"].ToString() != "")
                        teamMembers.isGuestUser = Convert.ToBoolean(drTeamUser["IS_GUEST_USER"].ToString());
                    else
                        teamMembers.isGuestUser = false;
                    teamMembers.HOME_ADDRESS = Convert.ToString(drTeamUser["HOME_ADDRESS"]);
                    teamMembers.HOME_ADDRESS_CITY = Convert.ToString(drTeamUser["HOME_ADDRESS_CITY"]);
                    teamMembers.HOME_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["HOME_ADDRESS_COUNTRY"]);
                    teamMembers.WORK_ADDRESS = Convert.ToString(drTeamUser["WORK_ADDRESS"]);
                    teamMembers.WORK_ADDRESS_CITY = Convert.ToString(drTeamUser["WORK_ADDRESS_CITY"]);
                    teamMembers.WORK_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["WORK_ADDRESS_COUNTRY"]);
                    teamMembers.HAS_LICENSE = Convert.ToString(drTeamUser["HAS_LICENSE"]);
                    if (drTeamUser["IS_DELETED"].ToString() != null && drTeamUser["IS_DELETED"].ToString() != "")
                        teamMembers.isDeleted = Convert.ToBoolean(drTeamUser["IS_DELETED"].ToString());
                    else
                        teamMembers.isDeleted = false;
                    members.Add(teamMembers);
                }
                u.teamMembers = members;
                command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = $@"SELECT ISNULL(USER_COUNT, 0) FROM INSTALLATION_DETAILS WHERE TEAM_ID='" + teamId + "'";
                int userCount = Convert.ToInt32(command.ExecuteScalar());
                u.userCount = userCount;
                cn.Close();
                return u;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getUserInfo), _dbName, teamId);
                cn.Close();
                return null!;
            }
        }

        public UserInfo getUserListForCron(string teamId)
        {
            try
            {
            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                    cn.Open();
                    var command = new SqlCommand();
                    command.Connection = cn;
                    UserInfo u = new UserInfo();
                    u.teamId = teamId;
                    command.CommandText = $@"SELECT * FROM TEAM_MEMBERS WHERE TEAM_ID='" + teamId + "' ORDER BY USR_NAME";

                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    List<TeamMembers> members = new List<TeamMembers>();
                    foreach (DataRow drTeamUser in dtTeamUser.Rows)
                    {
                        TeamMembers teamMembers = new TeamMembers();
                        teamMembers.userId = drTeamUser["USR_ID"].ToString();
                        teamMembers.userName = drTeamUser["USR_NAME"].ToString();
                        teamMembers.slackUserName = drTeamUser["SLACK_USER_NAME"].ToString();
                        teamMembers.timeZone = drTeamUser["TIME_ZONE"].ToString();
                        teamMembers.userPhone = drTeamUser["USR_PHONE"].ToString();
                        if (drTeamUser["IS_GUEST_USER"].ToString() != null && drTeamUser["IS_GUEST_USER"].ToString() != "")
                            teamMembers.isGuestUser = Convert.ToBoolean(drTeamUser["IS_GUEST_USER"].ToString());
                        else
                            teamMembers.isGuestUser = false;
                        teamMembers.HOME_ADDRESS = Convert.ToString(drTeamUser["HOME_ADDRESS"]);
                        teamMembers.HOME_ADDRESS_CITY = Convert.ToString(drTeamUser["HOME_ADDRESS_CITY"]);
                        teamMembers.HOME_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["HOME_ADDRESS_COUNTRY"]);
                        teamMembers.WORK_ADDRESS = Convert.ToString(drTeamUser["WORK_ADDRESS"]);
                        teamMembers.WORK_ADDRESS_CITY = Convert.ToString(drTeamUser["WORK_ADDRESS_CITY"]);
                        teamMembers.WORK_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["WORK_ADDRESS_COUNTRY"]);
                        teamMembers.HAS_LICENSE = Convert.ToString(drTeamUser["HAS_LICENSE"]);
                        if (drTeamUser["IS_DELETED"].ToString() != null && drTeamUser["IS_DELETED"].ToString() != "")
                            teamMembers.isDeleted = Convert.ToBoolean(drTeamUser["IS_DELETED"].ToString());
                        else
                            teamMembers.isDeleted = false;
                        members.Add(teamMembers);
                    }
                    u.teamMembers = members;
                    command = new SqlCommand();
                    command.Connection = cn;
                    command.CommandText = $@"SELECT ISNULL(USER_COUNT, 0) FROM INSTALLATION_DETAILS WHERE TEAM_ID='" + teamId + "'";
                    int userCount = Convert.ToInt32(command.ExecuteScalar());
                    u.userCount = userCount;
                    return u;
            }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getUserListForCron), _dbName, teamId);
                return null!;
            }
        }

        public string getFilteredTeamMembers(string teamId, string country, string city)
        {
            try
            {
                using SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                UserInfo u = new UserInfo();
                u.teamId = teamId;
                string whereClause = "TEAM_ID='" + teamId + "'";
                if (city != "")
                {
                    whereClause += $" and (WORK_ADDRESS_CITY IN ({string.Join(", ", city.Split(',').Select(city => $"'{city.Trim()}'"))}) OR HOME_ADDRESS_CITY IN ({string.Join(", ", city.Split(',').Select(city => $"'{city.Trim()}'"))}))";
                }
                else if(country != "")
                {
                    whereClause += $" and (WORK_ADDRESS_COUNTRY = '{country}' OR HOME_ADDRESS_COUNTRY = '{country}')";
                }
                command.CommandText = $@"SELECT USR_ID FROM TEAM_MEMBERS WHERE {whereClause}; SELECT USR_ID FROM TEAM_MEMBERS WHERE TEAM_ID = '{teamId}' AND IS_CONSULTANT = 1;";

                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataSet dtTeamUser = new DataSet();
                daTeamusers.Fill(dtTeamUser);
                return JsonConvert.SerializeObject(dtTeamUser, Newtonsoft.Json.Formatting.None);
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getFilteredTeamMembers), _dbName, teamId);
                return "";
            }
        }
        public object? getTeamMemberNames(List<string> userIds)
        {
            try
            {
                using SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                if (userIds.Count > 0)
                {
                    string userIdsStr = string.Join(", ", userIds.Select(s => $"'{s}'"));
                    command.CommandText = $@"SELECT USR_ID, TEAM_ID, USR_NAME
                    FROM TEAM_MEMBERS TM WHERE USR_ID IN ({userIdsStr})";
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        return JsonConvert.SerializeObject(dtTeamUser);
                    }
                }

                return null;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getTeamMemberNames), _dbName);
                return null;
            }
        }
        public bool saveTeamMembers(List<UserInfo> usrInfo)
        {
            try
            {
                bool result = true;
                SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;

                foreach (UserInfo userInfo in usrInfo)
                {
                    foreach (TeamMembers teamMembers in userInfo.teamMembers)
                    {
                        command.CommandText = $@"SELECT * FROM TEAM_MEMBERS WHERE TEAM_ID='" + userInfo.teamId + "' AND USR_ID='" + teamMembers.userId+ "'";

                        SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                        DataTable dtTeamUser = new DataTable();
                        daTeamusers.Fill(dtTeamUser);

                        if (dtTeamUser.Rows.Count== 0)
                        {
                            string userQuery = @"INSERT INTO dbo.TEAM_MEMBERS (USR_ID,USR_NAME,TEAM_ID,TIME_ZONE,IS_GUEST_USER) VALUES ";
                            userQuery += " ('" + teamMembers.userId + "','" + teamMembers.userName.Replace("'", "''") + "','" + userInfo.teamId + "', '" + teamMembers.timeZone + "', '" + teamMembers.isGuestUser + "')";
                            SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                            int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                            if (rowsAffected == 0)
                            {
                                result = false;
                            }
                        }
                    }
                }
                cn.Close();
                return result;
            }
            catch (Exception ex)
            {
                string teamId = usrInfo?.FirstOrDefault()?.teamId ?? "";
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(saveTeamMembers), _dbName, teamId);
                return false;
            }
        }
        //public bool saveuserPhoneNumber(List<Userphone> Userphone)
        //{
        //    bool result = true;
        //    SqlConnection cn = new SqlConnection(connectionString);
        //    cn.Open();
        //    var command = new SqlCommand();
        //    command.Connection = cn;

        //    foreach (Userphone Userphonee in Userphone)
        //    {
        //        var username = Userphonee.USERNAME;
        //        var phoneno = Userphonee.PHONENO;
        //        var teamid = Userphonee.TEAMID;
        //        var userid = "External"+DateTime.Now.Ticks;

        //        command.CommandText = "IF EXISTS(SELECT * FROM TEAM_MEMBERS WHERE USR_NAME='" + username.Replace("'", "''") + "') BEGIN update TEAM_MEMBERS set USR_PHONE ='" + phoneno + "' where USR_NAME ='" + username.Replace("'", "''") + "' and TEAM_ID='"+ teamid + "' END ELSE BEGIN INSERT INTO TEAM_MEMBERS(USR_ID, USR_NAME, TEAM_ID, TIME_ZONE, IS_GUEST_USER, USR_PHONE) VALUES('" + userid+"', '"+ username.Replace("'", "''") + "', '"+ teamid + "', '', 0, '"+ phoneno + "') END";
        //        SqlCommand cmdTeamExists = new SqlCommand(command.CommandText, cn);
        //        int rowsAffected = cmdTeamExists.ExecuteNonQuery();
        //        if (rowsAffected == 1)
        //        {
        //            //var userid = DateTime.Now.Ticks;
        //            //command.CommandText = "IF NOT EXISTS(SELECT * FROM TEAM_MEMBERS WHERE USR_NAME='" + username + "') BEGIN INSERT INTO TEAM_MEMBERS (USR_ID,USR_NAME,TEAM_ID,TIME_ZONE,IS_GUEST_USER,USR_PHONE) VALUES ('"+userid+"','"+ username + "','"+ teamid + "','',false,'"+ phoneno + "') END";
        //            //SqlCommand cmdTeamExistss = new SqlCommand(command.CommandText, cn);
        //            //int rowsAffectedd = cmdTeamExistss.ExecuteNonQuery();
        //            //if (rowsAffectedd == 0) { }

        //        }

        //    }
        //    cn.Close();
        //    return result;
        //}
        //public bool saveuserPhoneNumber(List<Userphone> Userphone)
        //{
        //    bool result = true;
        //    SqlConnection cn = new SqlConnection(connectionString);
        //    cn.Open();
        //    SqlTransaction transaction = cn.BeginTransaction();

        //    try
        //    {
        //        StringBuilder sqlBuilder = new StringBuilder();

        //        foreach (Userphone Userphonee in Userphone)
        //        {
        //            var userid = Userphonee.USERID;
        //            if (string.IsNullOrEmpty(userid))
        //            {
        //                userid = "External" + DateTime.Now.Ticks;
        //            }

        //            var escapedUserid = userid.Replace("'", "''");
        //            var escapedUsername = (Userphonee.USERNAME ?? "").Replace("'", "''");
        //            var escapedPhoneno = (Userphonee.PHONENO ?? "").Replace("'", "''");
        //            var escapedTeamid = (Userphonee.TEAMID ?? "").Replace("'", "''");

        //            sqlBuilder.Append($@"
        //                IF EXISTS(SELECT * FROM TEAM_MEMBERS WHERE USR_ID='{escapedUserid}' AND TEAM_ID='{escapedTeamid}')
        //                BEGIN
        //                    UPDATE TEAM_MEMBERS SET USR_PHONE ='{escapedPhoneno}' WHERE USR_ID ='{escapedUserid}' AND TEAM_ID='{escapedTeamid}'
        //                END
        //                ELSE
        //                BEGIN
        //                    INSERT INTO TEAM_MEMBERS(USR_ID, USR_NAME, TEAM_ID, TIME_ZONE, IS_GUEST_USER, USR_PHONE)
        //                    VALUES('{escapedUserid}', '{escapedUsername}', '{escapedTeamid}', '', 0, '{escapedPhoneno}')
        //                END;");
        //        }

        //        using (SqlCommand cmd = new SqlCommand(sqlBuilder.ToString(), cn, transaction))
        //        {
        //            int rowsAffected = cmd.ExecuteNonQuery();
        //            result = rowsAffected > 0;
        //        }

        //        transaction.Commit();
        //    }
        //    catch (Exception ex)
        //    {
        //        transaction.Rollback();
        //        result = false;
        //        // Log exception
        //        throw;
        //    }
        //    finally
        //    {
        //        cn.Close();
        //    }

        //    return result;
        //}

        //public bool saveuserPhoneNumber(List<Userphone> userPhones)
        //{
        //    bool result = true;
        //    int batchSize = 100; // 👈 adjust (50–200 is ideal)

        //    using (SqlConnection cn = new SqlConnection(connectionString))  
        //    {
        //        cn.Open();

        //        for (int i = 0; i < userPhones.Count; i += batchSize)
        //        {
        //            var batch = userPhones.Skip(i).Take(batchSize).ToList();

        //            using (SqlTransaction transaction = cn.BeginTransaction())
        //            {
        //                try
        //                {
        //                    foreach (var u in batch)
        //                    {
        //                        var slackUserName = string.IsNullOrEmpty(u.USERID)
        //                            ? "External" + DateTime.Now.Ticks
        //                            : u.USERID;

        //                        using (SqlCommand cmd = new SqlCommand(@"
        //                    IF EXISTS (SELECT 1 FROM TEAM_MEMBERS WHERE SLACK_USER_NAME = @SlackUser)
        //                    BEGIN
        //                        UPDATE TEAM_MEMBERS
        //                        SET USR_PHONE = @Phone,
        //                            LAST_UPDATED_BY = @UpdatedBy
        //                        WHERE SLACK_USER_NAME = @SlackUser
        //                    END
        //                    ELSE
        //                    BEGIN
        //                        INSERT INTO TEAM_MEMBERS
        //                        (USR_ID, USR_NAME, TEAM_ID, TIME_ZONE, IS_GUEST_USER, USR_PHONE)
        //                        VALUES
        //                        (@SlackUser, @Name, @TeamId, '', 0, @Phone)
        //                    END
        //                ", cn, transaction))
        //                        {
        //                            cmd.Parameters.AddWithValue("@SlackUser", slackUserName);
        //                            cmd.Parameters.AddWithValue("@Name", u.USERNAME ?? "");
        //                            cmd.Parameters.AddWithValue("@TeamId", u.TEAMID ?? "");
        //                            cmd.Parameters.AddWithValue("@Phone", u.PHONENO ?? "");
        //                            cmd.Parameters.AddWithValue("@UpdatedBy", u.UPDATEBYUSERID ?? "");

        //                            cmd.CommandTimeout = 60; // optional
        //                            cmd.ExecuteNonQuery();
        //                        }
        //                    }

        //                    transaction.Commit();
        //                }
        //                catch (Exception)
        //                {
        //                    transaction.Rollback();
        //                    result = false;
        //                    throw;
        //                }
        //            }
        //        }
        //    }

        //    return result;
        //}


        public bool saveuserPhoneNumber(List<Userphone> userPhones)
        {
            try
            {
                if (userPhones == null || userPhones.Count == 0)
                    return true;

                const int batchSize = 200;

                using (SqlConnection cn = new SqlConnection(connectionString))
                {
                    cn.Open();

                    // Create temp table once
                    using (SqlCommand createCmd = new SqlCommand(@"
                CREATE TABLE #TempUsers
                (
                    SLACK_USER_NAME NVARCHAR(200),
                    USR_NAME NVARCHAR(200),
                    TEAM_ID NVARCHAR(200),
                    USR_PHONE NVARCHAR(50),
                    UPDATED_BY NVARCHAR(200)
                )
            ", cn))
                    {
                        createCmd.ExecuteNonQuery();
                    }

                    for (int i = 0; i < userPhones.Count; i += batchSize)
                    {
                        try
                        {
                            var batch = userPhones.Skip(i).Take(batchSize).ToList();

                            // Clear temp table
                            using (SqlCommand truncateCmd = new SqlCommand(
                                "TRUNCATE TABLE #TempUsers",
                                cn))
                            {
                                truncateCmd.ExecuteNonQuery();
                            }

                            // Create DataTable
                            DataTable dt = new DataTable();

                            dt.Columns.Add("SLACK_USER_NAME");
                            dt.Columns.Add("USR_NAME");
                            dt.Columns.Add("TEAM_ID");
                            dt.Columns.Add("USR_PHONE");
                            dt.Columns.Add("UPDATED_BY");

                            foreach (var u in batch)
                            {
                                var slackUserName = string.IsNullOrWhiteSpace(u.USERID)
                                    ? "External_" + Guid.NewGuid().ToString("N")
                                    : u.USERID;

                                dt.Rows.Add(
                                    slackUserName,
                                    u.USERNAME ?? "",
                                    u.TEAMID ?? "",
                                    u.PHONENO ?? "",
                                    u.UPDATEBYUSERID ?? ""
                                );
                            }

                            // Bulk insert
                            using (SqlBulkCopy bulkCopy = new SqlBulkCopy(cn))
                            {
                                bulkCopy.DestinationTableName = "#TempUsers";
                                bulkCopy.BatchSize = batchSize;
                                bulkCopy.BulkCopyTimeout = 120;

                                bulkCopy.WriteToServer(dt);
                            }

                            // UPDATE existing users
                            using (SqlCommand updateCmd = new SqlCommand(@"
                        UPDATE TM
                        SET
                            TM.USR_PHONE = TU.USR_PHONE,
                            TM.LAST_UPDATED_BY = TU.UPDATED_BY
                        FROM TEAM_MEMBERS TM
                        INNER JOIN #TempUsers TU
                            ON TM.SLACK_USER_NAME = TU.SLACK_USER_NAME
                            AND TM.TEAM_ID = TU.TEAM_ID
                        WHERE ISNULL(TM.USR_PHONE,'') <> ISNULL(TU.USR_PHONE,'')
                    ", cn))
                            {
                                updateCmd.CommandTimeout = 120;
                                updateCmd.ExecuteNonQuery();
                            }

                            // INSERT new users
                            using (SqlCommand insertCmd = new SqlCommand(@"
                        INSERT INTO TEAM_MEMBERS
                        (
                            USR_ID,
                            USR_NAME,
                            TEAM_ID,
                            TIME_ZONE,
                            IS_GUEST_USER,
                            USR_PHONE,
                            SLACK_USER_NAME
                        )
                        SELECT
                            TU.SLACK_USER_NAME,
                            TU.USR_NAME,
                            TU.TEAM_ID,
                            '',
                            0,
                            TU.USR_PHONE,
                            TU.SLACK_USER_NAME
                        FROM #TempUsers TU
                        WHERE NOT EXISTS
                        (
                            SELECT 1
                            FROM TEAM_MEMBERS TM
                            WHERE TM.SLACK_USER_NAME = TU.SLACK_USER_NAME
                        )
                    ", cn))
                            {
                                insertCmd.CommandTimeout = 120;
                                insertCmd.ExecuteNonQuery();
                            }
                        }
                        catch (Exception ex)
                        {
                            RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(saveuserPhoneNumber), _dbName);
                            Console.WriteLine($"Batch Error: {ex.Message}");
                            continue;
                        }
                    }
                }

                return true;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(saveuserPhoneNumber), _dbName);
                Console.WriteLine($"Main Error: {ex.Message}");
                return false;
            }
        }
        public bool updateUserPhoneByUserId(string userId, string phoneNumber)
        {
            try
            {
                bool result = false;
                SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = @"UPDATE TEAM_MEMBERS SET USR_PHONE = @PhoneNumber WHERE USR_ID = @UserId";
                command.Parameters.AddWithValue("@UserId", userId);
                string phoneValue = phoneNumber!="null"? phoneNumber : "";
                command.Parameters.AddWithValue("@PhoneNumber", phoneValue);

                int rowsAffected = command.ExecuteNonQuery();
                if (rowsAffected > 0)
                {
                    result = true;
                }
                cn.Close();
                return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(updateUserPhoneByUserId), _dbName, userId: userId);
                return false;
            }
        }

        public void assignLicensesToUsers(string[] UserIds, string TeamId)
        {
            try
            {
                SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                string quoted = string.Join(",", UserIds.Select(s => $"\'{s}\'"));
                command.CommandText = $"update TEAM_MEMBERS set HAS_LICENSE = 1 where TEAM_ID = '{TeamId}' AND USR_ID IN ({quoted}); update TEAM_MEMBERS set HAS_LICENSE = 0 WHERE TEAM_ID = '{TeamId}' AND USR_ID NOT IN ({quoted})";
                SqlCommand cmdTeamExists = new SqlCommand(command.CommandText, cn);
                cmdTeamExists.ExecuteNonQuery();
                cn.Close();
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(assignLicensesToUsers), _dbName, TeamId);
            }
        }

        public bool saveUserWorkDayInfo(List<UserWorkDayInfo> UserWorkDayInfo)
        {
            try
            {
            if (UserWorkDayInfo == null || UserWorkDayInfo.Count == 0)
                return true;

            bool result = true;
            const int batchSize = 100;

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                for (int i = 0; i < UserWorkDayInfo.Count; i += batchSize)
                {
                    var batch = UserWorkDayInfo.Skip(i).Take(batchSize).ToList();
                    SqlTransaction transaction = cn.BeginTransaction();

                    try
                    {
                        StringBuilder sqlBuilder = new StringBuilder();

                        foreach (UserWorkDayInfo workDayInfo in batch)
                        {
                            string USERNAME = workDayInfo.USERNAME ?? "";
                            string PHONENO = workDayInfo.PHONENO ?? "";
                            string TEAMID = workDayInfo.TEAMID ?? "";
                            string WORK_ADDRESS = workDayInfo.WORK_ADDRESS ?? "";
                            string WORK_ADDRESS_CITY = workDayInfo.WORK_ADDRESS_CITY ?? "";
                            string WORK_ADDRESS_COUNTRY = workDayInfo.WORK_ADDRESS_COUNTRY ?? "";
                            string HOME_ADDRESS = workDayInfo.HOME_ADDRESS ?? "";
                            string HOME_ADDRESS_CITY = workDayInfo.HOME_ADDRESS_CITY ?? "";
                            string HOME_ADDRESS_COUNTRY = workDayInfo.HOME_ADDRESS_COUNTRY ?? "";
                            bool IS_CONSULTANT = workDayInfo.IS_CONSULTANT;

                            // Escape single quotes
                            string escapedUsername = USERNAME.Replace("'", "''");
                            string escapedPhoneno = PHONENO.Replace("'", "''");
                            string escapedTeamid = TEAMID.Replace("'", "''");
                            string escapedWorkAddress = WORK_ADDRESS.Replace("'", "''");
                            string escapedWorkAddressCity = WORK_ADDRESS_CITY.Replace("'", "''");
                            string escapedWorkAddressCountry = WORK_ADDRESS_COUNTRY.Replace("'", "''");
                            string escapedHomeAddress = HOME_ADDRESS.Replace("'", "''");
                            string escapedHomeAddressCity = HOME_ADDRESS_CITY.Replace("'", "''");
                            string escapedHomeAddressCountry = HOME_ADDRESS_COUNTRY.Replace("'", "''");

                            sqlBuilder.Append($@"
                                UPDATE TEAM_MEMBERS 
                                SET USR_PHONE = '{escapedPhoneno}',
                                    WORK_ADDRESS = '{escapedWorkAddress}',
                                    WORK_ADDRESS_CITY = '{escapedWorkAddressCity}',
                                    WORK_ADDRESS_COUNTRY = '{escapedWorkAddressCountry}',
                                    HOME_ADDRESS = '{escapedHomeAddress}',
                                    HOME_ADDRESS_CITY = '{escapedHomeAddressCity}',
                                    HOME_ADDRESS_COUNTRY = '{escapedHomeAddressCountry}',
                                    IS_CONSULTANT = '{IS_CONSULTANT}',
                                    LAST_UPDATED_BY='WorkDayCronJob'
                                WHERE SLACK_USER_NAME = '{escapedUsername}' AND TEAM_ID = '{escapedTeamid}';");
                        }

                        using (SqlCommand cmd = new SqlCommand(sqlBuilder.ToString(), cn, transaction))
                        {
                            cmd.CommandTimeout = 60; // Set timeout to 60 seconds per batch
                            int rowsAffected = cmd.ExecuteNonQuery();
                        }

                        transaction.Commit();
                    }
                    catch (Exception ex)
                    {
                        RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(saveUserWorkDayInfo), _dbName);
                        transaction.Rollback();
                        result = false;
                        Console.WriteLine($"Error processing batch starting at index {i}: {ex.Message}");
                    }
                }
            }

            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(saveUserWorkDayInfo), _dbName);
                return false;
            }
        }

        public object? getUserDataForSMS(string phoneNumber)
        {
            try
            {
                using SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                if(phoneNumber != "")
                {
                    command.CommandText = $@"SELECT USR_ID, TEAM_ID, USR_NAME, 
                    (SELECT TOP 1 ID FROM INCIDENT I WHERE I.TEAM_ID = TM.TEAM_ID ORDER BY CREATED_DATE DESC) AS EVENT_ID
                    FROM TEAM_MEMBERS TM WHERE REPLACE(TRANSLATE(usr_phone, '()- ', '####'), '#', '')  = '" + phoneNumber + "'";
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        return JsonConvert.SerializeObject(dtTeamUser.Rows[0]);
                    }
                }

                return null;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getUserDataForSMS), _dbName);
                return null;
            }
        }
        public object? getUserDataByUserId(string userId)
        {
            try
            {
                using SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                if (userId != "")
                {
                    command.CommandText = $@"SELECT USR_ID, TEAM_ID, USR_NAME, USR_PHONE FROM TEAM_MEMBERS TM WHERE USR_ID = '"+ userId +"'";
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        return JsonConvert.SerializeObject(dtTeamUser.Rows[0]);
                    }
                }

                return null;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getUserDataByUserId), _dbName, userId: userId);
                return null;
            }
        }

        public object? getUserTeamDataByUserId(string userId)
        {
            try
            {
                using SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                if (userId != "")
                {
                    command.CommandText = $@"SELECT *
                    FROM INSTALLATION_DETAILS i
                    WHERE
                        i.USR_ID = @UserId
                        OR (
                            ISJSON(i.SUPER_USRS) = 1
                            AND EXISTS (
                                SELECT 1
                                FROM OPENJSON(i.SUPER_USRS)
                                WITH (userid NVARCHAR(100) '$.userid') su
                                WHERE su.userid = @UserId
                            )
                        )";
                    command.Parameters.AddWithValue("@UserId", userId);
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        return JsonConvert.SerializeObject(dtTeamUser);
                    }
                }

                return null;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getUserTeamDataByUserId), _dbName, userId: userId);
                return null;
            }
        }

        public TeamMembersWithLocationOptions getTeamMembersWithLocationOptions(string teamId)
        {
            TeamMembersWithLocationOptions result = new TeamMembersWithLocationOptions();
            result.teamId = teamId;
            result.teamMembers = new List<TeamMembers>();

            try
            {
            SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = $@"SELECT * FROM TEAM_MEMBERS WHERE TEAM_ID='" + teamId + "' AND HAS_LICENSE = 1 ORDER BY USR_NAME";

                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataTable dtTeamUser = new DataTable();
                daTeamusers.Fill(dtTeamUser);

                foreach (DataRow drTeamUser in dtTeamUser.Rows)
                {
                    TeamMembers teamMembers = new TeamMembers();
                    teamMembers.userId = drTeamUser["USR_ID"].ToString();
                    teamMembers.userName = drTeamUser["USR_NAME"].ToString();
                    teamMembers.slackUserName = drTeamUser["SLACK_USER_NAME"].ToString();
                    teamMembers.timeZone = drTeamUser["TIME_ZONE"].ToString();
                    teamMembers.userPhone = drTeamUser["USR_PHONE"].ToString();
                    if (drTeamUser["IS_GUEST_USER"].ToString() != null && drTeamUser["IS_GUEST_USER"].ToString() != "")
                        teamMembers.isGuestUser = Convert.ToBoolean(drTeamUser["IS_GUEST_USER"].ToString());
                    else
                        teamMembers.isGuestUser = false;
                    teamMembers.HOME_ADDRESS = Convert.ToString(drTeamUser["HOME_ADDRESS"]);
                    teamMembers.HOME_ADDRESS_CITY = Convert.ToString(drTeamUser["HOME_ADDRESS_CITY"]);
                    teamMembers.HOME_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["HOME_ADDRESS_COUNTRY"]);
                    teamMembers.WORK_ADDRESS = Convert.ToString(drTeamUser["WORK_ADDRESS"]);
                    teamMembers.WORK_ADDRESS_CITY = Convert.ToString(drTeamUser["WORK_ADDRESS_CITY"]);
                    teamMembers.WORK_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["WORK_ADDRESS_COUNTRY"]);
                    teamMembers.HAS_LICENSE = Convert.ToString(drTeamUser["HAS_LICENSE"]);
                    if (drTeamUser["IS_DELETED"].ToString() != null && drTeamUser["IS_DELETED"].ToString() != "")
                        teamMembers.isDeleted = Convert.ToBoolean(drTeamUser["IS_DELETED"].ToString());
                    else
                        teamMembers.isDeleted = false;

                    result.teamMembers.Add(teamMembers);
                }

                cn.Close();
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getTeamMembersWithLocationOptions), _dbName, teamId);
            }

            return result;
        }

        public TeamMembersWithLocationOptions getTeamMembersByUserId(string userId)
        {
            TeamMembersWithLocationOptions result = new TeamMembersWithLocationOptions();
            result.teamMembers = new List<TeamMembers>();

            try
            {
            SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                
                // First, find all TEAM_IDs from INSTALLATION_DETAILS based on user ID (user can have multiple installations)
                command.CommandText = @"SELECT DISTINCT TEAM_ID FROM INSTALLATION_DETAILS WHERE USR_ID = @UserId";
                command.Parameters.AddWithValue("@UserId", userId);
                SqlDataAdapter daInstallation = new SqlDataAdapter(command);
                DataTable dtInstallation = new DataTable();
                daInstallation.Fill(dtInstallation);

                if (dtInstallation.Rows.Count == 0)
                {
                    cn.Close();
                    return result; // No team found for this user ID
                }

                // Get all team IDs
                List<string> teamIds = dtInstallation.AsEnumerable()
                    .Select(row => row["TEAM_ID"].ToString())
                    .ToList();

                // Set the first team ID (or could be comma-separated if needed)
                result.teamId = teamIds.Count > 0 ? teamIds[0] : "";

                // Build IN clause for multiple teams
                string teamIdsStr = string.Join(", ", teamIds.Select(t => $"'{t}'"));

                // Now get all team members from all teams
                command.Parameters.Clear();
                command.CommandText = $@"SELECT * FROM TEAM_MEMBERS WHERE TEAM_ID IN ({teamIdsStr}) AND HAS_LICENSE = 1 ORDER BY TEAM_ID, USR_NAME";

                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataTable dtTeamUser = new DataTable();
                daTeamusers.Fill(dtTeamUser);

                foreach (DataRow drTeamUser in dtTeamUser.Rows)
                {
                    TeamMembers teamMembers = new TeamMembers();
                    teamMembers.userId = drTeamUser["USR_ID"].ToString();
                    teamMembers.userName = drTeamUser["USR_NAME"].ToString();
                    teamMembers.slackUserName = drTeamUser["SLACK_USER_NAME"].ToString();
                    teamMembers.timeZone = drTeamUser["TIME_ZONE"].ToString();
                    teamMembers.userPhone = drTeamUser["USR_PHONE"].ToString();
                    if (drTeamUser["IS_GUEST_USER"].ToString() != null && drTeamUser["IS_GUEST_USER"].ToString() != "")
                        teamMembers.isGuestUser = Convert.ToBoolean(drTeamUser["IS_GUEST_USER"].ToString());
                    else
                        teamMembers.isGuestUser = false;
                    teamMembers.HOME_ADDRESS = Convert.ToString(drTeamUser["HOME_ADDRESS"]);
                    teamMembers.HOME_ADDRESS_CITY = Convert.ToString(drTeamUser["HOME_ADDRESS_CITY"]);
                    teamMembers.HOME_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["HOME_ADDRESS_COUNTRY"]);
                    teamMembers.WORK_ADDRESS = Convert.ToString(drTeamUser["WORK_ADDRESS"]);
                    teamMembers.WORK_ADDRESS_CITY = Convert.ToString(drTeamUser["WORK_ADDRESS_CITY"]);
                    teamMembers.WORK_ADDRESS_COUNTRY = Convert.ToString(drTeamUser["WORK_ADDRESS_COUNTRY"]);
                    teamMembers.HAS_LICENSE = Convert.ToString(drTeamUser["HAS_LICENSE"]);
                    if (drTeamUser["IS_DELETED"].ToString() != null && drTeamUser["IS_DELETED"].ToString() != "")
                        teamMembers.isDeleted = Convert.ToBoolean(drTeamUser["IS_DELETED"].ToString());
                    else
                        teamMembers.isDeleted = false;

                    result.teamMembers.Add(teamMembers);
                }

                cn.Close();
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(getTeamMembersByUserId), _dbName, userId: userId);
            }

            return result;
        }

        public UpdateTeamMembersResult updateTeamMembersData(UpdateUserData data)
        {
            var result = new UpdateTeamMembersResult { success = true };
            string teamId = data.teamId;

            try
            {
            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                #region BULK INSERT

                if (data.toBeAddedMembers != null && data.toBeAddedMembers.Count > 0)
                {
                    using (SqlCommand cmd = new SqlCommand(@"
                        INSERT INTO TEAM_MEMBERS (USR_ID, USR_NAME, SLACK_USER_NAME, TEAM_ID, TIME_ZONE, IS_GUEST_USER, IS_DELETED)
                        VALUES (@USR_ID, @USR_NAME, @SLACK_USER_NAME, @TEAM_ID, @TIME_ZONE, @IS_GUEST_USER, @IS_DELETED)", cn))
                    {
                        cmd.Parameters.Add("@USR_ID", SqlDbType.NVarChar, 100);
                        cmd.Parameters.Add("@USR_NAME", SqlDbType.NVarChar, 200);
                        cmd.Parameters.Add("@SLACK_USER_NAME", SqlDbType.NVarChar, 200);
                        cmd.Parameters.Add("@TEAM_ID", SqlDbType.NVarChar, 100);
                        cmd.Parameters.Add("@TIME_ZONE", SqlDbType.NVarChar, 100);
                        cmd.Parameters.Add("@IS_GUEST_USER", SqlDbType.Bit);
                        cmd.Parameters.Add("@IS_DELETED", SqlDbType.Bit);

                        foreach (var user in data.toBeAddedMembers)
                        {
                            try
                            {
                                cmd.Parameters["@USR_ID"].Value = user.userId;
                                cmd.Parameters["@USR_NAME"].Value = user.userName ?? (object)DBNull.Value;
                                cmd.Parameters["@SLACK_USER_NAME"].Value = user.slackUserName ?? (object)DBNull.Value;
                                cmd.Parameters["@TEAM_ID"].Value = teamId;
                                cmd.Parameters["@TIME_ZONE"].Value = user.timeZone ?? (object)DBNull.Value;
                                cmd.Parameters["@IS_GUEST_USER"].Value = user.isGuestUser;
                                cmd.Parameters["@IS_DELETED"].Value = user.isDeleted;

                                cmd.ExecuteNonQuery();
                                result.addedCount++;
                            }
                            catch (Exception ex)
                            {
                                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(updateTeamMembersData), _dbName, teamId, user.userId);
                                result.success = false;
                                result.failures.Add(new FailedMemberOperation
                                {
                                    userId = user.userId,
                                    operation = "insert",
                                    errorMessage = ex.Message
                                });
                            }
                        }
                    }
                }

                #endregion

                #region BULK UPDATE VIA TEMP TABLE

                if (data.toBeUpdatedMembers != null && data.toBeUpdatedMembers.Count > 0)
                {
                    SqlTransaction updateTxn = cn.BeginTransaction();
                    try
                    {
                        using (SqlCommand createTemp = new SqlCommand(@"
                            CREATE TABLE #TempUpdates (
                                USR_ID NVARCHAR(100),
                                USR_NAME NVARCHAR(200),
                                SLACK_USER_NAME NVARCHAR(200),
                                TEAM_ID NVARCHAR(100),
                                TIME_ZONE NVARCHAR(100),
                                IS_GUEST_USER BIT,
                                IS_DELETED BIT,
                                LAST_UPDATED_BY NVARCHAR(100)
                            )", cn, updateTxn))
                        {
                            createTemp.ExecuteNonQuery();
                        }

                        DataTable dt = new DataTable();
                        dt.Columns.Add("USR_ID", typeof(string));
                        dt.Columns.Add("USR_NAME", typeof(string));
                        dt.Columns.Add("SLACK_USER_NAME", typeof(string));
                        dt.Columns.Add("TEAM_ID", typeof(string));
                        dt.Columns.Add("TIME_ZONE", typeof(string));
                        dt.Columns.Add("IS_GUEST_USER", typeof(bool));
                        dt.Columns.Add("IS_DELETED", typeof(bool));
                        dt.Columns.Add("LAST_UPDATED_BY", typeof(string));

                        foreach (var user in data.toBeUpdatedMembers)
                        {
                            dt.Rows.Add(
                                user.userId,
                                user.userName,
                                user.slackUserName,
                                teamId,
                                user.timeZone,
                                user.isGuestUser,
                                user.isDeleted,
                                "UserSyncCronJob"
                            );
                        }

                        using (SqlBulkCopy bulkCopy = new SqlBulkCopy(cn, SqlBulkCopyOptions.Default, updateTxn))
                        {
                            bulkCopy.DestinationTableName = "#TempUpdates";
                            bulkCopy.WriteToServer(dt);
                        }

                        int rowsAffected;
                        using (SqlCommand updateCmd = new SqlCommand(@"
                            UPDATE TM
                            SET TM.USR_NAME = T.USR_NAME,
                                TM.SLACK_USER_NAME = T.SLACK_USER_NAME,
                                TM.TIME_ZONE = T.TIME_ZONE,
                                TM.IS_GUEST_USER = T.IS_GUEST_USER,
                                TM.IS_DELETED = T.IS_DELETED,
                                TM.LAST_UPDATED_BY=T.LAST_UPDATED_BY,
                                TM.HAS_LICENSE = CASE WHEN T.IS_DELETED = 1 THEN 0 ELSE TM.HAS_LICENSE END
                            FROM TEAM_MEMBERS TM
                            INNER JOIN #TempUpdates T
                                ON TM.USR_ID = T.USR_ID AND TM.TEAM_ID = T.TEAM_ID", cn, updateTxn))
                        {
                            updateCmd.CommandTimeout = 120;
                            rowsAffected = updateCmd.ExecuteNonQuery();
                        }

                        result.updatedCount = rowsAffected;

                        if (rowsAffected < data.toBeUpdatedMembers.Count)
                        {
                            using (SqlCommand findMissing = new SqlCommand(@"
                                SELECT T.USR_ID
                                FROM #TempUpdates T
                                LEFT JOIN TEAM_MEMBERS TM
                                    ON TM.USR_ID = T.USR_ID AND TM.TEAM_ID = T.TEAM_ID
                                WHERE TM.USR_ID IS NULL", cn, updateTxn))
                            {
                                using (SqlDataReader reader = findMissing.ExecuteReader())
                                {
                                    while (reader.Read())
                                    {
                                        result.failures.Add(new FailedMemberOperation
                                        {
                                            userId = reader.GetString(0),
                                            operation = "update",
                                            errorMessage = "No matching record found in TEAM_MEMBERS"
                                        });
                                    }
                                }
                            }
                        }

                        updateTxn.Commit();

                        if (result.failures.Count > 0)
                            result.success = false;
                    }
                    catch (Exception ex)
                    {
                        RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(updateTeamMembersData), _dbName, teamId);
                        updateTxn.Rollback();
                        result.success = false;
                        foreach (var user in data.toBeUpdatedMembers)
                        {
                            result.failures.Add(new FailedMemberOperation
                            {
                                userId = user.userId,
                                operation = "update",
                                errorMessage = ex.Message
                            });
                        }
                    }
                }

                #endregion
            }

            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(TeamMemberRepository), nameof(updateTeamMembersData), _dbName, teamId);
                result.success = false;
                return result;
            }
        }
    }
}
