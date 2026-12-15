require("dotenv").config();
const express = require("express");
const app = express();
//app.use(express.json());

var cors = require("cors");
app.use(cors());

var TEAMS_STAGING_URL = "https://staging-teamsapi.safetycheck.in";
var TEAMS_PROD_URL = "https://api-teams.safetycheck.in";
var SLACK_TEST_URL = "https://testareyousafeslackbotservice.azurewebsites.net";
var SLACK_PROD_URL = "https://areyousafeslackapp.azurewebsites.net";
// var SLACK_SPOTIFY_URL =
//   "https://spotifyslackareyousafebotprod.azurewebsites.net";

//READ Request Handlers
app.get("/", (req, res) => {
  res.send("Welcome to REST API with Node.js!!");
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.post("/sms", async (req, res) => {
  console.log("got reply for the SMS", req);

  let { From, Body } = req.body;
  const originalFrom = From;
  From = From.replace("+", "%2B");
  console.log("bodyValues:", req.body);
  // bot.processSMSReply(From, Body);
  // slackapi.SaveSmsLog(
  //   From,
  //   "INCOMING",
  //   JSON.stringify(Body),
  //   JSON.stringify(Body),
  //   From
  // );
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
try{
    fetch(`${SLACK_TEST_URL}/smsredirect`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending sms reply to slack test", err);
    }
    try{
    fetch(`${SLACK_PROD_URL}/smsredirect`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending sms reply to slack prod", err);
    }
    // try{
    // fetch(`${SLACK_SPOTIFY_URL}/smsredirect`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to Spotify end points main`,
    //     );
    //   });
    // }catch(err){
    //   console.log("Error in sending sms reply to slack spotify", err);
    // }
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
app.post("/whatsapp", async (req, res) => {
  const body = req.body;

  console.log("Incoming Webhook:", JSON.stringify(body, null, 2));
  if (body.object) {
    if (
      body.entry &&
      body.entry[0].changes &&
      body.entry[0].changes[0].value.messages
    ) {
      const message = body.entry[0].changes[0].value.messages[0];
      const type = message.type;
      let buttonPayload = "";

      // Handle button replies
      if (type === "button") {
        buttonPayload = message.button.payload;
      } else if (type == "interactive") {
        const interactiveType = message.interactive.type;
        if (interactiveType === "list_reply") {
          buttonPayload = message.interactive.list_reply.id;
        }
      }
      console.log(`User ${message.from} clicked: ${buttonPayload}`);
      let response = buttonPayload.split("_");
      if (response.length > 2) {
        const env = response[response.length - 1];
        const build = response[response.length - 2].toLowerCase();
        let url = getEnvironmentUrl(env, build) + "/handleWhatsappResponse";

        try {
          const requestOptions = {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ message: message }),
            redirect: "follow",
          };
try{
          fetch(url, requestOptions)
            .then(async (response) => {
              console.log("I AM DONE");
              const text = await response.text(); // read the body only once
              console.log(text);
            })
            .catch((error) => console.error("Fetch error:", error));
          }
          catch (error) {
            console.error("Error in sending whatsapp response to other end points ->", error);
          }
        } catch (ex) {
          console.error("Error in hanlding whatsapp response centrally ->", ex);
        }
      }
    }

    res.sendStatus(200);
  } else {
    res.sendStatus(404);
  }
});
const getEnvironmentUrl = (env, build) => {
  let url = "";
  if (env === "teams") {
    // if (build === "staging") {
    //   url = TEAMS_STAGING_URL;
    // } else 
      if (build === "prod") {
      url = TEAMS_PROD_URL;
    }
  } else if (env === "slack") {
    if (build === "test") {
      url = SLACK_TEST_URL;
    } else if (build === "prod") {
      url = SLACK_PROD_URL;
    } 
    // else if (build === "spotify") {
    //   url = SLACK_SPOTIFY_URL;
    // }
  }
  return url;
};
app.get("/whatsapp", async (req, res) => {
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN; // same as set in Meta Dashboard

  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === verifyToken) {
    console.log("WEBHOOK_VERIFIED");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});
app.post("/voicecall", async (req, res) => {
  console.log("got reply for the SMS", req);
  const digit = req.body.Digits;
  const incidentId = req.query.incidentId;
  const userId = req.query.userId;
  const runAt = req?.query?.runAt || "null";
  const myHeaders = new Headers();
  myHeaders.append("Content-Type", "application/json");
  const raw = JSON.stringify({
    Digits: digit,
    incidentId: incidentId,
    userId: userId,
    runAt: runAt,
  });
  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: raw,
    redirect: "follow",
  };
  try {
    // fetch(`http://localhost:3978/voicecall`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to other end points main`,
    //     );
    //   });
    //const isOnlyNumber = /^\d+$/.test(incidentId.trim());
//     try{
//     fetch(`${TEAMS_STAGING_URL}/voicecall`, requestOptions)
//       .then((response) => response.text())
//       .catch((error) => {
//         errorNotifyMailServer.sendEmail(
//           error,
//           "",
//           "",
//           `An error occurred when sending SMS reply to other end points main`,
//         );
//       });
// }catch(err){
//   console.log("Error in sending voice call reply to teams staging", err);
// }
try{
    fetch(`${TEAMS_PROD_URL}/voicecall`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending voice call reply to teams prod", err);
    }
    try{
    fetch(`${SLACK_TEST_URL}/voicecall`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending voice call reply to slack test", err);
    }
    try{
    fetch(`${SLACK_PROD_URL}/voicecall`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending voice call reply to slack prod", err);
    }
    // try{
    // fetch(`${SLACK_SPOTIFY_URL}/voicecall`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to other end points main`,
    //     );
    //   });
    // }catch(err){
    //   console.log("Error in sending voice call reply to slack spotify", err);
    // }
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred when sending voice call reply to other end points main`,
    );
  }
  res.type("text/xml");
  res.send(`
<Response>
  <Say>Thank you. Your response has been recorded.</Say>
</Response>
`);
});
app.post("/callstatus", async (req, res) => {
  console.log("got call status update", req);
  const incidentId = req.query.incidentId;
  const userId = req.query.userId || req.query["amp;userId"];
  const runAt = req?.query?.runAt || "null";
  const { CallSid, CallStatus, From, To, CallDuration } = req.body;
  const myHeaders = new Headers();
  myHeaders.append("Content-Type", "application/json");
  const raw = JSON.stringify({
    IncidentId: incidentId,
    userid: userId,
    CallSid: CallSid,
    CallStatus: CallStatus,
    From: From,
    To: To,
    CallDuration: CallDuration,
  });
  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: raw,
    redirect: "follow",
  };
  try {
    // fetch(`http://localhost:3978/callstatus`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to other end points main`,
    //     );
    //   });
    // try{
    // fetch(`${TEAMS_STAGING_URL}/callstatus`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to other end points main`,
    //     );
    //   });
    // }catch(err){
    //   console.log("Error in sending voice call status update to teams staging", err);
    // }
    try{
    fetch(`${TEAMS_PROD_URL}/callstatus`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending voice call status update to teams prod", err);
    }
    try{
    fetch(`${SLACK_TEST_URL}/callstatus`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending voice call status update to slack test", err);
    }
    try{
    fetch(`${SLACK_PROD_URL}/callstatus`, requestOptions)
      .then((response) => response.text())
      .catch((error) => {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred when sending SMS reply to other end points main`,
        );
      });
    }catch(err){
      console.log("Error in sending voice call status update to slack prod", err);
    }
    // try{
    // fetch(`${SLACK_SPOTIFY_URL}/callstatus`, requestOptions)
    //   .then((response) => response.text())
    //   .catch((error) => {
    //     errorNotifyMailServer.sendEmail(
    //       error,
    //       "",
    //       "",
    //       `An error occurred when sending SMS reply to other end points main`,
    //     );
    //   });}catch(err){
    //   console.log("Error in sending voice call status update to slack spotify", err);
    // }
  } catch (error) {
    errorNotifyMailServer.sendEmail(
      error,
      "",
      "",
      `An error occurred when sending voice call status update to other end points main`,
    );
  }
  res.send("success");
});
//PORT ENVIRONMENT VARIABLE
const port = process.env.PORT || 3003;
app.listen(port, () => console.log(`Listening on port ${port}..`));
