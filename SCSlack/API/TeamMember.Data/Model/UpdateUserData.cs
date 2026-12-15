using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace TeamMember.Data.Model
{
    public class UpdateUserData
    {
        public string teamId { get; set; }
        public List<TeamMembers> toBeAddedMembers { get; set; }
        public List<TeamMembers> toBeUpdatedMembers { get; set; }
    }
}
