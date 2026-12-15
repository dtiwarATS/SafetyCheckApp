using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class MemberRecurResponse
    {
        public string runAt { get; set; }
        public string msgTimeStamp { get; set; }
        public bool response { get; set; }
        public bool responsevalue { get; set; }
        public string comment { get; set; }
        public string responseMetadata { get; set; }
    }
}
