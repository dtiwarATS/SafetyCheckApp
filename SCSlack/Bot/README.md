# SafetyBot
This is a safety bot developed for Slack

### About @SafetyBot

SafetyBot allows your Slack admin to trigger a safety check during a crisis. All users will get a direct message asking them to mark themselves safe. Ideal for Safety admins and HR personnel to set up and use during emergency situations. You do not need any other software or service to use this app. Enter Hi to start the conversation with the bot.


### Setup and Run locally 
1. Get the code
    * Either clone this repo and run `npm install`
    * Or visit https://glitch.com/edit/#!/remix/slack-announcements-approval-blueprint
1. Set the following environment variables in `.env` (copy from `.env.sample`):
    * `SLACK_CLIENT_TOKEN`: Your app's `xoxp-` token (available on the Install App page)
    * `SLACK_BOT_TOKEN`: Your app's `xoxb-` token (available on the Install App page)
    * `SLACK_WEBHOOK_URL`: Your app's incoming webhook URL (available on the Incoming Webhook page)
    * `SLACK_ANNOUNCEMENT_CHANNEL`: The name of the channel where the incoming webhook will post (available on the Incoming Webhook page)
    * `SLACK_VERIFICATION_TOKEN`: Your app's Verification Token (available on the Basic Information page)
1. If you're running the app locally:
    1. Start the app (`npm start`)
    1. In another windown, start ngrok on the same port as your webserver (`ngrok http $PORT`)
