const { parentPort } = require("worker_threads");
const parser = require("cron-parser");
const bot = require("../lib/bot");

const MailServer = require("../lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", true);

// const queue = require(queueFile);
const slackapi = require("../lib/api");

(async () => {
  // filter out all the job to executed
  const subEvent = await slackapi.getAllSubEventData();
  let currentTime = Date.now();
  let filterjob = (job) => {
    //return true;
    let strEndData = job.eventEndDate + " " + job.eventEndTime;
    let endDateTime = new Date(strEndData);
    let isIncidentClosed = job.isIncidentClosed == true;
    return (
      currentTime > new Date(job.runAt).getTime() &&
      new Date() >= new Date(job.eventStartDate) &&
      new Date() <= endDateTime &&
      !isIncidentClosed
    );
  };

  let jobsToBeExecutedArr = subEvent?.filter((job) => filterjob(job)) || [];

  // console.log(jobsToBeExecutedArr);

  // send msgs
  await Promise.all(
    jobsToBeExecutedArr.map(async (job) => {
      // send slack msg and change the runAt time of the job to next interval
      try {
        // TODO: return a success flag from 'sendRecurrEventMsg' and then do the file write operation
        const { id, cron, timeZone } = job;
        const options = { tz: timeZone };
        let allEventMsgDelivered = await bot.sendRecurrEventMsg(job, job.runAt);

        if (allEventMsgDelivered) {
          const index = subEvent.findIndex((r) => r.id === id);

          if (index > -1) {
            let interval = parser.parseExpression(cron, options);
            let nextRunAtUTC = interval.next().toISOString();
            subEvent[index].lastRunAt = job.runAt;
            subEvent[index].runAt = nextRunAtUTC;
            subEvent[index].completed = true;
            await slackapi.addRecurrSubEvents(
              subEvent[index].cron,
              subEvent[index].runAt,
              subEvent[index].lastRunAt,
              subEvent[index].id,
              "true"
            );
          }
        }
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `ERROR occured while executing the job. Job Id: ${job.id}`
        );
      }
    })
  );

  // signal to parent that the job is done
  if (parentPort) parentPort.postMessage("done");
  else process.exit(0);
})();
