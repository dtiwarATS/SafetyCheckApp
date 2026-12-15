using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class MemberResponse
    {
        public string userid { get; set; }
        public string username { get; set; }
        public bool messagedelivered { get; set; }
        public bool response { get; set; }
        public bool responsevalue { get; set; }
        public string comment { get; set; }
        public string responseMetadata { get; set; }
        public List<MemberRecurResponse> recurrResponse { get; set; }
    }
}
