using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class Incidents
    {
        public string id { get; set; }
        public int incId { get; set; }
        public string eventname { get; set; }
        public string eventDesc { get; set; }
        public string eventType { get; set; }
        public string createdby { get; set; }
        public string channelId { get; set; }
        public string teamId { get; set; }
        public string createddate { get; set; }
        public bool allowGuestUsers { get; set; }
        public bool allowConsultants { get; set; }
        public string filterMembersByChannnel { get; set; }

        public string? filterByCountry { get; set; }
        public string? filterByCity { get; set; }
        public string eventMembers { get; set; }
        public List<MemberResponse> members { get; set; }
        public string guidance { get; set; }
        public List<ChannelDashboardMetaData> selectedChannelsIncResponse { get; set; }
        public List<UserDashboardMetaData> selectedUsersIncResponse { get; set; }
        public string dashboardMetadataOneTime { get; set; }
        public List<DashboardMetaData> dashboardMetadataRecurring { get; set; }
        public string occursEvery { get; set; }
        public string eventStartDate { get; set; }
        public string eventEndDate { get; set; }
        public string eventStartTime { get; set; }
        public string eventEndTime { get; set; }
        public string timeZone { get; set; }
        public bool isIncidentClosed { get; set; }
        public string subEventType { get; set; }
        public string cron { get; set; }
        public string runAt { get; set; }
        public string lastRunAt { get; set; }
        public bool completed { get; set; }
        public bool isTemplate { get; set; }
        public string templateName { get; set; }
        public bool isDraft { get; set; }
        public List<IncFile> files { get; set; }

        public int incidentType { get; set; }
        public string Custom_textBox_1 { get; set; }
        public string Custom_textBox_2 { get; set; }

        public string CreatedByName { get; set; }

        /// <summary>
        /// Attachments on an UPDATE: true = replace INC_FILES with <see cref="files"/>; false = leave INC_FILES untouched;
        /// null (older bot) = previous behavior (templates: untouched, incidents/drafts: replaced).
        /// </summary>
        public bool? replaceFiles { get; set; }

    }
}
