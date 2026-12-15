const { parentPort } = require("worker_threads");
const parser = require("cron-parser");
const bot = require("../lib/bot.js");
const axios = require("axios");
const ExcelJS = require("exceljs");
var fs = require("fs");
const path = require("path");

const sendIntegrationStatusEmail = require("../lib/sendEmail.js");
const MailServer = require("../lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", false);

// const queue = require(queueFile);
const slackapi = require("../lib/api.js");
const { Promise } = require("mssql");
const FormData = require("form-data");

// Helper function to split array into batches
function chunkArray(array, batchSize) {
  const batches = [];
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize));
  }
  return batches;
}

const getworkday = async () => {
  try {
    // 1️⃣ Send login request
    const username = process.env.WORKDAY_USERNAME;
    const password = process.env.WORKDAY_PASSWORD;
    let workDayData = {};
    // Encode credentials to Base64
    const base64Credentials = Buffer.from(`${username}:${password}`).toString(
      "base64"
    );

    const myHeaders = new Headers();
    myHeaders.append("Authorization", `Basic ${base64Credentials}`); // Corrected authentication
    myHeaders.append(
      "Cookie",
      "TS012df9cf=01f6296304006b4e41a23ac699b89944dca0da4ebb3e2b3e6f26d67ed24576f719e50081e40dd29ddc8e6cada95fe2f787798460fb"
    );

    const requestOptions = {
      method: "GET",
      headers: myHeaders,
      redirect: "follow",
    };

    await fetch(
      "https://wd3-services1.myworkday.com/ccx/service/customreport2/spotify/ISU_Crisis_Mgmt/Worker_details_for_Crisis_Management?Worker_Types!WID=d588c334446c11de98360015c5e6daf6!d588c41a446c11de98360015c5e6daf6&format=json",
      requestOptions
    )
      .then((response) => response.json())
      .then((result) => {
        workDayData = result.Report_Entry;
      })
      .catch((error) => console.error(error));
    return workDayData;
  } catch (error) {
    errorNotifyMailServer.sendEmail(error, "", "");
  }
};
const generateExcelBuffer = async (
  UsersMissingInSlcak,
  UsersMissingInWorkDay,
  UsersWithoutPhone,
  UsersWithoutAddress,
  teamObj
) => {
  try {
    //console.log('creating excel file');
    const workbook = new ExcelJS.Workbook();

    let worksheet = workbook.addWorksheet("Missing Users In Slack");
    worksheet.columns = [
      { header: "User Name", key: "userName" },
      { header: "Slack User Name", key: "slackUserName" },
    ];
    worksheet.addRows(UsersMissingInSlcak);

    worksheet = workbook.addWorksheet("Missing Users In WorkDay");
    worksheet.columns = [
      { header: "User Name", key: "userName" },
      { header: "Slack User Name", key: "slackUserName" },
    ];
    worksheet.addRows(UsersMissingInWorkDay);

    worksheet = workbook.addWorksheet("Users without phone");
    worksheet.columns = [
      { header: "User Name", key: "userName" },
      { header: "Slack User Name", key: "slackUserName" },
    ];
    worksheet.addRows(UsersWithoutPhone);

    worksheet = workbook.addWorksheet("Users without Address");
    worksheet.columns = [
      { header: "User Name", key: "userName" },
      { header: "Slack User Name", key: "slackUserName" },
    ];
    worksheet.addRows(UsersWithoutAddress);
    let currentDirectory = __dirname;
    console.log({ currentDirectory });
    currentDirectory = currentDirectory
      .replace("\\jobs", "")
      .replace("/jobs", "");
    console.log({ currentDirectory });
    let path =
      currentDirectory +
      `/lib/Export/WorkDay_Report_${new Date().getTime()}.xlsx`;
    console.log({ path });
    await workbook.xlsx.writeFile(path);
    console.log("excel file created.");
    await sendExcelFileToUser(teamObj, path);
    const buffer = await workbook.xlsx.writeBuffer();
    return buffer;
  } catch (error) {
    console.log(error);
  }
};
const sendExcelFileToUser = async (teamObj, filePath) => {
  try {
    //console.log('inside sendExcelFileToUser function.');
    // Open a DM channel with the user
    const openRes = await axios.post(
      "https://slack.com/api/conversations.open",
      { users: teamObj?.details?.userId },
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${teamObj?.details?.companyDetails?.bot_access_token}`,
        },
      }
    );

    const channelId = openRes.data.channel.id;

    // Create form data for file upload
    const form = new FormData();
    form.append("channels", channelId);
    form.append("file", fs.createReadStream(filePath));
    form.append("filename", path.basename(filePath));
    form.append("title", "Workday Report");
    form.append("initial_comment", "Here is your Excel report.");

    // Upload file
    const uploadRes = await axios.post(
      "https://slack.com/api/files.upload",
      form,
      {
        headers: {
          Authorization: `Bearer ${teamObj?.details?.companyDetails?.bot_access_token}`,
          ...form.getHeaders(),
        },
      }
    );
    console.log(`sent file to userId ${teamObj?.details?.userId}:`);
    return uploadRes.data;
  } catch (err) {
    console.log(
      `Failed to send file to userId ${teamObj?.details?.userId}:`,
      err
    );
    return err;
  }
};
(async () => {
  let allTeams = await slackapi.getAllCompaniesData();
  allTeams = allTeams.filter((team) => team.enableWorkdayIntegration);
  await sendIntegrationStatusEmail(
    `Hi<br />
    Cron job for Workday integration is started. <br /> StartTime: at ${new Date().toLocaleString()} <br />
    Total teams it will be run for - ${allTeams.length} <br /><br />Thanks`,
    "dtiwari@ats360.com;npingale@ats360.com;dtiwari@ats360.com",
    "Cron job Update",
    process.env.APP_NAME
  );
  for (let i = 0; i < allTeams.length; i++) {
    try {
      let usrInfo = [];
      let team = allTeams[i];
      if (team.team_id != "T024FA1UX") continue;
      let [workDayData, dbTeamMembers] = await Promise.all([
        getworkday(),
        slackapi.getTeamMembers(team.team_id),
      ]);
      if (workDayData.length && dbTeamMembers.teamMembers.length) {
        let UsersMissingInWorkDay = [];
        let matchedUsersCount = 0; // total matched users (Workday + Slack), regardless of change

        const normalize = (val) =>
          (val === null || val === undefined ? "" : String(val)).trim();

        dbTeamMembers.teamMembers.forEach((teamMember) => {
          let wDayUser = workDayData.find(
            (data) => teamMember.slackUserName === `${data.User_Name}`
          );

          if (wDayUser) {
            matchedUsersCount++;

            // New values derived from Workday + existing DB
            const newRecord = {
              USERNAME: teamMember.slackUserName,
              PHONENO:
                wDayUser.primaryWorkPhone ?? teamMember.userPhone ?? "",
              TEAMID: team.team_id,
              WORK_ADDRESS: wDayUser.Primary_Work_Address ?? "",
              WORK_ADDRESS_CITY: wDayUser["Work_Address_-_City"] ?? "",
              WORK_ADDRESS_COUNTRY:
                wDayUser["Primary_Work_Address_-_Country"] ?? "",
              HOME_ADDRESS: wDayUser.Primary_Home_Address ?? "",
              HOME_ADDRESS_CITY: wDayUser["Primary_Home_Address_-_City"] ?? "",
              HOME_ADDRESS_COUNTRY:
                wDayUser["Primary_Home_Address_-_Country"] ?? "",
              IS_CONSULTANT: wDayUser.Employee_ID.indexOf("C") == 0,
            };

            // Existing values in DB snapshot
            const existingPhone = normalize(teamMember.userPhone);
            const existingWorkAddress = normalize(teamMember.worK_ADDRESS);
            const existingWorkAddressCity = normalize(
              teamMember.worK_ADDRESS_CITY
            );
            const existingWorkAddressCountry = normalize(
              teamMember.worK_ADDRESS_COUNTRY
            );
            const existingHomeAddress = normalize(teamMember.homE_ADDRESS);
            const existingHomeAddressCity = normalize(
              teamMember.homE_ADDRESS_CITY
            );
            const existingHomeAddressCountry = normalize(
              teamMember.homE_ADDRESS_COUNTRY
            );

            // New values to compare
            const newPhone = normalize(newRecord.PHONENO);
            const newWorkAddress = normalize(newRecord.WORK_ADDRESS);
            const newWorkAddressCity = normalize(newRecord.WORK_ADDRESS_CITY);
            const newWorkAddressCountry = normalize(
              newRecord.WORK_ADDRESS_COUNTRY
            );
            const newHomeAddress = normalize(newRecord.HOME_ADDRESS);
            const newHomeAddressCity = normalize(newRecord.HOME_ADDRESS_CITY);
            const newHomeAddressCountry = normalize(
              newRecord.HOME_ADDRESS_COUNTRY
            );

            const hasChange =
              existingPhone !== newPhone ||
              existingWorkAddress !== newWorkAddress ||
              existingWorkAddressCity !== newWorkAddressCity ||
              existingWorkAddressCountry !== newWorkAddressCountry ||
              existingHomeAddress !== newHomeAddress ||
              existingHomeAddressCity !== newHomeAddressCity ||
              existingHomeAddressCountry !== newHomeAddressCountry;

            // Only send to API if at least one field changed
            if (hasChange) {
              usrInfo.push(newRecord);
            }
          } else {
            UsersMissingInWorkDay.push({
              slackUserName: teamMember.slackUserName,
              userName: teamMember.userName,
            });
          }
        });

        let failed_count = 0;
        if (usrInfo && usrInfo.length) {
          try {
            // Process in batches
            const BATCH_SIZE = 50; // Fixed batch size to avoid large payloads/timeouts
            const userBatches = chunkArray(usrInfo, BATCH_SIZE);
            
            console.log(
              `Processing ${usrInfo.length} changed workday users in ${userBatches.length} batch(es) (batch size: ${BATCH_SIZE})...`
            );
            
            for (let i = 0; i < userBatches.length; i++) {
              const batch = userBatches[i];
              const sampleUsernames = batch
                .slice(0, 5)
                .map((u) => u.USERNAME)
                .join(", ");

              console.log(
                `  → Processing batch ${i + 1}/${userBatches.length} (${batch.length} users). Sample usernames: [${sampleUsernames}]`
              );
              const raw = JSON.stringify(userBatches[i]);
              const insertResult = await slackapi.insertuserworkdayinfo(raw);
              
              if (!insertResult || !insertResult?.success) {
                failed_count += userBatches[i].length; // Track failed records in this batch
                console.error(
                  `Error inserting workday info for batch ${i + 1}:`,
                  insertResult?.error || "Unknown error"
                );
              }

              // Add a short delay between batches (except after last batch)
              if (i < userBatches.length - 1) {
                const delayMs = 1000;
                console.log(
                  `  → Waiting ${delayMs}ms before next Workday batch...`
                );
                await new Promise((resolve) => setTimeout(resolve, delayMs));
              }
            }
          } catch (error) {
            console.error("Error inserting workday info:", error);
            failed_count = usrInfo.length; // All records failed if insert operation fails
          }
        }
        let UsersMissingInSlcak = [];
        workDayData.forEach((teamMember) => {
          let dbUser = dbTeamMembers.teamMembers.find(
            (data) => teamMember.User_Name === `${data.slackUserName}`
          );

          if (!dbUser) {
            UsersMissingInSlcak.push({
              slackUserName: teamMember.User_Name,
              userName: teamMember.First_Name + " " + teamMember.Last_Name,
            });
          }
        });
        //console.log({ UsersMissingInSlcak, UsersMissingInWorkDay });

        let latestDBUsers = await slackapi.getTeamMembers(team.team_id);
        let UsersWithoutPhone = latestDBUsers.teamMembers
          .filter((dbUser) => !dbUser.userPhone)
          .map((du) => {
            return { slackUserName: du.slackUserName, userName: du.userName };
          });
        let UsersWithoutAddress = latestDBUsers.teamMembers
          .filter(
            (dbUser) =>
              !dbUser.worK_ADDRESS &&
              !dbUser.worK_ADDRESS_CITY &&
              !dbUser.worK_ADDRESS_COUNTRY &&
              !dbUser.homE_ADDRESS &&
              !dbUser.homE_ADDRESS_CITY &&
              !dbUser.homE_ADDRESS_COUNTRY
          )
          .map((du) => {
            return { slackUserName: du.slackUserName, userName: du.userName };
          });
        //console.log({ UsersWithoutPhone, UsersWithoutAddress });

        // Calculate summary metrics
        const workday_total = workDayData?.length;
        const slack_total = dbTeamMembers?.teamMembers?.length;
        const matched_count = matchedUsersCount; // total matched in both systems
        const wd_not_slack_count = UsersMissingInSlcak?.length;
        const slack_not_wd_count = UsersMissingInWorkDay?.length;
        const missing_phone_count = UsersWithoutPhone?.length;
        const missing_address_count = UsersWithoutAddress?.length;
        const updated_count = usrInfo?.length; // only changed users are pushed to usrInfo

        // Format date for subject line
        const currentDate = new Date();
        const dateStr = currentDate.toLocaleDateString("en-US", {
          day: "numeric",
          month: "short",
          year: "numeric",
        });

        let teamObj = await bot.handleBotAccess(
          team.team_id,
          team.usr_id,
          true,
          false,
          false
        );
        //console.log('got teamobj ', teamObj)
        const excelBuffer = await generateExcelBuffer(
          UsersMissingInSlcak,
          UsersMissingInWorkDay,
          UsersWithoutPhone,
          UsersWithoutAddress,
          teamObj
        );
        console.log("Before send excle");

        // Format email body with summary
        const emailBody = `Hi Team,<br /><br />
              Here's the summary from today's <b>Workday → Safety Check user data integration:</b><br /><br />
              
              ✔ <b>Total users in Workday:</b> ${workday_total}<br />
              ✔ <b>Total users in Slack workspace:</b> ${slack_total}<br />
              ✔ <b>Matched users (found in both):</b> ${matched_count}<br /><br />
              
              ⚠ <b>Users in Workday but not in Slack:</b> ${wd_not_slack_count}<br />
              ⚠ <b>Users in Slack but not in Workday:</b> ${slack_not_wd_count}<br /><br />
              
              ⚠ <b>Users without phone number:</b> ${missing_phone_count}<br />
              ⚠ <b>Users without address:</b> ${missing_address_count}<br /><br />
              
              <b>Additional Details:</b><br />
              Users updated: ${updated_count}${
          failed_count > 0
            ? `<br />Failed records (if any): ${failed_count}`
            : ""
        }<br /><br />
              
              A detailed Excel report is attached.<br /><br />
              
              Thanks,<br/>
              Safety Check Support
              `;

        await errorNotifyMailServer.sendEmail(
          emailBody,
          "",
          "",
          "",
          `${process.env.APP_NAME??"Safety Check"} – Daily Workday Integration Summary (${dateStr})`,
          "dtiwari@ats360.com;npingale@ats360.com;",
          excelBuffer
        );
        console.log("after send excle");
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, "", "");
    }
  }
  await sendIntegrationStatusEmail(
    `Hi<br />Cron job for workday integration is ended at 
      ${new Date().toLocaleString()} <br /> Thanks`,
    "dtiwari@ats360.com;npingale@ats360.com;",
    "Cron job Update",
    process.env.APP_NAME
  );
  // signal to parent that the job is done
  if (parentPort) parentPort.postMessage("done");
  else process.exit(0);
})();
