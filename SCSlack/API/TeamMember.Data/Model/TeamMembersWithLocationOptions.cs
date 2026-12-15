using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace TeamMember.Data.Model
{
    public class TeamMembersWithLocationOptions
    {
        /// <summary>
        /// teamId
        /// </summary>
        public string teamId { get; set; }
        
        /// <summary>
        /// teamMembers
        /// </summary>
        public List<TeamMembers> teamMembers { get; set; }
    }
}

