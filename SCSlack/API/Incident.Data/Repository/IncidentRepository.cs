using AreYouSafe.Common.Email;
using Incident.Data.Interface;
using Incident.Data.Model;
using Microsoft.Win32.SafeHandles;
using Newtonsoft.Json;
using System;
using System.Collections;
using System.Collections.Generic;
using System.Data;
using System.Data.SqlClient;
using System.Linq;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using System.Xml.Linq;

namespace Incident.Data.Repository
{
    public class IncidentRepository : IIncident
    {
        public string connectionString { get; set; }
        private readonly string _dbName;
        public IncidentRepository(string DB_SERVER,string DB_NAME, string DB_USR_NAME, string DB_PASSWORD)
        {
            _dbName = DB_NAME;
            connectionString = "Server=" + DB_SERVER + ";Database=" + DB_NAME + ";User Id=" + DB_USR_NAME + ";Password=" + DB_PASSWORD + ";";
            connectionString = "Server=" + DB_SERVER + ";Initial Catalog=" + DB_NAME + ";Persist Security Info=False;User ID=" + DB_USR_NAME + ";Password=" + DB_PASSWORD + ";MultipleActiveResultSets=False;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;Max Pool Size=25;ConnectRetryCount=3;";
        }
        public List<Incidents> getAllEventData(string teamId)
        {
            try
            {

            List<Incidents> list = new List<Incidents>();
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = "SELECT *,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE TEAM_ID='" + teamId + "'"
                +" SELECT DISTINCT INC_ID,USER_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "') "
                +" SELECT * FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "') "
                +" SELECT DISTINCT INC_ID,CHANNEL_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "') "
                +" SELECT * FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "') "
                +" SELECT * FROM INC_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "') "
                +" SELECT * FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "') "
                +" SELECT * FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "')) ";
                
                SqlDataAdapter daaTeam = new SqlDataAdapter(command);
                DataSet dsTeam = new DataSet();
                daaTeam.Fill(dsTeam);
                DataTable dtTeam = dsTeam.Tables[0];
                DataTable dtUser = dsTeam.Tables[1];
                DataTable dtUserMetaData = dsTeam.Tables[2];
                DataTable dtChannel = dsTeam.Tables[3];
                DataTable dtChannelMetaData = dsTeam.Tables[4];
                DataTable dtIncDash = dsTeam.Tables[5];
                DataTable dtMemberResponse = dsTeam.Tables[6];
                DataTable dtMemberRecurResponse = dsTeam.Tables[7];

                list = dtTeam.AsEnumerable().Select(row =>
                      new Incidents
                      {
                          teamId = row["TEAM_ID"].ToString(),
                          id = row["ID"].ToString(),
                          eventname = row["INC_NAME"].ToString(),
                          eventDesc = row["INC_DESC"].ToString(),
                          eventType = row["INC_TYPE"].ToString(),
                          channelId = row["CHANNEL_ID"].ToString(),
                          allowGuestUsers = row["ALLOW_GUEST_USERS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_GUEST_USERS"].ToString()),
                          createdby = row["CREATED_BY"].ToString(),
                          filterMembersByChannnel = row["FILTER_MEMBERS_BY_CHANNNEL"].ToString(),
                          eventMembers = row["INC_MEMBERS"].ToString(),
                          dashboardMetadataOneTime = row["DASHBOARD_TIMESTAMP"].ToString(),
                          createddate = row["CREATED_DATE"].ToString(),
                          guidance = row["GUIDANCE"].ToString(),
                          occursEvery = row["OCCURS_EVERY"].ToString(),
                          eventStartDate = row["RECUR_START_DATE"].ToString(),
                          eventEndDate = row["RECUR_END_DATE"].ToString(),
                          eventStartTime = row["RECUR_START_TIME"].ToString(),
                          eventEndTime = row["RECUR_END_TIME"].ToString(),
                          timeZone = row["TIME_ZONE"].ToString(),
                          isIncidentClosed = row["isIncidentClosed"].ToString()== "" ? false : Convert.ToBoolean(row["isIncidentClosed"].ToString()),
                          cron = row["CRON_EXPRESSION"].ToString(),
                          subEventType = row["SUB_INC_TYPE"].ToString(),
                          runAt = row["RUN_AT"].ToString(),
                          lastRunAt = row["LAST_RUN_AT"].ToString(),
                          completed = row["SUB_INC_COMPLETED"].ToString() == "" ? false : Convert.ToBoolean(row["SUB_INC_COMPLETED"].ToString()),
                          isTemplate = row["IS_TEMPLATE"].ToString() == "" ? false : Convert.ToBoolean(row["IS_TEMPLATE"].ToString()),
                          templateName = row["TEMPLATE_NAME"].ToString(),
                          isDraft = row["IS_DRAFT"].ToString() == "" ? false : Convert.ToBoolean(row["IS_DRAFT"].ToString()),
                          incidentType= Convert.ToInt16(row["INC_TYPE_ID"].ToString()),
                          Custom_textBox_1= row["Custom_textBox_1"].ToString(),
                          Custom_textBox_2 = row["Custom_textBox_2"].ToString(),
                          selectedUsersIncResponse = dtUser.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                              new UserDashboardMetaData
                              {
                                  userId = row3["USER_ID"].ToString(),
                                  dashboardMetadata = dtUserMetaData.AsEnumerable().Where(row1 => row1["USER_ID"].ToString() == row3["USER_ID"].ToString()).Select(row4 =>
                                  new DashboardMetaData
                                  {
                                      runAt = row4["RUN_AT"].ToString(),
                                      msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                                  }).ToList()
                              }).Distinct().ToList(),
                          selectedChannelsIncResponse = dtChannel.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                              new ChannelDashboardMetaData
                              {
                                  channelId = row3["CHANNEL_ID"].ToString(),
                                  dashboardMetadata = dtChannelMetaData.AsEnumerable().Where(row1 => row1["CHANNEL_ID"].ToString() == row3["CHANNEL_ID"].ToString()).Select(row4 =>
                                  new DashboardMetaData
                                  {
                                      runAt = row4["RUN_AT"].ToString(),
                                      msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                                  }).ToList()
                              }).Distinct().ToList(),
                          dashboardMetadataRecurring = dtIncDash.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>

                                  new DashboardMetaData
                                  {
                                      runAt = row3["RUN_AT"].ToString(),
                                      msgTimeStamp = row3["MSG_TIMESTAMP"].ToString()
                                  }).ToList(),
                          members = dtMemberResponse.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                              new MemberResponse
                              {
                                  userid = row3["USR_ID"].ToString(),
                                  username = row3["USR_NAME"].ToString(),
                                  messagedelivered = row3["MESSAGE_DELIVERED"].ToString() == "" ? false : Convert.ToBoolean(row3["MESSAGE_DELIVERED"].ToString()),
                                  response = row3["RESPONSE"].ToString()== "" ? false : Convert.ToBoolean(row3["RESPONSE"].ToString()),
                                  responsevalue = row3["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row3["RESPONSE_VALUE"].ToString()),
                                  comment = row3["COMMENT"].ToString(),
                                  responseMetadata = row3["MSG_TIMESTAMP"].ToString(),
                                  recurrResponse = dtMemberRecurResponse.AsEnumerable().Where(row1 => row1["MEMBER_RESPONSE_ID"].ToString() == row3["MEMBER_RESPONSE_ID"].ToString()).Select(row4 =>
                                                new MemberRecurResponse
                                                {
                                                    runAt = row4["RUN_AT"].ToString(),
                                                    msgTimeStamp = "",
                                                    response = row4["RESPONSE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE"].ToString()),
                                                    responsevalue = row4["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE_VALUE"].ToString()),
                                                    comment = row4["COMMENT"].ToString(),
                                                    responseMetadata = row4["RESPONSE_METADATA"].ToString(),
                                                }).ToList()
                              }).Distinct().ToList(),

                      }).ToList();
            }
            finally
            {
                if (cn != null && cn.State == ConnectionState.Open)
                {
                    cn.Close();
                }
            }
            return list;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getAllEventData), _dbName, teamId, "");
            return new List<Incidents>();
        }}

        public List<Incidents> getAllEventDataByUserId(string userId)
        {
            try
            {

            List<Incidents> list = new List<Incidents>();
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                
                // First, get all team IDs from INSTALLATION_DETAILS for this user
                command.CommandText = @"SELECT DISTINCT TEAM_ID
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
                SqlDataAdapter daTeams = new SqlDataAdapter(command);
                DataTable dtTeams = new DataTable();
                daTeams.Fill(dtTeams);
                
                if (dtTeams.Rows.Count == 0)
                {
                    return list; // User is not associated with any team
                }
                
                // Build list of team IDs
                List<string> teamIds = dtTeams.AsEnumerable()
                    .Select(row => row["TEAM_ID"].ToString())
                    .ToList();
                
                string teamIdsStr = string.Join(", ", teamIds.Select(t => $"'{t}'"));
                
                // Now get all incidents for these teams
                command.Parameters.Clear();
                command.CommandText = "SELECT *,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")"
                +" SELECT DISTINCT INC_ID,USER_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")) "
                +" SELECT * FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")) "
                +" SELECT DISTINCT INC_ID,CHANNEL_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")) "
                +" SELECT * FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")) "
                +" SELECT * FROM INC_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")) "
                +" SELECT * FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + ")) "
                +" SELECT * FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE TEAM_ID IN (" + teamIdsStr + "))) ";
                
                SqlDataAdapter daaTeam = new SqlDataAdapter(command);
                DataSet dsTeam = new DataSet();
                daaTeam.Fill(dsTeam);
                DataTable dtTeam = dsTeam.Tables[0];
                DataTable dtUser = dsTeam.Tables[1];
                DataTable dtUserMetaData = dsTeam.Tables[2];
                DataTable dtChannel = dsTeam.Tables[3];
                DataTable dtChannelMetaData = dsTeam.Tables[4];
                DataTable dtIncDash = dsTeam.Tables[5];
                DataTable dtMemberResponse = dsTeam.Tables[6];
                DataTable dtMemberRecurResponse = dsTeam.Tables[7];

                list = dtTeam.AsEnumerable().Select(row =>
                      new Incidents
                      {
                          teamId = row["TEAM_ID"].ToString(),
                          id = row["ID"].ToString(),
                          eventname = row["INC_NAME"].ToString(),
                          eventDesc = row["INC_DESC"].ToString(),
                          eventType = row["INC_TYPE"].ToString(),
                          channelId = row["CHANNEL_ID"].ToString(),
                          allowGuestUsers = row["ALLOW_GUEST_USERS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_GUEST_USERS"].ToString()),
                          createdby = row["CREATED_BY"].ToString(),
                          filterMembersByChannnel = row["FILTER_MEMBERS_BY_CHANNNEL"].ToString(),
                          eventMembers = row["INC_MEMBERS"].ToString(),
                          dashboardMetadataOneTime = row["DASHBOARD_TIMESTAMP"].ToString(),
                          createddate = row["CREATED_DATE"].ToString(),
                          guidance = row["GUIDANCE"].ToString(),
                          occursEvery = row["OCCURS_EVERY"].ToString(),
                          eventStartDate = row["RECUR_START_DATE"].ToString(),
                          eventEndDate = row["RECUR_END_DATE"].ToString(),
                          eventStartTime = row["RECUR_START_TIME"].ToString(),
                          eventEndTime = row["RECUR_END_TIME"].ToString(),
                          timeZone = row["TIME_ZONE"].ToString(),
                          isIncidentClosed = row["isIncidentClosed"].ToString()== "" ? false : Convert.ToBoolean(row["isIncidentClosed"].ToString()),
                          cron = row["CRON_EXPRESSION"].ToString(),
                          subEventType = row["SUB_INC_TYPE"].ToString(),
                          runAt = row["RUN_AT"].ToString(),
                          lastRunAt = row["LAST_RUN_AT"].ToString(),
                          completed = row["SUB_INC_COMPLETED"].ToString() == "" ? false : Convert.ToBoolean(row["SUB_INC_COMPLETED"].ToString()),
                          isTemplate = row["IS_TEMPLATE"].ToString() == "" ? false : Convert.ToBoolean(row["IS_TEMPLATE"].ToString()),
                          templateName = row["TEMPLATE_NAME"].ToString(),
                          isDraft = row["IS_DRAFT"].ToString() == "" ? false : Convert.ToBoolean(row["IS_DRAFT"].ToString()),
                          incidentType= Convert.ToInt16(row["INC_TYPE_ID"].ToString()),
                          Custom_textBox_1= row["Custom_textBox_1"].ToString(),
                          Custom_textBox_2 = row["Custom_textBox_2"].ToString(),
                          selectedUsersIncResponse = dtUser.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                              new UserDashboardMetaData
                              {
                                  userId = row3["USER_ID"].ToString(),
                                  dashboardMetadata = dtUserMetaData.AsEnumerable().Where(row1 => row1["USER_ID"].ToString() == row3["USER_ID"].ToString()).Select(row4 =>
                                  new DashboardMetaData
                                  {
                                      runAt = row4["RUN_AT"].ToString(),
                                      msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                                  }).ToList()
                              }).Distinct().ToList(),
                          selectedChannelsIncResponse = dtChannel.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                              new ChannelDashboardMetaData
                              {
                                  channelId = row3["CHANNEL_ID"].ToString(),
                                  dashboardMetadata = dtChannelMetaData.AsEnumerable().Where(row1 => row1["CHANNEL_ID"].ToString() == row3["CHANNEL_ID"].ToString()).Select(row4 =>
                                  new DashboardMetaData
                                  {
                                      runAt = row4["RUN_AT"].ToString(),
                                      msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                                  }).ToList()
                              }).Distinct().ToList(),
                          dashboardMetadataRecurring = dtIncDash.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>

                                  new DashboardMetaData
                                  {
                                      runAt = row3["RUN_AT"].ToString(),
                                      msgTimeStamp = row3["MSG_TIMESTAMP"].ToString()
                                  }).ToList(),
                          members = dtMemberResponse.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                              new MemberResponse
                              {
                                  userid = row3["USR_ID"].ToString(),
                                  username = row3["USR_NAME"].ToString(),
                                  messagedelivered = row3["MESSAGE_DELIVERED"].ToString() == "" ? false : Convert.ToBoolean(row3["MESSAGE_DELIVERED"].ToString()),
                                  response = row3["RESPONSE"].ToString()== "" ? false : Convert.ToBoolean(row3["RESPONSE"].ToString()),
                                  responsevalue = row3["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row3["RESPONSE_VALUE"].ToString()),
                                  comment = row3["COMMENT"].ToString(),
                                  responseMetadata = row3["MSG_TIMESTAMP"].ToString(),
                                  recurrResponse = dtMemberRecurResponse.AsEnumerable().Where(row1 => row1["MEMBER_RESPONSE_ID"].ToString() == row3["MEMBER_RESPONSE_ID"].ToString()).Select(row4 =>
                                                new MemberRecurResponse
                                                {
                                                    runAt = row4["RUN_AT"].ToString(),
                                                    msgTimeStamp = "",
                                                    response = row4["RESPONSE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE"].ToString()),
                                                    responsevalue = row4["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE_VALUE"].ToString()),
                                                    comment = row4["COMMENT"].ToString(),
                                                    responseMetadata = row4["RESPONSE_METADATA"].ToString(),
                                                }).ToList()
                              }).Distinct().ToList(),

                      }).ToList();
            }
            finally
            {
                if (cn != null && cn.State == ConnectionState.Open)
                {
                    cn.Close();
                }
            }
            return list;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getAllEventDataByUserId), _dbName, "", userId);
            return new List<Incidents>();
        }}
        

        public Incidents getEventData(string incId)
        {
            try
            {

            Incidents incident = new Incidents();
            SqlConnection cn = new SqlConnection(connectionString);
            try
            {
                cn.Open();
                int incid;
                bool isNumeric = int.TryParse(incId, out incid);
                string whereClause = " I.ID='" + incId + "' ";
                if (isNumeric)
                    whereClause = " I.INC_ID='" + incid + "' ";
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = $@"SELECT 
    I.*,
    TM.USR_NAME AS CREATED_BY_NAME,
    CASE 
        WHEN I.INC_STATUS_ID = 101 THEN 'false'
        WHEN I.INC_STATUS_ID = 102 THEN 'true'
        ELSE 'false'
    END AS isIncidentClosed
FROM INCIDENT I
LEFT JOIN TEAM_MEMBERS TM 
    ON I.CREATED_BY = TM.USR_ID WHERE" + whereClause;

                SqlDataAdapter daTeam = new SqlDataAdapter(command);
                DataTable dtTeam = new DataTable();
                daTeam.Fill(dtTeam);
                if (dtTeam.Rows.Count > 0)
                {
                    command.CommandText = $@"SELECT DISTINCT INC_ID,USER_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                        " SELECT * FROM USER_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                        " SELECT DISTINCT INC_ID,CHANNEL_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                        " SELECT * FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                       " SELECT * FROM INC_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                       " SELECT * FROM MEMBER_RESPONSE WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                       " SELECT * FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() + ")" +
                       " SELECT * FROM INC_FILES WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString();

                    SqlDataAdapter daaTeam = new SqlDataAdapter(command);
                    DataSet dsTeam = new DataSet();
                    daaTeam.Fill(dsTeam);
                    DataTable dtUser = dsTeam.Tables[0];
                    DataTable dtUserMetaData = dsTeam.Tables[1];
                    DataTable dtChannel = dsTeam.Tables[2];
                    DataTable dtChannelMetaData = dsTeam.Tables[3];
                    DataTable dtIncDash = dsTeam.Tables[4];
                    DataTable dtMemberResponse = dsTeam.Tables[5];
                    DataTable dtMemberRecurResponse = dsTeam.Tables[6];
                    DataTable dtIncFiles = dsTeam.Tables[7];

                    List<Incidents> list = dtTeam.AsEnumerable().Select(row =>
                          new Incidents
                          {
                              teamId = row["TEAM_ID"].ToString(),
                              incId = Convert.ToInt16(row["INC_ID"].ToString()),
                              id = row["ID"].ToString(),
                              eventname = row["INC_NAME"].ToString(),
                              eventDesc = row["INC_DESC"].ToString(),
                              eventType = row["INC_TYPE"].ToString(),
                              channelId = row["CHANNEL_ID"].ToString(),
                              allowGuestUsers = row["ALLOW_GUEST_USERS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_GUEST_USERS"].ToString()),
                              createdby = row["CREATED_BY"].ToString(),
                              filterMembersByChannnel = row["FILTER_MEMBERS_BY_CHANNNEL"].ToString(),
                              allowConsultants = row["ALLOW_CONSULTANTS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_CONSULTANTS"].ToString()),
                              filterByCountry = row["FILTER_BY_COUNTRY"].ToString(),
                              filterByCity = row["FILTER_BY_CITY"].ToString(),
                              eventMembers = row["INC_MEMBERS"].ToString(),
                              dashboardMetadataOneTime = row["DASHBOARD_TIMESTAMP"].ToString(),
                              createddate = row["CREATED_DATE"].ToString(),
                              guidance = row["GUIDANCE"].ToString(),
                              occursEvery = row["OCCURS_EVERY"].ToString(),
                              eventStartDate = row["RECUR_START_DATE"].ToString(),
                              eventEndDate = row["RECUR_END_DATE"].ToString(),
                              eventStartTime = row["RECUR_START_TIME"].ToString(),
                              eventEndTime = row["RECUR_END_TIME"].ToString(),
                              timeZone = row["TIME_ZONE"].ToString(),
                              isIncidentClosed = row["isIncidentClosed"].ToString() == "" ? false : Convert.ToBoolean(row["isIncidentClosed"].ToString()),
                              cron = row["CRON_EXPRESSION"].ToString(),
                              subEventType = row["SUB_INC_TYPE"].ToString(),
                              runAt = row["RUN_AT"].ToString(),
                              lastRunAt = row["LAST_RUN_AT"].ToString(),
                              completed = row["SUB_INC_COMPLETED"].ToString() == "" ? false : Convert.ToBoolean(row["SUB_INC_COMPLETED"].ToString()),
                              isTemplate = row["IS_TEMPLATE"].ToString() == "" ? false : Convert.ToBoolean(row["IS_TEMPLATE"].ToString()),
                              isDraft = row["IS_DRAFT"].ToString() == "" ? false : Convert.ToBoolean(row["IS_DRAFT"].ToString()),
                              templateName = row["TEMPLATE_NAME"].ToString(),
                              incidentType= Convert.ToInt16(row["INC_TYPE_ID"].ToString()),
                              Custom_textBox_1 = row["Custom_textBox_1"].ToString(),
                              Custom_textBox_2 = row["Custom_textBox_2"].ToString(),
                              CreatedByName= row["CREATED_BY_NAME"].ToString(),
                              selectedUsersIncResponse = dtUser.AsEnumerable().Select(row3 =>
                                  new UserDashboardMetaData
                                  {
                                      userId = row3["USER_ID"].ToString(),
                                      dashboardMetadata = dtUserMetaData.AsEnumerable().Where(row1 => row1["USER_ID"].ToString() == row3["USER_ID"].ToString()).Select(row4 =>
                                      new DashboardMetaData
                                      {
                                          runAt = row4["RUN_AT"].ToString(),
                                          msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                                      }).ToList()
                                  }).Distinct().ToList(),
                              selectedChannelsIncResponse = dtChannel.AsEnumerable().Select(row3 =>
                                  new ChannelDashboardMetaData
                                  {
                                      channelId = row3["CHANNEL_ID"].ToString(),
                                      dashboardMetadata = dtChannelMetaData.AsEnumerable().Where(row1 => row1["CHANNEL_ID"].ToString() == row3["CHANNEL_ID"].ToString()).Select(row4 =>
                                      new DashboardMetaData
                                      {
                                          runAt = row4["RUN_AT"].ToString(),
                                          msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                                      }).ToList()
                                  }).Distinct().ToList(),
                              dashboardMetadataRecurring = dtIncDash.AsEnumerable().Select(row3 =>

                                      new DashboardMetaData
                                      {
                                          runAt = row3["RUN_AT"].ToString(),
                                          msgTimeStamp = row3["MSG_TIMESTAMP"].ToString()
                                      }).ToList(),
                              members = dtMemberResponse.AsEnumerable().Select(row3 =>
                                  new MemberResponse
                                  {
                                      userid = row3["USR_ID"].ToString(),
                                      username = row3["USR_NAME"].ToString(),
                                      messagedelivered = row3["MESSAGE_DELIVERED"].ToString() == "" ? false : Convert.ToBoolean(row3["MESSAGE_DELIVERED"].ToString()),
                                      response = row3["RESPONSE"].ToString() == "" ? false : Convert.ToBoolean(row3["RESPONSE"].ToString()),
                                      responsevalue = row3["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row3["RESPONSE_VALUE"].ToString()),
                                      comment = row3["COMMENT"].ToString(),
                                      responseMetadata = row3["MSG_TIMESTAMP"].ToString(),
                                      recurrResponse = dtMemberRecurResponse.AsEnumerable().Where(row1 => row1["MEMBER_RESPONSE_ID"].ToString() == row3["MEMBER_RESPONSE_ID"].ToString()).Select(row4 =>
                                                         new MemberRecurResponse
                                                         {
                                                             runAt = row4["RUN_AT"].ToString(),
                                                             msgTimeStamp = "",
                                                             response = row4["RESPONSE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE"].ToString()),
                                                             responsevalue = row4["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE_VALUE"].ToString()),
                                                             comment = row4["COMMENT"].ToString(),
                                                             responseMetadata = row4["RESPONSE_METADATA"].ToString(),
                                                         }).ToList()
                                  }).Distinct().ToList(),
                              files = dtIncFiles.AsEnumerable().Select(fileRow => 
                                  new IncFile
                                  {
                                        id= fileRow["SLACK_FILE_ID"].ToString(),
                                        incFileId= fileRow["INC_ID"].ToString(),
                                        name= fileRow["FILE_NAME"].ToString(),
                                        size= Convert.ToInt64(fileRow["FILE_SIZE"].ToString()),
                                        filetype= fileRow["FILE_TYPE"].ToString(),
                                        mimetype= fileRow["MIMETYPE"].ToString(),
                                        file_url= fileRow["FILE_URL"].ToString(),
                                        user=""
                                  }).Distinct().ToList()

                          }).ToList();
                    incident = list.First<Incidents>();
                }
            }
            finally
            {
                if (cn != null && cn.State == ConnectionState.Open)
                {
                    cn.Close();
                }
            }
            return incident;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getEventData), _dbName, "", "");
            return null!;
        }}

        public Incidents getEventDataByName(string incName)
        {
            try
            {

            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = $@"SELECT TEAM_ID,ID,INC_NAME,INC_DESC,INC_TYPE,CHANNEL_ID,ALLOW_GUEST_USERS,CREATED_BY,FILTER_MEMBERS_BY_CHANNNEL,INC_MEMBERS,ALLOW_CONSULTANTS,FILTER_BY_COUNTRY,FILTER_BY_CITY,
                DASHBOARD_TIMESTAMP,CREATED_DATE,GUIDANCE,OCCURS_EVERY,RECUR_START_DATE,RECUR_END_DATE,RECUR_START_TIME,RECUR_END_TIME,TIME_ZONE,INC_ID,
                CRON_EXPRESSION,SUB_INC_TYPE,RUN_AT,LAST_RUN_AT,SUB_INC_COMPLETED,IS_TEMPLATE,TEMPLATE_NAME,INC_TYPE_ID,CUSTOM_TEXTBOX_1,CUSTOM_TEXTBOX_2,IS_DRAFT,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE INC_NAME='" + incName + "'";

            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);
            cn.Close();
            Incidents inc = new Incidents();

            if (dtTeam.Rows.Count > 0)
            {
                //command.CommandText = $@"SELECT DISTINCT INC_ID,USER_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                //    " SELECT * FROM USER_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                //    " SELECT DISTINCT INC_ID,CHANNEL_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                //    " SELECT * FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                //   " SELECT * FROM INC_DASHBOARD_METADATA WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                //   " SELECT * FROM MEMBER_RESPONSE WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() +
                //   " SELECT * FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID=" + dtTeam.Rows[0]["INC_ID"].ToString() + ")";

                //SqlDataAdapter daaTeam = new SqlDataAdapter(command);
                //DataSet dsTeam = new DataSet();
                //daaTeam.Fill(dsTeam);

                List<Incidents> list = dtTeam.AsEnumerable().Select(row =>
                      new Incidents
                      {
                          teamId = row["TEAM_ID"].ToString(),
                          id = row["ID"].ToString(),
                          eventname = row["INC_NAME"].ToString(),
                          eventDesc = row["INC_DESC"].ToString(),
                          eventType = row["INC_TYPE"].ToString(),
                          channelId = row["CHANNEL_ID"].ToString(),
                          allowGuestUsers = row["ALLOW_GUEST_USERS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_GUEST_USERS"].ToString()),
                          createdby = row["CREATED_BY"].ToString(),
                          filterMembersByChannnel = row["FILTER_MEMBERS_BY_CHANNNEL"].ToString(),
                          allowConsultants = row["ALLOW_CONSULTANTS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_CONSULTANTS"].ToString()),
                          filterByCountry = row["FILTER_BY_COUNTRY"].ToString(),
                          filterByCity = row["FILTER_BY_CITY"].ToString(),
                          eventMembers = row["INC_MEMBERS"].ToString(),
                          dashboardMetadataOneTime = row["DASHBOARD_TIMESTAMP"].ToString(),
                          createddate = row["CREATED_DATE"].ToString(),
                          guidance = row["GUIDANCE"].ToString(),
                          occursEvery = row["OCCURS_EVERY"].ToString(),
                          eventStartDate = row["RECUR_START_DATE"].ToString(),
                          eventEndDate = row["RECUR_END_DATE"].ToString(),
                          eventStartTime = row["RECUR_START_TIME"].ToString(),
                          eventEndTime = row["RECUR_END_TIME"].ToString(),
                          timeZone = row["TIME_ZONE"].ToString(),
                          isIncidentClosed = row["isIncidentClosed"].ToString() == "" ? false : Convert.ToBoolean(row["isIncidentClosed"].ToString()),
                          cron = row["CRON_EXPRESSION"].ToString(),
                          subEventType = row["SUB_INC_TYPE"].ToString(),
                          runAt = row["RUN_AT"].ToString(),
                          lastRunAt = row["LAST_RUN_AT"].ToString(),
                          completed = row["SUB_INC_COMPLETED"].ToString() == "" ? false : Convert.ToBoolean(row["SUB_INC_COMPLETED"].ToString()),
                          isTemplate = row["IS_TEMPLATE"].ToString() == "" ? false : Convert.ToBoolean(row["IS_TEMPLATE"].ToString()),
                          templateName = row["TEMPLATE_NAME"].ToString(),
                          isDraft = row["IS_DRAFT"].ToString() == "" ? false : Convert.ToBoolean(row["IS_DRAFT"].ToString()),
                         incidentType= Convert.ToInt16(row["INC_ID"].ToString()),
                          Custom_textBox_1 = row["Custom_textBox_1"].ToString(),
                          Custom_textBox_2 = row["Custom_textBox_2"].ToString(),
                      }).ToList();
                inc = list.First<Incidents>();
            }
            return inc;

        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getEventDataByName), _dbName, "", "");
            return null!;
        }}

        public int getTemplateByName(string templateName)
        {
            try
            {

            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = $@"SELECT * FROM INCIDENT WHERE TEMPLATE_NAME='" + templateName + "'";

            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);
            cn.Close();
            return dtTeam.Rows.Count;

        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getTemplateByName), _dbName, "", "");
            return 0;
        }}

        public List<SubIncident> getSubEventData(string incId)
        {
            try
            {


            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = $@"SELECT * FROM INCIDENT WHERE ID='" + incId+"'";

            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);
            cn.Close();
            List<SubIncident> list = new List<SubIncident>();
            foreach (DataRow dr in dtTeam.Rows)
            {
                SubIncident inc = new SubIncident();
                inc.id = dr["ID"].ToString();
                inc.eid = dr["ID"].ToString();
                inc.eventname = dr["INC_NAME"].ToString();
                inc.eventStartDate = dr["RECUR_START_DATE"].ToString();
                inc.eventStartTime = dr["RECUR_START_TIME"].ToString();
                inc.eventEndDate = dr["RECUR_END_DATE"].ToString();
                inc.eventEndTime = dr["RECUR_END_TIME"].ToString();
                inc.subEventType = dr["SUB_INC_TYPE"].ToString();
                inc.cron = dr["CRON_EXPRESSION"].ToString();
                inc.lastRunAt = dr["LAST_RUN_AT"].ToString();
                inc.runAt = dr["RUN_AT"].ToString();
                inc.timeZone = dr["TIME_ZONE"].ToString();
                inc.completed = Convert.ToBoolean(dr["SUB_INC_COMPLETED"].ToString());
                list.Add(inc);
            }
            return list;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getSubEventData), _dbName, "", "");
            return new List<SubIncident>();
        }}
        public List<SubIncident> getAllSubEventData()
        {
            try
            {


            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = "SELECT * FROM INCIDENT WHERE INC_TYPE='recurring' AND (INC_STATUS_ID!=102 OR INC_STATUS_ID IS NULL) and (IS_TEMPLATE = 0 or IS_TEMPLATE is null) AND CRON_EXPRESSION IS NOT NULL";

            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);
            cn.Close();
            List<SubIncident> list = new List<SubIncident>();
            foreach (DataRow dr in dtTeam.Rows)
            {
                SubIncident inc = new SubIncident();
                inc.id = dr["ID"].ToString();
                inc.eid = dr["ID"].ToString();
                inc.eventname = dr["INC_NAME"].ToString();
                inc.eventStartDate = dr["RECUR_START_DATE"].ToString();
                inc.eventStartTime = dr["RECUR_START_TIME"].ToString();
                inc.eventEndDate = dr["RECUR_END_DATE"].ToString();
                inc.eventEndTime = dr["RECUR_END_TIME"].ToString();
                inc.subEventType = dr["SUB_INC_TYPE"].ToString();
                inc.cron = dr["CRON_EXPRESSION"].ToString();
                inc.lastRunAt = dr["LAST_RUN_AT"].ToString();
                inc.runAt = dr["RUN_AT"].ToString();
                inc.timeZone = dr["TIME_ZONE"].ToString();
                if (dr["SUB_INC_COMPLETED"].ToString() != "")
                    inc.completed = Convert.ToBoolean(dr["SUB_INC_COMPLETED"].ToString());
                else
                    inc.completed = false;
                list.Add(inc);
            }
            return list;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getAllSubEventData), _dbName, "", "");
            return new List<SubIncident>();
        }}

        public async Task<bool> addUpdateEventData(Incidents inc)
        {
            try
            {

            bool result = true;
            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;

            // Text values are passed as SQL parameters (no manual escaping). Callers send plain text.
            // Values are written exactly as the old string-built SQL wrote them: null text -> "",
            // booleans -> 'True'/'False', IS_TEMPLATE/IS_DRAFT -> 1/0.
            static object Txt(string? value) => value ?? "";
            static string Bool(bool value) => value ? "True" : "False";

            command.CommandText = "SELECT * FROM INCIDENT WHERE ID = @id";
            command.Parameters.AddWithValue("@id", Txt(inc.id));

            SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            DataTable dtTeamUser = new DataTable();
            daTeamusers.Fill(dtTeamUser);

            if (dtTeamUser.Rows.Count == 0)
            {
                string incQuery = @"INSERT INTO dbo.INCIDENT ([ID],[INC_NAME],[INC_DESC],[INC_TYPE],[CHANNEL_ID],[TEAM_ID],[ALLOW_GUEST_USERS],[CREATED_BY],[FILTER_MEMBERS_BY_CHANNNEL],
                [INC_MEMBERS],[DASHBOARD_TIMESTAMP],[CREATED_DATE],[GUIDANCE],[OCCURS_EVERY],[RECUR_START_DATE],[RECUR_END_DATE],[RECUR_START_TIME],[RECUR_END_TIME]
                ,[TIME_ZONE],SUB_INC_TYPE,CRON_EXPRESSION,RUN_AT,LAST_RUN_AT,SUB_INC_COMPLETED, IS_TEMPLATE, TEMPLATE_NAME,IS_DRAFT, FILTER_BY_COUNTRY, FILTER_BY_CITY, ALLOW_CONSULTANTS,INC_TYPE_ID,CUSTOM_TEXTBOX_1,CUSTOM_TEXTBOX_2) VALUES
                (@id, @name, @desc, @type, @channelId, @teamId, @allowGuests, @createdBy, @filterByChannel, @members, @dashboardTs, @createdDate, @guidance, @occursEvery,
                 @startDate, @endDate, @startTime, @endTime, @timeZone, @subType, @cron, @runAt, @lastRunAt, @completed, @isTemplate, @templateName, @isDraft,
                 @country, @city, @allowConsultants, @incTypeId, @custom1, @custom2)";
                SqlCommand cmdIncExists = new SqlCommand(incQuery, cn);
                var p = cmdIncExists.Parameters;
                p.AddWithValue("@id", Txt(inc.id));
                p.AddWithValue("@name", Txt(inc.eventname));
                p.AddWithValue("@desc", Txt(inc.eventDesc));
                p.AddWithValue("@type", Txt(inc.eventType));
                p.AddWithValue("@channelId", Txt(inc.channelId));
                p.AddWithValue("@teamId", Txt(inc.teamId));
                p.AddWithValue("@allowGuests", Bool(inc.allowGuestUsers));
                p.AddWithValue("@createdBy", Txt(inc.createdby));
                p.AddWithValue("@filterByChannel", Txt(inc.filterMembersByChannnel));
                p.AddWithValue("@members", Txt(inc.eventMembers));
                p.AddWithValue("@dashboardTs", Txt(inc.dashboardMetadataOneTime));
                p.AddWithValue("@createdDate", Txt(inc.createddate));
                p.AddWithValue("@guidance", Txt(inc.guidance));
                p.AddWithValue("@occursEvery", Txt(inc.occursEvery));
                p.AddWithValue("@startDate", Txt(inc.eventStartDate));
                p.AddWithValue("@endDate", Txt(inc.eventEndDate));
                p.AddWithValue("@startTime", Txt(inc.eventStartTime));
                p.AddWithValue("@endTime", Txt(inc.eventEndTime));
                p.AddWithValue("@timeZone", Txt(inc.timeZone));
                p.AddWithValue("@subType", Txt(inc.subEventType));
                p.AddWithValue("@cron", Txt(inc.cron));
                p.AddWithValue("@runAt", Txt(inc.runAt));
                p.AddWithValue("@lastRunAt", Txt(inc.lastRunAt));
                p.AddWithValue("@completed", Bool(inc.completed));
                p.AddWithValue("@isTemplate", inc.isTemplate ? 1 : 0);
                p.AddWithValue("@templateName", Txt(inc.templateName));
                p.AddWithValue("@isDraft", inc.isDraft ? 1 : 0);
                p.AddWithValue("@country", Txt(inc.filterByCountry));
                p.AddWithValue("@city", Txt(inc.filterByCity));
                p.AddWithValue("@allowConsultants", Bool(inc.allowConsultants));
                p.AddWithValue("@incTypeId", inc.incidentType);
                p.AddWithValue("@custom1", Txt(inc.Custom_textBox_1));
                p.AddWithValue("@custom2", Txt(inc.Custom_textBox_2));
                int rowsAffected = cmdIncExists.ExecuteNonQuery();
                if (rowsAffected == 0)
                {
                    result = false;
                }
                else //if(inc.dashboardMetadataRecurring.Count>0)
                { 
                    result = true;

                    // ID is the unique uuid of the row just inserted (matching on INC_NAME too failed for names with quotes).
                    command.CommandText = "SELECT INC_ID FROM INCIDENT WHERE ID = @id";
                    object incId=command.ExecuteScalar();

                    //List<MemberResponse> memberResponses =new List<MemberResponse>();
                    //memberResponses = inc.members;
                    //foreach (MemberResponse mr in memberResponses)
                    //{
                    //    addMemberResponse(incId.ToString(), mr);
                    //}

                    List<DashboardMetaData> dashboardMetaDataS = inc.dashboardMetadataRecurring;
                    foreach (DashboardMetaData dashboardMetaData in dashboardMetaDataS)
                    {
                        string memberQuery = @"INSERT INTO dbo.INC_DASHBOARD_METADATA ([INC_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                        memberQuery += " ('" + incId + "','" + dashboardMetaData.runAt + "','" + dashboardMetaData.msgTimeStamp + "')";
                        SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                        int rowsAffect = cmdMemberExists.ExecuteNonQuery();
                        if (rowsAffect == 0)
                        {
                            result = false;
                        }
                    }

                    List<UserDashboardMetaData> users = new List<UserDashboardMetaData>();
                    users = inc.selectedUsersIncResponse;
                    foreach (UserDashboardMetaData userDashboardMetaData in users)
                    {
                        string usrId = userDashboardMetaData.userId;

                        List<DashboardMetaData> dashboardMetaDataList = userDashboardMetaData.dashboardMetadata;
                        foreach (DashboardMetaData userDashboard in dashboardMetaDataList)
                        {
                            string memberQuery = @"INSERT INTO dbo.USER_DASHBOARD_METADATA ([INC_ID],[USER_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                            memberQuery += " ('" + incId + "','" + usrId + "','" + userDashboard.runAt + "','" + userDashboard.msgTimeStamp + "')";
                            SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                            int rowsAffect = cmdMemberExists.ExecuteNonQuery();

                            if (rowsAffect == 0)
                            {
                                result = false;
                            }
                        }
                    }

                    List<ChannelDashboardMetaData> channels = inc.selectedChannelsIncResponse;
                    foreach (ChannelDashboardMetaData channelDashboardMetaData in channels)
                    {
                        string usrId = channelDashboardMetaData.channelId;

                        List<DashboardMetaData> dashboardMetaDataList = channelDashboardMetaData.dashboardMetadata;
                        foreach (DashboardMetaData channelDashboard in dashboardMetaDataList)
                        {
                            string memberQuery = @"INSERT INTO dbo.CHANNEL_DASHBOARD_METADATA ([INC_ID],[CHANNEL_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                            memberQuery += " ('" + incId + "','" + usrId + "','" + channelDashboard.runAt + "','" + channelDashboard.msgTimeStamp + "')";
                            SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                            int rowsAffect = cmdMemberExists.ExecuteNonQuery();

                            if (rowsAffect == 0)
                            {
                                result = false;
                            }
                        }
                    }

                    List<IncFile> files = inc.files;
                    foreach (IncFile file in files)
                    {
                        InsertIncFile(cn, incId, file);
                    }
                }
            }
            else
            {
                if (inc.isTemplate)
                {
                    // FILTER_MEMBERS_BY_CHANNNEL keeps the leading space the old SQL wrote (' ' + value).
                    string userQuery = @"UPDATE INCIDENT SET INC_NAME = @name, INC_TYPE = @type, ALLOW_GUEST_USERS = @allowGuests, FILTER_MEMBERS_BY_CHANNNEL = @filterByChannel,
                        INC_MEMBERS = @members, GUIDANCE = @guidance,
                        OCCURS_EVERY = @occursEvery, RECUR_START_DATE = @startDate, RECUR_END_DATE = @endDate, RECUR_START_TIME = @startTime, RECUR_END_TIME = @endTime,
                        FILTER_BY_COUNTRY = @country, FILTER_BY_CITY = @city, ALLOW_CONSULTANTS = @allowConsultants, LAST_UPDATED_BY = @updatedBy,
                        TEMPLATE_NAME = @templateName, INC_TYPE_ID = @incTypeId,
                        CUSTOM_TEXTBOX_1 = @custom1, CUSTOM_TEXTBOX_2 = @custom2
                        WHERE ID = @id";
                    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                    var p = cmdTeamExists.Parameters;
                    p.AddWithValue("@name", Txt(inc.eventname));
                    p.AddWithValue("@type", Txt(inc.eventType));
                    p.AddWithValue("@allowGuests", Bool(inc.allowGuestUsers));
                    p.AddWithValue("@filterByChannel", " " + (inc.filterMembersByChannnel ?? ""));
                    p.AddWithValue("@members", Txt(inc.eventMembers));
                    p.AddWithValue("@guidance", Txt(inc.guidance));
                    p.AddWithValue("@occursEvery", Txt(inc.occursEvery));
                    p.AddWithValue("@startDate", Txt(inc.eventStartDate));
                    p.AddWithValue("@endDate", Txt(inc.eventEndDate));
                    p.AddWithValue("@startTime", Txt(inc.eventStartTime));
                    p.AddWithValue("@endTime", Txt(inc.eventEndTime));
                    p.AddWithValue("@country", Txt(inc.filterByCountry));
                    p.AddWithValue("@city", Txt(inc.filterByCity));
                    p.AddWithValue("@allowConsultants", Bool(inc.allowConsultants));
                    p.AddWithValue("@updatedBy", Txt(inc.createdby));
                    p.AddWithValue("@templateName", Txt(inc.templateName));
                    p.AddWithValue("@incTypeId", inc.incidentType);
                    p.AddWithValue("@custom1", Txt(inc.Custom_textBox_1));
                    p.AddWithValue("@custom2", Txt(inc.Custom_textBox_2));
                    p.AddWithValue("@id", Txt(inc.id));
                    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                    if (rowsAffected == 0)
                    {
                        result = false;
                    }

                    // Attachments of an edited template: only when the bot sends the complete list
                    // (existing + new uploads). Otherwise files are left untouched, as before.
                    if (inc.replaceFiles == true)
                    {
                        command.CommandText = "SELECT INC_ID FROM INCIDENT WHERE ID = @id";
                        object tplIncId = command.ExecuteScalar();
                        if (tplIncId != null && tplIncId != DBNull.Value)
                            ReplaceIncFiles(cn, tplIncId, inc.files);
                    }
                }
                else
                {
                    command.CommandText = "SELECT INC_ID FROM INCIDENT WHERE ID = @id";
                    object incId = command.ExecuteScalar();

                    // FILTER_MEMBERS_BY_CHANNNEL keeps the leading space the old SQL wrote (' ' + value).
                    string userQuery = @"UPDATE dbo.INCIDENT SET INC_NAME = @name, INC_TYPE = @type, ALLOW_GUEST_USERS = @allowGuests, FILTER_MEMBERS_BY_CHANNNEL = @filterByChannel,
                        INC_MEMBERS = @members, GUIDANCE = @guidance,
                        OCCURS_EVERY = @occursEvery, RECUR_START_DATE = @startDate, RECUR_END_DATE = @endDate, RECUR_START_TIME = @startTime, RECUR_END_TIME = @endTime,
                        TEAM_ID = @teamId, INC_DESC = @desc, DASHBOARD_TIMESTAMP = @dashboardTs, SUB_INC_TYPE = 'recurringIncidentEvent', CRON_EXPRESSION = @cron, LAST_RUN_AT = @lastRunAt, RUN_AT = @runAt,
                        SUB_INC_COMPLETED = @completed, FILTER_BY_COUNTRY = @country, FILTER_BY_CITY = @city, ALLOW_CONSULTANTS = @allowConsultants, LAST_UPDATED_BY = @updatedBy
                        WHERE INC_ID = @incId";
                    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                    var p = cmdTeamExists.Parameters;
                    p.AddWithValue("@name", Txt(inc.eventname));
                    p.AddWithValue("@type", Txt(inc.eventType));
                    p.AddWithValue("@allowGuests", Bool(inc.allowGuestUsers));
                    p.AddWithValue("@filterByChannel", " " + (inc.filterMembersByChannnel ?? ""));
                    p.AddWithValue("@members", Txt(inc.eventMembers));
                    p.AddWithValue("@guidance", Txt(inc.guidance));
                    p.AddWithValue("@occursEvery", Txt(inc.occursEvery));
                    p.AddWithValue("@startDate", Txt(inc.eventStartDate));
                    p.AddWithValue("@endDate", Txt(inc.eventEndDate));
                    p.AddWithValue("@startTime", Txt(inc.eventStartTime));
                    p.AddWithValue("@endTime", Txt(inc.eventEndTime));
                    p.AddWithValue("@teamId", Txt(inc.teamId));
                    p.AddWithValue("@desc", Txt(inc.eventDesc));
                    p.AddWithValue("@dashboardTs", Txt(inc.dashboardMetadataOneTime));
                    p.AddWithValue("@cron", Txt(inc.cron));
                    p.AddWithValue("@lastRunAt", Txt(inc.lastRunAt));
                    p.AddWithValue("@runAt", Txt(inc.runAt));
                    p.AddWithValue("@completed", Bool(inc.completed));
                    p.AddWithValue("@country", Txt(inc.filterByCountry));
                    p.AddWithValue("@city", Txt(inc.filterByCity));
                    p.AddWithValue("@allowConsultants", Bool(inc.allowConsultants));
                    p.AddWithValue("@updatedBy", Txt(inc.createdby));
                    p.AddWithValue("@incId", incId ?? DBNull.Value);
                    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                    if (rowsAffected == 0)
                    {
                        result = false;
                    }

                    List<MemberResponse> memberResponses = new List<MemberResponse>();
                    memberResponses = inc.members;
                    foreach (MemberResponse mr in memberResponses)
                    {
                        updateMemberResponse(incId.ToString(), mr);
                    }

                    // command.CommandText = $@"SELECT * FROM INC_DASHBOARD_METADATA WHERE INC_ID='" + dr["INC_ID"].ToString() + "'";

                    //SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                    //DataTable dtTeamUser = new DataTable();
                    //daTeamusers.Fill(dtTeamUser);
                    List<DashboardMetaData> dashboardMetaDataS = inc.dashboardMetadataRecurring;
                    foreach (DashboardMetaData dashboardMetaData in dashboardMetaDataS)
                    {
                        command.CommandText = "SELECT INC_ID FROM INC_DASHBOARD_METADATA WHERE INC_ID='" + incId + "' AND RUN_AT='" + dashboardMetaData.runAt + "'";
                        object respIncId = command.ExecuteScalar();
                        int rowsAffect = 0;
                        if (respIncId == "" || respIncId == null)
                        {
                            string memberQuery = @"INSERT INTO dbo.INC_DASHBOARD_METADATA ([INC_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                            memberQuery += " ('" + incId + "','" + dashboardMetaData.runAt + "','" + dashboardMetaData.msgTimeStamp + "')";
                            SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                            rowsAffect = cmdMemberExists.ExecuteNonQuery();
                        }
                        else
                        {
                            userQuery = @"UPDATE dbo.INC_DASHBOARD_METADATA SET MSG_TIMESTAMP='" + dashboardMetaData.msgTimeStamp + "' WHERE INC_ID='" + incId + "' AND RUN_AT='" + dashboardMetaData.runAt + "'";
                            cmdTeamExists = new SqlCommand(userQuery, cn);
                            rowsAffect = cmdTeamExists.ExecuteNonQuery();
                        }
                        if (rowsAffect == 0)
                        {
                            result = false;
                        }
                    }

                    List<UserDashboardMetaData> users = inc.selectedUsersIncResponse;
                    foreach (UserDashboardMetaData userDashboardMetaData in users)
                    {
                        string usrId = userDashboardMetaData.userId;

                        List<DashboardMetaData> dashboardMetaDataList = userDashboardMetaData.dashboardMetadata;
                        foreach (DashboardMetaData userDashboard in dashboardMetaDataList)
                        {

                            command.CommandText = "SELECT INC_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID='" + incId + "' AND RUN_AT='" + userDashboard.runAt + "' AND USER_ID='" + usrId + "'";
                            object respIncId = command.ExecuteScalar();
                            int rowsAffect = 0;
                            if (respIncId == "" || respIncId == null)
                            {
                                string memberQuery = @"INSERT INTO dbo.USER_DASHBOARD_METADATA ([INC_ID],[USER_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                                memberQuery += " ('" + incId + "','" + usrId + "','" + userDashboard.runAt + "','" + userDashboard.msgTimeStamp + "')";
                                SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                                rowsAffect = cmdMemberExists.ExecuteNonQuery();
                            }
                            else
                            {
                                userQuery = @"UPDATE dbo.USER_DASHBOARD_METADATA SET MSG_TIMESTAMP='" + userDashboard.msgTimeStamp + "' WHERE INC_ID='" + incId + "' AND RUN_AT='" + userDashboard.runAt + "' AND USER_ID='" + usrId + "'";
                                cmdTeamExists = new SqlCommand(userQuery, cn);
                                rowsAffect = cmdTeamExists.ExecuteNonQuery();
                            }
                            if (rowsAffect == 0)
                            {
                                result = false;
                            }
                        }
                    }

                    List<ChannelDashboardMetaData> channels = inc.selectedChannelsIncResponse;
                    foreach (ChannelDashboardMetaData channelDashboardMetaData in channels)
                    {
                        string usrId = channelDashboardMetaData.channelId;

                        List<DashboardMetaData> dashboardMetaDataList = channelDashboardMetaData.dashboardMetadata;
                        foreach (DashboardMetaData channelDashboard in dashboardMetaDataList)
                        {

                            command.CommandText = "SELECT INC_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID='" + incId + "' AND RUN_AT='" + channelDashboard.runAt + "' AND CHANNEL_ID='" + usrId + "'";
                            object respIncId = command.ExecuteScalar();
                            int rowsAffect = 0;
                            if (respIncId == "" || respIncId == null)
                            {
                                string memberQuery = @"INSERT INTO dbo.CHANNEL_DASHBOARD_METADATA ([INC_ID],[CHANNEL_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                                memberQuery += " ('" + incId + "','" + usrId + "','" + channelDashboard.runAt + "','" + channelDashboard.msgTimeStamp + "')";
                                SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                                rowsAffect = cmdMemberExists.ExecuteNonQuery();
                            }
                            else
                            {
                                string channelQuery = @"UPDATE dbo.CHANNEL_DASHBOARD_METADATA SET MSG_TIMESTAMP='" + channelDashboard.msgTimeStamp + "' WHERE INC_ID='" + incId + "' AND RUN_AT='" + channelDashboard.runAt + "' AND channel_ID='" + usrId + "'";
                                cmdTeamExists = new SqlCommand(channelQuery, cn);
                                rowsAffect = cmdTeamExists.ExecuteNonQuery();
                            }
                            if (rowsAffect == 0)
                            {
                                result = false;
                            }
                        }
                    }

                    // replaceFiles == false: the bot could not load the existing attachments, so it asks to
                    // leave them untouched (never wipe files). true / null (older bot): replace as before.
                    if (inc.replaceFiles != false)
                        ReplaceIncFiles(cn, incId, inc.files);
                }
            }
            cn.Close();
            return result;

            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(addUpdateEventData), _dbName, inc.teamId, inc.createdby);
            return false;
        }}

        /// <summary>
        /// Replaces the attachments of one incident/template in a single transaction, so a failure part-way
        /// can never leave the record with its files deleted but not re-inserted.
        /// </summary>
        private static void ReplaceIncFiles(SqlConnection cn, object? incId, List<IncFile>? files)
        {
            if (incId == null || incId == DBNull.Value) return;
            using var tx = cn.BeginTransaction();
            try
            {
                using (var del = new SqlCommand("DELETE FROM INC_FILES WHERE INC_ID = @incId", cn, tx))
                {
                    del.Parameters.AddWithValue("@incId", incId);
                    del.ExecuteNonQuery();
                }
                foreach (IncFile file in files ?? new List<IncFile>())
                {
                    InsertIncFile(cn, incId, file, tx);
                }
                tx.Commit();
            }
            catch
            {
                tx.Rollback();
                throw;
            }
        }

        /// <summary>INC_FILES row with parameters (file names may contain quotes, e.g. "Bob's plan.pdf").</summary>
        private static void InsertIncFile(SqlConnection cn, object? incId, IncFile file, SqlTransaction? tx = null)
        {
            using var cmd = new SqlCommand(@"INSERT INTO INC_FILES (INC_ID, SLACK_FILE_ID, FILE_NAME, FILE_SIZE, FILE_URL, MIMETYPE, FILE_TYPE)
                                VALUES (@incId, @fileId, @name, @size, @url, @mimetype, @filetype)", cn, tx);
            cmd.Parameters.AddWithValue("@incId", incId ?? DBNull.Value);
            cmd.Parameters.AddWithValue("@fileId", file.id ?? "");
            cmd.Parameters.AddWithValue("@name", file.name ?? "");
            cmd.Parameters.AddWithValue("@size", file.size.ToString());
            cmd.Parameters.AddWithValue("@url", file.file_url ?? "");
            cmd.Parameters.AddWithValue("@mimetype", file.mimetype ?? "");
            cmd.Parameters.AddWithValue("@filetype", file.filetype ?? "");
            cmd.ExecuteNonQuery();
        }
        public bool addFeedbackData(Feedback feedbk)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;

          //  command.CommandText = $@"SELECT * FROM INSTALLATION_DETAILS WHERE TEAM_ID='" + feedbk.team_id + "' AND USR_ID='" + company.user_id + "' AND BOT_ACCESS_TOKEN='" + company.bot_access_token + "'";

            //SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            //DataTable dtTeamUser = new DataTable();
            //daTeamusers.Fill(dtTeamUser);

            //if (dtTeamUser.Rows.Count > 0)
            //{
            //    string userQuery = @"UPDATE dbo.INSTALLATION_DETAILS SET TEAM_NAME='" + company.team_name + "',USR_NAME= '" + company.user_name + "',ACCESS_TOKEN= '" + company.access_token + "',SUPER_USRS= '" + company.superUsers + "'  WHERE TEAM_ID='" + company.team_id + "' AND USR_ID='" + company.user_id + "' AND BOT_ACCESS_TOKEN='" + company.bot_access_token + "'";
            //    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            //    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            //    if (rowsAffected == 0)
            //    {
            //        result = false;
            //    }
            //}
            //else
            {
                string userQuery = @"INSERT INTO dbo.FEEDBACK (USR_ID,USR_NAME,WORKSPACE_NAME,BOT_ACCESS_TOKEN,USR_EMAIL,CONTENT) VALUES ";
                userQuery += " ('" + feedbk.userId + "','" + feedbk.userName + "','" + feedbk.workspaceName + "', '" + feedbk.botAccessToken+ "', '" + feedbk.userEmail + "', '" + feedbk.feedbackContent + "')";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                if (rowsAffected == 0)
                {
                    result = false;
                }
            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(addFeedbackData), _dbName, "", feedbk.userId);
            return false;
        }}
        public bool AllTypeLog(SmsLogs log)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;

            //  command.CommandText = $@"SELECT * FROM INSTALLATION_DETAILS WHERE TEAM_ID='" + feedbk.team_id + "' AND USR_ID='" + company.user_id + "' AND BOT_ACCESS_TOKEN='" + company.bot_access_token + "'";

            //SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            //DataTable dtTeamUser = new DataTable();
            //daTeamusers.Fill(dtTeamUser);

            //if (dtTeamUser.Rows.Count > 0)
            //{
            //    string userQuery = @"UPDATE dbo.INSTALLATION_DETAILS SET TEAM_NAME='" + company.team_name + "',USR_NAME= '" + company.user_name + "',ACCESS_TOKEN= '" + company.access_token + "',SUPER_USRS= '" + company.superUsers + "'  WHERE TEAM_ID='" + company.team_id + "' AND USR_ID='" + company.user_id + "' AND BOT_ACCESS_TOKEN='" + company.bot_access_token + "'";
            //    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            //    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            //    if (rowsAffected == 0)
            //    {
            //        result = false;
            //    }
            //}
            //else
            //{
            string userQuery  = @"
