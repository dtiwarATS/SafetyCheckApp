using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace TeamMember.Data.Model
{
    public class UserInfo
    {
        /// <summary>
        /// teamId
        /// </summary>
        /// <example></example>
        public string teamId { get; set; }
        public int userCount { get; set; }

        /// <summary>
        /// teamMembers
        /// </summary>
        /// <example></example>
        public List<TeamMembers> teamMembers { get; set; }
    }
}
