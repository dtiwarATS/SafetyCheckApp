require("dotenv").config();
const express = require("express");
const Bree = require("bree");
const Graceful = require("@ladjs/graceful");
const normalizePort = require("normalize-port");
const request = require("request");
const { WebClient } = require("@slack/client");
const { setTimeout } = require("timers");
const events = require("./events");
const axios = require("axios");
const interactions = require("./interactions");
const bot = require("./lib/bot");
const slackapi = require("./lib/api");
const slackClientOptions = {};
slackClientOptions.slackAPIUrl = `https://slack.com/api/`;
const cors = require("cors");

const MailServer = require("./lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", true);

const app = express();
app.use(
  cors({
    origin: [
      "https://smsconfirmation.areyousafe.in",
      "https://testsafetycheckportal.azurewebsites.net",
    ],
  }),
);
//======================= BREE JS START ======================
//running the job every 5 minutes
function initJob() {
  const bree = new Bree({
    jobs: [
      "startup",
      {
        name: "recurr-job",
        cron: "*/1 * * * *",
      },
      {
        name: "follow-up-job",
        cron: "*/2 * * * *",
      },
      {
        name: "update_Users",
        cron: "0 16 * * 1-5",
      },
      // {
      //   name: "workDayIntegration",
      //   cron: "0 17 * * 1-5",
      // },
      {
        name: "Channel-users",
        cron: "0 0 * * *",
      },
      {
        name: "subscription-expiry-notifications",
        cron: "0 0 * * *",
      },
      {
        name: "trial-expiry-notifications",
        cron: "0 0 * * *",
      },
      {
        name: "delete-trial-team",
        cron: "0 12 * * *",
      },
    ],
  });

  const graceful = new Graceful({ brees: [bree] });
  graceful.listen();

  bree.start();
}
initJob();
//======================= BREE JS END ========================

events.listenForEvents(app);
interactions.listenForInteractions(app);
// commands.listenForCommands(app);

const port = normalizePort(process.env.PORT || "3000");

const introduceToAdmin = function (
  user_id,
  access_token,
  team_name,
  Teammember = 0,
  Expiredate = "",
) {
  bot.workspace_name = team_name;
  bot.introduceToAdmin(
    user_id,
    new WebClient(access_token, slackClientOptions),
    access_token,
    Teammember,
    Expiredate,
  );
  // bot.getUserPresence(access_token);
};

//syncUserInfoJSONFile();

app.get("/slack/authorize", (req, res) => {
  var options = {
    uri:
      "https://slack.com/api/oauth.v2.access?code=" +
      req.query.code +
      "&client_id=" +
      process.env.SLACK_CLIENT_ID +
      "&client_secret=" +
      process.env.SLACK_CLIENT_SECRET,
    method: "GET",
  };

  request(options, async (error, response, body) => {
    var JSONresponse = JSON.parse(body);
    if (!JSONresponse.ok) {
      console.log(JSONresponse);
      res
        .send("Error encountered: \n" + JSON.stringify(JSONresponse))
        .status(200)
        .end();
    } else {
      try {
        JSONresponse.team.name = JSONresponse.team.name.replace(
          /(?:\.(?![^.]+$)|[^\w.])+/g,
          "_",
        );
      } catch (err) {
        errorNotifyMailServer.sendEmail(
          err,
          "",
          "",
          `Error encountered while creating workspace file`,
        );
      }

      var userlist = await bot.getUserProfile(JSONresponse);
      if (userlist && userlist.length > 0) {
        var data = await bot.handleBotAccess(
          JSONresponse.team.id,
          JSONresponse.authed_user.id,
          true,
        );
        console.log({ data: data });
        let ExpireDate =
          data?.details?.companyDetails.installationDate.split(" ");
        setTimeout(async () => {
          var data = await bot
            .handleBotAccess(
              JSONresponse.team.id,
              JSONresponse.authed_user.id,
              true,
            )
            .then(() => {
              this.teamDetails = this.teamDetails?.filter((details) => {
                return details.teamId != JSONresponse.team.id;
              });
            });
          introduceToAdmin(
            JSONresponse.authed_user.id,
            JSONresponse.access_token,
            JSONresponse.team.name,
            userlist.length,
            ExpireDate[0],
          );
        }, 2000);
      }

      const appId = JSONresponse.app_id;
      const teamId = JSONresponse.team.id;

      res.cookie("app", appId, { maxAge: 60000 });
      res.cookie("team", teamId, { maxAge: 60000 });
      res.sendFile(__dirname + "/AreYouSafe/ThankYou.html");
    }
  });
});

