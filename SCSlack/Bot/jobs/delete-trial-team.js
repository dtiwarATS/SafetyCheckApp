const slackapi = require("../lib/api.js");
const MailServer = require("../lib/mailServer.js");

const errorNotifyMailServer = new MailServer("html", true);

async function deleteTrialTeamJob() {
  const startTime = new Date();
  console.log(
    `Delete trial team job started at ${startTime.toLocaleString()}`,
  );

  try {
    const result = await slackapi.deleteTrialTeams();

    if (result?.success === false) {
      const errMsg =
        result.errorMessage ||
        result.error ||
        "deleteTrialTeams returned success: false";
      throw new Error(
        typeof errMsg === "string" ? errMsg : JSON.stringify(errMsg),
      );
    }

    console.log("Delete trial team job completed:", result);
    console.log(
      `Delete trial team job finished at ${new Date().toLocaleString()}`,
    );
  } catch (error) {
    console.log("Fatal error in delete trial team job:", error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      "Fatal error in delete trial team cron job",
    );
    throw error;
  }
}

if (require.main === module) {
  deleteTrialTeamJob()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = { deleteTrialTeamJob };
