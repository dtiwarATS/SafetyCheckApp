using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class ChannelDashboardMetaData
    {
        public string channelId { get; set; }
        public List<DashboardMetaData> dashboardMetadata { get; set; }
    }
}
