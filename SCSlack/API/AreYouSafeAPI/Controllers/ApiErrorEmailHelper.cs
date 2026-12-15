using AreYouSafe.Common.Email;

namespace AreYouSafeAPI.Controllers
{
    internal static class ApiErrorEmailHelper
    {
        public static void Notify(Exception ex, MyConfiguration? config,
            string operation, string message = "",
            string teamId = "", string userId = "", string teamName = "")
        {
            new SendErrorEmailEx().sendExpectionErrorEmailtoAvista(
                subject: $"AreYouSafeAPI: {operation}",
                message: message,
                teamId: teamId,
                memid: userId,
                teamname: teamName,
                e: ex,
                DBNAME: config?.DB_NAME ?? "",
                functionName: operation);
        }
    }
}
