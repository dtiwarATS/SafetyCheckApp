require("dotenv").config();
var fs = require("fs");
const { stringify, parse } = JSON;
const { createEventAdapter } = require("@slack/events-api");
const bot = require("./lib/bot");
const { WebClient } = require("@slack/web-api");
const slackSigningSecret = process.env.SLACK_SINGING_SECRET;
const slackEvents = createEventAdapter(slackSigningSecret);
const path = require("path");
const slackapi = require("./lib/api");
const { log } = require("console");
const dataDirPath = path.join(__dirname, "//lib");
const MailServer = require("./lib/mailServer.js");
const axios = require("axios");
const errorNotifyMailServer = new MailServer("html", true);
const ExcelJS = require("exceljs");
const { UPDATE } = require("mongodb/lib/bulk/common.js");
const listenForEvents = (app) => {
  app.use("/slack/events", slackEvents.expressMiddleware());

  slackEvents.includeBody = true;
  slackEvents.includeHeaders = true;
  function writeFile(key, value) {
    return true;
    try {
      fs.appendFileSync(
        "log.txt",
        "\n\n DateTime:" + new Date().toLocaleString() + "\n"
      );
      fs.appendFileSync("log.txt", key + ": " + value);
    } catch (ex) {
      console.log("err while writing log file", ex);
    }
  }
  slackEvents.on("message", async (event) => {
    writeFile("Received MSG from salck -", JSON.stringify(event));
    let teamId = event?.team;
    if ((event?.team == null || event?.team == undefined) && (event?.user != null && event?.user != undefined)) {
      const myTeamId = await slackapi.getUserDataByUserId(event.user);
      if (myTeamId?.TEAM_ID) teamId = myTeamId.TEAM_ID;
    }
    if (
      event.upload ||
      event.text?.includes("You have added invalid phone numbers")
    ) {
      writeFile("The Code is going in first return blank for team ", teamId);
      return;
    }
    if (
      event.files != undefined &&
      event.text !=
      "Here is the spreadsheet template. Please click on the file name to download." &&
      event.text.indexOf(
        "Here is the spreadsheet containing details for the Incident"
      ) == -1
    ) {
      console.log("inside Here is the spreadsheet template");
      msgText =
        "Thanks, I will process this file and reach out as soon as I am done. You can continue doing other things in the meantime.";

      var filetype = event.files[0].title.split(".");
      console.log(filetype[1]);
      if (
        (event.files.length > 0 && filetype[1] == "xlsx") ||
        filetype[1] == "xlsx"
      ) {
        let teamObj1 = await bot.handleBotAccess(
          event.files[0].user_team,
          event.files[0].user,
          true,
          true,
          true
        );
        bot.postMsgToChannel(event.channel, msgText, null, teamObj1);
        let companyData = teamObj1?.details?.companyDetails;
        const slackToken = companyData.access_token;
        const web = new WebClient(slackToken);
        const fileUrl = event.files[0].url_private_download;
        const response = await axios.get(fileUrl, {
          headers: {
            Authorization: `Bearer ${slackToken}`,
          },
          responseType: "arraybuffer",
        });
        const timestampInSeconds = Math.floor(Date.now() / 1000); // Returns the current timestamp in seconds
        console.log(timestampInSeconds);
        fs.writeFileSync(
          dataDirPath +
          `/Import/User_info${event.files[0].user_team}${timestampInSeconds}.xlsx`,
          response.data,
          "binary"
        );

        var statusdata = [];
        var invalidcount = [];
        var validnoinuser = false;
        var xlsx = require("node-xlsx");
        var obj = xlsx.parse(
          dataDirPath +
          `/Import/User_info${event.files[0].user_team}${timestampInSeconds}.xlsx`
        ); // parses a file
        var obj = xlsx.parse(
          fs.readFileSync(
            dataDirPath +
            `/Import/User_info${event.files[0].user_team}${timestampInSeconds}.xlsx`
          )
        );
        console.log(obj);
        if (obj[0].name == "Slack users") {
          obj[0].data.filter((data, i) => {
            if (i != 0) {
              const regex =
                /^\+?[0-9]{1,3}[-. (]?\d{3}[-. )]?\d{3}[-. ]?\d{4}$/;
              var validno = regex.test(data[2]);
              // console.log({ validno: validno });
              if (validno || data[2] == undefined || data[2] == "") {
                // Skip if slackUserName (data[0]) is blank
                if (data[0] && data[0].trim() !== "") {
                  var userinfodata = [
                    {
                      USERNAME: data[1],
                      PHONENO: data[2] ? data[2].toString() : "",
                      USERID: data[0] ? `${data[0]}` : "",
                      TEAMID: event.files[0].user_team,
                      UPDATEBYUSERID: event.user,
                    },
                  ];

                  statusdata.push(userinfodata[0]);
                }
                // console.log(data);
                // console.log(i);
              }
            }
          });
          // obj[1].data.filter((data, i) => {
          //   if (i != 0) {
          //     const regex =
          //       /^\+?[0-9]{1,3}[-. (]?\d{3}[-. )]?\d{3}[-. ]?\d{4}$/;
          //     var validno = regex.test(data[2]);
          //     //console.log({ validno: validno });
          //     if (validno || data[2] == undefined || data[2] == "") {
          //       // Skip if slackUserName (data[0]) is blank
          //       if (data[0] && data[0].trim() !== "") {
          //         var userinfodata = [
          //           {
          //             USERNAME: data[1],
          //             PHONENO: data[2] ? `${data[2]}` : "",
          //             USERID: data[0] ? `${data[0]}` : "",
          //             TEAMID: event.files[0].user_team,
          //             UPDATEBYUSERID: event.user,
          //           },
          //         ];

          //         statusdata.push(userinfodata[0]);
          //       }
          //       // console.log(data);
          //       // console.log(i);
          //     }
          //   }
          // });
          console.log(statusdata);
          const raw = JSON.stringify(statusdata);
          console.log(raw);
         const res = await slackapi.insertuserphoneno(raw);
            if(res.success) {
              console.log("complete update phone no");
              msgText1 =
                ":white_check_mark: Your spreadsheet import is successfull!.";
              var attachments = [
                {
                  title:
                    ":white_check_mark: Your spreadsheet import is successful.",
                  color: "#7CD197",
                },
              ];
              bot.postMsgToChannel(event.channel, null, attachments, teamObj1);
            } else {
              console.log("failed to update phone no");
              msgText1 =
                ":x: Your spreadsheet import has failed.";
              var attachments = [
                {
                  title:
                    ":x: Your spreadsheet import has failed.",
                  color: "#FF0000",
                },
              ];
              bot.postMsgToChannel(event.channel, null, attachments, teamObj1);
            }
          // console.log("complete update phone no");
          // msgText1 =
          //   ":white_check_mark: Your spreadsheet import is successfull!.";
          // var attachments = [
          //   {
          //     title:
          //       ":white_check_mark: Your spreadsheet import is successful.",
          //     color: "#7CD197",
          //   },
          // ];
          // bot.postMsgToChannel(event.channel, null, attachments, teamObj1);
          try {
            var xlsx = require("node-xlsx");

            let companyData = teamObj1?.details?.companyDetails;
            console.log(companyData);
            const slackToken = companyData.access_token;
            const slackClient = new WebClient(slackToken);
            const workbook = new ExcelJS.Workbook();
            const worksheet1 = workbook.addWorksheet("Slack users");
            worksheet1.columns = [{
                header: "User name",
                key: "slackUserName",
                width: 30,
                type: "string",
              },
              { header: "Name", key: "name", width: 25, type: "string" },
              
              {
                header: "Phone Number",
                key: "PhoneNumber",
                width: 15,
                type: "string",
              },
              {
                header: "Status",
                key: "status",
                width: 15,
                type: "string",
                locked: true,
              },
            ];
            const statuscolumn = worksheet1.getColumn("status");
            statuscolumn.eachCell({ includeEmpty: true }, (cell) => {
              cell.protection = { locked: true };
            });
            worksheet1.getColumn("PhoneNumber").numFmt = "@";
            obj[0].data.filter((data, i) => {
              if (i != 0) {
                const regex =
                  /^\+?[0-9]{1,3}[-. (]?\d{3}[-. )]?\d{3}[-. ]?\d{4}$/;
                if (data[2]) validnoinuser = regex.test(data[2]);
                // console.log({ validnoinuser: validnoinuser });
                if (data[2]) {
                  worksheet1.addRow({
                    slackUserName: data[0] ? `${data[0]}` : "",
                    name: data[1],
                    PhoneNumber: data[2] ? `${data[2]}` : "",
                    status: validnoinuser ? "Valid" : "Invalid",
                  });
                } else {
                  worksheet1.addRow({
                    slackUserName: data[0] ? `${data[0]}` : "",
                    name: data[1],
                    PhoneNumber: data[2] ? `${data[2]}` : "",
                    status: "",
                  });
                }
                if (!validnoinuser && data[2]) {
                  var count = [
                    {
                      USERNAME: data[1],
                      PHONENO: data[2] ? `${data[2]}` : "",
                    },
                  ];

                  invalidcount.push(count[0]);
                }
              }
            });
            // Lock User name column for worksheet1
            const slackUserNameColumn1 = worksheet1.getColumn("slackUserName");
            slackUserNameColumn1.eachCell({ includeEmpty: true }, (cell) => {
              cell.protection = { locked: true };
            });
            // Unlock Name and PhoneNumber columns to keep them editable
            const nameColumn1 = worksheet1.getColumn("name");
            nameColumn1.eachCell({ includeEmpty: true }, (cell) => {
              cell.protection = { locked: false };
            });
            const phoneColumn1 = worksheet1.getColumn("PhoneNumber");
            phoneColumn1.eachCell({ includeEmpty: true }, (cell) => {
              cell.protection = { locked: false };
            });
            // Protect worksheet1 so locking takes effect
            // Allow editing of unlocked cells (Name and PhoneNumber)
            worksheet1.protect('', {
              selectLockedCells: true,
              selectUnlockedCells: true,
              formatCells: false,
              formatColumns: false,
              formatRows: false,
              insertColumns: false,
              insertRows: false,
              insertHyperlinks: false,
              deleteColumns: false,
              deleteRows: false,
              sort: false,
              autoFilter: false,
              pivotTables: false
            });
            // const worksheet2 = workbook.addWorksheet("External users");
            // worksheet2.columns = [{
            //     header: "User name",
            //     key: "slackUserName",
            //     width: 30,
            //     type: "string",
            //   },
            //   { header: "Name", key: "name", width: 25, type: "string" },
              
            //   {
            //     header: "Phone Number",
            //     key: "PhoneNumber",
            //     width: 15,
            //     type: "string",
            //   },
            //   {
            //     header: "Status",
            //     key: "status",
            //     width: 15,
            //     type: "string",
            //   },
            // ];
            // worksheet2.getColumn("PhoneNumber").numFmt = "@";
            // obj[1].data.filter((data, i) => {
            //   if (i != 0) {
            //     const regex =
            //       /^\+?[0-9]{1,3}[-. (]?\d{3}[-. )]?\d{3}[-. ]?\d{4}$/;
            //     if (data[2]) var validno1 = regex.test(data[2]);
            //     console.log({ validno1: validno1 });
            //     if (data[2]) {
            //       worksheet2.addRow({
            //         slackUserName: data[0] ? `${data[0]}` : "",
            //         name: data[1],
            //         PhoneNumber: data[2] ? `${data[2]}` : "",
            //         status: validno1 ? "Valid" : "Invalid",
            //       });
            //     } else {
            //       worksheet2.addRow({
            //         slackUserName: data[0] ? `${data[0]}` : "",
            //         name: data[1],
            //         PhoneNumber: data[2] ? `${data[2]}` : "",
            //         status: "",
            //       });
            //     }
            //     if (!validno1 && data[2]) {
            //       var count1 = [
            //         {
            //           USERNAME: data[1],
            //           PHONENO: data[2] ? `${data[2]}` : "",
            //         },
            //       ];

            //       invalidcount.push(count1[0]);
            //     }
            //   }
            // });
            // console.log({ invalidcount: invalidcount });
            // const statuscolumn1 = worksheet2.getColumn("status");
            // statuscolumn1.eachCell({ includeEmpty: true }, (cell) => {
            //   cell.protection = { locked: true };
            // });
            // // Lock User name column for worksheet2
            // const slackUserNameColumn2 = worksheet2.getColumn("slackUserName");
            // slackUserNameColumn2.eachCell({ includeEmpty: true }, (cell) => {
            //   cell.protection = { locked: true };
            // });
            // // Unlock Name and PhoneNumber columns to keep them editable
            // const nameColumn2 = worksheet2.getColumn("name");
            // nameColumn2.eachCell({ includeEmpty: true }, (cell) => {
            //   cell.protection = { locked: false };
            // });
            // const phoneColumn2 = worksheet2.getColumn("PhoneNumber");
            // phoneColumn2.eachCell({ includeEmpty: true }, (cell) => {
            //   cell.protection = { locked: false };
            // });
            // // Protect worksheet2 so locking takes effect
            // // Allow editing of unlocked cells (Name and PhoneNumber)
            // worksheet2.protect('', {
            //   selectLockedCells: true,
            //   selectUnlockedCells: true,
            //   formatCells: false,
            //   formatColumns: false,
            //   formatRows: false,
            //   insertColumns: false,
            //   insertRows: false,
            //   insertHyperlinks: false,
            //   deleteColumns: false,
            //   deleteRows: false,
            //   sort: false,
            //   autoFilter: false,
            //   pivotTables: false
            // });
            const timestampInSeconds = Math.floor(Date.now() / 1000); // Returns the current timestamp in seconds
            console.log(timestampInSeconds);
            await workbook.xlsx.writeFile(
              dataDirPath +
              `/Export/User_info${event.files[0].user_team}${timestampInSeconds}.xlsx`
            );
            const dataDirPath1 = path.join(
              dataDirPath +
              `/Export/User_info${event.files[0].user_team}${timestampInSeconds}.xlsx`
            );
            // Upload the file to Slack
            if (invalidcount.length > 0) {
              const result = await slackClient.files.upload({
                channels: event.channel,
                file: fs.createReadStream(dataDirPath1),
                initial_comment: `You have added invalid phone numbers for ${invalidcount.length} user(s). Please update the file with the correct number(s) and upload it again.`,
              });

              console.log("File uploaded successfully:", result.file.id);
              console.log("enter in exort");
            }
          } catch (err) {
            console.log({ err: err });
          }
        } else {
          msgText =
            "No phone numbers were added. Please make sure you are uploading the correct file and the phone numbers are added for users.";
          bot.postMsgToChannel(event.channel, msgText, null, teamObj1);
        }
      } else {
        let teamObj1 = await bot.handleBotAccess(
          event.files[0].user_team,
          event.files[0].user,
          false,
          false,
          false
        );
        msgText =
          "Sorry! I accept only Excel files. Please make sure you are uploading the correct file.";
        bot.postMsgToChannel(event.channel, msgText, null, teamObj1);
      }
    }
    console.log("File stuff finished.");
    if (
      event.bot_id ||
      teamId == null ||
      (event.subtype != undefined && event.subtype === "message_changed") ||
      (event.bot_id != undefined &&
        (event.bot_profile.name == "Are You Safe?" ||
          event.subtype === "bot_message" ||
          event.subtype === "message_changed" ||
          event.subtype === "message_deleted"))
    ) {
      writeFile("The Code is going in return blank for team ", teamId);
      return;
    }
    let teamObj = await bot.handleBotAccess(
      teamId,
      event.user,
      true,
      false,
      true
    );
    const {
      user_id: adminUserId,
      superUsers,
      bot_access_token: botAccessToken,
      installationDate: installationDate,
    } = teamObj?.details?.companyDetails;
    try {
      let days = Math.round(
        (new Date(installationDate).getTime() - new Date().getTime()) /
        (1000 * 3600 * 24)
      );
      console.log({ days: days });
      writeFile("days:" + days);
      if (
        installationDate &&
        teamObj.details.teamMembers.teamMembers.length > 10
      ) {
        if (days > 0) {
          console.log("companyDetails", {
            companyDetails: teamObj?.details?.companyDetails,
          });
          writeFile(
            "companyDetails" + JSON.stringify(teamObj?.details?.companyDetails)
          );
          let isAdminOrSuperuser = false;

          // if user is admin or super user then allow that user to access dashboard panel
          if (
            event.user === adminUserId ||
            bot.getTeamAdminIds(teamObj?.details?.companyDetails).includes(event.user) ||
            (superUsers && superUsers.some((su) => su.userid === event.user))
          ) {
            isAdminOrSuperuser = true;
          }
          console.log({ isAdminOrSuperuser });
          writeFile("isAdminOrSuperuser", isAdminOrSuperuser);
          let hasLicense = true;
          let user = teamObj.details.teamMembers.teamMembers.find(u => u.userId == event.user && (u.haS_LICENSE && u.haS_LICENSE.toLowerCase() == 'true'));
          hasLicense = user != null;
          if (isAdminOrSuperuser && hasLicense) {
            console.log(
              "Starting to send response to user. Calling handleDirectMessage"
            );
            bot.handleDirectMessage(
              event.user,
              event.channel,
              botAccessToken,
              teamId,
              teamObj
            );
          } else if (!hasLicense) {
            console.log("User doesnt have license. Sending non licensed method");
            writeFile("isAdminOrSuperuser", isAdminOrSuperuser);
            bot.handleNoLicenseUser(event.user, event.channel, teamObj);
            return;
          } else {
            console.log("User is not Admin. Sending handleNonAdminUser method");
            writeFile("isAdminOrSuperuser", isAdminOrSuperuser);
            bot.handleNonAdminUser(event.user, event.channel, teamObj);
            return;
          }
        } else {
          bot.handledaysExpire(event.user, event.channel, teamObj);
        }
      } else {
        console.log("companyDetails", {
          companyDetails: teamObj?.details?.companyDetails,
        });
        writeFile(
          "companyDetails",
          JSON.stringify(teamObj?.details?.companyDetails)
        );
        let isAdminOrSuperuser = false;

        // if user is admin or super user then allow that user to access dashboard panel
        if (
          event.user === adminUserId ||
            bot.getTeamAdminIds(teamObj?.details?.companyDetails).includes(event.user) ||
          (superUsers && superUsers.some((su) => su.userid === event.user))
        ) {
          isAdminOrSuperuser = true;
        }
        console.log({ isAdminOrSuperuser });
        writeFile("isAdminSuperUser", isAdminOrSuperuser);
        let hasLicense = true;
        let user = teamObj.details.teamMembers.teamMembers.find(u => u.userId == event.user && (u.haS_LICENSE && u.haS_LICENSE.toLowerCase() == 'true'));
        hasLicense = user != null;
        if (isAdminOrSuperuser && hasLicense) {
          console.log(
            "Starting to send response to user. Calling handleDirectMessage"
          );
          bot.handleDirectMessage(
            event.user,
            event.channel,
            botAccessToken,
            teamId,
            teamObj
          );
        } else if (!hasLicense) {
          console.log("User doesnt have license. Sending non licensed method");
          writeFile("isAdminOrSuperuser", isAdminOrSuperuser);
          bot.handleNoLicenseUser(event.user, event.channel, teamObj);
          return;
        } else {
          console.log("User is not Admin. Sending handleNonAdminUser method");
          writeFile("User is not Admin. Sending handleNonAdminUser method", "");
          bot.handleNonAdminUser(event.user, event.channel, teamObj);
          return;
        }
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, teamId, event.user);
    }
  });

  slackEvents.on("app_uninstalled", async (data, args) => {
    // console.log("On app_uninstalled Event:", data);
    let teamId = args.team_id;

    try {
      bot.handleAppUnInstall(teamId);
    } catch (error) {
      console.log(error);

      errorNotifyMailServer.sendEmail(
        error,

        "",

        "",

        `An error occurred get company data.`
      );
    }
    return "";
  });

  slackEvents.on("app_home_opened", (event) => {
    // Filter out messages from this bot itself or updates to messages
    if (
      (event.subtype != undefined && event.subtype === "message_changed") ||
      (event.bot_id != undefined &&
        (event.bot_profile.name == "Are You Safe?" ||
          event.subtype === "bot_message" ||
          event.subtype === "message_changed" ||
          event.subtype === "message_deleted"))
    ) {
      return;
    }
    return;
  });

  // All errors in listeners are caught here.
  slackEvents.on("error", (error) => {
    console.log(`error: ${error}`);
  });
};

module.exports.listenForEvents = listenForEvents;
