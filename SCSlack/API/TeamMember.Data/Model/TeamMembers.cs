using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace TeamMember.Data.Model
{
    public class TeamMembers
    {
        /// <summary>
        /// user_id
        /// </summary>
        /// <example></example>
        public string userId { get; set; }

        /// <summary>
        /// user_name
        /// </summary>
        /// <example></example>
        public string userName { get; set; }

        /// <summary>
        /// slack_user_name
        /// </summary>
        /// <example></example>
        public string? slackUserName { get; set; }
        /// <summary>
        /// timeZone
        /// </summary>
        /// <example></example>
        public string timeZone { get; set; }
        /// <summary>
        /// userPhone
        /// </summary>
        /// <example></example>
        public string? userPhone { get; set; }
        /// <summary>
        /// isGuestUser
        /// </summary>
        /// <example></example>
        public bool isGuestUser { get; set; }
        /// <summary>
        /// isDeleted
        /// </summary>
        /// <example></example>
        public bool? isDeleted { get; set; }
        public string? WORK_ADDRESS { get; set; }
        public string? WORK_ADDRESS_CITY { get; set; }
        public string? WORK_ADDRESS_COUNTRY { get; set; }
        public string? HOME_ADDRESS { get; set; }
        public string? HOME_ADDRESS_CITY { get; set; }
        public string? HOME_ADDRESS_COUNTRY { get; set; }
        public bool? IS_CONSULTANT { get; set; }
        public string? HAS_LICENSE { get; set; }
    }
}
