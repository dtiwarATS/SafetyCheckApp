using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace TeamMember.Data.Model
{
    public class LicenseData
    {
        /// <summary>
        /// teamId
        /// </summary>
        /// <example></example>
        public string TeamId { get; set; }
        public string[] UserIds { get; set; }
    }
}
