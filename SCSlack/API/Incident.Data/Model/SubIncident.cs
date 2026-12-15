using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class SubIncident
    {
        public string id { get; set; }
        public string eid { get; set; }
        public string eventname { get; set; }
        public string eventStartDate { get; set; }
        public string eventStartTime { get; set; }
        public string eventEndDate { get; set; }
        public string eventEndTime { get; set; }
        public string subEventType { get; set; }
        public string cron { get; set; }
        public string runAt { get; set; }
        public string lastRunAt { get; set; }
        public string timeZone { get; set; }
        public bool completed { get; set; }
    }
}