app.use(function (req, res, next) {
  res.removeHeader("X-Powered-By");
  res.removeHeader("Server");
  res.setHeader(
    "Content-Security-Policy",
    "form-action 'none'; default-src 'self'; font-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; frame-src 'self'; frame-ancestors 'none'",
  );
  res.setHeader(
    "Strict-Transport-Security",
    "max-age=2592000; includeSubDomains",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "*");
  res.setHeader("cache-control", "no-cache");
  next();
});

app.get("/favicon.ico", (req, res) => {
  res.status(403).send(`401 Unauthorized`);
});
app.get("/robots.txt", (req, res) => {
  res.removeHeader("X-Powered-By");
  res.removeHeader("Server");
  res.status(403).send(`401 Unauthorized`);
});
app.get("/sitemap.xml", (req, res) => {
  res.removeHeader("X-Powered-By");
  res.removeHeader("Server");
  res.status(403).send(`401 Unauthorized`);
});
app.get("/.htaccess", (req, res) => {
  res.status(403).send(`401 Unauthorized`);
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.post("/sms", async (req, res) => {
  console.log("got reply for the SMS", req.body);

  let { From, Body } = req.body;
  const originalFrom = From;
  From = From.replace("+", "%2B");
  console.log("bodyValues:", req.body);
  var Eid = bot.processSMSReply(From, Body);
  console.log({ sms: Eid });
  slackapi.SaveSmsLog(From, "USER_REPLIED", JSON.stringify(Body), Eid, From);
  slackapi.saveAllTypeQuerylogs(
    From,
    "SMS",
    From.slice(-4).padStart(From.length, "x"),
    Eid,
    "USER_REPLIED",
    "",
    "",
    "",
    JSON.stringify(Body),
    "",
  );
  try {
    // The reply of SMS is sent to only prod url by twillio so we need to call other 2 test and spotify urls from here
    const myHeaders = new Headers();
    myHeaders.append("Content-Type", "application/json");
    console.log({ originalFrom });
    const raw = JSON.stringify({
      from: originalFrom,
      text: Body,
    });

    const requestOptions = {
      method: "POST",
      headers: myHeaders,
      body: raw,
      redirect: "follow",
    };

    fetch(`${process.env.SMS_REDIRECT_TEST}/smsredirect`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });

    // fetch(`${process.env.SMS_REDIRECT_SPOTIFY}/smsredirect`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to Spotify end points main`
    //     );
    //   });
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred when sending SMS reply to other end points.`,
    );
  }
  res.send("success");
});
app.post("/smsredirect", async (req, res) => {
  let { from, text } = req.body;
  console.log("smsredirect", { from, text });
  from = from.replace("+", "%2B");
  var Eid = await bot.processSMSReply(from, text);
  console.log({ sms: Eid });
  slackapi.SaveSmsLog(from, "USER_REPLIED", JSON.stringify(text), Eid, from);
  slackapi.saveAllTypeQuerylogs(
    From,
    "SMS",
    From.slice(-4).padStart(From.length, "x"),
    Eid,
    "USER_REPLIED",
    "",
    "",
    "",
    JSON.stringify(text),
    "",
  );
  res.send("success");
});
app.post("/shortLinkClicked", async (req, res) => {
  console.log("User Clicked on the SMS", { request: req.body });

  // let { From, Body } = req.body;
  // From = From.replace("+", "%2B");
  // console.log("bodyValues:", req.body);
  // bot.processSMSReply(From, Body);
  // slackapi.SaveSmsLog(
  //   From,
  //   "INCOMING",
  //   JSON.stringify(Body),
  //   JSON.stringify(Body),
  //   From
  // );
  // let { fromNumber, text } = req.body;
  // fromNumber = fromNumber.replace("+", "%2B");
  // console.log("bodyValues:", text);
  // bot.processSMSReply(fromNumber, text);
  res.send("success");
});
app.get("/posresp", async (req, res) => {
  try {
    console.log("got reply for sms posres");
    const userAgent = req.headers["user-agent"] || "";
    const acceptHeader = req.headers["accept"] || "";
    console.log("User-Agent:", userAgent);
    console.log("Accept Header:", acceptHeader);

    // --- 1. Known bot/crawler agents ---
    const botAgents = [
      "Google-PageRenderer",
      "Google (+https://developers.google.com/+/web/snippet/)",
      "Slackbot-LinkExpanding",
      "Discordbot",
      "TelegramBot",
      "WhatsApp",
      "Twitterbot",
    ];

    if (botAgents.some((agent) => userAgent.includes(agent))) {
      console.log("Ignored known bot/crawler:", userAgent);
      return res.status(204).end(); // No Content
    }

    // --- 2. Android prefetch / preview detection ---
    if (
      req.method === "HEAD" ||
      !acceptHeader.includes("text/html") ||
      userAgent.includes("okhttp") || // Android system fetch
      userAgent.includes("wv") || // Android WebView
      userAgent.includes("WhatsApp") // WhatsApp preview
    ) {
      console.log("Ignored Android preview/prefetch:", userAgent);
      return res.status(204).end();
    }
    // --- 4. Process actual click ---
    console.log("Process actual click posres", req.query);
    let { userId, eventId, isfrom } = req.query;
    console.log({ userId, eventId, isfrom });
    await bot.proccessSMSLinkClick(userId, eventId, "YES");
    slackapi.SaveSmsLog(userId, "LINK_CLICKED", "YES", eventId, userId);
    slackapi.saveAllTypeQuerylogs(
      userId,
      "SMS",
      "",
      eventId,
      "LINK_CLICKED",
      "",
      "",
      "",
      "YES",
      "",
    );
    if (isfrom && isfrom == "onelink") {
      return res.status(200).json({ ok: true });
    }
    res.redirect(
      "https://smsconfirmation.areyousafe.in/SafetyStatus.html" +
        "?userId=" +
        userId +
        "&eventId=" +
        eventId +
        `&appName=${encodeURIComponent(process.env.APP_NAME ?? "Prod")}&&isfrom=twolink`,
    );
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Failed to posresp" });
  }
});
app.get("/negresp", async (req, res) => {
  try {
    console.log("Process actual click", req.query);
    let { userId, eventId, isfrom } = req.query;
    console.log({ userId, eventId, isfrom });
    try {
      console.log("calling response time api with - ", { userId, eventId });
      var isprocess = await slackapi.ResponseTime(userId, eventId);
      console.log("Response Time is - ", { isprocess, resptime: new Date() });
      if (isprocess == "IGNORE") {
        console.log(
          "Response already recorded for this event. Ignoring duplicate response.",
        );
        return;
      }
    } catch (err) {
      console.log("Error in ResponseTime:", err);
    }

    console.log("got reply for sms");
    const userAgent = req.headers["user-agent"] || "";
    const acceptHeader = req.headers["accept"] || "";
    console.log("User-Agent:", userAgent);
    console.log("Accept Header:", acceptHeader);

    // --- 1. Known bot/crawler agents ---
    const botAgents = [
      "Google-PageRenderer",
      "Google (+https://developers.google.com/+/web/snippet/)",
      "Slackbot-LinkExpanding",
      "Discordbot",
      "TelegramBot",
      "WhatsApp",
      "Twitterbot",
    ];

    if (botAgents.some((agent) => userAgent.includes(agent))) {
      console.log("Ignored known bot/crawler:", userAgent);
      return res.status(204).end(); // No Content
    }

    // --- 2. Android prefetch / preview detection ---
    if (
      req.method === "HEAD" ||
      !acceptHeader.includes("text/html") ||
      userAgent.includes("okhttp") || // Android system fetch
      userAgent.includes("wv") || // Android WebView
      userAgent.includes("WhatsApp") // WhatsApp preview
    ) {
      console.log("Ignored Android preview/prefetch:", userAgent);
      return res.status(204).end();
    }
    //--- 4. Process actual click ---
    await bot.proccessSMSLinkClick(userId, eventId, "NO");
    slackapi.SaveSmsLog(userId, "LINK_CLICKED", "NO", eventId, userId);
    slackapi.saveAllTypeQuerylogs(
      userId,
      "SMS",
      "",
      eventId,
      "LINK_CLICKED",
      "",
      "",
      "",
      "NO",
      "",
    );
    if (isfrom && isfrom == "onelink") {
      return res.status(200).json({ ok: true });
    }
    res.redirect(
      "https://smsconfirmation.areyousafe.in/SafetyStatus.html" +
        "?userId=" +
        userId +
        "&eventId=" +
        eventId +
        `&appName=${encodeURIComponent(process.env.APP_NAME ?? "Prod")}&isfrom=twolink`,
    );
  } catch (error) {
    return res.status(500).json({ ok: false, error: "Failed to negresp" });
  }
});
app.post("/smscomment", async (req, res) => {
  console.log("got reply for sms comment", req.body);
  let { userId, eventId, comments } = req.body;
  console.log({ userId, eventId, comments });
  try {
    await bot.processCommentViaLink(userId, eventId, comments);
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("smscomment error:", error);
    return res.status(500).json({ ok: false, error: "Failed to save comment" });
  }
});
app.post("/handleWhatsappResponse", async (req, res) => {
  const body = req.body;
  const message = req.body.message;
  const from = message.from; // user's WhatsApp number
  const type = message.type;

  // Handle button replies
  if (type === "button") {
    const buttonPayload = message.button.payload;
    console.log(`User ${from} clicked: ${buttonPayload}`);
    let response = buttonPayload.split("_");
    if (response.length > 2) {
      let userId = response[1];
      let incId = response[2];
      let resp = response[0];
      let runat = response[3] || null;
      await bot.proccessSMSLinkClick(userId, incId, resp, "Whatsapp");
    }
  } else if (type == "interactive") {
    const interactiveType = message.interactive.type;
    if (interactiveType === "list_reply") {
      const buttonPayload = message.interactive.list_reply.id;
      console.log(`User ${from} clicked: ${buttonPayload}`);
      let response = buttonPayload.split("_");
      if (response.length > 2) {
        let userId = response[1];
        let incId = response[2];
        let resp = response[0];
        await bot.proccessSMSLinkClick(userId, incId, resp, "Whatsapp");
      }
    }
  } else if (type === "text") {
    console.log(`User ${from} sent message: ${message.text.body}`);
  }
  res.sendStatus(200);
});
app.post("/voicecall", async (req, res) => {
  const digit = req.body.Digits;
  const incidentId = req.body.incidentId;
  const userId = req.body.userId;

  console.log("Digit:", digit);
  console.log("Incident:", incidentId);
  console.log("User:", userId);

  res.type("text/xml");

  if (digit === "1") {
    res.send(`<Response><Say>Thank you. Marked safe.</Say></Response>`);
    await bot.proccessSMSLinkClick(userId, incidentId, "YES", "VoiceCall");
    slackapi.SaveSmsLog(userId, "VOICE_Call_REPLAY", "YES", incidentId, userId);
    slackapi.saveAllTypeQuerylogs(
      userId,
      "VOICE_CALL",
      "",
      incidentId,
      "VOICE_Call_REPLAY",
      "",
      "",
      "",
      "YES",
      "",
    );
  } else if (digit === "2") {
    res.send(`<Response><Say>Help request recorded.</Say></Response>`);
    await bot.proccessSMSLinkClick(userId, incidentId, "NO", "VoiceCall");
    slackapi.SaveSmsLog(userId, "VOICE_Call_REPLAY", "NO", incidentId, userId);
    slackapi.saveAllTypeQuerylogs(
      userId,
      "VOICE_CALL",
      "",
      incidentId,
      "VOICE_Call_REPLAY",
      "",
      "",
      "",
      "NO",
      "",
    );
  } else {
    res.send(`<Response><Say>Invalid input.</Say></Response>`);
  }
});
app.post("/callstatus", async (req, res) => {
  const incidentId = req.body.IncidentId;
  const userId = req.body.userid;
  const { CallSid, CallStatus, From, To, CallDuration } = req.body;

  console.log("got reply for callstatus", {
    incidentId,
    userId,
    body: req.body,
  });

  try {
    let internalStatus;
    switch (CallStatus) {
      case "queued":
        internalStatus = "CALL_QUEUED";
        break;
      case "in-progress":
        internalStatus = "CALL_IN_PROGRESS";
        break;
      case "completed":
        internalStatus = "CALL_COMPLETED";
        break;
      case "no-answer":
        internalStatus = "CALL_NO_ANSWER";
        break;
      default:
        internalStatus = "CALL_STATUS_UNKNOWN";
        break;
    }

    const maskedTo =
      To && To.length > 4 ? To.slice(-4).padStart(To.length, "x") : To;

    const payload = {
      CallSid,
      CallStatus,
      From,
      To: maskedTo,
      CallDuration,
      incidentId,
      userId,
    };

    if (incidentId && userId) {
      slackapi.SaveSmsLog(
        userId,
        internalStatus,
        "Voice call status update",
        JSON.stringify(payload),
        CallSid,
        null,
        incidentId,
      );

      slackapi.saveAllTypeQuerylogs(
        userId,
        "",
        "VOICE_CALL_STATUS",
        maskedTo || "",
        incidentId,
        internalStatus,
        "VOICE_CALL",
        "STATUS_UPDATE",
        JSON.stringify(payload),
        "",
        "",
      );
    }
  } catch (err) {
    console.log("Error while processing /callstatus", err);
  }

  // Always acknowledge Twilio webhook quickly
  res.sendStatus(200);
});
app.post("/twilio-status", (req, res) => {
  const status = req.body.MessageStatus;
  const messageSid = req.body.MessageSid;

  // 👇 your custom params
  const eventId = req.query.eventId;
  const userId = req.query.userId;
  const phone = req.body.To;
  console.log("Event:", eventId);
  console.log("User:", userId);
  console.log("Status:", status);

  // Always acknowledge Twilio webhook quickly
  res.sendStatus(200);

  const maskedPhone = (phone || "")
    .slice(-4)
    .padStart((phone || "").length || 4, "x");
  const normalizedStatus =
    typeof status === "string" ? status.toLowerCase() : "";
  if (normalizedStatus !== "delivered" || !messageSid) {
    const voiceInitiatePayload = {
      eventId: eventId,
      userId: userId,
      SMS_ID: messageSid,
      Status: status,
    };
    // slackapi.saveAllTypeQuerylogs(
    //   userId || "",
    //   "",
    //   "SMS",
    //   maskedPhone,
    //   eventId || "",
    //   "STATUS_UPDATE",
    //   "",
    //   "",
    //   "",
    //   "",
    //   "",
    //   JSON.stringify(voiceInitiatePayload),
    // );
    slackapi.saveAllTypeQuerylogs(
      userId,
      "SMS",
      maskedPhone || "",
      eventId,
      "STATUS_UPDATE",
      "",
      "",
      "",
      "",
      "",
      JSON.stringify(voiceInitiatePayload),
    );
  } else {
    const accountSid = process.env.TWILIO_ACCOUNT_ID;
    const authToken = process.env.TWILIO_ACCOUNT_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      console.log(
        "[twilio-status] Missing TWILIO_ACCOUNT_ID/TWILIO_ACCOUNT_AUTH_TOKEN; cannot fetch message details",
      );
      return;
    }

    const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages/${messageSid}.json`;
    axios
      .get(twilioUrl, { auth: { username: accountSid, password: authToken } })
      .then(async (resp) => {
        console.log("[twilio-status] Twilio message details:", resp?.data);
        const price =
          Math.abs(
            parseFloat(resp?.data?.price ?? resp?.data?.Price ?? 0) || 0,
          ) || 0;
        const numSegments = parseInt(resp?.data?.num_segments, 10) || 1;
        console.log(
          "[twilio-status] NumSegments:",
          numSegments,
          "messageSid:",
          messageSid,
        );
        const voiceInitiatePayload = {
          eventId: eventId,
          userId: userId,
          SMS_ID: messageSid,
          Status: status,
          Price: price,
          Segments: numSegments,
        };
        // incidentService.saveAllTypeQuerylogs(
        //   userId || "",
        //   "",
        //   "SMS",
        //   maskedPhone,
        //   eventId || "",
        //   "STATUS_UPDATE",
        //   "",
        //   "",
        //   JSON.stringify(resp?.data || {}),
        //   "",
        //   "",
        //   JSON.stringify(voiceInitiatePayload),
        // );

        slackapi.saveAllTypeQuerylogs(
          userId,
          "SMS",
          maskedPhone || "",
          eventId,
          "STATUS_UPDATE",
          "",
          "",
          JSON.stringify(resp?.data || {}),
          "",
          "",
          JSON.stringify(voiceInitiatePayload),
        );

        // Update BILLING_USAGE_DETAILS JSON: SMS.usedBalance += price, SMS.usedSegment += num_segments
        if (eventId && (price > 0 || numSegments > 0)) {
          try {
            var teamdata = await slackapi.billingusage(eventId);
            const row = teamdata?.billingUsageDetailsJson;
            if (row) {
              let usage;
              try {
                usage =
                  typeof teamdata.billingUsageDetailsJson === "string"
                    ? JSON.parse(teamdata.billingUsageDetailsJson || "{}")
                    : teamdata.billingUsageDetailsJson || {};
              } catch {
                console.log(
                  "[twilio-status] Invalid BILLING_USAGE_DETAILS JSON, skipping update",
                );
                return;
              }
              if (!usage.SMS) usage.SMS = {};
              usage.SMS.usedBalance = (usage.SMS.usedBalance ?? 0) + price;
              usage.SMS.usedSegment =
                (usage.SMS.usedSegment ?? 0) + numSegments;
              const newJson = JSON.stringify(usage);
              await slackapi.billingusage(eventId, usage);
              console.log(
                "[twilio-status] Updated BILLING_USAGE_DETAILS SMS.usedBalance +",
                price,
                "usedSegment +",
                numSegments,
              );
            }
          } catch (dbErr) {
            console.log(
              "[twilio-status] Error updating BILLING_USAGE_DETAILS:",
              dbErr?.message,
            );
          }
        }
      })
      .catch((err) => {
        const statusCode = err?.response?.status;
        const body = err?.response?.data;
        console.log("[twilio-status] Twilio fetch failed:", {
          messageSid,
          statusCode,
          body,
          error: err?.message,
        });
      });
  }
});
app.post("/confirm_announcement", async (req, res) => {
  try {
    const { userId, teamId, eventId, channelId, actionValue, isRecurrEvent } =
      req.body;

    // Validate required parameters (channelId is optional - will create DM if not provided)
    if (!userId || !teamId || !eventId) {
      return res.status(400).json({
        success: false,
        error:
          "Missing required parameters. Required: userId, teamId, eventId. Optional: channelId",
      });
    }

    // Set defaults for optional parameters
    const action = actionValue || "sendToAdmin";
    const isRecurr = isRecurrEvent || false;

    // Call the wrapper function (channelId can be null, will create DM channel)
    const result = await bot.confirmAnnouncementFromWebUI(
      eventId,
      userId,
      teamId,
      null,
      action,
      isRecurr,
    );

    res.status(200).json(result);
  } catch (error) {
    console.error("Error in /api/confirm-announcement endpoint:", error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      "Error in /api/confirm-announcement endpoint",
    );
    res.status(500).json({
      success: false,
      error: "Internal server error while confirming announcement",
      message: error.message,
    });
  }
});
// Web UI endpoint for resending incidents
app.post("/resend_incident", async (req, res) => {
  try {
    const { userId, teamId, eventId, channelId } = req.body;

    // Validate required parameters (channelId is optional - will create DM if not provided)
    if (!userId || !teamId || !eventId) {
      return res.status(400).json({
        success: false,
        error:
          "Missing required parameters. Required: userId, teamId, eventId. Optional: channelId",
      });
    }

    // Call the wrapper function (channelId can be null, will create DM channel)
    const result = await bot.resendIncidentFromWebUI(
      eventId,
      userId,
      teamId,
      channelId || null,
    );

    res.status(200).json(result);
  } catch (error) {
    console.error("Error in /resend_incident endpoint:", error);
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      "Error in /resend_incident endpoint",
    );
    res.status(500).json({
      success: false,
      error: "Internal server error while resending incident",
      message: error.message,
    });
  }
});

app.get("/", (req, res) => {
  res.removeHeader("X-Powered-By");
  res.removeHeader("Server");
  res.send(`<h2>The Safety Check app is running</h2>`);
});
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use("/slack/AreYouSafe", express.static(__dirname + "/AreYouSafe"));
app.listen(port, () => {
  console.log(`server listening on port ${port}`);
});