INSERT INTO MessageActivityLog (
    UserId,
    MessageSentVia,
    RecipientContact,
    IncidentId,
    DeliveryStatus,
    MessageType,
    MessageContent,
    UserResponse,
    FailureReason,
    EventDateTime,
    LogEntryCreatedAt,
NOTIFICATION_CHARGES
) VALUES ('"
+ log.USER_ID.Replace("'", "''") + "', '"
+ log.IS_FROM.Replace("'", "''") + "', '"
+ log.PHONE_NUMBER.Replace("'", "''") + "', '"
+ log.INCIDENT_ID.Replace("'", "''") + "', '"
+ log.DELIVERY_STATUS.Replace("'", "''") + "', '"
+ log.MESSAGE_TYPE.Replace("'", "''") + "', '"
+ log.MESSAGE_CONTENT.Replace("'", "''") + "', '"
+ log.INTERACTION_VALUE.Replace("'", "''") + "', '"
+ log.ERROR_MESSAGE.Replace("'", "''") + "', '"
+ log.EventDateTime.Replace("'", "''") + "', GETDATE(),'"+log.NOTIFICATION_CHARGES+"')";
            ;

            SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            if (rowsAffected == 0)
            {
                result = false;
            }
            //}
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(AllTypeLog), _dbName, "", log.USER_ID);
            return false;
        }}

        public bool addUpdateRecurSubEvent(string cron, string runAt, string lastRunAt, string incId, string completed)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            //var command = new SqlCommand();
            //command.Connection = cn;

            //command.CommandText = $@"SELECT * FROM INCIDENT WHERE INC_ID='" + inc.eid+"'";

            //SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            //DataTable dtTeamUser = new DataTable();
            //daTeamusers.Fill(dtTeamUser);

            //if (dtTeamUser.Rows.Count > 0)
            //{
                string userQuery = @"UPDATE dbo.INCIDENT SET SUB_INC_TYPE='recurringIncidentEvent',CRON_EXPRESSION= '" + cron + "',LAST_RUN_AT= '" + lastRunAt + "',RUN_AT= '" + runAt + "',SUB_INC_COMPLETED='"+completed+"'  WHERE ID='" + incId + "'";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                if (rowsAffected == 0)
                {
                    result = false;
                }
           // }
            //else
            //{
            //    string userQuery = @"INSERT INTO dbo.FEEDBACK (USR_ID,USR_NAME,WORKSPACE_NAME,BOT_ACCESS_TOKEN,USR_EMAIL,CONTENT) VALUES ";
            //    userQuery += " ('" + feedbk.userId + "','" + feedbk.userName + "','" + feedbk.workspaceName + "', '" + feedbk.botAccessToken + "', '" + feedbk.userEmail + "', '" + feedbk.feedbackContent + "')";
            //    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            //    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            //    if (rowsAffected == 0)
            //    {
            //        result = false;
            //    }
            //}
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(addUpdateRecurSubEvent), _dbName, "", "");
            return false;
        }}

        public bool updateOneTimeDashboardMetadata(string incId, string dashboardMetadata)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            //var command = new SqlCommand();
            //command.Connection = cn;

            //command.CommandText = $@"SELECT * FROM INCIDENT WHERE INC_ID='" + inc.eid+"'";

            //SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            //DataTable dtTeamUser = new DataTable();
            //daTeamusers.Fill(dtTeamUser);

            //if (dtTeamUser.Rows.Count > 0)
            //{
            string userQuery = @"UPDATE dbo.INCIDENT SET DASHBOARD_TIMESTAMP='" + dashboardMetadata + "'  WHERE ID='" + incId + "'";
            SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            if (rowsAffected == 0)
            {
                result = false;
            }
            // }
            //else
            //{
            //    string userQuery = @"INSERT INTO dbo.FEEDBACK (USR_ID,USR_NAME,WORKSPACE_NAME,BOT_ACCESS_TOKEN,USR_EMAIL,CONTENT) VALUES ";
            //    userQuery += " ('" + feedbk.userId + "','" + feedbk.userName + "','" + feedbk.workspaceName + "', '" + feedbk.botAccessToken + "', '" + feedbk.userEmail + "', '" + feedbk.feedbackContent + "')";
            //    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            //    int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            //    if (rowsAffected == 0)
            //    {
            //        result = false;
            //    }
            //}
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateOneTimeDashboardMetadata), _dbName, "", "");
            return false;
        }}

        public async Task<bool> addMemberResponse(string incId,MemberResponse mr)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            string memberQuery = @"INSERT INTO dbo.MEMBER_RESPONSE ([INC_ID],[USR_ID],[USR_NAME],[MESSAGE_DELIVERED],[RESPONSE],[RESPONSE_VALUE],[COMMENT],[MSG_TIMESTAMP]) VALUES ";
            memberQuery += " ('" + incId + "','" + mr.userid + "','" + mr.username + "', '" + mr.messagedelivered + "', '" + mr.response + "', '" + mr.responsevalue + "','" + mr.comment + "','" + mr.responseMetadata + "')";
            SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
            int rowsAffect = cmdMemberExists.ExecuteNonQuery();
            if (rowsAffect == 0)
            {
                result = false;
            }
            else
            {
                command.CommandText = "SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID='" + incId + "' AND USR_ID='" + mr.userid + "'";
                object incMsgResp = command.ExecuteScalar();

                List<MemberRecurResponse> memberRecurResponses = new List<MemberRecurResponse>();
                memberRecurResponses = mr.recurrResponse;
                foreach (MemberRecurResponse mrr in memberRecurResponses)
                {
                    string memberRespQuery = @"INSERT INTO dbo.MEMBER_RECUR_RESPONSE ([MEMBER_RESPONSE_ID ],[RUN_AT],[RESPONSE],[RESPONSE_VALUE],[COMMENT],[RESPONSE_METADATA]) VALUES ";
                    memberRespQuery += " ('" + incMsgResp + "','" + mrr.runAt + "','" + mrr.response + "', '" + mrr.responsevalue + "', '" + mrr.comment + "', '" + mrr.responseMetadata + "')";
                    SqlCommand cmdMemberRExists = new SqlCommand(memberRespQuery, cn);
                    int rowsAffectR = cmdMemberRExists.ExecuteNonQuery();
                    if (rowsAffectR == 0)
                    {
                        result = false;
                    }
                }
            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(addMemberResponse), _dbName, "", mr.userid);
            return false;
        }}

        public async Task<bool> updateMemberResponse(string incId, MemberResponse mr)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = "SELECT INC_ID FROM MEMBER_RESPONSE WHERE INC_ID='" + incId + "' AND USR_ID='" + mr.userid + "'";
            object respIncId = command.ExecuteScalar();
            int rowsAffect = 0;
            if (respIncId != null && respIncId != "" )
            {
                string userQuery = @"UPDATE dbo.MEMBER_RESPONSE SET MSG_TIMESTAMP='" + mr.responseMetadata + "'," +//MESSAGE_DELIVERED='1',RESPONSE= '1',RESPONSE_VALUE= '1',
                "COMMENT= '" + mr.comment + "' WHERE INC_ID='" + incId + "' AND USR_ID='" + mr.userid + "'";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                rowsAffect = cmdTeamExists.ExecuteNonQuery();
            }
            if (rowsAffect == 0)
            {
                result = false;
            }
            else
            {
                command.CommandText = "SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID='" + incId + "' AND USR_ID='" + mr.userid + "'";
                object incMsgResp = command.ExecuteScalar();

                List<MemberRecurResponse> memberRecurResponses = new List<MemberRecurResponse>();
                memberRecurResponses = mr.recurrResponse;
                foreach (MemberRecurResponse mrr in memberRecurResponses)
                {
                    command.CommandText = "SELECT MEMBER_RECUR_RESPONSE_ID FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID='" + incMsgResp + "' AND RUN_AT='" + mrr.runAt + "'";
                    object incMsgRecurResp = command.ExecuteScalar();
                    int rowsAffectR = 0;
                    if (incMsgRecurResp == "" || incMsgRecurResp == null)
                    {
                        string memberRespQuery = @"INSERT INTO dbo.MEMBER_RECUR_RESPONSE ([MEMBER_RESPONSE_ID ],[RUN_AT],[RESPONSE],[RESPONSE_VALUE],[COMMENT],[RESPONSE_METADATA]) VALUES ";
                        memberRespQuery += " ('" + incMsgResp + "','" + mrr.runAt + "','" + mrr.response + "', '" + mrr.responsevalue + "', '" + mrr.comment + "', '" + mrr.responseMetadata + "')";
                        SqlCommand cmdMemberRExists = new SqlCommand(memberRespQuery, cn);
                        rowsAffectR = cmdMemberRExists.ExecuteNonQuery();

                    }
                    else
                    {
                        string userQuery = @"UPDATE dbo.MEMBER_RECUR_RESPONSE SET RESPONSE= '" + mrr.response + "',RESPONSE_VALUE= '" + mrr.responsevalue + "',COMMENT= '" + mrr.comment + "',RESPONSE_METADATA='" + mrr.responseMetadata + "' WHERE MEMBER_RESPONSE_ID='" + incMsgResp + "' AND RUN_AT='" + mrr.runAt + "'";
                        SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                        rowsAffectR = cmdTeamExists.ExecuteNonQuery();
                    }
                    if (rowsAffectR == 0)
                    {
                        result = false;
                    }
                    else
                        result = true;
                }
            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateMemberResponse), _dbName, "", mr.userid);
            return false;
        }}

        public bool updateIncidentIncResponses(string id, string userResp, string channelResp)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            string userQuery = @"UPDATE dbo.INCIDENT SET RESPONSE_TO_CHANNEL_DASHBOARD='" + channelResp + "',RESPONSE_TO_USR_DASHBOARD='" + userResp + "' WHERE ID='" + id + "'";
            SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            if (rowsAffected == 0)
            {
                result = false;
            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateIncidentIncResponses), _dbName, "", "");
            return false;
        }}
        public bool saveIncidentAsDraft(string incId, int isDraft, string userId)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            string userQuery = @"UPDATE dbo.INCIDENT SET IS_DRAFT=" + isDraft + ",CREATED_BY='" + userId + "' WHERE ID='" + incId + "'";
            SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
            int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            if (rowsAffected == 0)
            {
                result = false;
            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(saveIncidentAsDraft), _dbName, "", userId);
            return false;
        }}
        public bool updateIncidentStatus(string incId, int status,string userId)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            //var command = new SqlCommand();
            //command.Connection = cn;

            //command.CommandText = $@"SELECT * FROM INCIDENT WHERE ID='" + incId + "'";

            //SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            //DataTable dtTeamUser = new DataTable();
            //daTeamusers.Fill(dtTeamUser);

            //if (dtTeamUser.Rows.Count > 0)
            //{
            try
            {
                string userQuery = @"UPDATE dbo.INCIDENT SET INC_STATUS_ID='" + status + "',LAST_UPDATED_BY='"+userId+ "' WHERE ID='" + incId + "'";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                if (rowsAffected == 0)
                {
                    result = false;
                }
            }
            catch (Exception ex)
            {
                RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateIncidentStatus), _dbName, "", userId);
                status = status == 101 ? 103 : status == 102 ? 104 : status;
                string userQuery = @"UPDATE dbo.INCIDENT SET INC_STATUS_ID='" + status + "',LAST_UPDATED_BY='"+userId+ "' WHERE ID='" + incId + "'";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                if (rowsAffected == 0)
                {
                    result = false;
                }
            }
            finally { cn.Close(); }
          //  }
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateIncidentStatus), _dbName, "", userId);
            return false;
        }}
        public bool updateResposeComment(string eventId, string userId,string comment,string runAt="")
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;

            command.CommandText = $@"SELECT * FROM INCIDENT WHERE ID='" + eventId + "'";

            SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            DataTable dtTeamUser = new DataTable();
            daTeamusers.Fill(dtTeamUser);

            if (dtTeamUser.Rows.Count > 0)
            {
                int rowsAffect = 0;
                string incType = dtTeamUser.Rows[0]["INC_TYPE"].ToString();
                if (incType == "recurring" && runAt !=null && runAt != "")
                {
                    command.CommandText = "SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID='" + dtTeamUser.Rows[0]["INC_ID"].ToString() + "' AND USR_ID='" + userId + "'";
                    object respMemberId = command.ExecuteScalar();
                    if (respMemberId != null && respMemberId != "" )
                    {                        
                        string userQuery = @"UPDATE dbo.MEMBER_RECUR_RESPONSE SET " +
                        "COMMENT= '" + comment + "' WHERE MEMBER_RESPONSE_ID=" + respMemberId + " AND RUN_AT='" + runAt + "'";
                        SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                        rowsAffect = cmdTeamExists.ExecuteNonQuery();
                        
                        if (rowsAffect == 0)
                        {
                            result = false;
                        }
                    }
                }
                else
                {
                    command.CommandText = "SELECT INC_ID FROM MEMBER_RESPONSE WHERE INC_ID='" + dtTeamUser.Rows[0]["INC_ID"].ToString() + "' AND USR_ID='" + userId + "'";
                    object respIncId = command.ExecuteScalar();
                    if (respIncId == "" || respIncId == null)
                    {
                        string memberQuery = @"INSERT INTO dbo.MEMBER_RESPONSE ([INC_ID],[USR_ID],[USR_NAME],[MESSAGE_DELIVERED],[RESPONSE]"//,[RESPONSE_VALUE]
                        + ",[COMMENT],[MSG_TIMESTAMP]) VALUES ";
                        memberQuery += " ('" + dtTeamUser.Rows[0]["INC_ID"].ToString() + "','" + userId + "','', '1', '1'" +//, '1'" +
                            ",'" + comment + "','')";
                        SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                        rowsAffect = cmdMemberExists.ExecuteNonQuery();
                    }
                    else
                    {
                        string userQuery = @"UPDATE dbo.MEMBER_RESPONSE SET " +//MESSAGE_DELIVERED='1',RESPONSE= '1',RESPONSE_VALUE= '1',
                        "COMMENT= '" + comment + "' WHERE INC_ID='" + dtTeamUser.Rows[0]["INC_ID"].ToString() + "' AND USR_ID='" + userId + "'";
                        SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                        rowsAffect = cmdTeamExists.ExecuteNonQuery();
                    }
                    if (rowsAffect == 0)
                    {
                        result = false;
                    }
                }
                //    string userQuery = @"UPDATE dbo.MEMBER_RESPONSE SET COMMENT='" + comment + "' WHERE INC_ID='" + dtTeamUser.Rows[0]["INC_ID"] + "' AND USR_ID='"+userId+"'";
                //SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                //int rowsAffected = cmdTeamExists.ExecuteNonQuery();
                //if (rowsAffected == 0)
                //{
                //    result = false;
                //}
            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateResposeComment), _dbName, "", userId);
            return false;
        }}
        public bool deleteEventData(string incId)
        {
            try
            {

            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            SqlCommand cmdTeamExists = new SqlCommand("DELETE FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "'))", cn);
            int rowsAffected = cmdTeamExists.ExecuteNonQuery();
            cmdTeamExists = new SqlCommand("DELETE FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "')", cn);
            rowsAffected = cmdTeamExists.ExecuteNonQuery();
            cmdTeamExists = new SqlCommand("DELETE FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "')", cn);
            rowsAffected = cmdTeamExists.ExecuteNonQuery();
            cmdTeamExists = new SqlCommand("DELETE FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "')", cn);
            rowsAffected = cmdTeamExists.ExecuteNonQuery();
            cmdTeamExists = new SqlCommand("DELETE FROM INC_DASHBOARD_METADATA WHERE INC_ID IN (SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "')", cn);
            rowsAffected = cmdTeamExists.ExecuteNonQuery();
            cmdTeamExists = new SqlCommand("DELETE FROM dbo.INCIDENT WHERE ID='" + incId + "'", cn);
            rowsAffected = cmdTeamExists.ExecuteNonQuery();
            cn.Close();
            if (rowsAffected > 0) return true;
            else return false;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(deleteEventData), _dbName, "", "");
            return false;
        }}

        public bool updateChannelDashboardMetadata(List<ChannelDashboardMetaData> cdm, string incId)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = $@"SELECT * FROM INCIDENT WHERE ID='" + incId + "'";

            SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
            DataTable dtTeamUser = new DataTable();
            daTeamusers.Fill(dtTeamUser);

            if (dtTeamUser.Rows.Count > 0)
            {
                incId= dtTeamUser.Rows[0]["INC_ID"].ToString();
                bool isTemplate = Convert.ToBoolean(dtTeamUser.Rows[0]["IS_TEMPLATE"].ToString());
                bool isDraft = Convert.ToBoolean(dtTeamUser.Rows[0]["IS_DRAFT"].ToString());
                if (isTemplate || isDraft)
                {
                    string memberQuery = @"DELETE FROM dbo.CHANNEL_DASHBOARD_METADATA WHERE INC_ID = " + incId;
                    SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                    cmdMemberExists.ExecuteNonQuery();
                }
                foreach (ChannelDashboardMetaData channelDashboardMetaData in cdm)
                {
                    string channelId = channelDashboardMetaData.channelId;

                    List<DashboardMetaData> dashboardMetaDataList = channelDashboardMetaData.dashboardMetadata;
                    foreach (DashboardMetaData channelDashboard in dashboardMetaDataList)
                    {

                        command.CommandText = "SELECT INC_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID='" + incId + "' AND RUN_AT='" + channelDashboard.runAt + "' AND CHANNEL_ID='" + channelId + "'";
                        object respIncId = command.ExecuteScalar();
                        int rowsAffect = 0;
                        if (respIncId == "" || respIncId == null)
                        {
                            string memberQuery = @"INSERT INTO dbo.CHANNEL_DASHBOARD_METADATA ([INC_ID],[CHANNEL_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                            memberQuery += " ('" + incId + "','" + channelId + "','" + channelDashboard.runAt + "','" + channelDashboard.msgTimeStamp + "')";
                            SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                            rowsAffect = cmdMemberExists.ExecuteNonQuery();
                        }
                        else
                        {
                            string channelQuery = @"UPDATE dbo.CHANNEL_DASHBOARD_METADATA SET MSG_TIMESTAMP='" + channelDashboard.msgTimeStamp + "' WHERE INC_ID='" + incId + "' AND RUN_AT='" + channelDashboard.runAt + "' AND channel_ID='" + channelId + "'";
                            SqlCommand cmdTeamExists = new SqlCommand(channelQuery, cn);
                            rowsAffect = cmdTeamExists.ExecuteNonQuery();
                        }
                        if (rowsAffect == 0)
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
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateChannelDashboardMetadata), _dbName, "", "");
            return false;
        }}

        public bool updateUserDashboardMetadata(List<UserDashboardMetaData> cdm, string incId)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            try {
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = $@"SELECT * FROM INCIDENT WHERE ID='" + incId + "'";

                SqlDataAdapter daTeamusers = new SqlDataAdapter(command);
                DataTable dtTeamUser = new DataTable();
                daTeamusers.Fill(dtTeamUser);

                if (dtTeamUser.Rows.Count > 0)
                {
                    incId = dtTeamUser.Rows[0]["INC_ID"].ToString();
                    bool isTemplate = Convert.ToBoolean(dtTeamUser.Rows[0]["IS_TEMPLATE"].ToString());
                    bool isDraft = Convert.ToBoolean(dtTeamUser.Rows[0]["IS_DRAFT"].ToString());
                    if (isTemplate || isDraft)
                    {
                        string memberQuery = @"DELETE FROM dbo.USER_DASHBOARD_METADATA WHERE INC_ID = "+ incId;
                        SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                        cmdMemberExists.ExecuteNonQuery();
                    }
                    foreach (UserDashboardMetaData userDashboardMetaData in cdm)
                    {
                        string userId = userDashboardMetaData.userId;

                        List<DashboardMetaData> dashboardMetaDataList = userDashboardMetaData.dashboardMetadata;
                        foreach (DashboardMetaData userDashboard in dashboardMetaDataList)
                        {

                            command.CommandText = "SELECT INC_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID='" + incId + "' AND RUN_AT='" + userDashboard.runAt + "' AND USER_ID='" + userId + "'";
                            object respIncId = command.ExecuteScalar();
                            int rowsAffect = 0;
                            if (respIncId == "" || respIncId == null)
                            {
                                string memberQuery = @"INSERT INTO dbo.USER_DASHBOARD_METADATA ([INC_ID],[USER_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                                memberQuery += " ('" + incId + "','" + userId + "','" + userDashboard.runAt + "','" + userDashboard.msgTimeStamp + "')";
                                SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                                rowsAffect = cmdMemberExists.ExecuteNonQuery();
                            }
                            else
                            {
                                string userQuery = @"UPDATE dbo.USER_DASHBOARD_METADATA SET MSG_TIMESTAMP='" + userDashboard.msgTimeStamp + "' WHERE INC_ID='" + incId + "' AND RUN_AT='" + userDashboard.runAt + "' AND USER_ID='" + userId + "'";
                                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                                rowsAffect = cmdTeamExists.ExecuteNonQuery();
                            }
                            if (rowsAffect == 0)
                            {
                                result = false;
                            }
                        }
                    }
                }
            }
            finally {
                cn.Close();
            }
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateUserDashboardMetadata), _dbName, "", "");
            return false;
        }}
        public string getEventCount(string teamId)
        {
            try
            {

            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = "SELECT count(*) FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null)";

            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);

            cn.Close();
            return dtTeam.Rows[0][0].ToString();
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getEventCount), _dbName, teamId, "");
            return "";
        }}
        public string getEventList(string teamId)
        {
            try
            {

            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = "SELECT ID 'value',IS_TEMPLATE as 'isTemplate',IS_DRAFT as 'isDraft',CASE WHEN INC_TYPE='recurring' THEN  SUBSTRING(INC_NAME, 1, 50) + CASE WHEN LEN(INC_NAME)>50 THEN '..'ELSE '' END + ' (Recurring Incident)' ELSE SUBSTRING(INC_NAME, 1, 70) + CASE WHEN LEN(INC_NAME)>70 THEN '..' ELSE '' END END 'label'  FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null)";
            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);
            return JsonConvert.SerializeObject(dtTeam, Newtonsoft.Json.Formatting.None);
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getEventList), _dbName, teamId, "");
            return "";
        }}

        public string getTemplateList(string teamId)
        {
            try
            {

            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = "SELECT ID 'value',TEMPLATE_NAME  'templateName',INC_TYPE_ID 'incidentType'  FROM INCIDENT where TEAM_ID='" + teamId + "' and IS_TEMPLATE = 1 ";
            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dtTeam = new DataTable();
            daTeam.Fill(dtTeam);
            return JsonConvert.SerializeObject(dtTeam, Newtonsoft.Json.Formatting.None);
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getTemplateList), _dbName, teamId, "");
            return "";
        }}
        public string getCountryAndCityList(string teamId)
        {
            try
            {

            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = $@"SELECT * FROM  CITY_COUNTRY_LIST_VIEW WHERE TEAM_ID = '{teamId}' ORDER BY CITY";
            SqlDataAdapter daTeam = new SqlDataAdapter(command);
            DataTable dsTeam = new DataTable();
            daTeam.Fill(dsTeam);
            return JsonConvert.SerializeObject(dsTeam, Newtonsoft.Json.Formatting.None);
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getCountryAndCityList), _dbName, teamId, "");
            return "";
        }}
        

        public string getEventByType(string incId, string type)
        {
            try
            {

            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;

            command.CommandText = @"SELECT INC_ID,INC_TYPE,
            CASE WHEN INC_TYPE='recurring' THEN (SELECT MAX(RUN_AT) FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM  MEMBER_RESPONSE WHERE INC_ID =i.INC_ID )) ELSE NULL END LAST_EXECUTED
            FROM INCIDENT I WHERE ID= '" + incId + "'";

            SqlDataAdapter daInc = new SqlDataAdapter(command);
            DataTable dtInc = new DataTable();
            dtInc.TableName = "members";
            daInc.Fill(dtInc);

            if (dtInc.Rows.Count > 0)
            {
                if (dtInc.Rows[0]["INC_TYPE"].ToString() == "recurring")
                {
                    if (type == "viewNeedAssistanceIncidentDetails")
                        command.CommandText = @"SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', MRR.RESPONSE_UPDATED_AT, 'Z' 
                                                FROM MEMBER_RESPONSE MR
                                                LEFT JOIN MEMBER_RECUR_RESPONSE MRR ON MRR.MEMBER_RESPONSE_ID=MR.MEMBER_RESPONSE_ID
                                                WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + @"' 
                                                AND(MRR.RESPONSE = 1 AND(MRR.RESPONSE_VALUE = 0 OR MRR.RESPONSE_VALUE IS NULL))  and MRR.RUN_AT = '" + dtInc.Rows[0]["LAST_EXECUTED"].ToString() + @"'
                                                order by MRR.RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) members";
                    if (type == "viewSafeIncidentDetails")
                        command.CommandText = @"SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', MRR.RESPONSE_UPDATED_AT, 'Z' 
                                                FROM MEMBER_RESPONSE MR
                                                LEFT JOIN MEMBER_RECUR_RESPONSE MRR ON MRR.MEMBER_RESPONSE_ID=MR.MEMBER_RESPONSE_ID
                                                WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + @"' 
                                                AND(MRR.RESPONSE = 1 AND MRR.RESPONSE_VALUE = 1)  and MRR.RUN_AT = '" + dtInc.Rows[0]["LAST_EXECUTED"].ToString() + @"'
                                                order by MRR.RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) members";
                    if (type == "viewNotResponseIncidentDetails")
                        command.CommandText = @"SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', MRR.RESPONSE_UPDATED_AT, 'Z' 
                                                FROM MEMBER_RESPONSE MR
                                                LEFT JOIN MEMBER_RECUR_RESPONSE MRR ON MRR.MEMBER_RESPONSE_ID=MR.MEMBER_RESPONSE_ID
                                                WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + @"' 
                                                AND MRR.RESPONSE = 0  and MRR.RUN_AT = '" + dtInc.Rows[0]["LAST_EXECUTED"].ToString() + @"'
                                                order by MRR.RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) members";
                    if (type == "viewAllIncidentDetails")
                        command.CommandText = @"SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', MRR.RESPONSE_UPDATED_AT, 'Z'  
                                                FROM MEMBER_RESPONSE MR
                                                LEFT JOIN MEMBER_RECUR_RESPONSE MRR ON MRR.MEMBER_RESPONSE_ID = MR.MEMBER_RESPONSE_ID
                                                WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + @"'
                                                AND(MRR.RESPONSE = 1 AND(MRR.RESPONSE_VALUE = 0 OR MRR.RESPONSE_VALUE IS NULL))  and MRR.RUN_AT = '" + dtInc.Rows[0]["LAST_EXECUTED"].ToString() + @"'
                                                order by MRR.RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) needAssisstanceMembers," +
                            @"LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', MRR.RESPONSE_UPDATED_AT, 'Z' 
                                                FROM MEMBER_RESPONSE MR
                                                LEFT JOIN MEMBER_RECUR_RESPONSE MRR ON MRR.MEMBER_RESPONSE_ID=MR.MEMBER_RESPONSE_ID
                                                WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + @"' 
                                                AND(MRR.RESPONSE = 1 AND MRR.RESPONSE_VALUE = 1)  and MRR.RUN_AT = '" + dtInc.Rows[0]["LAST_EXECUTED"].ToString() + @"'
                                                order by MRR.RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) safeMembers," +
                            @"LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', MRR.RESPONSE_UPDATED_AT, 'Z'  
                                                FROM MEMBER_RESPONSE MR
                                                LEFT JOIN MEMBER_RECUR_RESPONSE MRR ON MRR.MEMBER_RESPONSE_ID=MR.MEMBER_RESPONSE_ID
                                                WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + @"' 
                                                AND MRR.RESPONSE = 0  and MRR.RUN_AT = '" + dtInc.Rows[0]["LAST_EXECUTED"].ToString() + @"'
                                                order by MRR.RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) unsafeMembers";
                }
                else
                {
                    if (type == "viewNeedAssistanceIncidentDetails")
                        command.CommandText = "SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', RESPONSE_UPDATED_AT, 'Z', '$$$(' +RESPONSE_VIA +')' FROM MEMBER_RESPONSE WHERE INC_ID = '" + dtInc.Rows[0]["INC_ID"].ToString() + "' AND (RESPONSE = 1 AND (RESPONSE_VALUE = 0 OR RESPONSE_VALUE IS NULL)) order by RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) members";
                    if (type == "viewSafeIncidentDetails")
                        command.CommandText = "SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', RESPONSE_UPDATED_AT, 'Z', '$$$(' +RESPONSE_VIA +')' FROM MEMBER_RESPONSE WHERE INC_ID ='" + dtInc.Rows[0]["INC_ID"].ToString() + "' AND (RESPONSE = 1 AND RESPONSE_VALUE = 1) order by RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) members";
                    if (type == "viewNotResponseIncidentDetails")
                        command.CommandText = "SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', RESPONSE_UPDATED_AT, 'Z', '$$$(' +RESPONSE_VIA +')' FROM MEMBER_RESPONSE WHERE INC_ID ='" + dtInc.Rows[0]["INC_ID"].ToString() + "' AND RESPONSE = 0 order by RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) members";
                    //if (type== "viewNeedAssistanceIncidentDetails")
                    //command.CommandText = "SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)' FROM MEMBER_RESPONSE WHERE INC_ID =(SELECT INC_ID FROM INCIDENT WHERE ID= '" + incId + "') AND (RESPONSE = 1 AND (RESPONSE_VALUE = 0 OR RESPONSE_VALUE IS NULL)) order by USR_NAME FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) needAssisstanceMembers,'' safeMembers,'' unsafeMembers";
                    //if (type == "viewSafeIncidentDetails")
                    //    command.CommandText = "SELECT '' needAssisstanceMembers, LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)' FROM MEMBER_RESPONSE WHERE INC_ID =(SELECT INC_ID FROM INCIDENT WHERE ID= '" + incId + "') AND (RESPONSE = 1 AND RESPONSE_VALUE = 1) order by USR_NAME FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) safeMembers,'' unsafeMembers";
                    //if (type == "viewNotResponseIncidentDetails")
                    //    command.CommandText = "SELECT '' needAssisstanceMembers,'' safeMembers, LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)' FROM MEMBER_RESPONSE WHERE INC_ID =(SELECT INC_ID FROM INCIDENT WHERE ID= '" + incId + "') AND RESPONSE = 0 order by USR_NAME FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) unsafeMembers";
                    if (type == "viewAllIncidentDetails")
                        command.CommandText = "SELECT LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', RESPONSE_UPDATED_AT, 'Z', '$$$(' +RESPONSE_VIA +')' FROM MEMBER_RESPONSE WHERE INC_ID ='" + dtInc.Rows[0]["INC_ID"].ToString() + "' AND (RESPONSE = 1 AND (RESPONSE_VALUE = 0 OR RESPONSE_VALUE IS NULL)) order by RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) needAssisstanceMembers," +
                            "LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', RESPONSE_UPDATED_AT, 'Z' FROM MEMBER_RESPONSE WHERE INC_ID ='" + dtInc.Rows[0]["INC_ID"].ToString() + "' AND (RESPONSE = 1 AND RESPONSE_VALUE = 1) order by RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) safeMembers," +
                            "LTRIM(STUFF(( select ',' + USR_NAME +' (<@'+USR_ID+'>)$$$', RESPONSE_UPDATED_AT, 'Z' FROM MEMBER_RESPONSE WHERE INC_ID ='" + dtInc.Rows[0]["INC_ID"].ToString() + "' AND RESPONSE = 0 order by RESPONSE_UPDATED_AT DESC FOR XML PATH(''), TYPE).value('.', 'NVARCHAR(MAX)'), 1 , 1 , '')) unsafeMembers";
                }
                SqlDataAdapter daTeam = new SqlDataAdapter(command);
                DataTable dtTeam = new DataTable();
                dtTeam.TableName = "members";
                daTeam.Fill(dtTeam);
                return JsonConvert.SerializeObject(dtTeam, Newtonsoft.Json.Formatting.None);
            }
            else
                return "";
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getEventByType), _dbName, "", "");
            return "";
        }}

        public List<Incidents> getEventByIndex(string teamId, int eventIndex)
        {
            try
            {

            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = "SELECT TOP 2 * FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, *,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex +
            " SELECT DISTINCT INC_ID,USER_ID FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, *,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") "
            + "SELECT * FROM USER_DASHBOARD_METADATA WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, *,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") " +
              "SELECT DISTINCT INC_ID,CHANNEL_ID FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, *,CASE WHEN INC_STATUS_ID=101 THEN 'false' WHEN INC_STATUS_ID=102 THEN 'true' ELSE 'false' END isIncidentClosed FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") " +
              "SELECT * FROM CHANNEL_DASHBOARD_METADATA WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and ( IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") " +
              "SELECT * FROM INC_DASHBOARD_METADATA WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") " +
              "SELECT * FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") " +
              "SELECT * FROM MEMBER_RECUR_RESPONSE WHERE MEMBER_RESPONSE_ID IN (SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID IN (SELECT TOP 2 INC_ID FROM (SELECT ROW_NUMBER() OVER (ORDER BY INC_ID DESC) EVENT_INDEX, INC_ID FROM INCIDENT WHERE TEAM_ID='" + teamId + "' and (IS_TEMPLATE = 0 or IS_TEMPLATE is null))C WHERE EVENT_INDEX > " + eventIndex + ") )";

            SqlDataAdapter daaTeam = new SqlDataAdapter(command);
            DataSet dsTeam = new DataSet();
            daaTeam.Fill(dsTeam);

            DataTable dtTeam = dsTeam.Tables[0];
            DataTable dtUser = dsTeam.Tables[1];
            DataTable dtUserMetaData = dsTeam.Tables[2];
            DataTable dtChannel = dsTeam.Tables[3];
            DataTable dtChannelMetaData = dsTeam.Tables[4];
            DataTable dtIncDash = dsTeam.Tables[5];
            DataTable dtMemberResponse = dsTeam.Tables[6];
            DataTable dtMemberRecurResponse = dsTeam.Tables[7];

            List<Incidents> list = dtTeam.AsEnumerable().Select(row =>
                  new Incidents
                  {
                      teamId = row["TEAM_ID"].ToString(),
                      id = row["ID"].ToString(),
                      eventname = row["INC_NAME"].ToString(),
                      eventDesc = row["INC_DESC"].ToString(),
                      eventType = row["INC_TYPE"].ToString(),
                      channelId = row["CHANNEL_ID"].ToString(),
                      allowGuestUsers = row["ALLOW_GUEST_USERS"].ToString() == "" ? false : Convert.ToBoolean(row["ALLOW_GUEST_USERS"].ToString()),
                      createdby = row["CREATED_BY"].ToString(),
                      filterMembersByChannnel = row["FILTER_MEMBERS_BY_CHANNNEL"].ToString(),
                      eventMembers = row["INC_MEMBERS"].ToString(),
                      dashboardMetadataOneTime = row["DASHBOARD_TIMESTAMP"].ToString(),
                      createddate = row["CREATED_DATE"].ToString(),
                      guidance = row["GUIDANCE"].ToString(),
                      occursEvery = row["OCCURS_EVERY"].ToString(),
                      eventStartDate = row["RECUR_START_DATE"].ToString(),
                      eventEndDate = row["RECUR_END_DATE"].ToString(),
                      eventStartTime = row["RECUR_START_TIME"].ToString(),
                      eventEndTime = row["RECUR_END_TIME"].ToString(),
                      timeZone = row["TIME_ZONE"].ToString(),
                      isIncidentClosed = row["isIncidentClosed"].ToString() == "" ? false : Convert.ToBoolean(row["isIncidentClosed"].ToString()),
                      cron = row["CRON_EXPRESSION"].ToString(),
                      subEventType = row["SUB_INC_TYPE"].ToString(),
                      runAt = row["RUN_AT"].ToString(),
                      lastRunAt = row["LAST_RUN_AT"].ToString(),
                      completed = row["SUB_INC_COMPLETED"].ToString() == "" ? false : Convert.ToBoolean(row["SUB_INC_COMPLETED"].ToString()),
                      isTemplate = row["IS_TEMPLATE"].ToString() == "" ? false : Convert.ToBoolean(row["IS_TEMPLATE"].ToString()),
                      templateName = row["TEMPLATE_NAME"].ToString(),
                      isDraft = row["IS_DRAFT"].ToString() == "" ? false : Convert.ToBoolean(row["IS_DRAFT"].ToString()),
                      incidentType = Convert.ToInt16(row["INC_TYPE_ID"].ToString()),
                      Custom_textBox_1 = row["Custom_textBox_1"].ToString(),
                      Custom_textBox_2 = row["Custom_textBox_2"].ToString(),
                      selectedUsersIncResponse = dtUser.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                          new UserDashboardMetaData
                          {
                              userId = row3["USER_ID"].ToString(),
                              dashboardMetadata = dtUserMetaData.AsEnumerable().Where(row1 => row1["USER_ID"].ToString() == row3["USER_ID"].ToString()).Select(row4 =>
                              new DashboardMetaData
                              {
                                  runAt = row4["RUN_AT"].ToString(),
                                  msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                              }).ToList()
                          }).Distinct().ToList(),
                      selectedChannelsIncResponse = dtChannel.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                          new ChannelDashboardMetaData
                          {
                              channelId = row3["CHANNEL_ID"].ToString(),
                              dashboardMetadata = dtChannelMetaData.AsEnumerable().Where(row1 => row1["CHANNEL_ID"].ToString() == row3["CHANNEL_ID"].ToString()).Select(row4 =>
                              new DashboardMetaData
                              {
                                  runAt = row4["RUN_AT"].ToString(),
                                  msgTimeStamp = row4["MSG_TIMESTAMP"].ToString()
                              }).ToList()
                          }).Distinct().ToList(),
                      dashboardMetadataRecurring = dtIncDash.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>

                              new DashboardMetaData
                              {
                                  runAt = row3["RUN_AT"].ToString(),
                                  msgTimeStamp = row3["MSG_TIMESTAMP"].ToString()
                              }).ToList(),
                      members = dtMemberResponse.AsEnumerable().Where(row2 => row2["INC_ID"].ToString() == row["INC_ID"].ToString()).Select(row3 =>
                          new MemberResponse
                          {
                              userid = row3["USR_ID"].ToString(),
                              username = row3["USR_NAME"].ToString(),
                              messagedelivered = row3["MESSAGE_DELIVERED"].ToString() == "" ? false : Convert.ToBoolean(row3["MESSAGE_DELIVERED"].ToString()),
                              response = row3["RESPONSE"].ToString() == "" ? false : Convert.ToBoolean(row3["RESPONSE"].ToString()),
                              responsevalue = row3["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row3["RESPONSE_VALUE"].ToString()),
                              comment = row3["COMMENT"].ToString(),
                              responseMetadata = row3["MSG_TIMESTAMP"].ToString(),
                              recurrResponse = dtMemberRecurResponse.AsEnumerable().Where(row1 => row1["MEMBER_RESPONSE_ID"].ToString() == row3["MEMBER_RESPONSE_ID"].ToString()).Select(row4 =>
                                                new MemberRecurResponse
                                                {
                                                    runAt = row4["RUN_AT"].ToString(),
                                                    msgTimeStamp = "",
                                                    response = row4["RESPONSE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE"].ToString()),
                                                    responsevalue = row4["RESPONSE_VALUE"].ToString() == "" ? false : Convert.ToBoolean(row4["RESPONSE_VALUE"].ToString()),
                                                    comment = row4["COMMENT"].ToString(),
                                                    responseMetadata = row4["RESPONSE_METADATA"].ToString(),
                                                }).ToList()
                          }).Distinct().ToList(),

                  }).ToList();

            return list;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getEventByIndex), _dbName, teamId, "");
            return new List<Incidents>();
        }}

        public async Task<bool> updateMemberResponseInEvent(string incId, List<MemberResponse> mrs)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            SqlCommand command = new SqlCommand("SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "'",cn);
            incId = command.ExecuteScalar().ToString();
            cn.Close();
            foreach (MemberResponse mr in mrs)
            {
              await updateMemberResponse(incId, mr);
            }
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateMemberResponseInEvent), _dbName, "", "");
            return false;
        }}

        public async Task<bool> updateMemberResponseStatus(string incId,string userId,string response,string runAt="", string resp_via = "slack")
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            SqlCommand command = new SqlCommand("SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "'", cn);
            incId = command.ExecuteScalar().ToString();
            if (runAt != "null" && runAt != "")
            {
                command.CommandText = "SELECT MEMBER_RESPONSE_ID FROM MEMBER_RESPONSE WHERE INC_ID='" + incId + "' AND USR_ID='" + userId + "'";
                object respMemberId = command.ExecuteScalar();

                string userQuery = @"UPDATE MEMBER_RECUR_RESPONSE SET RESPONSE= 1,RESPONSE_VALUE= '" + response + "', RESPONSE_UPDATED_AT= GETDATE(), RESPONSE_VIA = '"+resp_via+"'" + " WHERE MEMBER_RESPONSE_ID='" + respMemberId + "' AND RUN_AT='" + runAt + "'" ;
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                cmdTeamExists.ExecuteNonQuery();
            }
            else
            {
                string userQuery = @"UPDATE dbo.MEMBER_RESPONSE SET MESSAGE_DELIVERED=1,RESPONSE= 1,RESPONSE_VALUE= '" + response + "', RESPONSE_UPDATED_AT = GETDATE() , RESPONSE_VIA = '"+resp_via+"' WHERE INC_ID='" + incId + "' AND USR_ID='" + userId + "'";
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                cmdTeamExists.ExecuteNonQuery();

            }
            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateMemberResponseStatus), _dbName, "", userId);
            return false;
        }}

        public async Task<bool> updateMemberResponseReminder(string memberResponseId)
        {
            try
            {

            bool result = true;
            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            SqlCommand command = cn.CreateCommand();
            //incId = command.ExecuteScalar().ToString();
                string userQuery = @"UPDATE MEMBER_RESPONSE SET REMINDER_COUNTER = REMINDER_COUNTER + 1, LAST_REMINDER_SENT_AT = GETDATE() WHERE MEMBER_RESPONSE_ID = " + memberResponseId;
                SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                cmdTeamExists.ExecuteNonQuery();

            cn.Close();
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateMemberResponseReminder), _dbName, "", "");
            return false;
        }}
        public async Task<bool> insertMemberResponseInEvent(string incId, string mrs)
        {
            try
            {

            bool result = true;
            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            SqlCommand command = new SqlCommand("SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "'", cn);
            incId = command.ExecuteScalar().ToString();

            command = new SqlCommand("SELECT TOP 1 * FROM MEMBER_RESPONSE WHERE INC_ID=0", cn);
            SqlDataAdapter daaTeam = new SqlDataAdapter(command);
            DataTable data = new DataTable();
            daaTeam.Fill(data);

            mrs =mrs.Replace("\"incId\"", incId);
            data = Newtonsoft.Json.JsonConvert.DeserializeObject<DataTable>(mrs);
            using (var bulk = new SqlBulkCopy(cn))
            {
                bulk.DestinationTableName = "MEMBER_RESPONSE";
                bulk.WriteToServer(data);
            }
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(insertMemberResponseInEvent), _dbName, "", "");
            return false;
        }}
        public object? getDataForReminders(string teamId, bool fromResend = false)
        {
            try
            {

            using SqlConnection cn = new SqlConnection(connectionString);
                // A team can have several INSTALLATION_DETAILS rows (one per installer) holding the same team-level
                // settings, so both subqueries must return a single value: take the team's newest row.
                string extraClause = "AND CREATED_DATE > (SELECT TOP 1 SEND_REMINDER_ENABLED_AT FROM INSTALLATION_DETAILS WHERE TEAM_ID = @TEAM_ID AND SEND_REMINDERS = 1 ORDER BY INSTALLATION_DETAILS_ID DESC)";
                string extraClause2 = @" AND MR.REMINDER_COUNTER < (SELECT TOP 1 REMINDER_COUNT FROM INSTALLATION_DETAILS WHERE TEAM_ID = @TEAM_ID AND SEND_REMINDERS = 1 ORDER BY INSTALLATION_DETAILS_ID DESC)";
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = @"DECLARE @TEAM_ID NVARCHAR(20);
                                    SET @TEAM_ID = '" + teamId + @"';
                                    SELECT INC_ID, CHANNEL_ID,INC_TYPE_ID as incidentType,CUSTOM_TEXTBOX_1 as CUSTOM_TEXTBOX_1 ,CUSTOM_TEXTBOX_2 as CUSTOM_TEXTBOX_2, CREATED_BY, INC_NAME, ID FROM INCIDENT WHERE TEAM_ID = @TEAM_ID
                                    AND isnull(INC_STATUS_ID, 101) != 102 AND IS_TEMPLATE = 0 " + (fromResend ? "" : extraClause) + @" ;
                                    SELECT MR.*, TM.USR_PHONE, TM.HAS_LICENSE FROM MEMBER_RESPONSE MR
                                    LEFT JOIN TEAM_MEMBERS TM ON TM.USR_ID = MR.USR_ID
                                    WHERE INC_ID IN(SELECT INC_ID FROM INCIDENT WHERE TEAM_ID = @TEAM_ID AND
                                    isnull(INC_STATUS_ID, 101) != 102 AND IS_TEMPLATE = 0 " + (fromResend ? "" : extraClause) + ") " + (fromResend ? "" : extraClause2);
                DataSet dtData = new DataSet();
                SqlDataAdapter da = new SqlDataAdapter(command);
                da.Fill(dtData);
                cn.Close();
                return JsonConvert.SerializeObject(dtData);

            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getDataForReminders), _dbName, teamId, "");
            return null;
        }}
        public bool updateRecurringDashboardMetadata(string incId,List<DashboardMetaData> dashboardMetaDataS)
        {
            try
            {

            bool result = true;
            using SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            SqlCommand command = new SqlCommand("SELECT INC_ID FROM INCIDENT WHERE ID='" + incId + "'", cn);
            incId = command.ExecuteScalar().ToString();

            foreach (DashboardMetaData dashboardMetaData in dashboardMetaDataS)
            {
                command.CommandText = "SELECT INC_ID FROM INC_DASHBOARD_METADATA WHERE INC_ID='" + incId + "' AND RUN_AT='" + dashboardMetaData.runAt + "'";
                command.Connection = cn;

                object respIncId = command.ExecuteScalar();
                int rowsAffect = 0;
                if (respIncId == "" || respIncId == null)
                {
                    string memberQuery = @"INSERT INTO dbo.INC_DASHBOARD_METADATA ([INC_ID],[RUN_AT],[MSG_TIMESTAMP]) VALUES ";
                    memberQuery += " ('" + incId + "','" + dashboardMetaData.runAt + "','" + dashboardMetaData.msgTimeStamp + "')";
                    SqlCommand cmdMemberExists = new SqlCommand(memberQuery, cn);
                    rowsAffect = cmdMemberExists.ExecuteNonQuery();
                }
                else
                {
                    string userQuery = @"UPDATE dbo.INC_DASHBOARD_METADATA SET MSG_TIMESTAMP='" + dashboardMetaData.msgTimeStamp + "' WHERE INC_ID='" + incId + "' AND RUN_AT='" + dashboardMetaData.runAt + "'";
                    SqlCommand cmdTeamExists = new SqlCommand(userQuery, cn);
                    rowsAffect = cmdTeamExists.ExecuteNonQuery();
                }
                if (rowsAffect == 0)
                {
                    result = false;
                }
            }
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateRecurringDashboardMetadata), _dbName, "", "");
            return false;
        }}
        public object? getDataForIncidentExport(string incId)
        {
            try
            {

            SqlConnection cn = new SqlConnection(connectionString);
            cn.Open();
            var command = new SqlCommand();
            command.Connection = cn;
            command.CommandText = @"SELECT I.INC_NAME, TMC.USR_NAME AS CREATED_BY, I.CREATED_DATE, TMR.USR_NAME AS MEMBER_RESPONDED,
MR.MESSAGE_DELIVERED,I.INC_TYPE_ID as incidentType,
                                    MR.RESPONSE_VALUE, MR.RESPONSE, MR.RESPONSE_UPDATED_AT
                                    FROM 
                                    INCIDENT I
                                    LEFT JOIN MEMBER_RESPONSE MR ON I.INC_ID = MR.INC_ID
                                    LEFT JOIN TEAM_MEMBERS TMR ON TMR.USR_ID = MR.USR_ID
                                    LEFT JOIN TEAM_MEMBERS TMC ON TMC.USR_ID = I.CREATED_BY
                                    WHERE I.ID ='" + incId + "'";
            DataSet dtData = new DataSet();
            SqlDataAdapter da = new SqlDataAdapter(command);
            da.Fill(dtData);
            cn.Close();
            return JsonConvert.SerializeObject(dtData);
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(getDataForIncidentExport), _dbName, "", "");
            return null;
        }}

        public bool updateMsgDeliveredStatus(string incId, string userId)
        {
            try
            {

                SqlConnection cn = new SqlConnection(connectionString);
                cn.Open();
                var command = new SqlCommand();
                command.Connection = cn;
                command.CommandText = @"UPDATE MEMBER_RESPONSE SET MESSAGE_DELIVERED = 1, MESSAGE_DELIVERED_AT = GETDATE() 
                                    WHERE INC_ID = '" + incId + "' AND USR_ID = '" + userId + "'";
                int rowsAffected = command.ExecuteNonQuery();
                cn.Close();
                return (rowsAffected > 0);
            
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(updateMsgDeliveredStatus), _dbName, "", userId);
            return false;
        }}

        //public  string ResponseTime(string userid, string time)
        //{
        //    try
        //    {
        //        SqlConnection cn = new SqlConnection(connectionString);
        //        cn.Open();
        //        var command = new SqlCommand();
        //        command.Connection = cn;
        //        command.CommandText = "";
              
        //        int rowsAffected = command.ExecuteNonQuery();
        //        cn.Close();
        //        return "";
        //    }
        //    catch (Exception ex)
        //    {
        //        return "";
        //    }
        //}

        public string ResponseTime(string userId, string incidentId)
        {
            try
            {

            string result = "PROCESS";
           // string connectionString = ConfigurationManager.ConnectionStrings["YourConnectionString"].ConnectionString;
            using (SqlConnection con = new SqlConnection(connectionString))
            using (SqlCommand cmd = new SqlCommand("sp_CheckNoClick", con))
            {
                cmd.CommandType = CommandType.StoredProcedure;
                cmd.Parameters.Add("@UserId", SqlDbType.NVarChar, 50).Value = userId;
                cmd.Parameters.Add("@IncidentId", SqlDbType.NVarChar, 100).Value = incidentId;
                cmd.Parameters.Add("@NoTime", SqlDbType.DateTime).Value = DateTime.UtcNow;
                con.Open();
                object dbResult = cmd.ExecuteScalar();
                if (dbResult != null)
                    result = dbResult.ToString();
            }
            return result;
        
            }
        catch (Exception ex)
        {
            RepositoryErrorHelper.Notify(ex, nameof(IncidentRepository), nameof(ResponseTime), _dbName, "", userId);
            return "";
        }}
    }
}
