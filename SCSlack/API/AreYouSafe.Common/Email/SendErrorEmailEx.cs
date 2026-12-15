using System.Diagnostics;
using System.Net;
using System.Net.Mail;

namespace AreYouSafe.Common.Email
{
    public class SendErrorEmailEx
    {
        public void sendExpectionErrorEmailtoAvista(string subject, string message = "", string teamId = "", string memid = "", string teamname = "", Exception? e = null, string DBNAME = "", string functionName = "")
        {
            try
            {
                DateTime aDate = DateTime.UtcNow;

                TimeZoneInfo tzi = TimeZoneInfo.FindSystemTimeZoneById("India Standard Time");
                DateTime localTime = TimeZoneInfo.ConvertTimeFromUtc(aDate, tzi);
                MailMessage mail = new MailMessage();
                mail.To.Add("errors@safetycheck.in");
                mail.From = new MailAddress("help@safetycheck.in");
                mail.Subject = subject;
                mail.IsBodyHtml = true;

                string callerFunctionName = GetCallerFunctionName();
                string resolvedFunctionName = string.IsNullOrWhiteSpace(functionName)
                    ? (!string.IsNullOrWhiteSpace(callerFunctionName) ? callerFunctionName : subject)
                    : functionName;
                string briefSummary = string.IsNullOrWhiteSpace(message) ? "Unhandled application error occurred." : message;
                string errorMessage = e?.Message ?? "No exception message available.";
                string errorStack = e?.StackTrace ?? "No stack trace available.";
                string innerError = e?.InnerException?.ToString() ?? "N/A";
                string safeTeamId = string.IsNullOrWhiteSpace(teamId) ? "N/A" : WebUtility.HtmlEncode(teamId);
                string safeUserId = string.IsNullOrWhiteSpace(memid) ? "N/A" : WebUtility.HtmlEncode(memid);
                string safeTeamName = string.IsNullOrWhiteSpace(teamname) ? "N/A" : WebUtility.HtmlEncode(teamname);
                string safeFunctionName = WebUtility.HtmlEncode(resolvedFunctionName ?? "N/A");
                string safeSummary = WebUtility.HtmlEncode(briefSummary);
                string safeErrorMessage = WebUtility.HtmlEncode(errorMessage);
                string safeErrorStack = WebUtility.HtmlEncode(errorStack);
                string safeInnerError = WebUtility.HtmlEncode(innerError);
                string safeDbName = string.IsNullOrWhiteSpace(DBNAME) ? "N/A" : WebUtility.HtmlEncode(DBNAME);

                mail.Body = "Hi,<br/><br/>" +
                    "<b>Brief Summary:</b> " + safeSummary +
                    "<br/><br/>" +
                    "<b>Function/Operation:</b> " + safeFunctionName +
                    "<br/><br/>" +
                    "<b>Database:</b> " + safeDbName +
                    "<br/><br/>" +
                    "<b>Team Id:</b> " + safeTeamId +
                    "<br/><br/>" +
                    "<b>User Id:</b> " + safeUserId +
                    "<br/><br/>" +
                    "<b>Team Name:</b> " + safeTeamName +
                    "<br/><br/>" +
                    "<b>Error Message:</b> " + safeErrorMessage +
                    "<br/><br/>" +
                    "<b>Stack Trace:</b><br/><pre>" + safeErrorStack + "</pre>" +
                    "<br/>" +
                    "<b>Inner Exception:</b><br/><pre>" + safeInnerError + "</pre>" +
                    "<br/>" +
                    "<b>Date:</b> " + localTime.ToString("MM/dd/yyyy HH:mm") +
                    "<br/><br/>" +
                    "Thank you,<br/>" +
                    "Team Board bot";
                SmtpClient SmtpServer = new SmtpClient(Environment.GetEnvironmentVariable("ERROR_EMAIL_SMTP_HOST"));
                SmtpServer.Port = 587;
                SmtpServer.Credentials = new NetworkCredential(
                    Environment.GetEnvironmentVariable("ERROR_EMAIL_SMTP_USER"),
                    Environment.GetEnvironmentVariable("ERROR_EMAIL_SMTP_PASSWORD"));
                SmtpServer.Send(mail);
            }
            catch
            {
                // Do not mask the original exception if email send fails
            }
        }

        private string GetCallerFunctionName()
        {
            try
            {
                var stackTrace = new StackTrace();
                var frame = stackTrace.GetFrame(2);
                var method = frame?.GetMethod();
                if (method == null)
                {
                    return "";
                }

                return $"{method.DeclaringType?.Name}.{method.Name}";
            }
            catch
            {
                return "";
            }
        }
    }
}
