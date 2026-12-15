using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using TeamMember.Data.Interface;

namespace TeamMember.Data.Model
{
    public class UserWorkDayInfo
    {
        public string USERNAME { get; set; }
        public string TEAMID { get; set; }
        public string? PHONENO { get; set; }
        public string? WORK_ADDRESS { get; set; }
        public string? WORK_ADDRESS_CITY { get; set; }
        public string? WORK_ADDRESS_COUNTRY { get; set; }
        public string? HOME_ADDRESS { get; set; }
        public string? HOME_ADDRESS_CITY { get; set; }
        public string? HOME_ADDRESS_COUNTRY { get; set; }
        public bool IS_CONSULTANT { get; set; }
    }

}
