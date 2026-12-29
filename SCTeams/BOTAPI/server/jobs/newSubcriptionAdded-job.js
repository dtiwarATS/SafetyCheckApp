const { parentPort } = require("worker_threads");
const parser = require("cron-parser");
const bot = require("../bot/bot");
const db = require("../db");
const { formatedDate } = require("../utils");
const incidentService = require("../services/incidentService");
const moment = require("moment-timezone");
const { AYSLog } = require("../utils/log");
const { sendProactiveMessaageToUser } = require("../api/apiMethods");
const {
  getTypeThreeSubscriptionStartedCard,
} = require("../bot/subscriptionCard");
const { processSafetyBotError } = require("../models/processError");
const { runGuardedJob } = require("../utils/jobGuard");
(async () => {
  await runGuardedJob(
    "newSubcriptionAdded",
    async () => {
  const sendProactiveMessage = async (sqlQuery, subcriptionMessage) => {
    const log = new AYSLog();
    let saveLog = false;
    try {
      let currentDateTime = moment(new Date()).utc().format("YYYY-MM-DD HH:mm");
      log.addLog(
        `Start sendProactiveMessage - ${subcriptionMessage} : currentDateTime - ${currentDateTime}`
      );
      let jobsToBeExecutedArr = await db.getDataFromDB(sqlQuery);
      log.addLog(`jobsToBeExecutedArr length - ${jobsToBeExecutedArr.length}`);
      if (jobsToBeExecutedArr != null && jobsToBeExecutedArr.length > 0) {
        await Promise.all(
          jobsToBeExecutedArr.map(async (job) => {
            try {
              log.addLog(`start subscription ID - ${job.ID}`);
              log.addLog(`job obj - ${JSON.stringify(job)}`);
              const subscriptionType = job.SubscriptionType;
              const memberCount = job.memberCount != null ? job.memberCount : 0;
              const subscriptionDate = job.SubscriptionDate;
              const expiryDate = job.ExpiryDate;

              const userObj = {
                id: job.user_id,
                name: job.user_name,
              };
              let card = getTypeThreeSubscriptionStartedCard(
                memberCount,
                subscriptionDate,
                expiryDate,
                userObj
              );

              const member = [userObj];
              log.addLog(
                `send  ${subcriptionMessage} type-${subscriptionType} to ${job.user_id} start`
              );
              await sendProactiveMessaageToUser(
                member,
                card,
                null,
                job.serviceUrl,
                job.tenantid,
                log,
                job.user_aadobject_id
              );
              log.addLog(
                `send  ${subcriptionMessage} type-${subscriptionType} proactive messaage to ${job.user_id} successfully`
              );
              await incidentService.updateSubcriptionProcessFlag(
                job.ID,
                job.user_aadobject_id
              );
              saveLog = true;
              log.addLog(`End subscription ID - ${job.ID}`);
            } catch (err) {
              console.log(err);
              log.addLog(`Error occured: ${err}`);
              processSafetyBotError(
                err,
                "",
                "",
                job.user_aadobject_id,
                "error in sendProactiveMessage subscription ID-" + job.ID
              );
            }
          })
        );
      }
    } catch (err) {
      log.addLog(`Error occured: ${err}`);
      processSafetyBotError(
        err,
        "",
        "",
        "",
        "error in sendProactiveMessage newSubscriptionAdded Job jobsToBeExecutedArr=" +
          JSON.stringify(jobsToBeExecutedArr)
      );
    } finally {
      log.addLog(`End sendProactiveMessage -  ${subcriptionMessage}`);
      if (saveLog) {
        await log.saveLog();
      }
    }
  };

  // Tenant model: the views have one row per team / per user per team. Pick ONE install row and ONE
  // purchaser row so each new subscription gets one message, not one per team.
  let sqlNewSubcription = `select sd.ID, usr.user_aadobject_id, usr.user_id, usr.user_name, sd.TenantId tenantid, inst.serviceUrl, sd.SubscriptionType,
    sd.TermUnit, convert(varchar, sd.SubscriptionDate, 101) SubscriptionDate, convert(varchar, sd.ExpiryDate, 101) ExpiryDate,
    sd.UserLimit memberCount
    from dbo.vw_LegacySubscription sd
    outer apply (select top 1 i.serviceUrl from dbo.vw_LegacyInstallation i
                 where i.SubscriptionDetailsId = sd.ID and i.serviceUrl is not null
                 order by case when i.uninstallation_date is null then 0 else 1 end, i.created_date) inst
    outer apply (select top 1 u.user_aadobject_id, u.user_id, u.user_name from dbo.vw_LegacyTeamsUser u
                 where u.user_aadobject_id = sd.UserAadObjId and u.tenantid = sd.TenantId
                 order by case when u.user_id is null then 1 else 0 end) usr
    where sd.SubscriptionType in (3) and isProcessed = 0`;
  await sendProactiveMessage(sqlNewSubcription, "newSubscription");
    },
    { exitWhenSkipped: false },
  );

  // signal to parent that the job is done
  if (parentPort) parentPort.postMessage("done");
  else process.exit(0);
})();
