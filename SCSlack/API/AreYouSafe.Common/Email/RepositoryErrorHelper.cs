namespace AreYouSafe.Common.Email
{
    public static class RepositoryErrorHelper
    {
        public static void Notify(Exception ex, string repositoryName, string methodName, string dbName = "", string teamId = "", string userId = "")
        {
            new SendErrorEmailEx().sendExpectionErrorEmailtoAvista(
                subject: $"AreYouSafe: {repositoryName}.{methodName}",
                message: ex.Message,
                teamId: teamId,
                memid: userId,
                e: ex,
                DBNAME: dbName,
                functionName: methodName);
        }
    }
}
