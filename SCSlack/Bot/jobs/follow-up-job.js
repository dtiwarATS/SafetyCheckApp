const { WebClient } = require("@slack/client");
const axios = require("axios");
var fs = require("fs");
const path = require("path");
let dataDirPath = path.join(__dirname, "");
const bot = require("../lib/bot.js");
const MailServer = require("../lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", true);
const slackapi = require("../lib/api.js");

(async () => {
  var d = new Date();
  console.log(`This is a follow-up job running  at ${d.toLocaleString()}`);
  // filter out all the job to executed

  runFollowupIncidents();
  // signal to parent that the job is done
  // if (parentPort) parentPort.postMessage("done");
  // else process.exit(0);
})();

async function runFollowupIncidents() {
  const teams = await slackapi.getTeamsForReminders();
  if (teams && teams.length > 0) {
    for (const team of teams) {
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == team.team_id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else teamObj = await bot.handleBotAccess(team.team_id, team.user_id);
      var data = await slackapi.getDataForReminders(team.team_id);

      let companyData = teamObj?.details?.companyDetails;
      const slackToken = companyData.access_token;
      const slackClient = new WebClient(slackToken);
      var incidents = data.Table;
      var memberResponses = data.Table1;
      if (incidents && incidents.length > 0) {
        incidents = incidents.filter(
          (incident) =>
            incident.INC_STATUS_ID != 102 &&
            incident.APP_ID == process.env.APP_ID
        );
        for (const element of incidents) {
          let eventData = await slackapi.getEventData(
            element.INC_ID,
            team.team_id
          );
          if (!eventData?.id) {
            console.log(
              `Skipping follow-up for incident ${element.INC_ID}: event data unavailable`
            );
            continue;
          }
          let incResponses = memberResponses.filter(
            (mr) =>
              mr.INC_ID == element.INC_ID &&
              !mr.RESPONSE &&
              mr.REMINDER_COUNTER < team.reminderCount &&
              (mr.HAS_LICENSE || mr.HAS_LICENSE.toLowerCase() == "true")
          );

          if (incResponses && incResponses.length > 0) {
            // Batch trial quota for SMS follow-ups (avoid per-user API calls).
            let allowedSms = null; // null = unlimited / not applicable
            let smsSentSoFar = 0;
            try {
              const isTrialTeam = !team?.subscription_end_date && !team?.subscriptionEndDate;
              const quotaTeamId = team?.team_id;
              if (isTrialTeam && quotaTeamId) {
                const smsEligible = incResponses.filter((ir) => {
                  if (!ir?.USR_PHONE) return false;
                  // We'll only count messages that are eligible to be sent now (diffMins >= period).
                  let ctime = new Date();
                  let diff =
                    ir.LAST_REMINDER_SENT_AT == undefined
                      ? 0
                      : ctime.getTime() +
                        ctime.getTimezoneOffset() * 60 * 1000 -
                        new Date(ir.LAST_REMINDER_SENT_AT).getTime();
                  var diffMins = Math.round(((diff % 86400000) % 3600000) / 60000);
                  if (diffMins < team.reminderPeriod) return false;

                  // Match existing SMS send logic below:
                  const isExternal = ir.USR_ID && ir.USR_ID.indexOf("External") !== -1;
                  const followupViaSms =
                    team.sendFollowupMsgVia &&
                    team.sendFollowupMsgVia.toLowerCase().indexOf("sms") !== -1;
                  return isExternal || followupViaSms;
                });

                if (smsEligible.length > 0) {
                  const quota = await slackapi.consumeTrialSmsQuotaBatch(
                    quotaTeamId,
                    smsEligible.length,
                    eventData?.id,
                    team.user_id
                  );
                  allowedSms = Math.max(0, Math.min(smsEligible.length, quota?.allowedCount  ?? 0));
                } else {
                  allowedSms = 0;
                }
              }
            } catch (quotaErr) {
              console.log("Follow-up batch quota check failed:", quotaErr);
              allowedSms = null; // fail open
            }

            const msgAttachment = await bot.getAreYouSafeMsgAttachment(
              team.team_name,
              eventData.eventname,
              element.ID,
              eventData.guidance,
              element.CREATED_BY,
              null,
              eventData,
              "",
              teamObj
            );

            var files = [];
            if (eventData.files && eventData.files.length) {
              let companyData = teamObj?.details?.companyDetails;
              const slackToken = companyData.access_token;
              for (let i = 0; i < eventData.files.length; i++) {
                let file = eventData.files[i];
                const fileUrl = file.file_url;
                const response = await axios.get(fileUrl, {
                  headers: {
                    Authorization: `Bearer ${slackToken}`,
                  },
                  responseType: "arraybuffer",
                });
                const timestampInSeconds = Math.floor(Date.now() / 1000);
                dataDirPath = dataDirPath.replace("jobs", "lib");
                let file_Url =
                  dataDirPath + `/Files/${timestampInSeconds}_${file.name}`;
                await fs.writeFileSync(file_Url, response.data, "binary");
                files.push(file_Url);
              }
            }

            // Process responses sequentially
            for (const ir of incResponses) {
              let ctime = new Date();
              let diff =
                ir.LAST_REMINDER_SENT_AT == undefined
                  ? 0
                  : ctime.getTime() +
                    ctime.getTimezoneOffset() * 60 * 1000 -
                    new Date(ir.LAST_REMINDER_SENT_AT).getTime();
              var diffMins = Math.round(((diff % 86400000) % 3600000) / 60000);

              if (diffMins >= team.reminderPeriod) {
                try {
                  if (ir.USR_ID.indexOf("External") == -1) {
                    if (
                      team.sendFollowupMsgVia.toLowerCase().indexOf("slack") !=
                      -1
                    ) {
                      slackapi.saveAllTypeQuerylogs(
                        ir.USR_ID,
                        "SLACK",
                        "",
                        eventData.id,
                        "SENDING",
                        "Follow-up",
                        "",
                        eventData.eventname,
                        "",
                        ""
                      );
                      const response = await bot.postMsgToUser(
                        ir.USR_ID,
                        "",
                        msgAttachment,
                        teamObj
                      );
                      if (response && response.ok) {
                        slackapi.saveAllTypeQuerylogs(
                          ir.USR_ID,
                          "SLACK",
                          "",
                          eventData.id,
                          "SEND_SUCCESS",
                          "Follow-up",
                          "",
                          eventData.eventname,
                          "",
                          ""
                        );
                        await slackapi.updateMemberResponseReminder(
                          ir.MEMBER_RESPONSE_ID
                        );

                        if (files && files.length) {
                          for (const fileUrl of files) {
                            await slackClient.files.upload({
                              channels: ir.USR_ID,
                              file: fs.createReadStream(fileUrl),
                              initial_comment: " ",
                            });
                          }
                        }
                      }
                    }

                    if (
                      team.sendFollowupMsgVia.toLowerCase().indexOf("sms") !=
                        -1 &&
                      ir.USR_PHONE &&
                      ir.USR_PHONE != ""
                    ) {
                      if (allowedSms === null || smsSentSoFar < allowedSms) {
                        smsSentSoFar++;
                        let result = await bot.sendSMSToUser(
                          ir.USR_PHONE,
                          eventData.eventname,
                          team,
                          eventData.id,
                          ir.USR_ID,
                          { skipQuotaCheck: true }
                        );
                      } else {
                        slackapi.saveAllTypeQuerylogs(
                          ir.USR_ID,
                          "SMS",
                          "",
                          eventData.id,
                          "TRIAL_SMS_LIMIT_REACHED",
                          "Follow-up",
                          "",
                          eventData.eventname,
                          "",
                          ""
                        );
                        continue;
                      }
                      if (
                        result &&
                        result.success &&
                        team.sendFollowupMsgVia
                          .toLowerCase()
                          .indexOf("slack") == -1
                      ) {
                        await slackapi.updateMemberResponseReminder(
                          ir.MEMBER_RESPONSE_ID
                        );
                      }
                    }
if (
                      team.sendFollowupMsgVia.toLowerCase().indexOf("voicecall") !=
                        -1 &&
                      ir.USR_PHONE &&
                      ir.USR_PHONE != ""
                    ) {
                      let result = await bot.sendVoiceCallToUser(
                        ir.USR_PHONE,
                        eventData.eventname,
                        eventData.createdByName,
                        eventData.id,
                        ir.USR_ID,
                        "Follow-up"
                      );
                      if (
                        result &&
                        result.success &&
                        team.sendFollowupMsgVia
                          .toLowerCase()
                          .indexOf("slack") == -1
                      ) {
                        await slackapi.updateMemberResponseReminder(
                          ir.MEMBER_RESPONSE_ID
                        );
                      }
                    }



                    if (ir?.USR_PHONE && ir.USR_PHONE != "") {
                      try {
                        //If user has selected "Send safety check via SMS  then only we sent it"
                        if (team.team_id == "T07DEEA1PEJ123") {
                          await bot.sendSafetyCheckViaWhatsApp(
                            ir.USR_PHONE,
                            eventData.eventname,
                            team,
                            eventData.id,
                            ir.USR_ID
                          );
                        }
                      } catch (err) {
                        console.log(err);
                      }
                    }
                  } else if (ir.USR_PHONE && ir.USR_PHONE != "") {
                    if (allowedSms === null || smsSentSoFar < allowedSms) {
                      smsSentSoFar++;
                      let result = await bot.sendSMSToUser(
                        ir.USR_PHONE,
                        eventData.eventname,
                        team,
                        eventData.id,
                        ir.USR_ID,
                        { skipQuotaCheck: true }
                      );
                      if (result && result.success) {
                        await slackapi.updateMemberResponseReminder(
                          ir.MEMBER_RESPONSE_ID
                        );
                      }
                    } else {
                      slackapi.saveAllTypeQuerylogs(
                        ir.USR_ID,
                        "SMS",
                        "",
                        eventData.id,
                        "TRIAL_SMS_LIMIT_REACHED",
                        "Follow-up",
                        "",
                        eventData.eventname,
                        "",
                        ""
                      );
                    }
                  }
                } catch (err) {
                  console.log({ err });
                  await errorNotifyMailServer.sendEmail(
                    err,
                    teamObj.details.companyDetails.team_name,
                    teamObj.details.userId
                  );
                }
              }
            }
          }
        }
      }
    }
  }
}
