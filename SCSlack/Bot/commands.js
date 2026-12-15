const bodyParser = require("body-parser");
const axios = require("axios");
const dummyData = require("./attachments/recurrEventForm.json");

const listenForCommands = async function (app) {
  app.use(bodyParser.urlencoded({ extended: true }));
  app.use(bodyParser.json());

  app.post("/lastseen", (req, res) => {
    const { token, user_id, channel_id } = req.body;
    console.log(
      `Received a slash command from user ${user_id} in channel ${channel_id}`
    );

    if (token !== process.env.SLACK_VERIFICATION_TOKEN) {
      console.log("Invalid token");
      return;
    }

    axios
      .get(`https://slack.com/api/team.accessLogs`, {
        params: {
          token: process.env.SLACK_USER_TOKEN,
        },
      })
      .then((res) => {
        console.log(res.data);
      })
      .catch((error) => {
        console.log("team.accessLogs API error:-" + error);
      });

    res.status(200).send({
      attachments: [
        {
          blocks: [
            {
              type: "section",
              text: {
                type: "plain_text",
                emoji: true,
                text: "Looks like you don't have a subscribed workspace !!!",
              },
            },
            {
              type: "context",
              elements: [
                {
                  type: "image",
                  image_url:
                    "https://api.slack.com/img/blocks/bkb_template_images/notificationsWarningIcon.png",
                  alt_text: "notifications warning icon",
                },
                {
                  type: "mrkdwn",
                  text:
                    "*Inorder to use this slash command, your workspace must be on a paid plan*",
                },
              ],
            },
          ],
        },
      ],
    });
  });

  app.post("/lastseendummy", (req, res) => {
    const { token, user_id, channel_id } = req.body;

    console.log(
      `Received a slash command from user ${user_id} in channel ${channel_id}`
    );

    if (token !== process.env.SLACK_VERIFICATION_TOKEN) {
      console.log("Invalid token");
      return;
    }

    let responseData = {
      ok: true,
      logins: [
        {
          user_id: "UDCN2GFHQ",
          username: "dtiwari",
          date_first: 1422922864,
          date_last: 1610607476,
          count: 1,
          ip: "127.0.0.1",
          user_agent:
            "SlackWeb Mozilla/5.0 (Macintosh; Intel Mac OS X 10_10_2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/41.0.2272.35 Safari/537.36",
          isp: "BigCo ISP",
          country: "US",
          region: "CA",
        },
        {
          user_id: "UE0J59TFT",
          username: "ssharma",
          date_first: 1422922493,
          date_last: 1610616378,
          count: 1,
          ip: "127.0.0.1",
          user_agent:
            "SlackWeb Mozilla/5.0 (iPhone; CPU iPhone OS 8_1_3 like Mac OS X) AppleWebKit/600.1.4 (KHTML, like Gecko) Version/8.0 Mobile/12B466 Safari/600.1.4",
          isp: "BigCo ISP",
          country: "US",
          region: "CA",
        },
      ],
      paging: {
        count: 100,
        total: 2,
        page: 1,
        pages: 1,
      },
    };

    let attachmentData = getAttachment(responseData);

    res.status(200).send({
      attachments: [attachmentData],
    });
  });

  function getAttachment({ logins, paging }) {
    let newDummyData = JSON.parse(JSON.stringify(dummyData));

    let jsonFooter = {
      type: "context",
      elements: [
        {
          type: "plain_text",
          text: `Total Users : ${logins.length}`,
          emoji: true,
        },
      ],
    };

    logins.forEach((userObj) => {
      let jsonBody = {
        type: "section",
        fields: [
          {
            type: "mrkdwn",
            text: `<@${userObj.user_id}>`,
          },
          {
            type: "mrkdwn",
            text: `*${timeStampToDate(userObj.date_last)}*`,
          },
        ],
      };
      newDummyData.blocks.push(jsonBody);
    });

    newDummyData.blocks.push(jsonFooter);

    return newDummyData;
  }

  function timeStampToDate(timestamp) {
    const options = {
      dateStyle: "medium",
      timeStyle: "short",
    };
    let myDate = new Date(timestamp * 1000);
    // return myDate.toGMTString();
    return myDate.toLocaleString(undefined, options);
  }
};

module.exports.listenForCommands = listenForCommands;
