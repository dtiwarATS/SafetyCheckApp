const { WebClient } = require("@slack/client");
const axios = require("axios");
const path = require("path");
const { appendFile } = require("fs");
var fs = require("fs");
const { v1: uuid } = require("uuid");
const FormData = require("form-data");
const slackapi = require("../lib/api");
const moment = require("moment-timezone");
const { getCron } = require("../lib/utility");
const parser = require("cron-parser");
const {
  convertFrom24To12Format,
  convertTime12to24,
  formatDate,
  sanitizeSmsText,
} = require("../lib/utility");
var nodemailer = require("nodemailer");
const ExcelJS = require("exceljs");
const settingsFormAttachment = require("../attachments/settingsForm.json");
const contactUsFormAttachment = require("../attachments/contactUsForm.json");
const recurrEventDashboard_1 = require("../attachments/recurrEventDashboard_1.json");
const recurrEventDashboard_2 = require("../attachments/recurrEventDashboard_2.json");
const oneTimeEventForm = require("../attachments/oneTimeEventForm.json");
const recurrEventForm = require("../attachments/recurrEventForm.json");
const messagesFormAttachment = require("../attachments/messages.json");
const { stringify, parse } = JSON;
const dataDirPath = path.join(__dirname, "");
const filePath = `${dataDirPath}/textlog.txt`;
const slackClientOptions = {};

const accountSid = process.env.TWILIO_ACCOUNT_ID;
const authToken = process.env.TWILIO_ACCOUNT_AUTH_TOKEN;
const tClient = require("twilio")(accountSid, authToken);
//import { Sms, SmsService } from '@sinch/sdk-core';

if (process.env.SLACK_ENV) {
  slackClientOptions.slackAPIUrl = `https://slack.com/api/`;
  slackClientOptions.rejectRateLimitedCalls = true;
  slackClientOptions.retryConfig = { retries: 0 };
}
let teamMembers = [];
const MailServer = require("./mailServer.js");
const { count } = require("console");
const errorNotifyMailServer = new MailServer("html", true);

// "Include Consultants" checkbox on the create-incident form is hidden for now (code kept).
// While hidden, incidents are saved with allowConsultants = false (consultants are not messaged).
// Set to true to show the checkbox again.
const SHOW_INCLUDE_CONSULTANTS = false;

const bot = {
  EventResultData: {},
  teamDetails: [],
  workspace_name: "",
  announcements: {},
  data_file_name: "",
  userId: "",
  channelChangedManully: false,
  channelForIncResChangedManully: false,
  usersChangedManully: false,
  usersForIncResChangedManully: false,
  // Super users for an open Settings modal, keyed by Slack view id.
  // Seeded from the list already in memory when Settings opens. Add/remove updates this
  // list. Save sends it. Slack's submit payload is not the source of the saved list.
  settingsSuperUsersByViewId: new Map(),
  safetyCheckMessage:
    "This is a safety check from <admin_name> on behalf of <response_to_user_and_channel>. We think you may be affected by <incident_name>. Mark yourself as safe, or ask for assistance from the <workspace_name> team.",
  msgForPositiveResponse:
    "Glad you're safe! Your safety status has been sent to <admin_name>.",
  msgForNegativeResponse:
    "Sorry to hear that! We have informed <admin_name> of your situation and someone will be reaching out to you as soon as possible.",
  msgForComments:
    "Your message has been sent to <workspace_name> team. If this is an emergency, call your local emergency number. Please do not wait for someone to reach out to you.",
  async sendEmail(
    userName,
    teamName,
    fromsubcribtionclick = false,
    teamcount = 0,
  ) {
    const transporter = nodemailer.createTransport({
      host: process.env.HOST_NAME,
      port: 587,
      secure: process.env.SSL,
      auth: {
        user: process.env.AUTH_USER,
        pass: process.env.AUTH_PASS,
      },
    });

    const mailOptions = {
      from: process.env.ADMIN_EMAIL,
      to: process.env.ADMIN_EMAIL,
      subject: fromsubcribtionclick
        ? "SafetyCheckSlack | Help Request"
        : "Safety Check | New Installation Details",
      html: fromsubcribtionclick
        ? "Hi,<br/> <br />" +
          "Below user has expressed interest in the Safety Check app and requested for a subscription: <br />" +
          "<b>User Name: </b>" +
          userName +
          "<br />" +
          "<b>Team Name: </b>" +
          teamName +
          "<br />" +
          "<b>Team Count: </b>" +
          teamcount +
          "<br />" +
          "<br /><br />" +
          "Thank you, <br />" +
          "Safety Check Support"
        : "Hi,<br/> <br />" +
          "Below user has successfully installed Safety Check app in slack workspace: <br />" +
          "<b>User Name: </b>" +
          userName +
          "<br />" +
          "<b>Workspace Name: </b>" +
          teamName +
          "<br /><br />" +
          "Thank you, <br />" +
          "Safety Check Support",
    };
    transporter.sendMail(mailOptions, function (err, info) {
      if (err) {
        console.log(err);
      } else {
        console.log("Email sent: " + info.response);
      }
    });
  },
  async getUserInformation(access_token, userId) {
    try {
      if (!access_token || !userId) return;
      const client = new WebClient(access_token);
      const result = await client.users.info({
        user: userId,
      });

      if (result && result.ok) {
        if (!result.user.is_bot) return result.user.real_name;
        else {
          return undefined;
        }
      } else {
        return userId;
      }
    } catch (err) {
      console.log("Error in getUserInformation: ", err);
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async getUserFullInformation(access_token, userId) {
    try {
      const client = new WebClient(access_token);
      const result = await client.users.info({
        user: userId,
      });

      if (result && result.ok) {
        return result.user;
      } else {
        return null;
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async getUserProfileByUserId(userId, accessToken) {
    const AuthStr = "Bearer ".concat(accessToken);
    const responseData = await axios.get(
      `https://slack.com/api/users.info?user=${userId}`,
      {
        headers: { Authorization: AuthStr },
      },
    );
    return responseData;
  },
  async getUserProfile(JSONresponse) {
    try {
      const client = new WebClient(JSONresponse.access_token);
      const userId = JSONresponse.authed_user.id;
      const uResult = await client.users.info({
        user: userId,
      });

      if (uResult && uResult.ok) {
        let user_name = uResult.user.profile.real_name;
        const company = {
          company: [
            {
              team_id: JSONresponse.team.id,
              team_name: JSONresponse.team.name,
              user_id: JSONresponse.authed_user.id,
              user_name: user_name,
              access_token: JSONresponse.access_token,
              bot_user_id: JSONresponse.bot_user_id,
              bot_access_token: JSONresponse.access_token,
              superUsers: "",
              isDisabled: false,
              sendInSlack: false,
              sendSMS: false,
              sendReminders: false,
              reminderCount: 0,
              reminderPeriod: 0,
              useSingleSmsLinkInSms: false,
              app_id: "",
              InstallationDate: new Date(),
              safe_btn_text: "",
              assistance_btn_txt: "",
              Nearby_btn_txt: "",
              sendOgMsgVia: "Slack",
              sendFollowupMsgVia: "",
              lastupdatedby:JSONresponse.authed_user.id
            },
          ],
        };

        let result = await slackapi.InsertNewRegistrationData(
          company.company[0],
          JSONresponse,
        );
        if (result != "false" && result != "true") {
          bot
            .handleBotAccess(
              JSONresponse.team.id,
              JSONresponse.authed_user.id,
              true,
            )
            .then((teamObj) => {
              let webObj = new WebClient(
                teamObj.details.companyDetails.access_token,
                slackClientOptions,
              );
              webObj.conversations
                .open({ users: JSONresponse.authed_user.id })
                .then((res) => {
                  webObj.chat.postMessage({
                    channel: res.channel.id,
                    text: `:warning: This app has already been installed in your Slack workspace by ${result}. Please contact them to get access.`,
                  });
                })
                .catch(console.err);
            });
        } else {
          await this.sendEmail(user_name, JSONresponse.team.name);
          try {
            const getUserDetailsFromSlack = await this.getUserList(
              JSONresponse.access_token,
              true,
            );
            return getUserDetailsFromSlack;
          } catch (err) {}
        }
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async getUserList(bottoken, allowGuestUser = false, index = 0, cursor = "") {
    let workspace_users = [];

    let teamMembers = [];
    try {
      let apiURL = `https://slack.com/api/users.list`;
      if (cursor && cursor?.trim().length) {
        apiURL = `https://slack.com/api/users.list?cursor=${cursor}}`;
      }

      const AuthStr = "Bearer ".concat(bottoken);
      const responseData = await axios.get(apiURL, {
        headers: { Authorization: AuthStr },
      });

      let memberData = responseData.data.members;
      if (
        memberData != undefined &&
        memberData != null &&
        memberData?.length > 0
      ) {
        let teamId = memberData[0].team_id;
        // always filter out guest user if allowGuestUser is not true
        if (!allowGuestUser) {
          memberData = memberData.filter(
            (m) => !(m.is_restricted || m.is_ultra_restricted),
          );
        }
        memberData.forEach((m) => {
          if (m.is_bot == false && m.deleted == false && m.id != "USLACKBOT") {
            workspace_users.push({
              userId: m.id,
              userName: m.profile.real_name,
              timeZone: m.tz,
              isGuestUser: m.is_restricted || m.is_ultra_restricted,
              slackUserName: m.name,
            });
          }
        });
        if (index == 0) {
          teamMembers = [
            {
              teamId: teamId,
              teamMembers: workspace_users,
            },
          ];
        } else {
          //salck gives us 1000 user in each call so we on first call we store the users in "teamMembers" array
          // on subseqent calls we push the user in teamMembers[0].teamMembers. For any reason if teamMembers null/undefined
          // this might fail (it should not but still)
          if (teamMembers?.length && teamMembers[0]?.teamMembers) {
            teamMembers[0].teamMembers.push(...workspace_users);
          } else {
            teamMembers = [
              {
                teamId: teamId,
                teamMembers: workspace_users,
              },
            ];
          }
        }
        // Check if there's a next page
        if (
          responseData.data.response_metadata &&
          responseData.data.response_metadata.next_cursor
        ) {
          index += 1;
          // Fetch next page recursively
          await this.getUserList(
            bottoken,
            true,
            index,
            responseData.data.response_metadata.next_cursor,
          );
        } else {
          console.log("No more paging");
          await slackapi.saveTeamMembers(teamMembers);
        }
      }
      return teamMembers?.length ? teamMembers[0].teamMembers : [];
    } catch (err) {
     // errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  getUserPresence(bottoken) {
    axios
      .get(`https://slack.com/api/users.list?token=` + bottoken)
      .then((res) => {
        const memberData = res.data.members;
        for (i = 0; i < memberData.length; i++) {
          if (
            memberData[i].is_bot == false &&
            memberData[i].deleted == false &&
            memberData[i].id != "USLACKBOT"
          ) {
            axios
              .get(
                `https://slack.com/api/users.getPresence?token=` +
                  bottoken +
                  `&user=` +
                  memberData[i].id,
              )
              .then((res) => {
                return res;
              })
              .catch((err) => {
                console.log("getUserPresence:-" + err);
              });
          }
        }
      })
      .catch((err) => {
        console.log("getUserPresence - getUserList:-" + err);
      });
  },
  introduceToAdmin(
    adminUserId,
    webObj,
    access_token,
    Teammember = 0,
    Expiredate = "",
  ) {
    //Send Welcome message on installation
    let Expiretext = "";
    let blocks = "";
    if (Teammember > 10 && Expiredate) {
      blocks = [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `:wave: Hello, I am your Safety Check bot. Thank you for installing me!
            \r\nI will help you trigger safety checks during a crisis. All users will get a direct message asking them to mark themselves safe. I will also show you a real-time dashboard.
            \n *You are currently on a 45-day trial which will end on ${Expiredate}.* To subscribe, please reach out to us using the *Contact Us* button below.`,
          },
        },
        // {
        //   type: "actions",
        //   elements: [
        //     {
        //       type: "button",
        //       text: {
        //         type: "plain_text",
        //         text: "SUBSCRIBE",
        //         emoji: true,
        //       },
        //       value: "SUBSCRIBE BUTTON",
        //       action_id: "SubscribtionEmail:1",
        //     },
        //   ],
        // },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `\r\nWhat would you like to do first? (you can always *type Hi to start a conversation* with me)`,
          },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*Helpful Links*",
          },
        },
        {
          type: "divider",
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "Create Incident",
                emoji: true,
              },
              value: "createOneTimeEvent",
              action_id: `mainDashboardBtnActionPopup:1:${access_token}`,
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "User Guide",
                emoji: true,
              },
              value: "userguide",
              action_id: "dummy-action",
              url: "https://safetycheck.in/Slack_User_Guide.pdf",
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "Contact Us",
                emoji: true,
              },
              value: "contactUs",
              action_id: "contactUs_btn_action",
            },
          ],
        },
      ];
    } else {
      blocks = [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `:wave: Hello, I am your Safety Check bot. Thank you for installing me!
            \r\nI will help you trigger safety checks during a crisis. All users will get a direct message asking them to mark themselves safe. I will also show you a real-time dashboard.
            \r\nWhat would you like to do first? (you can always *type Hi to start a conversation* with me)`,
          },
        },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "*Helpful Links*",
          },
        },
        {
          type: "divider",
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "Create Incident",
                emoji: true,
              },
              value: "createOneTimeEvent",
              action_id: `mainDashboardBtnActionPopup:1:${access_token}`,
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "User Guide",
                emoji: true,
              },
              value: "userguide",
              action_id: "dummy-action",
              url: "https://safetycheck.in/Slack_User_Guide.pdf",
            },
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "Contact Us",
                emoji: true,
              },
              value: "contactUs",
              action_id: "contactUs_btn_action",
            },
          ],
        },
      ];
    }
    webObj.conversations
      .open({ users: adminUserId })
      .then((res) => {
        webObj.chat.postMessage({
          channel: res.channel.id,
          blocks: blocks,
        });
      })
      .catch(console.err);
  },
  handleNonAdminUser(userId, channelId, teamObj) {
    teamObj?.details?.web.chat.postMessage({
      channel: channelId,
      text: `:wave: Hello! Unfortunately, you *do not have permissions* to initiate a safety check. Please contact your Safety Check admin to initiate.`,
    });
  },
  handleNoLicenseUser(userId, channelId, teamObj) {
    teamObj?.details?.web.chat.postMessage({
      channel: channelId,
      text: `:wave: Hello! Unfortunately, you *do not have a valid license assigned* to initiate a safety check. Please contact your Safety Check admin to initiate.`,
    });
  },
  handledaysExpire(userId, channelId, teamObj) {
    teamObj?.details?.web.chat.postMessage({
      channel: channelId,
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: "Your 45-day trial of Safety Check has ended.  To subscribe, please reach out to us using the *Contact Us* button below.",
          },
        },
        {
          type: "actions",
          elements: [
            {
              type: "button",
              text: {
                type: "plain_text",
                text: "Contact Us",
                emoji: true,
              },
              value: "contactUs",
              action_id: "contactUs_btn_action",
            },
          ],
        },
        // {
        //   type: "button",
        //   text: {
        //     type: "plain_text",
        //     text: "Contact Us",
        //     emoji: true,
        //   },
        //   value: "contactUs",
        //   action_id: "contactUs_btn_action",
        // },
      ],
      //text: `Your 45-day trial of AreYouSafe? has ended. To continue using our app, click <https://teamcalendar.in/FAQ.html| *here*> to subscribe`,
    });
  },
  handleAfterClickSubcribeButton(userId, channelId, teamObj) {
    teamObj?.details?.web.chat.postMessage({
      channel: channelId,
      text: `Thank you for your interest in Team Board. Your request has been sent to our support team, and you can expect to receive a response shortly`,
    });
  },
  handleHelpMessage(userId, channelId, admin, teamObj) {
    //Response to help command
    if (!admin) {
      teamObj?.details?.web.chat.postMessage({
        channel: channelId,
        text: `:wave: Safety Check allows you to trigger a safety check during an emergency situation. All users will get a direct message asking them to mark themselves safe. This bot will help Safety admins and HR personnel manage emergency situations. *Unfortunately, you do not have permissions to initiate a safety check. Please contact your Safety Check admin to initiate.*`,
        attachments: [],
      });
    } else {
      teamObj?.details?.web.chat.postMessage({
        channel: channelId,
        text: `:wave: Safety Check allows you to trigger a safety check during an emergency situation. All users will get a direct message asking them to mark themselves safe. This bot will help Safety admins and HR personnel manage emergency situations. Enter *Hi* to start your conversation with us and we will walk you through the steps needed to initiate a safety check. Start off by typing *Hi*.`,
        attachments: [],
      });
    }
  },
  async writeFile(key, value) {
    try {
      fs.appendFileSync(
        "log.txt",
        "\n\n DateTime:" + new Date().toLocaleString() + "\n",
      );
      fs.appendFileSync("log.txt", key + ": " + value);
    } catch (ex) {
      console.log("err while writing log file", ex);
    }
  },
  async handleDirectMessage(
    userId,
    channelId,
    botAccessToken,
    teamId,
    teamObj,
  ) {
    //response to Hi to admin
    try {
      //let msgText = `:wave: Hello! I'm here to help you create new incident or view previous incident results`;
      let msgText = null;
      console.log("START - getting response ready - handleDirectMessage");
      await this.writeFile(
        "START - getting response ready - handleDirectMessage - TEam Id - ",
        teamId,
      );
      let msgAttachment = [
        {
          blocks: [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: "Would you like to?",
              },
            },
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Create Incident",
                    emoji: true,
                  },
                  value: "createOneTimeEvent",
                  action_id:
                    "mainDashboardBtnActionPopup:1:" +
                    teamObj.details.companyDetails.bot_access_token,
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "View Incident Dashboard",
                    emoji: true,
                  },
                  value: "viewDashboard",
                  action_id: "mainDashboardBtnAction:3",
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Delete Incident",
                    emoji: true,
                  },
                  value: "deleteEvent",
                  action_id: "mainDashboardBtnAction:4",
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Settings",
                    emoji: true,
                  },
                  value: "settings",
                  action_id:
                    "settingsPopup:1:" +
                    teamObj.details.companyDetails.bot_access_token,
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Export Phone List",
                    emoji: true,
                  },
                  value: "Export",
                  action_id: "mainDashboardBtnAction:6",
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Default messages",
                    emoji: true,
                  },
                  value: "Export",
                  action_id:
                    "MessagesPopup:1:" +
                    teamObj.details.companyDetails.bot_access_token,
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Audit Trail",
                    emoji: true,
                  },
                  value: "auditTrail",
                  action_id:
                    "AuditTrailPopup:1:" +
                    teamObj.details.companyDetails.bot_access_token,
                },
              ],
            },
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: "*Helpful Links*",
              },
            },
            {
              type: "divider",
            },
            {
              type: "actions",
              elements: [
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "User Guide",
                    emoji: true,
                  },
                  value: "userguide",
                  action_id: "dummy-action",
                  url: "https://safetycheck.in/Slack_User_Guide.pdf",
                },
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Contact Us",
                    emoji: true,
                  },
                  value: "contactUs",
                  action_id: "contactUs_btn_action",
                },
              ],
            },
          ],
        },
      ];
      // if (!teamObj?.details?.companyDetails?.ExpiryDate) {
      //   msgAttachment[0].blocks[4].elements.push({
      //     type: "button",
      //     text: {
      //       type: "plain_text",
      //       text: "Manage License",
      //       emoji: true,
      //     },
      //     action_id: "dummy-action",
      //     url: "https://areyousafe.in/Safetybot-Slack_User_Guide.pdf",
      //   });
      // }
      if (teamObj?.details?.companyDetails?.subscriptionEndDate) {
        msgAttachment[0].blocks[4].elements.push({
          type: "button",
          text: {
            type: "plain_text",
            text: "Manage License",
            emoji: true,
          },
          value: "manageLicense",
          action_id: "manage-license",
          url:
            process.env.MANAGE_LICENSE_URL +
            `?teamId=${teamObj?.details?.companyDetails?.team_id}&tri=faasdf`,
        });
      }
      if (teamObj?.details?.companyDetails?.subscriptionEndDate) {
        msgAttachment[0].blocks[1].elements.push({
          type: "button",
          text: {
            type: "plain_text",
            text: "Subscription",
            emoji: true,
          },
          value: "subscription",
          action_id:
            "SubscriptionPopup:1:" +
            teamObj.details.companyDetails.bot_access_token,
        });
      }
      console.log("DONE - getting response ready - handleDirectMessage");
      await this.writeFile(
        "DONE - getting response ready - handleDirectMessage",
        "",
      );
      this.postInitalMsgToChannel(channelId, msgText, msgAttachment, teamObj);
      try {
        this.getUserList(botAccessToken, true);
      } catch (err) {}
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async mainDashboardBtnAction(
    payload,
    actionValue,
    respond,
    teamObj = null,
    viewId = null,
  ) {
    const {
      user: { id: userId },
      team: { id: teamId },
      channel: { id: channelId },
      trigger_id: triggerId,
    } = payload;
    console.log("starting main button click", new Date());
    /// var teamExists = this.teamDetails?.filter((details) => {
    //return details.teamId == teamId;
    //});
    //if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    //else

    teamObj = await this.handleBotAccess(teamId, userId, true, true, true);
    switch (actionValue) {
      case "createOneTimeEvent":
        await this.sendOneTimeEventForm(
          triggerId,
          channelId,
          userId,
          false,
          viewId,
          false,
          null,
          false,
          false,
          payload,
          teamObj,
        );
        console.log("\n opening create incident poupp done: ", new Date());

        break;
      case "createRecurrEvent":
        this.sendRecurrEventForm(
          triggerId,
          userId,
          teamId,
          channelId,
          false,
          null,
          false,
          null,
          false,
          false,
          payload,
          teamObj,
        );
        break;
      case "viewDashboard":
        let companyData = teamObj?.details?.companyDetails;
        this.ViewDashboard(
          userId,
          channelId,
          payload.submission,
          respond,
          teamId,
          "tile",
          0,
          null,
          false,
          null,
          companyData.bot_access_token,
          null,
          "viewIncDetails",
          teamObj,
        );
        break;
      case "deleteEvent":
        const deleteEventForm = await this.createDialogForm(
          teamId,
          `DeleteEvent:${channelId}`,
          "Delete Incident",
          "",
          teamObj,
        );
        this.sendDialogForm(triggerId, deleteEventForm, teamObj);
        break;
      case "Export":
        try {
          var xlsx = require("node-xlsx");

          let companyData = teamObj?.details?.companyDetails;
          console.log(companyData);
          const slackToken = companyData.bot_access_token;
          var userdata = await slackapi.getTeamMembers(teamId);
          const workbook = new ExcelJS.Workbook();
          const worksheet1 = workbook.addWorksheet("Slack users");
          worksheet1.columns = [
            {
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
          userdata.teamMembers.filter((data, i) => {
            if (!data.userId.includes("External")) {
              worksheet1.addRow({
                slackUserName: data.slackUserName,
                name: data.userName,
                PhoneNumber: data.userPhone,
              });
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
          worksheet1.protect("", {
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
            pivotTables: false,
          });
          // const worksheet2 = workbook.addWorksheet("External users");
          // worksheet2.columns = [
          //   {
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
          // userdata.teamMembers.filter((data, i) => {
          //   if (data.userId.includes("External")) {
          //     worksheet2.addRow({
          //       slackUserName: data.slackUserName,
          //       name: data.userName,
          //       PhoneNumber: data.userPhone,
          //     });
          //   }
          // });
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
          // worksheet2.protect("", {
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
          //   pivotTables: false,
          // });
          const timestampInSeconds = Math.floor(Date.now() / 1000); // Returns the current timestamp in seconds
          console.log(timestampInSeconds);
          await workbook.xlsx.writeFile(
            __dirname + `/Export/User_info${teamId}${timestampInSeconds}.xlsx`,
          );
          const dataDirPath1 = path.join(
            __dirname + `/Export/User_info${teamId}${timestampInSeconds}.xlsx`,
          );
          //const filePath1 = dataDirPath1 + "/User_info.xlsx";
          // const fileContent = xlsx.parse(fs.readFileSync(dataDirPath1));
          // const fileName = "User_info.xlsx";
          // Upload the file to Slack using new API
          // Step 1: Get upload URL from Slack
          const fileName = path.basename(dataDirPath1);
          const fileSize = fs.statSync(dataDirPath1).size;

          const getUploadUrlParams = new URLSearchParams();
          getUploadUrlParams.append("filename", fileName);
          getUploadUrlParams.append("length", fileSize.toString());

          const getUploadUrlResponse = await axios.post(
            "https://slack.com/api/files.getUploadURLExternal",
            getUploadUrlParams.toString(),
            {
              headers: {
                Authorization: `Bearer ${slackToken}`,
                "Content-Type": "application/x-www-form-urlencoded",
              },
            },
          );

          if (!getUploadUrlResponse.data.ok) {
            console.error(
              "Failed to get upload URL:",
              getUploadUrlResponse.data,
            );
            throw new Error(
              getUploadUrlResponse.data.error || "Failed to get upload URL",
            );
          }

          const { upload_url, file_id } = getUploadUrlResponse.data;

          if (!upload_url || !file_id) {
            console.error(
              "Invalid response from getUploadURLExternal:",
              getUploadUrlResponse.data,
            );
            throw new Error("Invalid response from Slack API");
          }

          // Step 2: Upload file to the provided URL
          const fileStream = fs.createReadStream(dataDirPath1);
          const uploadForm = new FormData();
          uploadForm.append("file", fileStream);

          await axios.post(upload_url, uploadForm, {
            headers: {
              ...uploadForm.getHeaders(),
            },
            maxContentLength: Infinity,
            maxBodyLength: Infinity,
          });

          // Step 3: Complete the upload
          const channelId = payload.channel.id;
          if (
            !channelId ||
            (!channelId.startsWith("C") &&
              !channelId.startsWith("G") &&
              !channelId.startsWith("D"))
          ) {
            console.error("Invalid channel_id:", channelId);
            throw new Error("Invalid channel ID format");
          }

          const completeUploadResponse = await axios.post(
            "https://slack.com/api/files.completeUploadExternal",
            {
              files: [
                {
                  id: file_id,
                  title: fileName,
                },
              ],
              channel_id: channelId,
              initial_comment:
                "Here is the spreadsheet template. Please click on the file name to download.",
            },
            {
              headers: {
                Authorization: `Bearer ${slackToken}`,
                "Content-Type": "application/json; charset=utf-8",
              },
            },
          );

          if (completeUploadResponse.data.ok) {
            console.log("File uploaded successfully:", file_id);
          } else {
            console.error(
              "Failed to complete upload:",
              completeUploadResponse.data,
            );
            throw new Error(
              completeUploadResponse.data.error || "Failed to complete upload",
            );
          }
          // var msg =
          //   "Ensure that phone numbers are formatted as follows: +[country code][area code][phone number]. For example, +15551234567.";
          // bot.postMsgToChannel(payload.channel.id, msg, null, teamObj);
          var attachments = [
            {
              title:
                "Ensure that phone numbers are formatted as follows: +[country code][phone number]. For example, +15551234567.",
              color: "#7CD197",
            },
          ];
          bot.postMsgToChannel(payload.channel.id, null, attachments, teamObj);
          var attachments1 = [
            {
              title:
                " Once you are done, please upload your file by using the + icon below the textbox.",
              color: "#7CD197",
            },
          ];
          bot.postMsgToChannel(payload.channel.id, null, attachments1, teamObj);
          console.log("enter in export");
        } catch (err) {
          console.log(err);
          // if ((err.data.error = "missing_scope")) {
          //   let msgAttachment = [
          //     {
          //       blocks: [
          //         {
          //           type: "section",
          //           text: {
          //             type: "mrkdwn",
          //             text: "Your existing event data will not be lost.",
          //           },
          //         },
          //         {
          //           type: "actions",
          //           elements: [
          //             {
          //               type: "button",
          //               text: {
          //                 type: "plain_text",
          //                 text: "Click to Re-install",
          //                 emoji: true,
          //               },
          //               style: "primary",
          //               value: "click_me_123",
          //               url: "https://slack.com/oauth/v2/authorize?client_id=139893764550.3233258711510&scope=app_mentions:read,channels:read,chat:write,chat:write.public,im:history,im:write,users:read,files:read,files:write&user_scope=",
          //               action_id: "button-action",
          //             },
          //           ],
          //         },
          //       ],
          //     },
          //   ];
          //   bot.postMsgToChannel(channelId, null, msgAttachment, teamObj);
          //   console.log("missing scop");
          // }
        }

        break;
      default:
        return Promise.resolve();
    }
    console.log("Ended main button click", new Date());
    return Promise.resolve();
  },
  async incidentDashboardAction(payload, respond) {
    const log = this.getLogObj();
    try {
      const {
        channel: { id: channelId },
        user: { id: userId },
        team: { id: teamId },
        trigger_id: triggerId,
      } = payload;

      let teamObj = null;
      var teamExists = this.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else teamObj = await this.handleBotAccess(teamId, userId);

      let companyData = teamObj?.details?.companyDetails;
      const botAccessToken = companyData.bot_access_token;
      const reg = /incidentDashboardAction:(\S+)/;

      const actionValue = payload.actions[0].value.split("__")[0];
      if (actionValue == "viewIncDetails") {
        const eventId = payload.actions[0].action_id.match(reg)[1];
        const formData = { IncidentList: eventId };
        await this.ViewDashboard(
          userId,
          channelId,
          formData,
          respond,
          teamId,
          "",
          0,
          null,
          true,
          triggerId,
          botAccessToken,
          log,
          actionValue,
          teamObj,
        );
      } else {
        const eventIndex = payload.actions[0].action_id.match(reg)[1];
        const ts = payload.message.ts;
        await this.ViewDashboard(
          userId,
          channelId,
          null,
          respond,
          teamId,
          "tile",
          eventIndex,
          ts,
          false,
          null,
          botAccessToken,
          null,
          "viewIncDetails",
          teamObj,
        );
      }
    } catch (error) {
      log.logMessage("ViewDashboard error" + JSON.stringify(error));
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while sending Incident dashboard.`,
      );
    }
  },
  rememberSettingsSuperUsers(viewId, users) {
    if (!viewId) return;
    if (!this.settingsSuperUsersByViewId) this.settingsSuperUsersByViewId = new Map();
    const seen = new Set();
    const stored = [];
    for (const u of Array.isArray(users) ? users : []) {
      const userid = String((typeof u === "string" ? u : u?.userid || u?.userId) || "").trim();
      if (!userid || seen.has(userid)) continue;
      seen.add(userid);
      const username = typeof u === "string" ? "" : String(u?.username || u?.userName || "").trim();
      stored.push({ userid, username });
    }
    this.settingsSuperUsersByViewId.set(viewId, stored);
  },
  getSettingsSuperUsers(viewId) {
    if (!viewId || !this.settingsSuperUsersByViewId?.has(viewId)) return undefined;
    return this.settingsSuperUsersByViewId.get(viewId);
  },
  /**
   * Replace the open view's list with the ids Slack reported for this add/remove.
   * People still selected keep the name captured when Settings opened. New ids are
   * stored without a name until save, which looks up only those new people.
   */
  applySettingsSuperUserSelection(viewId, selectedIds) {
    const previous = this.getSettingsSuperUsers(viewId) || [];
    const prevById = new Map(previous.map((u) => [u.userid, u]));
    const ids = Array.isArray(selectedIds)
      ? [...new Set(selectedIds.map((id) => String(id || "").trim()).filter(Boolean))]
      : [];
    const next = ids.map((id) => prevById.get(id) || { userid: id, username: "" });
    this.rememberSettingsSuperUsers(viewId, next);
    return next;
  },
  async lookupSuperUserName(slackUserId, teamObj) {
    const members = teamObj?.details?.teamMembers?.teamMembers;
    if (Array.isArray(members)) {
      const found = members.find((user) => user.userId == slackUserId);
      if (found?.userName) return found.userName;
    }
    const result = await teamObj?.details?.web.users.info({ user: slackUserId });
    return result?.user?.real_name || "";
  },
  forgetSettingsSuperUsers(viewId) {
    if (viewId && this.settingsSuperUsersByViewId) this.settingsSuperUsersByViewId.delete(viewId);
  },
  describeSuperUsers(value) {
    let list = value;
    if (typeof list === "string") {
      const trimmed = list.trim();
      if (!trimmed) list = [];
      else {
        try {
          list = JSON.parse(trimmed);
        } catch (e) {
          list = [];
        }
      }
    }
    if (!Array.isArray(list)) return [];
    return list
      .map((u) => {
        if (typeof u === "string") return { userid: u.trim(), username: "" };
        const userid = String(u?.userid || u?.userId || "").trim();
        const username = String(u?.username || u?.userName || "").trim();
        return { userid, username };
      })
      .filter((u) => u.userid);
  },
  async sendSettingsForm(
    teamId,
    userId,
    channelId,
    triggerId,
    sendReminderCheckedManually,
    sendReminderChecked,
    teamObj,
    viewId,
    currentSuperUsers,
  ) {
    console.log("inside sendSettingsForm", new Date());
    let settingsFormAttchmnt = parse(stringify(settingsFormAttachment));
    settingsFormAttchmnt.callback_id = `settingsForm:${channelId}`;
    let companyData = teamObj?.details?.companyDetails;
    const findBlockById = (blockId) =>
      settingsFormAttchmnt.blocks.find((b) => b.block_id === blockId);
    let storedSuperUsers = [];
    if (Array.isArray(currentSuperUsers)) {
      storedSuperUsers = this.describeSuperUsers(currentSuperUsers);
    } else {
      if (
        typeof companyData.superUsers == "string" &&
        companyData.superUsers != ""
      ) {
        companyData.superUsers = JSON.parse(companyData.superUsers);
      }
      storedSuperUsers = this.describeSuperUsers(companyData?.superUsers);
    }
    this.rememberSettingsSuperUsers(viewId, storedSuperUsers);
    const preSelectedSuperusers = storedSuperUsers.map((u) => u.userid);

    const superUsersBlock = findBlockById("superUsers_block");
    if (superUsersBlock?.element) {
      superUsersBlock.element.initial_conversations = preSelectedSuperusers;
    }

    const safeBtnBlock = findBlockById("Safe_btn");
    if (safeBtnBlock?.element) {
      safeBtnBlock.element.initial_value = teamObj.details.safetyCheckButtonText
        .SafeBtnTxt
        ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
        : "I am safe";
    }

    const assistanceBtnBlock = findBlockById("Assistance_btn");
    if (assistanceBtnBlock?.element) {
      assistanceBtnBlock.element.initial_value =
        teamObj.details.safetyCheckButtonText.AssistanceBtnText
          ? teamObj.details.safetyCheckButtonText.AssistanceBtnText
          : "I need assistance";
    }
    // settingsFormAttchmnt.blocks[7].element.initial_value = teamObj.details
    //   .safetyCheckButtonText.NearbyBtnText
    //   ? teamObj.details.safetyCheckButtonText.NearbyBtnText
    //   : "";

    const sendOgMsgViaBlock = findBlockById("sendOgMsgVia");
    if (sendOgMsgViaBlock?.element?.options) {
      let options = sendOgMsgViaBlock.element.options;
      let initialops = [];
      if (companyData.sendOgMsgVia.toLowerCase().indexOf("slack") != -1) {
        initialops.push(options.filter((op) => op.value == "Slack")[0]);
      }
      if (companyData.sendOgMsgVia.toLowerCase().indexOf("sms") != -1) {
        initialops.push(options.filter((op) => op.value == "SMS")[0]);
      }
      if (companyData?.sendOgMsgVia?.indexOf("Voicecall") != -1) {
        initialops?.push(options?.filter((op) => op.value == "Voicecall")[0]);
      }
      if (initialops && initialops.length > 0) {
        sendOgMsgViaBlock.element.initial_options = initialops;
      }
    }

    const useSingleSmsLinkBlock = findBlockById("useSingleSmsLinkInSms_block");
    if (useSingleSmsLinkBlock?.elements?.[0]?.options) {
      if (companyData.useSingleSmsLinkInSms) {
        useSingleSmsLinkBlock.elements[0].initial_options =
          useSingleSmsLinkBlock.elements[0].options;
      }
    }
    console.log(
      "inside sendSettingsForm - going for remider section",
      new Date(),
    );
    if (
      (!sendReminderCheckedManually && companyData.sendReminders) ||
      (sendReminderCheckedManually && sendReminderChecked)
    ) {
      const sendRemindersBlock = findBlockById("sendReminders");
      if (sendRemindersBlock?.elements?.[0]?.options) {
        sendRemindersBlock.elements[0].initial_options =
          sendRemindersBlock.elements[0].options;
      }
      settingsFormAttchmnt.blocks.push(this.getReminderCountBlock());
      settingsFormAttchmnt.blocks.push(this.getReminderPeriodBlock());
      settingsFormAttchmnt.blocks.push(this.getReminderSendViaBlock());

      const reminderCountBlock = findBlockById("reminderCount");
      if (reminderCountBlock?.element && companyData.reminderCount > 0) {
        reminderCountBlock.element.initial_value =
          companyData.reminderCount.toString();
      }

      const reminderPeriodBlock = findBlockById("reminderPeriod");
      if (reminderPeriodBlock?.element && companyData.reminderPeriod > 0) {
        reminderPeriodBlock.element.initial_value =
          companyData.reminderPeriod.toString();
      }

      const sendFollowupMsgViaBlock = findBlockById("sendFollowupMsgVia");
      if (sendFollowupMsgViaBlock?.element?.options) {
        let options = sendFollowupMsgViaBlock.element.options;
        let initialops = [];
        if (
          companyData.sendFollowupMsgVia.toLowerCase().indexOf("slack") != -1
        ) {
          initialops.push(options.filter((op) => op.value == "Slack")[0]);
        }
        if (companyData.sendFollowupMsgVia.toLowerCase().indexOf("sms") != -1) {
          initialops.push(options.filter((op) => op.value == "SMS")[0]);
        }
        if (companyData.sendFollowupMsgVia.indexOf("voicecall") != -1) {
          initialops.push(options.filter((op) => op.value == "voicecall")[0]);
        }
        if (initialops && initialops.length > 0) {
          sendFollowupMsgViaBlock.element.initial_options = initialops;
        }
      }
    }
    // attaching pre-selected filterMembersByChannnel Data to the multiselect dropdown of the settings form
    // settingsFormAttchmnt.blocks[1].element.initial_conversations =
    //   this.filterMembersByChannnel;
    console.log("inside sendSettingsForm - going for modal update", new Date());
    if (sendReminderCheckedManually) {
      await this.updateModalForm(settingsFormAttchmnt, viewId, teamObj);
    } else {
      await this.updateModalForm(settingsFormAttchmnt, viewId, teamObj);
    }
    console.log("\n opening setting popup done: ", new Date());
  },
  async sendMessagesForm(teamId, channelId, teamObj, viewId) {
    console.log("inside sendSettingsForm", new Date());
    let messagesFormAttchmnt = parse(stringify(messagesFormAttachment));
    messagesFormAttchmnt.callback_id = `MessagesForm:${channelId}`;
    let messagesData = await slackapi.getMessagesForTeam(teamId);

    messagesFormAttchmnt.blocks[1].element.initial_value =
      messagesData.safetyCheckMessage && messagesData.safetyCheckMessage != ""
        ? messagesData.safetyCheckMessage
        : this.safetyCheckMessage;

    messagesFormAttchmnt.blocks[2].element.initial_value =
      messagesData.msgForPositiveResponse &&
      messagesData.msgForPositiveResponse != ""
        ? messagesData.msgForPositiveResponse
        : this.msgForPositiveResponse;

    messagesFormAttchmnt.blocks[3].element.initial_value =
      messagesData.msgForNegativeResponse &&
      messagesData.msgForNegativeResponse != ""
        ? messagesData.msgForNegativeResponse
        : this.msgForNegativeResponse;

    messagesFormAttchmnt.blocks[4].element.initial_value =
      messagesData.msgForComments && messagesData.msgForComments != ""
        ? messagesData.msgForComments
        : this.msgForComments;

    await this.updateModalForm(messagesFormAttchmnt, viewId, teamObj);
    console.log("\n opening setting popup done: ", new Date());
  },
  async sendSubscriptionForm(teamId, teamObj, viewId) {
    const company = teamObj?.details?.companyDetails || {};
    const tmRoot = teamObj?.details?.teamMembers || {};
    const tmList = Array.isArray(tmRoot.teamMembers) ? tmRoot.teamMembers : [];

    const totalLicenses = Number(
      tmRoot.userCount ?? company.userCount ?? 0,
    );
    const assignedLicenses = tmList.filter(
      (u) => u?.haS_LICENSE && String(u.haS_LICENSE).toLowerCase() === "true",
    ).length;

    let usage = {};
    try {
      const raw = company.billinG_USAGE_DETAILS;
      usage =
        typeof raw === "string"
          ? JSON.parse(raw || "{}")
          : raw || {};
    } catch (e) {
      usage = {};
    }
    const sms = usage.SMS || {};
    const usedSeg = Number(sms.usedSegment ?? 0);
    const totalSeg = Number(sms.totalSegment ?? 0);

    const expiry = company.subscriptionEndDate
      ? new Date(company.subscriptionEndDate).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      : "—";

    const subscriptionView = {
      type: "modal",
      callback_id: `subscriptionForm:${teamId}`,
      title: { type: "plain_text", text: "Subscription", emoji: true },
      close: { type: "plain_text", text: "Close", emoji: true },
      blocks: [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Licenses assigned* :  *${assignedLicenses}* / ${totalLicenses}`,
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "mrkdwn",
              text: `Expires On: *${expiry}*`,
            },
          ],
        },
        { type: "divider" },
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*SMS segments used*   *${usedSeg}* / ${totalSeg}`,
          },
        },
        {
          type: "context",
          elements: [
            {
              type: "mrkdwn",
              text: `Expires On: *${expiry}*`,
            },
          ],
        },
      ],
    };

    await this.updateModalForm(subscriptionView, viewId, teamObj);
  },
  async getIncidentResult( //get all users in an incident on view dashboard
    eventData,
    bot_access_token,
    runAt,
    workspaceAllUsersData = null,
    teamId = null,
    teamObj = null,
  ) {
    // Get incident type (1 = Safety Check, 2 = Safety Alert)
    let incidentType = eventData?.incidentType;
    if (incidentType === undefined || incidentType === null) {
      incidentType = 1; // default
    } else {
      incidentType = parseInt(incidentType) || 1;
    }

    var result = {
      eventname: eventData.eventname,
      membersSafe: [],
      membersUnsafe: [],
      membersNotResponded: [],
      // For Safety Alert (type 2): delivery status
      membersNotDelivered: [],
      membersDelivered: [],
      incidentType: incidentType,
    };
    let workspaceAllUsers = null;
    if (
      bot_access_token !=
      process.env.SLACK_SPECIAL_WORKSPACE_BOT_TOKEN
    ) {
      let objUserData = teamObj?.details?.teamMembers;
      if (!objUserData.length && !objUserData.teamMembers.length)
        objUserData = await slackapi.getTeamMembers(teamId);

      if (
        objUserData &&
        objUserData.teamMembers &&
        objUserData.teamMembers.length
      ) {
        workspaceAllUsers =
          objUserData && objUserData.teamMembers ? objUserData.teamMembers : [];
      } else {
        workspaceAllUsers =
          workspaceAllUsersData != null
            ? workspaceAllUsersData
            : await this.getUserList(bot_access_token, true);
      }
    }

    await Promise.all(
      eventData?.members?.map(async (m) => {
        let { username, userid, response, responsevalue } = m;

        if (runAt != null && eventData.eventType == "recurring") {
          if (m.recurrResponse != null && m.recurrResponse.length > 0) {
            const recurrResponse = m.recurrResponse.filter(
              (resp) => resp.runAt === runAt,
            );
            if (recurrResponse != null && recurrResponse.length > 0) {
              response = recurrResponse[0]["response"];
              responsevalue = recurrResponse[0]["responsevalue"];
            }
          }
        }
        if (
          bot_access_token !=
            process.env.SLACK_SPECIAL_WORKSPACE_BOT_TOKEN &&
          userid
        ) {
          if (workspaceAllUsers && userid) {
            username = workspaceAllUsers.filter(
              (user) => user.userId == userid,
            )[0];
          }
          if (!username && userid && bot_access_token) {
            const userRealName = await this.getUserInformation(
              bot_access_token,
              userid,
            );
            username = { userName: userRealName };
          }
        } else {
          username = { userName: username };
        }

        if (username.userName !== undefined) {
          // For types 2, 3, 4, 5: show delivery status (Safety Alert, Important Bulletin, Travel Advisory, Stakeholder Notice)
          if (
            (incidentType >= 2 && incidentType <= 5) ||
            incidentType == 2 ||
            incidentType == 3 ||
            incidentType == 4 ||
            incidentType == 5
          ) {
            const messagedelivered = m.messagedelivered || false;
            if (messagedelivered === true || messagedelivered === "true") {
              result.membersDelivered.push(
                `${username.userName} ${
                  userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
                }`,
              );
            } else {
              result.membersNotDelivered.push(
                `${username.userName} ${
                  userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
                }`,
              );
            }
          } else {
            // For Safety Check (type 1): show response status
            if (response == false) {
              result.membersNotResponded.push(
                `${username.userName} ${
                  userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
                }`,
              );
            } else if (responsevalue == true) {
              result.membersSafe.push(
                `${username.userName} ${
                  userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
                }`,
              );
            } else if (
              response == true &&
              (responsevalue == false || responsevalue == null)
            ) {
              result.membersUnsafe.push(
                `${username.userName} ${
                  userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
                }`,
              );
            }
          }
        }

        return "";
      }),
    );
    return result;
  },

  INCIDENT_DETAILS_PAGE_SIZE: 5,
  INCIDENT_DETAILS_SHOW_ALL: -1,

  formatMemberLine(memberData, eventTimezone) {
    const parts = memberData.split("$$$");
    const member = parts[0];
    let responseDate = "";

    if (
      parts[1] != "" &&
      parts[1] != null &&
      parts[1].toLowerCase() != "null" &&
      parts[1].toLowerCase() != "z"
    ) {
      const dtF = moment(parts[1]).tz(eventTimezone);
      if (dtF != undefined && dtF.isValid()) {
        responseDate = dtF.format("M/D/yyyy h:mm A");
      } else {
        const dt = new Date(parts[1]);
        if (!Number.isNaN(dt.getTime())) {
          responseDate = dt.toLocaleString([], {
            month: "numeric",
            day: "numeric",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
        }
      }
    }
    const resp_via = parts.length == 3 ? parts[2] : "";
    return (member + "  " + responseDate + " " + resp_via).trim();
  },

  parseMemberField(rawString, eventTimezone) {
    if (!rawString) {
      return [];
    }
    return rawString
      .split(",")
      .filter((memberData) => memberData && memberData.trim() !== "")
      .map((memberData) => this.formatMemberLine(memberData, eventTimezone));
  },

  getEffectiveVisibleCount(visibleCount, total) {
    if (
      visibleCount === this.INCIDENT_DETAILS_SHOW_ALL ||
      visibleCount < 0
    ) {
      return total;
    }
    return Math.min(visibleCount, total);
  },

  getCategoryKeyForActionValue(actionValue) {
    const mapping = {
      viewNeedAssistanceIncidentDetails: "needAssistance",
      viewNotResponseIncidentDetails: "notResponded",
      viewSafeIncidentDetails: "safe",
      viewNotDeliveredDetails: "notDelivered",
      viewDeliveryInProgressDetails: "deliveryInProgress",
      viewDeliveredDetails: "delivered",
    };
    return mapping[actionValue] || null;
  },

  getDefaultIncidentDetailsVisibleCounts(incidentType, actionValue) {
    const pageSize = this.INCIDENT_DETAILS_PAGE_SIZE;
    if (actionValue === "viewAllIncidentDetails") {
      if (incidentType >= 2 && incidentType <= 5) {
        return {
          notDelivered: pageSize,
          deliveryInProgress: pageSize,
          delivered: pageSize,
        };
      }
      return {
        needAssistance: pageSize,
        notResponded: pageSize,
        safe: pageSize,
      };
    }

    const categoryKey = this.getCategoryKeyForActionValue(actionValue);
    if (!categoryKey) {
      return {};
    }
    return { [categoryKey]: pageSize };
  },

  buildIncidentDetailsPrivateMetadata({
    eventId,
    incidentList,
    actionValue,
    eventName,
    eventTimezone,
    visibleCounts,
    incidentType,
  }) {
    return JSON.stringify({
      eventId,
      incidentList,
      actionValue,
      eventName,
      eventTimezone,
      incidentType,
      visibleCounts,
    });
  },

  appendChunkedMemberBlocks(mainBlock, textLines, headerText, visibleCount) {
    const total = textLines.length;
    const effectiveCount = this.getEffectiveVisibleCount(visibleCount, total);
    const displayedLines = textLines.slice(0, effectiveCount);

    if (!displayedLines.length) {
      mainBlock.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: `${headerText} ${total} \n\n`,
        },
      });
      return;
    }

    const chunks = [];
    let currentString = "";
    displayedLines.forEach((line, index) => {
      if (index === 0) {
        currentString = line;
      } else {
        currentString = currentString + "\n" + line;
      }
      if (currentString.length > 2900) {
        chunks.push(currentString);
        currentString = "";
      } else if (index === displayedLines.length - 1) {
        chunks.push(currentString);
        currentString = "";
      }
    });

    chunks.forEach((data, index) => {
      if (!data.length) {
        return;
      }
      if (index === 0) {
        mainBlock.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `${headerText} ${total} \n\n ${data}`,
          },
        });
      } else {
        mainBlock.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `${data}`,
          },
        });
      }
    });
  },

  appendPaginationActions(mainBlock, categoryKey, totalCount, visibleCount) {
    if (totalCount <= this.INCIDENT_DETAILS_PAGE_SIZE) {
      return;
    }

    const effectiveCount = this.getEffectiveVisibleCount(
      visibleCount,
      totalCount,
    );
    const isExpanded = effectiveCount >= totalCount;

    const elements = isExpanded
      ? [
          {
            type: "button",
            text: { type: "plain_text", text: "Show less", emoji: true },
            action_id: `incidentDetailsShowLess:${categoryKey}`,
            value: categoryKey,
          },
        ]
      : [
          {
            type: "button",
            text: { type: "plain_text", text: "Show more", emoji: true },
            action_id: `incidentDetailsShowMore:${categoryKey}`,
            value: categoryKey,
          },
          {
            type: "button",
            text: { type: "plain_text", text: "Show all", emoji: true },
            action_id: `incidentDetailsShowAll:${categoryKey}`,
            value: categoryKey,
          },
        ];

    mainBlock.push({
      type: "actions",
      block_id: `incident_details_pagination_${categoryKey}`,
      elements,
    });
  },

  appendPaginatedMemberSection(
    mainBlock,
    textLines,
    headerText,
    categoryKey,
    visibleCounts,
  ) {
    const total = textLines.length;
    const visibleCount =
      visibleCounts?.[categoryKey] ?? this.INCIDENT_DETAILS_PAGE_SIZE;

    this.appendChunkedMemberBlocks(
      mainBlock,
      textLines,
      headerText,
      visibleCount,
    );
    this.appendPaginationActions(
      mainBlock,
      categoryKey,
      total,
      visibleCount,
    );
  },

  getAllMemberDashboard(
    eventData,
    mainBlock,
    eventTimezone,
    teamObj = null,
    visibleCounts = null,
  ) {
    // Get incident type
    const incidentType =
      eventData[0]?.incidentType || eventData?.incidentType || 1;

    // For types 2, 3, 4, 5: use existing member data from eventData (Safety Alert, Important Bulletin, Travel Advisory, Stakeholder Notice)
    if (
      (incidentType >= 2 && incidentType <= 5) ||
      incidentType == 2 ||
      incidentType == 3 ||
      incidentType == 4 ||
      incidentType == 5
    ) {
      // Get members from eventData - check if it's an array of objects or formatted string
      const fullEventData = eventData[0] || eventData;
      let membersNotDelivered = [];
      let membersDelivered = [];

      if (fullEventData.members && Array.isArray(fullEventData.members)) {
        // Members are objects with messagedelivered field
        fullEventData.members.forEach((member) => {
          const messagedelivered = member.messagedelivered || false;
          const isDelivered =
            messagedelivered === true || messagedelivered === "true";

          // Get member name - try multiple sources
          let memberName = "";
          if (typeof member.username === "string") {
            memberName = member.username;
          } else if (member.username && member.username.userName) {
            memberName = member.username.userName;
          } else {
            // Try to get from team members if available
            if (teamObj?.details?.teamMembers?.teamMembers) {
              const teamMember = teamObj.details.teamMembers.teamMembers.find(
                (tm) => tm.userId === member.userid,
              );
              if (teamMember) {
                memberName = teamMember.userName;
              }
            }
            // If still no name, use userid as fallback
            if (!memberName) {
              memberName = member.userid || "Unknown";
            }
          }

          // Format member name with Slack mention
          let formattedMemberName = memberName;
          if (member.userid && member.userid.indexOf("External") == -1) {
            formattedMemberName = `${memberName} (<@${member.userid}>)`;
          } else {
            // If external or no userid, just use the name
            formattedMemberName = memberName;
          }

          if (isDelivered) {
            membersDelivered.push(formattedMemberName);
          } else {
            membersNotDelivered.push(formattedMemberName);
          }
        });
      } else if (
        fullEventData.members &&
        typeof fullEventData.members === "string"
      ) {
        // Members are in comma-separated string format (like "name$$$date$$$via")
        const membersStr = fullEventData.members;
        if (membersStr) {
          const members = membersStr
            .split(",")
            .filter((m) => m && m.trim() !== "");
          members.forEach((memberData) => {
            // For formatted strings, we can't determine delivery status from the string
            // So we'll need to check if there's delivery info elsewhere or use a different approach
            // For now, treat all as not delivered if we can't determine
            const parts = memberData.split("$$$");
            const member = parts[0];
            membersNotDelivered.push(member);
          });
        }
      }

      // Sort members
      membersNotDelivered.sort(function (a, b) {
        return a.toLowerCase().localeCompare(b.toLowerCase());
      });
      membersDelivered.sort(function (a, b) {
        return a.toLowerCase().localeCompare(b.toLowerCase());
      });

      const defaultCounts = this.getDefaultIncidentDetailsVisibleCounts(
        incidentType,
        "viewAllIncidentDetails",
      );
      const counts = { ...defaultCounts, ...visibleCounts };

      this.appendPaginatedMemberSection(
        mainBlock,
        membersNotDelivered,
        ":red_circle: *Not Delivered:*",
        "notDelivered",
        counts,
      );

      this.appendPaginatedMemberSection(
        mainBlock,
        membersNotDelivered,
        ":large_yellow_circle: *Delivery in progress:*",
        "deliveryInProgress",
        counts,
      );

      this.appendPaginatedMemberSection(
        mainBlock,
        membersDelivered,
        ":large_green_circle: *Delivered:*",
        "delivered",
        counts,
      );

      return mainBlock;
    }

    // For Safety Check (type 1): use existing logic
    const membersNotResponded = this.parseMemberField(
      eventData[0]?.unsafeMembers,
      eventTimezone,
    );
    const membersSafe = this.parseMemberField(
      eventData[0]?.safeMembers,
      eventTimezone,
    );
    const membersUnsafe = this.parseMemberField(
      eventData[0]?.needAssisstanceMembers,
      eventTimezone,
    );

    const assistanceLabel =
      teamObj?.details?.safetyCheckButtonText?.AssistanceBtnText ||
      "Need Assistance";
    const safeLabel =
      teamObj?.details?.safetyCheckButtonText?.SafeBtnTxt || "Safe";
    const defaultCounts = this.getDefaultIncidentDetailsVisibleCounts(
      incidentType,
      "viewAllIncidentDetails",
    );
    const counts = { ...defaultCounts, ...visibleCounts };

    this.appendPaginatedMemberSection(
      mainBlock,
      membersUnsafe,
      `:red_circle: *${assistanceLabel}:*`,
      "needAssistance",
      counts,
    );

    this.appendPaginatedMemberSection(
      mainBlock,
      membersNotResponded,
      ":large_yellow_circle: *No Response Yet:*",
      "notResponded",
      counts,
    );

    this.appendPaginatedMemberSection(
      mainBlock,
      membersSafe,
      `:large_green_circle: *${safeLabel}:*`,
      "safe",
      counts,
    );

    return mainBlock;
  },
  async viewOneTimeEventDashboardByType( //VIew Dashboard
    eventData,
    channelId,
    openInModel = false,
    triggerId = null,
    actionValue = "viewIncDetails",
    eventName = "",
    teamObj = null,
    viewId,
    eventTimezone = "America/New_York",
    paginationOptions = {},
  ) {
    try {
      const {
        eventId = null,
        incidentList = null,
        visibleCounts = null,
      } = paginationOptions;
      const incidentType =
        eventData[0]?.incidentType || eventData?.incidentType || 1;
      const resolvedVisibleCounts =
        visibleCounts ||
        this.getDefaultIncidentDetailsVisibleCounts(incidentType, actionValue);

      let mainBlock = [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Incident Name: ${eventName}*`,
          },
        },
        {
          type: "divider",
        },
      ];
      if (!eventData || !eventData[0]) {
        return Promise.resolve();
      }

      if (actionValue == "viewAllIncidentDetails") {
        this.getAllMemberDashboard(
          eventData,
          mainBlock,
          eventTimezone,
          teamObj,
          resolvedVisibleCounts,
        );
      } else {
        const memberLines = this.parseMemberField(
          eventData[0]?.members,
          eventTimezone,
        );
        const categoryKey = this.getCategoryKeyForActionValue(actionValue);
        let headerText = "";

        if (actionValue === "viewNeedAssistanceIncidentDetails") {
          const assistanceLabel =
            teamObj?.details?.safetyCheckButtonText?.AssistanceBtnText ||
            "Need Assistance";
          headerText = `:red_circle: *${assistanceLabel}:*`;
        } else if (actionValue === "viewNotResponseIncidentDetails") {
          headerText = ":large_yellow_circle: *No Response Yet:*";
        } else if (actionValue === "viewSafeIncidentDetails") {
          const safeLabel =
            teamObj?.details?.safetyCheckButtonText?.SafeBtnTxt || "Safe";
          headerText = `:large_green_circle: *${safeLabel}:*`;
        } else if (actionValue === "viewNotDeliveredDetails") {
          headerText = ":red_circle: *Not Delivered:*";
        } else if (actionValue === "viewDeliveryInProgressDetails") {
          headerText = ":large_yellow_circle: *Delivery in progress:*";
        } else if (actionValue === "viewDeliveredDetails") {
          headerText = ":large_green_circle: *Delivered:*";
        } else {
          const safeLabel =
            teamObj?.details?.safetyCheckButtonText?.SafeBtnTxt || "Safe";
          headerText = `:large_green_circle: *${safeLabel}:*`;
        }

        if (categoryKey) {
          this.appendPaginatedMemberSection(
            mainBlock,
            memberLines,
            headerText,
            categoryKey,
            resolvedVisibleCounts,
          );
        } else {
          this.appendChunkedMemberBlocks(
            mainBlock,
            memberLines,
            headerText,
            memberLines.length,
          );
        }
      }

      let dashboardMsgResponse = null;
      if (openInModel && viewId) {
        const msgAttachment = {
          type: "modal",
          callback_id: "viewIncidentDashboard",
          title: {
            type: "plain_text",
            text: "Incident details",
            emoji: true,
          },
          close: {
            type: "plain_text",
            text: "Close",
            emoji: true,
          },
          private_metadata: this.buildIncidentDetailsPrivateMetadata({
            eventId,
            incidentList,
            actionValue,
            eventName,
            eventTimezone,
            visibleCounts: resolvedVisibleCounts,
            incidentType,
          }),
          blocks: mainBlock,
        };
        await this.updateModalForm(msgAttachment, viewId, teamObj);
      }
      return Promise.resolve(dashboardMsgResponse);
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async viewOneTimeEventDashboard( //VIew Dashboard
    eventData,
    channelId,
    bot_access_token = null,
    dashboardMetadata = null,
    runAt = null,
    sendToChannelsAndUJsers = true,
    openInModel = false,
    triggerId = null,
    log = null,
    teamId = null,
    actionValue = "viewIncDetails",
    teamObj = null,
  ) {
    try {
      var result = await this.getIncidentResult(
        eventData,
        bot_access_token,
        runAt,
        null,
        teamId,
        teamObj,
      );
      console.log("step 12:" + new Date());
      // Get incident type from result
      const incidentType = result.incidentType || 1;

      let mainBlock = [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Incident Name: ${result.eventname}*`,
          },
        },
        {
          type: "divider",
        },
      ];

      let safeBlock = [];
      let unSafeBlock = [];
      let notRespondedBlock = [];
      // For Safety Alert (type 2): delivery status blocks
      let notDeliveredBlock = [];
      let deliveryInProgressBlock = []; // Separate block for Delivery in progress
      let deliveredBlock = [];
      let unSafeArray = [];
      let unSafeString = "";
      result.membersUnsafe
        .sort(function (a, b) {
          return a.toLowerCase().localeCompare(b.toLowerCase());
        })
        .forEach((member, index) => {
          if (index === 0) {
            unSafeString = member;
          } else {
            unSafeString = unSafeString + "\n" + member;
          }
          if (unSafeString.length > 2900) {
            unSafeArray.push(unSafeString);
            unSafeString = "";
          } else if (index === result.membersUnsafe.length - 1) {
            unSafeArray.push(unSafeString);
            unSafeString = "";
          }
        });

      let SafeArray = [];
      let SafeString = "";
      result.membersSafe
        .sort(function (a, b) {
          return a.toLowerCase().localeCompare(b.toLowerCase());
        })
        .forEach((member, index) => {
          if (index === 0) {
            SafeString = member;
          } else {
            SafeString = SafeString + "\n" + member;
          }
          if (SafeString.length > 2900) {
            SafeArray.push(SafeString);
            SafeString = "";
          } else if (index === result.membersSafe.length - 1) {
            SafeArray.push(SafeString);
            SafeString = "";
          }
        });

      let notRespondedArray = [];
      let notRespondedString = "";
      result.membersNotResponded
        .sort(function (a, b) {
          return a.toLowerCase().localeCompare(b.toLowerCase());
        })
        .forEach((member, index) => {
          if (index === 0) {
            notRespondedString = member;
          } else {
            notRespondedString = notRespondedString + "\n" + member;
          }
          if (notRespondedString.length > 2900) {
            notRespondedArray.push(notRespondedString);
            notRespondedString = "";
          } else if (index === result.membersNotResponded.length - 1) {
            notRespondedArray.push(notRespondedString);
            unSafeString = "";
          }
        });
      console.log("step 13:" + new Date());
      // For Safety Check (type 1): show response status blocks
      if (incidentType === 1 || incidentType == 1) {
        if (
          actionValue === "viewNeedAssistanceIncidentDetails" ||
          actionValue === "viewIncDetails"
        ) {
          if (!unSafeArray.length) {
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `:red_circle: *${
                  teamObj.details.safetyCheckButtonText.AssistanceBtnText
                    ? teamObj.details.safetyCheckButtonText.AssistanceBtnText
                    : "Need Assistance"
                }:* ${result.membersUnsafe.length} \n\n`,
              },
            });

            unSafeBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*${
                  teamObj.details.safetyCheckButtonText.AssistanceBtnText
                    ? teamObj.details.safetyCheckButtonText.AssistanceBtnText
                    : "Need Assistance"
                }:* ${result.membersUnsafe.length} \n\n `,
              },
            });
          } else {
            unSafeArray.forEach((data, index) => {
              if (data.length) {
                if (index === 0) {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `:red_circle: *${
                        teamObj.details.safetyCheckButtonText.AssistanceBtnText
                          ? teamObj.details.safetyCheckButtonText
                              .AssistanceBtnText
                          : "Need Assistance"
                      }:* ${result.membersUnsafe.length} \n\n ${data}`,
                    },
                  });

                  unSafeBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `*${
                        teamObj.details.safetyCheckButtonText.AssistanceBtnText
                          ? teamObj.details.safetyCheckButtonText
                              .AssistanceBtnText
                          : "Need Assistance"
                      }:* ${data}`,
                    },
                  });
                } else {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });

                  unSafeBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                }
              }
            });
          }
        }
        if (
          actionValue === "viewNotResponseIncidentDetails" ||
          actionValue === "viewIncDetails"
        ) {
          if (!notRespondedArray.length) {
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `:red_circle: *No Response Yet:* ${result.membersNotResponded.length} \n\n `,
              },
            });

            notRespondedBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*No Response Yet:* ${result.membersNotResponded.length} \n\n `,
              },
            });
          } else {
            notRespondedArray.forEach((data, index) => {
              if (data.length) {
                if (index === 0) {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `:large_yellow_circle: *No Response Yet:* ${result.membersNotResponded.length} \n\n ${data}`,
                    },
                  });

                  notRespondedBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `*No Response Yet:* ${data}`,
                    },
                  });
                } else {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });

                  notRespondedBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                }
              }
            });
          }
        }
        if (
          actionValue === "viewSafeIncidentDetails" ||
          actionValue === "viewIncDetails"
        ) {
          if (!SafeArray.length) {
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `:large_green_circle: *${
                  teamObj.details.safetyCheckButtonText.SafeBtnTxt
                    ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                    : "I am safe"
                }:* ${result.membersSafe.length} \n\n`,
              },
            });

            safeBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*${
                  teamObj.details.safetyCheckButtonText.SafeBtnTxt
                    ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                    : "I am safe"
                }:* ${result.membersSafe.length} \n\n `,
              },
            });
          } else {
            SafeArray.forEach((data, index) => {
              if (data.length) {
                if (index === 0) {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `:large_green_circle: *${
                        teamObj.details.safetyCheckButtonText.SafeBtnTxt
                          ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                          : "I am safe"
                      }:* ${result.membersSafe.length} \n\n ${data}`,
                    },
                  });

                  safeBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `*${
                        teamObj.details.safetyCheckButtonText.SafeBtnTxt
                          ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                          : "I am safe"
                      }:* ${data}`,
                    },
                  });
                } else {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });

                  safeBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                }
              }
            });
          }
        }
      } // End of Safety Check (type 1) blocks

      // For types 2, 3, 4, 5: show delivery status instead of response status
      if (
        (incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5
      ) {
        // Process Not Delivered / Delivery in progress (same list)
        let notDeliveredArray = [];
        let notDeliveredString = "";
        result.membersNotDelivered
          .sort(function (a, b) {
            return a.toLowerCase().localeCompare(b.toLowerCase());
          })
          .forEach((member, index) => {
            if (index === 0) {
              notDeliveredString = member;
            } else {
              notDeliveredString = notDeliveredString + "\n" + member;
            }
            if (notDeliveredString.length > 2900) {
              notDeliveredArray.push(notDeliveredString);
              notDeliveredString = "";
            } else if (index === result.membersNotDelivered.length - 1) {
              notDeliveredArray.push(notDeliveredString);
              notDeliveredString = "";
            }
          });

        // Process Delivered
        let deliveredArray = [];
        let deliveredString = "";
        result.membersDelivered
          .sort(function (a, b) {
            return a.toLowerCase().localeCompare(b.toLowerCase());
          })
          .forEach((member, index) => {
            if (index === 0) {
              deliveredString = member;
            } else {
              deliveredString = deliveredString + "\n" + member;
            }
            if (deliveredString.length > 2900) {
              deliveredArray.push(deliveredString);
              deliveredString = "";
            } else if (index === result.membersDelivered.length - 1) {
              deliveredArray.push(deliveredString);
              deliveredString = "";
            }
          });

        // Add Not Delivered section
        if (
          actionValue === "viewIncDetails" ||
          actionValue === "viewNotDeliveredDetails"
        ) {
          if (!notDeliveredArray.length) {
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `:red_circle: *Not Delivered:* ${result.membersNotDelivered.length} \n\n `,
              },
            });
            notDeliveredBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*Not Delivered:* ${result.membersNotDelivered.length} \n\n `,
              },
            });
          } else {
            notDeliveredArray.forEach((data, index) => {
              if (data.length) {
                if (index === 0) {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `:red_circle: *Not Delivered:* ${result.membersNotDelivered.length} \n\n ${data}`,
                    },
                  });
                  notDeliveredBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `*Not Delivered:* ${data}`,
                    },
                  });
                } else {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                  notDeliveredBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                }
              }
            });
          }
        }

        // Add Delivery in progress section (same data as Not Delivered, but with different label)
        // Only show if actionValue is specifically for delivery in progress, or if showing full details
        // But don't duplicate the user list - just show the header with count
        if (
          actionValue === "viewIncDetails" ||
          actionValue === "viewDeliveryInProgressDetails"
        ) {
          // For viewIncDetails, show header only (users already shown in Not Delivered)
          // For viewDeliveryInProgressDetails, show full list
          if (actionValue === "viewIncDetails") {
            // Just show the header with count, users already shown in Not Delivered section
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `:large_yellow_circle: *Delivery in progress:* ${result.membersNotDelivered.length} \n\n `,
              },
            });
            deliveryInProgressBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*Delivery in progress:* ${result.membersNotDelivered.length} \n\n `,
              },
            });
          } else if (actionValue === "viewDeliveryInProgressDetails") {
            // Show full list for delivery in progress view
            if (!notDeliveredArray.length) {
              mainBlock.push({
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `:large_yellow_circle: *Delivery in progress:* ${result.membersNotDelivered.length} \n\n `,
                },
              });
              deliveryInProgressBlock.push({
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `*Delivery in progress:* ${result.membersNotDelivered.length} \n\n `,
                },
              });
            } else {
              notDeliveredArray.forEach((data, index) => {
                if (data.length) {
                  if (index === 0) {
                    mainBlock.push({
                      type: "section",
                      text: {
                        type: "mrkdwn",
                        text: `:large_yellow_circle: *Delivery in progress:* ${result.membersNotDelivered.length} \n\n ${data}`,
                      },
                    });
                    deliveryInProgressBlock.push({
                      type: "section",
                      text: {
                        type: "mrkdwn",
                        text: `*Delivery in progress:* ${data}`,
                      },
                    });
                  } else {
                    mainBlock.push({
                      type: "section",
                      text: {
                        type: "mrkdwn",
                        text: `${data}`,
                      },
                    });
                    deliveryInProgressBlock.push({
                      type: "section",
                      text: {
                        type: "mrkdwn",
                        text: `${data}`,
                      },
                    });
                  }
                }
              });
            }
          }
        }

        // Add Delivered section
        if (
          actionValue === "viewIncDetails" ||
          actionValue === "viewDeliveredDetails"
        ) {
          if (!deliveredArray.length) {
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `:large_green_circle: *Delivered:* ${result.membersDelivered.length} \n\n`,
              },
            });
            deliveredBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*Delivered:* ${result.membersDelivered.length} \n\n `,
              },
            });
          } else {
            deliveredArray.forEach((data, index) => {
              if (data.length) {
                if (index === 0) {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `:large_green_circle: *Delivered:* ${result.membersDelivered.length} \n\n ${data}`,
                    },
                  });
                  deliveredBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `*Delivered:* ${data}`,
                    },
                  });
                } else {
                  mainBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                  deliveredBlock.push({
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `${data}`,
                    },
                  });
                }
              }
            });
          }
        }
      }

      mainBlock.push();
      let membersUnsafeStr = result.membersUnsafe.sort();
      let membersNotRespondedStr = result.membersNotResponded.sort();

      // send result for event dashboard
      let msgtext = "";
      let msgAttachment = [];
      let dashboardMsgResponse = null;

      // Check if there are any members based on incident type
      let hasMembers = false;
      if (
        (incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5
      ) {
        hasMembers =
          result.membersNotDelivered.length > 0 ||
          result.membersDelivered.length > 0;
      } else {
        hasMembers =
          result.membersSafe.length > 0 ||
          result.membersUnsafe.length > 0 ||
          result.membersNotResponded.length > 0;
      }

      if (!hasMembers) {
        msgtext = `:wave: Hello! You do not have any incident running at the moment!!!`;
        dashboardMsgResponse = await this.postMsgToChannel(
          channelId,
          msgtext,
          null,
          teamObj,
        );
      } else {
        if (openInModel && triggerId != null) {
          msgAttachment = {
            type: "modal",
            callback_id: "viewIncidentDashboard",
            title: {
              type: "plain_text",
              text: "Incident details",
              emoji: true,
            },
            close: {
              type: "plain_text",
              text: "Close",
              emoji: true,
            },
            blocks: mainBlock,
          };
        } else {
          msgtext = `:wave: *Incident Name: ${result.eventname}*`;
          // For types 2, 3, 4, 5: show delivery status blocks
          if (
            (incidentType >= 2 && incidentType <= 5) ||
            incidentType == 2 ||
            incidentType == 3 ||
            incidentType == 4 ||
            incidentType == 5
          ) {
            msgAttachment = [
              {
                color: "#ff0000",
                blocks: notDeliveredBlock,
              },
              {
                color: "#ffa500",
                blocks: deliveryInProgressBlock, // Separate block for Delivery in progress
              },
              {
                color: "#7CD197",
                blocks: deliveredBlock,
              },
            ];
          } else {
            // For Safety Check (type 1): show response status blocks
            msgAttachment = [
              {
                color: "#ff0000",
                blocks: unSafeBlock,
              },
              {
                color: "#ffa500",
                blocks: notRespondedBlock,
              },
              {
                color: "#7CD197",
                blocks: safeBlock,
              },
            ];
          }
        }

        if (openInModel && triggerId != null) {
          this.sendModalForm(triggerId, msgAttachment, null, teamObj);
        }
        // update the dashboard based on metadata timstamp
        else if (
          dashboardMetadata &&
          dashboardMetadata.msgTimeStamp != null &&
          dashboardMetadata.msgTimeStamp != ""
        ) {
          await this.sendDashboard(
            dashboardMetadata.msgTimeStamp,
            eventData.channelId,
            msgtext,
            msgAttachment,
            teamObj,
          );
        } else {
          dashboardMsgResponse = await this.sendDashboard(
            null,
            channelId,
            msgtext,
            msgAttachment,
            teamObj,
          );
        }

        if (sendToChannelsAndUJsers) {
          //Send dashboard to selected channels
          while (typeof eventData.selectedChannelsIncResponse == "string") {
            eventData.selectedChannelsIncResponse = JSON.parse(
              eventData.selectedChannelsIncResponse,
            );
          }
          if (
            eventData.selectedChannelsIncResponse != null &&
            eventData.selectedChannelsIncResponse.length
          ) {
            await this.sendDashboardToSelectedChanel(
              eventData.selectedChannelsIncResponse,
              msgtext,
              msgAttachment,
              runAt,
              eventData.id,
              teamObj,
            );
            slackapi.updateChannelDashboardMetadata(
              eventData.selectedChannelsIncResponse,
              eventData.id,
            );
          }
          while (typeof eventData.selectedUsersIncResponse == "string") {
            eventData.selectedUsersIncResponse = JSON.parse(
              eventData.selectedUsersIncResponse,
            );
          }
          //Send dashboard to selected users
          if (
            eventData.selectedUsersIncResponse != null &&
            eventData.selectedUsersIncResponse.length
          ) {
            await this.sendDashboardToSelectedUsers(
              eventData.selectedUsersIncResponse,
              msgtext,
              msgAttachment,
              runAt,
              eventData.id,
              teamObj,
            );
            slackapi.updateUserDashboardMetadata(
              eventData.selectedUsersIncResponse,
              eventData.id,
            );
          }
        }
      }
      console.log("step 14:" + new Date());
      return Promise.resolve(dashboardMsgResponse);
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  getLogObj() {
    const Log = function () {
      this.message = "";
      this.logMessage = function (message) {
        this.message += `<tr><td>${message}</td><td>${new Date()}</td></tr>`;
      };
      this.getLogMessage = function () {
        return `<table>
        ${this.message}
        </table>`;
      };
    };
    return new Log();
  },
  async sendDashboardToSelectedChanel( //send dashboard to channel  on creating incident
    channelList,
    msgtext,
    msgAttachment,
    runAt,
    incId,
    teamObj,
  ) {
    while (typeof channelList == "string") {
      channelList = JSON.parse(channelList);
    }
    if (channelList != null && channelList.length > 0) {
      await Promise.all(
        channelList.map(async (c) => {
          try {
            let msgTimeStamp = null;
            if (runAt != null && runAt != "") {
              if (c.dashboardMetadata != null && c.dashboardMetadata != "") {
                if (!Array.isArray(c.dashboardMetadata)) {
                  c.dashboardMetadata = [];
                } else if (c.dashboardMetadata.length > 0) {
                  c.dashboardMetadata.map((cRecurr) => {
                    if (cRecurr.runAt === (runAt == null ? "" : runAt)) {
                      msgTimeStamp = cRecurr.msgTimeStamp;
                      return false;
                    }
                  });
                }
              }
            } else if (
              c.dashboardMetadata != null &&
              c.dashboardMetadata.filter(
                (u) => u.runAt == (runAt == null ? "" : runAt),
              ).length &&
              c.dashboardMetadata.filter(
                (u) => u.runAt == (runAt == null ? "" : runAt),
              )[0].msgTimeStamp != null &&
              c.dashboardMetadata.filter(
                (u) => u.runAt == (runAt == null ? "" : runAt),
              )[0].msgTimeStamp.length > 0
            ) {
              msgTimeStamp = c.dashboardMetadata.filter(
                (u) => u.runAt == (runAt == null ? "" : runAt),
              )[0].msgTimeStamp;
            }
            if (msgTimeStamp != null && msgTimeStamp != "") {
              await this.sendDashboard(
                msgTimeStamp,
                c.channelId,
                msgtext,
                msgAttachment,
                teamObj,
              );
            } else {
              const dashboardMsgResponse = await this.sendDashboard(
                null,
                c.channelId,
                msgtext,
                msgAttachment,
                teamObj,
              );
              if (
                dashboardMsgResponse != null &&
                (msgTimeStamp == null || msgTimeStamp == "") &&
                dashboardMsgResponse != ""
              ) {
                if (runAt != null && runAt != "") {
                  const channelDshBoardObj = {
                    runAt: runAt,
                    msgTimeStamp: dashboardMsgResponse.ts,
                  };
                  c.dashboardMetadata.push(channelDshBoardObj);
                } else {
                  c.dashboardMetadata.filter(
                    (u) => u.runAt == (runAt == null ? "" : runAt),
                  )[0].msgTimeStamp = dashboardMsgResponse.ts;
                }
              }
            }
          } catch (err) {
            errorNotifyMailServer.sendEmail(
              err,
              this.workspace_name,
              this.userId,
            );
          }
        }),
      );
      // await slackapi.updateChannelDashboardMetadata(channelList,incId);
    }
  },
  async sendDashboardToSelectedUsers(
    userList,
    msgtext,
    msgAttachment,
    runAt,
    incId,
    teamObj,
  ) {
    // send dashboard to user on creating incident
    if (userList != null && userList.length > 0) {
      await Promise.all(
        userList.map(async (u) => {
          try {
            let msgTimeStamp = null;
            if (runAt != null && runAt != "") {
              if (u.dashboardMetadata != null && u.dashboardMetadata != "") {
                if (!Array.isArray(u.dashboardMetadata)) {
                  u.dashboardMetadata = [];
                } else if (u.dashboardMetadata.length > 0) {
                  u.dashboardMetadata.map((uRecurr) => {
                    if (uRecurr.runAt === runAt) {
                      msgTimeStamp = uRecurr.msgTimeStamp;
                      return false;
                    }
                  });
                }
              }
            } else if (
              u.dashboardMetadata != null &&
              u.dashboardMetadata.filter(
                (c) => c.runAt == (runAt == null ? "" : runAt),
              ).length &&
              u.dashboardMetadata.filter(
                (c) => c.runAt == (runAt == null ? "" : runAt),
              )[0].msgTimeStamp != null &&
              u.dashboardMetadata.filter(
                (c) => c.runAt == (runAt == null ? "" : runAt),
              )[0].msgTimeStamp.length > 0
            ) {
              msgTimeStamp = u.dashboardMetadata.filter(
                (c) => c.runAt == (runAt == null ? "" : runAt),
              )[0].msgTimeStamp;
            }

            const conversationResp = await this.openUserConversations(
              u.userId,
              teamObj,
            );
            if (conversationResp != null) {
              const usrChannelId = conversationResp.channel.id;
              if (msgTimeStamp != null && msgTimeStamp != "") {
                await this.sendDashboard(
                  msgTimeStamp,
                  usrChannelId,
                  msgtext,
                  msgAttachment,
                  teamObj,
                );
              } else {
                const dashboardMsgResponse = await this.sendDashboard(
                  null,
                  usrChannelId,
                  msgtext,
                  msgAttachment,
                  teamObj,
                );
                if (
                  dashboardMsgResponse != null &&
                  (msgTimeStamp == null || msgTimeStamp == "") &&
                  dashboardMsgResponse != ""
                ) {
                  if (runAt != null && runAt != "") {
                    const channelDshBoardObj = {
                      runAt: runAt,
                      msgTimeStamp: dashboardMsgResponse.ts,
                    };
                    u.dashboardMetadata.push(channelDshBoardObj);
                  } else {
                    u.dashboardMetadata.filter(
                      (c) => c.runAt == (runAt == null ? "" : runAt),
                    )[0].msgTimeStamp = dashboardMsgResponse.ts;
                  }
                }
              }
            }
          } catch (err) {
            errorNotifyMailServer.sendEmail(
              err,
              this.workspace_name,
              this.userId,
            );
          }
        }),
      );
      //await slackapi.updateUserDashboardMetadata(userList,incId);
    }
  },
  async sendDashboard(
    msgTimeStamp,
    channelId,
    msgtext,
    msgAttachment,
    teamObj,
  ) {
    //send dashboard to channel
    let dashboardMsgResponse = null;
    try {
      if (msgTimeStamp != null) {
        await teamObj?.details?.web.chat.update({
          channel: channelId,
          ts: msgTimeStamp,
          text: msgtext,
          attachments: msgAttachment,
        });
      } else {
        dashboardMsgResponse = await this.postMsgToChannel(
          channelId,
          msgtext,
          msgAttachment,
          teamObj,
        );
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
    return dashboardMsgResponse;
  },
  async viewReccurEventDashboard(
    eventData,
    channelId,
    reportType,
    respond,
    teamObj,
  ) {
    //seems like not in use since no button to create recurring event on  UI
    try {
      if (
        reportType === "checkin-report" ||
        reportType === "checkout-report" ||
        reportType === "full-report"
      ) {
        // create checkin-report/checkout-report attachment
        let { reportAttachment, reportMsg } = await this.createReportAttachment(
          eventData,
          reportType,
        );

        if (respond && typeof respond === "function") {
          // this gets triggred when clicked on btn 'View Full report'
          respond({
            text: reportMsg,
            attachments: [reportAttachment],
            replace_original: true,
          });
        } else {
          // send checkin-report/checkout-report attachment to the requester
          await this.postMsgToChannel(
            channelId,
            reportMsg,
            [reportAttachment],
            teamObj,
          );
        }
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async getUsersFromFile(eventId, eventTitle) {
    try {
      const filePath = path.join(__dirname, "userData.json");
      console.log("File path:", { filePath });
      if (!fs.existsSync(filePath)) {
        return null;
      }

      try {
        const rawData = fs.readFileSync(filePath, "utf-8");
        const data = JSON.parse(rawData);

        const match = data.find(
          (entry) =>
            entry.eventId === eventId && entry.eventTitle === eventTitle,
        );

        return match ? match.userNames : null;
      } catch (err) {
        console.error("Error reading or parsing userData.json:", err);
        return null;
      }
    } catch (err) {
      console.error("Error reading or parsing userData.json:", err);
      return null;
    }
  },
  // Helper: append new record to file
  async appendUsersToFile(eventId, eventTitle, userNames) {
    const filePath = path.join(__dirname, "userData.json");
    let data = [];

    if (fs.existsSync(filePath)) {
      try {
        const rawData = fs.readFileSync(filePath, "utf-8");
        data = JSON.parse(rawData);
      } catch (err) {
        console.error("Error parsing existing file. Starting fresh.");
      }
    }

    data.push({
      eventId: eventId,
      eventTitle: eventTitle,
      userNames: userNames,
    });

    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf-8");
  },
  async sendConfirmationMessage( //send confirmation message on create incident with preview of safety check message
    workspaceName,
    eventTitle,
    eventId,
    preTextData,
    channelId,
    callbackid,
    guidance,
    curUser,
    selectedUser,
    selectedChannel,
    teamObj,
    files = [],
    eventData = null,
  ) {
    //guidance ="*Guidance:*\n " + guidance//(guidance ? guidance : "No details available");
    let isVisi = false;
    let originalGuidance = guidance; // Store original guidance before formatting
    if (guidance != null) {
      isVisi = true;
      // Only add "*Guidance:*\n" prefix for Safety Check (1), not for Safety Alert (2)
      // We'll handle Safety Alert formatting later in the function
      const incidentType = eventData?.incidentType || 1;
      if (incidentType === 1) {
        guidance = "*Guidance:*\n " + guidance;
      }
    }
    var userslist = await Promise.all(
      selectedUser.map(async (userId) => {
        let userRealName = "";
        if (teamObj?.details?.teamMembers?.teamMembers) {
          let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
            (user) => user.userId == userId,
          );
          if (usrData.length == 0) {
            const result = await teamObj?.details?.web.users.info({
              user: userId,
            });
            userRealName = result.user.real_name;
          } else userRealName = usrData[0].userName;
        }
        if (!userRealName) {
          const result = await teamObj?.details?.web.users.info({
            user: userId,
          });
          userRealName = result.user.real_name;
        }
        return {
          userid: userId,
          username: userRealName,
        };
      }),
    );
    let userRealName = "";
    if (teamObj?.details?.teamMembers?.teamMembers) {
      let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
        (user) => user.userId == curUser.id,
      );
      if (usrData.length == 0) {
        const result = await teamObj?.details?.web.users.info({
          user: curUser.id,
        });
        userRealName = result.user.real_name;
      } else userRealName = usrData[0].userName;
    }
    if (!userRealName)
      userRealName = await this.getUserInformation(
        teamObj?.details?.companyDetails?.bot_access_token,
        curUser.id,
      );
    // Get incident type from eventData (1 = Safety Check, 2 = Safety Alert)
    // Handle both string and number formats
    let incidentType = eventData?.incidentType;
    if (incidentType === undefined || incidentType === null) {
      incidentType = 1; // default
    } else {
      // Convert to number if it's a string
      incidentType = parseInt(incidentType) || 1;
    }
    // console.log(
    //   "sendConfirmationMessage - incidentType:",
    //   incidentType,
    //   "eventData.incidentType:",
    //   eventData?.incidentType,
    //   "typeof:",
    //   typeof eventData?.incidentType
    // );

    let myData = ` ${userRealName}(<@${curUser.id}>)`;
    var msg = "";

    // Use both strict and loose equality to handle string vs number
    // For types 2, 3, 4, 5: Simple message without "Mark yourself as safe..." part
    if (
      (incidentType >= 2 && incidentType <= 5) ||
      incidentType == 2 ||
      incidentType == 3 ||
      incidentType == 4 ||
      incidentType == 5
    ) {
      // Get the appropriate type name for the message
      let typeName = "Safety Alert";
      if (incidentType === 3) {
        typeName = "Important Bulletin";
      } else if (incidentType === 4) {
        typeName = "Travel Advisory";
      } else if (incidentType === 5) {
        typeName = "Stakeholder Notice";
      }

      // For types 2, 3, 4, 5: Simple message without "on behalf of" - only show the sender
      msg = `This is a ${typeName} from ${myData}. \n *${typeName}*: *${eventTitle}*`;
      // Note: "on behalf of" is only for Safety Check (type 1), not for other types
    } else {
      // For Safety Check (1): Original message with "Mark yourself as safe..." part
      msg =
        teamObj?.details?.messagesData?.safetyCheckMessage != null &&
        teamObj?.details?.messagesData?.safetyCheckMessage != ""
          ? teamObj?.details?.messagesData?.safetyCheckMessage
          : this.safetyCheckMessage;
      msg = msg
        .replace("<admin_name>", myData)
        .replace("<incident_name>", `*${eventTitle}*`)
        .replace("<workspace_name>", `*${workspaceName}*`);
      if (selectedUser.length <= 1 && selectedChannel.length < 1) {
        msg = msg.replace("on behalf of <response_to_user_and_channel>", "");
      } else {
        var strUser = "";
        for (var i = 0; i < userslist.length; i++) {
          if (userslist[i].username != userRealName) {
            if (i != 0) {
              strUser = strUser.length ? strUser + "," : strUser;
            }
            strUser =
              strUser +
              " " +
              userslist[i].username +
              `(<@${userslist[i].userid}>)`;
          }
        }
        for (var i = 0; i < selectedChannel.length; i++) {
          if (userslist.length != 0 && selectedChannel.length - 1 != i)
            strUser = strUser + ",";
          if (selectedChannel.length - 1 == i && userslist.length != 1)
            strUser = strUser + " and ";
          strUser = strUser + `<#${selectedChannel[i]}>`;
        }
        myData = `${userRealName}(<@${curUser.id}>) on behalf of ${strUser}`;
        msg = msg.replace("<response_to_user_and_channel>", `${strUser}`);
      }
    }
    // msg += + `<${files[0].url_private}|Click here to view the file>`;
    // const slackToken = teamObj.details.companyDetails.access_token;
    // const slackClient = new WebClient(slackToken);
    // slackClient.files.upload({
    //   file: fs.createReadStream(files[0])
    // })
    // if (files && files.length) {
    //   files.forEach(async (file) => {
    //     var result = await teamObj?.details?.web.files.upload({
    //       file: fs.createReadStream(file),
    //     })
    //     msg += `<${file}>`;
    //   });
    // }
    // Preview only image files that have a URL. Files saved earlier (e.g. a template's attachments) come
    // from the DB with file_url but no url_private; an image block without a URL, or for a non-image
    // file (PDF...), makes Slack reject the whole message ("invalid_attachments") and the incident is
    // never sent. Skipped files are still delivered to users as before.
    const imageBlocks = [];
    const shownFiles = [];
    const imageTypes = ["png", "jpg", "jpeg", "gif", "webp"];
    for (let i = 0; i < (files || []).length; i++) {
      let file = files[i];
      const url = file?.url_private || file?.file_url;
      const isImage =
        String(file?.mimetype || "").toLowerCase().startsWith("image/") ||
        imageTypes.includes(String(file?.filetype || "").toLowerCase());
      if (!url || !isImage) continue;
      shownFiles.push(file);
      imageBlocks.push({
        type: "image",
        image_url: url,
        alt_text: file.name || "attachment",
        title: {
          type: "plain_text",
          text: " ",
        },
      });
    }

    var messageAttachment2 = [
      {
        pretext: msg,
        callback_id: `${callbackid}:${eventId}`,
        fallback: `${eventTitle}`,
        // Only add buttons for Safety Check (1), not for Safety Alert (2)
        // Use both strict and loose equality to handle string "1" vs number 1
        ...(incidentType === 1 || incidentType == 1
          ? {
              actions: [
                {
                  name: "DoNothing",
                  text: `${
                    teamObj.details.safetyCheckButtonText.SafeBtnTxt
                      ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                      : "I am safe"
                  }`,
                  type: "button",
                  value: "DoNothing",
                  style: "primary",
                },
                {
                  name: "cancelAnnouncement",
                  text: `${
                    teamObj.details.safetyCheckButtonText.AssistanceBtnText
                      ? teamObj.details.safetyCheckButtonText.AssistanceBtnText
                      : "I need assistance"
                  }`,
                  type: "button",
                  value: "DoNothing",
                  style: "danger",
                },
              ],
            }
          : {}),
      },
    ];

    if (imageBlocks.length > 0) {
      messageAttachment2.push({
        blocks: imageBlocks,
        fallback: `${shownFiles[0]?.name || "attachment"}`,
      });
    }
    // For Safety Alert (2), show guidance prominently. For Safety Check (1), guidance is shown but buttons are the main focus
    // Use both strict and loose equality to handle string vs number
    // For types 2, 3, 4, 5: guidance is more prominent - use original guidance without the prefix
    if (
      ((incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5) &&
      originalGuidance
    ) {
      messageAttachment2.push({
        pretext: `*Guidance:*\n${originalGuidance}`,
      });
    } else if (guidance) {
      // For Safety Check, guidance is shown but buttons are the main interaction
      messageAttachment2.push({
        pretext: guidance,
      });
    }

    // Add custom fields to preview message based on incident type
    // Helper function to get custom text with fallback for both uppercase and lowercase
    const getCustomText1 = (eventData) => {
      return eventData?.Custom_textBox_1 || eventData?.custom_textBox_1 || "";
    };
    const getCustomText2 = (eventData) => {
      return eventData?.Custom_textBox_2 || eventData?.custom_textBox_2 || "";
    };

    // Type 3: Important Bulletin - Additional Information
    const customText1_type3 = getCustomText1(eventData);
    if (incidentType === 3 && customText1_type3) {
      messageAttachment2.push({
        pretext: `*Additional Information:*\n${customText1_type3}`,
      });
    }

    // Type 4: Travel Advisory - Travel Update and Contact Information
    if (incidentType === 4) {
      const customText1_type4 = getCustomText1(eventData);
      const customText2_type4 = getCustomText2(eventData);
      if (customText1_type4) {
        messageAttachment2.push({
          pretext: `*Travel Update:*\n${customText1_type4}`,
        });
      }
      if (customText2_type4) {
        messageAttachment2.push({
          pretext: `*Contact Information:*\n${customText2_type4}`,
        });
      }
    }

    // Type 5: Stakeholder Notice - Situation and Additional Information
    if (incidentType === 5) {
      const customText1_type5 = getCustomText1(eventData);
      const customText2_type5 = getCustomText2(eventData);
      if (customText1_type5) {
        messageAttachment2.push({
          pretext: `*Situation:*\n${customText1_type5}`,
        });
      }
      if (customText2_type5) {
        messageAttachment2.push({
          pretext: `*Additional Information:*\n${customText2_type5}`,
        });
      }
    }
    let users = await this.getUsers(teamObj, eventData);
    // Add the "View Recipients" button section
    if (
      (users && users.length > 0) ||
      eventData.filterByCountry ||
      eventData.filterByCity
    ) {
      messageAttachment2.push({
        pretext: "`This message will be sent to " + users.length + " user(s)`",
        callback_id: `${callbackid}:${eventId}`,
        fallback: `${eventTitle}`,
        actions: [
          {
            name: "ShowUserList",
            text: `View Recipients`,
            type: "button",
            value: "ShowUserList",
            style: "ShowUserList",
          },
          {
            name: "ShowUserBreakdown",
            text: `:information_source: `,
            type: "button",
            value: `ShowUserBreakdown:${eventId}`,
            style: "default",
          },
        ],
      });

      try {
        // we are doing this step here to get the user names so that when user clicks on
        // "View Recipients" button, we can show the names of the users quickly instead of
        // waiting for the API call to get the user names
        slackapi.getTeamMemberNames(users).then((userNames) => {
          // Append the user names to the json file that we created to store the
          // event name and its corresponding user namess
          this.appendUsersToFile(eventId, eventTitle, userNames);
        });
      } catch (err) {}
    }
    messageAttachment2.push({
      pretext: preTextData,
      callback_id: `${callbackid}:${eventId}`,
      fallback: `${eventTitle}`,
      actions: [
        {
          name: "sendToAdmin",
          text: "Yes",
          type: "button",
          value: `sendToAdmin_${myData}`,
          style: "primary",
        },
        {
          name: "cancelAnnouncement",
          text: "No",
          type: "button",
          value: "cancel",
          style: "danger",
        },
        {
          name: "saveAsDraft",
          text: "Save As Draft",
          type: "button",
          value: "saveAsDraft",
        },
      ],
    });

    // let newAttachment = [];
    // if (files && files.length) {
    //   let firstBlock = messageAttachment2.splice(0, 1);
    //   let remainingBlocks = messageAttachment2.splice(1);
    //   newAttachment = [firstBlock[0]];
    //   files.forEach(file => {
    //     newAttachment.push({
    //       "blocks": [
    //         {
    //           "type": "section",
    //           "text": {
    //             "type": "mrkdwn",
    //             "text": ""
    //           },
    //           "accessory": {
    //             "type": "image",
    //             "image_url": file,
    //             "alt_text": "file"
    //           }
    //         }
    //       ]
    //     })
    //   });
    //   remainingBlocks.forEach(block => {
    //     newAttachment.push(block);
    //   });
    // }
    this.postMsgToChannel(
      channelId,
      `Here is the preview of the message I will be sending out:\n `,
      messageAttachment2,
      teamObj,
    );
  },

  async getUsers(teamObj, eventData, dataNotStringified = false) {
    let logText = "";
    const { allowGuestUsers, filterMembersByChannnel, eventMembers, members } =
      eventData;

    let selectedChannelMembers = [];
    let selectedMembers = [];
    let eventAllMembers = [];
    let isSentToAll = true;
    // if channels are selected
    //   if (selectedChannels && selectedChannels.length > 0) {
    // add all member from selected channels and remove out duplicate members
    if (
      filterMembersByChannnel &&
      filterMembersByChannnel.length > 0 &&
      filterMembersByChannnel !== "[]"
    ) {
      logText +=
        "filterMembersByChannel present - " + filterMembersByChannnel + " \n";
      isSentToAll = false;
      let tempChannelFilter = dataNotStringified
        ? filterMembersByChannnel
        : JSON.parse(filterMembersByChannnel);
      const mergedRes = await this.fetchMergedChannelMembers(
        teamObj.teamId,
        tempChannelFilter,
        teamObj?.details?.companyDetails?.bot_access_token
      );
      var allchanneluser = mergedRes.mergedUsers;
      console.log({ allchanneluser });
      try {
        logText += `channel member debugCounts: ${JSON.stringify(mergedRes.debugCounts)}. \n`;
      } catch (e) {}

      if (allchanneluser != null && allchanneluser.length > 0) {
        logText +=
          "members got from allchanneluser: " + allchanneluser.length + " \n";
        for (let r = 0; r < allchanneluser.length; r++) {
          const memberId = allchanneluser[r].user_id;
          if (
            teamObj?.details?.teamMembers.teamMembers.filter(
              (user) => user.userId == memberId,
            )?.length
          ) {
            selectedChannelMembers.push(memberId);
          }
        }
        logText +=
          "selectedChannelMembers: " + selectedChannelMembers.length + " \n";
      }
      //selectedChannelMembers = [...new Set(selectedChannelMembers)];
      eventAllMembers = [...eventAllMembers, ...selectedChannelMembers];
    }
    logText +=
      "eventAllMembers after getting channel members: " +
      eventAllMembers.length +
      " \n";
    if (eventMembers && eventMembers.length > 0 && eventMembers !== "[]") {
      logText += "filterMembersByChannel present \n";
      isSentToAll = false;
      selectedMembers = dataNotStringified
        ? eventMembers
        : JSON.parse(eventMembers);
      eventAllMembers = [...eventAllMembers, ...selectedMembers];
      logText +=
        "eventAllMembers after adding eventMembers" +
        eventAllMembers.length +
        " \n";
    }
    let workspaceAllUsers = [];
    if (isSentToAll) {
      logText += "isSentToAll = true \n";
      let objUserData = teamObj?.details?.teamMembers;
      if (
        objUserData &&
        objUserData.teamMembers &&
        objUserData.teamMembers.length
      ) {
        workspaceAllUsers =
          objUserData && objUserData.teamMembers
            ? objUserData.teamMembers.map((user) => user.userId)
            : [];
        logText +=
          "objUserData.teamMembers present. workspaceAllusers after adding :" +
          workspaceAllUsers.length +
          " \n";
      } else {
        workspaceAllUsers =
          workspaceAllUsersData != null
            ? workspaceAllUsersData
            : await this.getUserList(bot_access_token, allowGuestUsers);
        logText +=
          "workspaceAllUsers populated in else part from getUserList:" +
          workspaceAllUsers.length +
          " \n";
      }
    } else {
      // remove user ids if found common between selectd users and selectd channel users
      workspaceAllUsers = eventAllMembers;
      logText +=
        "isSentToAll false. workspaceAllUsers :" +
        workspaceAllUsers.length +
        " \n";
    }

    // Check for truthy values and non-empty strings
    const hasCountryFilter = eventData.filterByCountry && eventData.filterByCountry.trim() !== "";
    const hasCityFilter = eventData.filterByCity && eventData.filterByCity.trim() !== "";
    if (
      hasCountryFilter ||
      hasCityFilter ||
      !eventData.allowConsultants
    ) {
      let filterStr = "teamId=" + eventData.teamId;
      filterStr += hasCountryFilter
        ? "&country=" + eventData.filterByCountry
        : "";
      filterStr += hasCityFilter
        ? "&city=" + eventData.filterByCity
        : "";

      let users = await slackapi.getFilteredTeamMembers(filterStr);
      if (hasCountryFilter || hasCityFilter) {
        let userIds = users.Table.map((u) => u.USR_ID);
        if (isSentToAll) {
          workspaceAllUsers = userIds;
        } else {
          workspaceAllUsers = workspaceAllUsers.concat(userIds);
          workspaceAllUsers = [...new Set(workspaceAllUsers)];
        }
      }
      if (!eventData.allowConsultants) {
        workspaceAllUsers = workspaceAllUsers.filter(
          (wu) => !users.Table1.some((u) => u.USR_ID == wu),
        );
      }
    }
    this.writeFile(
      "logs in getUsers Function for inc: " +
        eventData.eventname +
        "- " +
        eventData.id +
        "\n",
      logText,
    );
    workspaceAllUsers = [...new Set(workspaceAllUsers)];
    let lincensedUsers = teamObj?.details?.teamMembers?.teamMembers || [];
    lincensedUsers = lincensedUsers.filter(
      (user) => user.haS_LICENSE && user.haS_LICENSE.toLowerCase() === "true",
    );
    workspaceAllUsers = workspaceAllUsers.filter((user) =>
      lincensedUsers.some((u) => u.userId === user),
    );
    return workspaceAllUsers;
  },

  /**
   * Fetch channel members from DB + Slack and merge/dedupe per (channelId,userId).
   * This fixes cases where DB has partial membership for a channel.
   */
  async fetchMergedChannelMembers(
    teamId,
    channelIds = [],
    botAccessToken = null,
    dbChannelUsers = null
  ) {
    try {
      if (!teamId || !Array.isArray(channelIds) || channelIds.length === 0) {
        return { mergedUsers: [], dbUsers: [], slackUsers: [], debugCounts: {} };
      }

      // DB users (fast-path)
      let dbUsers = Array.isArray(dbChannelUsers)
        ? dbChannelUsers
        : await slackapi.getTeamChannelUsers(teamId, channelIds);
      if (!Array.isArray(dbUsers)) dbUsers = [];

      // Resolve token if not provided
      let token = botAccessToken;
      if (!token) {
        const teamExists = this.teamDetails?.find((details) => details.teamId == teamId);
        if (teamExists?.details?.companyDetails?.bot_access_token) {
          token = teamExists.details.companyDetails.bot_access_token;
        }
      }

      const slackUsers = [];
      const debugCounts = {};
      const slackOkByChannel = {};
      const slackMembersByChannel = {};

      // Slack users (source-of-truth) - fetch for every selected channel
      if (token) {
        for (const channelId of channelIds) {
          try {
            let cursor = "";
            let members = [];
            let hadSlackError = false;

            while (true) {
              const url =
                `https://slack.com/api/conversations.members?channel=${channelId}` +
                (cursor ? `&cursor=${cursor}` : "");
              const res = await fetch(url, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
              });
              const json = await res.json();

              if (!json.ok) {
                console.log(`Slack API Error for channel ${channelId}:`, json.error);
                hadSlackError = true;
                break;
              }

              if (Array.isArray(json.members) && json.members.length > 0) {
                members.push(...json.members);
              }

              cursor = json.response_metadata?.next_cursor;
              if (!cursor) break;
            }

            slackOkByChannel[channelId] = !hadSlackError;
            slackMembersByChannel[channelId] = new Set(members);

            members.forEach((slackUserId) => {
              slackUsers.push({
                user_id: slackUserId,
                channel_id: channelId,
                team_channel_id: channelId,
              });
            });

            debugCounts[channelId] = debugCounts[channelId] || {};
            debugCounts[channelId].slack = members.length;
          } catch (error) {
            console.log(`Error fetching members from Slack API for channel ${channelId}:`, error);
            slackOkByChannel[channelId] = false;
          }
        }
      }

      // Count DB users per channel (best-effort)
      for (const entry of dbUsers) {
        const channelId = entry?.channel_id || entry?.team_channel_id;
        if (!channelId) continue;
        debugCounts[channelId] = debugCounts[channelId] || {};
        debugCounts[channelId].db = (debugCounts[channelId].db || 0) + 1;
      }

      // Slack-first selection (prevents stale DB-only users from being included):
      // - If Slack fetch succeeded for a channel => use ONLY Slack members for that channel
      // - Else => fall back to DB members for that channel
      const dbUsersByChannel = {};
      for (const entry of dbUsers) {
        const cId = entry?.channel_id || entry?.team_channel_id;
        const uId = entry?.user_id;
        if (!cId || !uId) continue;
        if (!dbUsersByChannel[cId]) dbUsersByChannel[cId] = [];
        dbUsersByChannel[cId].push(entry);
      }

      const mergedUsers = [];
      for (const channelId of channelIds) {
        const useSlack =
          token &&
          Object.prototype.hasOwnProperty.call(slackOkByChannel, channelId) &&
          slackOkByChannel[channelId] === true;

        const seenUserIds = new Set();
        if (useSlack) {
          const slackSet = slackMembersByChannel[channelId] || new Set();
          for (const userId of slackSet) {
            if (!userId || seenUserIds.has(userId)) continue;
            seenUserIds.add(userId);
            mergedUsers.push({
              user_id: userId,
              channel_id: channelId,
              team_channel_id: channelId,
            });
          }
        } else {
          const dbList = dbUsersByChannel[channelId] || [];
          for (const entry of dbList) {
            const uId = entry?.user_id;
            if (!uId || seenUserIds.has(uId)) continue;
            seenUserIds.add(uId);
            mergedUsers.push({
              ...entry,
              user_id: uId,
              channel_id: channelId,
              team_channel_id: entry?.team_channel_id || channelId,
            });
          }
        }
      }

      for (const entry of mergedUsers) {
        const channelId = entry?.channel_id || entry?.team_channel_id;
        if (!channelId) continue;
        debugCounts[channelId] = debugCounts[channelId] || {};
        debugCounts[channelId].merged = (debugCounts[channelId].merged || 0) + 1;
      }

      return { mergedUsers, dbUsers, slackUsers, debugCounts };
    } catch (err) {
      console.log("fetchMergedChannelMembers error:", err);
      return { mergedUsers: [], dbUsers: [], slackUsers: [], debugCounts: {} };
    }
  },
  async getChannelUserCounts(teamId, channelIds = [], channelUsers = [], botAccessToken = null) {
    try {
      if (!teamId) {
        return [];
      }
      const mergedRes = await this.fetchMergedChannelMembers(
        teamId,
        channelIds,
        botAccessToken,
        Array.isArray(channelUsers) && channelUsers.length > 0 ? channelUsers : null
      );
      channelUsers = mergedRes.mergedUsers;

      if (!Array.isArray(channelUsers) || !channelUsers.length) {
        return [];
      }

      const countsMap = {};

      for (const entry of channelUsers) {
        const channelId = entry?.channel_id || entry?.team_channel_id;
        const channelName = entry?.channel_name || channelId || "Unknown";

        if (!channelId) {
          continue;
        }

        if (!countsMap[channelId]) {
          countsMap[channelId] = {
            channelId,
            channelName,
            count: 0,
          };
        }

        countsMap[channelId].count += 1;
      }

      return Object.values(countsMap).map((item) => ({
        ...item,
        label: `#${item.channelName} - ${item.count} users`,
      }));
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
      return [];
    }
  },
  async getCountryCityUserCounts(teamId, country = null, city = null) {
    try {
      let filterStr = "teamId=" + teamId;
      filterStr += country ? "&country=" + country : "";
      filterStr += city ? "&city=" + city : "";

      let users = await slackapi.getFilteredTeamMembers(filterStr);

      if (!users || !users.Table || !Array.isArray(users.Table)) {
        return [];
      }

      let userCount = users.Table.length;
      let locationLabel = "";

      // Handle comma-separated cities
      let cityDisplay = city;
      if (city && city.includes(",")) {
        // Multiple cities selected
        let cities = city
          .split(",")
          .map((c) => c.trim())
          .filter((c) => c);
        cityDisplay = cities.length > 1 ? `${cities.length} cities` : cities[0];
      }

      if (country && city) {
        locationLabel = `${country}/${cityDisplay}`;
      } else if (country) {
        locationLabel = country;
      } else if (city) {
        locationLabel = cityDisplay;
      }

      return [
        {
          country: country || "",
          city: city || "",
          count: userCount,
          label: `${locationLabel} - ${userCount} users`,
        },
      ];
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
      return [];
    }
  },
  formatCountryCityUserCounts(
    expectedCount,
    actualCount,
    country = null,
    city = null,
  ) {
    // Handle comma-separated cities
    let cityDisplay = city;
    if (city && city.includes(",")) {
      let cities = city
        .split(",")
        .map((c) => c.trim())
        .filter((c) => c);
      cityDisplay = cities.length > 1 ? cities.join(", ") : cities[0];
    }

    let locationLabel = "";
    if (country && city) {
      locationLabel = `${country} / ${cityDisplay}`;
    } else if (country) {
      locationLabel = country;
    } else if (city) {
      locationLabel = cityDisplay;
    } else {
      return "";
    }

    const match = expectedCount === actualCount;
    // Use colored circle emojis for visual indication
    // :large_green_circle: for match (green), :red_circle: for mismatch (red)
    //const colorIndicator = match ? ":large_green_circle:" : ":red_circle:";

    // Format: "Country / City - expected/actual users"
    return `${locationLabel} - ${expectedCount}/${actualCount} users`;
  },
  formatChannelUserCounts(expectedCount, actualCount, channelName) {
    const match = expectedCount === actualCount;
    // Use colored circle emojis for visual indication
    // :large_green_circle: for match (green), :red_circle: for mismatch (red)
    //const colorIndicator = match ? ":large_green_circle:" : ":red_circle:";

    // Format: "#Channel Name - expected/actual users"
    const displayName = channelName.startsWith("#")
      ? channelName
      : `#${channelName}`;
    return `${displayName} - ${expectedCount}/${actualCount} users`;
  },
  calculateOverlapCount(groups, workspaceAllUsers) {
    // Count users that appear in more than one group
    const userGroupCount = {};

    groups.forEach((group) => {
      group.userIds.forEach((userId) => {
        if (workspaceAllUsers.includes(userId)) {
          if (!userGroupCount[userId]) {
            userGroupCount[userId] = 0;
          }
          userGroupCount[userId]++;
        }
      });
    });

    // Count users that appear in 2+ groups
    let overlapCount = 0;
    for (const userId in userGroupCount) {
      if (userGroupCount[userId] > 1) {
        overlapCount++;
      }
    }

    return overlapCount;
  },
  sanitizeForSQL(str) {
    // Escape single quotes by doubling them to prevent SQL injection

    // This is the standard SQL way to escape single quotes: ' becomes ''

    if (str == null || str === undefined) {
      return "";
    }

    return String(str).replace(/'/g, "''");
  },
  async createOneTimeEvent(
    userId,
    channelId,
    formData,
    payload,
    isTemplate,
    isDraft = false,
    draftIncId = null,
  ) {
    try {
      console.log("Step 5 : " + new Date().toLocaleString());
      let teamObj = null;
      var teamExists = this.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      console.log("Step 6 : " + new Date().toLocaleString());
      let privateMetadata = {};
      try {
        privateMetadata =
          payload.view && payload.view.private_metadata
            ? JSON.parse(payload.view.private_metadata)
            : {};
      } catch (err) {
        console.log(
          "createOneTimeEvent: Failed to parse private_metadata:",
          err?.message || err,
        );
      }
      const isRecurringInc = formData.eventDays_block != null;
      const eventName_block = this.resolveBlockState(
        formData,
        "eventName_block",
      );
      const guidance_block = this.resolveBlockState(
        formData,
        "guidance_block",
      );
      const template_block = this.resolveBlockState(
        formData,
        "template_block",
      );
      const {
        incidentType_block,
        selectChannel_block,
        selectUsers_block,
        allowGuestUser_block,
        allowConsultants_block,
        selectChannelIncResponse_block,
        selectUsersIncResponse_block,
        // Type-specific fields with unique IDs
        additionalInfo_type3_block,
        travelUpdate_type4_block,
        contactInfo_type4_block,
        situation_type5_block,
        additionalInfo_type5_block,
      } = formData;

      // Extract incident type (1 = Safety Check, 2 = Safety Alert)
      // CRITICAL: Priority order - selected_option (user changed) > callback_id (template) > initial_option (fallback)
      let incidentType = 1; // default (Safety Check)
      let hasSelectedOption = false;

      // PRIORITY 1: Check selected_option FIRST (user manually changed the dropdown)
      // This takes highest priority because it represents the user's current choice
      if (incidentType_block) {
        // Check for both original action_id and dynamic action_id (incidentType_action_load_* or incidentType_action_template_*)
        const actionKeys = Object.keys(incidentType_block);
        const incidentTypeActionKey = actionKeys.find(
          (key) =>
            key === "incidentType_action" ||
            key.startsWith("incidentType_action_template_") ||
            key.startsWith("incidentType_action_load_"),
        );
        if (
          incidentTypeActionKey &&
          incidentType_block[incidentTypeActionKey]
        ) {
          // User changed the dropdown - this takes highest priority
          if (incidentType_block[incidentTypeActionKey].selected_option) {
            incidentType =
              parseInt(
                incidentType_block[incidentTypeActionKey].selected_option.value,
              ) || 1;
            hasSelectedOption = true;
            console.log(
              "Extracted incidentType from selected_option (PRIORITY 1 - user changed):",
              incidentType,
              "action_id:",
              incidentTypeActionKey,
            );
          }
        }
      }

      // PRIORITY 2: If no selected_option, try private_metadata (template/copy metadata)
      if (
        !hasSelectedOption &&
        privateMetadata.incidentType !== undefined &&
        privateMetadata.incidentType !== null
      ) {
        const metadataIncidentType = parseInt(privateMetadata.incidentType);
        if (!isNaN(metadataIncidentType)) {
          incidentType = metadataIncidentType;
          hasSelectedOption = true;
          console.log(
            "Extracted incidentType from private_metadata (PRIORITY 2 - metadata):",
            incidentType,
          );
        }
      }

      // PRIORITY 3: If no selected_option, try callback_id (template was loaded)
      // Format: createOneTimeEvent:channelId:eventname:incidentType
      if (
        !hasSelectedOption &&
        payload &&
        payload.view &&
        payload.view.callback_id
      ) {
        const callbackParts = payload.view.callback_id.split(":");
        if (
          callbackParts.length >= 4 &&
          callbackParts[0] === "createOneTimeEvent"
        ) {
          const incidentTypeFromCallback = parseInt(callbackParts[3]);
          if (!isNaN(incidentTypeFromCallback)) {
            incidentType = incidentTypeFromCallback;
            hasSelectedOption = true; // Mark as found
            console.log(
              "Extracted incidentType from callback_id (PRIORITY 2 - template):",
              incidentType,
            );
          }
        }
      }

      // Fallback: If no selected_option (user didn't change dropdown), get it from the initial_option in the view blocks
      // This handles cases where user didn't change the dropdown but the form was loaded with a specific type (e.g., from template)
      if (
        !hasSelectedOption &&
        payload &&
        payload.view &&
        payload.view.blocks
      ) {
        const incidentTypeBlock = payload.view.blocks.find(
          (b) => b.block_id === "incidentType_block",
        );
        if (
          incidentTypeBlock &&
          incidentTypeBlock.element &&
          incidentTypeBlock.element.initial_option &&
          incidentTypeBlock.element.initial_option.value
        ) {
          incidentType =
            parseInt(incidentTypeBlock.element.initial_option.value) || 1;
          console.log(
            "Extracted incidentType from initial_option (fallback - no selected_option):",
            incidentType,
          );
        }
      }

      console.log(
        "Final incidentType for save:",
        incidentType,
        "isTemplate:",
        isTemplate,
        "hasSelectedOption:",
        hasSelectedOption,
      );

      let templateName = "";
      const templateNameState = this.resolveBlockState(formData, "templateName");
      if (templateNameState?.template?.value) {
        templateName = templateNameState.template.value;
      }
      var selTemplate = null;
      if (
        incidentType !== 2 &&
        template_block &&
        template_block.templateChange &&
        template_block.templateChange.selected_option &&
        template_block.templateChange.selected_option.value != "none"
      ) {
        selTemplate = template_block.templateChange.selected_option.value;
      }
      let allowGuestUsers = false;

      let selectedChannels = [];
      if (selectChannel_block && selectChannel_block.channel_select_action) {
        selectedChannels =
          selectChannel_block.channel_select_action.selected_conversations ||
          [];
      }

      let selectedChannelsIncResponse = [];
      if (
        selectChannelIncResponse_block &&
        selectChannelIncResponse_block.channel_select_action_inc_response
      ) {
        selectedChannelsIncResponse =
          selectChannelIncResponse_block.channel_select_action_inc_response
            .selected_conversations || [];
      }
      let selectedChannel = selectedChannelsIncResponse;

      const parseConversationList = (value) => {
        if (!value) return [];
        if (Array.isArray(value)) return value;
        if (typeof value === "string") {
          try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
          } catch (e) {
            return [];
          }
        }
        return [];
      };

      let selectedUsers = [];
      const submittedUsers = this.getSubmittedSelection(
        formData,
        "selectUsers_block",
        ["users_select_action"],
        "selected_conversations",
      );
      if (submittedUsers !== undefined) selectedUsers = submittedUsers;
      // Only fall back to the loaded template's members when the field wasn't submitted at all;
      // an empty submission means the user cleared it (send to all workspace members).
      if (
        submittedUsers === undefined &&
        (!selectedUsers || selectedUsers.length === 0) &&
        payload &&
        payload.view &&
        payload.view.blocks
      ) {
        const selectUsersBlock = payload.view.blocks.find(
          (b) => b.block_id === "selectUsers_block",
        );
        if (
          selectUsersBlock &&
          selectUsersBlock.element &&
          selectUsersBlock.element.initial_conversations &&
          selectUsersBlock.element.initial_conversations.length > 0
        ) {
          selectedUsers = parseConversationList(
            selectUsersBlock.element.initial_conversations,
          );
        }
      }
      let selectedUsersIncResponse = [];
      if (
        (incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5
      ) {
        // For types 2, 3, 4, 5, we only use selectUsers_block (not selectUsersIncResponse_block)
        selectedUsersIncResponse = selectedUsers;
      } else {
        // The field's action_id gets "_change" only when a loaded template already had response users
        // (setInitialValue), and loses it on some form rebuilds. Read whichever one was submitted;
        // previously the wrong one was picked and the users were silently not saved.
        const submittedIncResponseUsers = this.getSubmittedSelection(
          formData,
          "selectUsersIncResponse_block",
          ["users_select_action_inc_response", "users_select_action_inc_response_change"],
          "selected_conversations",
        );
        if (submittedIncResponseUsers !== undefined) {
          selectedUsersIncResponse = submittedIncResponseUsers;
        } else if (payload?.view?.blocks) {
          // Field not in the submission at all: keep what the form showed (never lose stored users).
          const incRespBlock = this.findViewBlock(
            payload.view.blocks,
            "selectUsersIncResponse_block",
          );
          if (incRespBlock?.element?.initial_conversations?.length) {
            selectedUsersIncResponse = parseConversationList(
              incRespBlock.element.initial_conversations,
            );
          }
        }
      }
      let User = selectedUsersIncResponse;
      console.log("Step 7 : " + new Date().toLocaleString());
      if (
        selectedUsersIncResponse != null &&
        selectedUsersIncResponse.length > 0
      ) {
        if (!isTemplate) {
          selectedUsersIncResponse = selectedUsersIncResponse
            .filter((u) => u != userId)
            .map((u) => {
              if (u != userId) {
                return {
                  userId: u,
                  dashboardMetadata: {
                    runAt: "",
                    msgTimeStamp: "",
                  },
                };
              }
            });
        }
      }
      console.log("Step 8 : " + new Date().toLocaleString());
      // Extract eventName with multiple fallbacks
      let eventTitle = null;

      // First, try to get from form submission (user entered or changed the value)
      if (
        eventName_block &&
        eventName_block.eventName_action &&
        eventName_block.eventName_action.value
      ) {
        eventTitle = eventName_block.eventName_action.value;
        console.log("Extracted eventName from form submission:", eventTitle);
      }

      // Fallback 1: Try to get from private_metadata (preferred for copy/template)
      if (
        (eventTitle == null || eventTitle === undefined || eventTitle === "") &&
        privateMetadata.eventName
      ) {
        eventTitle = privateMetadata.eventName;
        console.log(
          "Extracted eventName from private_metadata (fallback 1):",
          eventTitle,
        );
      }

      // Fallback 2: Try to get from initial_value in view blocks
      // This handles cases where template was loaded but user didn't change the field
      if (
        (eventTitle == null || eventTitle === undefined || eventTitle === "") &&
        payload &&
        payload.view &&
        payload.view.blocks
      ) {
        const eventNameBlock = this.findViewBlock(
          payload.view.blocks,
          "eventName_block",
        );
        if (
          eventNameBlock &&
          eventNameBlock.element &&
          eventNameBlock.element.initial_value
        ) {
          eventTitle = eventNameBlock.element.initial_value;
          console.log(
            "Extracted eventName from initial_value in view blocks (fallback 2):",
            eventTitle,
          );
        }
      }

      // Fallback 3: Try to get from callback_id (if we stored it there)
      // Format: createOneTimeEvent:channelId:eventname:incidentType
      if (
        (eventTitle == null || eventTitle === undefined || eventTitle === "") &&
        payload &&
        payload.view &&
        payload.view.callback_id
      ) {
        const callbackParts = payload.view.callback_id.split(":");
        if (
          callbackParts.length >= 3 &&
          callbackParts[0] === "createOneTimeEvent" &&
          callbackParts[2] &&
          callbackParts[2] !== ""
        ) {
          eventTitle = callbackParts[2];
          console.log(
            "Extracted eventName from callback_id (fallback 3):",
            eventTitle,
          );
        }
      }

      // Fallback 4: Check if there's a template selected and get eventName from there
      if (
        (eventTitle == null || eventTitle === undefined || eventTitle === "") &&
        template_block &&
        template_block.templateChange &&
        template_block.templateChange.selected_option &&
        template_block.templateChange.selected_option.value &&
        template_block.templateChange.selected_option.value !== "none"
      ) {
        // We could fetch the template data here, but that's async and complex
        // Instead, we'll rely on the view blocks fallback above
        console.log(
          "Template selected but eventName still null, template ID:",
          template_block.templateChange.selected_option.value,
        );
      }

      // Final fallback: If still null, use empty string to prevent errors
      if (eventTitle == null || eventTitle === undefined || eventTitle === "") {
        eventTitle = "";
        console.log(
          "eventName is null/undefined after all fallbacks, using empty string",
        );
      }

      let allowGuestUsersCheckboxVal = [];
      const allowGuestState =
        allowGuestUser_block ||
        this.resolveBlockState(formData, "allowGuestUser_block");
      if (allowGuestState?.allowGuestUser_action) {
        allowGuestUsersCheckboxVal =
          allowGuestState.allowGuestUser_action.selected_options || [];
      }

      if (allowGuestUsersCheckboxVal.length > 0) {
        allowGuestUsers =
          allowGuestUsersCheckboxVal[0].value === "1" ? true : false;
      }

      let allowConsultants = false;
      let allowConsultantsCheckboxVal = [];
      if (
        allowConsultants_block &&
        allowConsultants_block.allowConsultants_action
      ) {
        allowConsultantsCheckboxVal =
          allowConsultants_block.allowConsultants_action.selected_options || [];
      }

      if (
        allowConsultantsCheckboxVal &&
        allowConsultantsCheckboxVal.length > 0
      ) {
        allowConsultants =
          allowConsultantsCheckboxVal[0].value === "1" ? true : false;
      }
      // Checkbox hidden: always false (also for templates/drafts saved earlier with it checked).
      if (!SHOW_INCLUDE_CONSULTANTS) allowConsultants = false;

      let guidance = guidance_block?.guidance_action?.value || "";

      // Extract custom_textBox_1 and custom_textBox_2 based on incident type
      let customText1 = "";
      let customText2 = "";

      // Type 3: Important Bulletin - Additional Information -> custom_textBox_1
      if (
        incidentType === 3 &&
        additionalInfo_type3_block?.additionalInfo_type3_action?.value
      ) {
        customText1 =
          additionalInfo_type3_block.additionalInfo_type3_action.value;
        console.log(
          "Extracted custom_textBox_1 from additionalInfo_type3_block for type 3:",
          customText1,
        );
      }

      // Type 4: Travel Advisory - Travel Update -> custom_textBox_1, Contact Information -> custom_textBox_2
      if (incidentType === 4) {
        if (travelUpdate_type4_block?.travelUpdate_type4_action?.value) {
          customText1 =
            travelUpdate_type4_block.travelUpdate_type4_action.value;
          console.log(
            "Extracted custom_textBox_1 from travelUpdate_type4_block for type 4:",
            customText1,
          );
        }
        if (contactInfo_type4_block?.contactInfo_type4_action?.value) {
          customText2 = contactInfo_type4_block.contactInfo_type4_action.value;
          console.log(
            "Extracted custom_textBox_2 from contactInfo_type4_block for type 4:",
            customText2,
          );
        }
      }

      // Type 5: Stakeholder Notice - Situation -> custom_textBox_1, Additional Information -> custom_textBox_2
      if (incidentType === 5) {
        if (situation_type5_block?.situation_type5_action?.value) {
          customText1 = situation_type5_block.situation_type5_action.value;
          console.log(
            "Extracted custom_textBox_1 from situation_type5_block for type 5:",
            customText1,
          );
        }
        if (additionalInfo_type5_block?.additionalInfo_type5_action?.value) {
          customText2 =
            additionalInfo_type5_block.additionalInfo_type5_action.value;
          console.log(
            "Extracted custom_textBox_2 from additionalInfo_type5_block for type 5:",
            customText2,
          );
        }
      }

      // Fallback: Get customText1/customText2 from view blocks (initial_value) when template is loaded
      if (selTemplate && payload && payload.view && payload.view.blocks) {
        const blocks = payload.view.blocks;

        // Type 3: Additional Information
        if (incidentType === 3 && !customText1) {
          const additionalInfoBlock = blocks.find(
            (b) => b.block_id === "additionalInfo_type3_block",
          );
          if (
            additionalInfoBlock &&
            additionalInfoBlock.element &&
            additionalInfoBlock.element.initial_value
          ) {
            customText1 = additionalInfoBlock.element.initial_value;
            console.log(
              "Extracted customText1 from view blocks (type 3):",
              customText1,
            );
          }
        }

        // Type 4: Travel Update and Contact Information
        if (incidentType === 4) {
          if (!customText1) {
            const travelUpdateBlock = blocks.find(
              (b) => b.block_id === "travelUpdate_type4_block",
            );
            if (
              travelUpdateBlock &&
              travelUpdateBlock.element &&
              travelUpdateBlock.element.initial_value
            ) {
              customText1 = travelUpdateBlock.element.initial_value;
              console.log(
                "Extracted customText1 from view blocks (type 4):",
                customText1,
              );
            }
          }
          if (!customText2) {
            const contactInfoBlock = blocks.find(
              (b) => b.block_id === "contactInfo_type4_block",
            );
            if (
              contactInfoBlock &&
              contactInfoBlock.element &&
              contactInfoBlock.element.initial_value
            ) {
              customText2 = contactInfoBlock.element.initial_value;
              console.log(
                "Extracted customText2 from view blocks (type 4):",
                customText2,
              );
            }
          }
        }

        // Type 5: Situation and Additional Information
        if (incidentType === 5) {
          if (!customText1) {
            const situationBlock = blocks.find(
              (b) => b.block_id === "situation_type5_block",
            );
            if (
              situationBlock &&
              situationBlock.element &&
              situationBlock.element.initial_value
            ) {
              customText1 = situationBlock.element.initial_value;
              console.log(
                "Extracted customText1 from view blocks (type 5):",
                customText1,
              );
            }
          }
          if (!customText2) {
            const additionalInfoBlock = blocks.find(
              (b) => b.block_id === "additionalInfo_type5_block",
            );
            if (
              additionalInfoBlock &&
              additionalInfoBlock.element &&
              additionalInfoBlock.element.initial_value
            ) {
              customText2 = additionalInfoBlock.element.initial_value;
              console.log(
                "Extracted customText2 from view blocks (type 5):",
                customText2,
              );
            }
          }
        }
      }

      var selTemplateName = "";
      if (selTemplate) {
        selTemplateName =
          template_block.templateChange.selected_option.text.text;
        var blocks = payload.view.blocks;
        if (!eventTitle) {
          var eventNameBlock = this.findViewBlock(blocks, "eventName_block");
          if (eventNameBlock && eventNameBlock.element) {
            eventTitle = eventNameBlock.element.initial_value;
          }
        }
        if (templateName == "") {
          // Prefer dropdown template label over Title when updating an existing template
          templateName = selTemplateName || eventTitle;
        }
        if (!guidance) {
          var guidanceBlock = this.findViewBlock(blocks, "guidance_block");
          if (guidanceBlock && guidanceBlock.element) {
            guidance = guidanceBlock.element.initial_value;
          }
        }
        console.log("Step 9 : " + new Date().toLocaleString());
        // Fallbacks below only apply when the field was NOT submitted at all. An empty submission means
        // the user removed the values and must be saved as empty (previously these were silently restored,
        // gated by shared *ChangedManully flags that every user/workspace in the process flips).
        if (
          selectedChannels &&
          selectedChannels.length == 0 &&
          this.getSubmittedSelection(formData, "selectChannel_block", ["channel_select_action"], "selected_conversations") === undefined
        ) {
          var block = blocks.filter((b) => b.block_id == "selectChannel_block");
          selectedChannels = block[0]?.element.initial_conversations;
        }
        if (
          selectedChannelsIncResponse &&
          selectedChannelsIncResponse.length == 0 &&
          this.getSubmittedSelection(
            formData,
            "selectChannelIncResponse_block",
            ["channel_select_action_inc_response", "channel_select_action_inc_response_change"],
            "selected_conversations",
          ) === undefined
        ) {
          var block = blocks.filter(
            (b) => b.block_id == "selectChannelIncResponse_block",
          );
          selectedChannelsIncResponse = block[0]?.element.initial_conversations;
          if (
            selectedChannelsIncResponse != null &&
            selectedChannelsIncResponse.length > 0
          ) {
            selectedChannelsIncResponse = selectedChannelsIncResponse.map(
              (c) => {
                return {
                  channelId: c,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              },
            );
          }
        }
        console.log("Step 10 : " + new Date().toLocaleString());
        if (
          selectedUsers &&
          selectedUsers.length == 0 &&
          submittedUsers === undefined
        ) {
          var block = blocks.filter((b) => b.block_id == "selectUsers_block");
          selectedUsers = block[0]?.element.initial_conversations;
        }
        if (
          selectedUsersIncResponse &&
          selectedUsersIncResponse.length == 0 &&
          this.getSubmittedSelection(
            formData,
            "selectUsersIncResponse_block",
            ["users_select_action_inc_response", "users_select_action_inc_response_change"],
            "selected_conversations",
          ) === undefined
        ) {
          var block = blocks.filter(
            (b) => b.block_id == "selectUsersIncResponse_block",
          );
          selectedUsersIncResponse = block[0]?.element.initial_conversations;
          if (
            selectedUsersIncResponse != null &&
            selectedUsersIncResponse.length > 0
          ) {
            if (!isTemplate) {
              selectedUsersIncResponse = selectedUsersIncResponse
                .filter((u) => u != userId)
                .map((u) => {
                  if (u != userId) {
                    return {
                      userId: u,
                      dashboardMetadata: [
                        {
                          runAt: "",
                          msgTimeStamp: "",
                        },
                      ],
                    };
                  }
                });
            }
          }
        }
        if (
          allowGuestUsersCheckboxVal &&
          allowGuestUsersCheckboxVal.length == 0 &&
          this.getSubmittedSelection(formData, "allowGuestUser_block", ["allowGuestUser_action"], "selected_options") === undefined
        ) {
          var block = blocks.filter(
            (b) => b.block_id == "allowGuestUser_block",
          );
          allowGuestUsersCheckboxVal = block[0]?.elements[0]?.initial_options
            ? block[0]?.elements[0]?.initial_options
            : allowGuestUsersCheckboxVal;

          if (allowGuestUsersCheckboxVal.length > 0) {
            allowGuestUsers =
              allowGuestUsersCheckboxVal[0]?.value === "1" ? true : false;
          }
        }
      }
      if (
        isTemplate &&
        !selTemplate &&
        templateName == "" &&
        eventTitle != undefined
      ) {
        templateName = eventTitle;
      }
      console.log("Step 11 : " + new Date().toLocaleString());
      if (
        isTemplate &&
        (selectedUsersIncResponse == undefined ||
          selectedUsersIncResponse.length == 0)
      ) {
        selectedUsersIncResponse = [userId];
      }

      if (selectedChannels == undefined) {
        selectedChannels = [];
      }
      if (selectedUsers == undefined) {
        selectedUsers = [];
      }
      if (selectedChannelsIncResponse == undefined) {
        selectedChannelsIncResponse = [];
      }
      // Existing attachments (draft / loaded template) + new uploads; see resolveFilesForSave.
      const { files, replaceFiles } = await this.resolveFilesForSave({
        formData,
        isTemplate,
        isDraft,
        selTemplate,
        draftIncId,
        teamId: payload?.team?.id,
        userId,
      });
      let selCountry, selCity;
      if (
        // the team being saved (was teamDetails[0] = whichever team happened to be cached first)
        teamObj?.details?.companyDetails?.enableWorkdayIntegration
      ) {
        // First, try to get from form submission (supports Country_City_block_load_*)
        const countryBlockInForm = this.resolveBlockState(
          formData,
          "Country_City_block",
        );
        const hasCountrySelection =
          countryBlockInForm?.countryChange?.selected_option?.value;

        if (countryBlockInForm && hasCountrySelection) {
          // User has selected/changed a country
          selCountry = hasCountrySelection;
        } else {
          // Country not in form submission or no selected_option
          // Try fallback from view blocks (initial_option) - this handles template loads
          if (payload && payload.view && payload.view.blocks) {
            const countryBlock = this.findViewBlock(
              payload.view.blocks,
              "Country_City_block",
            );
            if (
              countryBlock &&
              countryBlock.element &&
              countryBlock.element.initial_option
            ) {
              selCountry = countryBlock.element.initial_option.value;
            }
          }
        }
        
        // Track if user explicitly cleared country (block exists in form but no selection AND no initial_option in view)
        // Only mark as cleared if we couldn't find it in view blocks either
        let userClearedCountry = false;
        if (countryBlockInForm && !hasCountrySelection && !selCountry) {
          // Block exists in form, no selected_option, and no initial_option in view = user cleared it
          userClearedCountry = true;
        }

        // If country found, get city from form submission
        let userClearedCity = false;
        if (selCountry) {
          const cityBlockInForm = formData.cities?.["cityChange" + selCountry];
          const hasCitySelection = cityBlockInForm?.selected_options?.length > 0;
          
          if (cityBlockInForm && hasCitySelection) {
            // User has selected/changed cities
            selCity = cityBlockInForm.selected_options
              .map((so) => so.value)
              .join(",");
          } else {
            // City not in form submission or no selected_options
            // Try fallback from view blocks (initial_options) - this handles template loads
            if (payload && payload.view && payload.view.blocks) {
              // City block has block_id "cities" and action_id "cityChange" + country
              const cityActionId = "cityChange" + selCountry;
              const cityBlock = payload.view.blocks.find(
                (b) =>
                  b.block_id === "cities" &&
                  b.element &&
                  b.element.action_id === cityActionId
              );
              if (
                cityBlock &&
                cityBlock.element &&
                cityBlock.element.initial_options
              ) {
                selCity = cityBlock.element.initial_options
                  .map((so) => so.value)
                  .join(",");
              }
            }
          }
          
          // Track if user explicitly cleared city (block exists in form but no selection AND no initial_options in view)
          // Only mark as cleared if we couldn't find it in view blocks either
          if (cityBlockInForm && !hasCitySelection && !selCity) {
            // Block exists in form, no selected_options, and no initial_options in view = user cleared it
            userClearedCity = true;
          }
        } else if (userClearedCountry) {
          // If user cleared country, also clear city (city is dependent on country)
          userClearedCity = true;
          selCity = undefined;
        }

        // Final fallback: If template was selected, load country/city from template data
        // BUT only if user didn't explicitly clear the selection
        // If user cleared country/city, respect that and don't load from template
        if (selTemplate && !userClearedCountry && !userClearedCity) {
          try {
            const templateEventData = await slackapi.getEventData(selTemplate);
            if (templateEventData) {
              // Only load from template if we don't have a value AND user didn't clear it
              if (!selCountry && templateEventData.filterByCountry && !userClearedCountry) {
                selCountry = templateEventData.filterByCountry;
              }
              if (!selCity && templateEventData.filterByCity && !userClearedCity) {
                selCity = templateEventData.filterByCity;
              }
            }
          } catch (err) {
            console.log("Error loading template data for country/city:", err);
          }
        }

        selCountry = selCountry == "" ? undefined : selCountry;
        selCity = selCity == "" ? undefined : selCity;
      }

      // Fallback: If template was selected and customText1/customText2 are empty, load from template data
      if ((!customText1 || !customText2) && selTemplate) {
        try {
          const templateEventData = await slackapi.getEventData(selTemplate);
          if (templateEventData) {
            // Get customText1 from template (supports both property name variations)
            if (
              !customText1 &&
              (templateEventData.Custom_textBox_1 ||
                templateEventData.custom_textBox_1)
            ) {
              customText1 =
                templateEventData.Custom_textBox_1 ||
                templateEventData.custom_textBox_1 ||
                "";
            }
            // Get customText2 from template (supports both property name variations)
            if (
              !customText2 &&
              (templateEventData.Custom_textBox_2 ||
                templateEventData.custom_textBox_2)
            ) {
              customText2 =
                templateEventData.Custom_textBox_2 ||
                templateEventData.custom_textBox_2 ||
                "";
            }
          }
        } catch (err) {
          console.log(
            "Error loading template data for customText1/customText2:",
            err,
          );
        }
      }

      const eventData = {
        // When editing an existing template (selected + Save as Template), always reuse its id
        id: isDraft
          ? draftIncId
          : selTemplate && isTemplate
            ? selTemplate
            : uuid(),
        // Plain text: the API saves with SQL parameters (escaping here doubled every quote).
        eventname: eventTitle || "",
        eventDesc: "",
        eventType: "onetime",
        createdby: userId,
        channelId: channelId,
        teamId: payload.team.id,
        createddate: new Date(Date.now()).toISOString(),
        allowGuestUsers: allowGuestUsers,
        allowConsultants: allowConsultants,
        filterMembersByChannnel:
          selectedChannels && selectedChannels.length
            ? JSON.stringify(selectedChannels)
            : "[]",
        eventMembers:
          selectedUsers && selectedUsers.length
            ? JSON.stringify(selectedUsers)
            : "[]",
        members: [],
        filterByCountry: selCountry || "",
        filterByCity: selCity || "",
        guidance: guidance || "",
        selectedChannelsIncResponse: [],
        selectedUsersIncResponse: [],
        templateName: templateName || "",
        isTemplate: isTemplate,
        files: files,
        replaceFiles: replaceFiles, // API: true = replace attachments with `files`, false = leave untouched
        incidentType: incidentType, // Save incident type (1 = Safety Check, 2 = Safety Alert, 3 = Important Bulletin, 4 = Travel Advisory, 5 = Stakeholder Notice)
        Custom_textBox_1: customText1, // Type 3: Additional Information, Type 4: Travel Update, Type 5: Situation
        Custom_textBox_2: customText2, // Type 4: Contact Information, Type 5: Additional Information
      };

      // Ensure selectedUsers is always an array
      if (!selectedUsers || !Array.isArray(selectedUsers)) {
        selectedUsers = [];
      }

      // Ensure selectedUsersIncResponse is always an array
      if (
        !selectedUsersIncResponse ||
        !Array.isArray(selectedUsersIncResponse)
      ) {
        selectedUsersIncResponse = [];
      }

      if (selectedUsers.length === 0 && eventData.eventMembers) {
        try {
          // eventMembers might be a string (JSON) or already an array
          let parsedMembers;
          if (typeof eventData.eventMembers === "string") {
            if (
              eventData.eventMembers.length > 0 &&
              eventData.eventMembers !== "[]"
            ) {
              parsedMembers = JSON.parse(eventData.eventMembers);
            } else {
              parsedMembers = [];
            }
          } else if (Array.isArray(eventData.eventMembers)) {
            parsedMembers = eventData.eventMembers;
          } else {
            parsedMembers = [];
          }

          if (Array.isArray(parsedMembers) && parsedMembers.length > 0) {
            selectedUsers = parsedMembers;
          }
        } catch (err) {
          console.log("Error parsing eventMembers:", err);
          // If parsing fails, try to use it as-is if it's an array
          if (Array.isArray(eventData.eventMembers)) {
            selectedUsers = eventData.eventMembers;
          }
        }
      }
      if (
        selectedUsersIncResponse &&
        selectedUsersIncResponse.length === 0 &&
        eventData.selectedUsersIncResponse &&
        Array.isArray(eventData.selectedUsersIncResponse) &&
        eventData.selectedUsersIncResponse.length > 0
      ) {
        selectedUsersIncResponse = eventData.selectedUsersIncResponse.map(
          (user) => user.userId,
        );
      }
      console.log("Step 12 : " + new Date().toLocaleString());
      // console.log(
      //   "createOneTimeEvent - Saving incidentType:",
      //   incidentType,
      //   "type:",
      //   typeof incidentType
      // );
      let usrData = teamObj?.details?.teamMembers?.teamMembers?.filter(
        (user) => user.userId == userId,
      );

      if (
        usrData != null &&
        usrData.length > 0 &&
        usrData[0].timeZone != null
      ) {
        eventData.timeZone = usrData[0].timeZone;
      }

      let preTextData = "";
      if (!isRecurringInc) {
        eventData.dashboardMetadata = { msgTimeStamp: "" };
        eventData.dashboardMetadataOneTime = JSON.stringify({
          msgTimeStamp: "",
        });
        eventData.dashboardMetadataRecurring = [];
        try {
          const saveRes = await slackapi.addOrUpdtEventData(eventData);
          if (isTemplate && this.isEventSaveFailed(saveRes)) {
            throw new Error(
              `Template "${eventData.templateName}" was not saved for team ${eventData.teamId} (API returned false).`,
            );
          }
        } catch (error) {
          console.log(
            "Error saving event data: " + new Date().toLocaleString(),
          );
          console.log({ error });
          // Re-throw to propagate to view submission handler
          throw error;
        }
        // Continue with success flow
        if (User != null && User.length > 0) {
          if (isTemplate) {
            selectedUsersIncResponse = User.map((u) => {
              if (isRecurringInc) {
                return {
                  userId: u,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              } else {
                return {
                  userId: u,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              }
            });
          } else {
            selectedUsersIncResponse = User.filter((u) => u != userId).map(
              (u) => {
                if (typeof u == "object") {
                  return u;
                }
                if (u != userId) {
                  if (isRecurringInc) {
                    return {
                      userId: u,
                      dashboardMetadata: [
                        {
                          runAt: "",
                          msgTimeStamp: "",
                        },
                      ],
                    };
                  } else {
                    return {
                      userId: u,
                      dashboardMetadata: [
                        {
                          runAt: "",
                          msgTimeStamp: "",
                        },
                      ],
                    };
                  }
                }
              },
            );
          }
          console.log("Step 16 : " + new Date().toLocaleString());
          slackapi.updateUserDashboardMetadata(
            selectedUsersIncResponse,
            eventData.id,
          );
        }
        console.log("Step 17 : " + new Date().toLocaleString());
        if (
          selectedChannelsIncResponse != null &&
          selectedChannelsIncResponse.length > 0
        ) {
          selectedChannelsIncResponse = selectedChannelsIncResponse.map((c) => {
            if (typeof c == "object") {
              return c;
            }
            if (isRecurringInc) {
              return {
                channelId: c,
                dashboardMetadata: [
                  {
                    runAt: "",
                    msgTimeStamp: "",
                  },
                ],
              };
            } else {
              return {
                channelId: c,
                dashboardMetadata: [
                  {
                    runAt: "",
                    msgTimeStamp: "",
                  },
                ],
              };
            }
          });
          console.log("Step 18 : " + new Date().toLocaleString());
          slackapi.updateChannelDashboardMetadata(
            selectedChannelsIncResponse,
            eventData.id,
          );
        }
        console.log("Step 19 : " + new Date().toLocaleString());
        if (isTemplate) {
          teamObj?.details?.web.chat
            .postMessage({
              channel: channelId,
              attachments: [
                {
                  title:
                    ":white_check_mark: Your Template " +
                    eventData.templateName +
                    " has been saved successfully.",
                  color: "#7CD197",
                },
              ],
            })
            .then(() => {
              console.log("msg sent");
            });
          console.log("Step 20 : " + new Date().toLocaleString());
          if (teamObj) {
            const existingTpl = teamObj.details.templates.find(
              (x) => x.value == eventData.id,
            );
            if (!existingTpl) {
              teamObj?.details?.templates?.push({
                text: {
                  type: "plain_text",
                  text: eventData.templateName,
                  emoji: true,
                },
                value: eventData.id,
                incidentType: eventData.incidentType,
              });
            } else {
              existingTpl.text = {
                type: "plain_text",
                text: eventData.templateName,
                emoji: true,
              };
              existingTpl.incidentType = eventData.incidentType;
            }
          } else
            this.handleBotAccess(
              eventData.teamId,
              eventData.createdby,
              true,
              true,
            );
          console.log("Step 21 : " + new Date().toLocaleString());
        } else {
          if (teamObj) {
            teamObj?.details?.incidents?.push({
              label: eventData.eventname,
              value: eventData.id,
            });
          } else
            this.handleBotAccess(
              eventData.teamId,
              eventData.createdby,
              true,
              false,
              true,
            );
        }
        // } else {
        //   this.handleBotAccess(
        //     eventData.teamId,
        //     eventData.createdby,
        //     true,
        //     false,
        //     true
        //   );
        // }
        if (
          selectedChannels &&
          selectedChannels.length > 0 &&
          selectedUsers &&
          selectedUsers.length > 0
        ) {
          preTextData = `Should I send this message to the selected channel(s) and the user(s)?`;
        } else if (selectedChannels && selectedChannels.length > 0) {
          preTextData = `Should I send this message to the selected channel(s) users?`;
        } else if (selectedUsers && selectedUsers.length > 0) {
          preTextData = `Should I send this message to the selected user(s)?`;
        } else {
          preTextData = `Should I send this message to everyone?`;
        }
        console.log("Step 13 : " + new Date().toLocaleString());
        if (!isTemplate) {
          await this.sendConfirmationMessage(
            this.workspace_name,
            eventTitle,
            eventData.id,
            preTextData,
            channelId,
            "confirmAnnouncement",
            guidance,
            payload.user,
            User,
            selectedChannel,
            teamObj,
            eventData.files,
            eventData,
          );
        }
        console.log("Step 14 : " + new Date().toLocaleString());
      } else {
        const eventDays_block = formData.eventDays_block;
        const startDate_block = formData.startDate_block;
        const endDate_block = formData.endDate_block;
        eventData.eventType = "recurring";

        let eventDaysSelected =
          eventDays_block.eventDays_select_action.selected_options;

        let occursEvery = eventDaysSelected.map((day) => day.value);

        let recStartDate = startDate_block.startDate_action.selected_date;
        let recEndDate = endDate_block.endDate_action.selected_date;

        let eventStartTime = convertFrom24To12Format(
          startDate_block.startDateTime_action.selected_time,
        );

        let eventEndTime = convertFrom24To12Format(
          endDate_block.endDateTime_action.selected_time,
        );
        eventData.dashboardMetadata = "";
        eventData.dashboardMetadataOneTime = "";
        eventData.dashboardMetadataRecurring = [];
        eventData = {
          ...eventData,
          occursEvery: JSON.stringify(occursEvery),
          eventStartDate: recStartDate,
          eventEndDate: recEndDate,
          eventStartTime,
          eventEndTime,
        };
        try {
          const saveRes = await slackapi.addOrUpdtEventData(eventData);
          if (isTemplate && this.isEventSaveFailed(saveRes)) {
            throw new Error(
              `Template "${eventData.templateName}" was not saved for team ${eventData.teamId} (API returned false).`,
            );
          }
        } catch (error) {
          console.log(
            "Error saving recurring event data: " + new Date().toLocaleString(),
          );
          console.log({ error });
          throw error; // Re-throw to propagate to view submission handler
        }
        // Continue with success flow
        if (User != null && User.length > 0) {
          if (isTemplate) {
            selectedUsersIncResponse = User.map((u) => {
              if (typeof u == "object") {
                return u;
              }
              if (isRecurringInc) {
                return {
                  userId: u,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              } else {
                return {
                  userId: u,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              }
            });
          } else {
            selectedUsersIncResponse = User.filter((u) => u != userId).map(
              (u) => {
                if (u != userId) {
                  if (isRecurringInc) {
                    return {
                      userId: u,
                      dashboardMetadata: [
                        {
                          runAt: "",
                          msgTimeStamp: "",
                        },
                      ],
                    };
                  } else {
                    return {
                      userId: u,
                      dashboardMetadata: [
                        {
                          runAt: "",
                          msgTimeStamp: "",
                        },
                      ],
                    };
                  }
                }
              },
            );
          }
          console.log("Step 16 : " + new Date().toLocaleString());
          slackapi.updateUserDashboardMetadata(
            selectedUsersIncResponse,
            eventData.id,
          );
        }
        console.log("Step 17 : " + new Date().toLocaleString());
        if (
          selectedChannelsIncResponse != null &&
          selectedChannelsIncResponse.length > 0
        ) {
          selectedChannelsIncResponse = selectedChannelsIncResponse.map((c) => {
            if (typeof c == "object") {
              return c;
            }
            if (isRecurringInc) {
              return {
                channelId: c,
                dashboardMetadata: [
                  {
                    runAt: "",
                    msgTimeStamp: "",
                  },
                ],
              };
            } else {
              return {
                channelId: c,
                dashboardMetadata: [
                  {
                    runAt: "",
                    msgTimeStamp: "",
                  },
                ],
              };
            }
          });
          console.log("Step 18 : " + new Date().toLocaleString());
          slackapi.updateChannelDashboardMetadata(
            selectedChannelsIncResponse,
            eventData.id,
          );
        }
        console.log("Step 19 : " + new Date().toLocaleString());
        if (isTemplate) {
          teamObj?.details?.web.chat
            .postMessage({
              channel: channelId,
              attachments: [
                {
                  title:
                    ":white_check_mark: Your Template " +
                    eventData.templateName +
                    " has been saved successfully.",
                  color: "#7CD197",
                },
              ],
            })
            .then(() => {
              console.log("msg sent");
            });
          console.log("Step 20 : " + new Date().toLocaleString());
          if (teamObj) {
            const existingTpl = teamObj.details.templates.find(
              (x) => x.value == eventData.id,
            );
            if (!existingTpl) {
              teamObj?.details?.templates?.push({
                text: {
                  type: "plain_text",
                  text: eventData.templateName,
                  emoji: true,
                },
                value: eventData.id,
                incidentType: eventData.incidentType,
              });
            } else {
              existingTpl.text = {
                type: "plain_text",
                text: eventData.templateName,
                emoji: true,
              };
              existingTpl.incidentType = eventData.incidentType;
            }
          } else
            this.handleBotAccess(
              eventData.teamId,
              eventData.createdby,
              true,
              true,
            );
          console.log("Step 21 : " + new Date().toLocaleString());
        } else {
          if (teamObj) {
            teamObj?.details?.incidents?.push({
              label: eventData.eventname,
              value: eventData.id,
            });
          } else
            this.handleBotAccess(
              eventData.teamId,
              eventData.createdby,
              true,
              false,
              true,
            );
        }
        // } else {
        //   this.handleBotAccess(
        //     eventData.teamId,
        //     eventData.createdby,
        //     true,
        //     false,
        //     true
        //   );
        // }
        preTextData = `Should I send this message to everyone`;
        if (selectedChannels.length > 0 && selectedUsers.length > 0) {
          preTextData = `Should I send this message to the selected channel(s) and user(s)`;
        } else if (selectedChannels.length > 0) {
          preTextData = `Should I send this message to the selected channel(s) users?`;
        } else if (selectedUsers.length > 0) {
          preTextData = `Should I send this message to the selected user(s)`;
        }

        preTextData += ` starting from ${formatDate(
          recStartDate,
          "MM/dd/yyyy",
        )} ${eventStartTime} according to the recurrence pattern selected?`;

        if (!isTemplate) {
          await this.sendConfirmationMessage(
            this.workspace_name,
            eventName,
            eventData.id,
            preTextData,
            channelId,
            "confirmRecurrAnnouncement",
            guidance,
            payload.user,
            User,
            selectedChannel,
            teamObj,
          );
        }
      }

      this.channelChangedManully = false;
      this.channelForIncResChangedManully = false;
      this.usersChangedManully = false;
      this.usersForIncResChangedManully = false;
      // enter initial eventData
      console.log("Step 15: " + new Date().toLocaleString());
      // Create incident on save button of incident form
      console.log("Step 22 : " + new Date().toLocaleString());
      return Promise.resolve();
    } catch (err) {
      console.log(
        "Error in createOneTimeEvent: " + new Date().toLocaleString(),
      );
      console.log({ err });
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
      // Re-throw error so view submission handler can catch it
      throw err;
    }
  },
  async sendCustomEmail(EmailFrom, EmailTo, EmailBody, EmailSubject) {
    try {
      const requestOptions = {
        method: "POST",
        redirect: "follow",
      };

      fetch(
        `https://emailservices.azurewebsites.net/api/sendCustomEmail?EmailSubject=${EmailSubject}&EmailBody=${EmailBody}&ProjectName=AYS&EmailTo=${EmailTo}&EmailFrom=${EmailFrom}&authKey=A9fG4dX2pL7qW8mZ&Environment=prod`,
        requestOptions,
      )
        .then((response) => {
          console.log("I AM DONE");
          return response.text();
        })
        .then((result) => console.log(result))
        .catch((error) => console.error(error));
    } catch (err) {
      console.error("Error in sendCustomEmail:", err);
    }
  },
  async sendFeedbackEmailToAdmin(feedbackDataObj) {
    //send feedback email to admin
    const { userName, workspaceName, userEmail, feedbackContent } =
      feedbackDataObj;

    const emailBody = `Hi,
      <br/><br/><b>${userName}</b> has submitted feedback for the Safety Checkapp from the Slack workspace:
      <br/><b>Workspace Name:</b> ${workspaceName}
      <br/><b>Email:</b> ${userEmail}
      <br/><b>Feedback:</b> ${feedbackContent}
      <br/><br/>Thank you,
      <br/>Safety Check Support`;

    this.sendCustomEmail(
      "help@safetycheck.in",
      process.env.ADMIN_EMAIL,
      emailBody,
      "Safety Check | Customer Feedback",
    );

    return Promise.resolve();
  },
  async submitContactUsForm(userId, channelId, teamId, formData, teamObj) {
    //Submit contact us form
    try {
      const { team_name, bot_access_token } = teamObj?.details?.companyDetails;

      const { email_input_block, comment_section_block } = formData;

      const result = await teamObj?.details?.web.users.info({
        user: userId,
      });

      let feedbackDataObj;

      if (result && result.ok) {
        let emailId = email_input_block.email_input_action.value;
        let feedbackContent =
          comment_section_block.comment_section_action.value;

        feedbackDataObj = {
          userId: userId,
          userName: result.user.real_name,
          workspaceName: team_name,
          botAccessToken: bot_access_token,
          userEmail: emailId,
          feedbackContent: feedbackContent,
        };

        slackapi.addFeedbackData(feedbackDataObj);

        await teamObj?.details?.web.chat.postMessage({
          channel: channelId,
          attachments: [
            {
              title:
                ":white_check_mark: Your feedback has been submitted successfully.",
              color: "#7CD197",
            },
          ],
        });
        return Promise.resolve(feedbackDataObj);
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async submitSettingsForm(adminUserId, channelId, teamId, formData, teamObj, userId = "", viewId = "") {
    // save settings popup (assign super users to company info)
    const { superUsers_block, sendOgMsgVia } = formData;
    try {
      let superUsers = [];
      const beforeUsers = this.describeSuperUsers(
        teamObj?.details?.companyDetails?.superUsers,
      );
      const slackSelected =
        superUsers_block?.superusers_select_action?.selected_conversations;
      const tracked = this.getSettingsSuperUsers(viewId);
      let selectionSource = "previously-saved";
      let chosenUsers = beforeUsers;
      // Prefer Slack submit when present (including []). Tracker is only a fallback
      // for missing submit state / reminder rebuild when dispatch_action did not fire.
      if (Array.isArray(slackSelected)) {
        const beforeById = new Map(beforeUsers.map((u) => [u.userid, u]));
        chosenUsers = slackSelected.map(
          (id) => beforeById.get(id) || { userid: id, username: "" },
        );
        selectionSource = "slack-submit";
      } else if (Array.isArray(tracked)) {
        chosenUsers = tracked;
        selectionSource = "tracked";
      }

      // Send the full selection (including installers/admins). API replaces SUPER_USRS wholesale.
      const adminIds = this.getTeamAdminIds(teamObj?.details?.companyDetails);
      if (adminUserId && !adminIds.includes(adminUserId)) adminIds.push(adminUserId);
      const uniqueSelected = this.describeSuperUsers(chosenUsers);
      const selectedInstallers = uniqueSelected.filter((u) => adminIds.includes(u.userid));

      superUsers = await Promise.all(
        uniqueSelected.map(async (user) => {
          if (user.username) return user;
          const username = await this.lookupSuperUserName(user.userid, teamObj);
          return { userid: user.userid, username };
        }),
      );

      const userLine = (u) => `  ${u.userid}${u.username ? "  " + u.username : ""}`;
      const idBlock = (ids) => (ids.length ? ids.map((id) => `  ${id}`).join("\n") : "  (none)");
      const userBlock = (users) => (users.length ? users.map(userLine).join("\n") : "  (none)");
      const beforeIds = new Set(beforeUsers.map((u) => u.userid));
      const sentIds = new Set(superUsers.map((u) => u.userid));
      const removedUsers = beforeUsers.filter((u) => !sentIds.has(u.userid));
      const addedUsers = superUsers.filter((u) => !beforeIds.has(u.userid));
      console.log(
        [
          `========== SETTINGS SAVE team=${teamId} by=${userId || adminUserId} view=${viewId || "(none)"} ==========`,
          `BEFORE (count ${beforeUsers.length})`,
          userBlock(beforeUsers),
          `SLACK SUBMIT (count ${Array.isArray(slackSelected) ? slackSelected.length : 0})`,
          Array.isArray(slackSelected) ? idBlock(slackSelected) : "  (missing)",
          `TRACKED source=${selectionSource} (count ${uniqueSelected.length})`,
          userBlock(uniqueSelected),
          `REMOVED (count ${removedUsers.length})`,
          userBlock(removedUsers),
          `ADDED (count ${addedUsers.length})`,
          userBlock(addedUsers),
          `SELECTED INSTALLERS INCLUDED (count ${selectedInstallers.length})`,
          userBlock(selectedInstallers),
          `INSTALLER IDS (count ${adminIds.length})`,
          idBlock(adminIds),
          `SENT TO API (count ${superUsers.length})`,
          userBlock(superUsers),
        ].join("\n"),
      );

      let selOptions = sendOgMsgVia.send_msg_via_action.selected_options;
      let SendOgMsgVia = "";
      for (let i = 0; i < selOptions.length; i++) {
        let option = selOptions[i];
        SendOgMsgVia += option.value + ",";
      }
      let companyData = teamObj?.details?.companyDetails;
      let isSendReminderChecked =
        formData.sendReminders.send_Reminder.selected_options.length == 1;

      const isUseSingleSmsLinkInSmsEnabled =
        formData?.useSingleSmsLinkInSms_block?.useSingleSmsLinkInSms_action
          ?.selected_options &&
        formData.useSingleSmsLinkInSms_block.useSingleSmsLinkInSms_action
          .selected_options.length === 1;
      let SendFollowupMsgVia = "Slack";
      if (isSendReminderChecked) {
        let selOptions =
          formData.sendFollowupMsgVia.send_flup_msg_via_action.selected_options;
        for (let i = 0; i < selOptions.length; i++) {
          let option = selOptions[i];
          SendFollowupMsgVia += option.value + ",";
        }
      }
      const toIntOrNull = (value) => {
        const n = parseInt(value);
        return Number.isNaN(n) ? null : n;
      };
      companyData = {
        ...companyData,
        superUsers: superUsers,
        sendReminders: isSendReminderChecked,
        sendFollowupMsgVia: SendFollowupMsgVia,
        sendOgMsgVia: SendOgMsgVia,
        useSingleSmsLinkInSms: !!isUseSingleSmsLinkInSmsEnabled,
        reminderCount: isSendReminderChecked
          ? toIntOrNull(formData.reminderCount["number_input-action"].value)
          : companyData?.reminderCount,
        reminderPeriod: isSendReminderChecked
          ? toIntOrNull(formData.reminderPeriod["number_input-action"].value)
          : companyData?.reminderPeriod,
        app_id: "",
        safe_btn_text: formData.Safe_btn.Safe_text_input_action.value,
        assistance_btn_txt:
          formData.Assistance_btn.Assistance_text_input_action.value,
        Nearby_btn_txt: "",
        lastupdatedby: userId,
      };

      let saveResult = null;
      try {
        // Team-level save: every install row of the team gets these values.
        saveResult = await slackapi.updateTeamSettings({
          team_id: teamId,
          superUsers: JSON.stringify(superUsers),
          sendOgMsgVia: SendOgMsgVia,
          sendFollowupMsgVia: SendFollowupMsgVia,
          sendReminders: isSendReminderChecked,
          reminderCount: toIntOrNull(companyData.reminderCount),
          reminderPeriod: toIntOrNull(companyData.reminderPeriod),
          useSingleSmsLinkInSms: !!isUseSingleSmsLinkInSmsEnabled,
          safe_btn_text: companyData.safe_btn_text,
          assistance_btn_txt: companyData.assistance_btn_txt,
          lastupdatedby: userId || adminUserId,
        });
      } catch (saveErr) {
        console.log("submitSettingsForm: save failed", saveErr);
        errorNotifyMailServer.sendEmail(
          saveErr,
          teamObj?.details?.companyDetails?.team_name || teamId,
          userId,
          `Settings could not be saved for team ${teamId}.`,
        );
        await teamObj?.details?.web.chat
          .postMessage({
            channel: channelId,
            attachments: [
              {
                title:
                  ":x: Your App Settings could not be saved. Please try again, and contact us if it keeps happening.",
                color: "#E01E5A",
              },
            ],
          })
          .catch((postErr) => console.log(postErr));
        return;
      }

      // Saved list is the one we kept on the open view. No follow-up read from the API.
      if (teamObj?.details) {
        teamObj.details.companyDetails = companyData;
        if (teamObj.details.safetyCheckButtonText) {
          teamObj.details.safetyCheckButtonText.SafeBtnTxt = companyData.safe_btn_text;
          teamObj.details.safetyCheckButtonText.AssistanceBtnText =
            companyData.assistance_btn_txt;
        }
      }
      this.forgetSettingsSuperUsers(viewId);
      console.log(
        [
          `SETTINGS SAVE API result team=${teamId} success=${saveResult?.success ?? saveResult?.Success} rows=${saveResult?.rowsAffected ?? saveResult?.RowsAffected ?? ""} message=${saveResult?.message ?? saveResult?.Message ?? ""}`,
          `========== SETTINGS SAVE done team=${teamId} ==========`,
        ].join("\n"),
      );
      await teamObj?.details?.web.chat
        .postMessage({
          channel: channelId,
          attachments: [
            {
              title:
                ":white_check_mark: Your App Settings have been saved successfully.",
              color: "#7CD197",
            },
          ],
        })
        .catch((postErr) => console.log(postErr));
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  /**
   * Everyone who installed the app in this team is an admin. Teams can have several install rows
   * (one per installer); companyDetails.installerIds lists them (from getCompaniesData).
   */
  /**
   * addOrUpdtEventData resolves { success, result } for any HTTP 200, but the API body is "false"
   * when the DB write failed (the repository swallows SQL errors). Used for template saves so a
   * failed save is reported instead of "Template saved" + a template that only lives in memory.
   */
  isEventSaveFailed(saveRes) {
    return String(saveRes?.result ?? "").trim().toLowerCase() === "false";
  },
  /**
   * Template options for the incident form. Fetches a fresh list every time the form opens and
   * stores it in teamObj.details.templates; if the load fails, keeps the list already cached
   * (never replaces it with just "None"). Before this, the cached list was never refreshed.
   */
  async loadTemplatesForForm(teamObj, teamIdFallback) {
    const noneOnly = [
      {
        text: { type: "plain_text", text: "None", emoji: true },
        value: "none",
      },
    ];
    const teamId = teamObj?.teamId || teamIdFallback;
    if (!teamId) return teamObj?.details?.templates?.length ? teamObj.details.templates : noneOnly;
    const fresh = await slackapi.getTemplates(teamId, { nullOnError: true });
    if (fresh) {
      if (teamObj?.details) teamObj.details.templates = fresh;
      return fresh;
    }
    return teamObj?.details?.templates?.length ? teamObj.details.templates : noneOnly;
  },
  /**
   * True when another template of the team already has this name.
   * templates = dropdown options from getTemplates (label truncated to 35 chars + "...").
   * excludeTemplateId = the template being edited (re-saving it under its own name is fine).
   */
  isDuplicateTemplateName(templates, name, excludeTemplateId = null) {
    const wanted = String(name || "").trim();
    if (!wanted || !Array.isArray(templates)) return false;
    const asLabel = wanted.length > 35 ? wanted.slice(0, 35) + "..." : wanted;
    return templates.some((tpl) => {
      if (!tpl || tpl.value === "none") return false;
      if (excludeTemplateId && tpl.value === excludeTemplateId) return false;
      const label = String(tpl?.text?.text || "").trim();
      return (
        label === wanted ||
        label === asLabel ||
        label === `${wanted} (Recurring Incident)`
      );
    });
  },
  /**
   * Attachments to save for an incident / template / draft = existing files + new uploads.
   * Existing files come fresh from the DB: the draft being sent/saved, or the loaded template
   * (when editing it, or when sending an incident from it). Files are only removed via the ✖️ button.
   * replaceFiles tells the API what to do with INC_FILES on an update:
   *   true  = replace with this complete list
   *   false = existing files could not be loaded -> leave INC_FILES untouched (never wipe data)
   */
  async resolveFilesForSave({ formData, isTemplate, isDraft, selTemplate, draftIncId, teamId, userId }) {
    const uploadState = this.resolveBlockState(formData, "fileInput_block")?.file_input_action;
    const newUploads = (uploadState?.files || []).map((file) => ({
      ...file,
      file_url: file.url_private || file.file_url,
      incFileId: "-1",
    }));

    const sourceId = isDraft && draftIncId ? draftIncId : selTemplate || null;
    if (!sourceId) return { files: newUploads, replaceFiles: true };

    try {
      const source = await slackapi.getEventData(sourceId);
      if (!source || !source.id) throw new Error(`no record returned for ${sourceId}`);
      let existing = source.files;
      if (typeof existing === "string") {
        try {
          existing = JSON.parse(existing);
        } catch (e) {
          existing = [];
        }
      }
      if (!Array.isArray(existing)) existing = [];
      // Sending a NEW incident from a template: the template's files are copied to the new incident.
      const copyingFromTemplate = !isDraft && !isTemplate;
      // DB files have file_url but no url_private; give them the same shape as uploaded files.
      const existingFiles = existing.map((f) => ({
        ...f,
        url_private: f.url_private || f.file_url,
        ...(copyingFromTemplate ? { incFileId: "-1" } : {}),
      }));
      const seen = new Set();
      const merged = [...existingFiles, ...newUploads].filter((f) => {
        const key = f?.id || f?.file_url || f?.name;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return { files: merged, replaceFiles: true };
    } catch (err) {
      console.log("resolveFilesForSave: could not load existing attachments", err);
      errorNotifyMailServer.sendEmail(
        err,
        teamId || "",
        userId || "",
        `Could not load existing attachments for ${sourceId}; saved without changing its attachments.`,
      );
      // Never wipe: leave stored files as they are. (For a new incident, send what was uploaded.)
      return { files: newUploads, replaceFiles: false };
    }
  },
  getTeamAdminIds(companyDetails) {
    const ids = Array.isArray(companyDetails?.installerIds)
      ? [...companyDetails.installerIds]
      : [];
    if (companyDetails?.user_id && !ids.includes(companyDetails.user_id))
      ids.push(companyDetails.user_id);
    return ids;
  },
  async submitMessagesForm(channelId, teamId, formData, teamObj,userId="") {
    // save settings popup (assign super users to company info)
    const {
      commentsResponse_block,
      negativeResponseMsg_block,
      positiveResponseMsg_block,
      safetyCheckMsg_block,
    } = formData;
    try {
      let messagesData = {
        teamId: teamId,
        safetyCheckMessage: safetyCheckMsg_block.safetyCheckMsg_action.value,
        msgForPositiveResponse:
          positiveResponseMsg_block.positiveResponseMsg_action.value,
        msgForNegativeResponse:
          negativeResponseMsg_block.negativeResponseMsg_action.value,
        msgForComments: commentsResponse_block.commentsResponse_action.value,
        userid: userId,
      };
      const saveResult = await slackapi.updateMessagesForTeam(messagesData);
      // API returns "True" only when rows were updated ("False"/"false"/"" otherwise).
      const saved = String(saveResult ?? "").trim().replace(/"/g, "").toLowerCase() === "true";
      if (!saved) {
        errorNotifyMailServer.sendEmail(
          `updateMessagesForTeam returned "${saveResult}"`,
          teamObj?.details?.companyDetails?.team_name || teamId,
          userId,
          `Messages could not be saved for team ${teamId}.`,
        );
        await teamObj?.details?.web.chat
          .postMessage({
            channel: channelId,
            attachments: [
              {
                title:
                  ":x: Your messages could not be saved. Please try again, and contact us if it keeps happening.",
                color: "#E01E5A",
              },
            ],
          })
          .catch((postErr) => console.log(postErr));
        return;
      }
      this.handleBotAccess(
        teamId,
        teamObj?.details?.companyDetails?.user_id,
        true,
      );
      await teamObj?.details?.web.chat
        .postMessage({
          channel: channelId,
          attachments: [
            {
              title:
                ":white_check_mark: Your messages have been saved successfully.",
              color: "#7CD197",
            },
          ],
        })
        .catch((postErr) => console.log(postErr));
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async createRecurrEvent(
    userId,
    channelId,
    teamId,
    formData,
    payload,
    isTemplate,
    isDraft,
    draftIncId,
    teamObj,
  ) {
    // create recurring event seems like not in use since no button to create recurring event
    try {
      const eventName_block = this.resolveBlockState(
        formData,
        "eventName_block",
      );
      const guidance_block = this.resolveBlockState(
        formData,
        "guidance_block",
      );
      const template_block = this.resolveBlockState(
        formData,
        "template_block",
      );
      const {
        incidentType_block,
        eventDays_block,
        startDate_block,
        endDate_block,
        allowGuestUser_block,
        selectChannel_block,
        selectUsers_block,
        selectChannelIncResponse_block,
        selectUsersIncResponse_block,
        // Type-specific fields with unique IDs
        additionalInfo_type3_block,
        travelUpdate_type4_block,
        contactInfo_type4_block,
        situation_type5_block,
        additionalInfo_type5_block,
      } = formData;

      // Extract incident type (1 = Safety Check, 2 = Safety Alert, etc.)
      // CRITICAL: Priority order - selected_option (user changed) > callback_id (template) > initial_option (fallback)
      let incidentType = 1; // default (Safety Check)
      let hasSelectedOption = false;

      // PRIORITY 1: Check selected_option FIRST (user manually changed the dropdown)
      if (incidentType_block) {
        const actionKeys = Object.keys(incidentType_block);
        const incidentTypeActionKey = actionKeys.find(
          (key) =>
            key === "incidentType_action" ||
            key.startsWith("incidentType_action_template_") ||
            key.startsWith("incidentType_action_load_"),
        );
        if (
          incidentTypeActionKey &&
          incidentType_block[incidentTypeActionKey] &&
          incidentType_block[incidentTypeActionKey].selected_option
        ) {
          incidentType =
            parseInt(
              incidentType_block[incidentTypeActionKey].selected_option.value,
            ) || 1;
          hasSelectedOption = true;
          console.log(
            "createRecurrEvent: Extracted incidentType from selected_option:",
            incidentType,
          );
        }
      }

      // PRIORITY 2: Try callback_id (template was loaded)
      // Format: createRecurrEvent:channelId:eventname:incidentType
      if (
        !hasSelectedOption &&
        payload &&
        payload.view &&
        payload.view.callback_id
      ) {
        const callbackParts = payload.view.callback_id.split(":");
        if (
          callbackParts.length >= 4 &&
          callbackParts[0] === "createRecurrEvent"
        ) {
          const incidentTypeFromCallback = parseInt(callbackParts[3]);
          if (!isNaN(incidentTypeFromCallback)) {
            incidentType = incidentTypeFromCallback;
            hasSelectedOption = true;
            console.log(
              "createRecurrEvent: Extracted incidentType from callback_id:",
              incidentType,
            );
          }
        }
      }

      // PRIORITY 3: Fallback to initial_option in view blocks
      if (
        !hasSelectedOption &&
        payload &&
        payload.view &&
        payload.view.blocks
      ) {
        const incidentTypeBlock = payload.view.blocks.find(
          (b) => b.block_id === "incidentType_block",
        );
        if (
          incidentTypeBlock &&
          incidentTypeBlock.element &&
          incidentTypeBlock.element.initial_option &&
          incidentTypeBlock.element.initial_option.value
        ) {
          incidentType =
            parseInt(incidentTypeBlock.element.initial_option.value) || 1;
          console.log(
            "createRecurrEvent: Extracted incidentType from initial_option:",
            incidentType,
          );
        }
      }

      let templateName = "";
      const templateNameState = this.resolveBlockState(formData, "templateName");
      if (templateNameState?.template?.value) {
        templateName = templateNameState.template.value;
      }
      var selTemplate =
        template_block &&
        template_block.templateChange.selected_option &&
        template_block.templateChange.selected_option.value != "none" &&
        template_block.templateChange.selected_option.value;
      let selectedChannelMembers = [];

      // Extract eventName with fallback to initial_value if value is null/undefined
      let eventName = null;
      if (eventName_block && eventName_block.eventName_action) {
        eventName = eventName_block.eventName_action.value;
      }
      // Fallback: If eventName is null/undefined, try to get from initial_value in view blocks
      if (
        (eventName == null || eventName === undefined || eventName === "") &&
        payload &&
        payload.view &&
        payload.view.blocks
      ) {
        const eventNameBlock = this.findViewBlock(
          payload.view.blocks,
          "eventName_block",
        );
        if (
          eventNameBlock &&
          eventNameBlock.element &&
          eventNameBlock.element.initial_value
        ) {
          eventName = eventNameBlock.element.initial_value;
          console.log(
            "Extracted eventName from initial_value (fallback - other location):",
            eventName,
          );
        }
      }
      // Final fallback: If still null, use empty string
      if (eventName == null || eventName === undefined) {
        eventName = "";
      }

      let guidance = guidance_block?.guidance_action?.value || "";

      // Extract custom_textBox_1 and custom_textBox_2 based on incident type
      let customText1 = "";
      let customText2 = "";

      // Type 3: Important Bulletin - Additional Information -> custom_textBox_1
      if (
        incidentType === 3 &&
        additionalInfo_type3_block?.additionalInfo_type3_action?.value
      ) {
        customText1 =
          additionalInfo_type3_block.additionalInfo_type3_action.value;
        console.log(
          "Extracted custom_textBox_1 from additionalInfo_type3_block for type 3:",
          customText1,
        );
      }

      // Type 4: Travel Advisory - Travel Update -> custom_textBox_1, Contact Information -> custom_textBox_2
      if (incidentType === 4) {
        if (travelUpdate_type4_block?.travelUpdate_type4_action?.value) {
          customText1 =
            travelUpdate_type4_block.travelUpdate_type4_action.value;
          console.log(
            "Extracted custom_textBox_1 from travelUpdate_type4_block for type 4:",
            customText1,
          );
        }
        if (contactInfo_type4_block?.contactInfo_type4_action?.value) {
          customText2 = contactInfo_type4_block.contactInfo_type4_action.value;
          console.log(
            "Extracted custom_textBox_2 from contactInfo_type4_block for type 4:",
            customText2,
          );
        }
      }

      // Type 5: Stakeholder Notice - Situation -> custom_textBox_1, Additional Information -> custom_textBox_2
      if (incidentType === 5) {
        if (situation_type5_block?.situation_type5_action?.value) {
          customText1 = situation_type5_block.situation_type5_action.value;
          console.log(
            "Extracted custom_textBox_1 from situation_type5_block for type 5:",
            customText1,
          );
        }
        if (additionalInfo_type5_block?.additionalInfo_type5_action?.value) {
          customText2 =
            additionalInfo_type5_block.additionalInfo_type5_action.value;
          console.log(
            "Extracted custom_textBox_2 from additionalInfo_type5_block for type 5:",
            customText2,
          );
        }
      }

      let eventDaysSelected =
        eventDays_block.eventDays_select_action.selected_options;

      let occursEvery = eventDaysSelected.map((day) => day.value);

      // Optional fields can be absent (incident types 2-5) or renamed ("_change" after a template load):
      // read them safely instead of crashing ("Cannot read properties of undefined").
      let selectedChannels =
        this.getSubmittedSelection(
          formData,
          "selectChannel_block",
          ["channel_select_action"],
          "selected_conversations",
        ) ?? [];

      let selectedChannelsIncResponse =
        this.getSubmittedSelection(
          formData,
          "selectChannelIncResponse_block",
          ["channel_select_action_inc_response", "channel_select_action_inc_response_change"],
          "selected_conversations",
        ) ?? [];
      let selectedChannel = selectedChannelsIncResponse;
      if (
        selectedChannelsIncResponse != null &&
        selectedChannelsIncResponse.length > 0
      ) {
        selectedChannelsIncResponse = selectedChannelsIncResponse.map((c) => {
          return {
            channelId: c,
            dashboardMetadata: [
              {
                runAt: "",
                msgTimeStamp: "",
              },
            ],
          };
        });
      }

      let recStartDate = startDate_block.startDate_action.selected_date;
      let recEndDate = endDate_block.endDate_action.selected_date;

      let eventStartTime = convertFrom24To12Format(
        startDate_block.startDateTime_action.selected_time,
      );

      let eventEndTime = convertFrom24To12Format(
        endDate_block.endDateTime_action.selected_time,
      );

      let selectedUsers =
        this.getSubmittedSelection(
          formData,
          "selectUsers_block",
          ["users_select_action"],
          "selected_conversations",
        ) ?? [];

      // Read whichever action_id was submitted ("_change" after loading a template with response users);
      // the plain one alone crashed on edited templates and dropped the users.
      let selectedUsersIncResponse = this.getSubmittedSelection(
        formData,
        "selectUsersIncResponse_block",
        ["users_select_action_inc_response", "users_select_action_inc_response_change"],
        "selected_conversations",
      );
      if (selectedUsersIncResponse === undefined) {
        const incRespBlock = this.findViewBlock(
          payload?.view?.blocks,
          "selectUsersIncResponse_block",
        );
        selectedUsersIncResponse = incRespBlock?.element?.initial_conversations || [];
      }
      let User = selectedUsersIncResponse;
      if (
        selectedUsersIncResponse != null &&
        selectedUsersIncResponse.length > 0
      ) {
        if (isTemplate) {
          selectedUsersIncResponse = selectedUsersIncResponse.map((u) => {
            return {
              userId: u,
              dashboardMetadata: [
                {
                  runAt: "",
                  msgTimeStamp: "",
                },
              ],
            };
          });
        } else {
          selectedUsersIncResponse = selectedUsersIncResponse
            .filter((u) => u != userId)
            .map((u) => {
              if (u != userId) {
                return {
                  userId: u,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              }
            });
        }
      }

      let allowGuestUsersCheckboxVal =
        this.getSubmittedSelection(
          formData,
          "allowGuestUser_block",
          ["allowGuestUser_action"],
          "selected_options",
        ) ?? [];

      let allowGuestUsers = false;

      if (allowGuestUsersCheckboxVal.length > 0) {
        allowGuestUsers =
          allowGuestUsersCheckboxVal[0].value === "1" ? true : false;
      }
      var selTemplateName = "";
      if (selTemplate) {
        var blocks = payload.view.blocks;
        selTemplateName =
          template_block.templateChange.selected_option.text.text;
        if (!eventName) {
          var eventNameBlock = this.findViewBlock(blocks, "eventName_block");
          if (eventNameBlock && eventNameBlock.element) {
            eventName = eventNameBlock.element.initial_value;
          }
        }
        if (templateName == "") {
          templateName = selTemplateName || eventName;
        }
        if (!guidance) {
          var guidanceBlock = this.findViewBlock(blocks, "guidance_block");
          if (guidanceBlock && guidanceBlock.element) {
            guidance = guidanceBlock.element.initial_value;
          }
        }
        if (
          selectedChannels &&
          selectedChannels.length == 0 &&
          // only when not submitted at all (empty = user cleared it)
          this.getSubmittedSelection(formData, "selectChannel_block", ["channel_select_action"], "selected_conversations") === undefined
        ) {
          var block = blocks.filter((b) => b.block_id == "selectChannel_block");
          selectedChannels = block[0].element.initial_conversations
            ? block[0].element.initial_conversations
            : selectedChannels;
        }
        if (
          selectedChannelsIncResponse &&
          selectedChannelsIncResponse.length == 0 &&
          this.getSubmittedSelection(
            formData,
            "selectChannelIncResponse_block",
            ["channel_select_action_inc_response", "channel_select_action_inc_response_change"],
            "selected_conversations",
          ) === undefined
        ) {
          var block = blocks.filter(
            (b) => b.block_id == "selectChannelIncResponse_block",
          );
          selectedChannelsIncResponse = block[0].element.initial_conversations
            ? block[0].element.initial_conversations
            : selectedChannelsIncResponse;
          if (
            selectedChannelsIncResponse != null &&
            selectedChannelsIncResponse.length > 0
          ) {
            selectedChannelsIncResponse = selectedChannelsIncResponse.map(
              (c) => {
                return {
                  channelId: c,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              },
            );
          }
        }
        if (
          selectedUsers &&
          selectedUsers.length == 0 &&
          this.getSubmittedSelection(formData, "selectUsers_block", ["users_select_action"], "selected_conversations") === undefined
        ) {
          var block = blocks.filter((b) => b.block_id == "selectUsers_block");
          selectedUsers = block[0].element.initial_conversations
            ? block[0].element.initial_conversations
            : selectedUsers;
        }
        if (
          selectedUsersIncResponse &&
          selectedUsersIncResponse.length == 0 &&
          this.getSubmittedSelection(
            formData,
            "selectUsersIncResponse_block",
            ["users_select_action_inc_response", "users_select_action_inc_response_change"],
            "selected_conversations",
          ) === undefined
        ) {
          var block = blocks.filter(
            (b) => b.block_id == "selectUsersIncResponse_block",
          );
          selectedUsersIncResponse = block[0].element.initial_conversations
            ? block[0].element.initial_conversations
            : selectedUsersIncResponse;
          if (
            selectedUsersIncResponse != null &&
            selectedUsersIncResponse.length > 0
          ) {
            if (isTemplate) {
              selectedUsersIncResponse = selectedUsersIncResponse.map((u) => {
                return {
                  userId: u,
                  dashboardMetadata: [
                    {
                      runAt: "",
                      msgTimeStamp: "",
                    },
                  ],
                };
              });
            } else {
              selectedUsersIncResponse = selectedUsersIncResponse
                .filter((u) => u != userId)
                .map((u) => {
                  if (u != userId) {
                    return {
                      userId: u,
                      dashboardMetadata: [
                        {
                          runAt: "",
                          msgTimeStamp: "",
                        },
                      ],
                    };
                  }
                });
            }
          }
        }
        if (
          allowGuestUsersCheckboxVal.length == 0 &&
          this.getSubmittedSelection(formData, "allowGuestUser_block", ["allowGuestUser_action"], "selected_options") === undefined
        ) {
          var block = blocks.filter(
            (b) => b.block_id == "allowGuestUser_block",
          );
          allowGuestUsersCheckboxVal = block[0].elements[0].initial_options
            ? block[0].elements[0].initial_options
            : allowGuestUsersCheckboxVal;

          if (allowGuestUsersCheckboxVal.length > 0) {
            allowGuestUsers =
              allowGuestUsersCheckboxVal[0].value === "1" ? true : false;
          }
        }
      }

      if (
        isTemplate &&
        (selectedUsersIncResponse == undefined ||
          selectedUsersIncResponse.length == 0)
      ) {
        selectedUsersIncResponse = [
          {
            userId: userId,
            dashboardMetadata: [
              {
                runAt: "",
                msgTimeStamp: "",
              },
            ],
          },
        ];
      }

      if (selectedChannels == undefined) {
        selectedChannels = [];
      }
      if (selectedUsers == undefined) {
        selectedUsers = [];
      }
      if (selectedChannelsIncResponse == undefined) {
        selectedChannelsIncResponse = [];
      }

      // Existing attachments (draft / loaded template) + new uploads; see resolveFilesForSave.
      const { files, replaceFiles } = await this.resolveFilesForSave({
        formData,
        isTemplate,
        isDraft,
        selTemplate,
        draftIncId,
        teamId,
        userId,
      });
      const eventData = {
        // When editing an existing template (selected + Save as Template), always reuse its id
        id: isDraft
          ? draftIncId
          : selTemplate && isTemplate
            ? selTemplate
            : uuid(),
        eventname: eventName,
        eventType: "recurring",
        occursEvery,
        eventStartDate: recStartDate,
        eventEndDate: recEndDate,
        eventStartTime,
        eventEndTime,
        channelId,
        teamId,
        createdby: userId,
        createddate: new Date(Date.now()).toISOString(),
        timeZone: "",
        allowGuestUsers,
        filterMembersByChannnel:
          selectedChannels && selectedChannels.length
            ? JSON.stringify(selectedChannels)
            : "[]",
        eventMembers:
          selectedUsers && selectedUsers.length
            ? JSON.stringify(selectedUsers)
            : "[]",
        members: [],
        guidance,
        selectedChannelsIncResponse,
        selectedUsersIncResponse,
        templateName: templateName,
        isTemplate: isTemplate,
        files: files,
        replaceFiles: replaceFiles, // API: true = replace attachments with `files`, false = leave untouched
        incidentType: incidentType,
        custom_textBox_1: customText1,
        custom_textBox_2: customText2,
      };
      let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
        (user) => user.userId == userId,
      );

      if (
        usrData != null &&
        usrData.length > 0 &&
        usrData[0].timeZone != null
      ) {
        eventData.timeZone = usrData[0].timeZone;
      }
      let preTextData = `Should I send this message to everyone`;
      if (selectedChannels.length > 0 && selectedUsers.length > 0) {
        preTextData = `Should I send this message to the selected channel(s) and user(s)`;
      } else if (selectedChannels.length > 0) {
        preTextData = `Should I send this message to the selected channel(s) users?`;
      } else if (selectedUsers.length > 0) {
        preTextData = `Should I send this message to the selected user(s)`;
      }

      preTextData += ` starting from ${formatDate(
        recStartDate,
        "MM/dd/yyyy",
      )} ${eventStartTime} according to the recurrence pattern selected?`;
      if (!isTemplate) {
        this.sendConfirmationMessage(
          this.workspace_name,
          eventName,
          eventData.id,
          preTextData,
          channelId,
          "confirmRecurrAnnouncement",
          guidance,
          payload.user,
          User,
          selectedChannel,
          teamObj,
          eventData.files,
          eventData,
        );
      }

      this.channelChangedManully = false;
      this.channelForIncResChangedManully = false;
      this.usersChangedManully = false;
      this.usersForIncResChangedManully = false;
      slackapi.addOrUpdtEventData(eventData).then((saveRes) => {
        if (isTemplate && this.isEventSaveFailed(saveRes)) {
          errorNotifyMailServer.sendEmail(
            `Template "${eventData.templateName}" was not saved (API returned false).`,
            teamObj?.details?.companyDetails?.team_name || eventData.teamId,
            eventData.createdby,
            `Template save failed for team ${eventData.teamId}.`,
          );
          teamObj?.details?.web.chat
            .postMessage({
              channel: channelId,
              attachments: [
                {
                  title:
                    ":x: Your Template " +
                    eventData.templateName +
                    " could not be saved. Please try again.",
                  color: "#E01E5A",
                },
              ],
            })
            .catch((postErr) => console.log(postErr));
          return;
        }
        if (isTemplate) {
          teamObj?.details?.web.chat
            .postMessage({
              channel: channelId,
              attachments: [
                {
                  title:
                    ":white_check_mark: Your Template " +
                    eventData.templateName +
                    " has been saved successfully.",
                  color: "#7CD197",
                },
              ],
            })
            .then(() => Promise.resolve());
          if (teamObj) {
            const existingTpl = teamObj.details.templates.find(
              (x) => x.value == eventData.id,
            );
            if (!existingTpl) {
              teamObj?.details?.templates?.push({
                text: {
                  type: "plain_text",
                  text: eventData.templateName,
                  emoji: true,
                },
                value: eventData.id,
                incidentType: eventData.incidentType,
              });
            } else {
              existingTpl.text = {
                type: "plain_text",
                text: eventData.templateName,
                emoji: true,
              };
              existingTpl.incidentType = eventData.incidentType;
            }
          } else
            this.handleBotAccess(
              eventData.teamId,
              eventData.createdby,
              true,
              true,
            );
        } else {
          if (teamObj) {
            teamObj?.details?.incidents?.push({
              label: eventData.eventname,
              value: eventData.id,
            });
          } else
            this.handleBotAccess(
              eventData.teamId,
              eventData.createdby,
              true,
              false,
              true,
            );
        }
      });

      return Promise.resolve();
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  // async getLastRunAtTime(eventId) {
  //   const subEventDataDirPath = path.join(__dirname, "//Data");
  //   const subEventFilePath = `${subEventDataDirPath}/subEventsQueue.json`;
  //   let allSubEventData = parse(readFileSync(subEventFilePath, "utf8"));
  //   let subEventDataObj = allSubEventData.subEvents.find(
  //     (e) => e.eid === eventId
  //   );
  //   let runAt = null;
  //   if (subEventDataObj != null && subEventDataObj.lastRunAt != null) {
  //     runAt = subEventDataObj.lastRunAt;
  //   }
  //   return Promise.resolve(runAt);
  // },
  getIncidentNameHeader(incName) {
    return {
      type: "header",
      text: {
        type: "plain_text",
        text:
          incName.length > 150 ? `${incName.substring(0, 147)}...` : incName,
        emoji: true,
      },
    };
  },
  async getIncidentDashboardEventSection(
    eventData,
    bot_access_token,
    workspaceAllUsers,
    isIncidentClosed,
    userRealName,
    teamId = null,
    teamObj = null,
  ) {
    let runAt = null;
    if (eventData.eventType == "recurring") {
      //runAt = await this.getLastRunAtTime(eventData.id);
      runAt = eventData.lastRunAt;
    }

    var result = await this.getIncidentResult(
      eventData,
      bot_access_token,
      runAt,
      workspaceAllUsers,
      teamId,
      teamObj,
    );

    // Get incident type (1 = Safety Check, 2 = Safety Alert)
    let incidentType = eventData?.incidentType;
    if (incidentType === undefined || incidentType === null) {
      incidentType = 1; // default
    } else {
      incidentType = parseInt(incidentType) || 1;
    }

    const membersSafe = result.membersSafe.length;
    const membersUnsafe = result.membersUnsafe.length;
    const membersNotResponded = result.membersNotResponded.length;
    // For Safety Alert (type 2): delivery status counts
    const membersNotDelivered = result.membersNotDelivered?.length || 0;
    const membersDelivered = result.membersDelivered?.length || 0;

    // Calculate total members count based on incident type
    let membersCount;
    if (
      (incidentType >= 2 && incidentType <= 5) ||
      incidentType == 2 ||
      incidentType == 3 ||
      incidentType == 4 ||
      incidentType == 5
    ) {
      membersCount = membersNotDelivered + membersDelivered;
    } else {
      membersCount = membersSafe + membersUnsafe + membersNotResponded;
    }

    const createdDate = new Date(eventData.createddate);
    const monthName = createdDate.toLocaleString("default", { month: "long" });
    const creatdDate = createdDate.getDate();
    const createdYear = createdDate.getFullYear();
    const startOn = `${monthName} ${creatdDate}, ${createdYear}`;
    //const responseRate = (membersCount == 0) ? '' : Math.round(((membersSafe + membersUnsafe) / membersCount) * 100) + "%";

    //let responseMemberCount = 1;
    //if(eventData.selectedUsersIncResponse != null && eventData.selectedUsersIncResponse.length > 0){
    //  responseMemberCount += eventData.selectedUsersIncResponse.length;
    //}

    let incStatus = isIncidentClosed
      ? "Closed"
      : eventData.isDraft
        ? "Draft"
        : "In progress";
    const statusJson = {
      block_id: `event_section_${eventData.id}`,
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `*${incStatus}* | Started on ${startOn}`,
          verbatim: false,
        },
      ],
    };
    // Create buttons based on incident type
    let buttonElements = [];

    if (
      (incidentType >= 2 && incidentType <= 5) ||
      incidentType == 2 ||
      incidentType == 3 ||
      incidentType == 4 ||
      incidentType == 5
    ) {
      // For types 2, 3, 4, 5: show delivery status buttons
      buttonElements = [
        {
          type: "button",
          style: "danger",
          text: {
            type: "plain_text",
            text: `Not Delivered (${membersNotDelivered})`,
            emoji: true,
          },
          value: `viewNotDeliveredDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:1:${eventData.id}:${bot_access_token}`,
        },
        {
          type: "button",
          text: {
            type: "plain_text",
            text: `Delivery in progress (${membersNotDelivered})`,
            emoji: true,
          },
          value: `viewDeliveryInProgressDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:2:${eventData.id}:${bot_access_token}`,
        },
        {
          type: "button",
          style: "primary",
          text: {
            type: "plain_text",
            text: `Delivered (${membersDelivered})`,
            emoji: true,
          },
          value: `viewDeliveredDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:3:${eventData.id}:${bot_access_token}`,
        },
        {
          type: "button",
          text: {
            type: "plain_text",
            text: `All (${membersCount})`,
          },
          value: `viewAllIncidentDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:4:${eventData.id}:${bot_access_token}`,
        },
      ];
    } else {
      // For Safety Check (type 1): show response status buttons
      buttonElements = [
        {
          type: "button",
          style: "danger",
          text: {
            type: "plain_text",
            text: `${
              teamObj.details.safetyCheckButtonText.AssistanceBtnText
                ? teamObj.details.safetyCheckButtonText.AssistanceBtnText
                : "Need Assistance"
            } (${membersUnsafe})`,
            emoji: true,
          },
          value: `viewNeedAssistanceIncidentDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:1:${eventData.id}:${bot_access_token}`,
        },
        {
          type: "button",
          text: {
            type: "plain_text",
            text: `Not Responded (${membersNotResponded})`,
            emoji: true,
          },
          value: `viewNotResponseIncidentDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:2:${eventData.id}:${bot_access_token}`,
        },
        {
          type: "button",
          style: "primary",
          text: {
            type: "plain_text",
            text: `${
              teamObj.details.safetyCheckButtonText.SafeBtnTxt
                ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                : "Safe"
            } (${membersSafe})`,
            emoji: true,
          },
          value: `viewSafeIncidentDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:3:${eventData.id}:${bot_access_token}`,
        },
        {
          type: "button",
          text: {
            type: "plain_text",
            text: `All (${membersCount})`,
          },
          value: `viewAllIncidentDetails__${eventData.eventname}__${eventData.timeZone}`,
          action_id: `incidentDashboardActionPopup:4:${eventData.id}:${bot_access_token}`,
        },
      ];
    }

    const responseJson = {
      type: "actions",
      elements: buttonElements,
    };
    // const responseJson = {
    //   type: "button",
    //   text: {
    //     type: "plain_text",
    //     text: ":red_circle:Need Assistance",
    //   },
    //   value: "viewNeedAssistanceIncidentDetails",
    //   action_id: `incidentDashboardAction:${eventData.id}`,
    // };
    // const responseJson = {
    //   type: "context",
    //   elements: [
    //     {
    //       type: "image",
    //       image_url:
    //         "https://a.slack-edge.com/production-standard-emoji-assets/14.0/google-small/1f534.png",
    //       alt_text: "",
    //     },
    //     {
    //       type: "mrkdwn",
    //       text: ` Need Assistance:  ${membersUnsafe} |`,
    //       verbatim: false,
    //     },
    //     {
    //       type: "image",
    //       image_url:
    //         "https://a.slack-edge.com/production-standard-emoji-assets/14.0/google-small/1f7e1.png",
    //       alt_text: "",
    //     },
    //     {
    //       type: "mrkdwn",
    //       text: `Not Responded: ${membersNotResponded} |`,
    //       verbatim: false,
    //     },

    //     {
    //       type: "image",
    //       image_url:
    //         "https://a.slack-edge.com/production-standard-emoji-assets/14.0/google-small/1f7e2.png",
    //       alt_text: "",
    //     },
    //     {
    //       type: "mrkdwn",
    //       text: `Safe: ${membersSafe}`,
    //       verbatim: false,
    //     },
    //     // {
    //     //   type: "mrkdwn",
    //     //   text: `:red_circle: Need Assistance:  ${membersUnsafe} | :large_yellow_circle: Not Responded: ${membersNotResponded} | :large_Green_circle: Safe: ${membersSafe}`,
    //     //   verbatim: false,
    //     // },
    //   ],
    // };

    const createdByJson = {
      type: "context",
      elements: [
        {
          type: "mrkdwn",
          text: `Created by *${userRealName}*`,
          verbatim: false,
        },
      ],
    };

    return {
      statusJson: statusJson,
      responseJson: responseJson,
      createdByJson: createdByJson,
    };
  },
  getDashboardActionBtnJson(
    eventId,
    isClose,
    eventname,
    isDraft,
    timeZone,
    incidentType = 1,
  ) {
    const detilaBtnJson = {
      type: "button",
      text: {
        type: "plain_text",
        text: "Show Details",
      },
      value: "viewIncDetails",
      action_id: `incidentDashboardAction:1:${eventId}`,
    };
    const actionBtnsBlock = {
      block_id: `action_block_${eventId}`,
      type: "actions",
      elements: [],
    };
    if (isDraft) {
      const copyBtnJson = {
        type: "button",
        text: {
          type: "plain_text",
          text: "Edit",
        },
        value: "editIncident",
        action_id: `editIncident:${eventId}`,
      };
      actionBtnsBlock.elements.push(copyBtnJson);
    } else if (isClose) {
      const reopenBtnJson = {
        type: "button",
        text: {
          type: "plain_text",
          text: "Reopen",
        },
        confirm: {
          title: {
            type: "plain_text",
            text: "Reopen Incident?",
          },
          text: {
            type: "mrkdwn",
            text: "Are you sure you want to reopen this incident?",
          },
          deny: {
            type: "plain_text",
            text: "Cancel",
          },
          confirm: {
            type: "plain_text",
            text: "Reopen Incident",
          },
        },
        value: `reopenIncident_${eventname}`,
        action_id: `closeOrOpenIncident:${eventId}`,
      };
      const deleteBtnJson = {
        type: "button",
        text: {
          type: "plain_text",
          text: "Delete",
        },
        confirm: {
          title: {
            type: "plain_text",
            text: "Delete Incident?",
          },
          text: {
            type: "mrkdwn",
            text: "Are you sure you want to delete this incident?",
          },
          deny: {
            type: "plain_text",
            text: "Cancel",
          },
          confirm: {
            type: "plain_text",
            text: "Delete Incident",
          },
        },
        value: "deleteIncident",
        action_id: `deleteIncident:${eventId}`,
      };
      actionBtnsBlock.elements.push(reopenBtnJson);
      actionBtnsBlock.elements.push(deleteBtnJson);
    } else {
      const copyBtnJson = {
        type: "button",
        text: {
          type: "plain_text",
          text: "Copy",
        },
        value: "copyIncident",
        action_id: `copyIncident:${eventId}`,
      };
      const closeBtnJson = {
        type: "button",
        text: {
          type: "plain_text",
          text: "Close",
        },
        confirm: {
          title: {
            type: "plain_text",
            text: "Close Incident?",
          },
          text: {
            type: "mrkdwn",
            text: "Are you sure you want to close this incident?",
          },
          deny: {
            type: "plain_text",
            text: "Cancel",
          },
          confirm: {
            type: "plain_text",
            text: "Close Incident",
          },
        },
        value: `closeIncident_${eventname}`,
        action_id: `closeOrOpenIncident:${eventId}`,
      };
      const resendBtnJson = {
        type: "button",
        text: {
          type: "plain_text",
          text: "Resend",
        },
        confirm: {
          title: {
            type: "plain_text",
            text: "Resend safety check?",
          },
          text: {
            type: "mrkdwn",
            text: "Are you sure you want to resend this message to the user(s) that have not responded?",
          },
          deny: {
            type: "plain_text",
            text: "Cancel",
          },
          confirm: {
            type: "plain_text",
            text: "Resend Incident",
          },
        },
        value: `resendIncident_${eventname}`,
        action_id: `ResendIncident:${eventId}`,
      };
      actionBtnsBlock.elements.push(copyBtnJson);
      actionBtnsBlock.elements.push(closeBtnJson);
      // Only show Resend button for Safety Check (type 1), not for Safety Alert (type 2)
      if (incidentType === 1 || incidentType == 1) {
        actionBtnsBlock.elements.push(resendBtnJson);
      }
      actionBtnsBlock.elements.push({
        type: "button",
        text: {
          type: "plain_text",
          text: "Export Spreadsheet",
          emoji: true,
        },
        value: `exportIncident:_:${eventname}:_:${timeZone}`,
        action_id: `exportIncident:${eventId}`,
      });
    }
    return actionBtnsBlock;
  },
  async viewIncidentDashboardTileStyle(
    userId,
    channelId,
    formData,
    bot_access_token,
    eventIndex,
    ts,
    teamId = null,
    teamObj = null,
  ) {
    const count = await slackapi.getEventCount(teamId);
    let allEventData = await slackapi.getAllEventByIndexId(teamId, eventIndex);
    //   .then(async (allEventData) => {
    allEventData = allEventData.filter((e) => !e.isTemplate);
    if (allEventData.length == 0) {
      const noIncblocks = [
        {
          type: "section",
          text: {
            type: "mrkdwn",
            text: ":wave: Hello! You do not have any incident running at the moment!!!",
          },
        },
      ];
      if (ts != null && ts.length > 0) {
        this.updateBlockMsg(channelId, noIncblocks, ts, teamObj);
      } else {
        this.postBlockMsgToChannel(channelId, noIncblocks, teamObj);
      }
      return Promise.resolve();
    }

    if (count == Number(eventIndex)) {
      eventIndex -= 2;
    }

    let blocks = null;
    const divider = {
      type: "divider",
    };
    const previousIndex = Number(eventIndex);
    if (count > 0 && Number(eventIndex) < count) {
      let eventCount = 1;
      let eventNum = 1;
      if (eventIndex > 1) {
        eventNum = Number(eventIndex) + 1;
      }
      for (let i = 0; i < allEventData.length; i++) {
        if (eventCount > 2) {
          break;
        }

        let eventData = allEventData[i];
        if (blocks == null) {
          blocks = [
            {
              type: "header",
              text: {
                type: "plain_text",
                text: "Incident List",
                emoji: true,
              },
            },
            {
              type: "divider",
            },
          ];
        }

        const isIncidentClosed =
          eventData.isIncidentClosed != null && eventData.isIncidentClosed;
        const isDraft = eventData.isDraft != null && eventData.isDraft;
        // Get incident type (1 = Safety Check, 2 = Safety Alert)
        let incidentType = eventData?.incidentType;
        if (incidentType === undefined || incidentType === null) {
          incidentType = 1; // default
        } else {
          incidentType = parseInt(incidentType) || 1;
        }

        const actionBtnsBlock = this.getDashboardActionBtnJson(
          eventData.id,
          isIncidentClosed,
          eventData.eventname,
          eventData.isDraft,
          eventData.timeZone,
          incidentType,
        );

        let usrData = teamObj?.details?.teamMembers?.teamMembers?.filter(
          (user) => user.userId == eventData.createdby,
        );
        const userRealName = usrData?.length ? usrData[0].userName : "";
        const incidentTypeLabelMap = {
          1: "Safety Check",
          2: "Safety Alert",
          3: "Important Bulletin",
          4: "Travel Advisory",
          5: "Stakeholder Notice",
        };
        const incidentTypeLabel =
          incidentTypeLabelMap[incidentType] || "Safety Check";
        const eventName =
          `${eventNum}. ${incidentTypeLabel}: ${eventData.eventname} ` +
          (eventData.eventType == "recurring" ? "(recurring)" : "");
        const incNameHeader = this.getIncidentNameHeader(eventName);
        const eventSectionData = await this.getIncidentDashboardEventSection(
          eventData,
          bot_access_token,
          null,
          isIncidentClosed,
          userRealName,
          teamId,
          teamObj,
        );
        blocks.push(incNameHeader);
        blocks.push(eventSectionData.statusJson);
        if (!eventData.isDraft) blocks.push(eventSectionData.responseJson);
        blocks.push(eventSectionData.createdByJson);
        blocks.push(actionBtnsBlock);
        //blocks.push(createdBy);
        //blocks.push(divider);

        eventCount++;
        eventIndex++;
        eventNum++;
      }
    }
    if (blocks != null) blocks.push(divider);
    if (blocks != null) {
      if (count > 2) {
        const actionBtn = {
          block_id: "block_previous_next",
          type: "actions",
          elements: [],
        };
        blocks.push(actionBtn);

        if (eventIndex > 2) {
          const previousIncidentBtnObj = {
            type: "button",
            text: {
              type: "plain_text",
              text: "<< Previous",
              emoji: true,
            },
            value: "previousIncident",
            action_id: `incidentDashboardAction:${previousIndex - 2}`,
          };
          actionBtn.elements.push(previousIncidentBtnObj);
        }

        if (Number(eventIndex) < count) {
          const moreIncidentBtnObj = {
            type: "button",
            text: {
              type: "plain_text",
              text: "Next >>",
              emoji: true,
            },
            value: "moreIncident",
            action_id: `incidentDashboardAction:${eventIndex}`,
          };
          actionBtn.elements.push(moreIncidentBtnObj);
        }
      }

      if (ts != null && ts.length > 0) {
        this.updateBlockMsg(channelId, blocks, ts, teamObj);
      } else {
        this.postBlockMsgToChannel(channelId, blocks, teamObj);
      }
    }
    //});

    return Promise.resolve();
  },
  async ViewDashboard(
    userId,
    channelId,
    formData,
    respond,
    teamId,
    displayStyle = null,
    eventIndex = 0,
    ts = null,
    openInModel = false,
    triggerId = null,
    botAccessToken = null,
    log,
    actionValue = "viewIncDetails",
    teamObj = null,
  ) {
    try {
      if (!botAccessToken)
        botAccessToken = teamObj?.details?.companyDetails?.bot_access_token;

      if (displayStyle == "tile") {
        this.viewIncidentDashboardTileStyle(
          userId,
          channelId,
          formData,
          botAccessToken,
          eventIndex,
          ts,
          teamId,
          teamObj,
        );
      } else {
        // TODO: attach event id to the formdata instead of eventname
        let EventIDData = formData.IncidentList.split(":");
        let eventData = await slackapi.getEventData(EventIDData[1]);
        let runAt = null;
        if (eventData.eventType == "recurring") {
          //runAt = await this.getLastRunAtTime(eventId);
          runAt = eventData.lastRunAt;
        }

        await this.viewOneTimeEventDashboard(
          eventData,
          channelId,
          botAccessToken,
          null,
          runAt,
          false,
          openInModel,
          triggerId,
          log,
          teamId,
          actionValue,
          teamObj,
        );
      }

      return Promise.resolve();
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },

  async getIncidentDetailsEventData(
    eventId,
    actionValue,
    teamId,
    teamObj,
    botAccessToken,
  ) {
    const getalledata = await slackapi.getEventData(eventId, teamId);
    const newSafetyAlertActions = [
      "viewNotDeliveredDetails",
      "viewDeliveryInProgressDetails",
      "viewDeliveredDetails",
    ];
    let eventData;

    if (actionValue === "viewAllIncidentDetails") {
      const incidentType = getalledata.incidentType || 1;

      if (
        (incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5
      ) {
        const fullEventData = await slackapi.getEventData(eventId, teamId);
        eventData = [
          {
            ...fullEventData,
            incidentType: incidentType,
          },
        ];
      }
    }

    if (!eventData && newSafetyAlertActions.includes(actionValue)) {
      const fullEventData = await slackapi.getEventData(eventId, teamId);
      const formattedMembers = [];

      if (fullEventData.members && Array.isArray(fullEventData.members)) {
        const filteredMembers = fullEventData.members.filter((member) => {
          const messagedelivered = member.messagedelivered || false;
          const isDelivered =
            messagedelivered === true || messagedelivered === "true";

          if (
            actionValue === "viewNotDeliveredDetails" ||
            actionValue === "viewDeliveryInProgressDetails"
          ) {
            return !isDelivered;
          } else if (actionValue === "viewDeliveredDetails") {
            return isDelivered;
          }
          return false;
        });

        await Promise.all(
          filteredMembers.map(async (member) => {
            let responseDate = "";
            let resp_via = "";

            if (
              fullEventData.eventType === "recurring" &&
              member.recurrResponse
            ) {
              const runAt = fullEventData.lastRunAt;
              const recurrResp = member.recurrResponse.find(
                (r) => r.runAt === runAt,
              );
              if (recurrResp) {
                responseDate = recurrResp.msgTimeStamp || "";
                resp_via = recurrResp.responseMetadata ? "SLACK" : "";
              }
            } else if (
              member.responseMetadata &&
              typeof member.responseMetadata === "string"
            ) {
              try {
                const metadata = JSON.parse(member.responseMetadata);
                responseDate = metadata.msgTimeStamp || "";
                resp_via = "SLACK";
              } catch (e) {
                responseDate = "";
                resp_via = "";
              }
            } else if (
              member.responseMetadata &&
              member.responseMetadata.msgTimeStamp
            ) {
              responseDate = member.responseMetadata.msgTimeStamp || "";
              resp_via = "SLACK";
            }

            let memberName = "";
            if (typeof member.username === "string") {
              memberName = member.username;
            } else if (member.username && member.username.userName) {
              memberName = member.username.userName;
            } else {
              if (teamObj?.details?.teamMembers?.teamMembers) {
                const teamMember =
                  teamObj.details.teamMembers.teamMembers.find(
                    (tm) => tm.userId === member.userid,
                  );
                if (teamMember) {
                  memberName = teamMember.userName;
                }
              }
              if (!memberName && botAccessToken && member.userid) {
                try {
                  memberName = await this.getUserInformation(
                    botAccessToken,
                    member.userid,
                  );
                } catch (e) {
                  console.log("Error getting user info:", e);
                }
              }
              if (!memberName) {
                memberName = member.userid || "Unknown";
              }
            }

            let formattedMemberName = memberName;
            if (member.userid && member.userid.indexOf("External") == -1) {
              formattedMemberName = `${memberName} (<@${member.userid}>)`;
            }

            formattedMembers.push(
              formattedMemberName + "$$$" + responseDate + "$$$" + resp_via,
            );
          }),
        );
      }

      eventData = [
        {
          members: formattedMembers.join(","),
          eventname: fullEventData.eventname,
          needAssisstanceMembers: "",
          safeMembers: "",
          unsafeMembers: "",
          incidentType: getalledata.incidentType,
        },
      ];
    }

    if (!eventData) {
      eventData = await slackapi.getEventDataByStatus(eventId, actionValue);
      if (eventData && !Array.isArray(eventData)) {
        eventData = [eventData];
      }
      if (eventData && eventData[0]) {
        eventData[0].incidentType = getalledata.incidentType;
      }
    }

    return eventData;
  },

  async refreshIncidentDetailsModal(payload, teamObj, paginationAction) {
    try {
      let metadata = {};
      try {
        metadata = JSON.parse(payload.view.private_metadata || "{}");
      } catch (e) {
        return;
      }

      const action = payload.actions?.[0];
      if (!action || !metadata.eventId) {
        return;
      }

      const categoryKey = action.action_id.split(":").slice(1).join(":");
      const visibleCounts = {
        ...(metadata.visibleCounts || {}),
      };
      const currentCount =
        visibleCounts[categoryKey] ?? this.INCIDENT_DETAILS_PAGE_SIZE;

      if (paginationAction === "showMore") {
        visibleCounts[categoryKey] =
          currentCount + this.INCIDENT_DETAILS_PAGE_SIZE;
      } else if (paginationAction === "showAll") {
        visibleCounts[categoryKey] = this.INCIDENT_DETAILS_SHOW_ALL;
      } else if (paginationAction === "showLess") {
        visibleCounts[categoryKey] = this.INCIDENT_DETAILS_PAGE_SIZE;
      }

      const teamId = payload.team.id;
      const botAccessToken =
        teamObj?.details?.companyDetails?.bot_access_token;
      const eventData = await this.getIncidentDetailsEventData(
        metadata.eventId,
        metadata.actionValue,
        teamId,
        teamObj,
        botAccessToken,
      );

      await this.viewOneTimeEventDashboardByType(
        eventData,
        payload.channel?.id || "",
        true,
        null,
        metadata.actionValue,
        metadata.eventName,
        teamObj,
        payload.view.id,
        metadata.eventTimezone || "America/New_York",
        {
          eventId: metadata.eventId,
          incidentList: metadata.incidentList,
          visibleCounts,
        },
      );
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },

  async ViewDashboardStatusByType(
    userId,
    channelId,
    formData,
    respond,
    teamId,
    displayStyle = null,
    eventIndex = 0,
    ts = null,
    openInModel = false,
    triggerId = null,
    botAccessToken = null,
    log,
    actionValue = "viewIncDetails",
    eventName = "",
    teamObj = null,
    viewId,
    eventTimezone = "America/New_York",
  ) {
    try {
      if (!botAccessToken) {
        const teamObj = await slackapi.getCompaniesData(teamId, userId);
        botAccessToken = teamObj?.details?.companyDetails?.bot_access_token;
      }
      {
        // TODO: attach event id to the formdata instead of eventname
        let EventIDData = formData.IncidentList.split(":");
        let eventId = EventIDData[1];
        let getalledata = await slackapi.getEventData(eventId, teamId);
        const eventData = await this.getIncidentDetailsEventData(
          eventId,
          actionValue,
          teamId,
          teamObj,
          botAccessToken,
        );

        this.viewOneTimeEventDashboardByType(
          eventData,
          channelId,
          openInModel,
          triggerId,
          actionValue,
          eventName,
          teamObj,
          viewId,
          eventTimezone,
          {
            eventId,
            incidentList: formData.IncidentList,
            visibleCounts: this.getDefaultIncidentDetailsVisibleCounts(
              getalledata.incidentType || 1,
              actionValue,
            ),
          },
        );
      }

      return Promise.resolve();
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },

  async deleteEvent(
    channelId,
    formData,
    TeamId,
    UserId,
    botAccessToken,
    eId,
    isFromDashboard = false,
    teamObj = null,
  ) {
    let isDeleted = true;
    try {
      // TODO: attach event id to the formdata instead of eventname
      let eventId = "";
      if (formData != null) {
        eventId = formData.IncidentList;
      } else if (eId != null) {
        eventId = eId;
      }
      if (eventId == "--Select an Incident--") {
        this.postMsgToChannel(
          channelId,
          `:no_entry_sign: You do not have any incident running at the moment!!!`,
          null,
          teamObj,
        );
        return;
      }
      let { eventname } = await slackapi.getEventData(eventId);

      slackapi
        .deleteEventData(eventId)
        .then(() => {
          if (!isFromDashboard) {
            this.postMsgToChannel(
              channelId,
              `:white_check_mark: The Incident *'${eventname}'* has been deleted successfully.`,
              null,
              teamObj,
            );
            bot.handleDirectMessage(
              UserId,
              channelId,
              botAccessToken,
              TeamId,
              teamObj,
            );
            this.handleBotAccess(TeamId, UserId, true, false, true);
          }
        })
        .catch(() => {
          this.postMsgToChannel(
            channelId,
            `:no_entry_sign: Error occurred while deleting Incident *'${eventname}'*.`,
            null,
            teamObj,
          );
        });
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
    return isDeleted;
  },
  async handleAppUnInstall(team_id) {
    let companyData = await slackapi.getCompaniesData(team_id, "");
    companyData.isDisabled = true;
    slackapi.updateCompanyData(
      companyData,
      companyData.user_id,
      team_id,
      companyData.bot_access_token,
    );
    this.teamDetails = this.teamDetails?.filter((details) => {
      return details.teamId != team_id;
    });
    return Promise.resolve();
  },
  async logs(messages, args) {
    try {
      const writeLog = false;
      if (!writeLog) {
        return;
      }
      appendFile(
        filePath,
        "\n\n" + messages + JSON.stringify(args),
        function (err) {},
      );
    } catch (ex) {
      //log
    }
  },
  async confirmAnnouncement(
    eventId,
    userId,
    actionValue,
    channelId,
    teamId,
    isRecurrEvent,
    payload,
    teamObj,
    viewId,
  ) {
    try {
      let compData = teamObj?.details?.companyDetails;
      //if (!compData?.bot_access_token)
      compData = await slackapi.getCompaniesData(teamId, userId);
      const { team_name, bot_access_token } = compData;
      let eventData = await slackapi.getEventData(eventId);

      try {
        // Validate eventData - check if null, undefined, or has no properties
        if (!eventData || Object.keys(eventData || {}).length === 0) {
          console.error(
            "Error: eventData is null, undefined, or empty. eventId:",
            eventId,
          );
          try {
            await teamObj?.details?.web.chat.postMessage({
              channel: channelId,
              text: "Something went wrong — your safety check could not be sent. Please try again.",
            });
          } catch (err) {
            console.error("Error sending error message to user:", err);
          }
          errorNotifyMailServer.sendEmail(
            "Error",
            this.workspace_name,
            this.userId,
            "Event data is not found",
          );
          return "";
        }
      } catch (err) {
        console.error(
          "Error in checking the eventData from DB in confirmAnnouncement:",
          err,
        );
        errorNotifyMailServer.sendEmail(
          err,
          this.workspace_name,
          this.userId,
          "Error in checking the eventData from DB in confirmAnnouncement",
        );
      }
      console.log({ team_name, bot_access_token, compData });
      let action = actionValue;
      let lincensedUsers = teamObj?.details?.teamMembers?.teamMembers || [];
      lincensedUsers = lincensedUsers.filter(
        (user) => user.haS_LICENSE && user.haS_LICENSE.toLowerCase() === "true",
      );
      actionValue = action.split("_")[0];
      let myData = "";
      if (action.split("_")[1])
        myData = action
          .split("_")[1]
          .replaceAll("&lt;", "<")
          .replaceAll("&gt;", ">")
          .replaceAll("&amp;lt;", "<")
          .replaceAll("&amp;gt;", ">");

      if (actionValue === "DoNothing") {
        return "";
      } else if (actionValue === "sendToAdmin") {
        await slackapi.saveEventAsDraft(eventData.id, 0, userId, teamObj);
        let {
          allowGuestUsers,
          allowConsultants,
          filterMembersByChannnel,
          eventMembers,
          members,
        } = eventData;
        // eventMembers = eventMembers.filter(
        //   (user) => lincensedUsers.some((u) => u.userId === user)
        // );
        let selectedChannelMembers = [];
        let selectedMembers = [];
        let eventAllMembers = [];
        let isSentToAll = true;
        let allchanneluser = [];
        let allChannelusercount = "";
        let allCountryCityusercount = "";
        // if channels are selected
        //   if (selectedChannels && selectedChannels.length > 0) {
        // add all member from selected channels and remove out duplicate members
        let logText = "log for usercount in confirmAnnouncement function. \n";
        try {
          if (filterMembersByChannnel && filterMembersByChannnel.length > 0) {
            isSentToAll = false;
            logText +=
              "filterMembersByChannnel present " +
              filterMembersByChannnel +
              ". \n";
            try {
              var AllTeamMembersData = await slackapi.getTeamMembers(teamId);
            } catch (ex) {
              AllTeamMembersData = teamObj?.details?.teamMembers;
            }
            const mergedRes = await this.fetchMergedChannelMembers(
              teamObj.teamId,
              filterMembersByChannnel,
              teamObj?.details?.companyDetails?.bot_access_token
            );
            allchanneluser = mergedRes.mergedUsers;
            console.log({ allchanneluser });
            try {
              // High-signal debug: per channel db/slack/merged counts
              logText += `channel member debugCounts: ${JSON.stringify(mergedRes.debugCounts)}. \n`;
            } catch (e) {}
            
            let ChannelUserCount = await this.getChannelUserCounts(
              teamObj.teamId,
              eventData.filterMembersByChannnel,
              allchanneluser,
              teamObj?.details?.companyDetails?.bot_access_token,
            );
            const channeltext = (Channeldata) => {
              return Channeldata.map((item) => item.label).join("\n");
            };
            allChannelusercount = `${channeltext(ChannelUserCount)}`;
            if (Array.isArray(allchanneluser) && allchanneluser.length) {
              logText +=
                "members got from allchanneluser: " +
                allchanneluser.length +
                ". \n";

              const teamMembersList =
                AllTeamMembersData?.teamMembers || AllTeamMembersData || [];

              // Store channel users per channel before licensed filtering
              const channelUsersMap = {};

              // Create a map of channelId to channelName from ChannelUserCount
              const channelInfoMap = {};
              if (Array.isArray(ChannelUserCount)) {
                ChannelUserCount.forEach((ch) => {
                  channelInfoMap[ch.channelId] = {
                    channelName: ch.channelName,
                    expectedCount: ch.count,
                  };
                });
              }

              for (const userMeta of allchanneluser) {
                const memberId = userMeta?.user_id;
                if (!memberId) {
                  continue;
                }

                const exists = teamMembersList.some(
                  (user) => user.userId == memberId,
                );

                if (exists) {
                  selectedChannelMembers.push(memberId);

                  // Track users per channel
                  const channelId =
                    userMeta?.channel_id || userMeta?.team_channel_id;
                  const channelInfo = channelInfoMap[channelId];
                  const channelName =
                    channelInfo?.channelName || `#${channelId}` || "Unknown";

                  if (!channelUsersMap[channelId]) {
                    channelUsersMap[channelId] = {
                      channelId,
                      channelName,
                      userIds: [],
                    };
                  }
                  channelUsersMap[channelId].userIds.push(memberId);
                }
              }

              // Store channel users map for later count calculation
              eventData._channelUsersMap = channelUsersMap;

              logText +=
                "channel members after comparing with DB users: " +
                selectedChannelMembers.length +
                ". \n";
            }
            selectedChannelMembers = [...new Set(selectedChannelMembers)];
            eventAllMembers = [...eventAllMembers, ...selectedChannelMembers];
            logText +=
              "eventAllMembers in then part " + eventAllMembers.length + ". \n";
          }
        } catch (ex) {
          console.log(ex);
        }

        //   }

        // if individual members are selected
        let selectedIndividualUsers = [];
        if (eventMembers && eventMembers.length > 0) {
          isSentToAll = false;
          logText += "eventMembers present " + eventMembers.length + ". \n";
          selectedMembers = [...new Set(eventMembers)];
          // Store individual selected users before licensed filtering
          selectedIndividualUsers = [...selectedMembers];
          // filter out createdby user
          // if (selectedMembers.length > 0) {
          //   selectedMembers = selectedMembers.filter((user) => user !== userId);
          // }

          eventAllMembers = [...eventAllMembers, ...selectedMembers];
          logText +=
            "eventAllMembers after adding individual eventMembers " +
            eventAllMembers.length +
            ". \n";
        }
        // Store individual users for later count formatting
        eventData._selectedIndividualUsers = selectedIndividualUsers;
        let workspaceAllUsers = [];
        if (isSentToAll) {
          logText += "isSentToAll true. \n";
          let objUserData = teamObj?.details?.teamMembers;
          if (
            objUserData &&
            objUserData.teamMembers &&
            objUserData.teamMembers.length
          ) {
            workspaceAllUsers =
              objUserData && objUserData.teamMembers
                ? objUserData.teamMembers.map((user) => user.userId)
                : [];
            logText +=
              "objUserData.teamMembers present - count is " +
              workspaceAllUsers.length +
              ". \n";
          } else {
            workspaceAllUsers =
              workspaceAllUsersData != null
                ? workspaceAllUsersData
                : await this.getUserList(bot_access_token, allowGuestUsers);
            logText +=
              "objUserData.teamMembers absent - users taken from getUserList - count is " +
              workspaceAllUsers.length +
              ". \n";
          }
        } else {
          // remove user ids if found common between selectd users and selectd channel users
          workspaceAllUsers = [...new Set(eventAllMembers)];
          logText +=
            "isSentToAll false.\n eventAllMembers used - count is " +
            workspaceAllUsers.length +
            ". \n";
        }
        // Check for truthy values and non-empty strings
        const hasCountryFilter = eventData.filterByCountry && eventData.filterByCountry.trim() !== "";
        const hasCityFilter = eventData.filterByCity && eventData.filterByCity.trim() !== "";
        if (
          hasCountryFilter ||
          hasCityFilter ||
          !eventData.allowConsultants
        ) {
          let filterStr = "teamId=" + eventData.teamId;
          filterStr += hasCountryFilter
            ? "&country=" + eventData.filterByCountry
            : "";
          filterStr += hasCityFilter
            ? "&city=" + eventData.filterByCity
            : "";

          let users = await slackapi.getFilteredTeamMembers(filterStr);
          if (hasCountryFilter || hasCityFilter) {
            let userIds = users.Table.map((u) => u.USR_ID);
            // Store country/city user IDs before licensed filtering for count comparison
            let countryCityUserIds = [...userIds];
            if (isSentToAll) {
              workspaceAllUsers = userIds;
            } else {
              workspaceAllUsers = workspaceAllUsers.concat(userIds);
              workspaceAllUsers = [...new Set(workspaceAllUsers)];
            }
            // Store country/city info for later count formatting
            eventData._countryCityFilteredUsers = countryCityUserIds;
          }
          if (!eventData.allowConsultants) {
            workspaceAllUsers = workspaceAllUsers.filter(
              (wu) => !users.Table1.some((u) => u.USR_ID == wu),
            );
          }
        }
        workspaceAllUsers = workspaceAllUsers.filter((user) =>
          lincensedUsers.some((u) => u.userId === user),
        );

        let updatedEventData = await this.updateMembersIntoEventData(
          eventData,
          workspaceAllUsers,
          userId,
          false,
          teamObj,
        );
        const incidentTypeValue =
          eventData?.incidentType !== null &&
          eventData?.incidentType !== undefined
            ? parseInt(eventData.incidentType) || 1
            : 1;
        const incidentTypeLabelMap = {
          1: "safety check",
          2: "safety alert",
          3: "important bulletin",
          4: "travel advisory",
          5: "stakeholder notice",
        };
        const incidentTypeLabel =
          incidentTypeLabelMap[incidentTypeValue] || "safety check";
        const preMsgAttchment = [
          {
            blocks: [
              {
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `Thanks! Your ${incidentTypeLabel} message will be sent to *${workspaceAllUsers.length} users.*`,
                },
              },
            ],
            fallback: `${eventData.eventname}`,
          },
        ];

        const preMsgResponse = await this.postMsgToChannel(
          channelId,
          `Incident Message:\n`,
          preMsgAttchment,
          teamObj,
        );
        this.writeFile(
          "log after preMSGResponse for Inc - " +
            eventData.eventname +
            " - " +
            eventData.id +
            "\n",
          logText,
        );
        if (eventData.teamId == "") eventData.teamId = teamId;
        if (eventData?.members?.length > 0) {
          if (!isRecurrEvent) {
            eventData = {
              ...eventData,
              dashboardMetadata: { msgTimeStamp: null },
            };
            try {
              //If user has selected "Send safety check via SMS  then only we sent it"
              if (
                !compData.sendSMS ||
                compData.sendOgMsgVia.toLocaleLowerCase().indexOf("sms") != -1
              ) {
                this.handleUserSMS(
                  teamId,
                  eventData.eventname,
                  compData,
                  workspaceAllUsers,
                  eventData.id
                );
              }
            } catch (err) {
              console.log(err);
            }
            try {
              //If user has selected "Send safety check via SMS  then only we sent it"
              if (
                eventData.incidentType== 1 
                &&
                compData.sendOgMsgVia.includes("Voicecall")
              ) {
                this.handleUserVoiceCall(
                  teamId,
                  eventData.eventname,
                  compData,
                  workspaceAllUsers,
                  eventData.id,
                  eventData
                );
              }
            } catch (err) {
              console.log(err);
            }
            try {
              //If user has selected "Send safety check via SMS  then only we sent it"
              if (teamId == "T07DEEA1PEJ123") {
                this.handleUserWhatsappMsg(
                  teamId,
                  eventData.eventname,
                  compData,
                  workspaceAllUsers,
                  eventData.id,
                );
              }
            } catch (err) {
              console.log(err);
            }
            try {
              //If user has selected "Send safety check to slack then only we sent it"
              // for existing user sendInSlack might be null or undefined
              if (
                compData.sendInSlack == undefined ||
                compData.sendInSlack == null ||
                compData.sendInSlack == "null" ||
                compData.sendInSlack ||
                compData.sendOgMsgVia.toLocaleLowerCase().indexOf("slack") != -1
              ) {
                await this.sendApprovalRequest(
                  eventData,
                  workspaceAllUsers,
                  userId,
                  team_name,
                  eventData.guidance,
                  payload,
                  myData,
                  teamObj,
                );
              }
            } catch (err) {
              console.log("error while sendapprovalrequest", err);
            }
            // update the pre message that was sent earlier using its timestamp
            const postMsgAttchment = [
              {
                blocks: [
                  {
                    type: "section",
                    text: {
                      type: "mrkdwn",
                      text: `Thanks! Your ${incidentTypeLabel} message has been sent to *${workspaceAllUsers.length} users.*`,
                    },
                  },
                  {
                    type: "actions",
                    elements: [
                      {
                        type: "button",
                        text: {
                          type: "plain_text",
                          text: `:information_source: `,
                          emoji: true,
                        },
                        value: `ShowUserBreakdown:${eventData.id}`,
                        action_id: "ShowUserBreakdown",
                      },
                    ],
                  },
                ],
              },
            ];
            await teamObj?.details?.web.chat.update({
              channel: preMsgResponse.channel,
              ts: preMsgResponse.ts,
              text: `Incident Message:\n`,
              attachments: postMsgAttchment,
            });
            let myUpdatedEventData = await slackapi.getEventData(eventData.id);
            const dashboardMetadata = await this.viewOneTimeEventDashboard(
              myUpdatedEventData,
              channelId,
              this.bot_access_token,
              null,
              null,
              true,
              false,
              null,
              null,
              teamId,
              "viewIncDetails",
              teamObj,
            );

            eventData = {
              ...eventData,
              dashboardMetadata: { msgTimeStamp: dashboardMetadata.ts },
              dashboardMetadataOneTime: JSON.stringify({
                msgTimeStamp: dashboardMetadata.ts,
              }),
            };
            //split code to save
            //await slackapi.addOrUpdtEventData(eventData); //update event members and dashboard timestamp
            await slackapi.updateOneTimeDashboardMetadata(
              eventData.dashboardMetadataOneTime,
              eventData.id,
            );
          } else {
            if (eventData.timeZone == null || eventData.timeZone == "") {
              // var allUsers = await this.getUserList(
              //   bot_access_token,
              //   allowGuestUser
              // );

              let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
                (user) => user.userId == userId,
              );

              if (
                usrData != null &&
                usrData.length > 0 &&
                usrData[0].timeZone != null
              ) {
                eventData.timeZone = usrData[0].timeZone;
              }
            }
            let occurs = eventData.occursEvery;
            if (typeof occurs == "string")
              occurs = JSON.parse(eventData.occursEvery);
            const options = { tz: eventData.timeZone };
            let interval = parser.parseExpression(
              getCron(eventData.eventStartTime, occurs),
              options,
            );
            let nextRunAtUTC = interval.next().toISOString();
            eventData.cron = getCron(eventData.eventStartTime, occurs);
            eventData.runAt = nextRunAtUTC;
            eventData.lastRunAt = " ";
            eventData.completed = false;
            slackapi.addRecurrSubEvents(
              eventData.cron,
              eventData.runAt,
              " ",
              eventData.id,
              "false",
            );
            //split code to save
            //await slackapi.addOrUpdtEventData(updatedEventData); //update recurence details to incident on confirmation
          }
        }
        return Promise.resolve();
      } else if (actionValue === "cancel") {
        const msgAttachment = [
          {
            text: "Your incident has been cancelled.",
          },
        ];

        slackapi.deleteEventData(eventData.id).then(() => {
          this.postMsgToChannel(
            channelId,
            "Incident Message:\n",
            msgAttachment,
            teamObj,
          );
          this.handleBotAccess(teamId, userId, true, true, true);
        });
      } else if (actionValue === "saveAsDraft") {
        const msgAttachment = [
          {
            text: "Your incident has been saved as draft.",
          },
        ];

        slackapi.saveEventAsDraft(eventData.id, 1, userId).then(() => {
          this.handleBotAccess(
            eventData.teamId,
            eventData.createdby,
            false,
            false,
            true,
          );
          this.postMsgToChannel(
            channelId,
            "Incident Message:\n",
            msgAttachment,
            teamObj,
          );
        });
      } else if (actionValue === "ShowUserList") {
        // lets get the user names from file
        // the logic is to get the user names from file first and if not found then
        // get the user names from slack api
        let userNames = await this.getUsersFromFile(
          eventData.id,
          eventData.eventname,
        );
        let users = [];
        if (!userNames || userNames?.length === 0) {
          console.log(
            "Didn't Got user list from file. Going in for getUsers API call",
          );
          users = await this.getUsers(teamObj, eventData, true);
          userNames = await slackapi.getTeamMemberNames(users);
        }
        let mainBlock = [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: `*Incident Name: ${eventData.eventname}*`,
            },
          },
          {
            type: "divider",
          },
        ];
        let RecipientNames = "";
        let RecipientsArray = [];
        // Lets sort the user names
        if (userNames.length > 0) {
          userNames = userNames?.sort((a, b) =>
            a.USR_NAME.localeCompare(b.USR_NAME),
          );
        }
        // There is a limit of 3000 characters in one text block
        // so we need to split the user names into multiple blocks
        userNames.forEach((userData, index) => {
          if (index === 0) {
            RecipientNames = `${userData.USR_NAME} (<@${userData.USR_ID}>) \n`;
          } else {
            RecipientNames =
              RecipientNames +
              "\n" +
              `${userData.USR_NAME} (<@${userData.USR_ID}>) \n`;
          }
          if (RecipientNames.length > 2900) {
            RecipientsArray.push(RecipientNames);
            RecipientNames = "";
          } else if (index === userNames.length - 1) {
            RecipientsArray.push(RecipientNames);
            RecipientNames = "";
          }
        });
        RecipientsArray.forEach((data) => {
          if (data.length) {
            mainBlock.push({
              type: "section",
              text: {
                type: "mrkdwn",
                text: data,
              },
            });
          }
        });

        let attachmentJson = {
          type: "modal",
          callback_id: "viewIncidentDashboard",
          title: {
            type: "plain_text",
            text: "Recipient list",
            emoji: true,
          },
          close: {
            type: "plain_text",
            text: "Close",
            emoji: true,
          },
          blocks: mainBlock,
        };
        this.updateModalForm(attachmentJson, viewId, teamObj);
        console.log({ userNames });
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async updateMembersIntoEventData(
    eventData,
    workspace_users,
    requesterId,
    isRecuuring = false,
    teamObj,
  ) {
    try {
      let event = { ...eventData };
      try {
        if (
          typeof event?.members === "string" &&
          event?.members?.includes("[") &&
          event?.members?.includes("]")
        ) {
          event.members = JSON.parse(event.members);
        }
      } catch (err) {
        console.log(err);
      }

      let getMemberObj = async (userId, userName, teamObj) => {
        if (!userName) {
          if (teamObj?.details?.teamMembers?.teamMembers) {
            let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
              (user) => user.userId == userId,
            );
            if (usrData.length == 0) {
              const result = await teamObj?.details?.web.users.info({
                user: userId,
              });
              userName = result.user.real_name;
            } else userName = usrData[0].userName;
          }
          if (!userName) {
            const result = await teamObj?.details?.web.users.info({
              user: userId,
            });
            userName = result.user.real_name;
          }
        }
        return {
          userid: userId,
          username: userName,
          messagedelivered: false,
          response: false,
          responsevalue: null,
          comment: "",
          responseMetadata: "",
          recurrResponse: [],
        };
      };
      let getMemberRespObj = async (userId, userName, teamObj) => {
        if (!userName) {
          if (teamObj?.details?.teamMembers?.teamMembers) {
            let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
              (user) => user.userId == userId,
            );
            if (usrData.length == 0) {
              const result = await teamObj?.details?.web.users.info({
                user: userId,
              });
              userName = result.user.real_name;
            } else userName = usrData[0].userName;
          }
          if (!userName) {
            const result = await teamObj?.details?.web.users.info({
              user: userId,
            });
            userName = result.user.real_name;
          }
        }
        return {
          MEMBER_RESPONSE_ID: 0,
          INC_ID: "incId",
          USR_ID: userId,
          USR_NAME: userName,
          MESSAGE_DELIVERED: false,
          RESPONSE: false,
          RESPONSE_VALUE: null,
          COMMENT: "",
          TEAM_ID: "",
          MSG_TIMESTAMP: "",
        };
      };
      let memberResps = [];
      if (isRecuuring) {
        for (i = 0; i < workspace_users.length; i++) {
          let user = workspace_users[i];
          if (requesterId != user.userId) {
            /*let member = {
              userid: user.userId,
              username: user.userName,
              timeZone: "",
              checkInMsgDelivered: false,
              checkOutMsgDelivered: false,
              checkInAt: "",
              checkOutAt: "",
            };*/
            let member = await getMemberObj(
              user.userId,
              user.userName,
              teamObj,
            );
            let memberResp = await getMemberRespObj(
              user.userId,
              user.userName,
              teamObj,
            );
            // check if the member list has already a member with same id
            if (!event.members.some((m) => m.userid === user.userId)) {
              event.members.push(member);
              memberResps.push(memberResp);
            }
          }

          // set admin's timezone by adding timezone in eventData
          if (requesterId === user.userId) {
            event.timeZone = user.timeZone;
          }
        }
      } else {
        for (i = 0; i < workspace_users.length; i++) {
          let userId = workspace_users[i];
          let member = await getMemberObj(userId, null, teamObj);
          let memberResp = await getMemberRespObj(userId, null, teamObj);
          if (!event.members.some((m) => m.userid === userId)) {
            event.members.push(member);
            memberResps.push(memberResp);
          }
        }
      }
      await slackapi.insertMembersIntoEventData(memberResps, eventData.id);
      return event;
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  getAreYouSafeMsgAttachment: async (
    workspace_name,
    eventname,
    eventId,
    guidance,
    curUserId,
    runAt,
    eventData,
    myData = "",
    teamObj = null,
  ) => {
    if (eventData == null) eventData = await slackapi.getEventData(eventId);
    if (myData === "") {
      var selectedUser = [];
      if (eventData.selectedUsersIncResponse != undefined)
        eventData.selectedUsersIncResponse.filter(function (item, index) {
          selectedUser.push(item.userId);
        });

      var selectedChannel = [];
      if (eventData.selectedChannelsIncResponse != undefined)
        eventData.selectedChannelsIncResponse.filter(function (item, index) {
          selectedChannel.push(item.channelId);
        });

      var userslist = await Promise.all(
        selectedUser.map(async (userId) => {
          let userRealName = "";
          if (teamObj?.details?.teamMembers?.teamMembers) {
            let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
              (user) => user.userId == userId,
            );
            if (usrData.length == 0) {
              const result = await teamObj?.details?.web.users.info({
                user: userId,
              });
              userRealName = result.user.real_name;
            } else userRealName = usrData[0].userName;
          }
          if (!userRealName) {
            const result = await teamObj?.details?.web.users.info({
              user: userId,
            });
            userRealName = result.user.real_name;
          }
          return {
            userid: userId,
            username: userRealName,
          };
        }),
      );
      let userRealName = "";
      if (teamObj?.details?.teamMembers?.teamMembers) {
        let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
          (user) => user.userId == curUserId,
        );
        if (usrData.length == 0) {
          try {
            const result = await teamObj?.details?.web.users.info({
              user: curUserId,
            });
            userRealName = result.user.real_name;
          } catch (err) {
            console.log({ curUserId });
          }
        } else userRealName = usrData[0].userName;
      }
      if (!userRealName)
        userRealName = await bot.getUserInformation(
          teamObj?.details?.companyDetails?.bot_access_token,
          curUserId,
        );
      var msg = "";
      if (selectedUser.length <= 1 && selectedChannel.length < 1) {
        myData = ` ${userRealName}(<@${curUserId}>)`;
      } else {
        var strUser = "";
        for (var i = 0; i < userslist.length; i++) {
          if (userslist[i].username != userRealName) {
            if (i != 0) {
              strUser = strUser.length ? strUser + "," : strUser;
            }
            strUser =
              strUser +
              " " +
              userslist[i].username +
              `(<@${userslist[i].userid}>)`;
          }
        }
        for (var i = 0; i < selectedChannel.length; i++) {
          if (userslist.length != 0 && selectedChannel.length - 1 != i)
            strUser = strUser + ",";
          else if (selectedChannel.length - 1 == i && userslist.length != 1)
            strUser = strUser + " and ";
          else if (selectedChannel.length - 1 == i && userslist.length == 1)
            strUser = strUser + " and ";
          strUser = strUser + `<#${selectedChannel[i]}>`;
        }
        myData = `${userRealName}(<@${curUserId}>) on behalf of ${strUser}`;
      }
    }
    // Get incident type from eventData (1 = Safety Check, 2 = Safety Alert)
    // Handle both string and number formats
    let incidentType = eventData?.incidentType;
    if (incidentType === undefined || incidentType === null) {
      incidentType = 1; // default
    } else {
      // Convert to number if it's a string
      incidentType = parseInt(incidentType) || 1;
    }
    // console.log(
    //   "getAreYouSafeMsgAttachment - incidentType:",
    //   incidentType,
    //   "eventData.incidentType:",
    //   eventData?.incidentType
    // );

    try {
      var msg = "";
      // Use both strict and loose equality to handle string vs number
      // For types 2, 3, 4, 5: Simple message without "Mark yourself as safe..." part
      if (
        (incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5
      ) {
        // Get the appropriate type name for the message
        let typeName = "Safety Alert";
        if (incidentType === 3) {
          typeName = "Important Bulletin";
        } else if (incidentType === 4) {
          typeName = "Travel Advisory";
        } else if (incidentType === 5) {
          typeName = "Stakeholder Notice";
        }

        msg = `This is a ${typeName} from ${myData}.\n *${typeName}*: *${eventname}*.`;
      } else {
        // For Safety Check (1): Original message with "Mark yourself as safe..." part
        msg =
          teamObj?.details?.messagesData?.safetyCheckMessage != null &&
          teamObj?.details?.messagesData?.safetyCheckMessage != ""
            ? teamObj?.details?.messagesData?.safetyCheckMessage
            : bot.safetyCheckMessage;
        msg = msg
          .replace("on behalf of <response_to_user_and_channel>", "")
          .replace("<admin_name>", myData)
          .replace("<incident_name>", `*${eventname}*`)
          .replace("<workspace_name>", `*${workspace_name}*`);
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
    const isGuidanceExists = guidance?.length;
    const originalGuidance = guidance; // Store original guidance
    guidance =
      "*Guidance:*\n " + (guidance ? guidance : "No details available");
    let iAmSafeValue =
      runAt == null ? `iamsafe:${eventId}` : `iamsafe:${eventId}:${runAt}`;
    let needassistanceValue =
      runAt == null
        ? `needassistance:${eventId}`
        : `needassistance:${eventId}:${runAt}`;
    let iAmNearByValue =
      runAt == null ? `nearby:${eventId}` : `nearby:${eventId}:${runAt}`;
    var myMainBlocks;

    // For Safety Check (1): Include message and buttons
    // For Safety Alert (2): Only include message, no buttons
    myMainBlocks = [
      {
        type: "section",
        text: {
          type: "mrkdwn",
          text: msg,
        },
      },
    ];

    // Only add buttons for Safety Check (1), not for Safety Alert (2)
    // Use both strict and loose equality to handle string "1" vs number 1
    if (incidentType === 1 || incidentType == 1) {
      myMainBlocks.push({
        type: "actions",
        elements: [
          {
            type: "button",
            text: {
              type: "plain_text",
              text: `${
                teamObj.details.safetyCheckButtonText.SafeBtnTxt
                  ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
                  : "I am safe"
              }`,
              emoji: true,
            },
            style: "primary",
            value: iAmSafeValue,
            action_id: "processAnnouncement:1",
          },
          {
            type: "button",
            text: {
              type: "plain_text",
              text: `${
                teamObj.details.safetyCheckButtonText.AssistanceBtnText
                  ? teamObj.details.safetyCheckButtonText.AssistanceBtnText
                  : "I need assistance"
              }`,
              emoji: true,
            },
            style: "danger",
            value: needassistanceValue,
            action_id: "processAnnouncement:2",
          },
        ],
      });
    }

    var guidanceBlock = [];
    if (isGuidanceExists) {
      // For Safety Alert (2), guidance is more prominent and shown in main blocks
      // For Safety Check (1), guidance is shown separately
      // Use both strict and loose equality to handle string vs number
      // For types 2, 3, 4, 5: Add guidance to main blocks
      if (
        (incidentType >= 2 && incidentType <= 5) ||
        incidentType == 2 ||
        incidentType == 3 ||
        incidentType == 4 ||
        incidentType == 5
      ) {
        myMainBlocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Guidance:*\n${originalGuidance}`,
          },
        });
      } else {
        // For Safety Check, add guidance to separate block
        guidanceBlock.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: guidance,
          },
        });
      }
      // myMainBlocks.push({
      //   block_id: "guidance_block",
      //   type: "section",
      //   text: {
      //     type: "mrkdwn",
      //     text: guidance,
      //   },
      // });
    }

    // Add custom fields to message based on incident type
    // Debug: Log custom fields to check if they exist
    // console.log(
    //   "getAreYouSafeMsgAttachment - Custom fields check:",
    //   "incidentType:",
    //   incidentType,
    //   "custom_textBox_1:",
    //   eventData?.custom_textBox_1,
    //   "custom_textBox_2:",
    //   eventData?.custom_textBox_1,
    //   "eventData keys:",
    //   eventData ? Object.keys(eventData) : "eventData is null"
    // );

    // Type 3: Important Bulletin - Additional Information
    if (incidentType === 3) {
      const customText1 =
        eventData?.custom_textBox_1 || eventData?.custom_textBox_1 || "";
      if (customText1 && customText1.trim().length > 0) {
        myMainBlocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Additional Information:*\n${customText1}`,
          },
        });
      }
    }

    // Type 4: Travel Advisory - Travel Update and Contact Information
    if (incidentType === 4) {
      const customText1 =
        eventData?.custom_textBox_1 || eventData?.custom_textBox_1 || "";
      const customText2 =
        eventData?.custom_textBox_2 || eventData?.custom_textBox_2 || "";
      if (customText1 && customText1.trim().length > 0) {
        myMainBlocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Travel Update:*\n${customText1}`,
          },
        });
      }
      if (customText2 && customText2.trim().length > 0) {
        myMainBlocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Contact Information:*\n${customText2}`,
          },
        });
      }
    }

    // Type 5: Stakeholder Notice - Situation and Additional Information
    if (incidentType === 5) {
      const customText1 =
        eventData?.custom_textBox_1 || eventData?.custom_textBox_1 || "";
      const customText2 =
        eventData?.custom_textBox_2 || eventData?.custom_textBox_2 || "";
      if (customText1 && customText1.trim().length > 0) {
        myMainBlocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Situation:*\n${customText1}`,
          },
        });
      }
      if (customText2 && customText2?.trim().length > 0) {
        myMainBlocks.push({
          type: "section",
          text: {
            type: "mrkdwn",
            text: `*Additional Information:*\n${customText2}`,
          },
        });
      }
    }
    const msgAttachment = [
      {
        blocks: myMainBlocks,
        fallback: `${eventname}`,
      },
      {
        blocks: guidanceBlock,
      },
    ];
    return msgAttachment;
  },
  async sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  },
  async sendApprovalRequest(
    event,
    workspace_users,
    requesterId,
    workspace_name,
    guidance,
    payload,
    myData = "",
    teamObj = null,
  ) {
    try {
      const msgAttachment = await this.getAreYouSafeMsgAttachment(
        workspace_name,
        event.eventname,
        event.id,
        guidance,
        payload.user.id,
        null,
        event,
        myData,
        teamObj,
      );
      var files = [];
      if (event.files && event.files.length) {
        let companyData = teamObj?.details?.companyDetails;
        const slackToken = companyData.access_token;
        const slackClient = new WebClient(slackToken);
        for (let i = 0; i < event.files.length; i++) {
          let file = event.files[i];
          const fileUrl = file.file_url;
          if (fileUrl && fileUrl.includes("safetycheckmediastorage")) {
            files.push(fileUrl);
          } else {
            const response = await axios.get(fileUrl, {
              headers: {
                Authorization: `Bearer ${slackToken}`,
              },
              responseType: "arraybuffer",
            });
            const timestampInSeconds = Math.floor(Date.now() / 1000); // Returns the current timestamp in seconds
            console.log(timestampInSeconds);
            let file_Url =
              dataDirPath + `/Files/${timestampInSeconds}_${file.name}`;
            await fs.writeFileSync(file_Url, response.data, "binary");
            files.push(file_Url);
          }
        }
      }
      // errorNotifyMailServer.sendStatusEmail(
      //   this.workspace_name,
      //   event.eventname
      // );
      //await Promise.all(
      //workspace_users.map(async (user) =>
      for (let j = 0; j < workspace_users.length; j++) {
        try {
          //if (j % 50 == 0) {
          this.sleep(900);
          //}
          let user = workspace_users[j];
          let userId = user;
          if (typeof user != "string" && user?.userId) {
            userId = user.userId;
          }
          slackapi.saveAllTypeQuerylogs(
            user,
            "SLACK",
            "",
            event.id,
            "SENDING",
            event.eventType,
            "",
            event.eventname,
            "",
            "",
          );
          let response = await this.postMsgToUserUsingHttp(
            userId,
            "",
            msgAttachment,
            teamObj,
          );

          if (response.data.ok) {
            slackapi.updateMessageDeliveredStatus(event.incId, userId);
            slackapi.saveAllTypeQuerylogs(
              user,
              "SLACK",
              "",
              event.id,
              "SEND_SUCCESS",
              event.eventType,
              "",
              event.eventname,
              "",
              "",
            );
          } else {
            console.log("error:" + response.status + "| userid" + userId);
            slackapi.saveAllTypeQuerylogs(
              user,
              "SLACK",
              "",
              event.id,
              "SEND_ERROR",
              event.eventType,
              "",
              event.eventname,
              "",
              JSON.stringify(response.status),
            );
          }
          if (files && files.length) {
            let companyData = teamObj?.details?.companyDetails;
            const slackToken = companyData.access_token;
            const slackClient = new WebClient(slackToken);
            for (let i = 0; i < files.length; i++) {
              let fileUrl = files[i];
              try {
                // Open DM channel with user
                const openDmResponse = await slackClient.conversations.open({
                  users: userId,
                });

                if (!openDmResponse.ok || !openDmResponse.channel?.id) {
                  console.error("Failed to open DM channel:", openDmResponse);
                  continue;
                }

                const channelId = openDmResponse.channel.id;

                // Check if URL contains safetycheckmediastorage
                if (fileUrl && fileUrl.includes("safetycheckmediastorage")) {
                  // URL already exists, share it directly
                  const fileName = path.basename(fileUrl) || "file";
                  // Share the URL as a message or use it directly
                  await slackClient.chat
                    .postMessage({
                      channel: channelId,
                      text: " ",
                      blocks: [
                        {
                          type: "section",
                          text: {
                            type: "mrkdwn",
                            text: `<${fileUrl}|${fileName}>`,
                          },
                        },
                      ],
                    })
                    .catch((err) => {
                      console.log(err);
                    });
                } else {
                  // Step 1: Get upload URL from Slack
                  const fileName = path.basename(fileUrl);
                  const fileSize = fs.statSync(fileUrl).size;

                  const getUploadUrlParams = new URLSearchParams();
                  getUploadUrlParams.append("filename", fileName);
                  getUploadUrlParams.append("length", fileSize.toString());

                  const getUploadUrlResponse = await axios.post(
                    "https://slack.com/api/files.getUploadURLExternal",
                    getUploadUrlParams.toString(),
                    {
                      headers: {
                        Authorization: `Bearer ${slackToken}`,
                        "Content-Type": "application/x-www-form-urlencoded",
                      },
                    },
                  );

                  if (!getUploadUrlResponse.data.ok) {
                    console.error(
                      "Failed to get upload URL:",
                      getUploadUrlResponse.data,
                    );
                    continue;
                  }

                  const { upload_url, file_id } = getUploadUrlResponse.data;

                  if (!upload_url || !file_id) {
                    console.error(
                      "Invalid response from getUploadURLExternal:",
                      getUploadUrlResponse.data,
                    );
                    continue;
                  }

                  // Step 2: Upload file to the provided URL
                  const fileStream = fs.createReadStream(fileUrl);
                  const uploadForm = new FormData();
                  uploadForm.append("file", fileStream);

                  await axios.post(upload_url, uploadForm, {
                    headers: {
                      ...uploadForm.getHeaders(),
                    },
                    maxContentLength: Infinity,
                    maxBodyLength: Infinity,
                  });

                  // Step 3: Complete the upload
                  // below condition check is only to handle the issue where incident dashboard msg was getting sent befoer the image to the creator of incident.
                  if (payload.user.id == userId) {
                    await axios
                      .post(
                        "https://slack.com/api/files.completeUploadExternal",
                        {
                          files: [
                            {
                              id: file_id,
                              title: fileName,
                            },
                          ],
                          channel_id: channelId,
                          initial_comment: " ",
                        },
                        {
                          headers: {
                            Authorization: `Bearer ${slackToken}`,
                            "Content-Type": "application/json; charset=utf-8",
                          },
                        },
                      )
                      .catch((err) => console.log(err));
                  } else {
                    axios
                      .post(
                        "https://slack.com/api/files.completeUploadExternal",
                        {
                          files: [
                            {
                              id: file_id,
                              title: fileName,
                            },
                          ],
                          channel_id: channelId,
                          initial_comment: " ",
                        },
                        {
                          headers: {
                            Authorization: `Bearer ${slackToken}`,
                            "Content-Type": "application/json; charset=utf-8",
                          },
                        },
                      )
                      .catch((err) => console.log(err));
                  }
                }
              } catch (err) {
                console.log("Error uploading file:", err);
              }
            }
          }
        } catch (err) {
          errorNotifyMailServer.sendEmail(
            err,
            this.workspace_name,
            this.userId,
          );
        }
      }
      //);
      console.log("for loop completed.");
    } catch (err) {
      console.log({ err });
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  getGuidanceFromBlock(payload) {
    let guidanceBlock = null;
    if (payload != null) {
      guidanceBlock = payload.message.attachments[0].blocks.filter(
        (block) => block.block_id == "guidance_block",
      );
    }
    return guidanceBlock;
  },
  async sendAnnouncementResponse(
    eventData,
    createdBy,
    eventCreatorMsgtext,
    responseMetadata,
    teamObj,
  ) {
    //Send announcement response to selected channels and users
    const {
      selectedChannelsIncResponse: channelList,
      selectedUsersIncResponse: userList,
    } = eventData;

    const response = await this.postMsgToUser(
      createdBy,
      eventCreatorMsgtext,
      null,
      teamObj,
    );

    if (response) {
      responseMetadata.channelId = response.channel;
      responseMetadata.msgTimeStamp = response.ts;
    }
    console.log("step 8:" + new Date());
    //When click on needassistance then added channelList and userlist to update the comment using timestamp in already sent message
    if (channelList != null) {
      if (channelList != null && channelList.length > 0) {
        await Promise.all(
          channelList.map(async (c) => {
            try {
              const response = await this.postMsgToChannel(
                c.channelId,
                eventCreatorMsgtext,
                null,
                teamObj,
              );
              let channelResponseMetadata = {
                channelId: response.channel,
                msgTimeStamp: response.ts,
              };
              responseMetadata.selectedChannelsIncResponse.push(
                channelResponseMetadata,
              );
            } catch (err) {
              errorNotifyMailServer.sendEmail(
                err,
                this.workspace_name,
                this.userId,
              );
            }
          }),
        );
      }
    }
    console.log("step 9:" + new Date());
    if (userList != null && userList.length > 0) {
      await Promise.all(
        userList.map(async (u) => {
          try {
            const response = await this.postMsgToUser(
              u.userId,
              eventCreatorMsgtext,
              null,
              teamObj,
            );
            const userResponseMetadata = {
              channelId: response.channel,
              msgTimeStamp: response.ts,
            };
            responseMetadata.selectedUsersIncResponse.push(
              userResponseMetadata,
            );
          } catch (err) {
            errorNotifyMailServer.sendEmail(
              err,
              this.workspace_name,
              this.userId,
            );
          }
        }),
      );
    }
    console.log("step 10:" + new Date());
  },
  async proccessSMSLinkClick(userId, eventId, text, via = "SMS") {
    if (userId && eventId) {
      var userData = {};
      await slackapi.getUserDataByUserId(userId).then((response) => {
        userData = response;
      });
      if (userData) {
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == userData.TEAM_ID;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else teamObj = await bot.handleBotAccess(userData.TEAM_ID, userId);
        let responseData = {
          messagedelivered: true,
          response: true,
          responsevalue: text.trim().toLowerCase().indexOf("yes") >= 0,
          comment: "",
        };
        slackapi.updateMemberResponseStatus(
          eventId,
          userId,
          text.trim().toLowerCase().indexOf("yes") >= 0,
          "null",
          via,
        );
        let eventData = await slackapi.getEventData(eventId);
        var responseMetadata = null;
        if (text.trim().toLowerCase().indexOf("yes") < 0) {
          responseMetadata = {
            channelId: "",
            msgTimeStamp: "",
            selectedChannelsIncResponse: [],
            selectedUsersIncResponse: [],
          };
        }
        if (text.trim().toLowerCase().indexOf("yes") < 0) {
          responseMetadata = {
            channelId: "",
            msgTimeStamp: "",
            selectedChannelsIncResponse: [],
            selectedUsersIncResponse: [],
          };
          console.log("step 7:" + new Date());
          const eventCreatorMsgtext = `Hi, ${userData.USR_NAME} needs assistance for incident: *${eventData.eventname}*.`;
          await this.sendAnnouncementResponse(
            eventData,
            eventData.createdby,
            eventCreatorMsgtext,
            responseMetadata,
            teamObj,
          );
        }
        let updatedEventData = await slackapi.updateMemberResponseInEvent(
          eventId,
          userId,
          responseData,
          "",
          responseMetadata,
          eventData,
        );
        const {
          channelId,
          selectedChannelsIncResponse: channelList,
          selectedUsersIncResponse: userList,
        } = eventData;
        let dashboardMetadata = eventData.dashboardMetadata;
        let dashboardMetadataObj = null;
        const isRecurringEvent = eventData.eventType == "recurring";
        if (isRecurringEvent) {
          dashboardMetadata =
            eventData.dashboardMetadataRecurring == null
              ? []
              : eventData.dashboardMetadataRecurring;

          if (!Array.isArray(dashboardMetadata)) {
            dashboardMetadata = [];
          } else if (dashboardMetadata.length > 0) {
            const dashboardMetadataArr = dashboardMetadata.filter((d) => {
              return d.runAt != null && d.runAt === runAt;
            });
            if (
              dashboardMetadataArr != null &&
              dashboardMetadataArr.length > 0
            ) {
              dashboardMetadataObj = dashboardMetadataArr[0];
            }
          }
        } else {
          if (dashboardMetadata != null) {
            dashboardMetadataObj = eventData.dashboardMetadata;
          }
        }
        this.viewOneTimeEventDashboard(
          updatedEventData,
          channelId,
          teamObj?.details?.companyDetails?.bot_access_token,
          dashboardMetadataObj,
          "",
          true,
          false,
          null,
          null,
          userData.TEAM_ID,
          "viewIncDetails",
          teamObj,
        );
        this.acknowledgeSMSReplyInSlack(
          eventData,

          userData,

          teamObj,

          text.trim().toLowerCase(),
        );
        slackapi.saveAllTypeQuerylogs(
          userId,
          "",
          "Whatsapp",
          "",
          eventId,
          "BUTTON_CLICKED",
          "",
          "",
          "",
          "text",
          "",
        );
      }
    }
  },
  async processCommentViaLink(userId, eventId, comment) {
    if (userId && eventId) {
      var userData = {};
      await slackapi.getUserDataByUserId(userId).then((response) => {
        userData = response;
      });
      if (userData) {
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == userData.TEAM_ID;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(
            userData.TEAM_ID,
            userData.USR_ID,
          );
        let eventData = await slackapi.getEventData(eventId);

        slackapi.updateResposeComment(
          eventData.id,
          userData.USR_ID,
          comment,
          new Date().toLocaleDateString(),
        );
        this.sendCommentToCreator(
          eventData,
          comment,
          teamObj,
          userData.USR_NAME,
          userData.USR_ID,
        );
      }
    }
  },
  async processSMSReply(fromNumber, text) {
    var userData = {};
    var eventid = "";
    await slackapi.getUserDataForSMS(fromNumber).then((response) => {
      userData = response;
    });
    if (userData) {
      eventid = userData.EVENT_ID;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == userData.TEAM_ID;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(userData.TEAM_ID, userData.USR_ID);
      console.log({ processSMSReplyTeamobj: teamObj });
      text = text.trim();
      let resVal = text.toLowerCase();
      let responseData = {
        messagedelivered: true,
        response: true,
        responsevalue: resVal == "yes",
        comment: "",
      };
      let eventData = await slackapi.getEventData(userData.EVENT_ID);
      if (
        resVal == "yes" ||
        resVal == "no" ||
        resVal.indexOf("yes") == 0 ||
        resVal.indexOf("no") == 0
      ) {
        slackapi.updateMemberResponseStatus(
          userData.EVENT_ID,
          userData.USR_ID,
          resVal == "yes" || resVal.indexOf("yes") == 0,
          "null",
          "SMS",
        );
        var responseMetadata = null;
        if (resVal == "no" || resVal.indexOf("no") == 0) {
          responseMetadata = {
            channelId: "",
            msgTimeStamp: "",
            selectedChannelsIncResponse: [],
            selectedUsersIncResponse: [],
          };
          console.log("step 7:" + new Date());
          const eventCreatorMsgtext = `Hi, ${userData.USR_NAME} needs assistance for incident: *${eventData.eventname}*.`;
          await this.sendAnnouncementResponse(
            eventData,
            eventData.createdby,
            eventCreatorMsgtext,
            responseMetadata,
            teamObj,
          );
        }
        let updatedEventData = await slackapi.updateMemberResponseInEvent(
          userData.EVENT_ID,
          userData.USR_ID,
          responseData,
          "",
          responseMetadata,
          eventData,
        );
        const {
          channelId,
          selectedChannelsIncResponse: channelList,
          selectedUsersIncResponse: userList,
        } = eventData;
        let dashboardMetadata = eventData.dashboardMetadata;
        let dashboardMetadataObj = null;
        const isRecurringEvent = eventData.eventType == "recurring";
        if (isRecurringEvent) {
          dashboardMetadata =
            eventData.dashboardMetadataRecurring == null
              ? []
              : eventData.dashboardMetadataRecurring;

          if (!Array.isArray(dashboardMetadata)) {
            dashboardMetadata = [];
          } else if (dashboardMetadata.length > 0) {
            const dashboardMetadataArr = dashboardMetadata.filter((d) => {
              return d.runAt != null && d.runAt === runAt;
            });
            if (
              dashboardMetadataArr != null &&
              dashboardMetadataArr.length > 0
            ) {
              dashboardMetadataObj = dashboardMetadataArr[0];
            }
          }
        } else {
          if (dashboardMetadata != null) {
            dashboardMetadataObj = eventData.dashboardMetadata;
          }
        }
        this.viewOneTimeEventDashboard(
          updatedEventData,
          channelId,
          teamObj?.details?.companyDetails?.bot_access_token,
          dashboardMetadataObj,
          "",
          true,
          false,
          null,
          null,
          userData.TEAM_ID,
          "viewIncDetails",
          teamObj,
        );
        if (resVal != "yes" && resVal != "no") {
          let commentText =
            resVal.indexOf("yes") == 0
              ? text.substring(3, text.length - 1)
              : text.substring(2, text.length - 1);
          slackapi.updateResposeComment(
            userData.EVENT_ID,
            userData.USR_ID,
            commentText,
            new Date().toLocaleDateString(),
          );
          this.sendCommentToCreator(
            eventData,
            commentText,
            teamObj,
            userData.USR_NAME,
            userData.USR_ID,
          );
        }
        fromNumber = fromNumber.replace("%2B", "+");
        const safeTeamName = sanitizeSmsText(
          teamObj.details.companyDetails.team_name,
        );
        const safeText = sanitizeSmsText(text);
        let msg = `Your safety status has been recorded as ${safeText}, and the ${safeTeamName} team has been notified.`;
        const maskedFromPhone = fromNumber
          .slice(-4)
          .padStart(fromNumber.length, "x");
        console.log("[SMS] Sending to Twilio", {
          userId: userData.USR_ID,
          eventId: userData.EVENT_ID,
          phone: maskedFromPhone,
          body: msg,
          charCount: msg.length,
        });
        tClient.messages
          .create({
            body: msg,
            from: "+18023277232",
            to: fromNumber,
            statusCallback: `${process.env.BOT_END_POINT}/twilio-status?eventId=${userData.EVENT_ID}&userId=${userData.USR_ID}`,
          })
          .then((message) => {
            const numSegments =
              message?.numSegments ?? message?.num_segments ?? null;
            console.log("[SMS] Twilio accepted", {
              userId: userData.USR_ID,
              eventId: userData.EVENT_ID,
              messageSid: message?.sid,
              numSegments,
            });
            var a = JSON.stringify(msg);
            slackapi.SaveSmsLog(
              userData.USR_ID,
              "ACKNOWLEDGEMENT",
              a,
              JSON.stringify(message),
              fromNumber,
            );
            slackapi.saveAllTypeQuerylogs(
              userData.USR_ID,
              "SMS",
              maskedFromPhone,
              userData.EVENT_ID,
              "ACKNOWLEDGEMENT",
              "",
              "",
              a,
              "",
              JSON.stringify({ numSegments, messageSid: message?.sid }),
            );
          })
          .catch((ex) => {
            console.log(ex);
            slackapi.SaveSmsLog(
              userData.USR_ID,
              "ERROR",
              JSON.stringify(msg),
              JSON.stringify(ex),
              fromNumber,
            );
            slackapi.saveAllTypeQuerylogs(
              userData.USR_ID,
              "SMS",
              maskedFromPhone,
              userData.EVENT_ID,
              "ACKNOWLEDGEMENT_ERROR",
              "",
              "",
              JSON.stringify(msg),
              "",
              JSON.stringify(ex),
            );
          });
        this.acknowledgeSMSReplyInSlack(eventData, userData, teamObj, resVal);
      } else {
        slackapi.updateResposeComment(
          userData.EVENT_ID,
          userData.USR_ID,
          text,
          new Date().toLocaleDateString(),
        );
        this.sendCommentToCreator(
          eventData,
          text,
          teamObj,
          userData.USR_NAME,
          userData.USR_ID,
        );
      }
    }
    return eventid;
  },
  async acknowledgeSMSReplyInSlack(eventData, userData, teamObj, resVal) {
    let userRealName = "";
    if (teamObj?.details?.teamMembers?.teamMembers) {
      let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
        (user) => user.userId == eventData.createdby,
      );
      if (usrData.length == 0) {
        const result = await teamObj?.details?.web.users.info({
          user: eventData.createdby,
        });
        userRealName = result.user.real_name;
      } else userRealName = usrData[0].userName;
    }
    if (!userRealName)
      userRealName = await this.getUserInformation(
        teamObj?.details?.companyDetails?.bot_access_token,
        eventData.createdby,
      );
    var selectedUser = [];
    var strUser = "";
    if (
      eventData?.selectedUsersIncResponse &&
      eventData?.selectedUsersIncResponse.length
    )
      await Promise.all(
        eventData?.selectedUsersIncResponse?.map(async (item) => {
          selectedUser.push(item.userId);
          let userRealName = "";
          if (teamObj?.details?.teamMembers?.teamMembers) {
            let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
              (user) => user.userId == item.userId,
            );
            if (usrData.length == 0) {
              const result = await teamObj?.details?.web.users.info({
                user: item.userId,
              });
              userRealName = result.user.real_name;
            } else userRealName = usrData[0].userName;
          }
          if (!userRealName) {
            const result = await teamObj?.details?.web.users.info({
              user: item.userId,
            });
            userRealName = result.user.real_name;
          }
          if (strUser != "") strUser = strUser + ",";
          strUser = strUser + " " + userRealName;
        }),
      );
    var selectedChannel = [];
    if (
      eventData?.selectedChannelsIncResponse &&
      eventData?.selectedChannelsIncResponse.length
    )
      eventData?.selectedChannelsIncResponse?.filter(function (item, index) {
        selectedChannel.push(item.channelId);
        if (strUser != "") strUser = strUser + ",";
        if (eventData?.selectedChannelsIncResponse?.length - 1 == index)
          strUser = strUser + " and ";
        strUser = strUser + `<#${item.channelId}>`;
      });
    let responseMsgText = "";
    //const additionalText = `If you have any additional comments, please type them in the message box below and click on the Submit Comment button (optional).`;
    const additionalText = " ";
    if (resVal == "yes") {
      responseMsgText =
        teamObj?.details?.messagesData?.msgForPositiveResponse != "" &&
        teamObj?.details?.messagesData?.msgForPositiveResponse
          ? teamObj?.details?.messagesData?.msgForPositiveResponse
          : this.msgForPositiveResponse;
    } else {
      responseMsgText =
        teamObj?.details?.messagesData?.msgForNegativeResponse != "" &&
        teamObj?.details?.messagesData?.msgForNegativeResponse
          ? teamObj?.details?.messagesData?.msgForNegativeResponse
          : this.msgForNegativeResponse;
    }
    if (selectedUser.length < 1 && selectedChannel.length < 1) {
      responseMsgText = responseMsgText.replace(
        "<admin_name>",
        `${userRealName}`,
      );
    } else {
      responseMsgText = responseMsgText.replace(
        "<admin_name>",
        `${userRealName} ${strUser}`,
      );
    }
    responseMsgText = responseMsgText
      .replace("<workspace_name>", teamObj?.details?.companyDetails?.team_name)
      .replace("<incident_name>", eventData.eventname);

    const response = await this.postMsgToUser(
      userData.USR_ID,
      responseMsgText,
      null,
      teamObj,
    );
  },
  async sendCommentToCreator(
    eventData,
    commentText,
    teamObj,
    userName,
    userId,
  ) {
    console.log("in sendCommentToCreator section");
    let msgAttachment = [
      {
        blocks: [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: `*Comments:*\n${commentText}`,
            },
          },
        ],
      },
    ];

    const safeMsgText = `Hi, <@${userId}> has commented via SMS for the Incident: *${eventData.eventname}*.`;
    const {
      selectedChannelsIncResponse: channelList,
      selectedUsersIncResponse: userList,
    } = eventData;
    console.log({ channelList, userList });
    const response = await this.postMsgToUser(
      eventData.createdby,
      safeMsgText,
      msgAttachment,
      teamObj,
    );
    // if (response) {
    //   responseMetadata.channelId = response.channel;
    //   responseMetadata.msgTimeStamp = response.ts;
    // }
    console.log("step 8:" + new Date());
    if (channelList != null) {
      if (channelList != null && channelList.length > 0) {
        await Promise.all(
          channelList.map(async (c) => {
            try {
              const response = await this.postMsgToChannel(
                c.channelId,
                safeMsgText,
                msgAttachment,
                teamObj,
              );
            } catch (err) {
              errorNotifyMailServer.sendEmail(
                err,
                this.workspace_name,
                this.userId,
              );
            }
          }),
        );
      }
    }
    console.log("step 9:" + new Date());
    if (userList != null && userList.length > 0) {
      await Promise.all(
        userList.map(async (u) => {
          try {
            const response = await this.postMsgToUser(
              u.userId,
              safeMsgText,
              msgAttachment,
              teamObj,
            );
          } catch (err) {
            errorNotifyMailServer.sendEmail(
              err,
              this.workspace_name,
              this.userId,
            );
          }
        }),
      );
    }
  },
  async processAnnouncement(
    eventId,
    responseUserId,
    approvalAction,
    respond,
    payload,
    teamId = "",
    runAt = null,
    teamObj = null,
  ) {
    //const userResponseValue = approvalAction === "iamsafe" ? 1 : 0;
    try {
      let responseData = {
        messagedelivered: true,
        response: true,
        responsevalue: approvalAction === "iamsafe" ? true : false,
        comment: "",
      };
      slackapi.saveAllTypeQuerylogs(
        responseUserId,
        "SLACK",
        "",
        eventId,
        "BUTTON_CLICK",
        "",
        "",
        "",
        approvalAction === "iamsafe" ? "I am safe" : "I need help",
        "",
      );
      // if (approvalAction === "needassistance") {
      // console.log({
      //   eventId,
      //   responseUserId,
      //   responsevalue: responseData.responsevalue,
      //   runAt,
      // });
      console.log("Calling updateMemberResponseStatus " + runAt);
      slackapi.updateMemberResponseStatus(
        eventId,
        responseUserId,
        responseData.responsevalue,
        runAt,
      );
      // }
      let responseMetadata = null;
      //let responseMetadata = { channelId: "", msgTimeStamp: "", selectedChannelsIncResponse: [], selectedUsersIncResponse: [] };
      let eventData = await slackapi.getEventData(eventId);
      console.log("step 2:" + new Date());
      eventData.guidance;
      if (eventData == null || eventData.id == null) {
        await this.postMsgToChannel(
          payload.channel.id,
          `This incident is no longer available.`,
          null,
          teamObj,
        );
        return Promise.resolve();
      }
      let userRealName = "";
      if (teamObj?.details?.teamMembers?.teamMembers) {
        let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
          (user) => user.userId == eventData.createdby,
        );
        if (usrData.length == 0) {
          const result = await teamObj?.details?.web.users.info({
            user: eventData.createdby,
          });
          userRealName = result.user.real_name;
        } else userRealName = usrData[0].userName;
      }
      if (!userRealName)
        userRealName = await this.getUserInformation(
          teamObj?.details?.companyDetails?.bot_access_token,
          eventData.createdby,
        );
      console.log("isIncidentClosed " + eventData.isIncidentClosed);
      if (eventData.isIncidentClosed) {
        await this.postMsgToChannel(
          payload.channel.id,
          `The *${eventData.eventname}* is closed. Please contact *${userRealName}* (<@${eventData.createdby}>).`,
          null,
          teamObj,
        );
        return Promise.resolve();
      }
      console.log("step 3:" + new Date());
      const {
        createdby,
        eventname,
        channelId,
        selectedChannelsIncResponse: channelList,
        selectedUsersIncResponse: userList,
      } = eventData;

      let dashboardMetadata = eventData.dashboardMetadata;
      let dashboardMetadataObj = null;
      const isRecurringEvent = eventData.eventType == "recurring";
      if (isRecurringEvent) {
        dashboardMetadata =
          eventData.dashboardMetadataRecurring == null
            ? []
            : eventData.dashboardMetadataRecurring;

        if (!Array.isArray(dashboardMetadata)) {
          dashboardMetadata = [];
        } else if (dashboardMetadata.length > 0) {
          const dashboardMetadataArr = dashboardMetadata.filter((d) => {
            return d.runAt != null && d.runAt === runAt;
          });
          if (dashboardMetadataArr != null && dashboardMetadataArr.length > 0) {
            dashboardMetadataObj = dashboardMetadataArr[0];
          }
        }
      } else {
        if (dashboardMetadata != null) {
          dashboardMetadataObj = eventData.dashboardMetadata;
        }
      }
      console.log("step 4:" + new Date());
      var selectedUser = [];
      var userslist = [];
      var strUser = "";
      if (
        eventData?.selectedUsersIncResponse &&
        eventData?.selectedUsersIncResponse.length
      )
        await Promise.all(
          eventData?.selectedUsersIncResponse?.map(async (item) => {
            selectedUser.push(item.userId);
            let userRealName = "";
            if (teamObj?.details?.teamMembers?.teamMembers) {
              let usrData = teamObj?.details?.teamMembers.teamMembers.filter(
                (user) => user.userId == item.userId,
              );
              if (usrData.length == 0) {
                const result = await teamObj?.details?.web.users.info({
                  user: item.userId,
                });
                userRealName = result.user.real_name;
              } else userRealName = usrData[0].userName;
            }
            if (!userRealName) {
              const result = await teamObj?.details?.web.users.info({
                user: item.userId,
              });
              userRealName = result.user.real_name;
            }
            userslist.push({
              userid: item.userId,
              username: userRealName,
            });
            if (strUser != "") strUser = strUser + ",";
            strUser = strUser + " " + userRealName + `(<@${item.userId}>)`;
          }),
        );
      var selectedChannel = [];
      if (
        eventData?.selectedChannelsIncResponse &&
        eventData?.selectedChannelsIncResponse.length
      )
        eventData?.selectedChannelsIncResponse?.filter(function (item, index) {
          selectedChannel.push(item.channelId);
          if (strUser != "") strUser = strUser + ",";
          if (eventData?.selectedChannelsIncResponse?.length - 1 == index)
            strUser = strUser + " and ";
          strUser = strUser + `<#${item.channelId}>`;
        });
      console.log("step 5:" + new Date());
      let responseMsgText = "";
      //const additionalText = `If you have any additional comments, please type them in the message box below and click on the Submit Comment button (optional).`;
      const additionalText = " ";
      if (approvalAction === "iamsafe") {
        responseMsgText =
          teamObj?.details?.messagesData?.msgForPositiveResponse != "" &&
          teamObj?.details?.messagesData?.msgForPositiveResponse
            ? teamObj?.details?.messagesData?.msgForPositiveResponse
            : this.msgForPositiveResponse;
      } else {
        responseMsgText =
          teamObj?.details?.messagesData?.msgForNegativeResponse != "" &&
          teamObj?.details?.messagesData?.msgForNegativeResponse
            ? teamObj?.details?.messagesData?.msgForNegativeResponse
            : this.msgForNegativeResponse;
      }
      if (selectedUser.length < 1 && selectedChannel.length < 1) {
        responseMsgText = responseMsgText.replace(
          "<admin_name>",
          `${userRealName}(<@${eventData.createdby}>)`,
        );
      } else {
        responseMsgText = responseMsgText.replace(
          "<admin_name>",
          `${userRealName}(<@${eventData.createdby}>) ${strUser}`,
        );
      }
      responseMsgText = responseMsgText
        .replace(
          "<workspace_name>",
          teamObj?.details?.companyDetails?.team_name,
        )
        .replace("<incident_name>", eventname);

      const eventCreatorMsgtext = `Hi, <@${responseUserId}> needs assistance for incident: *${eventname}*.`;

      let approvalActionValue = approvalAction;
      if (runAt != null) {
        approvalActionValue += ":" + runAt.replace(/:/g, "#");
      }

      const msgAttachment = [
        {
          blocks: [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `*${responseMsgText}*`,
              },
            },
            {
              type: "input",
              block_id: "eventcomment_block",

              element: {
                type: "plain_text_input",
                multiline: true,
                action_id: "eventcomment_action",
                placeholder: {
                  type: "plain_text",
                  text: "If you have any additional comments, please type them here.",
                  emoji: true,
                },
              },
              label: {
                type: "plain_text",
                text: `\n\n ${additionalText}`,
                emoji: true,
              },
            },
            {
              type: "actions",
              block_id: "submit_comment_btn_block",
              elements: [
                {
                  type: "button",
                  text: {
                    type: "plain_text",
                    text: "Submit Comment",
                    emoji: true,
                  },
                  value: `${approvalActionValue}`,
                  action_id: `submitEventCommentAction:${eventId}`,
                },
              ],
            },
          ],
        },
      ];
      console.log("step 6:" + new Date());
      //Add guidance block
      if (eventData.guidance) {
        var guidanceBlock = this.getGuidanceFromBlock(payload);
        if (guidanceBlock != null && guidanceBlock.length > 0) {
          msgAttachment[0].blocks.push(guidanceBlock[0]);
        }
      }

      respond({
        text: " ",
        attachments: msgAttachment,
        replace_original: false,
      });
      if (
        teamObj.details.companyDetails.sendOgMsgVia
          .toLowerCase()
          .includes("sms")
      ) {
        let txt =
          approvalAction === "iamsafe"
            ? teamObj.details.safetyCheckButtonText.SafeBtnTxt
            : teamObj.details.safetyCheckButtonText.AssistanceBtnText;
        const safeTeamName = sanitizeSmsText(
          teamObj.details.companyDetails.team_name,
        );
        const safeTxt = sanitizeSmsText(txt);
        let msg = `Your safety status has been recorded as ${safeTxt}, and the ${safeTeamName} team has been notified.`;
        this.acknowledgeSlackReplyInSMS(responseUserId, msg);
      }
      if (approvalAction == "needassistance") {
        responseMetadata = {
          channelId: "",
          msgTimeStamp: "",
          selectedChannelsIncResponse: [],
          selectedUsersIncResponse: [],
        };
        console.log("step 7:" + new Date());
        await this.sendAnnouncementResponse(
          eventData,
          createdby,
          eventCreatorMsgtext,
          responseMetadata,
          teamObj,
        );
      }
      console.log("step 8:" + new Date());
      console.log("CALLING updateMemberResponseInEvent -->");
      // console.log({
      //   eventId,
      //   responseUserId,
      //   responseData,
      //   runAt,
      //   responseMetadata,
      //   eventData,
      // });
      let updatedEventData = await slackapi.updateMemberResponseInEvent(
        eventId,
        responseUserId,
        responseData,
        runAt,
        responseMetadata,
        eventData,
      );
      console.log("step 9:" + new Date());
      if (
        dashboardMetadataObj != null &&
        dashboardMetadataObj.msgTimeStamp != "null" &&
        dashboardMetadataObj.msgTimeStamp != null &&
        dashboardMetadataObj.msgTimeStamp != ""
      ) {
        // send out updated dashboard with using dashboard metadata timestamp
        this.viewOneTimeEventDashboard(
          updatedEventData,
          channelId,
          teamObj?.details?.companyDetails?.bot_access_token,
          dashboardMetadataObj,
          runAt,
          true,
          false,
          null,
          null,
          teamId,
          "viewIncDetails",
          teamObj,
        );
        console.log("step 15:" + new Date());
      }

      console.log("step 11:" + new Date());

      return Promise.resolve();
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async acknowledgeSlackReplyInSMS(userId, msgText) {
    if (userId) {
      var userData = {};
      await slackapi.getUserDataByUserId(userId).then((response) => {
        userData = response;
      });
      if (userData && userData.USR_PHONE) {
        const body = sanitizeSmsText(msgText);
        const maskedPhone = userData.USR_PHONE.slice(-4).padStart(
          userData.USR_PHONE.length,
          "x",
        );
        console.log("[SMS] Sending to Twilio", {
          userId,
          eventId: userData.EVENT_ID,
          phone: maskedPhone,
          body,
          charCount: body.length,
        });
        await tClient.messages
          .create({
            body: body,
            from: "+18023277232",
            to: userData.USR_PHONE,
            statusCallback: `${process.env.BOT_END_POINT}/twilio-status?eventId=${userData.EVENT_ID}&userId=${userId}`,
          })
          .then((message) => {
            const numSegments =
              message?.numSegments ?? message?.num_segments ?? null;
            console.log("[SMS] Twilio accepted", {
              userId,
              eventId: userData.EVENT_ID,
              messageSid: message?.sid,
              numSegments,
            });
            smsSentResult = { success: true };
            var a = JSON.stringify(body);
            slackapi.SaveSmsLog(
              userId,
              "SEND_SUCCESS",
              a,
              JSON.stringify(body),
              userData.USR_PHONE,
            );
            slackapi.saveAllTypeQuerylogs(
              userId,
              "SMS",
              maskedPhone,
              userData.EVENT_ID,
              "SEND_SUCCESS",
              "",
              "",
              a,
              "",
              JSON.stringify({ numSegments, messageSid: message?.sid }),
            );
          })
          .catch((ex) => {
            console.log(ex);
            slackapi.SaveSmsLog(
              userId,
              "SEND_FAILED",
              JSON.stringify(body),
              JSON.stringify(ex),
              userData.USR_PHONE,
            );
            slackapi.saveAllTypeQuerylogs(
              userId,
              "SMS",
              maskedPhone,
              userData.EVENT_ID,
              "SEND_FAILED",
              "",
              "",
              JSON.stringify(body),
              "",
              JSON.stringify(ex),
            );
          });
      }
    }
  },
  async sendComment(
    eventResponse,
    responseMetadata,
    createdby,
    safeMsgText,
    dangerMsgText,
    msgAttachment,
    teamObj,
  ) {
    try {
      while (typeof responseMetadata == "string" && responseMetadata?.length) {
        responseMetadata = JSON.parse(responseMetadata);
      }
      if (eventResponse === "iamsafe") {
        await this.postMsgToUser(
          createdby,
          safeMsgText,
          msgAttachment,
          teamObj,
        );
      } else if (
        (eventResponse === "needassistance" &&
          responseMetadata != null &&
          responseMetadata != {} &&
          responseMetadata.channelId,
        responseMetadata.msgTimeStamp)
      ) {
        await teamObj?.details?.web.chat.update({
          channel: responseMetadata.channelId,
          ts: responseMetadata.msgTimeStamp,
          text: dangerMsgText,
          attachments: msgAttachment,
        });
      } else {
        await this.postMsgToChannel(
          createdby,
          dangerMsgText,
          msgAttachment,
          teamObj,
        );
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }

    if (
      responseMetadata != null &&
      responseMetadata.selectedChannelsIncResponse &&
      responseMetadata.selectedChannelsIncResponse.length > 0
    ) {
      await Promise.all(
        responseMetadata.selectedChannelsIncResponse.map(async (c) => {
          try {
            if (c == null) {
              return true;
            }
            if (eventResponse === "iamsafe") {
              await this.postMsgToChannel(
                c.channelId,
                safeMsgText,
                msgAttachment,
                teamObj,
              );
            } else if (
              eventResponse === "needassistance" &&
              c.channelId &&
              c.msgTimeStamp
            ) {
              await teamObj?.details?.web.chat.update({
                channel: c.channelId,
                ts: c.msgTimeStamp,
                text: dangerMsgText,
                attachments: msgAttachment,
              });
            } else {
              await this.postMsgToChannel(
                c.channelId,
                dangerMsgText,
                msgAttachment,
                teamObj,
              );
            }
          } catch (err) {
            errorNotifyMailServer.sendEmail(
              err,
              this.workspace_name,
              this.userId,
            );
          }
        }),
      );
    }
    if (
      responseMetadata != null &&
      responseMetadata.selectedUsersIncResponse &&
      responseMetadata.selectedUsersIncResponse.length > 0
    ) {
      await Promise.all(
        responseMetadata.selectedUsersIncResponse.map(async (u) => {
          try {
            if (u == null) {
              return true;
            }
            if (eventResponse === "iamsafe") {
              await this.postMsgToUser(
                u.userId,
                safeMsgText,
                msgAttachment,
                teamObj,
              );
            } else if (eventResponse === "needassistance") {
              await teamObj?.details?.web.chat.update({
                channel: u.channelId,
                ts: u.msgTimeStamp,
                text: dangerMsgText,
                attachments: msgAttachment,
              });
            } else {
              await this.postMsgToChannel(
                u.channelId,
                dangerMsgText,
                msgAttachment,
                teamObj,
              );
            }
          } catch (err) {
            errorNotifyMailServer.sendEmail(
              err,
              this.workspace_name,
              this.userId,
            );
          }
        }),
      );
    }
  },
  async submitEventComment(
    commentText,
    eventResponse,
    eventId,
    userId,
    payload,
    respond,
    runAt = null,
    teamObj = null,
  ) {
    try {
      let responseMetadata = {};
      const eventData = await slackapi.getEventData(eventId);
      const { createdby, eventname } = eventData;
      // const responseData = {
      //   comment: commentText,
      // };
      let msgAttachment = [];

      const safeMsgText = `Hi, <@${userId}> has marked safe for the Incident: *${eventname}*.`;
      const dangerMsgText = `Hi, <@${userId}> needs assistance for the Incident: *${eventname}*.`;
      const msgAttchmentColor =
        eventResponse === "iamsafe" ? "#7CD197" : "#ff0000";

      if (eventResponse === "iamsafe") {
        responseMetadata = {
          selectedChannelsIncResponse: eventData.selectedChannelsIncResponse,
          selectedUsersIncResponse: eventData.selectedUsersIncResponse,
        };
      } else {
        let mIndex = eventData?.members?.findIndex((m) => m.userid === userId);
        if (mIndex !== -1) {
          let memberData = eventData?.members[mIndex];
          if (runAt != null) {
            if (
              memberData != null &&
              memberData.recurrResponse != null &&
              memberData.recurrResponse.length > 0
            ) {
              memberData.recurrResponse.map((r) => {
                if (r.runAt === runAt) {
                  responseMetadata = r.responseMetadata;
                  return false;
                }
              });
            }
          } else {
            responseMetadata = memberData.responseMetadata;
          }
        }
      }

      // save comment text data into db (into event data)
      let attachmentText = "";
      if (commentText && commentText !== "") {
        slackapi.updateResposeComment(eventId, userId, commentText, runAt);
        slackapi.saveAllTypeQuerylogs(
          userId,
          "SLACK",
          "",
          eventId,
          "COMMENT",
          "",
          "",
          "",
          commentText,
          "",
        );
        msgAttachment = [
          {
            blocks: [
              {
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `*Comments:*\n${commentText}`,
                },
              },
            ],
          },
        ];

        // if (
        //   responseMetadata != null &&
        //   responseMetadata != {} &&
        //   responseMetadata != ""
        // )
        {
          // send the comment text data to the event creator, selected channels and users while creating incident
          this.sendComment(
            eventResponse,
            responseMetadata,
            createdby,
            safeMsgText,
            dangerMsgText,
            msgAttachment,
            teamObj,
          );
        }

        // respond to user after comment submitted
        let commentMsg =
          teamObj?.details?.messagesData?.msgForComments != null &&
          teamObj?.details?.messagesData?.msgForComments != ""
            ? teamObj?.details?.messagesData?.msgForComments
            : this.msgForComments;
        attachmentText = `:white_check_mark: ${commentMsg}`;
        attachmentText = attachmentText
          .replace("<workspace_name>", `*${this.workspace_name}*`)
          .replace("<incident_name>", eventname)
          .replace("<admin_name>", createdby);
      } else {
        // respond to user after blank/no comment submitted
        attachmentText = `:white_check_mark: Your safety status has been sent to *${this.workspace_name}* team.`;
      }

      let msgAttachmentGuidance = [
        {
          blocks: [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: attachmentText,
              },
            },
          ],
        },
      ];
      // if (eventData.guidance != null && eventData?.guidance?.length) {
      //   let guidanceBlock = [
      //     {
      //       type: "section",
      //       text: {
      //         type: "mrkdwn",
      //         text: `*Guidance:* \n ${eventData.guidance}`,
      //       },
      //     },
      //   ];
      //   msgAttachmentGuidance[0].blocks.push(guidanceBlock[0]);
      // }
      respond({
        text: " ",
        attachments: msgAttachmentGuidance,
        replace_original: true,
      });
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  sendDialogForm(triggerId, announcementForm, teamObj) {
    const dialog = JSON.stringify(announcementForm);
    teamObj?.details?.web.dialog
      .open({ dialog: dialog, trigger_id: triggerId })
      .then((res) => {
        if (res.status === 200 && res.data.ok) {
          return Promise.resolve("Successfully posted the dialog");
        }
        return Promise.resolve("Dialog could not be opened");
      })
      .catch(console.err);
  },
  sendModalForm(triggerId, attachmentJson, userID, teamObj, channelId) {
    teamObj?.details?.web.views
      .open({
        trigger_id: triggerId,
        view: JSON.stringify(attachmentJson),
        channel: channelId,
      })
      .then((res) => {
        if (userID != undefined && res.view) {
          const blocks = Array.isArray(attachmentJson?.blocks)
            ? attachmentJson.blocks
            : [];
          const targetBlock = blocks.find(
            (b) =>
              b &&
              b.block_id === "selectChannelIncResponse_block" &&
              b.element &&
              b.element.initial_conversations !== undefined,
          );

          if (targetBlock && targetBlock.element) {
            if (Array.isArray(targetBlock.element.initial_conversations)) {
              if (targetBlock.element.initial_conversations.length === 0) {
                targetBlock.element.initial_conversations = [userID];
              }
            } else if (
              targetBlock.element.initial_conversations == null
            ) {
              targetBlock.element.initial_conversations = [userID];
            } else if (typeof targetBlock.element.initial_conversations === "string") {
              try {
                const parsed = JSON.parse(targetBlock.element.initial_conversations);
                targetBlock.element.initial_conversations = Array.isArray(parsed)
                  ? parsed
                  : [];
                if (targetBlock.element.initial_conversations.length === 0) {
                  targetBlock.element.initial_conversations = [userID];
                }
              } catch (e) {
                targetBlock.element.initial_conversations = [userID];
              }
            } else {
              // If Slack payload produced a weird shape, fall back to array w/ current user.
              targetBlock.element.initial_conversations = [userID];
            }
          }
          this.updateModalForm(attachmentJson, res.view.id, teamObj);
          return Promise.resolve("Successfully posted the Modal");
        }
        return Promise.resolve("Modal could not be opened");
      })
      .catch(console.err);
  },
  /**
   * Slack multi_conversations_select requires initial_conversations to be string[].
   * Template data often has JSON strings or objects ({ userId/channelId }).
   */
  toSlackConversationIds(value) {
    let list = value;
    if (typeof list === "string") {
      const trimmed = list.trim();
      if (!trimmed || trimmed === "[]") return [];
      try {
        const parsed = JSON.parse(trimmed);
        list = Array.isArray(parsed) ? parsed : [trimmed];
      } catch (e) {
        // Single id string
        return trimmed ? [trimmed] : [];
      }
    }
    if (!Array.isArray(list)) return [];
    return list
      .map((item) => {
        if (typeof item === "string" && item.trim()) return item.trim();
        if (item && typeof item === "object") {
          const id =
            item.userId || item.channelId || item.id || item.value || "";
          return typeof id === "string" && id.trim() ? id.trim() : null;
        }
        return null;
      })
      .filter(Boolean);
  },
  normalizeSlackInitialConversations(view) {
    if (!view || !Array.isArray(view.blocks)) return view;

    view.blocks.forEach((block) => {
      if (!block || !block.element) return;
      if (block.element.initial_conversations === undefined) return;

      block.element.initial_conversations = this.toSlackConversationIds(
        block.element.initial_conversations,
      );
    });

    return view;
  },
  async updateModalForm(attachmentJson, viewId, teamObj) {
    const normalizedView = this.normalizeSlackInitialConversations(
      attachmentJson,
    );
    const modalView = JSON.stringify(normalizedView);
    try {
      await teamObj?.details?.web.views.update({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        view: modalView,
        view_id: viewId,
      });
      return Promise.resolve("Successfully posted the Modal");
    } catch (error) {
      console.error("Error updating modal form:", error);
      throw error;
    }
  },
  /**
   * Shows the saved attachments (with ✖️ buttons) ABOVE the upload box, keeping the upload box so more
   * files can be added. On save, saved attachments + new uploads are kept (resolveFilesForSave).
   * Used by the one-time and the recurring form. Returns true when a list was inserted.
   */
  insertSavedAttachmentList(formAttachment, recordId, files, fallbackBeforeBlockId) {
    if (!formAttachment?.blocks || !recordId || !files) return false;
    const previewBlocks = this.buildDraftAttachmentPreviewBlocks(recordId, files);
    // Only the header (no files after normalization): keep the form as it is.
    if (previewBlocks.length <= 1) return false;
    // Never insert twice (form rebuilt from a view that already has the list).
    formAttachment.blocks = formAttachment.blocks.filter(
      (b) =>
        b?.block_id !== "draft_attachments_header" &&
        !String(b?.block_id || "").startsWith("draft_attachment_row_"),
    );
    let insertIdx = formAttachment.blocks.findIndex(
      (b) => b?.block_id === "fileInput_block",
    );
    if (insertIdx < 0 && fallbackBeforeBlockId) {
      insertIdx = formAttachment.blocks.findIndex(
        (b) => b?.block_id === fallbackBeforeBlockId,
      );
    }
    if (insertIdx < 0) insertIdx = Math.min(10, formAttachment.blocks.length);
    formAttachment.blocks.splice(insertIdx, 0, ...previewBlocks);
    return true;
  },
  buildDraftAttachmentPreviewBlocks(draftEventId, files) {
    const normalizedFiles =
      Array.isArray(files)
        ? files
        : typeof files === "string"
          ? (() => {
              try {
                const parsed = JSON.parse(files);
                return Array.isArray(parsed) ? parsed : [];
              } catch (e) {
                return [];
              }
            })()
          : [];

    const safeFiles = normalizedFiles
      .filter((f) => f)
      .slice(0, 5);

    const headerText = `${safeFiles.length} saved attachment(s)`;
    const headerBlock = {
      type: "section",
      block_id: "draft_attachments_header",
      text: { type: "mrkdwn", text: headerText },
    };

    const rows = safeFiles.map((file, index) => {
      const displayName =
        (file && (file.name || file.filename)) || `image_${index + 1}.png`;
      return {
        type: "section",
        block_id: `draft_attachment_row_${index}`,
        text: {
          type: "mrkdwn",
          text: `${index + 1}. ${displayName}`,
        },
        accessory: {
          type: "button",
          // Slack doesn't support a true icon button; closest is an emoji/icon-only label.
          // Use default style (not danger) to match the close-icon look.
          text: { type: "plain_text", text: "✖️" },
          action_id: "delete_draft_attachment",
          value: `${draftEventId}:${index}`,
        },
      };
    });

    return [headerBlock, ...rows];
  },
  createUserBreakdownModal(breakdownLines, eventTitle) {
    // Build blocks from breakdown lines - show exactly what's in the message
    const blocks = [];

    // Add header
    // blocks.push({
    //   type: "header",
    //   text: {
    //     type: "plain_text",
    //     text: "User Breakdown Information",
    //     emoji: true,
    //   },
    // });

    blocks.push({
      type: "divider",
    });

    // Show all breakdown information exactly as it appears in the message
    breakdownLines.forEach((line) => {
      blocks.push({
        type: "section",
        text: {
          type: "mrkdwn",
          text: line,
        },
      });
    });

    return {
      type: "modal",
      callback_id: "userBreakdownModal",
      title: {
        type: "plain_text",
        text: "User Summary",
        emoji: true,
      },
      close: {
        type: "plain_text",
        text: "Close",
        emoji: true,
      },
      blocks: blocks,
    };
  },
  async generateUserBreakdownFromEventData(eventId, teamObj) {
    // Get event data and regenerate breakdown
    try {
      const eventData = await slackapi.getEventData(eventId);
      const users = await this.getUsers(teamObj, eventData, true);

      // Build breakdown similar to sendConfirmationMessage
      const breakdownLines = [];
      let hasChannels = false;
      let hasCountryCity = false;
      let hasIndividualUsers = false;
      const allGroups = [];

      // Get channel data if channels are selected
      if (
        eventData?.filterMembersByChannnel &&
        eventData.filterMembersByChannnel.length > 0 &&
        eventData.filterMembersByChannnel !== "[]"
      ) {
        hasChannels = true;
        try {
          let channelIds = eventData.filterMembersByChannnel;
          const mergedRes = await this.fetchMergedChannelMembers(
            teamObj.teamId,
            channelIds,
            teamObj?.details?.companyDetails?.bot_access_token
          );
          let allchanneluser = mergedRes.mergedUsers;
          
          let ChannelUserCount = await this.getChannelUserCounts(
            teamObj.teamId,
            channelIds,
            allchanneluser,
            teamObj?.details?.companyDetails?.bot_access_token,
          );

          const channelInfoMap = {};
          if (Array.isArray(ChannelUserCount)) {
            ChannelUserCount.forEach((ch) => {
              channelInfoMap[ch.channelId] = {
                channelName: ch.channelName,
                expectedCount: ch.count,
              };
            });
          }

          const channelUsersMap = {};
          if (Array.isArray(allchanneluser) && allchanneluser.length) {
            const teamMembersList =
              teamObj?.details?.teamMembers?.teamMembers || [];

            for (const userMeta of allchanneluser) {
              const memberId = userMeta?.user_id;
              if (!memberId) continue;

              const exists = teamMembersList.some(
                (user) => user.userId == memberId,
              );
              if (exists) {
                const channelId =
                  userMeta?.channel_id || userMeta?.team_channel_id;
                const channelInfo = channelInfoMap[channelId];
                const channelName =
                  channelInfo?.channelName || `#${channelId}` || "Unknown";

                if (!channelUsersMap[channelId]) {
                  channelUsersMap[channelId] = {
                    channelId,
                    channelName,
                    userIds: [],
                  };
                }
                channelUsersMap[channelId].userIds.push(memberId);
              }
            }
          }

          for (const channelId in channelUsersMap) {
            const channelData = channelUsersMap[channelId];
            const actualUsers = channelData.userIds.filter((user) =>
              users.includes(user),
            );
            const count = actualUsers.length;

            const channelName = channelData.channelName.startsWith("#")
              ? channelData.channelName
              : "#" + channelData.channelName;
            breakdownLines.push(`Users in channel ${channelName}: ${count}`);

            allGroups.push({
              type: "channel",
              name: channelData.channelName,
              userIds: actualUsers,
            });
          }
        } catch (err) {
          console.log("Error getting channel user counts:", err);
        }
      }

      // Get country/city data if filters are selected
      // Check for truthy values and non-empty strings
      const hasCountryFilter = eventData?.filterByCountry && eventData.filterByCountry.trim() !== "";
      const hasCityFilter = eventData?.filterByCity && eventData.filterByCity.trim() !== "";
      if (hasCountryFilter || hasCityFilter) {
        hasCountryCity = true;
        try {
          let filterStr = "teamId=" + eventData.teamId;
          filterStr += hasCountryFilter ? "&country=" + eventData.filterByCountry : "";
          filterStr += hasCityFilter ? "&city=" + eventData.filterByCity : "";
          
          let filteredUsers = await slackapi.getFilteredTeamMembers(filterStr);
          if (filteredUsers && filteredUsers.Table) {
            const countryCityUserIds = filteredUsers.Table.map((u) => u.USR_ID);
            const actualCountryCityUsers = countryCityUserIds.filter((user) =>
              users.includes(user),
            );
            const countryCityCount = actualCountryCityUsers.length;

            let locationLabel = "";
            if (hasCountryFilter && hasCityFilter) {
              locationLabel = `${eventData.filterByCountry} / ${eventData.filterByCity}`;
            } else if (hasCountryFilter) {
              locationLabel = eventData.filterByCountry;
            } else if (hasCityFilter) {
              locationLabel = eventData.filterByCity;
            }

            if (locationLabel) {
              breakdownLines.push(
                `Users in ${locationLabel}: ${countryCityCount}`,
              );

              allGroups.push({
                type: "location",
                name: locationLabel,
                userIds: actualCountryCityUsers,
              });
            }
          }
        } catch (err) {
          console.log("Error getting country/city user counts:", err);
        }
      }

      // Get individual users if selected
      // if (eventData?.eventMembers && eventData.eventMembers.length > 0) {
      hasIndividualUsers = true;
      try {
        const selectedIndividualUsers =
          typeof eventData.eventMembers === "string"
            ? JSON.parse(eventData.eventMembers)
            : eventData.eventMembers;

        const actualIndividualUsers = selectedIndividualUsers.filter((user) =>
          users.includes(user),
        );
        const individualCount = actualIndividualUsers.length;

        breakdownLines.push(`Users selected individually: ${individualCount}`);

        allGroups.push({
          type: "individual",
          name: "individual",
          userIds: actualIndividualUsers,
        });
      } catch (err) {
        console.log("Error getting individual user counts:", err);
      }
      //}

      // Calculate overlaps
      let overlapCount = 0;
      if (allGroups.length > 1) {
        overlapCount = this.calculateOverlapCount(allGroups, users);
        if (hasChannels && hasCountryCity && hasIndividualUsers) {
          breakdownLines.push(
            `Users in more than one selected group: ${overlapCount}`,
          );
        } else if (
          (hasChannels && hasCountryCity) ||
          (hasChannels && hasIndividualUsers) ||
          (hasCountryCity && hasIndividualUsers)
        ) {
          breakdownLines.push(
            `Users in more than one selected group: ${overlapCount}`,
          );
        } else if (hasChannels) {
          breakdownLines.push(
            `Users in more than one selected channel: ${overlapCount}`,
          );
        } else if (hasCountryCity) {
          breakdownLines.push(
            `Users in more than one selected location: ${overlapCount}`,
          );
        } else {
          breakdownLines.push(
            `Users in more than one selected group: ${overlapCount}`,
          );
        }
      } else {
        breakdownLines.push(`Users in more than one selected group: 0`);
      }

      // Add total unique users
      breakdownLines.push(`Total unique users: ${users.length}`);

      return this.createUserBreakdownModal(
        breakdownLines,
        eventData.eventname || "Event",
      );
    } catch (err) {
      console.log("Error generating user breakdown:", err);
      return null;
    }
  },
  getAnnouncementForm(callbackId = null, title = "", details = "") {
    return {
      title: "Create Incident",
      callback_id: callbackId,
      submit_label: "Create",
      elements: [
        {
          type: "text",
          name: "title",
          label: "Name of Incident",
          value: title,
        },
      ],
    };
  },
  async createDialogForm(
    teamId,
    callbackId = null,
    title = "",
    details = "",
    teamObj = null,
  ) {
    try {
      // Ensure we have an array of incidents; Slack dialog select elements
      // support a maximum of 100 options. To avoid validation_errors like
      // "Element 0 field `options` cannot have more than 100 options",
      // always cap the list to the 100 most recent incidents.
      let optionsList = Array.isArray(teamObj?.details?.incidents)
        ? teamObj?.details?.incidents
        : [];

      if (optionsList?.length > 100) {
        // Assumes incidents are appended over time, so the most recent entries
        // are at the end of the array. Keep only the last 100.
        optionsList = optionsList?.slice(-100);
      }

      if (optionsList.length === 0) {
        optionsList?.push({
          label: "--Select an Incident--",
          value: "--Select an Incident--",
        });
      }
      return {
        title: title ? title : "Incident List",
        callback_id: callbackId,
        elements: [
          {
            type: "select",
            name: "IncidentList",
            label: "Incident List",
            placeholder: "Select Incident",
            value:
              optionsList && optionsList.length
                ? optionsList[optionsList.length - 1].value
                : "--Select an Incident--",
            options: optionsList,
          },
        ],
      };
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },

  async sendContactUsForm(triggerId, channelId = null, teamObj = null) {
    let contactUsForm = parse(stringify(contactUsFormAttachment));
    contactUsForm.callback_id = `contactUsForm:${channelId}`;

    this.sendModalForm(triggerId, contactUsForm, null, teamObj);
  },
  getDaysObj(day) {
    let option = null;
    let eventDay = "";
    switch (day) {
      case "0":
        eventDay = "Sun";
        break;
      case "1":
        eventDay = "Mon";
        break;
      case "2":
        eventDay = "Tue";
        break;
      case "3":
        eventDay = "Wed";
        break;
      case "4":
        eventDay = "Thur";
        break;
      case "5":
        eventDay = "Fri";
        break;
      case "6":
        eventDay = "Sat";
        break;
      default:
        eventDay = "";
    }
    if (eventDay != "") {
      option = {
        text: {
          type: "plain_text",
          text: eventDay,
        },
        value: day,
      };
    }
    return option;
  },
  /** Match exact block_id or dynamic variants like eventName_block_load_<ts> */
  matchesBlockId(blockId, baseBlockId) {
    return (
      blockId === baseBlockId ||
      (typeof blockId === "string" &&
        blockId.startsWith(baseBlockId + "_"))
    );
  },
  /** Coerce API/Slack flags (bool, "True"/"False", 1/0) to a real boolean. */
  isTruthyFlag(value) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0 || value == null) return false;
    const s = String(value).trim().toLowerCase();
    return s === "true" || s === "1";
  },
  forceRefreshGuestUserBlock(formAttachment) {
    const guestBlock = formAttachment?.blocks?.find((b) =>
      this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
    );
    if (guestBlock) {
      guestBlock.block_id = `allowGuestUser_block_load_${Date.now()}`;
    }
  },
  resolveBlockState(formData, baseBlockId) {
    if (!formData) return undefined;
    if (formData[baseBlockId]) return formData[baseBlockId];
    const key = Object.keys(formData).find((k) =>
      this.matchesBlockId(k, baseBlockId),
    );
    return key ? formData[key] : undefined;
  },
  /**
   * What the user submitted for a multi-select / checkbox field.
   * Returns the array (possibly EMPTY = user cleared it), or undefined when the field is not in the
   * submitted state at all. Only undefined may fall back to the view's initial_* values; an empty
   * array is a real choice (e.g. "no specific members" / "guests unchecked") and must be saved as is.
   */
  getSubmittedSelection(formData, baseBlockId, actionIds, field) {
    const block = this.resolveBlockState(formData, baseBlockId);
    if (!block) return undefined;
    for (const actionId of actionIds) {
      if (block[actionId]) return block[actionId][field] || [];
    }
    return undefined;
  },
  findViewBlock(blocks, baseBlockId) {
    if (!blocks) return undefined;
    return blocks.find((b) => this.matchesBlockId(b?.block_id, baseBlockId));
  },
  getViewBlockId(blocks, baseBlockId) {
    return this.findViewBlock(blocks, baseBlockId)?.block_id || baseBlockId;
  },
  /**
   * Slack views.update preserves plain_text_input values when block_id is unchanged.
   * Rename block_ids so template/copy/draft initial_value is shown.
   */
  forceRefreshPlainTextBlocks(formAttachment, baseBlockIds = []) {
    if (!formAttachment?.blocks?.length || !baseBlockIds.length) return;
    const ts = Date.now();
    baseBlockIds.forEach((baseId, idx) => {
      const block = formAttachment.blocks.find((b) =>
        this.matchesBlockId(b?.block_id, baseId),
      );
      if (block) {
        // Keep a stable base prefix so matchesBlockId still works on later updates
        block.block_id = `${baseId}_load_${ts}_${idx}`;
      }
    });
  },
  /**
   * Copy plain_text values from the open modal into a freshly rebuilt form.
   * When overwrite=false, keeps values already set (e.g. by setInitialValue on template load).
   * When overwrite=true, current modal state wins (checkbox/dropdown rebuilds).
   */
  restorePlainTextInputsFromView(
    formAttachment,
    view,
    fieldMap = {},
    { overwrite = false } = {},
  ) {
    if (!formAttachment?.blocks?.length || !view) return;
    Object.entries(fieldMap).forEach(([baseId, actionId]) => {
      const block = formAttachment.blocks.find((b) =>
        this.matchesBlockId(b?.block_id, baseId),
      );
      if (!block?.element) return;
      // Keep values already applied (template/copy/draft load)
      if (
        !overwrite &&
        block.element.initial_value != null &&
        block.element.initial_value !== ""
      ) {
        return;
      }
      const stateBlock = this.resolveBlockState(view.state?.values, baseId);
      if (stateBlock && stateBlock[actionId]) {
        const stateVal = stateBlock[actionId].value;
        if (stateVal != null) {
          block.element.initial_value = stateVal;
          return;
        }
      }
      const prevBlock = this.findViewBlock(view.blocks, baseId);
      if (prevBlock?.element?.initial_value != null) {
        block.element.initial_value = prevBlock.element.initial_value;
      }
    });
  },
  getPlainTextFieldMapForForm(formAttachment) {
    const fieldMap = {
      eventName_block: "eventName_action",
      guidance_block: "guidance_action",
      templateName: "template",
      additionalInfo_type3_block: "additionalInfo_type3_action",
      travelUpdate_type4_block: "travelUpdate_type4_action",
      contactInfo_type4_block: "contactInfo_type4_action",
      situation_type5_block: "situation_type5_action",
      additionalInfo_type5_block: "additionalInfo_type5_action",
    };
    // Only include fields that exist on this form
    const present = {};
    Object.keys(fieldMap).forEach((baseId) => {
      if (
        formAttachment?.blocks?.some((b) =>
          this.matchesBlockId(b?.block_id, baseId),
        )
      ) {
        present[baseId] = fieldMap[baseId];
      }
    });
    return present;
  },
  /**
   * After any modal rebuild, restore typed/loaded text fields and rename block_ids
   * so Slack applies them (needed after template load uses dynamic block_ids).
   */
  syncPlainTextInputsForModalUpdate(
    formAttachment,
    view,
    { skipRestore = false, eventData = null, preferEventData = false } = {},
  ) {
    const fieldMap = this.getPlainTextFieldMapForForm(formAttachment);
    const baseIds = Object.keys(fieldMap);
    if (!baseIds.length) return;
    if (preferEventData && eventData) {
      // Template/copy/draft switch: always show the newly loaded record
      this.applyEventDataToPlainTextFields(formAttachment, eventData);
    } else if (!skipRestore) {
      // Prefer whatever the user currently sees in the modal
      this.restorePlainTextInputsFromView(formAttachment, view, fieldMap, {
        overwrite: true,
      });
    }
    this.forceRefreshPlainTextBlocks(formAttachment, baseIds);
  },
  setInitialValue(
    formAttachment,
    eventData,
    eventType,
    isTemplateChange = false,
  ) {
    formAttachment.blocks.map((o) => {
      if (
        o.block_id == "incidentType_block" &&
        eventData.incidentType != null
      ) {
        // Restore incident type from saved data (1 = Safety Check, 2 = Safety Alert)
        // Convert to string for comparison with option values (which are strings "1" or "2")
        const incidentTypeValue = String(eventData.incidentType);
        const incidentTypeOption = o.element.options.find(
          (opt) => opt.value === incidentTypeValue,
        );
        if (incidentTypeOption) {
          // Create a new object copy, not just a reference
          // Ensure emoji property is included if it exists
          const textObj = {
            type: incidentTypeOption.text.type,
            text: incidentTypeOption.text.text,
          };
          if (incidentTypeOption.text.emoji !== undefined) {
            textObj.emoji = incidentTypeOption.text.emoji;
          }
          o.element.initial_option = {
            text: textObj,
            value: incidentTypeOption.value,
          };
          console.log(
            "setInitialValue: Set incidentType_block initial_option to:",
            incidentTypeValue,
            "text:",
            incidentTypeOption.text.text,
          );
          console.log(
            "setInitialValue: initial_option object:",
            JSON.stringify(o.element.initial_option),
          );

          // Don't change action_id here - we'll do it at the very end before updateModalForm
          // This ensures it's only changed once and after all operations
        }
      } else if (o.block_id == "eventName_block") {
        if (eventData.eventname != null && eventData.eventname.length > 0) {
          o.element.initial_value =
            isTemplateChange || eventData.isDraft
              ? eventData.eventname
              : "Copy of " + eventData.eventname;
        } else if (isTemplateChange) {
          delete o.element.initial_value;
        }
      } else if (o.block_id == "guidance_block") {
        if (eventData.guidance != null && eventData.guidance.length > 0) {
          o.element.initial_value = eventData.guidance;
        } else if (isTemplateChange) {
          delete o.element.initial_value;
        }
      } else if (
        o.block_id == "selectChannel_block" &&
        eventData.filterMembersByChannnel != null &&
        eventData.filterMembersByChannnel.length > 0
      ) {
        o.element.initial_conversations = this.toSlackConversationIds(
          eventData.filterMembersByChannnel,
        );
      } else if (o.block_id == "allowGuestUser_block") {
        if (this.isTruthyFlag(eventData.allowGuestUsers)) {
          o.elements[0].initial_options = o.elements[0].options;
        } else {
          delete o.elements[0].initial_options;
        }
      } else if (
        o.block_id == "eventDays_block" &&
        eventType == "recurring" &&
        eventData.occursEvery != null &&
        eventData.occursEvery.length > 0
      ) {
        let eventDayInitialsOptions = [];
        eventData.occursEvery.map((d) => {
          const dayOptionObj = this.getDaysObj(d);
          if (dayOptionObj != null) {
            eventDayInitialsOptions.push(dayOptionObj);
          }
        });
        if (eventDayInitialsOptions.length > 0) {
          o.accessory.initial_options = eventDayInitialsOptions;
        }
      } else if (
        o.block_id == "startDate_block" &&
        eventType == "recurring" &&
        eventData.eventStartDate != null
      ) {
        o.elements[0].initial_date = eventData.eventStartDate;
        if (
          eventData.eventStartTime != null &&
          eventData.eventStartTime != ""
        ) {
          let startTime = convertTime12to24(eventData.eventStartTime);
          o.elements[1].initial_time = startTime;
        }
      } else if (
        o.block_id == "endDate_block" &&
        eventType == "recurring" &&
        eventData.eventEndDate != null
      ) {
        o.elements[0].initial_date = eventData.eventEndDate;
        if (eventData.eventEndTime != null && eventData.eventEndTime != "") {
          let endTime = convertTime12to24(eventData.eventEndTime);
          o.elements[1].initial_time = endTime;
        }
      } else if (
        o.block_id == "selectUsers_block" &&
        eventData.eventMembers != null &&
        eventData.eventMembers.length > 0
      ) {
        o.element.initial_conversations = this.toSlackConversationIds(
          eventData.eventMembers,
        );
      } else if (
        o.block_id == "selectChannelIncResponse_block" &&
        eventData.selectedChannelsIncResponse != null &&
        eventData.selectedChannelsIncResponse.length > 0
      ) {
        o.element.initial_conversations = this.toSlackConversationIds(
          eventData.selectedChannelsIncResponse,
        );
      } else if (
        o.block_id == "selectUsersIncResponse_block" &&
        eventData.selectedUsersIncResponse != null &&
        eventData.selectedUsersIncResponse.length > 0
      ) {
        o.element.initial_conversations = this.toSlackConversationIds(
          eventData.selectedUsersIncResponse,
        );
        o.element.action_id += "_change";
      } else if (
        o.block_id == "additionalInfo_type3_block" &&
        eventData.custom_textBox_1 != null &&
        eventData.custom_textBox_1.length > 0
      ) {
        // Type 3: Important Bulletin - Additional Information from custom_textBox_1
        o.element.initial_value = eventData.custom_textBox_1;
      } else if (
        o.block_id == "travelUpdate_type4_block" &&
        eventData.custom_textBox_1 != null &&
        eventData.custom_textBox_1.length > 0
      ) {
        // Type 4: Travel Advisory - Travel Update from custom_textBox_1
        o.element.initial_value = eventData.custom_textBox_1;
      } else if (
        o.block_id == "contactInfo_type4_block" &&
        eventData.custom_textBox_2 != null &&
        eventData.custom_textBox_2.length > 0
      ) {
        // Type 4: Travel Advisory - Contact Information from custom_textBox_2
        o.element.initial_value = eventData.custom_textBox_2;
      } else if (
        o.block_id == "situation_type5_block" &&
        eventData.custom_textBox_1 != null &&
        eventData.custom_textBox_1.length > 0
      ) {
        // Type 5: Stakeholder Notice - Situation from custom_textBox_1
        o.element.initial_value = eventData.custom_textBox_1;
      } else if (
        o.block_id == "additionalInfo_type5_block" &&
        eventData.custom_textBox_2 != null &&
        eventData.custom_textBox_2.length > 0
      ) {
        // Type 5: Stakeholder Notice - Additional Information from custom_textBox_2
        o.element.initial_value = eventData.custom_textBox_2;
      }
    });
  },
  setPreviousValues(formAttachment, view) {
    formAttachment.blocks.map((o) => {
      var block =
        view.blocks.filter((block) => block.block_id == o.block_id)[0] ||
        this.findViewBlock(view.blocks, o.block_id);
      var stateBlock =
        view.state.values[o.block_id] ||
        this.resolveBlockState(view.state.values, o.block_id);
      if (o.block_id == "eventName_block") {
        o.element.initial_value =
          stateBlock && stateBlock.eventName_action.value
            ? stateBlock.eventName_action.value
            : block?.element?.initial_value;
      } else if (o.block_id == "guidance_block") {
        o.element.initial_value =
          stateBlock && stateBlock.guidance_action.value
            ? stateBlock.guidance_action.value
            : block?.element?.initial_value;
      } else if (o.block_id == "selectChannel_block") {
        // Prefer Slack state even when empty (do not treat [] as missing).
        if (stateBlock?.channel_select_action) {
          o.element.initial_conversations = this.toSlackConversationIds(
            stateBlock.channel_select_action.selected_conversations || [],
          );
        } else {
          o.element.initial_conversations = this.toSlackConversationIds(
            block?.element?.initial_conversations,
          );
        }
      } else if (o.block_id == "allowGuestUser_block") {
        // Slack checkboxes use selected_options (not selected_actions).
        // Never fall back to view.blocks initial_options — those stay checked after
        // template load even when the user has unchecked the box in state.
        if (stateBlock?.allowGuestUser_action) {
          const selected =
            stateBlock.allowGuestUser_action.selected_options || [];
          if (selected.length > 0) {
            o.elements[0].initial_options = selected;
          } else {
            delete o.elements[0].initial_options;
          }
        } else {
          delete o.elements[0].initial_options;
        }
      } else if (o.block_id == "allowConsultants_block") {
        if (stateBlock?.allowConsultants_action) {
          const selected =
            stateBlock.allowConsultants_action.selected_options || [];
          if (selected.length > 0) {
            o.elements[0].initial_options = selected;
          } else {
            delete o.elements[0].initial_options;
          }
        } else {
          delete o.elements[0].initial_options;
        }
      } else if (o.block_id == "eventDays_block") {
        if (block && block.accessory.initial_options) {
          o.accessory.initial_options = block.accessory.initial_options;
        }
      } else if (o.block_id == "startDate_block") {
        o.elements[0].initial_date =
          stateBlock?.startDate_action?.selected_date ||
          (block && block.elements[0].initial_date);
        if (o.elements[1]) {
          o.elements[1].initial_time =
            stateBlock?.startDateTime_action?.selected_time ||
            block?.elements?.[1]?.initial_time;
        }
      } else if (o.block_id == "endDate_block") {
        o.elements[0].initial_date =
          stateBlock?.endDate_action?.selected_date ||
          (block && block.elements[0].initial_date);
        if (o.elements[1]) {
          o.elements[1].initial_time =
            stateBlock?.endDateTime_action?.selected_time ||
            block?.elements?.[1]?.initial_time;
        }
      } else if (o.block_id == "selectUsers_block") {
        if (stateBlock?.users_select_action) {
          o.element.initial_conversations = this.toSlackConversationIds(
            stateBlock.users_select_action.selected_conversations || [],
          );
        } else {
          o.element.initial_conversations = this.toSlackConversationIds(
            block?.element?.initial_conversations,
          );
        }
      } else if (o.block_id == "selectChannelIncResponse_block") {
        if (stateBlock?.channel_select_action_inc_response) {
          o.element.initial_conversations = this.toSlackConversationIds(
            stateBlock.channel_select_action_inc_response
              .selected_conversations || [],
          );
        } else {
          o.element.initial_conversations = this.toSlackConversationIds(
            block?.element?.initial_conversations,
          );
        }
      } else if (o.block_id == "selectUsersIncResponse_block") {
        const usersAction =
          stateBlock?.users_select_action_inc_response ||
          stateBlock?.users_select_action_inc_response_change;
        if (usersAction) {
          o.element.initial_conversations = this.toSlackConversationIds(
            usersAction.selected_conversations || [],
          );
        } else {
          o.element.initial_conversations = this.toSlackConversationIds(
            block?.element?.initial_conversations,
          );
        }
      } else if (o.block_id == "saveAsTemplate") {
        const saveAction = stateBlock?.save_as_template;
        if (saveAction) {
          const selected = saveAction.selected_options || [];
          if (selected.length > 0) {
            o.elements[0].initial_options = selected;
          } else {
            delete o.elements[0].initial_options;
          }
        }
      }
    });
  },
  async sendOneTimeEventForm(
    triggerId,
    channelId = null,
    userID,
    updateModel = false,
    viewId = null,
    copyIncident = false,
    eventData = null,
    isTemplate = false,
    isTemplateChange = false,
    payload,
    teamObj,
    isCountryChange = false,
    incidentType = null,
  ) {
    // Always start with a fresh copy of the form to ensure all blocks are present
    let oneTimeEventFormAttchment = parse(stringify(oneTimeEventForm));
    // console.log("starting sendOneTimeEventForm" + new Date());

    // Determine incidentType FIRST, before any operations, so we can use it throughout
    // Priority order: function parameter > eventData (template/copy) > user action > view state > default
    let determinedIncidentType = null;
    if (incidentType !== null && incidentType !== undefined) {
      determinedIncidentType = parseInt(incidentType) || 1;
      console.log(
        "EARLY: Using incidentType from function parameter:",
        determinedIncidentType,
      );
    } else if (eventData && eventData.incidentType) {
      determinedIncidentType = parseInt(eventData.incidentType) || 1;
      console.log(
        "EARLY: Using incidentType from eventData:",
        determinedIncidentType,
      );
    }
    oneTimeEventForm.title.text = "Create Incident";
    const resolvedChannelId = channelId || "";
    // Include incidentType and eventName in callback_id so we can retrieve them on form submission
    // Format: createOneTimeEvent:channelId:eventname:incidentType
    const finalIncidentTypeForCallback =
      determinedIncidentType !== null
        ? determinedIncidentType
        : incidentType !== null
          ? parseInt(incidentType)
          : 1;
    // Include eventName in callback_id when loading template/copy (not just for drafts)
    // This ensures we can retrieve it if form submission doesn't include it
    const getCallbackEventName = () => {
      if (
        !eventData ||
        !eventData.eventname ||
        !(eventData.isDraft || isTemplateChange || copyIncident)
      ) {
        return "";
      }
      if (copyIncident && !(eventData.isDraft || isTemplateChange)) {
        return `Copy of ${eventData.eventname}`;
      }
      return eventData.eventname;
    };
    const eventNamePart = getCallbackEventName();
    const buildPrivateMetadata = (
      metadataEventName,
      metadataIncidentTypeValue,
    ) => {
      const metadata = {
        channelId: resolvedChannelId,
        incidentType: metadataIncidentTypeValue,
      };
      if (metadataEventName) {
        metadata.eventName = metadataEventName;
      }
      if (copyIncident && eventData?.id) {
        metadata.sourceEventId = eventData.id;
      }
      if (eventData?.isDraft && eventData?.id) {
        metadata.draftEventId = eventData.id;
        metadata.isDraftEvent = true;
      }
      return JSON.stringify(metadata);
    };
    oneTimeEventFormAttchment.callback_id = `createOneTimeEvent:${resolvedChannelId}:${eventNamePart}:${finalIncidentTypeForCallback}`;
    oneTimeEventFormAttchment.private_metadata = buildPrivateMetadata(
      eventNamePart,
      finalIncidentTypeForCallback,
    );
    let actionId =
      payload && payload.actions ? payload?.actions[0].action_id : "-1";

    // Get incident type - Priority: 1. Function parameter (passed from action handler), 2. From payload actions, 3. From eventData, 4. From payload view state, 5. Default
    // IMPORTANT: Function parameter takes highest priority because it's passed directly from incidentType_action handler
    // Values: 1 = Safety Check, 2 = Safety Alert
    // Priority order: function parameter > eventData (template/copy) > user action > view state > default
    // Use the early determined value if we have it, otherwise determine it now
    if (
      determinedIncidentType !== null &&
      determinedIncidentType !== undefined
    ) {
      incidentType = determinedIncidentType;
      console.log("Using early determined incidentType:", incidentType);
    } else if (incidentType !== null && incidentType !== undefined) {
      // Use the parameter if it's provided (this is the most reliable source when switching types)
      incidentType = parseInt(incidentType) || 1;
      console.log("Using incidentType from function parameter:", incidentType);
    } else if (eventData && eventData.incidentType) {
      // Prioritize eventData when loading template/copy - this is more reliable than view state
      incidentType = parseInt(eventData.incidentType) || 1;
      console.log("Using incidentType from eventData:", incidentType);
    } else if (
      payload &&
      payload.actions &&
      payload.actions.length > 0 &&
      payload.actions[0].action_id === "incidentType_action"
    ) {
      // When type dropdown is changed, get value from action
      incidentType = parseInt(payload.actions[0].selected_option?.value) || 1;
      console.log("Using incidentType from payload action:", incidentType);
    } else if (
      payload &&
      payload.view &&
      payload.view.state &&
      payload.view.state.values &&
      payload.view.state.values.incidentType_block
    ) {
      // First try selected_option (user changed the dropdown)
      if (
        payload.view.state.values.incidentType_block.incidentType_action
          ?.selected_option?.value
      ) {
        incidentType =
          parseInt(
            payload.view.state.values.incidentType_block.incidentType_action
              .selected_option.value,
          ) || 1;
        console.log(
          "Using incidentType from view state selected_option:",
          incidentType,
        );
      } else if (payload.view && payload.view.blocks) {
        // Fallback: Read from initial_option in view blocks (this is what Slack actually displays)
        const incidentTypeBlock = payload.view.blocks.find(
          (b) => b.block_id === "incidentType_block",
        );
        if (
          incidentTypeBlock &&
          incidentTypeBlock.element &&
          incidentTypeBlock.element.initial_option
        ) {
          incidentType =
            parseInt(incidentTypeBlock.element.initial_option.value) || 1;
          console.log(
            "Using incidentType from view blocks initial_option:",
            incidentType,
          );
        } else {
          incidentType = 1;
          console.log(
            "Using default incidentType from view state (no selected_option or initial_option found)",
          );
        }
      } else {
        incidentType = 1;
        console.log(
          "Using default incidentType from view state (no selected_option found)",
        );
      }
    } else {
      incidentType = 1; // default (Safety Check)
      console.log("Using default incidentType:", incidentType);
    }

    // Debug log to verify incident type detection
    console.log(
      "sendOneTimeEventForm - Final incidentType:",
      incidentType,
      "blocks before filter:",
      oneTimeEventFormAttchment.blocks.length,
    );

    // CRITICAL: Call setInitialValue BEFORE filtering
    // This is how it worked before adding the 4 fields - setInitialValue was called on the full blocks array
    // This ensures initial_option is set on all blocks before filtering, and preserved after filtering
    // Do NOT re-apply full template values on country/checkbox rebuilds — that clears
    // Title/Guidance the user already has in the modal. Only load on template/copy/draft.
    if (
      (copyIncident ||
        isTemplateChange ||
        (eventData != null && eventData.isDraft)) &&
      eventData != null
    ) {
      this.setInitialValue(
        oneTimeEventFormAttchment,
        eventData,
        "onetime",
        isTemplateChange,
      );
      console.log("setInitialValue called BEFORE filtering");
    }

    // Filter blocks based on incident type
    // Types 2, 3, 4, 5: Safety Alert, Important Bulletin, Travel Advisory, Stakeholder Notice
    // These types don't have response blocks (selectChannelIncResponse_block, selectUsersIncResponse_block)
    // Type 1: Safety Check - keeps all blocks
    if (
      incidentType === 2 ||
      incidentType === 3 ||
      incidentType === 4 ||
      incidentType === 5
    ) {
      // For types 2, 3, 4, 5: Show Type, Title, Guidance (except type 5), Send to members,
      // Send to channels, Guest users, Include Consultants, Countries, Cities, Save as template
      // Plus type-specific fields that will be added dynamically
      const allowedBlockIds = [
        "incidentType_block",
        "eventName_block",
        "template_title_block",
        "template_block",
        // guidance_block is for types 2, 3, 4, but NOT for type 5 (Stakeholder Notice)
        ...(incidentType !== 5 ? ["guidance_block"] : []),
        "selectUsers_block",
        "selectChannel_block",
        "allowGuestUser_block",
        "allowConsultants_block",
        "Country_City_block",
        "saveAsTemplate",
        // Type-specific fields
        "additionalInfo_type3_block",
        "travelUpdate_type4_block",
        "contactInfo_type4_block",
        "situation_type5_block",
        "additionalInfo_type5_block",
      ];
      oneTimeEventFormAttchment.blocks =
        oneTimeEventFormAttchment.blocks.filter((block) => {
          // Keep blocks with allowed block_ids (including _load_<ts> variants)
          if (
            block.block_id &&
            allowedBlockIds.some((id) => this.matchesBlockId(block.block_id, id))
          ) {
            return true;
          }
          // Keep city blocks (they have dynamic block_ids like "cityChange[country]")
          if (block.block_id && block.block_id.startsWith("cityChange")) {
            return true;
          }
          // Remove template section and template block for safety alert
          if (
            block.type === "section" &&
            block.text &&
            block.text.text === "Select Template"
          ) {
            return false;
          }
          if (block.block_id === "template_block") {
            return false;
          }
          // Remove blocks that are not in the allowed list for Safety Alert (2)
          // Specifically remove: fileInput_block, selectChannelIncResponse_block, selectUsersIncResponse_block, etc.
          if (
            block.block_id === "fileInput_block" ||
            block.block_id === "selectChannelIncResponse_block" ||
            block.block_id === "selectUsersIncResponse_block" ||
            block.block_id === "orecurrence"
          ) {
            return false;
          }
          // Remove all other blocks for types 2, 3, 4, 5
          return false;
        });
      console.log(
        `Filtered blocks for incident type ${incidentType}. Remaining blocks:`,
        oneTimeEventFormAttchment.blocks.length,
      );

      // IMMEDIATELY AFTER FILTERING: Add type-specific blocks for types 3, 4, 5
      // This ensures they are added early and available throughout the rest of the function
      if (incidentType === 3 || incidentType == 3) {
        console.log(
          "IMMEDIATE CHECK after filtering - Type 3 detected, adding additionalInfo_type3_block",
        );
        const existingBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id === "additionalInfo_type3_block",
        );
        if (!existingBlock) {
          const guidanceIndex = oneTimeEventFormAttchment.blocks.findIndex(
            (b) => b.block_id === "guidance_block",
          );
          const eventNameIndex = oneTimeEventFormAttchment.blocks.findIndex(
            (b) => b.block_id === "eventName_block",
          );
          let insertIndex = oneTimeEventFormAttchment.blocks.length;
          if (guidanceIndex >= 0) {
            insertIndex = guidanceIndex + 1;
          } else if (eventNameIndex >= 0) {
            insertIndex = eventNameIndex + 1;
          }
          const additionalInfoBlock = {
            type: "input",
            block_id: "additionalInfo_type3_block",
            optional: true,
            element: {
              type: "plain_text_input",
              placeholder: {
                type: "plain_text",
                text: "Enter additional information...",
              },
              multiline: true,
              action_id: "additionalInfo_type3_action",
              max_length: 500,
            },
            label: {
              type: "plain_text",
              text: "Additional Information",
              emoji: true,
            },
          };
          if (eventData && eventData.custom_textBox_1) {
            additionalInfoBlock.element.initial_value =
              eventData.custom_textBox_1;
          }
          oneTimeEventFormAttchment.blocks.splice(
            insertIndex,
            0,
            additionalInfoBlock,
          );
          console.log(
            "IMMEDIATE CHECK - Added additionalInfo_type3_block at index:",
            insertIndex,
            "total blocks:",
            oneTimeEventFormAttchment.blocks.length,
          );
        }
      }

      // Hide Guidance field for type 5 (Stakeholder Notice)
      if (incidentType === 5) {
        const guidanceBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id === "guidance_block",
        );
        if (guidanceBlock) {
          // Remove guidance block for type 5
          oneTimeEventFormAttchment.blocks =
            oneTimeEventFormAttchment.blocks.filter(
              (b) => b.block_id !== "guidance_block",
            );
          console.log("Removed guidance_block for type 5 (Stakeholder Notice)");
        }
      }

      // After filtering, re-set incidentType_block initial_option using the determined incidentType
      // This ensures it's set correctly even after filtering creates new array
      // Use the determined incidentType (which should already prioritize eventData if loading template)
      const incidentTypeAfterFilter = incidentType; // This should already be set correctly from eventData if loading template
      if (
        incidentTypeAfterFilter != null &&
        incidentTypeAfterFilter !== undefined
      ) {
        const incidentTypeBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id === "incidentType_block",
        );
        if (incidentTypeBlock && incidentTypeBlock.element) {
          const incidentTypeValue = String(incidentTypeAfterFilter);
          const incidentTypeOption = incidentTypeBlock.element.options.find(
            (opt) => opt.value === incidentTypeValue,
          );
          if (incidentTypeOption) {
            // Create a new object copy, not just a reference
            const textObj = {
              type: incidentTypeOption.text.type,
              text: incidentTypeOption.text.text,
            };
            if (incidentTypeOption.text.emoji !== undefined) {
              textObj.emoji = incidentTypeOption.text.emoji;
            }
            // Delete existing initial_option first to force Slack to recognize the change
            delete incidentTypeBlock.element.initial_option;
            // Set new initial_option
            incidentTypeBlock.element.initial_option = {
              text: textObj,
              value: incidentTypeOption.value,
            };
            console.log(
              "After filtering: Set incidentType_block initial_option to:",
              incidentTypeValue,
              "text:",
              incidentTypeOption.text.text,
            );
          }
        }
      }
    } else {
      // For Safety Check (1), we explicitly DO NOT filter - all blocks remain
      // This ensures all fields are shown when switching back from Safety Alert
      // Verify we have all blocks by checking for key blocks that should exist
      const requiredBlocks = [
        "incidentType_block",
        "template_block",
        "eventName_block",
        "fileInput_block",
        "guidance_block",
        "orecurrence",
        "selectChannel_block",
        "allowGuestUser_block",
        "selectUsers_block",
        "selectChannelIncResponse_block",
        "selectUsersIncResponse_block",
        "saveAsTemplate",
      ];
      const missingBlocks = requiredBlocks.filter(
        (id) =>
          !oneTimeEventFormAttchment.blocks.some((b) =>
            this.matchesBlockId(b?.block_id, id),
          ),
      );
      if (missingBlocks.length > 0) {
        console.warn("Safety check - Missing blocks detected:", missingBlocks);
        // Recreate form if blocks are missing (shouldn't happen, but safety check)
        oneTimeEventFormAttchment = parse(stringify(oneTimeEventForm));
        // Include incidentType and eventName in callback_id so we can retrieve them on form submission
        // Format: createOneTimeEvent:channelId:eventname:incidentType
        const finalIncidentTypeForCallbackRecreate =
          determinedIncidentType !== null
            ? determinedIncidentType
            : incidentType !== null
              ? parseInt(incidentType)
              : 1;
        // Include eventName in callback_id when loading template/copy (not just for drafts)
        const eventNamePartRecreate = getCallbackEventName();
        oneTimeEventFormAttchment.callback_id = `createOneTimeEvent:${resolvedChannelId}:${eventNamePartRecreate}:${finalIncidentTypeForCallbackRecreate}`;
        oneTimeEventFormAttchment.private_metadata = buildPrivateMetadata(
          eventNamePartRecreate,
          finalIncidentTypeForCallbackRecreate,
        );
        // Re-apply title
        oneTimeEventForm.title.text = "Create Incident";
        console.log(
          "Recreated form - all blocks restored. Total blocks:",
          oneTimeEventFormAttchment.blocks.length,
        );
      } else {
        console.log(
          "Safety check - All required blocks present. Total blocks:",
          oneTimeEventFormAttchment.blocks.length,
        );
      }
    }

    // Note: usersBlockIndex is now 16 after adding incidentType_block, but we'll use block_id instead
    let usersBlockIndex = 16;
    try {
      // setInitialValue is now called BEFORE filtering (moved up earlier in the function)
      // This ensures it works the same way as before adding the 4 fields
      // The initial_option is set on all blocks before filtering, so it's preserved after filtering

      if (
        (copyIncident ||
          isTemplateChange ||
          isCountryChange ||
          (eventData != null && eventData.isDraft)) &&
        eventData != null
      ) {
        // Draft / template reopen: show saved attachments with ✖️ buttons (text-only).
        if (
          (eventData?.isDraft || isTemplateChange || eventData?.isTemplate) &&
          eventData?.files
        ) {
          if (
            this.insertSavedAttachmentList(
              oneTimeEventFormAttchment,
              eventData.id,
              eventData.files,
              "guidance_block",
            )
          ) {
            usersBlockIndex = 16;
          }
        }
      } else if (
        actionId == "recurrence_radio_btn_action" &&
        payload.view.state.values.template_block &&
        payload.view.state.values.template_block.templateChange
          .selected_option &&
        payload.view.state.values.template_block.templateChange.selected_option
          .value != "none"
      ) {
        this.setPreviousValues(oneTimeEventFormAttchment, payload.view);
        // Switched back from Recurring with a template selected: show its saved attachments too.
        const switchedTemplateId =
          payload.view.state.values.template_block.templateChange.selected_option.value;
        try {
          const tpl = await slackapi.getEventData(switchedTemplateId);
          if (tpl?.files) {
            this.insertSavedAttachmentList(
              oneTimeEventFormAttchment,
              switchedTemplateId,
              tpl.files,
              "guidance_block",
            );
          }
        } catch (e) {
          console.log("Could not load template attachments for the form:", e);
        }
      }

      // When country/city are changed or removed, preserve manually selected users from view state
      if (isCountryChange && payload && payload.view) {
        this.setPreviousValues(oneTimeEventFormAttchment, payload.view);
      }

      // Save as template / guest checkbox / other rebuilds: keep current guest + members
      // (do not run on template/copy/draft loads — those use setInitialValue from eventData).
      if (
        updateModel &&
        payload?.view &&
        !isTemplateChange &&
        !copyIncident &&
        !eventData?.isDraft &&
        !isCountryChange &&
        actionId != "recurrence_radio_btn_action"
      ) {
        this.setPreviousValues(oneTimeEventFormAttchment, payload.view);
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }

    if (updateModel || copyIncident) {
      let usersBlock = oneTimeEventFormAttchment.blocks.find(
        (b) => b.block_id == "selectUsersIncResponse_block",
      );
      if (
        usersBlock &&
        usersBlock.element &&
        usersBlock.element.initial_conversations?.length == 0
      ) {
        let preSelectedusers = [];
        preSelectedusers.push(userID);
        usersBlock.element.initial_conversations = preSelectedusers;
      }
    }

    if (isTemplate) {
      const eventNameState = this.resolveBlockState(
        payload.view.state.values,
        "eventName_block",
      );
      var eventName = eventNameState?.eventName_action?.value;
      const templateStateForName = this.resolveBlockState(
        payload.view.state.values,
        "template_block",
      );
      const selectedTemplateOpt =
        templateStateForName?.templateChange?.selected_option;
      const hasRealTemplate =
        selectedTemplateOpt?.value && selectedTemplateOpt.value !== "none";
      if (eventName == null || eventName === "") {
        var eventNameBlock = this.findViewBlock(
          payload.view.blocks,
          "eventName_block",
        );
        if (eventNameBlock?.element?.initial_value) {
          eventName = eventNameBlock.element.initial_value;
        }
      }
      // Never seed from the "None" dropdown label — that produced Template Name
      // "None" when user typed a Title then checked Save as template.
      const selectedTemplateLabel = hasRealTemplate
        ? selectedTemplateOpt?.text?.text
        : null;
      var templateBlock = this.getTemplateBlock(
        (hasRealTemplate &&
          (eventData?.templateName ||
            selectedTemplateLabel ||
            eventData?.eventname)) ||
          eventName ||
          "New Template",
      );
      oneTimeEventFormAttchment.blocks.push(templateBlock);
      // Keep Save as template checked when Template Name is shown
      const saveAsTplBlock = oneTimeEventFormAttchment.blocks.find(
        (b) => b.block_id === "saveAsTemplate",
      );
      if (saveAsTplBlock?.elements?.[0]?.options?.[0]) {
        saveAsTplBlock.elements[0].initial_options = [
          saveAsTplBlock.elements[0].options[0],
        ];
      }
    }
    // // attaching pre-selected filterMembersByChannnel Data to the multiselect dropdown of the one-time event form
    // oneTimeEventFormAttchment.blocks[1].element.initial_conversations =
    //   this.filterMembersByChannnel;
    // console.log("calling slackapi.getTemplates" + new Date());
    // Always a fresh list when the form opens (cache is only the fallback if the load fails).
    var templates = await this.loadTemplatesForForm(teamObj, payload?.team?.id);
    // console.log("Ended slackapi.getTemplates" + new Date());
    // Only handle template dropdown if not Safety Alert (2) type
    const filterTemplatesForType = (templateList, incType) => {
      if (!Array.isArray(templateList) || templateList.length === 0) {
        return [];
      }
      const noneOption = templateList.find((tpl) => tpl.value === "none");
      const filtered = templateList
        .filter((tpl) => {
          if (!tpl || !tpl.value) return false;
          if (tpl.value === "none") {
            return false; // We'll add "none" separately at the beginning
          }
          if (tpl.incidentType === undefined || tpl.incidentType === null) {
            // No type stored yet (older templates) → show for all types
            return true;
          }
          const tplType = parseInt(tpl.incidentType);
          return !isNaN(tplType) && tplType === incType;
        })
        .map((tpl) => ({
          text: tpl.text,
          value: tpl.value,
        }));

      // Always put "none" first
      if (noneOption) {
        return [
          {
            text: noneOption.text,
            value: noneOption.value,
          },
          ...filtered,
        ];
      } else if (filtered.length === 0) {
        // If no templates match and no "none" option exists, return empty
        return [];
      }
      return filtered;
    };

    let templateBlockDropdown = oneTimeEventFormAttchment.blocks.find(
      (b) =>
        b.block_id == "template_block" ||
        b.block_id?.startsWith("template_block_reset_"),
    );
    if (!templateBlockDropdown) {
      templateBlockDropdown = oneTimeEventFormAttchment.blocks.find(
        (b) => b.block_id == "template_block_d",
      );
    }
    if (
      templateBlockDropdown &&
      templateBlockDropdown.elements &&
      templateBlockDropdown.elements[0]
    ) {
      let templateDropdown = templateBlockDropdown.elements[0];
      const filteredTemplates = filterTemplatesForType(templates, incidentType);

      // Check if incident type is being changed (not template change or delete)
      // Check both actionId and payload.actions to be sure
      const payloadActionId = payload?.actions?.[0]?.action_id;
      const isIncidentTypeChange =
        ((actionId &&
          actionId !== "-1" &&
          (actionId === "incidentType_action" ||
            actionId.startsWith("incidentType_action_template_") ||
            actionId.startsWith("incidentType_action_load_"))) ||
          (payloadActionId &&
            (payloadActionId === "incidentType_action" ||
              payloadActionId.startsWith("incidentType_action_template_") ||
              payloadActionId.startsWith("incidentType_action_load_")))) &&
        actionId !== "templateChange" &&
        actionId !== "delete_template" &&
        payloadActionId !== "templateChange" &&
        payloadActionId !== "delete_template";

      console.log(
        "Template reset check - actionId:",
        actionId,
        "payloadActionId:",
        payloadActionId,
        "isIncidentTypeChange:",
        isIncidentTypeChange,
        "filteredTemplates length:",
        filteredTemplates?.length,
        "first template:",
        filteredTemplates[0],
      );

      // Handle delete template action
      if (actionId == "delete_template") {
        templateBlockDropdown.block_id = "template_block_d";
      } else if (!isIncidentTypeChange) {
        // Only set to "template_block" if NOT changing incident type
        // When changing incident type, we'll set a unique block_id to force update
        templateBlockDropdown.block_id = "template_block";
      }

      if (filteredTemplates && filteredTemplates.length > 0) {
        templateDropdown.options = filteredTemplates;

        // PRIORITY 1: If incident type is being changed, ALWAYS reset template to "None"
        // This takes precedence over everything else - completely ignore payload state
        if (isIncidentTypeChange) {
          console.log("=== INCIDENT TYPE CHANGED - RESETTING TEMPLATE ===");
          console.log(
            "Filtered templates:",
            JSON.stringify(filteredTemplates, null, 2),
          );
          console.log(
            "First template:",
            JSON.stringify(filteredTemplates[0], null, 2),
          );

          // Ensure "none" is first (it should be from filterTemplatesForType, but double-check)
          const noneOption =
            filteredTemplates.find((tpl) => tpl.value === "none") ||
            filteredTemplates[0];
          console.log(
            "None option found:",
            JSON.stringify(noneOption, null, 2),
          );
          console.log("None option value:", noneOption?.value);
          console.log(
            "None option text:",
            JSON.stringify(noneOption?.text, null, 2),
          );

          if (!noneOption || noneOption.value !== "none") {
            console.error(
              "ERROR: None option not found or incorrect! Using first option:",
              filteredTemplates[0],
            );
          }

          // Completely recreate the entire block with a UNIQUE block_id to force Slack to treat it as new
          const uniqueBlockId = `template_block_reset_${Date.now()}`;
          const newTemplateElement = {
            type: templateDropdown.type,
            action_id: templateDropdown.action_id, // Keep original action_id for handler compatibility
            placeholder: templateDropdown.placeholder,
            options: filteredTemplates,
            initial_option: noneOption, // "none" is always first now
          };

          console.log(
            "New template element:",
            JSON.stringify(newTemplateElement, null, 2),
          );

          // Find the index of the template block in the blocks array
          const templateBlockIndex = oneTimeEventFormAttchment.blocks.findIndex(
            (b) =>
              b.block_id === "template_block" ||
              b.block_id === "template_block_d" ||
              b.block_id?.startsWith("template_block_reset_"),
          );

          console.log("Template block index found:", templateBlockIndex);

          if (templateBlockIndex !== -1) {
            // Recreate the entire block with unique block_id
            const newTemplateBlock = {
              type: templateBlockDropdown.type,
              block_id: uniqueBlockId, // Use unique block_id to force Slack to treat as new block
              elements: [
                newTemplateElement,
                ...(templateBlockDropdown.elements.slice(1) || []),
              ],
            };
            oneTimeEventFormAttchment.blocks[templateBlockIndex] =
              newTemplateBlock;
            templateBlockDropdown = newTemplateBlock;
            templateDropdown = newTemplateElement;
            console.log(
              "✓ Template block completely recreated with unique block_id:",
              uniqueBlockId,
              "at index:",
              templateBlockIndex,
            );
            console.log(
              "✓ New block:",
              JSON.stringify(newTemplateBlock, null, 2),
            );
          } else {
            // Fallback: just update the element and change block_id
            templateBlockDropdown.block_id = uniqueBlockId;
            templateBlockDropdown.elements[0] = newTemplateElement;
            templateDropdown = newTemplateElement;
            console.log("✓ Template block_id changed to:", uniqueBlockId);
            console.log(
              "✓ Updated element:",
              JSON.stringify(newTemplateElement, null, 2),
            );
          }
          console.log("=== TEMPLATE RESET COMPLETE ===");
        }
        // PRIORITY 2: Handle template change action
        else if (actionId == "templateChange") {
          templateDropdown.initial_option = payload.actions[0].selected_option;
        }
        // PRIORITY 3: Preserve template selection if valid for new type (only if not changing type or template)
        else {
          // Check if current selection from payload state is valid for new type
          const currentTemplateValue =
            payload?.view?.state?.values?.template_block?.templateChange
              ?.selected_option?.value;

          if (
            currentTemplateValue &&
            currentTemplateValue !== "none" &&
            filteredTemplates.some((tpl) => tpl.value === currentTemplateValue)
          ) {
            // Keep the current selection if it's valid for the new type
            const currentOption = filteredTemplates.find(
              (tpl) => tpl.value === currentTemplateValue,
            );
            if (currentOption) {
              templateDropdown.initial_option = currentOption;
            } else {
              templateDropdown.initial_option = filteredTemplates[0];
            }
          } else {
            templateDropdown.initial_option = filteredTemplates[0];
          }
        }
      } else if (
        templateDropdown.options &&
        templateDropdown.options.length > 0
      ) {
        // If incident type is being changed, reset template to "None"
        if (isIncidentTypeChange) {
          const noneOption = templateDropdown.options.find(
            (tpl) => tpl.value === "none",
          );
          templateDropdown.initial_option =
            noneOption || templateDropdown.options[0];
        } else if (actionId == "templateChange") {
          templateDropdown.initial_option = payload.actions[0].selected_option;
        } else {
          templateDropdown.initial_option = templateDropdown.options[0];
        }
      }

      // Final validation: if current selection is not in filtered list, reset to first (None)
      // BUT skip this if we already set it for incident type change
      if (
        !isIncidentTypeChange &&
        actionId != "templateChange" &&
        templateDropdown.initial_option &&
        filteredTemplates.length > 0 &&
        !filteredTemplates.some(
          (tpl) =>
            tpl?.value === templateDropdown.initial_option?.value ||
            (tpl?.value === "none" &&
              templateDropdown.initial_option?.value === "none"),
        )
      ) {
        templateDropdown.initial_option = filteredTemplates[0]; // "none" is always first
      }
    }
    console.log("starting Modal code now - " + new Date());

    const slackToken = teamObj.details.companyDetails.access_token;
    const slackClient = new WebClient(slackToken);
    const slackResponse = await slackClient.auth.test();
    try {
      console.log("Scope", { slackResponse: JSON.stringify(slackResponse) });
    } catch (ex) {}
    const scopes = slackResponse?.response_metadata?.scopes;

    if (updateModel) {
      if (
        !scopes ||
        scopes.length == 0 ||
        (scopes.indexOf("files:read") == -1 &&
          scopes.indexOf("files:write") == -1)
      ) {
        oneTimeEventFormAttchment.blocks =
          oneTimeEventFormAttchment.blocks.filter(
            (block) => block.block_id != "fileInput_block",
          );
      }

      // Remove guest-user clarification block; re-insert after consultants/cities
      // so it stays directly under the guest-users checkbox.
      oneTimeEventFormAttchment.blocks = oneTimeEventFormAttchment.blocks.filter(
        (b) => b?.block_id !== "guestUserInfo_block",
      );

      // Add allowConsultants_block for ALL types (1, 2, 3, 4, 5)
      // Check if it already exists (might have been added during filtering for types 2-5)
      let allowConsultantsBlockExistsUpdate =
        oneTimeEventFormAttchment.blocks.some(
          (b) => b.block_id === "allowConsultants_block",
        );
      if (SHOW_INCLUDE_CONSULTANTS && !allowConsultantsBlockExistsUpdate) {
        // Find the index of allowGuestUser_block to insert allowConsultants_block after it
        let allowGuestUserIndex = oneTimeEventFormAttchment.blocks.findIndex(
          (b) => this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
        );
        let insertIndex =
          allowGuestUserIndex >= 0 ? allowGuestUserIndex + 1 : 10; // Default to 10 if not found
        oneTimeEventFormAttchment.blocks.splice(insertIndex, 0, {
          type: "actions",
          block_id: "allowConsultants_block",
          elements: [
            {
              type: "checkboxes",
              options: [
                {
                  text: {
                    type: "plain_text",
                    text: "Include Consultants",
                  },
                  value: "1",
                },
              ],
              action_id: "allowConsultants_action",
            },
          ],
        });
        console.log(
          "Added allowConsultants_block for all types in updateModel branch",
        );
        if (
          payload.view.state.values.allowConsultants_block
            ?.allowConsultants_action?.selected_options?.length
        ) {
          let allowConsultantsBlock = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id == "allowConsultants_block",
          );
          if (
            allowConsultantsBlock &&
            allowConsultantsBlock.elements &&
            allowConsultantsBlock.elements[0]
          ) {
            allowConsultantsBlock.elements[0].initial_options =
              payload.view.state.values.allowConsultants_block.allowConsultants_action.selected_options;
            //delete oneTimeEventFormAttchment.blocks[9].elements[0].initial_options[0].text.emoji;
          }
        }
      }
      // Add country/city blocks for both Safety Check (1) and Safety Alert (2)
      if (teamObj.details.companyDetails.enableWorkdayIntegration) {
        countryCityList = teamObj?.details?.countryCity;
        const {
          country,
          countryWasCleared,
          selCities,
        } = this.resolveCountryCityFromView(payload, {
          isCountryChange,
          isTemplateChange,
          eventData,
        });
        // Find the index to insert country/city blocks after allowGuestUser_block (or allowConsultants_block if it exists for type 1)
        let insertAfterBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id == "allowConsultants_block",
        );
        if (!insertAfterBlock) {
          insertAfterBlock = oneTimeEventFormAttchment.blocks.find((b) =>
            this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
          );
        }
        // Remove any existing city/country blocks before inserting new ones
        oneTimeEventFormAttchment.blocks = oneTimeEventFormAttchment.blocks.filter(
          (b) =>
            b.block_id !== "cities" &&
            !this.matchesBlockId(b?.block_id, "Country_City_block"),
        );
        let countryForBlocks = "";
        if (
          (isTemplateChange || eventData?.isDraft) &&
          eventData?.filterByCountry &&
          eventData.filterByCountry.trim() !== "" &&
          !countryWasCleared
        ) {
          countryForBlocks = eventData.filterByCountry;
        } else if (country && country.trim() !== "" && !countryWasCleared) {
          countryForBlocks = country;
        }
        const countryCityInsertIndex = insertAfterBlock
          ? oneTimeEventFormAttchment.blocks.findIndex(
              (b) => b.block_id == insertAfterBlock.block_id,
            ) + 1
          : 11;
        oneTimeEventFormAttchment.blocks.splice(
          countryCityInsertIndex,
          0,
          ...this.getCountryCityblocks(countryForBlocks),
        );
        this.applyCountryCitySelections(oneTimeEventFormAttchment, {
          country,
          countryWasCleared,
          selCities,
          eventData,
          isTemplateChange,
        });
        if (isCountryChange && !country) {
          let cityBlocks = oneTimeEventFormAttchment.blocks.filter(
            (b) => b.block_id === "cities",
          );
          cityBlocks.forEach((cityBlock) => {
            if (cityBlock && cityBlock.element) {
              cityBlock.element.initial_options = [];
            }
          });
        }
      }

      // Place guest-user clarification directly under the guest-users checkbox
      // (after consultants/cities so later inserts cannot push it below Cities).
      const guestCheckedFromState =
        this.resolveBlockState(
          payload?.view?.state?.values,
          "allowGuestUser_block",
        )?.allowGuestUser_action?.selected_options?.length > 0;
      const guestChecked =
        isTemplateChange || eventData?.isDraft
          ? this.isTruthyFlag(eventData?.allowGuestUsers)
          : guestCheckedFromState;
      if (guestChecked) {
        const allowGuestUserIndex = oneTimeEventFormAttchment.blocks.findIndex(
          (b) => this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
        );
        const insertIndex =
          allowGuestUserIndex >= 0 ? allowGuestUserIndex + 1 : 10;
        oneTimeEventFormAttchment.blocks.splice(
          insertIndex,
          0,
          ...this.buildGuestUserClarificationBlocks(payload?.team?.id, teamObj),
        );
      }

      // Add type-specific fields based on incident type (for updateModel branch)
      // Find the index of eventName_block to insert fields after it
      const eventNameBlockIndexUpdate =
        oneTimeEventFormAttchment.blocks.findIndex(
          (b) => b.block_id === "eventName_block",
        );
      const guidanceBlockIndexUpdate =
        oneTimeEventFormAttchment.blocks.findIndex(
          (b) => b.block_id === "guidance_block",
        );

      console.log(
        "updateModel branch - eventNameBlockIndexUpdate:",
        eventNameBlockIndexUpdate,
        "guidanceBlockIndexUpdate:",
        guidanceBlockIndexUpdate,
        "incidentType:",
        incidentType,
        "typeof incidentType:",
        typeof incidentType,
        "updateModel:",
        updateModel,
      );

      // Always add type-specific fields if incidentType matches, regardless of eventNameBlockIndexUpdate
      // Type 3: Important Bulletin - Add "Additional Information" field below Guidance
      if (incidentType === 3 || incidentType == 3) {
        console.log(
          "Type 3 detected in updateModel branch, checking for existing block...",
        );
        // Check if field already exists
        const existingBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id === "additionalInfo_type3_block",
        );
        console.log("existingBlock found:", !!existingBlock);
        // If field doesn't exist, add it. If it exists, we'll set initial value in FINAL CHECK
        if (!existingBlock) {
          console.log("Block doesn't exist, adding it now...");
          // Find where to insert - try guidance block first, then eventName_block
          let insertIndex = oneTimeEventFormAttchment.blocks.length; // Default to end if nothing found
          if (eventNameBlockIndexUpdate >= 0) {
            insertIndex = eventNameBlockIndexUpdate + 1; // After eventName_block
          }
          if (guidanceBlockIndexUpdate >= 0) {
            insertIndex = guidanceBlockIndexUpdate + 1; // After guidance_block (preferred)
          }
          const additionalInfoBlock = {
            type: "input",
            block_id: "additionalInfo_type3_block",
            optional: true,
            element: {
              type: "plain_text_input",
              placeholder: {
                type: "plain_text",
                text: "Enter additional information...",
              },
              multiline: true,
              action_id: "additionalInfo_type3_action",
              max_length: 500,
            },
            label: {
              type: "plain_text",
              text: "Additional Information",
              emoji: true,
            },
          };
          // Set initial value from eventData if loading template/copy BEFORE inserting
          if (eventData && eventData.custom_textBox_1) {
            additionalInfoBlock.element.initial_value =
              eventData.custom_textBox_1;
            console.log(
              "Set initial_value for additionalInfo_type3_block from custom_textBox_1 BEFORE insert:",
              eventData.custom_textBox_1,
            );
          }
          // Insert the block
          oneTimeEventFormAttchment.blocks.splice(
            insertIndex,
            0,
            additionalInfoBlock,
          );
          console.log(
            "Added additionalInfo_type3_block for type 3 (Important Bulletin) - updateModel branch, insertIndex:",
            insertIndex,
            "guidanceBlockIndexUpdate:",
            guidanceBlockIndexUpdate,
            "total blocks after insert:",
            oneTimeEventFormAttchment.blocks.length,
          );
          // Verify the block was added
          const verifyBlock = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "additionalInfo_type3_block",
          );
          console.log(
            "Verification - block exists after insert:",
            !!verifyBlock,
          );
        } else if (existingBlock) {
          console.log("Block already exists, setting initial value...");
          // Field already exists, just set the initial value if we have eventData
          if (
            eventData &&
            eventData.custom_textBox_1 &&
            existingBlock.element
          ) {
            existingBlock.element.initial_value = eventData.custom_textBox_1;
            console.log(
              "Set initial_value for existing additionalInfo_type3_block from custom_textBox_1:",
              eventData.custom_textBox_1,
            );
          }
        }
      }

      if (eventNameBlockIndexUpdate >= 0) {
        // Type 4: Travel Advisory - Add "Travel Update" below Title, then Guidance (existing), then "Contact Information" after Guidance
        if (incidentType === 4) {
          // Check if Travel Update field already exists
          const existingTravelUpdate = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "travelUpdate_type4_block",
          );
          if (!existingTravelUpdate) {
            const travelUpdateBlock = {
              type: "input",
              block_id: "travelUpdate_type4_block",
              optional: true,
              element: {
                type: "plain_text_input",
                placeholder: {
                  type: "plain_text",
                  text: "Enter travel update information...",
                },
                multiline: true,
                action_id: "travelUpdate_type4_action",
                max_length: 500,
              },
              label: {
                type: "plain_text",
                text: "Travel Update",
                emoji: true,
              },
            };
            // Insert right after eventName_block (below Title), before guidance_block
            // Find where guidance_block is, and insert before it
            if (guidanceBlockIndexUpdate >= 0) {
              // Insert before guidance_block so order is: Title -> Travel Update -> Guidance
              oneTimeEventFormAttchment.blocks.splice(
                guidanceBlockIndexUpdate,
                0,
                travelUpdateBlock,
              );
            } else {
              // If guidance_block doesn't exist yet, insert after Title
              const travelUpdateInsertIndex = eventNameBlockIndexUpdate + 1;
              oneTimeEventFormAttchment.blocks.splice(
                travelUpdateInsertIndex,
                0,
                travelUpdateBlock,
              );
            }
            console.log(
              "Added travelUpdate_type4_block for type 4 (Travel Advisory) - updateModel branch, below Title",
            );
          }

          // Check if Contact Information field already exists
          const existingContactInfo = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "contactInfo_type4_block",
          );
          if (!existingContactInfo) {
            // Find guidance_block index (it might have shifted after Travel Update was inserted)
            const currentGuidanceIndex =
              oneTimeEventFormAttchment.blocks.findIndex(
                (b) => b.block_id === "guidance_block",
              );
            if (currentGuidanceIndex >= 0) {
              const contactInfoBlock = {
                type: "input",
                block_id: "contactInfo_type4_block",
                optional: true,
                element: {
                  type: "plain_text_input",
                  placeholder: {
                    type: "plain_text",
                    text: "Enter contact information...",
                  },
                  multiline: true,
                  action_id: "contactInfo_type4_action",
                  max_length: 500,
                },
                label: {
                  type: "plain_text",
                  text: "Contact Information",
                  emoji: true,
                },
              };
              // Insert right after guidance_block (after Guidance)
              oneTimeEventFormAttchment.blocks.splice(
                currentGuidanceIndex + 1,
                0,
                contactInfoBlock,
              );
              console.log(
                "Added contactInfo_type4_block for type 4 (Travel Advisory) - updateModel branch, after Guidance",
              );
              // Set initial value from eventData if loading template/copy
              if (eventData && eventData.custom_textBox_2) {
                const insertedBlock = oneTimeEventFormAttchment.blocks.find(
                  (b) => b.block_id === "contactInfo_type4_block",
                );
                if (insertedBlock && insertedBlock.element) {
                  insertedBlock.element.initial_value =
                    eventData.custom_textBox_2;
                  console.log(
                    "Set initial_value for contactInfo_type4_block from custom_textBox_2:",
                    eventData.custom_textBox_2,
                  );
                }
              }
            }
          }
          // Set initial value for Travel Update if it exists
          if (eventData && eventData.custom_textBox_1) {
            const travelUpdateBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "travelUpdate_type4_block",
            );
            if (travelUpdateBlock && travelUpdateBlock.element) {
              travelUpdateBlock.element.initial_value =
                eventData.custom_textBox_1;
              console.log(
                "Set initial_value for travelUpdate_type4_block from custom_textBox_1:",
                eventData.custom_textBox_1,
              );
            }
          }
        }

        // Type 5: Stakeholder Notice - Add "Situation" below Title and "Additional Information" below Situation
        if (incidentType === 5) {
          // Check if Situation field already exists
          const existingSituation = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "situation_type5_block",
          );
          if (!existingSituation) {
            const situationBlock = {
              type: "input",
              block_id: "situation_type5_block",
              optional: true,
              element: {
                type: "plain_text_input",
                placeholder: {
                  type: "plain_text",
                  text: "Enter situation details...",
                },
                multiline: true,
                action_id: "situation_type5_action",
                max_length: 500,
              },
              label: {
                type: "plain_text",
                text: "Situation",
                emoji: true,
              },
            };
            const situationInsertIndex = eventNameBlockIndexUpdate + 1;
            oneTimeEventFormAttchment.blocks.splice(
              situationInsertIndex,
              0,
              situationBlock,
            );
            console.log(
              "Added situation_type5_block for type 5 (Stakeholder Notice) - updateModel branch",
            );
          }

          // Check if Additional Information field already exists
          const existingAdditionalInfo5 = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "additionalInfo_type5_block",
          );
          if (!existingAdditionalInfo5) {
            const situationBlockIndex =
              oneTimeEventFormAttchment.blocks.findIndex(
                (b) => b.block_id === "situation_type5_block",
              );
            if (situationBlockIndex >= 0) {
              const additionalInfoType5Block = {
                type: "input",
                block_id: "additionalInfo_type5_block",
                optional: true,
                element: {
                  type: "plain_text_input",
                  placeholder: {
                    type: "plain_text",
                    text: "Enter additional information...",
                  },
                  multiline: true,
                  action_id: "additionalInfo_type5_action",
                  max_length: 500,
                },
                label: {
                  type: "plain_text",
                  text: "Additional Information",
                  emoji: true,
                },
              };
              oneTimeEventFormAttchment.blocks.splice(
                situationBlockIndex + 1,
                0,
                additionalInfoType5Block,
              );
              console.log(
                "Added additionalInfo_type5_block for type 5 (Stakeholder Notice) - updateModel branch",
              );
              // Set initial value from eventData if loading template/copy
              if (eventData && eventData.custom_textBox_2) {
                const insertedBlock = oneTimeEventFormAttchment.blocks.find(
                  (b) => b.block_id === "additionalInfo_type5_block",
                );
                if (insertedBlock && insertedBlock.element) {
                  insertedBlock.element.initial_value =
                    eventData.custom_textBox_2;
                  console.log(
                    "Set initial_value for additionalInfo_type5_block from custom_textBox_2:",
                    eventData.custom_textBox_2,
                  );
                }
              }
            }
          }
          // Set initial value for Situation if it exists
          if (eventData && eventData.custom_textBox_1) {
            const situationBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "situation_type5_block",
            );
            if (situationBlock && situationBlock.element) {
              situationBlock.element.initial_value = eventData.custom_textBox_1;
              console.log(
                "Set initial_value for situation_type5_block from custom_textBox_1:",
                eventData.custom_textBox_1,
              );
            }
          }
        }
      }

      // FINAL CHECK: Set initial values for type-specific fields if loading template/copy (updateModel branch)
      // This ensures values are set even if fields already existed or were added earlier
      if (
        eventData &&
        (isTemplateChange ||
          copyIncident ||
          (eventData != null && eventData.isDraft))
      ) {
        // Type 3: Important Bulletin - Additional Information
        if (incidentType === 3 && eventData.custom_textBox_1) {
          const additionalInfoBlock = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "additionalInfo_type3_block",
          );
          if (additionalInfoBlock && additionalInfoBlock.element) {
            additionalInfoBlock.element.initial_value =
              eventData.custom_textBox_1;
            console.log(
              "FINAL CHECK (updateModel): Set initial_value for additionalInfo_type3_block:",
              eventData.custom_textBox_1,
            );
          }
        }

        // Type 4: Travel Advisory
        if (incidentType === 4) {
          if (eventData.custom_textBox_1) {
            const travelUpdateBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "travelUpdate_type4_block",
            );
            if (travelUpdateBlock && travelUpdateBlock.element) {
              travelUpdateBlock.element.initial_value =
                eventData.custom_textBox_1;
              console.log(
                "FINAL CHECK (updateModel): Set initial_value for travelUpdate_type4_block:",
                eventData.custom_textBox_1,
              );
            }
          }
          if (eventData.custom_textBox_2) {
            const contactInfoBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "contactInfo_type4_block",
            );
            if (contactInfoBlock && contactInfoBlock.element) {
              contactInfoBlock.element.initial_value =
                eventData.custom_textBox_2;
              console.log(
                "FINAL CHECK (updateModel): Set initial_value for contactInfo_type4_block:",
                eventData.custom_textBox_2,
              );
            }
          }
        }

        // Type 5: Stakeholder Notice
        if (incidentType === 5) {
          if (eventData.custom_textBox_1) {
            const situationBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "situation_type5_block",
            );
            if (situationBlock && situationBlock.element) {
              situationBlock.element.initial_value = eventData.custom_textBox_1;
              console.log(
                "FINAL CHECK (updateModel): Set initial_value for situation_type5_block:",
                eventData.custom_textBox_1,
              );
            }
          }
          if (eventData.custom_textBox_2) {
            const additionalInfoBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "additionalInfo_type5_block",
            );
            if (additionalInfoBlock && additionalInfoBlock.element) {
              additionalInfoBlock.element.initial_value =
                eventData.custom_textBox_2;
              console.log(
                "FINAL CHECK (updateModel): Set initial_value for additionalInfo_type5_block:",
                eventData.custom_textBox_2,
              );
            }
          }
        }
      }

      // FINAL CHECK: Set incidentType_block initial_option right before sending to Slack
      // This ensures it's set correctly after ALL operations (filtering, block additions, etc.)
      // ALWAYS set initial_option based on the determined incidentType (which should be correct from eventData if loading template)
      // This is the last chance to set it before sending to Slack
      console.log(
        "FINAL CHECK (if branch): incidentType:",
        incidentType,
        "eventData?.incidentType:",
        eventData?.incidentType,
      );
      const finalIncidentTypeIf = incidentType; // Use the determined incidentType (which should already prioritize eventData)
      if (finalIncidentTypeIf != null && finalIncidentTypeIf !== undefined) {
        const incidentTypeBlockIndex =
          oneTimeEventFormAttchment.blocks.findIndex(
            (b) => b.block_id === "incidentType_block",
          );
        if (incidentTypeBlockIndex >= 0) {
          const incidentTypeBlockIf =
            oneTimeEventFormAttchment.blocks[incidentTypeBlockIndex];
          if (incidentTypeBlockIf && incidentTypeBlockIf.element) {
            const incidentTypeValueIf = String(finalIncidentTypeIf);
            console.log(
              "FINAL CHECK (if branch): finalIncidentType:",
              finalIncidentTypeIf,
              "incidentTypeValue:",
              incidentTypeValueIf,
            );

            const incidentTypeOptionIf =
              incidentTypeBlockIf.element.options.find(
                (opt) => opt.value === incidentTypeValueIf,
              );
            if (incidentTypeOptionIf) {
              // RECREATE THE ENTIRE BLOCK to force Slack to recognize the change
              // This is a workaround for Slack's limitation with views.update not updating initial_option
              const newInitialOption = {
                text: {
                  type: incidentTypeOptionIf.text.type,
                  text: incidentTypeOptionIf.text.text,
                  emoji:
                    incidentTypeOptionIf.text.emoji !== undefined
                      ? incidentTypeOptionIf.text.emoji
                      : true,
                },
                value: incidentTypeOptionIf.value,
              };

              // CRITICAL: Change action_id when loading template to force Slack to treat it as a new element
              // This makes Slack update the initial_option visually
              // The handler in interactions.js already supports dynamic action_ids with regex /^incidentType_action/
              let newActionId = incidentTypeBlockIf.element.action_id;
              if (isTemplateChange || copyIncident) {
                // Only change action_id when loading template/copy, not when user manually changes type
                newActionId = `incidentType_action_template_${Date.now()}`;
                console.log(
                  "FINAL (if branch): Changed action_id to force update:",
                  newActionId,
                );
              }

              // Recreate the entire element with the new initial_option and potentially new action_id
              const newElement = {
                type: incidentTypeBlockIf.element.type,
                action_id: newActionId,
                placeholder: incidentTypeBlockIf.element.placeholder,
                initial_option: newInitialOption,
                options: incidentTypeBlockIf.element.options,
              };

              // Recreate the entire block
              const newBlock = {
                type: incidentTypeBlockIf.type,
                block_id: incidentTypeBlockIf.block_id,
                dispatch_action: incidentTypeBlockIf.dispatch_action,
                element: newElement,
                label: incidentTypeBlockIf.label,
              };

              // Replace the block in the array
              oneTimeEventFormAttchment.blocks[incidentTypeBlockIndex] =
                newBlock;

              console.log(
                "FINAL (if branch): Recreated incidentType_block with initial_option:",
                incidentTypeValueIf,
                "text:",
                incidentTypeOptionIf.text.text,
                "action_id:",
                newActionId,
              );
              console.log(
                "FINAL (if branch): initial_option object:",
                JSON.stringify(newInitialOption),
              );
            }
          }
        }
      }

      // Restore Title/Guidance (and other text inputs) across checkbox/dropdown updates,
      // and rename block_ids so Slack applies them after template load.
      if (payload?.view) {
        this.syncPlainTextInputsForModalUpdate(
          oneTimeEventFormAttchment,
          payload.view,
          {
            skipRestore:
              isTemplateChange || copyIncident || !!eventData?.isDraft,
            preferEventData:
              isTemplateChange || copyIncident || !!eventData?.isDraft,
            eventData,
          },
        );
      }

      // Rename guest block only right before Slack update (after safety checks/filters).
      if (
        isTemplateChange ||
        copyIncident ||
        eventData?.isDraft ||
        actionId === "allowGuestUser_action" ||
        actionId === "save_as_template"
      ) {
        this.forceRefreshGuestUserBlock(oneTimeEventFormAttchment);
      }

      await this.updateModalForm(oneTimeEventFormAttchment, viewId, teamObj);
    } else {
      if (userID != undefined) {
        let usersBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id == "selectUsersIncResponse_block",
        );
        if (
          usersBlock &&
          usersBlock.element &&
          usersBlock.element.initial_conversations &&
          usersBlock.element.initial_conversations.length == 0
        ) {
          let preSelectedusers = [];
          preSelectedusers.push(userID);
          usersBlock.element.initial_conversations = preSelectedusers;
        }
      }
      let countryCityList = [];
      // Remove guest-user clarification block; re-insert after consultants/cities
      // so it stays directly under the guest-users checkbox.
      oneTimeEventFormAttchment.blocks = oneTimeEventFormAttchment.blocks.filter(
        (b) => b?.block_id !== "guestUserInfo_block",
      );
      // Add allowConsultants_block for ALL types (1, 2, 3, 4, 5)
      // Check if it already exists (might have been added during filtering for types 2-5)
      let allowConsultantsBlockExistsElse =
        oneTimeEventFormAttchment.blocks.some(
          (b) => b.block_id === "allowConsultants_block",
        );
      if (SHOW_INCLUDE_CONSULTANTS && !allowConsultantsBlockExistsElse) {
        // Find the index of allowGuestUser_block to insert allowConsultants_block after it
        let allowGuestUserIndex = oneTimeEventFormAttchment.blocks.findIndex(
          (b) => this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
        );
        let insertIndex =
          allowGuestUserIndex >= 0 ? allowGuestUserIndex + 1 : 10; // Default to 10 if not found
        oneTimeEventFormAttchment.blocks.splice(insertIndex, 0, {
          type: "actions",
          block_id: "allowConsultants_block",
          elements: [
            {
              type: "checkboxes",
              options: [
                {
                  text: {
                    type: "plain_text",
                    text: "Include Consultants",
                  },
                  value: "1",
                },
              ],
              initial_options: [
                {
                  text: {
                    type: "plain_text",
                    text: "Include Consultants",
                  },
                  value: "1",
                },
              ],
              action_id: "allowConsultants_action",
            },
          ],
        });
      }
      // Add country/city blocks for both Safety Check (1) and Safety Alert (2)
      if (teamObj.details.companyDetails.enableWorkdayIntegration) {
        countryCityList = teamObj?.details?.countryCity;
        const {
          country,
          countryWasCleared,
          selCities,
        } = this.resolveCountryCityFromView(payload, {
          isCountryChange,
          isTemplateChange,
          eventData,
        });
        let insertAfterBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id == "allowConsultants_block",
        );
        if (!insertAfterBlock) {
          insertAfterBlock = oneTimeEventFormAttchment.blocks.find((b) =>
            this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
          );
        }
        oneTimeEventFormAttchment.blocks = oneTimeEventFormAttchment.blocks.filter(
          (b) =>
            b.block_id !== "cities" &&
            !this.matchesBlockId(b?.block_id, "Country_City_block"),
        );
        let countryForBlocks = "";
        if (
          (isTemplateChange || eventData?.isDraft) &&
          eventData?.filterByCountry &&
          eventData.filterByCountry.trim() !== "" &&
          !countryWasCleared
        ) {
          countryForBlocks = eventData.filterByCountry;
        } else if (country && country.trim() !== "" && !countryWasCleared) {
          countryForBlocks = country;
        }
        const countryCityInsertIndex = insertAfterBlock
          ? oneTimeEventFormAttchment.blocks.findIndex(
              (b) => b.block_id == insertAfterBlock.block_id,
            ) + 1
          : 11;
        oneTimeEventFormAttchment.blocks.splice(
          countryCityInsertIndex,
          0,
          ...this.getCountryCityblocks(countryForBlocks),
        );
        this.applyCountryCitySelections(oneTimeEventFormAttchment, {
          country,
          countryWasCleared,
          selCities,
          eventData,
          isTemplateChange,
        });
        if (isCountryChange && !country) {
          let cityBlocks = oneTimeEventFormAttchment.blocks.filter(
            (b) => b.block_id === "cities",
          );
          cityBlocks.forEach((cityBlock) => {
            if (cityBlock && cityBlock.element) {
              cityBlock.element.initial_options = [];
            }
          });
        }
      }

      // Place guest-user clarification directly under the guest-users checkbox
      // (after consultants/cities so later inserts cannot push it below Cities).
      const guestCheckedElseFromState =
        this.resolveBlockState(
          payload?.view?.state?.values,
          "allowGuestUser_block",
        )?.allowGuestUser_action?.selected_options?.length > 0;
      const guestCheckedElse =
        isTemplateChange || eventData?.isDraft
          ? this.isTruthyFlag(eventData?.allowGuestUsers)
          : guestCheckedElseFromState;
      if (guestCheckedElse) {
        const allowGuestUserIndex = oneTimeEventFormAttchment.blocks.findIndex(
          (b) => this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
        );
        const insertIndex =
          allowGuestUserIndex >= 0 ? allowGuestUserIndex + 1 : 10;
        oneTimeEventFormAttchment.blocks.splice(
          insertIndex,
          0,
          ...this.buildGuestUserClarificationBlocks(payload?.team?.id, teamObj),
        );
      }

      if (
        !scopes ||
        scopes.length == 0 ||
        (scopes.indexOf("files:read") == -1 &&
          scopes.indexOf("files:write") == -1)
      ) {
        oneTimeEventFormAttchment.blocks =
          oneTimeEventFormAttchment.blocks.filter(
            (block) => block.block_id != "fileInput_block",
          );
      }

      // Add type-specific fields based on incident type (for else branch - new form)
      // Find the index of eventName_block to insert fields after it
      const eventNameBlockIndex = oneTimeEventFormAttchment.blocks.findIndex(
        (b) => b.block_id === "eventName_block",
      );
      const guidanceBlockIndex = oneTimeEventFormAttchment.blocks.findIndex(
        (b) => b.block_id === "guidance_block",
      );

      console.log(
        "else branch - eventNameBlockIndex:",
        eventNameBlockIndex,
        "guidanceBlockIndex:",
        guidanceBlockIndex,
        "incidentType:",
        incidentType,
        "typeof incidentType:",
        typeof incidentType,
      );

      if (eventNameBlockIndex >= 0) {
        // Type 3: Important Bulletin - Add "Additional Information" field below Guidance
        if (incidentType === 3 || incidentType == 3) {
          console.log(
            "Type 3 detected in else branch, checking for existing block...",
          );
          // Check if field already exists
          const existingBlock = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "additionalInfo_type3_block",
          );
          console.log("existingBlock found:", !!existingBlock);
          // If field doesn't exist, add it. If it exists, we'll set initial value in FINAL CHECK
          if (!existingBlock) {
            console.log("Block doesn't exist, adding it now...");
            // Try to find guidance block, if not found, insert after eventName_block
            let insertIndex = eventNameBlockIndex + 1;
            if (guidanceBlockIndex >= 0) {
              insertIndex = guidanceBlockIndex + 1;
            }
            const additionalInfoBlock = {
              type: "input",
              block_id: "additionalInfo_type3_block",
              optional: true,
              element: {
                type: "plain_text_input",
                placeholder: {
                  type: "plain_text",
                  text: "Enter additional information...",
                },
                multiline: true,
                action_id: "additionalInfo_type3_action",
                max_length: 500,
              },
              label: {
                type: "plain_text",
                text: "Additional Information",
                emoji: true,
              },
            };
            // Set initial value from eventData if loading template/copy BEFORE inserting
            if (eventData && eventData.custom_textBox_1) {
              additionalInfoBlock.element.initial_value =
                eventData.custom_textBox_1;
              console.log(
                "Set initial_value for additionalInfo_type3_block from custom_textBox_1 BEFORE insert (else branch):",
                eventData.custom_textBox_1,
              );
            }
            // Insert the block
            oneTimeEventFormAttchment.blocks.splice(
              insertIndex,
              0,
              additionalInfoBlock,
            );
            console.log(
              "Added additionalInfo_type3_block for type 3 (Important Bulletin) - else branch, insertIndex:",
              insertIndex,
              "guidanceBlockIndex:",
              guidanceBlockIndex,
              "total blocks after insert:",
              oneTimeEventFormAttchment.blocks.length,
            );
            // Verify the block was added
            const verifyBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "additionalInfo_type3_block",
            );
            console.log(
              "Verification - block exists after insert:",
              !!verifyBlock,
            );
          } else if (existingBlock) {
            console.log("Block already exists, setting initial value...");
            // Field already exists, just set the initial value if we have eventData
            if (
              eventData &&
              eventData.custom_textBox_1 &&
              existingBlock.element
            ) {
              existingBlock.element.initial_value = eventData.custom_textBox_1;
              console.log(
                "Set initial_value for existing additionalInfo_type3_block from custom_textBox_1 (else branch):",
                eventData.custom_textBox_1,
              );
            }
          }
        }

        // Type 4: Travel Advisory - Add "Travel Update" below Title, then Guidance (existing), then "Contact Information" after Guidance
        if (incidentType === 4) {
          // Check if Travel Update field already exists
          const existingTravelUpdate = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "travelUpdate_type4_block",
          );
          if (!existingTravelUpdate) {
            // Add Travel Update field below Title (after eventName_block), before guidance_block
            const travelUpdateBlock = {
              type: "input",
              block_id: "travelUpdate_type4_block",
              optional: true,
              element: {
                type: "plain_text_input",
                placeholder: {
                  type: "plain_text",
                  text: "Enter travel update information...",
                },
                multiline: true,
                action_id: "travelUpdate_type4_action",
                max_length: 500,
              },
              label: {
                type: "plain_text",
                text: "Travel Update",
                emoji: true,
              },
            };
            // Insert before guidance_block so order is: Title -> Travel Update -> Guidance
            if (guidanceBlockIndex >= 0) {
              oneTimeEventFormAttchment.blocks.splice(
                guidanceBlockIndex,
                0,
                travelUpdateBlock,
              );
            } else {
              // If guidance_block doesn't exist yet, insert after Title
              const travelUpdateInsertIndex = eventNameBlockIndex + 1;
              oneTimeEventFormAttchment.blocks.splice(
                travelUpdateInsertIndex,
                0,
                travelUpdateBlock,
              );
            }
            console.log(
              "Added travelUpdate_type4_block for type 4 (Travel Advisory) - else branch, below Title",
            );
          }

          // Check if Contact Information field already exists
          const existingContactInfo = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "contactInfo_type4_block",
          );
          if (!existingContactInfo) {
            // Find guidance_block index (it might have shifted after Travel Update was inserted)
            const currentGuidanceIndex =
              oneTimeEventFormAttchment.blocks.findIndex(
                (b) => b.block_id === "guidance_block",
              );
            if (currentGuidanceIndex >= 0) {
              // Add Contact Information field after Guidance
              const contactInfoBlock = {
                type: "input",
                block_id: "contactInfo_type4_block",
                optional: true,
                element: {
                  type: "plain_text_input",
                  placeholder: {
                    type: "plain_text",
                    text: "Enter contact information...",
                  },
                  multiline: true,
                  action_id: "contactInfo_type4_action",
                  max_length: 500,
                },
                label: {
                  type: "plain_text",
                  text: "Contact Information",
                  emoji: true,
                },
              };
              // Insert right after guidance_block (after Guidance)
              oneTimeEventFormAttchment.blocks.splice(
                currentGuidanceIndex + 1,
                0,
                contactInfoBlock,
              );
              console.log(
                "Added contactInfo_type4_block for type 4 (Travel Advisory) - else branch, after Guidance",
              );
              // Set initial value from eventData if loading template/copy
              if (eventData && eventData.custom_textBox_2) {
                const insertedBlock = oneTimeEventFormAttchment.blocks.find(
                  (b) => b.block_id === "contactInfo_type4_block",
                );
                if (insertedBlock && insertedBlock.element) {
                  insertedBlock.element.initial_value =
                    eventData.custom_textBox_2;
                  console.log(
                    "Set initial_value for contactInfo_type4_block from custom_textBox_2 (else branch):",
                    eventData.custom_textBox_2,
                  );
                }
              }
            }
          }
          // Set initial value for Travel Update if it exists
          if (eventData && eventData.custom_textBox_1) {
            const travelUpdateBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "travelUpdate_type4_block",
            );
            if (travelUpdateBlock && travelUpdateBlock.element) {
              travelUpdateBlock.element.initial_value =
                eventData.custom_textBox_1;
              console.log(
                "Set initial_value for travelUpdate_type4_block from custom_textBox_1 (else branch):",
                eventData.custom_textBox_1,
              );
            }
          }
        }

        // Type 5: Stakeholder Notice - Add "Situation" below Title and "Additional Information" below Situation
        if (incidentType === 5) {
          // Check if Situation field already exists
          const existingSituation = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "situation_type5_block",
          );
          if (!existingSituation) {
            // Add Situation field below Title (after eventName_block)
            const situationBlock = {
              type: "input",
              block_id: "situation_type5_block",
              optional: true,
              element: {
                type: "plain_text_input",
                placeholder: {
                  type: "plain_text",
                  text: "Enter situation details...",
                },
                multiline: true,
                action_id: "situation_type5_action",
                max_length: 500,
              },
              label: {
                type: "plain_text",
                text: "Situation",
                emoji: true,
              },
            };
            const situationInsertIndex = eventNameBlockIndex + 1;
            oneTimeEventFormAttchment.blocks.splice(
              situationInsertIndex,
              0,
              situationBlock,
            );
            console.log(
              "Added situation_type5_block for type 5 (Stakeholder Notice) - else branch",
            );
          }

          // Check if Additional Information field already exists
          const existingAdditionalInfo5 = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "additionalInfo_type5_block",
          );
          if (!existingAdditionalInfo5) {
            const situationBlockIndex =
              oneTimeEventFormAttchment.blocks.findIndex(
                (b) => b.block_id === "situation_type5_block",
              );
            if (situationBlockIndex >= 0) {
              // Add Additional Information field below Situation
              const additionalInfoType5Block = {
                type: "input",
                block_id: "additionalInfo_type5_block",
                optional: true,
                element: {
                  type: "plain_text_input",
                  placeholder: {
                    type: "plain_text",
                    text: "Enter additional information...",
                  },
                  multiline: true,
                  action_id: "additionalInfo_type5_action",
                  max_length: 500,
                },
                label: {
                  type: "plain_text",
                  text: "Additional Information",
                  emoji: true,
                },
              };
              oneTimeEventFormAttchment.blocks.splice(
                situationBlockIndex + 1,
                0,
                additionalInfoType5Block,
              );
              console.log(
                "Added additionalInfo_type5_block for type 5 (Stakeholder Notice) - else branch",
              );
              // Set initial value from eventData if loading template/copy
              if (eventData && eventData.custom_textBox_2) {
                const insertedBlock = oneTimeEventFormAttchment.blocks.find(
                  (b) => b.block_id === "additionalInfo_type5_block",
                );
                if (insertedBlock && insertedBlock.element) {
                  insertedBlock.element.initial_value =
                    eventData.custom_textBox_2;
                  console.log(
                    "Set initial_value for additionalInfo_type5_block from custom_textBox_2 (else branch):",
                    eventData.custom_textBox_2,
                  );
                }
              }
            }
          }
          // Set initial value for Situation if it exists
          if (eventData && eventData.custom_textBox_1) {
            const situationBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "situation_type5_block",
            );
            if (situationBlock && situationBlock.element) {
              situationBlock.element.initial_value = eventData.custom_textBox_1;
              console.log(
                "Set initial_value for situation_type5_block from custom_textBox_1 (else branch):",
                eventData.custom_textBox_1,
              );
            }
          }
        }
      }

      // FINAL CHECK: Set initial values for type-specific fields if loading template/copy (else branch)
      // This ensures values are set even if fields already existed or were added earlier
      if (
        eventData &&
        (copyIncident || (eventData != null && eventData.isDraft))
      ) {
        // Type 3: Important Bulletin - Additional Information
        if (incidentType === 3 && eventData.custom_textBox_1) {
          const additionalInfoBlock = oneTimeEventFormAttchment.blocks.find(
            (b) => b.block_id === "additionalInfo_type3_block",
          );
          if (additionalInfoBlock && additionalInfoBlock.element) {
            additionalInfoBlock.element.initial_value =
              eventData.custom_textBox_1;
            console.log(
              "FINAL CHECK (else branch): Set initial_value for additionalInfo_type3_block:",
              eventData.custom_textBox_1,
            );
          }
        }

        // Type 4: Travel Advisory
        if (incidentType === 4) {
          if (eventData.custom_textBox_1) {
            const travelUpdateBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "travelUpdate_type4_block",
            );
            if (travelUpdateBlock && travelUpdateBlock.element) {
              travelUpdateBlock.element.initial_value =
                eventData.custom_textBox_1;
              console.log(
                "FINAL CHECK (else branch): Set initial_value for travelUpdate_type4_block:",
                eventData.custom_textBox_1,
              );
            }
          }
          if (eventData.custom_textBox_2) {
            const contactInfoBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "contactInfo_type4_block",
            );
            if (contactInfoBlock && contactInfoBlock.element) {
              contactInfoBlock.element.initial_value =
                eventData.custom_textBox_2;
              console.log(
                "FINAL CHECK (else branch): Set initial_value for contactInfo_type4_block:",
                eventData.custom_textBox_2,
              );
            }
          }
        }

        // Type 5: Stakeholder Notice
        if (incidentType === 5) {
          if (eventData.custom_textBox_1) {
            const situationBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "situation_type5_block",
            );
            if (situationBlock && situationBlock.element) {
              situationBlock.element.initial_value = eventData.custom_textBox_1;
              console.log(
                "FINAL CHECK (else branch): Set initial_value for situation_type5_block:",
                eventData.custom_textBox_1,
              );
            }
          }
          if (eventData.custom_textBox_2) {
            const additionalInfoBlock = oneTimeEventFormAttchment.blocks.find(
              (b) => b.block_id === "additionalInfo_type5_block",
            );
            if (additionalInfoBlock && additionalInfoBlock.element) {
              additionalInfoBlock.element.initial_value =
                eventData.custom_textBox_2;
              console.log(
                "FINAL CHECK (else branch): Set initial_value for additionalInfo_type5_block:",
                eventData.custom_textBox_2,
              );
            }
          }
        }
      }

      // FINAL CHECK: Set incidentType_block initial_option right before sending to Slack
      // This ensures it's set correctly after ALL operations (filtering, block additions, etc.)
      // ALWAYS set initial_option based on the determined incidentType (which should be correct from eventData if loading template)
      // This is the last chance to set it before sending to Slack
      console.log(
        "FINAL CHECK: incidentType:",
        incidentType,
        "eventData?.incidentType:",
        eventData?.incidentType,
      );
      const finalIncidentType = incidentType; // Use the determined incidentType (which should already prioritize eventData)
      if (finalIncidentType != null && finalIncidentType !== undefined) {
        const incidentTypeBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id === "incidentType_block",
        );
        if (incidentTypeBlock && incidentTypeBlock.element) {
          const incidentTypeValue = String(finalIncidentType);
          console.log(
            "FINAL CHECK: finalIncidentType:",
            finalIncidentType,
            "incidentTypeValue:",
            incidentTypeValue,
          );
          console.log(
            "FINAL CHECK: incidentTypeBlock.element.options:",
            incidentTypeBlock.element.options,
          );

          const incidentTypeOption = incidentTypeBlock.element.options.find(
            (opt) => opt.value === incidentTypeValue,
          );
          if (incidentTypeOption) {
            // Create a new object copy, not just a reference
            // Ensure emoji property is included if it exists
            const textObj = {
              type: incidentTypeOption.text.type,
              text: incidentTypeOption.text.text,
            };
            if (incidentTypeOption.text.emoji !== undefined) {
              textObj.emoji = incidentTypeOption.text.emoji;
            }

            // CRITICAL: Delete the existing initial_option first, then set a completely new one
            // This forces Slack to recognize it as a change
            delete incidentTypeBlock.element.initial_option;

            // Set initial_option with a completely new object
            incidentTypeBlock.element.initial_option = {
              text: textObj,
              value: incidentTypeOption.value,
            };

            // console.log(
            //   "FINAL: Set incidentType_block initial_option to:",
            //   incidentTypeValue,
            //   "text:",
            //   incidentTypeOption.text.text
            // );
            // console.log(
            //   "FINAL: initial_option object:",
            //   JSON.stringify(incidentTypeBlock.element.initial_option)
            // );
            // console.log(
            //   "FINAL: incidentTypeBlock.element.action_id:",
            //   incidentTypeBlock.element.action_id
            // );
            // console.log(
            //   "FINAL: Full incidentTypeBlock:",
            //   JSON.stringify(incidentTypeBlock, null, 2)
            // );
          } else {
            // console.log(
            //   "FINAL: Could not find incidentTypeOption for value:",
            //   incidentTypeValue
            // );
            // console.log(
            //   "FINAL: Available options:",
            //   incidentTypeBlock.element.options?.map((opt) => ({
            //     value: opt.value,
            //     text: opt.text?.text,
            //   }))
            // );
          }
        } else {
          //console.log("FINAL: Could not find incidentTypeBlock or element");
        }
      } else {
        // console.log(
        //   "FINAL: No eventData or incidentType - eventData:",
        //   eventData,
        //   "incidentType:",
        //   eventData?.incidentType
        // );
      }

      // ABSOLUTE FINAL CHECK: Ensure type-specific blocks are added before sending to Slack
      // This runs after ALL other operations to guarantee blocks are present
      // console.log(
      //   "ABSOLUTE FINAL CHECK - incidentType:",
      //   incidentType,
      //   "typeof:",
      //   typeof incidentType,
      //   "blocks count:",
      //   oneTimeEventFormAttchment.blocks.length
      // );

      // Type 3: Important Bulletin - Additional Information
      if (incidentType === 3 || incidentType == 3) {
        const existingBlock = oneTimeEventFormAttchment.blocks.find(
          (b) => b.block_id === "additionalInfo_type3_block",
        );
        // console.log(
        //   "ABSOLUTE FINAL CHECK - Type 3, existingBlock:",
        //   !!existingBlock
        // );
        if (!existingBlock) {
          // console.log(
          //   "ABSOLUTE FINAL CHECK - Adding additionalInfo_type3_block NOW"
          // );
          // Find guidance block or eventName block to insert after
          const guidanceIndex = oneTimeEventFormAttchment.blocks.findIndex(
            (b) => b.block_id === "guidance_block",
          );
          const eventNameIndex = oneTimeEventFormAttchment.blocks.findIndex(
            (b) => b.block_id === "eventName_block",
          );
          let insertIndex = oneTimeEventFormAttchment.blocks.length;
          if (guidanceIndex >= 0) {
            insertIndex = guidanceIndex + 1;
          } else if (eventNameIndex >= 0) {
            insertIndex = eventNameIndex + 1;
          }
          const additionalInfoBlock = {
            type: "input",
            block_id: "additionalInfo_type3_block",
            optional: true,
            element: {
              type: "plain_text_input",
              placeholder: {
                type: "plain_text",
                text: "Enter additional information...",
              },
              multiline: true,
              action_id: "additionalInfo_type3_action",
              max_length: 500,
            },
            label: {
              type: "plain_text",
              text: "Additional Information",
              emoji: true,
            },
          };
          if (eventData && eventData.custom_textBox_1) {
            additionalInfoBlock.element.initial_value =
              eventData.custom_textBox_1;
          }
          oneTimeEventFormAttchment.blocks.splice(
            insertIndex,
            0,
            additionalInfoBlock,
          );
          // console.log(
          //   "ABSOLUTE FINAL CHECK - Added additionalInfo_type3_block at index:",
          //   insertIndex,
          //   "total blocks:",
          //   oneTimeEventFormAttchment.blocks.length
          // );
        }
      }

      // Restore Title/Guidance (and other text inputs) across checkbox/dropdown updates,
      // and rename block_ids so Slack applies them after template load.
      if (payload?.view) {
        this.syncPlainTextInputsForModalUpdate(
          oneTimeEventFormAttchment,
          payload.view,
          {
            skipRestore:
              isTemplateChange || copyIncident || !!eventData?.isDraft,
            preferEventData:
              isTemplateChange || copyIncident || !!eventData?.isDraft,
            eventData,
          },
        );
      }

      // Rename guest block only right before Slack update (after safety checks/filters).
      if (
        isTemplateChange ||
        copyIncident ||
        eventData?.isDraft ||
        actionId === "allowGuestUser_action" ||
        actionId === "save_as_template"
      ) {
        this.forceRefreshGuestUserBlock(oneTimeEventFormAttchment);
      }

      // Send the updated form to Slack
      // Note: Slack's views.update doesn't update initial_option for static_select elements
      // However, we've set it correctly in the form data, so when the user submits,
      // we'll read from initial_option in the view blocks to get the correct type
      await this.updateModalForm(oneTimeEventFormAttchment, viewId, teamObj);
    }
  },
  getCountryCityblocks(country = "") {
    return [
      {
        type: "input",
        dispatch_action: true,
        block_id: "Country_City_block",
        optional: true,
        element: {
          action_id: "countryChange",
          type: "external_select",
          placeholder: {
            type: "plain_text",
            text: "Select Country",
          },
          min_query_length: 0,
        },
        label: {
          type: "plain_text",
          text: "Countries",
        },
      },
      {
        type: "input",
        dispatch_action: true,
        block_id: "cities",
        optional: true,
        element: {
          type: "multi_external_select",
          action_id: "cityChange" + country,
          placeholder: {
            type: "plain_text",
            text: "Select Cities",
          },
          min_query_length: 0,
        },
        label: {
          type: "plain_text",
          text: "Cities",
        },
      },
    ];
  },
  /**
   * Resolve country/cities currently shown in the modal.
   * Template-loaded external_select values often are NOT in state until interacted with,
   * so we fall back to view.blocks initial_option / city action_id / template eventData.
   * On template change, ALWAYS use the newly selected template only (ignore previous modal).
   */
  resolveCountryCityFromView(
    payload,
    {
      isCountryChange = false,
      isTemplateChange = false,
      eventData = null,
    } = {},
  ) {
    let country = "";
    let countryWasCleared = false;
    let selCities = "";

    // Switching templates must not keep the previous template's country/city
    if (isTemplateChange || eventData?.isDraft) {
      country =
        eventData?.filterByCountry &&
        String(eventData.filterByCountry).trim() !== ""
          ? eventData.filterByCountry
          : "";
      selCities =
        country && eventData?.filterByCity
          ? String(eventData.filterByCity)
          : "";
      return { country, countryWasCleared: false, selCities };
    }

    if (isCountryChange) {
      const selectedCountry = payload?.actions?.[0]?.selected_option?.value;
      country = selectedCountry || "";
      countryWasCleared =
        !!payload?.actions?.[0] &&
        (!selectedCountry || selectedCountry.trim() === "");
    } else {
      const countryState = this.resolveBlockState(
        payload?.view?.state?.values,
        "Country_City_block",
      );
      country = countryState?.countryChange?.selected_option?.value || "";

      const prevCountryBlock = this.findViewBlock(
        payload?.view?.blocks,
        "Country_City_block",
      );
      const prevCountry =
        prevCountryBlock?.element?.initial_option?.value || "";

      if (!country && prevCountry) {
        country = prevCountry;
      }

      // Infer country from selected cities action_id (cityChange<Country>)
      const citiesState = payload?.view?.state?.values?.cities;
      if (!country && citiesState) {
        const cityKey = Object.keys(citiesState).find(
          (k) =>
            k.startsWith("cityChange") &&
            citiesState[k]?.selected_options?.length > 0,
        );
        if (cityKey && cityKey.length > "cityChange".length) {
          country = cityKey.substring("cityChange".length);
        }
      }

      if (
        !country &&
        eventData?.filterByCountry &&
        String(eventData.filterByCountry).trim() !== ""
      ) {
        country = eventData.filterByCountry;
      }

      // Only treat as cleared when state is empty AND the modal wasn't showing a country
      if (
        countryState &&
        (!country || country.trim() === "") &&
        !prevCountry
      ) {
        countryWasCleared = true;
      }
    }

    if (country && country.trim() !== "" && !countryWasCleared) {
      const citiesState = payload?.view?.state?.values?.cities;
      selCities =
        citiesState?.["cityChange" + country]?.selected_options
          ?.map((so) => so.value)
          .join(",") || "";

      if (!selCities && citiesState) {
        const cityEntry = Object.entries(citiesState).find(
          ([k, v]) =>
            k.startsWith("cityChange") && v?.selected_options?.length > 0,
        );
        if (cityEntry) {
          selCities = cityEntry[1].selected_options
            .map((so) => so.value)
            .join(",");
        }
      }

      if (!selCities) {
        const prevCities = payload?.view?.blocks?.find(
          (b) => b.block_id === "cities",
        );
        if (prevCities?.element?.initial_options?.length) {
          selCities = prevCities.element.initial_options
            .map((o) => o.value)
            .join(",");
        }
      }

      if (
        !selCities &&
        eventData?.filterByCity &&
        eventData?.filterByCountry === country
      ) {
        selCities = eventData.filterByCity;
      }
    }

    return { country, countryWasCleared, selCities };
  },
  /**
   * Apply country/city selections onto the rebuilt form and rename the country
   * block_id so Slack views.update actually shows initial_option.
   */
  applyCountryCitySelections(
    formAttachment,
    {
      country = "",
      countryWasCleared = false,
      selCities = "",
      eventData = null,
      isTemplateChange = false,
    } = {},
  ) {
    const countryBlock = formAttachment.blocks.find((b) =>
      this.matchesBlockId(b?.block_id, "Country_City_block"),
    );
    if (!countryBlock?.element) return;

    let countryToShow = "";
    let citiesToShow = "";

    // Template/draft load: use only that record's country/city
    if (isTemplateChange || eventData?.isDraft) {
      countryToShow =
        eventData?.filterByCountry &&
        String(eventData.filterByCountry).trim() !== ""
          ? eventData.filterByCountry
          : "";
      citiesToShow =
        countryToShow && eventData?.filterByCity
          ? String(eventData.filterByCity)
          : "";
    } else if (country && country.trim() !== "" && !countryWasCleared) {
      countryToShow = country;
      citiesToShow =
        selCities ||
        (eventData?.filterByCity &&
        eventData?.filterByCountry === countryToShow
          ? eventData.filterByCity
          : "");
    } else if (
      !countryWasCleared &&
      eventData?.filterByCountry &&
      String(eventData.filterByCountry).trim() !== ""
    ) {
      countryToShow = eventData.filterByCountry;
      citiesToShow = eventData?.filterByCity
        ? String(eventData.filterByCity)
        : "";
    }

    if (countryToShow) {
      countryBlock.element.initial_option = {
        text: { type: "plain_text", text: countryToShow },
        value: countryToShow,
      };
      // Force Slack to apply initial_option on views.update
      countryBlock.block_id = `Country_City_block_load_${Date.now()}`;
    } else {
      delete countryBlock.element.initial_option;
      // Still rename so a previous country doesn't stick after switching templates
      countryBlock.block_id = `Country_City_block_load_${Date.now()}`;
    }

    const cityBlock = formAttachment.blocks.find(
      (b) => b.block_id === "cities" && b.element,
    );
    if (cityBlock?.element) {
      if (countryToShow && citiesToShow && !countryWasCleared) {
        cityBlock.element.action_id = "cityChange" + countryToShow;
        cityBlock.element.initial_options = citiesToShow
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
          .map((city) => ({
            text: { type: "plain_text", text: city },
            value: city,
          }));
      } else {
        cityBlock.element.action_id = "cityChange" + (countryToShow || "");
        cityBlock.element.initial_options = [];
      }
    }
  },
  /** Re-apply template/copy/draft text fields right before views.update */
  applyEventDataToPlainTextFields(formAttachment, eventData) {
    if (!formAttachment?.blocks || !eventData) return;
    const setVal = (baseId, value) => {
      const block = formAttachment.blocks.find((b) =>
        this.matchesBlockId(b?.block_id, baseId),
      );
      if (!block?.element) return;
      if (value != null && String(value).length > 0) {
        block.element.initial_value = String(value);
      } else {
        delete block.element.initial_value;
      }
    };
    setVal("eventName_block", eventData.eventname);
    setVal("guidance_block", eventData.guidance);
    setVal(
      "additionalInfo_type3_block",
      eventData.custom_textBox_1 || eventData.Custom_textBox_1,
    );
    setVal(
      "travelUpdate_type4_block",
      eventData.custom_textBox_1 || eventData.Custom_textBox_1,
    );
    setVal(
      "contactInfo_type4_block",
      eventData.custom_textBox_2 || eventData.Custom_textBox_2,
    );
    setVal(
      "situation_type5_block",
      eventData.custom_textBox_1 || eventData.Custom_textBox_1,
    );
    setVal(
      "additionalInfo_type5_block",
      eventData.custom_textBox_2 || eventData.Custom_textBox_2,
    );
    if (eventData.templateName) {
      setVal("templateName", eventData.templateName);
    }
  },
  async sendRecurrEventForm(
    triggerId,
    userId,
    teamId,
    channelId = null,
    updateModel = false,
    viewId = null,
    copyIncident = false,
    eventData = null,
    isTemplate = false,
    isTemplateChange = false,
    payload,
    teamObj,
  ) {
    let recurrEventFormAttachment = parse(stringify(recurrEventForm));
    recurrEventFormAttachment.title.text = "Create Incident";

    // Determine incidentType for callback_id
    let incidentTypeForCallback = 1; // default
    if (eventData && eventData.incidentType) {
      incidentTypeForCallback = parseInt(eventData.incidentType) || 1;
    } else if (
      payload &&
      payload.view &&
      payload.view.state &&
      payload.view.state.values &&
      payload.view.state.values.incidentType_block
    ) {
      const incidentTypeBlock = payload.view.state.values.incidentType_block;
      const actionKeys = Object.keys(incidentTypeBlock);
      const incidentTypeActionKey = actionKeys.find(
        (key) =>
          key === "incidentType_action" ||
          key.startsWith("incidentType_action_template_") ||
          key.startsWith("incidentType_action_load_"),
      );
      if (
        incidentTypeActionKey &&
        incidentTypeBlock[incidentTypeActionKey]?.selected_option?.value
      ) {
        incidentTypeForCallback =
          parseInt(
            incidentTypeBlock[incidentTypeActionKey].selected_option.value,
          ) || 1;
      }
    }

    const eventNamePart =
      eventData != null && eventData.isDraft ? eventData.eventname : "";
    recurrEventFormAttachment.callback_id = `createRecurrEvent:${channelId}:${eventNamePart}:${incidentTypeForCallback}`;
    try {
      if (
        (copyIncident ||
          isTemplateChange ||
          (eventData != null && eventData.isDraft)) &&
        eventData != null
      ) {
        this.setInitialValue(
          recurrEventFormAttachment,
          eventData,
          "recurring",
          isTemplateChange,
        );
      } else if (
        payload &&
        payload.actions[0].action_id == "recurrence_radio_btn_action" &&
        payload.view.state.values.template_block &&
        payload.view.state.values.template_block.templateChange
          .selected_option &&
        payload.view.state.values.template_block.templateChange.selected_option
          .value != "none"
      ) {
        this.setPreviousValues(recurrEventFormAttachment, payload.view);
      } else if (
        updateModel &&
        payload?.view &&
        !isTemplateChange &&
        !copyIncident &&
        !eventData?.isDraft
      ) {
        // Save as template / guest checkbox / other rebuilds: keep current modal values
        this.setPreviousValues(recurrEventFormAttachment, payload.view);
      } else {
        const todayDate = new Date().toISOString().slice(0, 10);
        // Find startDate_block by block_id instead of hardcoded index
        const startDateBlock = recurrEventFormAttachment.blocks.find(
          (b) => b.block_id === "startDate_block",
        );
        if (
          startDateBlock &&
          startDateBlock.elements &&
          startDateBlock.elements[0]
        ) {
          startDateBlock.elements[0].initial_date = todayDate;
        }

        let endDate = new Date();
        endDate.setDate(endDate.getDate() + 7);

        // Find endDate_block by block_id instead of hardcoded index
        const endDateBlock = recurrEventFormAttachment.blocks.find(
          (b) => b.block_id === "endDate_block",
        );
        if (endDateBlock && endDateBlock.elements && endDateBlock.elements[0]) {
          endDateBlock.elements[0].initial_date = endDate
            .toISOString()
            .slice(0, 10);
        }
      }
    } catch (err) {
      console.log(err);
    }

    // Find startDate_block by block_id instead of hardcoded index
    const startDateBlock = recurrEventFormAttachment.blocks.find(
      (b) => b.block_id === "startDate_block",
    );
    if (
      startDateBlock &&
      startDateBlock.elements &&
      startDateBlock.elements[0] &&
      (startDateBlock.elements[0].initial_date == undefined ||
        startDateBlock.elements[0].initial_date == "")
    ) {
      const todayDate = new Date().toISOString().slice(0, 10);
      startDateBlock.elements[0].initial_date = todayDate;
    }

    // Find endDate_block by block_id instead of hardcoded index
    const endDateBlock = recurrEventFormAttachment.blocks.find(
      (b) => b.block_id === "endDate_block",
    );
    if (
      endDateBlock &&
      endDateBlock.elements &&
      endDateBlock.elements[0] &&
      (endDateBlock.elements[0].initial_date == undefined ||
        endDateBlock.elements[0].initial_date == "")
    ) {
      let endDate = new Date();
      endDate.setDate(endDate.getDate() + 7);
      endDateBlock.elements[0].initial_date = endDate
        .toISOString()
        .slice(0, 10);
    }

    // Find selectUsers_block by block_id instead of hardcoded index
    const selectUsersBlock = recurrEventFormAttachment.blocks.find(
      (b) => b.block_id === "selectUsers_block",
    );
    if (
      (updateModel || copyIncident) &&
      selectUsersBlock &&
      selectUsersBlock.element &&
      selectUsersBlock.element.initial_conversations &&
      selectUsersBlock.element.initial_conversations.length == 0
    ) {
      let preSelectedusers = [];
      preSelectedusers.push(userId);
      selectUsersBlock.element.initial_conversations = preSelectedusers;
    }

    if (isTemplate) {
      const eventNameState = this.resolveBlockState(
        payload.view.state.values,
        "eventName_block",
      );
      var eventName = eventNameState?.eventName_action?.value;
      const templateStateForName = this.resolveBlockState(
        payload.view.state.values,
        "template_block",
      );
      if (eventName == null || eventName === "") {
        var eventNameBlock = this.findViewBlock(
          payload.view.blocks,
          "eventName_block",
        );
        if (eventNameBlock?.element?.initial_value) {
          eventName = eventNameBlock.element.initial_value;
        }
      }
      const selectedTemplateOpt =
        templateStateForName?.templateChange?.selected_option;
      const hasRealTemplate =
        selectedTemplateOpt?.value && selectedTemplateOpt.value !== "none";
      const selectedTemplateLabel = hasRealTemplate
        ? selectedTemplateOpt?.text?.text
        : null;
      // Never seed from the "None" dropdown label
      var templateNameBlock = this.getTemplateBlock(
        (hasRealTemplate &&
          (eventData?.templateName ||
            selectedTemplateLabel ||
            eventData?.eventname)) ||
          eventName ||
          "New Template",
      );
      recurrEventFormAttachment.blocks.push(templateNameBlock);
      // Keep Save as template checked when Template Name is shown
      const saveAsTplBlock = recurrEventFormAttachment.blocks.find(
        (b) => b.block_id === "saveAsTemplate",
      );
      if (saveAsTplBlock?.elements?.[0]?.options?.[0]) {
        saveAsTplBlock.elements[0].initial_options = [
          saveAsTplBlock.elements[0].options[0],
        ];
      }
    }

    // Toggle guest-user clarification block (only when checkbox checked)
    recurrEventFormAttachment.blocks = recurrEventFormAttachment.blocks.filter(
      (b) => b?.block_id !== "guestUserInfo_block",
    );
    const guestCheckedFromState =
      this.resolveBlockState(
        payload?.view?.state?.values,
        "allowGuestUser_block",
      )?.allowGuestUser_action?.selected_options?.length > 0;
    const guestChecked =
      isTemplateChange || eventData?.isDraft
        ? this.isTruthyFlag(eventData?.allowGuestUsers)
        : guestCheckedFromState;
    if (guestChecked) {
      const allowGuestUserIndex = recurrEventFormAttachment.blocks.findIndex(
        (b) => this.matchesBlockId(b?.block_id, "allowGuestUser_block"),
      );
      const insertIndex = allowGuestUserIndex >= 0 ? allowGuestUserIndex + 1 : 10;
      recurrEventFormAttachment.blocks.splice(
        insertIndex,
        0,
        ...this.buildGuestUserClarificationBlocks(
          teamId || payload?.team?.id,
          teamObj,
        ),
      );
    }

    // Always a fresh list when the form opens (cache is only the fallback if the load fails).
    // Stored in teamObj.details.templates (with incidentType) for filtering and other uses.
    var templates = await this.loadTemplatesForForm(
      teamObj,
      payload?.team?.id,
    );

    // Find template_block by block_id instead of hardcoded index
    const templateBlock = recurrEventFormAttachment.blocks.find(
      (b) =>
        b.block_id === "template_block" || b.block_id === "template_block_d",
    );

    if (
      templates &&
      templates.length > 0 &&
      templateBlock &&
      templateBlock.elements &&
      templateBlock.elements[0]
    ) {
      // Filter out incidentType property as it's not allowed by Slack API
      // but keep the full templates in teamObj.details.templates for filtering/other uses
      // To get incidentType for a template:
      // const template = teamObj.details.templates.find(t => t.value === templateValue);
      // const incidentType = template?.incidentType;
      const cleanTemplates = templates.map((tpl) => ({
        text: tpl.text,
        value: tpl.value,
      }));
      templateBlock.elements[0].options = cleanTemplates;
      templateBlock.elements[0].initial_option = cleanTemplates[0];
    } else {
      if (
        templateBlock &&
        templateBlock.elements &&
        templateBlock.elements[0] &&
        templateBlock.elements[0].options &&
        templateBlock.elements[0].options.length > 0
      ) {
        templateBlock.elements[0].initial_option =
          templateBlock.elements[0].options[0];
      }
    }

    if (
      payload &&
      payload.actions &&
      payload.actions.length > 0 &&
      payload.actions[0].action_id == "templateChange"
    ) {
      // Filter out incidentType property as it's not allowed by Slack API
      const selectedOption = payload.actions[0].selected_option;
      if (
        templateBlock &&
        templateBlock.elements &&
        templateBlock.elements[0]
      ) {
        templateBlock.elements[0].initial_option = {
          text: selectedOption.text,
          value: selectedOption.value,
        };
      }
      // Note: To get incidentType for the selected template, look it up from teamObj.details.templates:
      // const selectedTemplate = teamObj?.details?.templates?.find(t => t.value === selectedOption.value);
      // const incidentType = selectedTemplate?.incidentType;
    }

    // Switching One-time -> Recurring rebuilds this form: keep the template that was selected, otherwise
    // the save creates a NEW template (without the loaded template's attachments) instead of updating it.
    let keptTemplateId = null;
    if (
      payload?.actions?.[0]?.action_id == "recurrence_radio_btn_action" &&
      templateBlock?.elements?.[0]?.options?.length
    ) {
      const currentTemplate = this.resolveBlockState(
        payload?.view?.state?.values,
        "template_block",
      )?.templateChange?.selected_option;
      const keptOption =
        currentTemplate?.value && currentTemplate.value !== "none"
          ? templateBlock.elements[0].options.find(
              (o) => o.value === currentTemplate.value,
            )
          : null;
      if (keptOption) {
        templateBlock.elements[0].initial_option = keptOption;
        keptTemplateId = keptOption.value;
      }
    }

    // Saved attachments (with ✖️) above the upload box: loaded template / draft, or the template kept
    // across the One-time -> Recurring switch.
    try {
      if (
        (isTemplateChange || eventData?.isDraft || eventData?.isTemplate) &&
        eventData?.id &&
        eventData?.files
      ) {
        this.insertSavedAttachmentList(
          recurrEventFormAttachment,
          eventData.id,
          eventData.files,
          "saveAsTemplate",
        );
      } else if (keptTemplateId) {
        const tpl = await slackapi.getEventData(keptTemplateId);
        if (tpl?.files) {
          this.insertSavedAttachmentList(
            recurrEventFormAttachment,
            keptTemplateId,
            tpl.files,
            "saveAsTemplate",
          );
        }
      }
    } catch (e) {
      console.log("Could not show saved attachments in recurring form:", e);
    }

    if (
      payload &&
      payload.actions &&
      payload.actions.length > 0 &&
      payload.actions[0].action_id == "delete_template"
    ) {
      if (templateBlock) {
        templateBlock.block_id = "template_block_d";
      }
    } else {
      if (templateBlock) {
        templateBlock.block_id = "template_block";
      }
    }

    const slackToken = teamObj.details.companyDetails.access_token;
    const slackClient = new WebClient(slackToken);
    const slackResponse = await slackClient.auth.test();
    const scopes = slackResponse?.response_metadata?.scopes;
    if (
      !scopes ||
      scopes.length == 0 ||
      (scopes.indexOf("files:read") == -1 &&
        scopes.indexOf("files:write") == -1)
    ) {
      recurrEventFormAttachment.blocks =
        recurrEventFormAttachment.blocks.filter(
          (block) => block.block_id != "fileInput_block",
        );
    }
    if (payload?.view) {
      this.syncPlainTextInputsForModalUpdate(
        recurrEventFormAttachment,
        payload.view,
        {
          skipRestore: isTemplateChange || copyIncident || !!eventData?.isDraft,
          preferEventData:
            isTemplateChange || copyIncident || !!eventData?.isDraft,
          eventData,
        },
      );
    }

    const recurrActionId = payload?.actions?.[0]?.action_id;
    if (
      isTemplateChange ||
      copyIncident ||
      eventData?.isDraft ||
      recurrActionId === "allowGuestUser_action" ||
      recurrActionId === "save_as_template"
    ) {
      this.forceRefreshGuestUserBlock(recurrEventFormAttachment);
    }

    await this.updateModalForm(recurrEventFormAttachment, viewId, teamObj);
  },
  getTemplateBlock(eventName) {
    return {
      type: "input",
      block_id: "templateName",
      element: {
        type: "plain_text_input",
        initial_value: eventName ? eventName : "New Template",
        placeholder: {
          type: "plain_text",
          text: "For example - Fire in Refinery.",
          emoji: true,
        },
        focus_on_load: true,
        action_id: "template",
      },
      label: {
        type: "plain_text",
        text: "Template Name",
        emoji: true,
      },
    };
  },
  buildGuestUserClarificationBlocks(teamId, teamObj, maxUsers = 15) {
    const membersRaw = teamObj?.details?.teamMembers;
    const members =
      Array.isArray(membersRaw) ? membersRaw : membersRaw?.teamMembers || [];

    const guestUsers = (Array.isArray(members) ? members : [])
      .filter((m) => m && m.isGuestUser === true && m.isDeleted !== true)
      .map((m) => m.userId)
      .filter((id) => typeof id === "string" && id.trim() !== "");

    const uniqueGuestUsers = [...new Set(guestUsers)];
    const visible = uniqueGuestUsers.slice(0, maxUsers);
    const remaining = Math.max(0, uniqueGuestUsers.length - visible.length);

    const guestMentions = visible.map((id) => `<@${id}>`).join(", ");
    const suffix = remaining > 0 ? ` (+${remaining} more)` : "";

    const definition =
      "*Guest users* are restricted Slack accounts (single-/multi-channel guests).";
    const listText =
      uniqueGuestUsers.length > 0
        ? `*Guest users in this workspace:* ${guestMentions}${suffix}`
        : "*Guest users in this workspace:* (none found)";

    return [
      {
        type: "context",
        block_id: "guestUserInfo_block",
        elements: [
          {
            type: "mrkdwn",
            text: `${definition}\n${listText}`,
          },
        ],
      },
    ];
  },
  getReminderCountBlock() {
    return {
      type: "input",
      block_id: "reminderCount",
      element: {
        type: "number_input",
        is_decimal_allowed: false,
        min_value: "1",
        max_value: "3",
        action_id: "number_input-action",
      },
      label: {
        type: "plain_text",
        text: "Number of follow-up messages",
        emoji: true,
      },
    };
  },
  getReminderPeriodBlock() {
    return {
      type: "input",
      block_id: "reminderPeriod",
      element: {
        type: "number_input",
        is_decimal_allowed: false,
        min_value: "5",
        action_id: "number_input-action",
      },
      label: {
        type: "plain_text",
        text: "Interval between messages(in minutes)",
        emoji: true,
      },
    };
  },
  getReminderSendViaBlock() {
    return {
      type: "input",
      optional: false,
      block_id: "sendFollowupMsgVia",
      element: {
        type: "multi_static_select",
        placeholder: {
          type: "plain_text",
          text: "Select options",
          emoji: false,
        },
        options: [
          {
            text: {
              type: "plain_text",
              text: "Slack",
              emoji: false,
            },
            value: "Slack",
          },
          {
            text: {
              type: "plain_text",
              text: "SMS",
              emoji: false,
            },
            value: "SMS",
          },
          {
            text: {
              type: "plain_text",
              text: "Voice call",
              emoji: false
            },
            value: "voicecall",
          }
        ],
        action_id: "send_flup_msg_via_action",
      },
      label: {
        type: "plain_text",
        text: "Send follow-up message via",
        emoji: false,
      },
    };
  },
  async createReportAttachment(eventData, reportType) {
    let reportAttachmentObj = {};
    const { id, eventname, members, superUsers, timeZone } = eventData;

    if (reportType === "checkin-report") {
      let checkInReportAttchmnt = parse(stringify(recurrEventDashboard_1));

      checkInReportAttchmnt.blocks[3].accessory.action_id = `viewRecurringFullReport_action:${id}`;

      let jsonBodyArr = [];
      let notCheckedInMembers = members.filter((m) => m.checkInAt == "");

      notCheckedInMembers.forEach((member) => {
        const { userid, checkInAt } = member;

        let localCheckInTime = "________";

        if (checkInAt) {
          localCheckInTime = moment.tz(checkInAt, timeZone).format("hh:mm A");
        }

        let jsonBody = {
          type: "section",
          fields: [
            {
              type: "mrkdwn",
              text: `${
                userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
              }`,
            },
            {
              type: "mrkdwn",
              text: "`" + `${localCheckInTime}` + "`",
            },
          ],
        };
        jsonBodyArr.push(jsonBody);
      });

      checkInReportAttchmnt.color = "#ff0000";
      checkInReportAttchmnt.blocks.splice(2, 0, ...jsonBodyArr);

      const checkInReportMsg = `Here is the list of all employees that have not checked in today for incident *${eventname}*:`;

      reportAttachmentObj = {
        reportAttachment: checkInReportAttchmnt,
        reportMsg: checkInReportMsg,
      };
    } else if (reportType === "checkout-report") {
      let checkOutReportAttchmnt = parse(stringify(recurrEventDashboard_1));
      checkOutReportAttchmnt.blocks[3].accessory.action_id = `viewRecurringFullReport_action:${id}`;

      let jsonBodyArr = [];
      let notCheckedOutMembers = members.filter((m) => m.checkOutAt === "");

      notCheckedOutMembers.forEach((member) => {
        const { userid, checkInAt } = member;

        let localCheckInTime = "________";

        if (checkInAt) {
          localCheckInTime = moment.tz(checkInAt, timeZone).format("hh:mm A");
        }

        let jsonBody = {
          type: "section",
          fields: [
            {
              type: "mrkdwn",
              text: `${
                userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
              }`,
            },
            {
              type: "mrkdwn",
              text: "`" + `${localCheckInTime}` + "`",
            },
          ],
        };
        jsonBodyArr.push(jsonBody);
      });

      checkOutReportAttchmnt.color = "#ff0000";
      checkOutReportAttchmnt.blocks.splice(2, 0, ...jsonBodyArr);

      const checkOutReportMsg = `Here is the list of all employees that have not checked out today for incident *${eventname}*:`;

      reportAttachmentObj = {
        reportAttachment: checkOutReportAttchmnt,
        reportMsg: checkOutReportMsg,
      };
    } else if (reportType === "full-report") {
      let fullReportAttchmnt = parse(stringify(recurrEventDashboard_2));

      eventData?.members?.forEach((member) => {
        const { userid, checkInAt, checkOutAt } = member;

        let localCheckInTime = "________";
        let localCheckOutTime = "________";

        if (checkInAt) {
          localCheckInTime = moment.tz(checkInAt, timeZone).format("hh:mm A");
        }

        if (checkOutAt) {
          localCheckOutTime = moment.tz(checkOutAt, timeZone).format("hh:mm A");
        }

        let jsonBody = {
          type: "section",
          fields: [
            {
              type: "mrkdwn",
              text: `${
                userid.indexOf("External") == -1 ? ` (<@${userid}>)` : ""
              }`,
            },
            {
              type: "mrkdwn",
              text: "`" + `${localCheckInTime} - ${localCheckOutTime}` + "`",
            },
          ],
        };
        fullReportAttchmnt.blocks.push(jsonBody);
      });

      const fullReportMsg = `Here is the list of all employees that have checked in and checked out today for incident *${eventname}*:`;

      reportAttachmentObj = {
        reportAttachment: fullReportAttchmnt,
        reportMsg: fullReportMsg,
      };
    }
    return Promise.resolve(reportAttachmentObj);
  },
  async sendRecurrEventMsg(subEventObj, runAt) {
    // TODO: Need to implement a full proof algo to ensure that all promise function were executed
    let successflag = false;

    try {
      const { id, eid, eventDataFileName, subEventType } = subEventObj;

      let eventData = await slackapi.getEventData(id);
      const { eventname, eventDesc, createdby, teamId, channelId } = eventData;

      let teamObj = null;
      var teamExists = this.teamDetails?.filter((details) => {
        return details.teamId == teamId;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else teamObj = await this.handleBotAccess(teamId, createdby, true);
      const { user_id, team_name, bot_access_token } =
        teamObj.details.companyDetails;
      if (subEventType == "recurringIncidentEvent") {
        let lincensedUsers = teamObj?.details?.teamMembers?.teamMembers || [];
        lincensedUsers = lincensedUsers.filter(
          (user) =>
            user.haS_LICENSE && user.haS_LICENSE.toLowerCase() === "true",
        );
        eventData.members = eventData?.members.filter((user) =>
          lincensedUsers.some((u) => u.userId === user.userid),
        );
        await Promise.all(
          eventData?.members?.map(async (user) => {
            try {
              const response = await teamObj?.details?.web.conversations.open({
                users: user.userid,
              });
              if (
                user.responseMetadata &&
                typeof user.responseMetadata != "string"
              )
                user.responseMetadata = JSON.stringify(user.responseMetadata);
              if (!user.responseMetadata || user.responseMetadata == [])
                user.responseMetadata = "";
              if (response) {
                const recurrResponse = {
                  runAt: runAt,
                  response: false,
                  responsevalue: false,
                  comment: "",
                  msgTimeStamp: "",
                  responseMetadata: "",
                };
                if (user.recurrResponse == null) {
                  user.recurrResponse = [recurrResponse];
                } else {
                  user.recurrResponse.push(recurrResponse);
                }

                let eventTime = runAt.replace(/:/g, "#");
                let msgAttachment = await this.getAreYouSafeMsgAttachment(
                  team_name,
                  eventname,
                  eid,
                  eventData.guidance,
                  createdby,
                  eventTime,
                  eventData,
                  "",
                  teamObj,
                );
                slackapi.saveAllTypeQuerylogs(
                  user.userid,
                  "SLACK",
                  "",
                  eventData.id,
                  "SENDING",
                  "Recurr",
                  "",
                  eventData.eventname,
                  "",
                  "",
                );
                await teamObj?.details?.web.chat.postMessage({
                  channel: response.channel.id,
                  text: "",
                  attachments: msgAttachment,
                });
                slackapi.saveAllTypeQuerylogs(
                  user.userid,
                  "SLACK",
                  "",
                  eventData.id,
                  "SEND_SUCCESS",
                  "Recurr",
                  "",
                  eventData.eventname,
                  "",
                  "",
                );
              }
            } catch (err) {
              errorNotifyMailServer.sendEmail(
                err,
                this.workspace_name,
                this.userId,
                "ERROR occured while sending recurring incident",
              );
              slackapi.saveAllTypeQuerylogs(
                user.userid,
                "SLACK",
                "",
                eventData.id,
                "SENDING_ERROR",
                "Recurr",
                "",
                eventData.eventname,
                "",
                "",
              );
            }
          }),
        ).then(() => {
          successflag = true;
        });
        await slackapi.insertMemberRecurResponse(
          eventData.id,
          eventData.members,
        );
        try {
          //If user has selected "Send safety check via SMS  then only we sent it"
          if (teamId == "T07DEEA1PEJ123") {
            this.handleUserWhatsappMsg(
              teamId,
              eventname,
              teamObj.details.companyDetails,
              eventData?.members,
              eventData.id,
            );
          }
        } catch (err) {
          console.log(err);
        }
        const preMsgAttchment = [
          {
            blocks: [
              {
                type: "section",
                text: {
                  type: "mrkdwn",
                  text: `Your safety check message for *${eventname}* has been sent to all the users`,
                },
              },
            ],
          },
        ];

        await this.postMsgToChannel(
          channelId,
          `Incident Message:\n`,
          preMsgAttchment,
          teamObj,
        );

        let dashboardMetadataNew = await this.viewOneTimeEventDashboard(
          eventData,
          channelId,
          bot_access_token,
          null,
          runAt,
          true,
          false,
          null,
          null,
          teamId,
          "viewIncDetails",
          teamObj,
        );

        if (dashboardMetadataNew != null && dashboardMetadataNew != undefined) {
          let dashboardMetadata =
            eventData.dashboardMetadata == null ||
            !Array.isArray(eventData.dashboardMetadata)
              ? []
              : eventData.dashboardMetadata;
          let dashboardMetadataObj = {
            runAt: runAt,
            msgTimeStamp: dashboardMetadataNew.ts,
          };
          dashboardMetadata.push(dashboardMetadataObj);
          // let updatedEventData = {
          //   ...eventData,
          //   dashboardMetadata,
          // };
          //await slackapi.addOrUpdtEventData(updatedEventData);
          await slackapi.updateRecurringDashboardMetadata(
            eventData.id,
            dashboardMetadata,
          );
        }
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
      this.logs(`Recurring Safety Check err :${err}`);
      //successflag = false;
    }
    return Promise.resolve(successflag);
  },
  async respondToRecurrEventMsg(
    userId,
    eventId,
    subEventId,
    subEventType,
    channelId,
  ) {
    try {
      let currentDateTime = new Date(Date.now()).toISOString();
      let text = "";
      let responseData = {};

      const subEventData = await slackapi.getSubEventData(subEventId);
      const eventData = await slackapi.getEventData(eventId);
      let memberData = eventData?.members?.find((m) => m.userid === userId);
      const { checkInAt, checkOutAt, timeZone } = memberData;
      const { runAt } = subEventData;

      let localTime = moment.tz(currentDateTime, timeZone).format("LT");

      if (subEventType === "checkin") {
        if (
          checkInAt &&
          new Date(checkInAt).getTime() < new Date(runAt).getTime()
        ) {
          let localCheckInTime = moment.tz(checkInAt, timeZone).format("LT");
          text = `Hi, <@${userId}> you have already checked-in for today at *${localCheckInTime}*`;
        } else {
          responseData = {
            checkInMsgDelivered: true,
            checkInAt: currentDateTime,
          };

          text = `Hi, <@${userId}> you have successfully checked-in at *${localTime}*`;

          await slackapi.updateMemberResponseInEvent(
            eventId,
            userId,
            responseData,
          );
        }
      } else {
        if (
          checkOutAt &&
          new Date(checkOutAt).getTime() < new Date(runAt).getTime()
        ) {
          let localCheckOutTime = moment.tz(checkOutAt, timeZone).format("LT");
          text = `Hi, <@${userId}> you have already checked-out for today at *${localCheckOutTime}*`;
        } else {
          responseData = {
            checkOutMsgDelivered: true,
            checkOutAt: currentDateTime,
          };

          text = `Hi, <@${userId}> you have successfully checked-out at *${localTime}*`;

          await slackapi.updateMemberResponseInEvent(
            eventId,
            userId,
            responseData,
          );
        }
      }

      await teamObj?.details?.web.chat.postMessage({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        text: text,
      });
    } catch (err) {
      errorNotifyMailServer.sendEmail(
        err,
        this.workspace_name,
        teamObj?.details?.userId,
      );
    }
  },
  async postInitalMsgToChannel(
    channelId,
    msgText = null,
    msgAttachment = null,
    teamObj = null,
  ) {
    console.log("INSIDE - postInitalMsgToChannel", { channelId });
    await this.writeFile("INSIDE - postInitalMsgToChannel", channelId);
    // console.log("Current Company Details", {
    //   teamDetails: teamObj?.details?.companyDetails,
    // });
    await this.writeFile(
      "Current Company Details",
      JSON.stringify(teamObj?.details?.companyDetails),
    );
    try {
      console.log("START - Calling  Slack postMessage API to send resposne", {
        bot_access_token: teamObj?.details?.companyDetails?.bot_access_token,
      });
      await this.writeFile(
        "START - Calling  Slack postMessage API to send resposne",
        teamObj?.details?.companyDetails?.bot_access_token,
      );

      const res = await teamObj?.details?.web.chat.postMessage({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        text: msgText,
        attachments: msgAttachment ? msgAttachment : [],
      });
      // console.log("DONE. Bot has sent the message. Here is the result -- ", {
      //   botResponse: res,
      // });
      await this.writeFile(
        "DONE. Bot has sent the message. Here is the result -- ",
        JSON.stringify(res),
      );
      return Promise.resolve(res);
    } catch (err) {
      console.log("FAILED TO send response to user. Here is the error -- ", {
        botResponse: err,
      });
      await this.writeFile(
        "FAILED TO send response to user. Here is the error -- ",
        JSON.stringify(err),
      );
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async postMsgToChannel(
    channelId,
    msgText = null,
    msgAttachment = null,
    teamObj = null,
  ) {
    try {
      const res = await teamObj?.details?.web.chat.postMessage({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        text: msgText,
        attachments: msgAttachment ? msgAttachment : [],
      });

      return Promise.resolve(res);
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async postBlockMsgToChannel(channelId, blocks, teamObj) {
    try {
      const res = await teamObj?.details?.web.chat.postMessage({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        blocks: blocks ? blocks : [],
      });

      return Promise.resolve(res);
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async updateBlockMsg(channelId, blocks, msgTimeStamp, teamObj) {
    try {
      const res = await teamObj?.details?.web.chat.update({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        ts: msgTimeStamp,
        blocks: blocks ? blocks : [],
      });
      return Promise.resolve(res);
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async updateTextMsg(channelId, text, msgTimeStamp, teamObj) {
    try {
      const res = await teamObj?.details?.web.chat.update({
        token: teamObj?.details?.companyDetails.bot_access_token,
        channel: channelId,
        ts: msgTimeStamp,
        text: text ? text : "",
      });
      return Promise.resolve(res);
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async postBlockMsgToChannel(channelId, blocks, teamObj) {
    try {
      const res = await teamObj?.details?.web.chat.postMessage({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        blocks: blocks ? blocks : [],
      });

      return Promise.resolve(res);
    } catch (err) {
      console.log(`ERROR: ${err}`);
    }
  },
  async updateBlockMsg(channelId, blocks, msgTimeStamp, teamObj) {
    try {
      const res = await teamObj?.details?.web.chat.update({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        ts: msgTimeStamp,
        blocks: blocks ? blocks : [],
      });
      return Promise.resolve(res);
    } catch (err) {
      console.log(`ERROR: ${err}`);
    }
  },
  async openUserConversations(userId, teamObj) {
    return await teamObj?.details?.web.conversations.open({
      users: userId,
    });
  },
  async postMsgToUserUsingHttp(
    userId,
    msgText,
    msgAttachment = null,
    teamObj = null,
  ) {
    try {
      const response = await this.openUserConversations(userId, teamObj);

      return axios.post(
        "https://slack.com/api/chat.postMessage",
        {
          channel: response.channel.id,
          text: msgText,
          attachments: msgAttachment ? msgAttachment : [],
        },
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${teamObj?.details?.companyDetails?.bot_access_token}`,
          },
        },
      );
    } catch (err) {
      console.log("userId :" + userId + err.toString());
      return err;
    }
  },
  async postMsgToUser(userId, msgText, msgAttachment = null, teamObj = null) {
    try {
      const response = await this.openUserConversations(userId, teamObj);

      return teamObj?.details?.web.chat
        .postMessage({
          token: teamObj?.details?.companyDetails?.bot_access_token,
          channel: response.channel.id,
          text: msgText,
          attachments: msgAttachment ? msgAttachment : [],
        })
        .then((response) => {
          //console.log({ response });
          return response;
        })
        .catch((err) => {
          console.log({ err });
          return err;
        });
      //return Promise.resolve(res);
    } catch (err) {
      console.log({ err });
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async handleUserSMS(teamId, incident, compData, workspaceAllUsers, eventId) {
    var usersObj = await slackapi.getTeamMembers(teamId);
    if (usersObj && usersObj.teamMembers.length > 0) {
      let users = usersObj.teamMembers;
      if (
        !compData.sendSMS &&
        compData.sendOgMsgVia.toLocaleLowerCase().indexOf("sms") == -1
      ) {
        users = users.filter((user) => user.userId.indexOf("External") != -1);
      } else {
        users = users.filter(
          (user) =>
            user.userId.indexOf("External") != -1 ||
            workspaceAllUsers.indexOf(user.userId) != -1,
        );
      }

      // Only users with a phone number are SMS candidates.
      let smsCandidates = users.filter((u) => u.userPhone && u.userPhone !== "");
      const usersMissingPhone = users.filter((u) => !u.userPhone || u.userPhone === "");
      usersMissingPhone.forEach((user) => {
        slackapi.saveAllTypeQuerylogs(
          user.userId,
          "SMS",
          "PHONE_NOT_FOUND",
          eventId,
          "PHONE_NOT_FOUND",
          "",
          "",
          "",
          "",
          "",
        );
      });

      // Trial quota enforcement: one API call per batch.
      let allowedCount = smsCandidates.length;
      const isTrialTeam = !compData?.subscriptionEndDate;
      const quotaTeamId = compData?.team_id || teamId;
      if (isTrialTeam && quotaTeamId && smsCandidates.length > 0) {
        try {
          const quota = await slackapi.consumeTrialSmsQuotaBatch(
            quotaTeamId,
            smsCandidates.length,
            eventId,
            "",
          );
          allowedCount = Math.max(0, Math.min(smsCandidates.length, quota?.allowedCount ?? 0));
          if (allowedCount < smsCandidates.length) {
            slackapi.saveAllTypeQuerylogs(
              "",
              "SMS",
              "",
              eventId,
              "TRIAL_SMS_LIMIT_REACHED",
              "",
              "",
              JSON.stringify({ requested: smsCandidates.length, allowed: allowedCount }),
              "",
              JSON.stringify({ teamId: quotaTeamId, quota }),
            );
          }
        } catch (quotaErr) {
          console.log("[SMS] Trial batch quota check failed:", quotaErr?.message || quotaErr);
          // Fail open: send as usual if quota service errors.
          allowedCount = smsCandidates.length;
        }
      }

      smsCandidates = smsCandidates.slice(0, allowedCount);
      smsCandidates.forEach((user) => {
        this.sendSMSToUser(
          user.userPhone,
          incident,
          compData,
          eventId,
          user.userId,
          { skipQuotaCheck: true },
        );
      });
    }
  },
   async handleUserVoiceCall(teamId, incident, compData, workspaceAllUsers, eventId,eventData) {
    console.log("Inside handleUserVoiceCall with compData: ", eventData);
    var usersObj = await slackapi.getTeamMembers(teamId);
    if (usersObj && usersObj.teamMembers.length > 0) {
      let users = usersObj.teamMembers;
      // if (
        
      //   compData.sendOgMsgVia.includes("Voicecall")
      // ) {
      //   users = users.filter((user) => user.userId.indexOf("External") != -1);
      // } else {
        users = users.filter(
          (user) =>
            user.userId.indexOf("External") != -1 ||
            workspaceAllUsers.indexOf(user.userId) != -1
        );
      //}
      users.forEach((user) => {
        if (user.userPhone && user.userPhone != "") {
          this.sendVoiceCallToUser(
            user.userPhone,
            incident,
            eventData.createdByName,
            eventId,
            user.userId,
            
          );
        } else {
          // slackapi.SaveSmsLog(
          //   user.userId,
          //   "PHONE_NUMBER_NOT_FOUND",
          //   "PHONE_NUMBER_NOT_FOUND",
          //   JSON.stringify(eventId),
          //   ""
          // );
          slackapi.saveAllTypeQuerylogs(
            user.userId,
            "VOICE_CALL",
            "PHONE_NOT_FOUND",
            eventId,
            "PHONE_NOT_FOUND",
            "",
            "",
            "",
            "",
            ""
          );
        }
      });
    }
  },
   async handleUserVoiceCall(teamId, incident, compData, workspaceAllUsers, eventId,eventData) {
    console.log("Inside handleUserVoiceCall with compData: ", eventData);
    var usersObj = await slackapi.getTeamMembers(teamId);
    if (usersObj && usersObj.teamMembers.length > 0) {
      let users = usersObj.teamMembers;
      // if (
        
      //   compData.sendOgMsgVia.includes("Voicecall")
      // ) {
      //   users = users.filter((user) => user.userId.indexOf("External") != -1);
      // } else {
        users = users.filter(
          (user) =>
            user.userId.indexOf("External") != -1 ||
            workspaceAllUsers.indexOf(user.userId) != -1
        );
      //}
      users.forEach((user) => {
        if (user.userPhone && user.userPhone != "") {
          this.sendVoiceCallToUser(
            user.userPhone,
            incident,
            eventData.createdByName,
            eventId,
            user.userId,
            
          );
        } else {
          // slackapi.SaveSmsLog(
          //   user.userId,
          //   "PHONE_NUMBER_NOT_FOUND",
          //   "PHONE_NUMBER_NOT_FOUND",
          //   JSON.stringify(eventId),
          //   ""
          // );
          slackapi.saveAllTypeQuerylogs(
            user.userId,
            "VOICE_CALL",
            "PHONE_NOT_FOUND",
            eventId,
            "PHONE_NOT_FOUND",
            "",
            "",
            "",
            "",
            ""
          );
        }
      });
    }
  },
  async handleUserWhatsappMsg(
    teamId,
    incident,
    compData,
    workspaceAllUsers,
    eventId,
  ) {
    var usersObj = await slackapi.getTeamMembers(teamId);
    if (usersObj && usersObj.teamMembers.length > 0) {
      let users = usersObj.teamMembers;

      users = users.filter(
        (user) => workspaceAllUsers.indexOf(user.userId) != -1,
      );
      users.forEach((user) => {
        if (user.userPhone && user.userPhone != "") {
          slackapi.saveAllTypeQuerylogs(
            user.userId,
            "WHATSAPP",
            user.userPhone.slice(-4).padStart(user.userPhone.length, "x"),
            eventId,
            "SENT_TO_WHATSAPP",
            "",
            "",
            incident,
            "",
            "",
          );
          this.sendSafetyCheckViaWhatsApp(
            user.userPhone,
            incident,
            compData,
            eventId,
            user.userId,
          ).then(() => {
            slackapi.saveAllTypeQuerylogs(
              user.userId,
              "WHATSAPP",
              user.userPhone.slice(-4).padStart(user.userPhone.length, "x"),
              eventId,
              "SEND_SUCCESS",
              "",
              "",
              incident,
              "",
              "",
            );
          });
        } else {
          slackapi.saveAllTypeQuerylogs(
            user.userId,
            "WHATSAPP",
            "",
            eventId,
            "PHONE_NUM_NOT_FOUND",
            "",
            "",
            incident,
            "",
            "",
          );
        }
      });
    }
  },

async sendSMSToUser(phone, incident, compData, eventId, userid = "", options = {}) {
    let smsSentResult = { success: false };
    const safeIncident = sanitizeSmsText(incident);
    const safeTeamName = sanitizeSmsText(compData.team_name);
    const maskedPhone = phone.slice(-4).padStart(phone.length, "x");
    let body = "";

    if (phone.toString().indexOf("+1") == 0) {
      body =
        "Safety check from " +
        safeTeamName +
        " - " +
        safeIncident +
        " \nWe're checking to see if you are safe. Type 'Yes' if you are safe, or 'No' if you are not.";
      slackapi.SaveSmsLog(
        userid,
        "SENT_TO_TWILIO",
        JSON.stringify(body),
        JSON.stringify(eventId),
        phone,
      );
      slackapi.saveAllTypeQuerylogs(
        userid,
        "SMS",
        maskedPhone,
        eventId,
        "SENT_TO_TWILIO",
        "",
        "",
        JSON.stringify(body),
        "",
        "",
      );
      console.log("[SMS] Sending to Twilio", {
        userId: userid,
        eventId,
        phone: maskedPhone,
        body,
        charCount: body.length,
      });
      await tClient.messages
        .create({
          body: body,
          from: "+18023277232",
          to: phone,
          statusCallback: `${process.env.BOT_END_POINT}/twilio-status?eventId=${eventId}&userId=${userid}`,
        })
        .then((message) => {
          const numSegments =
            message?.numSegments ?? message?.num_segments ?? null;
          console.log("[SMS] Twilio accepted", {
            userId: userid,
            eventId,
            messageSid: message?.sid,
            numSegments,
          });
          smsSentResult = { success: true };
          var a = JSON.stringify(body);
          slackapi.SaveSmsLog(
            userid,
            "SEND_SUCCESS",
            a,
            JSON.stringify(eventId),
            phone,
          );
          slackapi.saveAllTypeQuerylogs(
            userid,
            "SMS",
            maskedPhone,
            eventId,
            "SEND_SUCCESS",
            "",
            "",
            a,
            "",
            JSON.stringify({ numSegments, messageSid: message?.sid }),
          );
        })
        .catch((ex) => {
          console.log(ex);
          slackapi.SaveSmsLog(
            userid,
            "SEND_FAILED",
            JSON.stringify(eventId),
            JSON.stringify(ex),
            phone,
          );
          slackapi.saveAllTypeQuerylogs(
            userid,
            "SMS",
            maskedPhone,
            eventId,
            "SEND_FAILED",
            "",
            "",
            "",
            "",
            JSON.stringify(ex),
          );
        });
    } else {
      if (compData.useSingleSmsLinkInSms) {
        console.log("Using single link for SMS response as per team settings");
        body = `Safety check from ${safeTeamName} - ${safeIncident} \n
We're checking to see if you are safe.
Respond here: https://smsconfirmation.areyousafe.in/SafetyStatus.html?userId=${encodeURIComponent(userid)}&eventId=${encodeURIComponent(eventId)}&appName=${encodeURIComponent(process.env.APP_NAME ?? "Prod")}`;
      } else {
        let safeUrl =
          process.env.BOT_END_POINT +
          "/posresp?userId=" +
          encodeURIComponent(userid) +
          "&eventId=" +
          encodeURIComponent(eventId);
        let notSafeUrl =
          process.env.BOT_END_POINT +
          "/negresp?userId=" +
          encodeURIComponent(userid) +
          "&eventId=" +
          encodeURIComponent(eventId);

        body =
          "Safety check from " +
          safeTeamName +
          " - " +
          safeIncident +
          " \nWe're checking to see if you are safe. \nClick " +
          safeUrl +
          " if you are safe, " +
          "or " +
          notSafeUrl +
          " if you need help.";
      }
      slackapi.SaveSmsLog(
        userid,
        "SENT_TO_TWILIO",
        JSON.stringify(body),
        JSON.stringify(eventId),
        phone,
      );
      slackapi.saveAllTypeQuerylogs(
        userid,
        "SMS",
        maskedPhone,
        eventId,
        "SENT_TO_TWILIO",
        "",
        "",
        JSON.stringify(body),
        "",
        "",
      );
      console.log("[SMS] Sending to Twilio", {
        userId: userid,
        eventId,
        phone: maskedPhone,
        body,
        charCount: body.length,
      });
      await tClient.messages
        .create({
          body: body,
          from: "+18023277232",
          shortenUrls: true,
          messagingServiceSid: "MGdf47b6f3eb771ed026921c6e71017771",
          to: phone,
          statusCallback: `${process.env.BOT_END_POINT}/twilio-status?eventId=${eventId}&userId=${userid}`,
        })
        .then((message) => {
          const numSegments =
            message?.numSegments ?? message?.num_segments ?? null;
          console.log("[SMS] Twilio accepted", {
            userId: userid,
            eventId,
            messageSid: message?.sid,
            numSegments,
          });
          var a = JSON.stringify(body);
          smsSentResult = { success: true };
          slackapi.SaveSmsLog(
            userid,
            "SEND_SUCCESS",
            a,
            JSON.stringify(eventId),
            phone,
          );
          slackapi.saveAllTypeQuerylogs(
            userid,
            "SMS",
            maskedPhone,
            eventId,
            "SEND_SUCCESS",
            "",
            "",
            a,
            "",
            JSON.stringify({ numSegments, messageSid: message?.sid }),
          );
        })
        .catch((ex) => {
          console.log(ex);
          slackapi.SaveSmsLog(
            userid,
            "SEND_FAILED",
            JSON.stringify(eventId),
            JSON.stringify(ex),
            phone,
          );
          slackapi.saveAllTypeQuerylogs(
            userid,
            "SMS",
            maskedPhone,
            eventId,
            "SEND_FAILED",
            "",
            "",
            "",
            "",
            JSON.stringify(ex),
          );
        });
    }
    return smsSentResult;
  },
  async sendVoiceCallToUser(phone, incident, createdByUsername, eventId, userid = "",isfrom="onetime") {
    let smsSentResult = { success: false };
     let body="";
    
       const voiceInitiatePayload = {
      eventId: eventId,
      userId: userid,
      to: phone,
      from: "+18023277232",
    };
      slackapi.SaveSmsLog(
        userid,
        "VOICE_CALL_SENT_TO_TWILIO",
        "Voice call initiated",
        JSON.stringify(voiceInitiatePayload),
        phone
      );
      slackapi.saveAllTypeQuerylogs(
        userid,
        "VOICE_CALL",
        phone.slice(-4).padStart(phone.length, "x"),
        eventId,
        "VOICE_CALL_SENT_TO_TWILIO",
        isfrom,
        "",
        JSON.stringify(voiceInitiatePayload),
        "",
        ""
      );
      try{
     const call = await tClient.calls.create({
        twiml: `
<Response>
  <Gather numDigits="1" timeout="8" action="https://safetycheckreceiverapi.azurewebsites.net/voicecall?incidentId=${eventId}&amp;userId=${encodeURIComponent(
    userid,
  )}" method="POST">
    <Say voice="alice">
      Hello, this is a safety check from ${createdByUsername}.
      We think you may be affected by "${incident}".
      Press 1 if you are safe. Press 2 if you need help.
    </Say>
  </Gather>
  <Say>No input received. Goodbye.</Say>
</Response>
`,
        to: phone,
        from: "+18023277232",
        statusCallback: `https://safetycheckreceiverapi.azurewebsites.net/callstatus?incidentId=${eventId}&amp;userId=${encodeURIComponent(
          userid,
        )}`,
        statusCallbackMethod: "POST",
        statusCallbackEvent: ["initiated", "ringing", "answered", "completed"],
      });

      const voiceCreatedPayload = {
        ...voiceInitiatePayload,
        callSid: call.sid,
      };
      
      slackapi.SaveSmsLog(
            userid,
            "CALL_CREATED_SUCCESS",
            "Voice call initiated",
            JSON.stringify(voiceCreatedPayload),
            phone
          );
          slackapi.saveAllTypeQuerylogs(
            userid,
            "VOICE_CALL",
            phone.slice(-4).padStart(phone.length, "x"),
            eventId,
            "CALL_CREATED_SUCCESS",
            isfrom,
            "",
            JSON.stringify(voiceCreatedPayload),
            "",
            ""
          );
          let smsSentResult = { success: true };
      } catch (ex) {
        console.log(ex);  
         smsSentResult = { success: false };
const voiceErrorPayload = {
        ...voiceInitiatePayload,
        error: err && err.message ? err.message : String(err),
      };

slackapi.SaveSmsLog(
            userid,
            "CALL_FAILED",
        "Voice call failed",
            JSON.stringify(voiceCreatedPayload),
            phone
          );
          slackapi.saveAllTypeQuerylogs(
            userid,
            "VOICE_CALL",
            phone.slice(-4).padStart(phone.length, "x"),
            eventId,
            "CALL_FAILED",
            isfrom,
            "",
            JSON.stringify(voiceCreatedPayload),
            "",
            ""
          );
        }
      
    return smsSentResult;
  },
  
  async sendSafetyCheckViaWhatsApp(
    phone,
    incident,
    compData,
    eventId,
    userid = "",
  ) {
    try {
      if (phone != null && phone != "" && phone != "null") {
        const token = process.env.WHATSAPP_TOKEN; // Your WhatsApp Business API token
        const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID; // Your WhatsApp Business API phone number ID
        const to = phone; // e.g. +919876543210

        const payload = {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: to,
          type: "template",
          template: {
            name: "safety_check",
            language: {
              code: "en",
            },
            components: [
              {
                type: "body",
                parameters: [
                  {
                    parameter_name: "incidentcreator",
                    type: "text",
                    text: compData.team_name, // {{1}} - Company Name
                  },
                  {
                    parameter_name: "incidenttitle",
                    type: "text",
                    text: incident, // {{2}} - Incident Title
                  },
                ],
              },
              {
                type: "button",
                sub_type: "quick_reply",
                index: "0",
                parameters: [
                  {
                    type: "payload",
                    payload: `YES_${userid}_${eventId}_${
                      process.env.APP_NAME ?? "Prod"
                    }_slack`,
                  },
                ],
              },
              {
                type: "button",
                sub_type: "quick_reply",
                index: "1",
                parameters: [
                  {
                    type: "payload",
                    payload: `NO_${userid}_${eventId}_${
                      process.env.APP_NAME ?? "Prod"
                    }_slack`,
                  },
                ],
              },
            ],
          },
        };
        axios
          .post(
            `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
            payload,
            {
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
            },
          )
          .then((response) => {
            console.log("Template message sent:", response.data);
          })
          .catch((error) => {
            console.error(
              "Error sending template message:",
              error.response?.data || error.message,
            );
          });
      }
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, compData.team_name, userid);
    }
  },
  async authorizeBot(botToken, teamId) {
    try {
      const app = new WebClient(botToken, slackClientOptions);
      const response = await app.auth.test({
        token: botToken,
      });
      if (teamId === response.team_id) {
        return true;
      } else return false;
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async handleBotAccess(
    teamId,
    userID,
    reloadContent = false,
    reloadTemplate = false,
    reloadIncident = false,
  ) {
    this.writeFile("Getting details of Team", teamId);
    this.userId = userID;
    try {
      var teamObj = {
        teamId: teamId,
        details: {
          web: new WebClient(process.env.SLACK_BOT_TOKEN, slackClientOptions),
          teamMembers: [],
          templates: [],
          incidents: [],
          companyDetails: {},
          messagesData: {},
          userId: userID,
          safetyCheckButtonText: {
            SafeBtnTxt: "",
            AssistanceBtnText: "",
            NearbyBtnText: "",
          },
        },
      };
      var teamExists = this.teamDetails?.filter((details) => {
        return details.teamId == teamId;
      });
      let company = teamObj?.details?.companyDetails;
      let messages = teamObj?.details?.messagesData;
      if (teamExists?.length > 0) {
        teamObj = teamExists[0];
        if (reloadContent) {
          company = await slackapi.getCompaniesData(teamId, userID);
          messages = await slackapi.getMessagesForTeam(teamId);
        } else {
          company = teamObj?.details?.companyDetails;
          messages = teamObj?.details?.messagesData;
        }
        this.writeFile("Company", JSON.stringify(company));
        teamObj.details.messagesData = messages;
        company = {
          ...company,
          superUsers: company.superUsers ? company.superUsers : "",
          sendInSlack: company.sendInSlack,
          sendSMS: company.sendSMS,
          ExpiryDate: company.INSTALLATION_DATE,
        };
        teamObj.details.safetyCheckButtonText.SafeBtnTxt =
          company.safe_btn_text;
        teamObj.details.safetyCheckButtonText.AssistanceBtnText =
          company.assistance_btn_txt;
        teamObj.details.companyDetails = company;
        if (teamObj.details.teamMembers?.length == 0 || reloadContent)
          teamObj.details.teamMembers = await slackapi.getTeamMembers(teamId);
        if (
          // The list always contains "None", so <= 1 means "not loaded" (== 0 never matched).
          (teamObj.details.templates?.length ?? 0) <= 1 ||
          (reloadContent && reloadTemplate)
        ) {
          const freshTemplates = await slackapi.getTemplates(teamId, {
            nullOnError: true,
          });
          // A failed load must not wipe a list that is already loaded.
          if (freshTemplates) teamObj.details.templates = freshTemplates;
          else if (!teamObj.details.templates?.length)
            teamObj.details.templates = [
              { text: { type: "plain_text", text: "None", emoji: true }, value: "none" },
            ];
        }
        if (
          teamObj.details.companyDetails.enableWorkdayIntegration &&
          reloadContent
        ) {
          teamObj.details.countryCity = await slackapi.getCountryCity(teamId);
        }
        if (
          teamObj.details.incidents?.length == 0 ||
          (reloadContent && reloadIncident)
        )
          teamObj.details.incidents = await slackapi.getDeleteEventData(teamId);
        teamObj.details.web = new WebClient(
          company.bot_access_token,
          slackClientOptions,
        );
      } else {
        company = await slackapi.getCompaniesData(teamId, userID);
        this.writeFile("Company", JSON.stringify(company));
        messages = await slackapi.getMessagesForTeam(teamId);
        company = {
          ...company,
          superUsers: company.superUsers ? company.superUsers : "",
        };
        teamObj.details.safetyCheckButtonText.SafeBtnTxt =
          company.safe_btn_text;
        teamObj.details.safetyCheckButtonText.AssistanceBtnText =
          company.assistance_btn_txt;
        teamObj.details.companyDetails = company;
        teamObj.details.teamMembers = await slackapi.getTeamMembers(teamId);
        teamObj.details.templates = await slackapi.getTemplates(teamId);
        teamObj.details.incidents = await slackapi.getDeleteEventData(teamId);
        teamObj.details.web = new WebClient(
          company.bot_access_token,
          slackClientOptions,
        );
        teamObj.details.messagesData = messages;
        this.teamDetails.push(teamObj);
      }

      this.workspace_name = company.team_name;
      //console.log("handleBotAccess", { teamObj });
      return teamObj;
      // NOTE: commented the code for authorization, as apart from admin other users can also create event
      // let isBotAuthorised = await this.authorizeBot(
      //   company.bot_access_token,
      //   company.team_id
      // );
    } catch (err) {
      errorNotifyMailServer.sendEmail(err, this.workspace_name, this.userId);
    }
  },
  async displayRecurringIncidentView(
    payload,
    response,
    channelId,
    isTemplate,
    eventData = null,
    isTemplateChange = false,
    teamObj = null,
  ) {
    await this.sendRecurrEventForm(
      null,
      payload.user.id,
      null,
      channelId,
      true,
      payload.view.id,
      false,
      eventData,
      isTemplate,
      isTemplateChange,
      payload,
      teamObj,
    );
    return Promise.resolve("successfull");
  },
  displayOneTimeIncidentView(
    payload,
    response,
    channelId,
    isTemplate,
    eventData = null,
    isTemplateChange = false,
    teamObj,
    isCountryChange = false,
    incidentType = null,
  ) {
    const {
      user: { id: userId },
    } = payload;
    this.sendOneTimeEventForm(
      null,
      channelId,
      userId,
      true,
      payload.view.id,
      false,
      eventData,
      isTemplate,
      isTemplateChange,
      payload,
      teamObj,
      isCountryChange,
      incidentType,
    );
    return Promise.resolve("successfull");
  },
  async editIncident(
    eventId,
    userId,
    channelId,
    triggerId,
    teamId,
    payload,
    teamObj,
    viewId,
  ) {
    let eventData = await slackapi.getEventData(eventId);
    if (eventData != null) {
      if (eventData.eventType == "onetime") {
        this.sendOneTimeEventForm(
          triggerId,
          channelId,
          eventData.createdby,
          false,
          viewId,
          true,
          eventData,
          false,
          false,
          payload,
          teamObj,
        );
      } else if (eventData.eventType == "recurring") {
        this.sendRecurrEventForm(
          triggerId,
          userId,
          teamId,
          channelId,
          false,
          viewId,
          true,
          eventData,
          false,
          false,
          payload,
          teamObj,
        );
      }
    }
  },
  async copyIncident(
    eventId,
    userId,
    channelId,
    triggerId,
    teamId,
    payload,
    teamObj,
    viewId,
  ) {
    let eventData = await slackapi.getEventData(eventId);
    if (eventData != null) {
      // Get incident type from eventData (1 = Safety Check, 2 = Safety Alert)
      let incidentType = eventData?.incidentType;
      if (incidentType === undefined || incidentType === null) {
        incidentType = 1; // default
      } else {
        incidentType = parseInt(incidentType) || 1;
      }

      if (eventData.eventType == "onetime") {
        this.sendOneTimeEventForm(
          triggerId,
          channelId,
          eventData.createdby,
          false,
          viewId,
          true,
          eventData,
          false,
          false,
          payload,
          teamObj,
          false,
          incidentType,
        );
      } else if (eventData.eventType == "recurring") {
        this.sendRecurrEventForm(
          triggerId,
          userId,
          teamId,
          channelId,
          false,
          viewId,
          true,
          eventData,
          false,
          false,
          payload,
          teamObj,
        );
      }
    }
  },
  async closeOrOpenIncident(
    payload,
    eventId,
    channelId,
    isIncidentClosed,
    eventname,
    teamObj,
  ) {
    try {
      let timeZone = "";
      let incidentType = 1; // default
      let eventData = null;
      if (eventname == "") {
        eventData = await slackapi.getEventData(eventId);
        eventname = eventData.eventname;
        timeZone = eventData.timeZone;
        if (
          eventData?.incidentType !== undefined &&
          eventData?.incidentType !== null
        ) {
          incidentType = parseInt(eventData.incidentType) || 1;
        }
      } else {
        // Still get eventData to retrieve incidentType
        try {
          eventData = await slackapi.getEventData(eventId);
          if (
            eventData?.incidentType !== undefined &&
            eventData?.incidentType !== null
          ) {
            incidentType = parseInt(eventData.incidentType) || 1;
          }
          if (!timeZone && eventData.timeZone) {
            timeZone = eventData.timeZone;
          }
        } catch (e) {
          console.log("Error getting eventData for incidentType:", e);
        }
      }
      slackapi
        .updateIncidentStatus(eventId, isIncidentClosed,payload.user.id)
        .then(async () => {})
        .catch((err) => {
          errorNotifyMailServer.sendEmail(
            err,
            this.workspace_name,
            this.userId,
          );
          const incStatus = isIncidentClosed ? "closing" : "reopening";
          this.postMsgToChannel(
            channelId,
            `:no_entry_sign: Error occurred while ${incStatus} Incident *'${eventname}'*.`,
            null,
            teamObj,
          );
        });
      var dsBlocks = payload.message.blocks;
      const blockActionBtnIndex = dsBlocks.findIndex(
        (b) => b.block_id == `action_block_${eventId}`,
      );

      dsBlocks[blockActionBtnIndex] = this.getDashboardActionBtnJson(
        eventId,
        isIncidentClosed,
        eventname,
        false,
        timeZone,
        incidentType,
      );

      const blockEventSectionIndex = dsBlocks.findIndex(
        (b) => b.block_id == `event_section_${eventId}`,
      );
      const blockEventSection = dsBlocks[blockEventSectionIndex];
      if (isIncidentClosed) {
        blockEventSection.elements[0].text =
          blockEventSection.elements[0].text.replace("In progress", "Closed");
      } else {
        blockEventSection.elements[0].text =
          blockEventSection.elements[0].text.replace("Closed", "In progress");
      }

      const blockPreviousNextBtn = dsBlocks.find(
        (b) => b.block_id == `block_previous_next`,
      );
      if (blockPreviousNextBtn != null) {
        blockPreviousNextBtn.elements[0].text.text =
          blockPreviousNextBtn.elements[0].text.text
            .replace(/&gt;/g, ">")
            .replace(/&lt;/g, "<");
        if (blockPreviousNextBtn.elements[1] != null) {
          //When Previous and Next buttons are showing on dashboard
          blockPreviousNextBtn.elements[1].text.text =
            blockPreviousNextBtn.elements[1].text.text.replace(/&gt;/g, ">");
        }
      }

      await this.updateBlockMsg(
        channelId,
        dsBlocks,
        payload.message.ts,
        teamObj,
      );
      return Promise.resolve();
    } catch (err) {
      errorNotifyMailServer.sendEmail(
        err,
        this.workspace_name,
        this.userId,
        "test message",
      );
    }
  },
  async confirmAnnouncementFromWebUI(
    eventId,
    userId,
    teamId,
    channelId = null,
    actionValue = "sendToAdmin",
    isRecurrEvent = false,
  ) {
    try {
      // Construct teamObj using handleBotAccess
      const teamObj = await this.handleBotAccess(
        teamId,
        userId,
        true,
        false,
        false,
      );

      if (!teamObj) {
        throw new Error(`Failed to get team details for teamId: ${teamId}`);
      }

      // If channelId is not provided, create a DM channel with the user
      let finalChannelId = channelId;
      if (!finalChannelId) {
        try {
          const response = await teamObj?.details?.web.conversations.open({
            users: userId,
          });
          if (response && response.channel && response.channel.id) {
            finalChannelId = response.channel.id;
          } else {
            throw new Error("Failed to create DM channel with user");
          }
        } catch (err) {
          console.error("Error creating DM channel:", err);
          throw new Error(
            `Failed to create DM channel with user ${userId}: ${err.message}`,
          );
        }
      }

      // Create minimal payload object for sendApprovalRequest function
      // It needs payload.user.id at minimum
      const payload = {
        user: {
          id: userId,
        },
      };

      // Call the existing confirmAnnouncement function
      // viewId is null since web UI doesn't have Slack modal views
      await this.confirmAnnouncement(
        eventId,
        userId,
        actionValue,
        finalChannelId,
        teamId,
        isRecurrEvent,
        payload,
        teamObj,
        null, // viewId is null for web UI
      );

      return { success: true, message: "Announcement confirmed successfully" };
    } catch (err) {
      console.error("Error in confirmAnnouncementFromWebUI:", err);
      errorNotifyMailServer.sendEmail(
        err,
        this.workspace_name || "Unknown",
        userId || "Unknown",
        "Error in confirmAnnouncementFromWebUI",
      );
      throw err;
    }
  },
  async resendIncidentFromWebUI(eventId, userId, teamId, channelId = null) {
    try {
      // Construct teamObj to get channelId if not provided
      const teamObj = await this.handleBotAccess(
        teamId,
        userId,
        true,
        false,
        false,
      );

      if (!teamObj) {
        throw new Error(`Failed to get team details for teamId: ${teamId}`);
      }

      // If channelId is not provided, create a DM channel with the user
      let finalChannelId = channelId;
      if (!finalChannelId) {
        try {
          const response = await teamObj?.details?.web.conversations.open({
            users: userId,
          });
          if (response && response.channel && response.channel.id) {
            finalChannelId = response.channel.id;
          } else {
            throw new Error("Failed to create DM channel with user");
          }
        } catch (err) {
          console.error("Error creating DM channel:", err);
          throw new Error(
            `Failed to create DM channel with user ${userId}: ${err.message}`,
          );
        }
      }

      // Construct payload object for handleResendIncident function
      const payload = {
        channel: { id: finalChannelId },
        user: { id: userId },
        team: { id: teamId },
        actions: [
          {
            action_id: `ResendIncident:${eventId}`,
          },
        ],
      };

      // Dummy respond function (not used in handleResendIncident)
      const resend = () => {};

      // Call the existing handleResendIncident function
      await this.handleResendIncident(payload, resend);

      return {
        success: true,
        message: "Incident resent successfully",
      };
    } catch (err) {
      console.error("Error in resendIncidentFromWebUI:", err);
      errorNotifyMailServer.sendEmail(
        err,
        this.workspace_name || "Unknown",
        userId || "Unknown",
        "Error in resendIncidentFromWebUI",
      );
      throw err;
    }
  },
  async handleResendIncident(payload, resend) {
    const {
      channel: { id: channelId },
      user: { id: userId },
      team: { id: teamId },
    } = payload;
    let teamObj = null;
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == teamId;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    else teamObj = await bot.handleBotAccess(teamId, userId);
    const reg = /ResendIncident:(\S+)/;
    const eventId = payload.actions[0].action_id.match(reg)[1];
    var data = await slackapi.getDataForReminders(teamId, true);
    var memberResponses = data.Table1;
    let eventData = await slackapi.getEventData(eventId);
    let incResponses = memberResponses.filter(
      (mr) => mr.INC_ID == eventData.incId && !mr.RESPONSE,
    );
    if (incResponses.length > 0) {
      const msgAttachment = await bot.getAreYouSafeMsgAttachment(
        teamObj.details.companyDetails.team_name,
        eventData.eventname,
        eventId,
        eventData.guidance,
        eventData.createdby,
        null,
        eventData,
        "",
        teamObj,
      );
      incResponses.map((ir) => {
        try {
          if (ir.USR_ID.indexOf("External") == -1) {
            slackapi.saveAllTypeQuerylogs(
              ir.USR_ID,
              "SLACK",
              "",
              eventId,
              "SENDING",
              "Manual_Resend",
              "",
              eventData.eventname,
              "",
              "",
            );
            bot.postMsgToUser(ir.USR_ID, "", msgAttachment, teamObj);
            slackapi.saveAllTypeQuerylogs(
              ir.USR_ID,
              "SLACK",
              "",
              eventId,
              "SEND_SUCCESS",
              "Manual_Resend",
              "",
              eventData.eventname,
              "",
              "",
            );
          } else if (ir.USR_PHONE && ir.USR_PHONE != "") {
            // This resend path is already batch-gated earlier in `SafetyBot/interactions.js`.
            // Keep SMS send here quota-free to avoid per-user API calls.
            bot.sendSMSToUser(
              ir.USR_PHONE,
              eventData.eventname,
              teamObj.details.companyDetails,
              eventId,
              userId,
              { skipQuotaCheck: true },
            );
          }
        } catch (err) {
          console.log({ err });
          errorNotifyMailServer.sendEmail(
            err,
            teamObj.details.companyDetails.team_name,
            teamObj.details.userId,
          );
        }
      });
      const postMsgAttchment = [
        {
          blocks: [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: `Thanks! Your safety check message has been sent to *${incResponses.length} users.*`,
              },
            },
          ],
        },
      ];
      const preMsgResponse = await teamObj?.details?.web.chat.postMessage({
        token: teamObj?.details?.companyDetails?.bot_access_token,
        channel: channelId,
        text: "",
        attachments: postMsgAttchment,
      });
    }
    return {
      success: true,
      message: "handleResendIncident confirmed successfully",
    };
  },
};

module.exports = bot;
