using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace Incident.Data.Model
{
    public class Feedback
    {
        public string userId { get;set; }
        public string userName { get; set; }
        public string workspaceName { get; set; }
        public string botAccessToken { get; set; }
        public string userEmail { get; set; }
        public string feedbackContent { get; set; }
    }


    public class SmsLogs
    {
        public string USER_ID { get; set; }
        public string IS_FROM { get; set; }
        public string PHONE_NUMBER { get; set; }
        public string INCIDENT_ID { get; set; }
        public string DELIVERY_STATUS { get; set; }
        public string MESSAGE_TYPE { get; set; }
        public string ACTION_TYPE { get; set; }
        public string MESSAGE_CONTENT { get; set; }
        public string INTERACTION_VALUE { get; set; }
        public string ERROR_MESSAGE { get; set; }
        public string EventDateTime { get; set; }
        public JsonElement? NOTIFICATION_CHARGES { get; set; }

    }
}
