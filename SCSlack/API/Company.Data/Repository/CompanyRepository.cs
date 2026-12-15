using AreYouSafe.Common.Email;
using Company.Data.Interface;
using Company.Data.Model;
using System;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Diagnostics;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Tasks;
using System.Xml;
using System.Xml.Linq;

namespace Company.Data.Repository
{
    public class CompanyRepository:ICompany
    {
        private readonly string _dbName;
        public string connectionString { get; set; }
        public CompanyRepository(string DB_SERVER, string DB_NAME, string DB_USR_NAME, string DB_PASSWORD)
        {
            _dbName = DB_NAME;
            connectionString = "Server="+ DB_SERVER + ";Database=" + DB_NAME + ";User Id=" + DB_USR_NAME + ";Password=" + DB_PASSWORD + ";";
            connectionString = "Server="+ DB_SERVER + ";Initial Catalog=" + DB_NAME + ";Persist Security Info=False;User ID=" + DB_USR_NAME + ";Password=" + DB_PASSWORD + ";MultipleActiveResultSets=False;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;Max Pool Size=25;ConnectRetryCount=3;";
        }
        public List<Companies> getTeamsForReminders()
        {
            try
            {
            List<Companies> teams = new List<Companies>();
            using (var connection = new SqlConnection(connectionString))
            {
                connection.Open();
                using (var command = new SqlCommand())
                {
                    command.Connection = connection;
                    command.CommandText = $"SELECT TEAM_ID,TEAM_NAME,USR_ID,USR_NAME,ACCESS_TOKEN,BOT_USR_ID,BOT_ACCESS_TOKEN," +
                        $"SUPER_USRS,IS_DISABLED,SEND_IN_SLACK, SEND_SMS, SEND_REMINDERS, REMINDER_COUNT, REMINDER_PERIOD, " +
                        $"SEND_OG_MSG_VIA, SEND_FOLLOWUP_MSG_VIA, APP_ID,IsSingleResponseLinkInSMS FROM " +
                        // One entry per team (its newest row with reminders on). A team can have several install
                        // rows with the same team-level settings; without this the follow-up job would process
                        // (and remind) the same team once per row.
                        $"(SELECT *, ROW_NUMBER() OVER (PARTITION BY TEAM_ID ORDER BY INSTALLATION_DETAILS_ID DESC) AS TEAM_ROW_NO " +
                        $"FROM INSTALLATION_DETAILS WHERE SEND_REMINDERS = 1) r WHERE r.TEAM_ROW_NO = 1 ";
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    connection.Close();
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        foreach (DataRow row in dtTeamUser.Rows)
                        {
                            Companies team = new Companies();
                            team.team_name = row["TEAM_NAME"].ToString();
                            team.team_id = row["TEAM_ID"].ToString();
                            team.user_id = row["USR_ID"].ToString();
                            team.user_name = row["USR_NAME"].ToString();
                            team.access_token = row["ACCESS_TOKEN"].ToString();
                            team.bot_user_id = row["BOT_USR_ID"].ToString();
                            team.bot_access_token = row["BOT_ACCESS_TOKEN"].ToString();
                            team.superUsers = row["SUPER_USRS"].ToString();
                            if (row["IS_DISABLED"].ToString() != "")
                                team.isDisabled = Convert.ToBoolean(row["IS_DISABLED"].ToString());
                            //if (row["SEND_IN_SLACK"].ToString() != "")
                            //    team.sendInSlack = Convert.ToBoolean(row["SEND_IN_SLACK"].ToString());
                            //if (row["SEND_SMS"].ToString() != "")
                            //    team.sendSMS = Convert.ToBoolean(row["SEND_SMS"].ToString());
                            if (row["SEND_REMINDERS"].ToString() != "")
                                team.sendReminders = Convert.ToBoolean(row["SEND_REMINDERS"].ToString());
                            team.sendOgMsgVia = row["SEND_OG_MSG_VIA"].ToString();
                            team.sendFollowupMsgVia = row["SEND_FOLLOWUP_MSG_VIA"].ToString();
                            team.reminderCount = Convert.ToInt16(row["REMINDER_COUNT"].ToString());
                            team.reminderPeriod = Convert.ToInt16(row["REMINDER_PERIOD"].ToString());
                            team.useSingleSmsLinkInSms = Convert.ToBoolean(row["IsSingleResponseLinkInSMS"].ToString());
                            teams.Add(team);
                        }
                    }
                }
            }
            return teams;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(getTeamsForReminders), _dbName, "", "");
                return new List<Companies>();
            }
        }
        public Companies getCompaniesData(string teamId,string userId, bool teamLevel = false)
        {
            try
            {
            Companies team = new Companies();

            using (var connection = new SqlConnection(connectionString))
            {
                connection.Open();
                using (var command = new SqlCommand())
                {
                    command.Connection = connection;
                    SqlDataAdapter daTeamusers;
                    DataTable dtTeamUser;
                    if (teamLevel)
                    {
                        // Team-level read: always the newest install row of the team, independent of who is asking.
                        // Teams with several install rows (multiple admins installed the app) otherwise get a different
                        // row per user, which made settings look different per admin and saves get skipped.
                        // INSTALLER_IDS lists every installer so the bot can treat all of them as admins.
                        // Button texts are read per team (latest saved value).
                        command.CommandText = @"SELECT TOP 1 id.TEAM_ID,id.TEAM_NAME,id.USR_ID,id.USR_NAME,id.ACCESS_TOKEN,id.BOT_USR_ID,id.IsSingleResponseLinkInSMS,id.BOT_ACCESS_TOKEN,id.SUPER_USRS,id.IS_DISABLED,id.SEND_IN_SLACK, id.SEND_SMS,id.BILLING_USAGE_DETAILS,id.USER_COUNT, id.SEND_OG_MSG_VIA, id.SEND_FOLLOWUP_MSG_VIA, id.SEND_REMINDERS, id.REMINDER_COUNT, id.REMINDER_PERIOD, id.APP_ID,id.INSTALLATION_DATE + 45 AS EXPIRY_DATE, id.ENABLE_WORKDAY_INTEGRATION,
                                sui1.SETTINGS_VALUE AS Safe_Btn_Text, sui2.SETTINGS_VALUE AS Assistance_Btn_Text, sui3.SETTINGS_VALUE AS Nearby_Btn_Text, id.SUBSCRIPTION_END_DATE,
                                (SELECT STRING_AGG(x.USR_ID, ',') FROM INSTALLATION_DETAILS x WHERE x.TEAM_ID = id.TEAM_ID) AS INSTALLER_IDS
                            FROM INSTALLATION_DETAILS id
                            OUTER APPLY (SELECT TOP 1 s.SETTINGS_VALUE FROM USR_UI_SETTINGS s WHERE s.TEAM_ID = id.TEAM_ID AND s.SETTINGS_NAME = 'Safe_Btn_text' ORDER BY s.DATE_TIME_STAMP DESC) sui1
                            OUTER APPLY (SELECT TOP 1 s.SETTINGS_VALUE FROM USR_UI_SETTINGS s WHERE s.TEAM_ID = id.TEAM_ID AND s.SETTINGS_NAME = 'Assistance_Btn_text' ORDER BY s.DATE_TIME_STAMP DESC) sui2
                            OUTER APPLY (SELECT TOP 1 s.SETTINGS_VALUE FROM USR_UI_SETTINGS s WHERE s.TEAM_ID = id.TEAM_ID AND s.SETTINGS_NAME = 'Nearby_Btn_text' ORDER BY s.DATE_TIME_STAMP DESC) sui3
                            WHERE id.TEAM_ID = @teamId
                            ORDER BY id.INSTALLATION_DETAILS_ID DESC";
                        command.Parameters.AddWithValue("@teamId", teamId ?? "");
                        daTeamusers = new SqlDataAdapter(command);
                        dtTeamUser = new DataTable();
                        daTeamusers.Fill(dtTeamUser);
                    }
                    else
                    {
                    command.CommandText = $"SELECT TOP 1 id.TEAM_ID,id.TEAM_NAME,id.USR_ID,id.USR_NAME,id.ACCESS_TOKEN,id.BOT_USR_ID,id.IsSingleResponseLinkInSMS,id.BOT_ACCESS_TOKEN,id.SUPER_USRS,id.IS_DISABLED,id.SEND_IN_SLACK, id.SEND_SMS,id.BILLING_USAGE_DETAILS,id.USER_COUNT, id.SEND_OG_MSG_VIA, id.SEND_FOLLOWUP_MSG_VIA, id.SEND_REMINDERS, id.REMINDER_COUNT, id.REMINDER_PERIOD, id.APP_ID,id.INSTALLATION_DATE + 45 AS EXPIRY_DATE, id.ENABLE_WORKDAY_INTEGRATION, sui1.SETTINGS_VALUE AS Safe_Btn_Text,sui2.SETTINGS_VALUE AS Assistance_Btn_Text,sui3.SETTINGS_VALUE AS Nearby_Btn_Text, id.SUBSCRIPTION_END_DATE FROM INSTALLATION_DETAILS id LEFT JOIN USR_UI_SETTINGS sui1 ON id.TEAM_ID = sui1.TEAM_ID AND id.USR_ID = sui1.USR_ID AND sui1.SETTINGS_NAME = 'Safe_Btn_text' LEFT JOIN USR_UI_SETTINGS sui2 ON id.TEAM_ID = sui2.TEAM_ID AND id.USR_ID = sui2.USR_ID AND sui2.SETTINGS_NAME = 'Assistance_Btn_text' LEFT JOIN USR_UI_SETTINGS sui3 ON id.TEAM_ID = sui3.TEAM_ID AND id.USR_ID = sui3.USR_ID AND sui3.SETTINGS_NAME = 'Nearby_Btn_text' WHERE id.TEAM_ID='{teamId}' AND (id.USR_ID='{userId}' OR  id.SUPER_USRS like '%\"{userId}\"%' ) ORDER BY id.INSTALLATION_DETAILS_ID DESC ";
                    daTeamusers = new SqlDataAdapter(command);
                    dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    if (dtTeamUser.Rows.Count <= 0)
                    {
                        command.CommandText = $"SELECT TOP 1 id.TEAM_ID,id.TEAM_NAME,id.USR_ID,id.USR_NAME,id.ACCESS_TOKEN,id.BOT_USR_ID,id.IsSingleResponseLinkInSMS,id.BOT_ACCESS_TOKEN,id.SUPER_USRS,id.IS_DISABLED,id.SEND_IN_SLACK, id.SEND_SMS,id.BILLING_USAGE_DETAILS,id.USER_COUNT, id.SEND_OG_MSG_VIA, id.SEND_FOLLOWUP_MSG_VIA, id.SEND_REMINDERS, id.REMINDER_COUNT, id.REMINDER_PERIOD, id.APP_ID,id.INSTALLATION_DATE+45 AS EXPIRY_DATE, id.ENABLE_WORKDAY_INTEGRATION, sui1.SETTINGS_VALUE AS Safe_Btn_Text,sui2.SETTINGS_VALUE AS Assistance_Btn_Text,sui3.SETTINGS_VALUE AS Nearby_Btn_Text, id.SUBSCRIPTION_END_DATE FROM INSTALLATION_DETAILS id LEFT JOIN USR_UI_SETTINGS sui1 ON id.TEAM_ID = sui1.TEAM_ID AND id.USR_ID = sui1.USR_ID AND sui1.SETTINGS_NAME = 'Safe_Btn_text' LEFT JOIN USR_UI_SETTINGS sui2 ON id.TEAM_ID = sui2.TEAM_ID AND id.USR_ID = sui2.USR_ID AND sui2.SETTINGS_NAME = 'Assistance_Btn_text' LEFT JOIN USR_UI_SETTINGS sui3 ON id.TEAM_ID = sui3.TEAM_ID AND id.USR_ID = sui3.USR_ID AND sui3.SETTINGS_NAME = 'Nearby_Btn_text' WHERE id.TEAM_ID='{teamId}' ORDER BY id.INSTALLATION_DETAILS_ID DESC ";
                        daTeamusers = new SqlDataAdapter(command);
                        dtTeamUser = new DataTable();
                        daTeamusers.Fill(dtTeamUser);
                    }
                    }
                    connection.Close();
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        DateTime subscriptionEndDate;
                        string subscriptionEndDateStr = dtTeamUser.Rows[0]["SUBSCRIPTION_END_DATE"]?.ToString();
                        string expiryDateStr = dtTeamUser.Rows[0]["EXPIRY_DATE"]?.ToString();

                        team.team_name = dtTeamUser.Rows[0]["TEAM_NAME"].ToString();
                        team.team_id = dtTeamUser.Rows[0]["TEAM_ID"].ToString();
                        team.user_id = dtTeamUser.Rows[0]["USR_ID"].ToString();
                        team.user_name = dtTeamUser.Rows[0]["USR_NAME"].ToString();
                        team.access_token = dtTeamUser.Rows[0]["ACCESS_TOKEN"].ToString();
                        team.bot_user_id = dtTeamUser.Rows[0]["BOT_USR_ID"].ToString();
                        team.bot_access_token = dtTeamUser.Rows[0]["BOT_ACCESS_TOKEN"].ToString();
                        team.superUsers = dtTeamUser.Rows[0]["SUPER_USRS"].ToString();
                        if (dtTeamUser.Rows[0]["IS_DISABLED"].ToString()!="")
                            team.isDisabled= Convert.ToBoolean(dtTeamUser.Rows[0]["IS_DISABLED"].ToString());
                        //if (dtTeamUser.Rows[0]["SEND_IN_SLACK"].ToString() != "")
                        //    team.sendInSlack = Convert.ToBoolean(dtTeamUser.Rows[0]["SEND_IN_SLACK"].ToString());
                        //if (dtTeamUser.Rows[0]["SEND_SMS"].ToString() != "")
                        //    team.sendSMS = Convert.ToBoolean(dtTeamUser.Rows[0]["SEND_SMS"].ToString());
                        if (dtTeamUser.Rows[0]["SEND_REMINDERS"].ToString() != "")
                            team.sendReminders = Convert.ToBoolean(dtTeamUser.Rows[0]["SEND_REMINDERS"].ToString());
                        team.sendOgMsgVia = dtTeamUser.Rows[0]["SEND_OG_MSG_VIA"].ToString();
                        team.sendFollowupMsgVia = dtTeamUser.Rows[0]["SEND_FOLLOWUP_MSG_VIA"].ToString();
                        team.reminderCount = Convert.ToInt16(dtTeamUser.Rows[0]["REMINDER_COUNT"].ToString());
                        team.useSingleSmsLinkInSms = Convert.ToBoolean(dtTeamUser.Rows[0]["IsSingleResponseLinkInSMS"].ToString());
                        team.reminderPeriod = Convert.ToInt16(dtTeamUser.Rows[0]["REMINDER_PERIOD"].ToString());
                        team.app_id = dtTeamUser.Rows[0]["APP_ID"].ToString();
                        //team.InstallationDate = dtTeamUser.Rows[0]["EXPIRY_DATE"].ToString();//  Convert.ToString( DateTime.Now.AddDays(45));
                        if (!string.IsNullOrWhiteSpace(subscriptionEndDateStr) && DateTime.TryParse(subscriptionEndDateStr, out subscriptionEndDate))
                        {
                            //For paid customer we set the subscriptionEndDateStr as installation date because we have a issue in the client which is 
                            // not processing the data correctly.
                            team.InstallationDate = subscriptionEndDate.ToShortDateString();
                        }
                        else
                        {
                            team.InstallationDate = expiryDateStr;
                        }
                        team.safe_btn_text= dtTeamUser.Rows[0]["Safe_Btn_Text"].ToString();
                        team.assistance_btn_txt= dtTeamUser.Rows[0]["Assistance_Btn_Text"].ToString();
                        team.Nearby_btn_txt= dtTeamUser.Rows[0]["Nearby_Btn_Text"].ToString();
                        team.enableWorkdayIntegration= Convert.ToBoolean(dtTeamUser.Rows[0]["ENABLE_WORKDAY_INTEGRATION"]);
                        team.subscriptionEndDate = Convert.ToString(dtTeamUser.Rows[0]["SUBSCRIPTION_END_DATE"]);
                        team.BILLING_USAGE_DETAILS = dtTeamUser.Rows[0]["BILLING_USAGE_DETAILS"].ToString();
                        team.USER_COUNT = Convert.ToString(dtTeamUser.Rows[0]["USER_COUNT"]);
                        if (dtTeamUser.Columns.Contains("INSTALLER_IDS"))
                            team.installerIds = Convert.ToString(dtTeamUser.Rows[0]["INSTALLER_IDS"]);
                    }
                }
            }
            return team;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(getCompaniesData), _dbName, teamId, userId);
                return new Companies();
            }
        }

        /// <summary>
        /// Saves the Settings modal for the whole team. Every INSTALLATION_DETAILS row of the team gets the same
        /// values (teams can have one row per installer). Fully parameterized. Returns Success=false with a message
        /// (and sends an error email) when nothing was updated, instead of silently reporting success.
        /// </summary>
        public TeamSettingsResult updateTeamSettings(TeamSettingsRequest req)
        {
            var result = new TeamSettingsResult();
            string teamId = req?.team_id ?? "";
            try
            {
                using (var cn = new SqlConnection(connectionString))
                {
                    cn.Open();
                    using (var tx = cn.BeginTransaction())
                    {
                        // 1) installers of this team
                        var installerIds = new List<string>();
                        using (var cmd = new SqlCommand("SELECT USR_ID FROM INSTALLATION_DETAILS WHERE TEAM_ID = @teamId", cn, tx))
                        {
                            cmd.Parameters.AddWithValue("@teamId", teamId);
                            using (var reader = cmd.ExecuteReader())
                            {
                                while (reader.Read())
                                {
                                    var id = Convert.ToString(reader["USR_ID"]);
                                    if (!string.IsNullOrWhiteSpace(id) && !installerIds.Contains(id))
                                        installerIds.Add(id);
                                }
                            }
                        }

                        if (installerIds.Count == 0)
                        {
                            tx.Rollback();
                            result.Success = false;
                            result.Message = "No installation found for team " + teamId;
                            RepositoryErrorHelper.Notify(new InvalidOperationException(result.Message), nameof(CompanyRepository), nameof(updateTeamSettings), _dbName, teamId, req?.lastupdatedby ?? "");
                            return result;
                        }

                        // 2) super users: unique by userid (full selection from Settings, including installers)
                        string superUsersJson = NormalizeSuperUsers(req?.superUsers);

                        // 3) same team-level settings on every install row of the team
                        using (var cmd = new SqlCommand(@"UPDATE dbo.INSTALLATION_DETAILS SET
                                    SUPER_USRS = @superUsers,
                                    SEND_OG_MSG_VIA = COALESCE(@sendOgMsgVia, SEND_OG_MSG_VIA),
                                    SEND_FOLLOWUP_MSG_VIA = COALESCE(@sendFollowupMsgVia, SEND_FOLLOWUP_MSG_VIA),
                                    SEND_REMINDERS = @sendReminders,
                                    REMINDER_COUNT = COALESCE(@reminderCount, REMINDER_COUNT),
                                    REMINDER_PERIOD = COALESCE(@reminderPeriod, REMINDER_PERIOD),
                                    IsSingleResponseLinkInSMS = @useSingleSmsLinkInSms,
                                    LAST_UPDATED_BY = COALESCE(@lastUpdatedBy, LAST_UPDATED_BY)
                                WHERE TEAM_ID = @teamId", cn, tx))
                        {
                            // Booleans are sent as 'True'/'False' text, exactly what updateCompanyData has always written,
                            // so stored values (and every reader that does Convert.ToBoolean(x.ToString())) stay unchanged.
                            cmd.Parameters.AddWithValue("@superUsers", superUsersJson);
                            cmd.Parameters.AddWithValue("@sendOgMsgVia", (object?)req?.sendOgMsgVia ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@sendFollowupMsgVia", (object?)req?.sendFollowupMsgVia ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@sendReminders", (req?.sendReminders ?? false) ? "True" : "False");
                            cmd.Parameters.Add("@reminderCount", SqlDbType.Int).Value = (object?)req?.reminderCount ?? DBNull.Value;
                            cmd.Parameters.Add("@reminderPeriod", SqlDbType.Int).Value = (object?)req?.reminderPeriod ?? DBNull.Value;
                            cmd.Parameters.AddWithValue("@useSingleSmsLinkInSms", (req?.useSingleSmsLinkInSms ?? false) ? "True" : "False");
                            cmd.Parameters.AddWithValue("@lastUpdatedBy", (object?)req?.lastupdatedby ?? DBNull.Value);
                            cmd.Parameters.AddWithValue("@teamId", teamId);
                            result.RowsAffected = cmd.ExecuteNonQuery();
                        }

                        // 4) button texts, written for every installer so both read modes return the same value
                        foreach (var installerId in installerIds)
                        {
                            UpsertUiSetting(cn, tx, teamId, installerId, "Safe_Btn_text", req?.safe_btn_text, req?.lastupdatedby);
                            UpsertUiSetting(cn, tx, teamId, installerId, "Assistance_Btn_text", req?.assistance_btn_txt, req?.lastupdatedby);
                        }

                        if (result.RowsAffected == 0)
                        {
                            tx.Rollback();
                            result.Success = false;
                            result.Message = "Settings update affected 0 rows for team " + teamId;
                            RepositoryErrorHelper.Notify(new InvalidOperationException(result.Message), nameof(CompanyRepository), nameof(updateTeamSettings), _dbName, teamId, req?.lastupdatedby ?? "");
                            return result;
                        }

                        tx.Commit();
                        result.Success = true;
                        result.Message = "Settings saved";
                    }
                }
                return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(updateTeamSettings), _dbName, teamId, req?.lastupdatedby ?? "");
                result.Success = false;
                result.Message = ex.Message;
                return result;
            }
        }

        private static void UpsertUiSetting(SqlConnection cn, SqlTransaction tx, string teamId, string userId, string name, string? value, string? lastUpdatedBy)
        {
            // Same rule as updateCompanyData: empty text means "leave as is".
            if (string.IsNullOrEmpty(value)) return;
            using (var cmd = new SqlCommand(@"
                IF EXISTS (SELECT 1 FROM USR_UI_SETTINGS WHERE TEAM_ID = @teamId AND USR_ID = @userId AND SETTINGS_NAME = @name)
                    UPDATE dbo.USR_UI_SETTINGS
                       SET SETTINGS_VALUE = @value, DATE_TIME_STAMP = GETDATE(), LAST_UPDATED_BY = @lastUpdatedBy
                     WHERE TEAM_ID = @teamId AND USR_ID = @userId AND SETTINGS_NAME = @name;
                ELSE
                    INSERT INTO dbo.USR_UI_SETTINGS (TEAM_ID, USR_ID, SETTINGS_NAME, SETTINGS_VALUE, DATE_TIME_STAMP)
                    VALUES (@teamId, @userId, @name, @value, GETDATE());", cn, tx))
            {
                cmd.Parameters.AddWithValue("@teamId", teamId);
                cmd.Parameters.AddWithValue("@userId", userId);
                cmd.Parameters.AddWithValue("@name", name);
                cmd.Parameters.AddWithValue("@value", value);
                cmd.Parameters.AddWithValue("@lastUpdatedBy", (object?)lastUpdatedBy ?? DBNull.Value);
                cmd.ExecuteNonQuery();
            }
        }

        /// <summary>
        /// Input: JSON array [{"userid":"..","username":".."}] (or empty). Output: same shape, unique by userid.
        /// Invalid / empty input gives "[]". Installer ids are kept so Settings selections round-trip.
        /// </summary>
        private static string NormalizeSuperUsers(string? superUsersJson)
        {
            var list = new List<Dictionary<string, string>>();
            var seen = new HashSet<string>();
            if (!string.IsNullOrWhiteSpace(superUsersJson))
            {
                try
                {
                    using (var doc = JsonDocument.Parse(superUsersJson))
                    {
                        if (doc.RootElement.ValueKind == JsonValueKind.Array)
                        {
                            foreach (var el in doc.RootElement.EnumerateArray())
                            {
                                if (el.ValueKind != JsonValueKind.Object) continue;
                                string userid = el.TryGetProperty("userid", out var u) ? (u.GetString() ?? "") : "";
                                string username = el.TryGetProperty("username", out var n) ? (n.GetString() ?? "") : "";
                                if (string.IsNullOrWhiteSpace(userid) || !seen.Add(userid)) continue;
                                list.Add(new Dictionary<string, string> { { "userid", userid }, { "username", username } });
                            }
                        }
                    }
                }
                catch (JsonException)
                {
                    // keep empty list; bad input must not break the save
                }
            }
            return JsonSerializer.Serialize(list);
        }

        public List<Companies> getAllCompaniesData()
        {
            try
            {
            List<Companies> teams = new List<Companies>();

            using (var connection = new SqlConnection(connectionString))
            {
                connection.Open();
                using (var command = new SqlCommand())
                {
                    command.Connection = connection;
                    command.CommandText = $"SELECT * FROM INSTALLATION_DETAILS";
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    connection.Close();
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        foreach (DataRow row in dtTeamUser.Rows)
                        {
                            var team = new Companies();
                            team.team_name = row["TEAM_NAME"].ToString();
                            team.team_id = row["TEAM_ID"].ToString();
                            team.user_id = row["USR_ID"].ToString();
                            team.user_name = row["USR_NAME"].ToString();
                            team.access_token = row["ACCESS_TOKEN"].ToString();
                            team.bot_user_id = row["BOT_USR_ID"].ToString();
                            team.bot_access_token = row["BOT_ACCESS_TOKEN"].ToString();
                            team.superUsers = row["SUPER_USRS"].ToString();
                            if (row["IS_DISABLED"].ToString() != "")
                                if (row["SEND_REMINDERS"].ToString() != "")
                                    team.sendReminders = Convert.ToBoolean(row["SEND_REMINDERS"].ToString());
                            team.sendOgMsgVia = row["SEND_OG_MSG_VIA"].ToString();
                            team.sendFollowupMsgVia = row["SEND_FOLLOWUP_MSG_VIA"].ToString();
                            team.reminderCount = Convert.ToInt16(row["REMINDER_COUNT"].ToString());
                            team.reminderPeriod = Convert.ToInt16(row["REMINDER_PERIOD"].ToString());
                            team.app_id = row["APP_ID"].ToString();
                            team.InstallationDate = row["INSTALLATION_DATE"].ToString();
                            team.enableWorkdayIntegration = Convert.ToBoolean(row["ENABLE_WORKDAY_INTEGRATION"]);
                            team.BILLING_USAGE_DETAILS = row["BILLING_USAGE_DETAILS"].ToString();
                            team.USER_COUNT = row["USER_COUNT"].ToString();
                            teams.Add(team);
                        }
                    }
                }
            }
            return teams;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(getAllCompaniesData), _dbName, "", "");
                return new List<Companies>();
            }
        }

        public string updateCompanyData(Companies company)
        {
            try
            {
            string result = "true";
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;

                command.CommandText = $@"SELECT * FROM INSTALLATION_DETAILS WHERE TEAM_ID='" + company.team_id + "'";

                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataTable dtTeamUser = new DataTable();
                daTeamusers.Fill(dtTeamUser);

                if (dtTeamUser.Rows.Count > 0)
                {
                    DataRow dr = dtTeamUser.Rows[0];
                    if (Convert.ToString(dr["USR_ID"]) == company.user_id)
                    {
                        string userQuery = @"UPDATE dbo.INSTALLATION_DETAILS SET TEAM_NAME='" + company.team_name + "',USR_NAME= '" + company.user_name + "',BOT_ACCESS_TOKEN= '" + company.bot_access_token + "',ACCESS_TOKEN= '" + company.access_token + "',SUPER_USRS= '" + company.superUsers + "',IS_DISABLED='" + company.isDisabled + "', SEND_OG_MSG_VIA = '" + company.sendOgMsgVia + "', SEND_FOLLOWUP_MSG_VIA= '" + company.sendFollowupMsgVia + "', SEND_REMINDERS= '" + company.sendReminders + "', REMINDER_COUNT= '" + company.reminderCount + "', REMINDER_PERIOD= '" + company.reminderPeriod + "' , IsSingleResponseLinkInSMS='"+ company.useSingleSmsLinkInSms+ "',LAST_UPDATED_BY='"+company.lastupdatedby+ "' WHERE TEAM_ID='" + company.team_id + "' AND USR_ID='" + company.user_id + "'";

                        if (company.InstallationDate != null && company.InstallationDate.Length > 0)
                        {
                            userQuery = @"UPDATE dbo.INSTALLATION_DETAILS SET TEAM_NAME='" + company.team_name + "',USR_NAME= '" + company.user_name + "',BOT_ACCESS_TOKEN= '" + company.bot_access_token + "',ACCESS_TOKEN= '" + company.access_token + "' , IsSingleResponseLinkInSMS='"+ company.useSingleSmsLinkInSms+ "',LAST_UPDATED_BY='"+company.lastupdatedby+ "' WHERE TEAM_ID='" + company.team_id + "' AND USR_ID='" + company.user_id + "'";
                        }
                        SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                        int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                        if (rowsAffected == 0)
                        {
                            result = "false";
                        }
                    } else
                    {
                        result = $"{Convert.ToString(dr["USR_NAME"])}(<@{Convert.ToString(dr["USR_ID"])}>)" ;
                    }
                }
                else
                {
                    string userQuery = @"INSERT INTO dbo.INSTALLATION_DETAILS (TEAM_ID,TEAM_NAME,USR_ID,USR_NAME,ACCESS_TOKEN,BOT_USR_ID,BOT_ACCESS_TOKEN,SUPER_USRS,IS_DISABLED, SEND_REMINDERS, REMINDER_COUNT, REMINDER_PERIOD, APP_ID,INSTALLATION_DATE) VALUES ";
                    userQuery += " ('" + company.team_id + "','" + company.team_name + "','" + company.user_id + "', '" + company.user_name + "', '" + company.access_token + "','" + company.bot_user_id + "', '" + company.bot_access_token + "', '" + company.superUsers + "', '" + company.isDisabled + "', '"+company.sendReminders+"', '"+company.reminderCount+"', '"+ company.reminderPeriod +"', '"+ company.app_id + "',GETDATE())";
                    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                    if (rowsAffected == 0)
                    {
                        result = "false";
                    }
                }
                if (company.safe_btn_text != "")
                {
                    string query = @"
                        DECLARE @CurrentDateTime DATETIME = GETDATE();

                        IF EXISTS (SELECT * FROM USR_UI_SETTINGS WHERE TEAM_ID = @teamid AND USR_ID = @userid AND SETTINGS_NAME = @name)
                        BEGIN
                            UPDATE dbo.USR_UI_SETTINGS
                            SET SETTINGS_VALUE = @value,
                                DATE_TIME_STAMP = @CurrentDateTime,
                                   LAST_UPDATED_BY=@lastupdatedby
                            WHERE TEAM_ID = @teamid
                                AND USR_ID = @userid
                                AND SETTINGS_NAME = @name;
                        END
                        ELSE
                        BEGIN
                            INSERT INTO dbo.USR_UI_SETTINGS (TEAM_ID, USR_ID, SETTINGS_NAME, SETTINGS_VALUE, DATE_TIME_STAMP)
                            VALUES (@teamid, @userid, @name, @value, @CurrentDateTime);
                        END;
                        ";
                    command.CommandText= query;
                    command.Parameters.AddWithValue("@teamid", company.team_id);
                    command.Parameters.AddWithValue("@userid", company.user_id);
                    command.Parameters.AddWithValue("@lastupdatedby", company.lastupdatedby);
                    command.Parameters.AddWithValue("@name", "Safe_Btn_text");
                    command.Parameters.AddWithValue("@value", company.safe_btn_text);
                    int rowsAffected = command.ExecuteNonQuery();
                    if (rowsAffected == 0)
                    {
                        result = "false";
                    }
                }
                if (company.assistance_btn_txt != "")
                {
                    string query = @"
                        DECLARE @CurrentDateTime DATETIME = GETDATE();

                        IF EXISTS (SELECT * FROM USR_UI_SETTINGS WHERE TEAM_ID = @teamidd AND USR_ID = @useridd AND SETTINGS_NAME = @namee)
                        BEGIN
                            UPDATE dbo.USR_UI_SETTINGS
                            SET SETTINGS_VALUE = @valuee,
                                DATE_TIME_STAMP = @CurrentDateTime,
                                   LAST_UPDATED_BY=@lastupdatedbyy
                            WHERE TEAM_ID = @teamidd
                                AND USR_ID = @useridd
                                AND SETTINGS_NAME = @namee;
                        END
                        ELSE
                        BEGIN
                            INSERT INTO dbo.USR_UI_SETTINGS (TEAM_ID, USR_ID, SETTINGS_NAME, SETTINGS_VALUE, DATE_TIME_STAMP)
                            VALUES (@teamidd, @useridd, @namee, @valuee, @CurrentDateTime);
                        END;
                        ";
                    command.CommandText = query;
                    command.Parameters.AddWithValue("@teamidd", company.team_id);
                    command.Parameters.AddWithValue("@useridd", company.user_id);
                    command.Parameters.AddWithValue("@lastupdatedbyy", company.lastupdatedby);
                    command.Parameters.AddWithValue("@namee", "Assistance_Btn_text");
                    command.Parameters.AddWithValue("@valuee", company.assistance_btn_txt);
                    int rowsAffected = command.ExecuteNonQuery();
                    if (rowsAffected == 0)
                    {
                        result = "false";
                    }
                }
                if (company.Nearby_btn_txt != "")
                {
                    string query = @"
                        DECLARE @CurrentDateTime DATETIME = GETDATE();

                        IF EXISTS (SELECT * FROM USR_UI_SETTINGS WHERE TEAM_ID = @tid AND USR_ID = @uid AND SETTINGS_NAME = @Nameee)
                        BEGIN
                            UPDATE dbo.USR_UI_SETTINGS
                            SET SETTINGS_VALUE = @Valueee,
                                DATE_TIME_STAMP = @CurrentDateTime,
                                   LAST_UPDATED_BY=@lastupdatedbyyy
                            WHERE TEAM_ID = @tid
                                AND USR_ID = @uid
                                AND SETTINGS_NAME = @Nameee;
                        END
                        ELSE
                        BEGIN
                            INSERT INTO dbo.USR_UI_SETTINGS (TEAM_ID, USR_ID, SETTINGS_NAME, SETTINGS_VALUE, DATE_TIME_STAMP)
                            VALUES (@tid, @uid, @Nameee, @Valueee, @CurrentDateTime);
                        END;
                        ";
                    command.CommandText = query;
                    command.Parameters.AddWithValue("@tid", company.team_id);
                    command.Parameters.AddWithValue("@uid", company.user_id);
                    command.Parameters.AddWithValue("@lastupdatedbyyy", company.lastupdatedby);
                    command.Parameters.AddWithValue("@Nameee", "Nearby_Btn_text");
                    command.Parameters.AddWithValue("@Valueee", company.Nearby_btn_txt);
                    int rowsAffected = command.ExecuteNonQuery();
                    if (rowsAffected == 0)
                    {
                        result = "false";
                    }
                }
            }
            finally
            {
                if (cn != null && cn.State == ConnectionState.Open)
                {
                    cn.Close();
                }
            }
            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(updateCompanyData), _dbName, company?.team_id ?? "", company?.user_id ?? "");
                return "false";
            }
        }

        public string updateMessagesForTeam(string teamId, string safetyCheckMsg, string msgForPositiveRes, string msgForNegativeRes, string msgForComments,string userid)
        {
            try
            {
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;

                string qry = @"UPDATE INSTALLATION_DETAILS SET SAFETY_CHECK_MESSAGE = '"+safetyCheckMsg.Replace("'", "''") + "', " +
                    "MSG_FOR_POSITIVE_RESPONSE = '"+msgForPositiveRes.Replace("'", "''") + @"',
                MSG_FOR_NEGATIVE_RESPONSE = '"+ msgForNegativeRes.Replace("'", "''") +"', MSG_FOR_COMMENT = '" + msgForComments.Replace("'", "''") + "',LAST_UPDATED_BY='"+userid+"' " +
                "WHERE TEAM_ID = '"+teamId+"'";

                SqlCommand cmdTeamExists = new SqlCommand(qry, cn);
                int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                return (rowsAffected > 0).ToString();
            }
            finally
            {
                cn.Close();
            }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(updateMessagesForTeam), _dbName, teamId, userid);
                return "false";
            }
        }
        public MessagesForTeam GetMessagesForTeam(string teamId)
        {
            try
            {
            MessagesForTeam msgForTeam = new MessagesForTeam();
            using (var connection = new SqlConnection(connectionString))
            {
                connection.Open();
                using (var command = new SqlCommand())
                {
                    command.Connection = connection;
                    command.CommandText = $"SELECT SAFETY_CHECK_MESSAGE, MSG_FOR_POSITIVE_RESPONSE, MSG_FOR_NEGATIVE_RESPONSE, MSG_FOR_COMMENT FROM INSTALLATION_DETAILS WHERE TEAM_ID = '"+teamId+"'";
                    SqlDataAdapter da = new SqlDataAdapter(command);
                    DataTable dt = new DataTable();
                    da.Fill(dt);
                    connection.Close();
                    if (dt.Rows.Count > 0)
                    {
                        var dr = dt.Rows[0];
                        msgForTeam.teamId = teamId;
                        msgForTeam.SafetyCheckMessage = Convert.ToString(dr["SAFETY_CHECK_MESSAGE"]);
                        msgForTeam.MsgForPositiveResponse = Convert.ToString(dr["MSG_FOR_POSITIVE_RESPONSE"]);
                        msgForTeam.MsgForNegativeResponse = Convert.ToString(dr["MSG_FOR_NEGATIVE_RESPONSE"]);
                        msgForTeam.MsgForComments = Convert.ToString(dr["MSG_FOR_COMMENT"]);
                       // msgForTeam.userid = "";
                    }
                }
            }
            return msgForTeam;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(GetMessagesForTeam), _dbName, teamId, "");
                return new MessagesForTeam();
            }
        }
        public bool SaveSmsLog(string userid, string status, string smstext, string rawdata, string phoneno)
        {
            try
            {
            string Uid = "";
            string phon = "+"+phoneno;
            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = $@"select USR_ID from TEAM_MEMBERS where USR_PHONE='"+ phon.Replace(" ", "") + "'";
                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataTable dtTeamUser = new DataTable();
                daTeamusers.Fill(dtTeamUser);
                if (dtTeamUser.Rows.Count > 0)
                {
                    Uid = dtTeamUser.Rows[0]["USR_ID"].ToString();
                }
                string userQuery = @"INSERT INTO dbo.SMS_LOG (USR_ID,STATUS,SMS_TEXT,RAW_DATA) VALUES ";
                userQuery += " ('" + userid + "','" + status + "','" + smstext.Replace("'", "''") + "', '" + rawdata.Replace("'", "''") + "')";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                if (rowsAffected == 0)
                {
                    result = false;
                }
              
            }
            finally
            {
                cn.Close();
            }
            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(SaveSmsLog), _dbName, "", userid);
                return false;
            }
        }
        public List<Companies> GetTeamForMessage()
        {
            try
            {
            List<Companies> teams = new List<Companies>();
           // Companies team = new Companies();

            using (var connection = new SqlConnection(connectionString))
            {
                connection.Open();
                using (var command = new SqlCommand())
                {
                    command.Connection = connection;
                    command.CommandText = $"SELECT id.TEAM_ID,id.TEAM_NAME,id.USR_ID,id.BOT_ACCESS_TOKEN,COUNT(DISTINCT tm.usr_id) AS user_count,COUNT(DISTINCT i.inc_id) AS incident_count FROM Installation_Details id LEFT JOIN Team_Members tm ON id.team_id = tm.team_id LEFT JOIN Incident i ON id.team_id = i.team_id GROUP BY id.team_id,id.team_name,id.USR_ID,id.BOT_ACCESS_TOKEN HAVING COUNT(DISTINCT tm.usr_id) > 10 and id.team_id!='T014GJVA79S' and id.team_id!='T03M107T421' and id.team_id!='T024FA1UX' ORDER BY id.team_id";
                    SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    DataTable dtTeamUser = new DataTable();
                    daTeamusers.Fill(dtTeamUser);
                    connection.Close();
                    if (dtTeamUser.Rows.Count > 0)
                    {
                        foreach (DataRow row in dtTeamUser.Rows)
                        {
                            Companies team = new Companies();
                            team.team_name = row["TEAM_NAME"].ToString();
                            team.team_id = row["TEAM_ID"].ToString();
                            team.user_id = row["USR_ID"].ToString();
                            //team.user_name = dtTeamUser.Rows[0]["USR_NAME"].ToString();
                            //team.access_token = dtTeamUser.Rows[0]["ACCESS_TOKEN"].ToString();
                            //team.bot_user_id = dtTeamUser.Rows[0]["BOT_USR_ID"].ToString();
                            team.bot_access_token = row["BOT_ACCESS_TOKEN"].ToString();
                            //team.superUsers = dtTeamUser.Rows[0]["SUPER_USRS"].ToString();
                            //if (dtTeamUser.Rows[0]["IS_DISABLED"].ToString() != "")
                            //    team.isDisabled = Convert.ToBoolean(dtTeamUser.Rows[0]["IS_DISABLED"].ToString());
                            //if (dtTeamUser.Rows[0]["SEND_IN_SLACK"].ToString() != "")
                            //    team.sendInSlack = Convert.ToBoolean(dtTeamUser.Rows[0]["SEND_IN_SLACK"].ToString());
                            //if (dtTeamUser.Rows[0]["SEND_SMS"].ToString() != "")
                            //    team.sendSMS = Convert.ToBoolean(dtTeamUser.Rows[0]["SEND_SMS"].ToString());
                            //if (dtTeamUser.Rows[0]["SEND_REMINDERS"].ToString() != "")
                            //    team.sendReminders = Convert.ToBoolean(dtTeamUser.Rows[0]["SEND_REMINDERS"].ToString());
                            //team.reminderCount = Convert.ToInt16(dtTeamUser.Rows[0]["REMINDER_COUNT"].ToString());
                            //team.reminderPeriod = Convert.ToInt16(dtTeamUser.Rows[0]["REMINDER_PERIOD"].ToString());
                            //team.app_id = dtTeamUser.Rows[0]["APP_ID"].ToString();
                            //team.InstallationDate = dtTeamUser.Rows[0]["EXPIRY_DATE"].ToString();//  Convert.ToString( DateTime.Now.AddDays(45));
                            teams.Add(team);
                        }
                    }
                }
            }
            return teams;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(GetTeamForMessage), _dbName, "", "");
                return new List<Companies>();
            }
        }

        public List<ChannelMap> BulkInsertChannels(List<ChannelPayload> channels)
        {
            try
            {
            List<ChannelMap> result = new List<ChannelMap>();

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                foreach (var ch in channels)
                {
                    // Check if channel exists
                    string checkQuery = @"SELECT ID FROM TEAM_CHANNELS 
                                  WHERE CHANNEL_ID = @CHANNEL_ID AND TEAM_ID = @TEAM_ID";

                    SqlCommand checkCmd = new SqlCommand(checkQuery, cn);
                    checkCmd.Parameters.AddWithValue("@CHANNEL_ID", ch.channel_id);
                    checkCmd.Parameters.AddWithValue("@TEAM_ID", ch.team_id);

                    object existingId = checkCmd.ExecuteScalar();

                    int teamChannelId = 0;

                    if (existingId == null)
                    {
                        // Insert
                        string insertQuery = @"
                    INSERT INTO TEAM_CHANNELS (TEAM_ID, CHANNEL_ID, CHANNEL_NAME, IS_PRIVATE, IS_ARCHIVED)
                    VALUES (@TEAM_ID, @CHANNEL_ID, @CHANNEL_NAME, @IS_PRIVATE, @IS_ARCHIVED);
                    SELECT SCOPE_IDENTITY();
                ";

                        SqlCommand insertCmd = new SqlCommand(insertQuery, cn);
                        insertCmd.Parameters.AddWithValue("@TEAM_ID", ch.team_id);
                        insertCmd.Parameters.AddWithValue("@CHANNEL_ID", ch.channel_id);
                        insertCmd.Parameters.AddWithValue("@CHANNEL_NAME", ch.channel_name);
                        insertCmd.Parameters.AddWithValue("@IS_PRIVATE", ch.is_private);
                        insertCmd.Parameters.AddWithValue("@IS_ARCHIVED", ch.is_archived);

                        teamChannelId = Convert.ToInt32(insertCmd.ExecuteScalar());
                    }
                    else
                    {
                        teamChannelId = Convert.ToInt32(existingId);

                        // Update
                        string updateQuery = @"
                    UPDATE TEAM_CHANNELS 
                    SET CHANNEL_NAME=@CHANNEL_NAME, IS_PRIVATE=@IS_PRIVATE, IS_ARCHIVED=@IS_ARCHIVED
                    WHERE ID=@ID
                ";

                        SqlCommand updateCmd = new SqlCommand(updateQuery, cn);
                        updateCmd.Parameters.AddWithValue("@CHANNEL_NAME", ch.channel_name);
                        updateCmd.Parameters.AddWithValue("@IS_PRIVATE", ch.is_private);
                        updateCmd.Parameters.AddWithValue("@IS_ARCHIVED", ch.is_archived);
                        updateCmd.Parameters.AddWithValue("@ID", teamChannelId);

                        updateCmd.ExecuteNonQuery();
                    }

                    result.Add(new ChannelMap
                    {
                        channel_id = ch.channel_id,
                        team_channel_id = teamChannelId
                    });
                }
            }

            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(BulkInsertChannels), _dbName, channels?.FirstOrDefault()?.team_id ?? "", "");
                return new List<ChannelMap>();
            }
        }

        public bool BulkInsertChannelUsers(List<ChannelUserPayload> users)
        {
            try
            {
            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                foreach (var u in users)
                {
                    // Get TEAM_MEMBER_ID from USR_ID
                    string memberQuery = @"SELECT TEAM_MEMBERS_ID FROM TEAM_MEMBERS WHERE USR_ID=@USR_ID";

                    SqlCommand memberCmd = new SqlCommand(memberQuery, cn);
                    memberCmd.Parameters.AddWithValue("@USR_ID", u.slack_user_id);

                    object memberIdObj = memberCmd.ExecuteScalar();
                    if (memberIdObj == null)
                        continue; // skip if Slack user doesn't exist in TEAM_MEMBERS

                    int TEAM_MEMBERS_ID = Convert.ToInt32(memberIdObj);

                    // Check if mapping exists
                    string checkQuery = @"SELECT ID FROM CHANNEL_USERS 
                                  WHERE TEAM_CHANNEL_ID=@TC_ID AND TEAM_MEMBERS_ID=@TM_ID";

                    SqlCommand checkCmd = new SqlCommand(checkQuery, cn);
                    checkCmd.Parameters.AddWithValue("@TC_ID", u.team_channel_id);
                    checkCmd.Parameters.AddWithValue("@TM_ID", TEAM_MEMBERS_ID);

                    object exists = checkCmd.ExecuteScalar();

                    if (exists == null)
                    {
                        // INSERT
                        string insert = @"INSERT INTO CHANNEL_USERS (TEAM_CHANNEL_ID, TEAM_MEMBERS_ID)
                                  VALUES (@TC_ID, @TM_ID)";

                        SqlCommand insertCmd = new SqlCommand(insert, cn);
                        insertCmd.Parameters.AddWithValue("@TC_ID", u.team_channel_id);
                        insertCmd.Parameters.AddWithValue("@TM_ID", TEAM_MEMBERS_ID);

                        insertCmd.ExecuteNonQuery();
                    }
                }
            }

            return true;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(BulkInsertChannelUsers), _dbName, "", "");
                return false;
            }
        }

        public bool DeleteMissingChannels(string teamId, List<string> slackChannelIds)
        {
            try
            {
                if (slackChannelIds == null || slackChannelIds.Count == 0)
                    return true; // no-op — avoid NOT IN ()
                using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                string ids = string.Join(",", slackChannelIds.Select(id => "'" + id + "'"));

                string sql = $@"
        DELETE FROM CHANNEL_USERS
        WHERE TEAM_CHANNEL_ID IN (
            SELECT id
            FROM TEAM_CHANNELS
            WHERE TEAM_ID = @TEAM_ID
            AND CHANNEL_ID NOT IN ({ids})
        );

        DELETE FROM TEAM_CHANNELS
        WHERE TEAM_ID = @TEAM_ID
        AND CHANNEL_ID NOT IN ({ids});
        ";

                SqlCommand cmd = new SqlCommand(sql, cn);
                cmd.Parameters.AddWithValue("@TEAM_ID", teamId);

                cmd.ExecuteNonQuery();
            }

            return true;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(DeleteMissingChannels), _dbName, teamId, "");
                return false;
            }
        }

        public bool DeleteMissingChannelUsers(string teamChannelId, List<string> slackUserIds)
        {
            try
            {
            if (slackUserIds != null && slackUserIds.Count > 0) { 
                using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                string sql = @"
            DELETE CU
            FROM CHANNEL_USERS CU
            INNER JOIN TEAM_MEMBERS TM ON CU.TEAM_MEMBERS_ID = TM.TEAM_MEMBERS_ID
            WHERE CU.TEAM_CHANNEL_ID = @TC_ID
            AND TM.USR_ID  IN (" + string.Join(",", slackUserIds.Select(id => "'" + id + "'")) + ")";

                SqlCommand cmd = new SqlCommand(sql, cn);
                cmd.Parameters.AddWithValue("@TC_ID", Convert.ToInt32(teamChannelId));

                cmd.ExecuteNonQuery();
            }
}
            return true;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(DeleteMissingChannelUsers), _dbName, "", "");
                return false;
            }
        }

        public List<TeamInstall> getAllTeams()
        {
            try
            {
            List<TeamInstall> result = new List<TeamInstall>();

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                // adjust column names to match your INSTALLATION table
                string sql = @"
            
	WITH cte AS (
    SELECT *,
           ROW_NUMBER() OVER (
               PARTITION BY TEAM_ID
               ORDER BY INSTALLATION_DATE DESC
           ) AS rn
    FROM INSTALLATION_DETAILS
    WHERE 
        (INSTALLATION_DATE >= DATEADD(DAY, -45, GETDATE())
         OR SUBSCRIPTION_END_DATE IS NOT NULL)
        AND BOT_ACCESS_TOKEN IS NOT NULL
)
SELECT *
FROM cte
WHERE rn = 1;
;
        ";

                SqlCommand cmd = new SqlCommand(sql, cn);
                using (SqlDataReader dr = cmd.ExecuteReader())
                {
                    while (dr.Read())
                    {
                        result.Add(new TeamInstall
                        {
                            installation_details_id = dr["INSTALLATION_DETAILS_ID"] == DBNull.Value ? null : (int?)dr["INSTALLATION_DETAILS_ID"],
                            usr_id = dr["USR_ID"]?.ToString(),
                            usr_name = dr["USR_NAME"]?.ToString(),
                            team_id = dr["TEAM_ID"]?.ToString(),
                            team_name = dr["TEAM_NAME"]?.ToString(),
                            bot_usr_id = dr["BOT_USR_ID"]?.ToString(),
                            bot_access_token = dr["BOT_ACCESS_TOKEN"]?.ToString(),
                            access_token = dr["ACCESS_TOKEN"]?.ToString(),
                            super_usrs = dr["SUPER_USRS"]?.ToString(),
                            is_disabled = dr["IS_DISABLED"] == DBNull.Value ? null : (bool?)dr["IS_DISABLED"],
                            send_in_slack = dr["SEND_IN_SLACK"] == DBNull.Value ? null : (bool?)dr["SEND_IN_SLACK"],
                            send_sms = dr["SEND_SMS"] == DBNull.Value ? null : (bool?)dr["SEND_SMS"],
                            send_reminders = dr["SEND_REMINDERS"] == DBNull.Value ? null : (bool?)dr["SEND_REMINDERS"],
                            reminder_count = dr["REMINDER_COUNT"] == DBNull.Value ? null : (int?)dr["REMINDER_COUNT"],
                            reminder_period = dr["REMINDER_PERIOD"] == DBNull.Value ? null : (int?)dr["REMINDER_PERIOD"],
                            app_id = dr["APP_ID"]?.ToString(),
                            installation_date = dr["INSTALLATION_DATE"] == DBNull.Value ? null : (DateTime?)dr["INSTALLATION_DATE"],
                            subscription_end_date = dr["SUBSCRIPTION_END_DATE"] == DBNull.Value ? null : (DateTime?)dr["SUBSCRIPTION_END_DATE"],
                            send_reminder_enabled_at = dr["SEND_REMINDER_ENABLED_AT"] == DBNull.Value ? null : (DateTime?)dr["SEND_REMINDER_ENABLED_AT"],
                            send_og_msg_via = dr["SEND_OG_MSG_VIA"]?.ToString(),
                            send_followup_msg_via = dr["SEND_FOLLOWUP_MSG_VIA"]?.ToString(),
                            safety_check_message = dr["SAFETY_CHECK_MESSAGE"]?.ToString(),
                            msg_for_positive_response = dr["MSG_FOR_POSITIVE_RESPONSE"]?.ToString(),
                            msg_for_negative_response = dr["MSG_FOR_NEGATIVE_RESPONSE"]?.ToString(),
                            msg_for_comment = dr["MSG_FOR_COMMENT"]?.ToString(),
                            enable_workday_integration = dr["ENABLE_WORKDAY_INTEGRATION"] == DBNull.Value ? null : (bool?)dr["ENABLE_WORKDAY_INTEGRATION"],
                            subscription_start_date = dr["SUBSCRIPTION_START_DATE"] == DBNull.Value ? null : (DateTime?)dr["SUBSCRIPTION_START_DATE"],
                            user_count = dr["USER_COUNT"] == DBNull.Value ? null : (int?)dr["USER_COUNT"],
                            lastupdateddatetime = dr["LastUpdatedDateTime"] == DBNull.Value ? null : (DateTime?)dr["LastUpdatedDateTime"],
                            is_before_30_day_expiry_notif_sent = dr["IS_BEFORE_30_DAY_EXPIRY_NOTIF_SENT"] == DBNull.Value ? null : (bool?)dr["IS_BEFORE_30_DAY_EXPIRY_NOTIF_SENT"],
                            is_before_15_day_expiry_notif_sent = dr["IS_BEFORE_15_DAY_EXPIRY_NOTIF_SENT"] == DBNull.Value ? null : (bool?)dr["IS_BEFORE_15_DAY_EXPIRY_NOTIF_SENT"],
                            is_before_1_day_expiry_notif_sent = dr["IS_BEFORE_1_DAY_EXPIRY_NOTIF_SENT"] == DBNull.Value ? null : (bool?)dr["IS_BEFORE_1_DAY_EXPIRY_NOTIF_SENT"],
                            is_after_expiry_notif_sent = dr["IS_AFTER_EXPIRY_NOTIF_SENT"] == DBNull.Value ? null : (bool?)dr["IS_AFTER_EXPIRY_NOTIF_SENT"],

                            // old keys — if still required:
                            teamId = dr["TEAM_ID"]?.ToString(),
                            accesstoken = dr["BOT_ACCESS_TOKEN"]?.ToString()
                        });
                    }


                }
            }

            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(getAllTeams), _dbName, "", "");
                return new List<TeamInstall>();
            }
        }

        public List<object> GetTeamChannelUsers(string teamId, List<string> channelIds)
        {
            try
            {
            var result = new List<object>();

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                string sql = @"
            SELECT 
                TC.TEAM_ID,
                TC.CHANNEL_ID,
                TM.USR_ID AS USER_ID,
				CHANNEL_NAME
            FROM TEAM_CHANNELS TC
            INNER JOIN CHANNEL_USERS CU ON TC.ID = CU.TEAM_CHANNEL_ID
            INNER JOIN TEAM_MEMBERS TM ON CU.TEAM_MEMBERS_ID = TM.TEAM_MEMBERS_ID
            WHERE TC.TEAM_ID = @TEAM_ID
        ";

                if (channelIds != null && channelIds.Count > 0)
                {
                    sql += " AND TC.CHANNEL_ID IN (" +
                           string.Join(",", channelIds.Select(id => "'" + id + "'")) +
                           ")";
                }

                SqlCommand cmd = new SqlCommand(sql, cn);
                cmd.Parameters.AddWithValue("@TEAM_ID", teamId);

                using (SqlDataReader dr = cmd.ExecuteReader())
                {
                    while (dr.Read())
                    {
                        result.Add(new
                        {
                            team_id = dr["TEAM_ID"].ToString(),
                            channel_id = dr["CHANNEL_ID"].ToString(),
                            user_id = dr["USER_ID"].ToString(),
                            channel_name= dr["CHANNEL_NAME"].ToString(),
                        });
                    }
                }
            }

            return result;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(GetTeamChannelUsers), _dbName, teamId, "");
                return new List<object>();
            }
        }


        public bool UpdateNotificationTracking(string teamId, string notificationType, string status)
        {
            try
            {
            string columnName = notificationType switch
            {
                "30_days" => "IS_BEFORE_30_DAY_EXPIRY_NOTIF_SENT",
                "15_days" => "IS_BEFORE_15_DAY_EXPIRY_NOTIF_SENT",
                "1_day" => "IS_BEFORE_1_DAY_EXPIRY_NOTIF_SENT",
                "after_expiry" => "IS_AFTER_EXPIRY_NOTIF_SENT",
                _ => null
            };

            if (columnName == null)
                throw new Exception("Invalid notification type: " + notificationType);

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                string sql = $@"
            UPDATE INSTALLATION_DETAILS
            SET {columnName} = 1
            WHERE TEAM_ID = @TEAM_ID
        ";

                using (SqlCommand cmd = new SqlCommand(sql, cn))
                {
                    cmd.Parameters.AddWithValue("@TEAM_ID", teamId);

                    cmd.ExecuteNonQuery();
                }
            }

            return true;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(UpdateNotificationTracking), _dbName, teamId, "");
                return false;
            }
        }

        public List<TrialTeamForNotification> GetTrialTeamsForNotifications()
        {
            var result = new List<TrialTeamForNotification>();

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                string sql = @"
SELECT
    TEAM_ID,
    TEAM_NAME,
    USR_ID,
    INSTALLATION_DATE,
    BOT_ACCESS_TOKEN,
    SUPER_USRS,
    SUBSCRIPTION_END_DATE,
    TRIAL_NOTIFICATION_TRACKING
FROM INSTALLATION_DETAILS

WHERE   (INSTALLATION_DATE >= DATEADD(DAY, -45, GETDATE())
         OR SUBSCRIPTION_END_DATE IS NULL)
  AND BOT_ACCESS_TOKEN IS NOT NULL";

                using (SqlCommand cmd = new SqlCommand(sql, cn))
                using (SqlDataReader dr = cmd.ExecuteReader())
                {
                    while (dr.Read())
                    {
                        string trackingJson = dr["TRIAL_NOTIFICATION_TRACKING"] == DBNull.Value
                            ? "{}"
                            : dr["TRIAL_NOTIFICATION_TRACKING"]?.ToString() ?? "{}";

                        result.Add(new TrialTeamForNotification
                        {
                            team_id = dr["TEAM_ID"]?.ToString(),
                            team_name = dr["TEAM_NAME"]?.ToString(),
                            usr_id = dr["USR_ID"]?.ToString(),
                            installation_date = dr["INSTALLATION_DATE"] == DBNull.Value ? null : (DateTime?)dr["INSTALLATION_DATE"],
                            bot_access_token = dr["BOT_ACCESS_TOKEN"]?.ToString(),
                            super_usrs = dr["SUPER_USRS"]?.ToString(),
                            subscription_end_date = dr["SUBSCRIPTION_END_DATE"] == DBNull.Value ? null : (DateTime?)dr["SUBSCRIPTION_END_DATE"],
                            trial_notification_tracking = ParseTrialNotificationFlags(trackingJson)
                        });
                    }
                }
            }

            return result;
        }

        private static readonly HashSet<string> ValidTrialNotificationFlags = new HashSet<string>
        {
            "is_before_7_day_trial_notif_sent",
            "is_before_3_day_trial_notif_sent",
            "is_before_1_day_trial_notif_sent",
            "is_on_trial_expiry_notif_sent"
        };

        public bool SaveTrialNotificationTracking(TrialNotificationTrackingRequest req)
        {
            if (req == null)
                throw new ArgumentException("Invalid request");

            if (string.IsNullOrWhiteSpace(req.TeamId))
                throw new ArgumentException("teamId is required");

            if (string.IsNullOrWhiteSpace(req.NotificationFlag))
                throw new ArgumentException("notificationFlag is required");

            if (!ValidTrialNotificationFlags.Contains(req.NotificationFlag))
                throw new ArgumentException("Invalid notificationFlag: " + req.NotificationFlag);

            using (SqlConnection cn = new SqlConnection(connectionString))
            {
                cn.Open();

                string currentJson = "{}";
                using (var selectCmd = new SqlCommand(@"
SELECT TRIAL_NOTIFICATION_TRACKING
FROM INSTALLATION_DETAILS
WHERE TEAM_ID = @TEAM_ID", cn))
                {
                    selectCmd.Parameters.AddWithValue("@TEAM_ID", req.TeamId);
                    var result = selectCmd.ExecuteScalar();
                    if (result != null && result != DBNull.Value)
                    {
                        var value = result.ToString();
                        if (!string.IsNullOrWhiteSpace(value))
                            currentJson = value;
                    }
                }

                TrialNotificationTrackingFlags flags = ParseTrialNotificationFlags(currentJson);
                SetTrialNotificationFlag(flags, req.NotificationFlag, true);
                string updatedJson = SerializeTrialNotificationFlags(flags);

                using (var updateCmd = new SqlCommand(@"
UPDATE INSTALLATION_DETAILS
SET TRIAL_NOTIFICATION_TRACKING = @json
WHERE TEAM_ID = @TEAM_ID", cn))
                {
                    updateCmd.Parameters.AddWithValue("@TEAM_ID", req.TeamId);
                    updateCmd.Parameters.AddWithValue("@json", updatedJson);
                    int rowsAffected = updateCmd.ExecuteNonQuery();
                    if (rowsAffected == 0)
                        throw new ArgumentException("Team not found: " + req.TeamId);
                }
            }

            return true;
        }

        private static TrialNotificationTrackingFlags DefaultTrialNotificationFlags()
        {
            return new TrialNotificationTrackingFlags();
        }

        private static bool IsLegacyTrialNotificationJson(JsonObject root)
        {
            return root["records"] != null
                || root["7_days"] != null
                || root["3_days"] != null
                || root["1_day"] != null
                || root["on_expiry"] != null;
        }

        private static TrialNotificationTrackingFlags ParseTrialNotificationFlags(string json)
        {
            var flags = DefaultTrialNotificationFlags();

            if (string.IsNullOrWhiteSpace(json))
                return flags;

            try
            {
                var root = JsonNode.Parse(json)?.AsObject();
                if (root == null)
                    return flags;

                if (IsLegacyTrialNotificationJson(root))
                    return flags;

                flags.is_before_7_day_trial_notif_sent = root["is_before_7_day_trial_notif_sent"]?.GetValue<bool>() ?? false;
                flags.is_before_3_day_trial_notif_sent = root["is_before_3_day_trial_notif_sent"]?.GetValue<bool>() ?? false;
                flags.is_before_1_day_trial_notif_sent = root["is_before_1_day_trial_notif_sent"]?.GetValue<bool>() ?? false;
                flags.is_on_trial_expiry_notif_sent = root["is_on_trial_expiry_notif_sent"]?.GetValue<bool>() ?? false;
            }
            catch
            {
                return DefaultTrialNotificationFlags();
            }

            return flags;
        }

        private static void SetTrialNotificationFlag(TrialNotificationTrackingFlags flags, string notificationFlag, bool value)
        {
            switch (notificationFlag)
            {
                case "is_before_7_day_trial_notif_sent":
                    flags.is_before_7_day_trial_notif_sent = value;
                    break;
                case "is_before_3_day_trial_notif_sent":
                    flags.is_before_3_day_trial_notif_sent = value;
                    break;
                case "is_before_1_day_trial_notif_sent":
                    flags.is_before_1_day_trial_notif_sent = value;
                    break;
                case "is_on_trial_expiry_notif_sent":
                    flags.is_on_trial_expiry_notif_sent = value;
                    break;
            }
        }

        private static string SerializeTrialNotificationFlags(TrialNotificationTrackingFlags flags)
        {
            var obj = new JsonObject
            {
                ["is_before_7_day_trial_notif_sent"] = flags.is_before_7_day_trial_notif_sent,
                ["is_before_3_day_trial_notif_sent"] = flags.is_before_3_day_trial_notif_sent,
                ["is_before_1_day_trial_notif_sent"] = flags.is_before_1_day_trial_notif_sent,
                ["is_on_trial_expiry_notif_sent"] = flags.is_on_trial_expiry_notif_sent
            };
            return obj.ToJsonString();
        }

        public List<AuditTrailResponse> GetAuditTrailForTeam(string teamId)
        {
            try
            {
            List<AuditTrailResponse> auditList = new List<AuditTrailResponse>();

            using (SqlConnection con = new SqlConnection(connectionString))
            {
            //    SELECT
            //    AUDIT_TRAIL_ID,
            //    UPDATED_IN,
            //    ENTITY_ID,
            //    ACTION,
            //    TEAM_ID,
            //    FIELD_NAME,
            //    [FROM],
            //    [TO],
            //    UPDATED_BY,
            //    UPDATED_DATETIME
            //FROM AUDIT_TRAIL
            //WHERE TEAM_ID = @TEAM_ID and UPDATED_IN != 'INCIDENT'
            //ORDER BY UPDATED_DATETIME DESC
                string query = @"
          

	SELECT 
    A.AUDIT_TRAIL_ID,
    A.UPDATED_IN,
    A.ENTITY_ID,
    A.ACTION,
    A.TEAM_ID,
    A.FIELD_NAME,
    A.[FROM],
    A.[TO],

    -- Updated By Name
    ISNULL(UB.USR_NAME, A.UPDATED_BY) AS UPDATED_BY_NAME,

    -- Entity Name (only when it's TEAM_MEMBERS)
    CASE 
        WHEN A.UPDATED_IN = 'TEAM_MEMBERS' 
        THEN ISNULL(EM.USR_NAME, A.ENTITY_ID)
        ELSE A.ENTITY_ID
    END AS ENTITY_NAME,

    A.UPDATED_DATETIME

FROM AUDIT_TRAIL A

-- 🔹 Join for UPDATED_BY
LEFT JOIN TEAM_MEMBERS UB 
    ON UB.USR_ID = A.UPDATED_BY

-- 🔹 Join for ENTITY_ID
LEFT JOIN TEAM_MEMBERS EM 
    ON EM.USR_ID = A.ENTITY_ID

WHERE 
    A.TEAM_ID = @TEAM_ID
    AND A.UPDATED_IN != 'INCIDENT'

ORDER BY 
    A.UPDATED_DATETIME DESC;
        ";

                using (SqlCommand cmd = new SqlCommand(query, con))
                {
                    cmd.Parameters.AddWithValue("@TEAM_ID", teamId);

                    con.Open();
                    SqlDataReader reader = cmd.ExecuteReader();

                    while (reader.Read())
                    {
                        auditList.Add(new AuditTrailResponse
                        {
                            AUDIT_TRAIL_ID = Convert.ToInt64(reader["AUDIT_TRAIL_ID"]),
                            UPDATED_IN = reader["UPDATED_IN"]?.ToString(),
                            ENTITY_ID = reader["ENTITY_ID"]?.ToString(),
                            ACTION = reader["ACTION"]?.ToString(),
                            TEAM_ID = reader["TEAM_ID"]?.ToString(),
                            FIELD_NAME = reader["FIELD_NAME"]?.ToString(),
                            FROM = reader["FROM"]?.ToString(),
                            TO = reader["TO"]?.ToString(),
                            UPDATED_BY = reader["UPDATED_BY_NAME"]?.ToString(),
                            UPDATED_DATETIME = Convert.ToDateTime(reader["UPDATED_DATETIME"]),
                            username= reader["ENTITY_NAME"]?.ToString()
                        });
                    }
                }
            }

            return auditList;
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(GetAuditTrailForTeam), _dbName, teamId, "");
                return new List<AuditTrailResponse>();
            }
        }

        public BillingUsageDetailsResponse GetOrUpdateBillingUsageDetailsByEventId(BillingUsageDetailsRequest req)
        {
            var resp = new BillingUsageDetailsResponse
            {
                Success = false,
                Message = "Invalid request"
            };

            string notifyTeamId = "";
            try
            {

            if (req == null || string.IsNullOrWhiteSpace(req.EventId))
            {
                resp.Message = "EventId is required";
                return resp;
            }

            bool doUpdate =
                req.BillingUsageDetailsJson.HasValue &&
                req.BillingUsageDetailsJson.Value.ValueKind != JsonValueKind.Undefined &&
                req.BillingUsageDetailsJson.Value.ValueKind != JsonValueKind.Null;

            string? updateJsonString = null;
            if (doUpdate)
            {
                var el = req.BillingUsageDetailsJson!.Value;
                updateJsonString = el.ValueKind == JsonValueKind.String ? el.GetString() : el.GetRawText();

                if (string.IsNullOrWhiteSpace(updateJsonString))
                {
                    doUpdate = false;
                }
                else
                {
                    // Validate JSON payload we will store (if string, it might not be valid JSON)
                    try { JsonDocument.Parse(updateJsonString); }
                    catch
                    {
                        resp.Message = "Invalid JSON in BillingUsageDetailsJson";
                        return resp;
                    }
                }
            }

            using (var cn = new SqlConnection(connectionString))
            {
                cn.Open();
                using (var tx = cn.BeginTransaction())
                {
                    string? teamId = null;
                    try
                    {
                        using (var cmdTeam = new SqlCommand("SELECT TOP 1 TEAM_ID FROM INCIDENT WHERE ID = @eventId", cn, tx))
                        {
                            cmdTeam.Parameters.AddWithValue("@eventId", req.EventId);
                            teamId = cmdTeam.ExecuteScalar()?.ToString();
                            notifyTeamId = teamId ?? "";
                        }

                        if (string.IsNullOrWhiteSpace(teamId))
                        {
                            tx.Rollback();
                            resp.Message = "No TEAM_ID found for this EventId";
                            return resp;
                        }

                        long? installationDetailsId = null;
                        string? billingUsageJson = null;

                        using (var cmdSel = new SqlCommand(@"
SELECT TOP 1 INSTALLATION_DETAILS_ID, BILLING_USAGE_DETAILS
FROM INSTALLATION_DETAILS WITH (UPDLOCK, ROWLOCK)
WHERE TEAM_ID = @teamId
ORDER BY INSTALLATION_DETAILS_ID DESC", cn, tx))
                        {
                            cmdSel.Parameters.AddWithValue("@teamId", teamId);
                            using (var rdr = cmdSel.ExecuteReader())
                            {
                                if (rdr.Read())
                                {
                                    installationDetailsId = rdr["INSTALLATION_DETAILS_ID"] != DBNull.Value
                                        ? Convert.ToInt64(rdr["INSTALLATION_DETAILS_ID"])
                                        : (long?)null;

                                    billingUsageJson = rdr["BILLING_USAGE_DETAILS"] == DBNull.Value
                                        ? null
                                        : rdr["BILLING_USAGE_DETAILS"]?.ToString();
                                }
                            }
                        }

                        if (installationDetailsId == null)
                        {
                            tx.Rollback();
                            resp.Message = "No INSTALLATION_DETAILS found for this TEAM_ID";
                            return resp;
                        }

                        if (doUpdate)
                        {
                            using (var cmdUpd = new SqlCommand(@"
UPDATE INSTALLATION_DETAILS
SET BILLING_USAGE_DETAILS = @json
WHERE TEAM_ID = @teamId AND INSTALLATION_DETAILS_ID = @id", cn, tx))
                            {
                                cmdUpd.Parameters.AddWithValue("@teamId", teamId);
                                cmdUpd.Parameters.AddWithValue("@id", installationDetailsId.Value);
                                cmdUpd.Parameters.AddWithValue("@json", updateJsonString!);
                                cmdUpd.ExecuteNonQuery();
                            }

                            billingUsageJson = updateJsonString;
                        }

                        tx.Commit();

                        resp.Success = true;
                        resp.TeamId = teamId;
                        resp.InstallationDetailsId = installationDetailsId;
                        resp.BillingUsageDetailsJson = billingUsageJson;
                        resp.Message = doUpdate ? "Updated" : "Selected";
                        return resp;
                    }
                    catch
                    {
                        try { tx.Rollback(); } catch { }
                        throw;
                    }
                }
            }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(GetOrUpdateBillingUsageDetailsByEventId), _dbName, notifyTeamId, "");
                resp.Success = false;
                resp.Message = ex.Message;
                return resp;
            }
        }

        public TrialSmsQuotaConsumeResponse ConsumeTrialSmsQuota(TrialSmsQuotaConsumeRequest req)
        {
            const int limit = 50;
            var resp = new TrialSmsQuotaConsumeResponse
            {
                Success = false,
                Allowed = false,
                IsTrial = false,
                Limit = limit,
                CurrentCount = 0,
                Remaining = limit,
                TeamId = req?.TeamId,
                Message = "Invalid request"
            };

            string notifyTeamId = req?.TeamId ?? "";
            try
            {
                if (req == null || string.IsNullOrWhiteSpace(req.TeamId))
                {
                    resp.Message = "TeamId is required";
                    return resp;
                }

                using (var cn = new SqlConnection(connectionString))
                {
                    cn.Open();
                    using (var tx = cn.BeginTransaction())
                    {
                        try
                        {
                            long? installationDetailsId = null;
                            DateTime? subscriptionEndDate = null;
                            int sentSmsCount = 0;

                            using (var cmdSel = new SqlCommand(@"
SELECT TOP 1 INSTALLATION_DETAILS_ID, SUBSCRIPTION_END_DATE, SENT_SMS_COUNT
FROM INSTALLATION_DETAILS WITH (UPDLOCK, ROWLOCK)
WHERE TEAM_ID = @teamId
ORDER BY INSTALLATION_DETAILS_ID DESC", cn, tx))
                            {
                                cmdSel.Parameters.AddWithValue("@teamId", req.TeamId);
                                using (var rdr = cmdSel.ExecuteReader())
                                {
                                    if (rdr.Read())
                                    {
                                        installationDetailsId = rdr["INSTALLATION_DETAILS_ID"] != DBNull.Value
                                            ? Convert.ToInt64(rdr["INSTALLATION_DETAILS_ID"])
                                            : (long?)null;

                                        subscriptionEndDate = rdr["SUBSCRIPTION_END_DATE"] == DBNull.Value
                                            ? (DateTime?)null
                                            : Convert.ToDateTime(rdr["SUBSCRIPTION_END_DATE"]);

                                        sentSmsCount = rdr["SENT_SMS_COUNT"] == DBNull.Value
                                            ? 0
                                            : Convert.ToInt32(rdr["SENT_SMS_COUNT"]);
                                    }
                                }
                            }

                            if (installationDetailsId == null)
                            {
                                tx.Rollback();
                                resp.Message = "No INSTALLATION_DETAILS found for this TEAM_ID";
                                return resp;
                            }

                            // Subscribed teams are not limited by this trial quota.
                            if (subscriptionEndDate != null)
                            {
                                tx.Commit();
                                resp.Success = true;
                                resp.IsTrial = false;
                                resp.Allowed = true;
                                resp.CurrentCount = sentSmsCount;
                                resp.Remaining = limit;
                                resp.Message = "Subscribed";
                                return resp;
                            }

                            resp.IsTrial = true;

                            if (sentSmsCount >= limit)
                            {
                                tx.Commit();
                                resp.Success = true;
                                resp.Allowed = false;
                                resp.CurrentCount = sentSmsCount;
                                resp.Remaining = 0;
                                resp.Message = "Trial SMS limit reached";
                                return resp;
                            }

                            int rows;
                            using (var cmdUpd = new SqlCommand(@"
UPDATE INSTALLATION_DETAILS
SET SENT_SMS_COUNT = ISNULL(SENT_SMS_COUNT, 0) + 1
WHERE TEAM_ID = @teamId
  AND INSTALLATION_DETAILS_ID = @id
  AND ISNULL(SENT_SMS_COUNT, 0) < @limit", cn, tx))
                            {
                                cmdUpd.Parameters.AddWithValue("@teamId", req.TeamId);
                                cmdUpd.Parameters.AddWithValue("@id", installationDetailsId.Value);
                                cmdUpd.Parameters.AddWithValue("@limit", limit);
                                rows = cmdUpd.ExecuteNonQuery();
                            }

                            if (rows <= 0)
                            {
                                tx.Commit();
                                resp.Success = true;
                                resp.Allowed = false;
                                resp.CurrentCount = Math.Min(sentSmsCount, limit);
                                resp.Remaining = 0;
                                resp.Message = "Trial SMS limit reached";
                                return resp;
                            }

                            tx.Commit();
                            resp.Success = true;
                            resp.Allowed = true;
                            resp.CurrentCount = sentSmsCount + 1;
                            resp.Remaining = Math.Max(0, limit - resp.CurrentCount);
                            resp.Message = "Consumed";
                            return resp;
                        }
                        catch
                        {
                            try { tx.Rollback(); } catch { }
                            throw;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(ConsumeTrialSmsQuota), _dbName, notifyTeamId, req?.UserId ?? "");
                resp.Success = false;
                resp.Allowed = false;
                resp.Message = ex.Message;
                return resp;
            }
        }

        public TrialSmsQuotaConsumeBatchResponse ConsumeTrialSmsQuotaBatch(TrialSmsQuotaConsumeBatchRequest req)
        {
            const int limit = 50;
            var resp = new TrialSmsQuotaConsumeBatchResponse
            {
                Success = false,
                IsTrial = false,
                Limit = limit,
                CurrentCount = 0,
                AllowedCount = 0,
                RequestedCount = req?.Count ?? 0,
                Remaining = limit,
                TeamId = req?.TeamId,
                Message = "Invalid request"
            };

            string notifyTeamId = req?.TeamId ?? "";
            try
            {
                if (req == null || string.IsNullOrWhiteSpace(req.TeamId))
                {
                    resp.Message = "TeamId is required";
                    return resp;
                }

                if (req.Count <= 0)
                {
                    resp.Success = true;
                    resp.Message = "Nothing to consume";
                    resp.RequestedCount = req.Count;
                    return resp;
                }

                using (var cn = new SqlConnection(connectionString))
                {
                    cn.Open();
                    using (var tx = cn.BeginTransaction())
                    {
                        try
                        {
                            long? installationDetailsId = null;
                            DateTime? subscriptionEndDate = null;
                            int sentSmsCount = 0;

                            using (var cmdSel = new SqlCommand(@"
SELECT TOP 1 INSTALLATION_DETAILS_ID, SUBSCRIPTION_END_DATE, SENT_SMS_COUNT
FROM INSTALLATION_DETAILS WITH (UPDLOCK, ROWLOCK)
WHERE TEAM_ID = @teamId
ORDER BY INSTALLATION_DETAILS_ID DESC", cn, tx))
                            {
                                cmdSel.Parameters.AddWithValue("@teamId", req.TeamId);
                                using (var rdr = cmdSel.ExecuteReader())
                                {
                                    if (rdr.Read())
                                    {
                                        installationDetailsId = rdr["INSTALLATION_DETAILS_ID"] != DBNull.Value
                                            ? Convert.ToInt64(rdr["INSTALLATION_DETAILS_ID"])
                                            : (long?)null;

                                        subscriptionEndDate = rdr["SUBSCRIPTION_END_DATE"] == DBNull.Value
                                            ? (DateTime?)null
                                            : Convert.ToDateTime(rdr["SUBSCRIPTION_END_DATE"]);

                                        sentSmsCount = rdr["SENT_SMS_COUNT"] == DBNull.Value
                                            ? 0
                                            : Convert.ToInt32(rdr["SENT_SMS_COUNT"]);
                                    }
                                }
                            }

                            if (installationDetailsId == null)
                            {
                                tx.Rollback();
                                resp.Message = "No INSTALLATION_DETAILS found for this TEAM_ID";
                                return resp;
                            }

                            // Subscribed teams are not limited by this trial quota.
                            if (subscriptionEndDate != null)
                            {
                                tx.Commit();
                                resp.Success = true;
                                resp.IsTrial = false;
                                resp.CurrentCount = sentSmsCount;
                                resp.AllowedCount = req.Count;
                                resp.RequestedCount = req.Count;
                                resp.Remaining = limit;
                                resp.Message = "Subscribed";
                                return resp;
                            }

                            resp.IsTrial = true;
                            resp.RequestedCount = req.Count;

                            int remaining = Math.Max(0, limit - sentSmsCount);
                            int allowed = Math.Min(remaining, req.Count);

                            if (allowed <= 0)
                            {
                                tx.Commit();
                                resp.Success = true;
                                resp.AllowedCount = 0;
                                resp.CurrentCount = sentSmsCount;
                                resp.Remaining = 0;
                                resp.Message = "Trial SMS limit reached";
                                return resp;
                            }

                            using (var cmdUpd = new SqlCommand(@"
UPDATE INSTALLATION_DETAILS
SET SENT_SMS_COUNT = ISNULL(SENT_SMS_COUNT, 0) + @inc
WHERE TEAM_ID = @teamId
  AND INSTALLATION_DETAILS_ID = @id", cn, tx))
                            {
                                cmdUpd.Parameters.AddWithValue("@inc", allowed);
                                cmdUpd.Parameters.AddWithValue("@teamId", req.TeamId);
                                cmdUpd.Parameters.AddWithValue("@id", installationDetailsId.Value);
                                cmdUpd.ExecuteNonQuery();
                            }

                            tx.Commit();
                            resp.Success = true;
                            resp.AllowedCount = allowed;
                            resp.CurrentCount = sentSmsCount + allowed;
                            resp.Remaining = Math.Max(0, limit - resp.CurrentCount);
                            resp.Message = allowed == req.Count ? "Consumed" : "Partially consumed";
                            return resp;
                        }
                        catch
                        {
                            try { tx.Rollback(); } catch { }
                            throw;
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(ConsumeTrialSmsQuotaBatch), _dbName, notifyTeamId, req?.UserId ?? "");
                resp.Success = false;
                resp.Message = ex.Message;
                return resp;
            }
        }

        public DeleteTrialTeamsResult DeleteTrialTeams()
        {
            var resp = new DeleteTrialTeamsResult();

            try
            {

            const string sql = @"
DECLARE @TeamIds TABLE (
    TEAM_ID NVARCHAR(255)
);

INSERT INTO @TeamIds (TEAM_ID)
SELECT TEAM_ID
FROM INSTALLATION_DETAILS
WHERE
    SUBSCRIPTION_END_DATE IS NULL
    AND INSTALLATION_DATE < DATEADD(DAY, -75, GETDATE());

DECLARE @TeamsDeleted INT = (SELECT COUNT(*) FROM @TeamIds);

DECLARE @IncidentIds TABLE (
    INC_ID INT,
    ID NVARCHAR(255)
);

INSERT INTO @IncidentIds (INC_ID, ID)
SELECT
    INC_ID,
    ID
FROM INCIDENT
WHERE TEAM_ID IN (
    SELECT TEAM_ID FROM @TeamIds
);

DELETE MRR
FROM MEMBER_RECUR_RESPONSE MRR
INNER JOIN MEMBER_RESPONSE MR
    ON MRR.MEMBER_RESPONSE_ID = MR.MEMBER_RESPONSE_ID
WHERE MR.INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM MEMBER_RESPONSE
WHERE INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM INC_FILES
WHERE INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM CHANNEL_DASHBOARD_METADATA
WHERE INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM INC_DASHBOARD_METADATA
WHERE INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM USER_DASHBOARD_METADATA
WHERE INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM MessageActivityLog
WHERE IncidentId IN (
    SELECT ID FROM @IncidentIds
);

DELETE CU
FROM CHANNEL_USERS CU
INNER JOIN TEAM_CHANNELS TC
    ON CU.TEAM_CHANNEL_ID = TC.ID
WHERE TC.TEAM_ID IN (
    SELECT TEAM_ID FROM @TeamIds
);

DELETE FROM USR_UI_SETTINGS
WHERE TEAM_ID IN (
    SELECT TEAM_ID FROM @TeamIds
);

DELETE FROM TEAM_MEMBERS
WHERE TEAM_ID IN (
    SELECT TEAM_ID FROM @TeamIds
);

DELETE FROM INCIDENT
WHERE INC_ID IN (
    SELECT INC_ID FROM @IncidentIds
);

DELETE FROM TEAM_CHANNELS
WHERE TEAM_ID IN (
    SELECT TEAM_ID FROM @TeamIds
);

DELETE FROM INSTALLATION_DETAILS
WHERE TEAM_ID IN (
    SELECT TEAM_ID FROM @TeamIds
);

SELECT @TeamsDeleted AS TeamsDeleted;
";

            using (var cn = new SqlConnection(connectionString))
            {
                cn.Open();
                using (var tx = cn.BeginTransaction())
                {
                    try
                    {
                        using (var cmd = new SqlCommand(sql, cn, tx))
                        {
                            cmd.CommandTimeout = 600;
                            int teamsDeleted = 0;
                            using (var reader = cmd.ExecuteReader())
                            {
                                if (reader.Read() && reader["TeamsDeleted"] != DBNull.Value)
                                    teamsDeleted = Convert.ToInt32(reader["TeamsDeleted"]);
                            }

                            tx.Commit();

                            resp.Success = true;
                            resp.TeamsDeleted = teamsDeleted;
                            resp.Message = "All old trial team data deleted successfully";
                            return resp;
                        }
                    }
                    catch
                    {
                        try { tx.Rollback(); } catch { }
                        throw;
                    }
                }
            }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(CompanyRepository), nameof(DeleteTrialTeams), _dbName, "", "");
                resp.Success = false;
                resp.ErrorMessage = ex.Message;
                resp.Message = ex.Message;
                return resp;
            }
        }

    }
}
