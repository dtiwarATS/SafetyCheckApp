using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class RecurCron
    {
        public string incId { get; set; }
        public string cron { get; set; }
        public string runAt { get; set; }
        public string lastRunAt { get; set; }
        public string completed { get; set; }
    }
}
