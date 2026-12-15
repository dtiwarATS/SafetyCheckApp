const { WebClient } = require("@slack/client");
const { WebClient: WebClientV2 } = require("@slack/web-api");
const axios = require("axios");
const bot = require("./lib/bot");
const slackapi = require("./lib/api");
const { createMessageAdapter } = require("@slack/interactive-messages");
const slackSigningSecret = process.env.SLACK_SINGING_SECRET;
const slackInteractions = createMessageAdapter(slackSigningSecret, {
  syncResponseTimeout: 3000,
});
const ExcelJS = require("exceljs");
const path = require("path");
var fs = require("fs");
const moment = require("moment-timezone");
const MailServer = require("./lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", true);
const { stringify, parse } = JSON;
const test = require("./attachments/test.json");
var testForm = parse(stringify(test));
const bodyParser = require("body-parser");
const FormData = require("form-data");

function isBlankString(value) {
  return value == null || String(value).trim() === "";
}

function getAppDisplayName() {
  return process.env.APP_NAME || "AreYouSafe";
}

async function getBotInviteHandle(slackClient, botUserId) {
  try {
    const result = await slackClient.users.info({ user: botUserId });
    if (result?.ok && result.user?.name) {
      return result.user.name;
    }
  } catch (error) {
    console.log("Error getting bot invite handle:", error);
  }
  return "areyousafe";
}

async function getChannelBotAccess(channelId, botAccessToken) {
  const slackClient = new WebClient(botAccessToken);
  try {
    const channelInfo = await slackClient.conversations.info({
      channel: channelId,
    });

    if (!channelInfo.ok) {
      if (
        channelInfo.error === "not_in_channel" ||
        channelInfo.error === "channel_not_found"
      ) {
        return { needsInvite: true };
      }
      return { needsInvite: false };
    }

    const channel = channelInfo.channel;
    const isPrivateOrShared = !!(
      channel.is_private ||
      channel.is_shared ||
      channel.is_ext_shared
    );
    const isMember = channel.is_member === true;

    if (isPrivateOrShared && !isMember) {
      return { needsInvite: true };
    }

    return { needsInvite: false };
  } catch (error) {
    console.log(`Error checking channel access for ${channelId}:`, error);
    return { needsInvite: true };
  }
}

async function getInaccessibleChannels(channelIds, botAccessToken) {
  const inaccessible = [];
  for (const channelId of channelIds) {
    const access = await getChannelBotAccess(channelId, botAccessToken);
    if (access.needsInvite) {
      inaccessible.push(channelId);
    }
  }
  return inaccessible;
}

function buildChannelAccessWarning(channelIds, botDisplayName, botHandle) {
  const channelRefs = channelIds.map((id) => `<#${id}>`).join(", ");
  return `:warning: ${botDisplayName} cannot access ${channelRefs}. For private or shared channels, first use the \`/invite @${botHandle}\` command in the channel to give ${botDisplayName} access.`;
}

function buildChannelAccessContextBlock(blockId, channelIds, botDisplayName, botHandle) {
  return {
    type: "context",
    block_id: `${blockId}_error`,
    elements: [
      {
        type: "mrkdwn",
        text: buildChannelAccessWarning(channelIds, botDisplayName, botHandle),
      },
    ],
  };
}

function upsertChannelAccessWarningInBlocks(
  blocks,
  blockId,
  channelIds,
  botDisplayName,
  botHandle
) {
  const updatedBlocks = JSON.parse(JSON.stringify(blocks));
  const inputBlockIndex = updatedBlocks.findIndex(
    (block) => block.block_id === blockId
  );
  if (inputBlockIndex === -1) {
    return updatedBlocks;
  }

  const errorBlockId = `${blockId}_error`;
  const errorBlockIndex = updatedBlocks.findIndex(
    (block) => block.block_id === errorBlockId
  );

  if (channelIds.length > 0) {
    const errorContextBlock = buildChannelAccessContextBlock(
      blockId,
      channelIds,
      botDisplayName,
      botHandle
    );
    let insertIndex = inputBlockIndex + 1;
    if (
      insertIndex < updatedBlocks.length &&
      updatedBlocks[insertIndex].type === "context" &&
      updatedBlocks[insertIndex].block_id !== errorBlockId
    ) {
      insertIndex++;
    }

    if (errorBlockIndex !== -1) {
      updatedBlocks[errorBlockIndex] = errorContextBlock;
    } else {
      updatedBlocks.splice(insertIndex, 0, errorContextBlock);
    }
  } else if (errorBlockIndex !== -1) {
    updatedBlocks.splice(errorBlockIndex, 1);
  }

  return updatedBlocks;
}

function applyIncidentChannelAccessWarnings(view, validationResult) {
  const { notification, response, botHandle, botDisplayName } =
    validationResult;
  let blocks = JSON.parse(JSON.stringify(view.blocks || []));
  blocks = upsertChannelAccessWarningInBlocks(
    blocks,
    "selectChannel_block",
    notification,
    botDisplayName,
    botHandle
  );
  blocks = upsertChannelAccessWarningInBlocks(
    blocks,
    "selectChannelIncResponse_block",
    response,
    botDisplayName,
    botHandle
  );

  return {
    type: view.type,
    title: view.title,
    blocks,
    private_metadata: view.private_metadata,
    callback_id: view.callback_id,
    submit: view.submit,
    close: view.close,
  };
}

function hasInaccessibleIncidentChannels(validationResult) {
  return (
    validationResult.notification.length > 0 ||
    validationResult.response.length > 0
  );
}

async function validateIncidentChannelSelections(
  stateValues,
  botAccessToken,
  botUserId
) {
  const notificationChannels =
    stateValues?.selectChannel_block?.channel_select_action
      ?.selected_conversations || [];
  const responseChannels =
    stateValues?.selectChannelIncResponse_block
      ?.channel_select_action_inc_response?.selected_conversations || [];

  const slackClient = new WebClient(botAccessToken);
  const botHandle = await getBotInviteHandle(slackClient, botUserId);
  const botDisplayName = getAppDisplayName();

  const notification = await getInaccessibleChannels(
    notificationChannels,
    botAccessToken
  );
  const response = await getInaccessibleChannels(
    responseChannels,
    botAccessToken
  );

  return { notification, response, botHandle, botDisplayName };
}

const listenForInteractions = (app) => {
  const slackClientOptions = {};
  slackClientOptions.slackAPIUrl = `https://slack.com/api/`;
  slackClientOptions.rejectRateLimitedCalls = true;
  slackClientOptions.retryConfig = { retries: 0 };
  app.use("/slack/actions", slackInteractions.expressMiddleware());
  app.use(bodyParser.urlencoded({ extended: true }));

  app.post("/slack/options", async (req, res) => {
    const payload = JSON.parse(req.body.payload);
    const actionId = payload.action_id;
    let teamObj = null;
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == payload.team.id;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    let countryCityList = teamObj?.details?.countryCity;
    if (actionId === "countryChange") {
      let CountryList = Object.assign([], countryCityList.country);
      if (payload.value) {
        CountryList = CountryList.filter(
          (c) => c.value.toLowerCase().indexOf(payload.value.toLowerCase()) > -1
        );
      }
      return res.json({
        options: CountryList.length ? CountryList : [],
      });
    }

    if (actionId.indexOf("cityChange") > -1) {
      const country = actionId.replace("cityChange", "");
      let cityOptions = [];
      if (country) {
        cityOptions = countryCityList.city[country];
        if (cityOptions) {
          if (payload.value) {
            cityOptions = cityOptions.filter(
              (c) =>
                c.value.toLowerCase().indexOf(payload.value.toLowerCase()) > -1
            );
          }
          cityOptions =
            cityOptions.length > 100 ? cityOptions.slice(0, 100) : cityOptions;
        }
      }

      return res.json({
        options: cityOptions?.length ? cityOptions : [],
      });
    }

    return res.json({ options: [] });
  });

  slackInteractions.action(
    { type: "multi_static_select" },
    (payload, respond) => {
      console.log("recieved action for multi_static_select");
    }
  );

  slackInteractions.action({ type: "timepicker" }, async (payload, respond) => {
    console.log("recieved action for timepicker ");
  });

  slackInteractions.action({ type: "datepicker" }, async (payload, respond) => {
    console.log("recieved action for datepicker ");
  });

  slackInteractions.action(
    { type: "multi_conversations_select" },
    async (payload, respond) => {
      // Get team object to access bot credentials
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else {
        try {
          teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
        } catch (error) {
          console.log("Error getting team object:", error);
        }
      }
      
      const actionId = payload.actions[0].action_id;
      const selectedChannels = payload.actions[0].selected_conversations || [];

      if (
        actionId === "superusers_select_action" &&
        payload.view?.id &&
        Array.isArray(payload.actions[0].selected_conversations)
      ) {
        const selectedSuperUsers = payload.actions[0].selected_conversations;
        bot.applySettingsSuperUserSelection(payload.view.id, selectedSuperUsers);
        console.log(
          `SETTINGS SAVE track view=${payload.view.id} count=${selectedSuperUsers.length}: ${selectedSuperUsers.join(", ") || "(none)"}`,
        );
      }
      
      // Validate channels for channel selection actions (even if empty to clear errors)
      if ((actionId == "channel_select_action" || 
           actionId == "channel_select_action_inc_response") && 
          teamObj?.details?.companyDetails?.bot_access_token &&
          teamObj?.details?.companyDetails?.bot_user_id) {
        
        const botAccessToken = teamObj.details.companyDetails.bot_access_token;
        const botUserId = teamObj.details.companyDetails.bot_user_id;
        const slackClient = new WebClient(botAccessToken);
        const botHandle = await getBotInviteHandle(slackClient, botUserId);
        const botDisplayName = getAppDisplayName();
        const channelsWithoutBot =
          selectedChannels.length > 0
            ? await getInaccessibleChannels(selectedChannels, botAccessToken)
            : [];

        console.log(
          `Validating channels. Bot User ID: "${botUserId}", Selected channels: ${selectedChannels.length > 0 ? selectedChannels.join(", ") : "none"}`
        );
        
        console.log(`Channels without bot: ${channelsWithoutBot.length > 0 ? channelsWithoutBot.join(", ") : "none"}`);
        
        const blockId = actionId == "channel_select_action" 
          ? "selectChannel_block" 
          : "selectChannelIncResponse_block";
        
        // Update the view to show or hide error based on validation
        if (payload.view && payload.view.id) {
          const buildChannelWarningBlocks = (sourceView) => {
            const updatedBlocks = JSON.parse(
              JSON.stringify(sourceView.blocks || []),
            );
            const inputBlockIndex = updatedBlocks.findIndex(
              (block) => block.block_id === blockId,
            );
            if (inputBlockIndex === -1) return null;
            if (updatedBlocks[inputBlockIndex].element) {
              updatedBlocks[inputBlockIndex].element.initial_conversations =
                selectedChannels;
            }
            return upsertChannelAccessWarningInBlocks(
              updatedBlocks,
              blockId,
              channelsWithoutBot,
              botDisplayName,
              botHandle,
            );
          };

          const pushChannelWarningView = async (sourceView) => {
            const finalBlocks = buildChannelWarningBlocks(sourceView);
            if (!finalBlocks) return { missingBlock: true };
            return slackClient.views.update({
              view_id: sourceView.id || payload.view.id,
              hash: sourceView.hash,
              view: {
                type: sourceView.type,
                title: sourceView.title,
                blocks: finalBlocks,
                private_metadata: sourceView.private_metadata,
                callback_id: sourceView.callback_id,
                submit: sourceView.submit,
                close: sourceView.close,
              },
            });
          };

          try {
            if (channelsWithoutBot.length > 0) {
              console.log(
                `Bot not in channel(s): ${channelsWithoutBot.join(", ")}. Showing warning for block: ${blockId}`,
              );
            } else {
              console.log(
                `All channels are valid or no channels selected. Removing warning for block: ${blockId}`,
              );
            }

            let updateResponse;
            try {
              updateResponse = await pushChannelWarningView(payload.view);
            } catch (firstErr) {
              const isHashConflict =
                firstErr?.data?.error === "hash_conflict" ||
                String(firstErr?.message || "").includes("hash_conflict");
              const latestView = firstErr?.data?.view;
              if (isHashConflict && latestView?.hash) {
                console.log(
                  `views.update hash_conflict for ${blockId} - retrying once with latest hash`,
                );
                updateResponse = await pushChannelWarningView(latestView);
              } else {
                throw firstErr;
              }
            }

            if (updateResponse?.missingBlock) {
              console.log(`Could not find block with id: ${blockId}`);
            } else {
              console.log(
                `Updated view ${channelsWithoutBot.length > 0 ? "with" : "without"} error message for block: ${blockId}`,
                updateResponse,
              );
              acknowledge(payload);
              return;
            }
          } catch (error) {
            const isHashConflict =
              error?.data?.error === "hash_conflict" ||
              String(error?.message || "").includes("hash_conflict");
            if (isHashConflict) {
              console.log(
                `got hash_conflict on views.update for ${blockId} - expected.`,
              );
            } else {
              console.log("Error updating view:", error.message || error);
            }
          }
        } else {
          console.log("No view.id available in payload");
        }
        
        // Acknowledge if no view update needed or if update failed
        acknowledge(payload);
        return;
      }
      
      // Acknowledge only if no errors
      acknowledge(payload);
      
      if (actionId == "channel_select_action") {
        bot.channelChangedManully = true;
      } else if (actionId == "users_select_action") {
        bot.usersChangedManully = true;
      } else if (actionId == "channel_select_action_inc_response") {
        bot.channelForIncResChangedManully = true;
      } else if (actionId == "users_select_action_inc_response") {
        bot.usersForIncResChangedManully = true;
      }
      console.log("recieved action for static_select ");
    }
  );

  slackInteractions.action(
    { actionId: /mainDashboardBtnAction:(\w+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      bot
        .mainDashboardBtnAction(payload, payload.actions[0].value, respond)
        .catch(console.error);
    }
  );
  slackInteractions.action(
    { actionId: /settingsPopup:(\w+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      testForm.title.text = "Settings";
      let token = payload.actions[0].action_id.split(":")[2];
      const slackClient = new WebClient(token, slackClientOptions);
      slackClient.views
        .open({
          trigger_id: payload.trigger_id,
          view: testForm,
        })
        .then(async (res) => {
          await new Promise((r) => setTimeout(r, 3000));
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
          const {
            user: { id: userId },
            team: { id: teamId },
            channel: { id: channelId },
            trigger_id: triggerId,
          } = payload;
          await bot.sendSettingsForm(
            teamId,
            userId,
            channelId,
            triggerId,
            false,
            false,
            teamObj,
            res.view.id
          );
        });
      return;
    }
  );
  slackInteractions.action(
    { actionId: /MessagesPopup:(\w+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      testForm.title.text = "Settings";
      let token = payload.actions[0].action_id.split(":")[2];
      const slackClient = new WebClient(token, slackClientOptions);
      slackClient.views
        .open({
          trigger_id: payload.trigger_id,
          view: testForm,
        })
        .then(async (res) => {
          await new Promise((r) => setTimeout(r, 3000));
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
          const {
            team: { id: teamId },
            channel: { id: channelId },
          } = payload;
          await bot.sendMessagesForm(teamId, channelId, teamObj, res.view.id);
        });
      return;
    }
  );
  slackInteractions.action(
    { actionId: /SubscriptionPopup:(\w+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      testForm.title.text = "Subscription";
      let token = payload.actions[0].action_id.split(":")[2];
      const slackClient = new WebClient(token, slackClientOptions);
      slackClient.views
        .open({
          trigger_id: payload.trigger_id,
          view: testForm,
        })
        .then(async (res) => {
          await new Promise((r) => setTimeout(r, 1500));
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
          else
            teamObj = await bot.handleBotAccess(
              payload.team.id,
              payload.user.id,
              true,
              false,
              false,
            );
          const {
            team: { id: teamId },
          } = payload;
          await bot.sendSubscriptionForm(teamId, teamObj, res.view.id);
        })
        .catch(console.error);
      return;
    }
  );
  slackInteractions.action(
    { actionId: /AuditTrailPopup:(.+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      // try {
      //   // Fast acknowledgement to Slack to avoid warning triangle on the action.
      //   // Ephemeral is enough for the click UX; we still post channel messages separately.
      //   if (typeof respond === "function") {
      //     respond({
      //       response_type: "ephemeral",
      //       text: "⏳ Generating your file...",
      //       replace_original: false,
      //     });
      //   }
      // } catch (e) {
      //   // ignore
      // }
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(
          payload.team.id,
          payload.user.id,
          true,
          true,
          true
        );

      const channelId = payload.channel?.id;
      if (!channelId) return;

      try {
        let generatingMsgTs = null;
        try {
          const generatingMsg = await teamObj?.details?.web?.chat?.postMessage({
            channel: channelId,
            text: "⏳ Generating your file...",
          });
          generatingMsgTs = generatingMsg?.ts || null;
        } catch (e) {
          console.log("Failed to post generating message:", e);
        }

        const teamId = payload.team?.id;
        const auditRes = await slackapi.getAuditTrailForTeam(teamId);
        const rawRows = auditRes?.Table || auditRes?.table || auditRes;
        const rows = Array.isArray(rawRows) ? rawRows : [];

        const sheet1Rows = rows.filter(
          (r) =>
            r?.updateD_IN === "USR_UI_SETTINGS" ||
            r?.updateD_IN === "INSTALLATION_DETAILS"
        );
        const sheet2Rows = rows.filter((r) => r?.updateD_IN === "TEAM_MEMBERS");

        const workbook = new ExcelJS.Workbook();
        workbook.creator = "SafetyBot";
        workbook.created = new Date();

        const normalizeAuditListValue = (value) => {
          if (value == null) return "";
          if (typeof value === "boolean") return value ? "Checked" : "Unchecked";
          const str = String(value);
          const trimmed = str.trim();
          if (/^(true|false)$/i.test(trimmed)) {
            return trimmed.toLowerCase() === "true" ? "Checked" : "Unchecked";
          }
          const parts = str
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean)
            .map((p) => {
              // Collapse exact duplicated halves like "SlackSlack" -> "Slack"
              if (p.length >= 2 && p.length % 2 === 0) {
                const half = p.length / 2;
                const a = p.slice(0, half);
                const b = p.slice(half);
                if (a === b) return a;
              }
              return p;
            });

          const seen = new Set();
          const uniq = [];
          for (const p of parts) {
            const key = p.toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            uniq.push(p);
          }
          return uniq.join(",");
        };

        const normalizeSuperUsersValue = (value) => {
          if (value == null) return "";
          const str = String(value).trim();
          if (!str) return "";
          try {
            const parsed = JSON.parse(str);
            if (!Array.isArray(parsed)) return normalizeAuditListValue(str);
            return parsed
              .map((u) => (u?.username ?? u?.userName ?? "").toString().trim())
              .filter(Boolean)
              .join(",");
          } catch {
            return normalizeAuditListValue(str);
          }
        };

        const sheet1FieldNameMap = {
          SUPER_USRS:
            "Select the users who should have the ability to create an incident",
          SEND_REMINDERS:
            "Send follow-up messages if user does not respond",
            REMINDER_COUNT:"Send follow-up messages if user does not respond reminder count",
            REMINDER_PERIOD:"Send follow-up messages if user does not respond reminder period",
          SEND_OG_MSG_VIA: "Send original message via",
          SEND_FOLLOWUP_MSG_VIA: "Send follow-up message via",
          SAFETY_CHECK_MESSAGE: "Safety Check Message",
          MSG_FOR_POSITIVE_RESPONSE: "Message Text for positive response",
          MSG_FOR_NEGATIVE_RESPONSE: "Message Text for negative response",
          MSG_FOR_COMMENT: "Message Text for comments",
          IsSingleResponseLinkInSMS: "Use a single response link in SMS",
          Safe_Btn_text: "Manage incident responses Option 1",
          Assistance_Btn_text: "Manage incident responses Option 2",
          SAFE_BTN_TEXT: "Manage incident responses Option 1",
          ASSISTANCE_BTN_TEXT: "Manage incident responses Option 2",
          safe_btn_text: "Manage incident responses Option 1",
          assistance_btn_txt: "Manage incident responses Option 2",
        };

        const sheet1ExcludedFields = new Set([
          "INSTALLATION_DETAILS_ID",
          "USR_ID",
          "USR_NAME",
          "TEAM_ID",
          "TEAM_NAME",
          "BOT_USR_ID",
          "BOT_ACCESS_TOKEN",
          "ACCESS_TOKEN",
          "IS_DISABLED",
          "SEND_IN_SLACK",
          "SEND_SMS",
          "APP_ID",
          "INSTALLATION_DATE",
          "SUBSCRIPTION_END_DATE",
          "ENABLE_WORKDAY_INTEGRATION",
          "SUBSCRIPTION_START_DATE",
          "USER_COUNT",
          "LastUpdatedDateTime",
          "IS_BEFORE_30_DAY_EXPIRY_NOTIF_SENT",
          "IS_BEFORE_15_DAY_EXPIRY_NOTIF_SENT",
          "IS_BEFORE_1_DAY_EXPIRY_NOTIF_SENT",
          "IS_AFTER_EXPIRY_NOTIF_SENT",
          "SEND_REMINDER_ENABLED_AT",
        ]);

        const columns = [
          { header: "FIELD_NAME", key: "fielD_NAME", width: 28 },
          { header: "FROM", key: "from", width: 34 },
          { header: "TO", key: "to", width: 34 },
          { header: "UPDATED_BY", key: "updateD_BY", width: 18 },
          { header: "UPDATED_DATETIME", key: "updateD_DATETIME", width: 24 },
        ];

        const ws1 = workbook.addWorksheet("Settings");
        ws1.columns = columns;
        sheet1Rows
          .filter((r) => {
            const fieldName = (r?.fielD_NAME ?? "").toString().trim();
            if (!fieldName) return false;
            return !sheet1ExcludedFields.has(fieldName);
          })
          .forEach((r) => {
          const rawFieldName = (r?.fielD_NAME ?? "").toString().trim();
          const displayFieldName =
            sheet1FieldNameMap[rawFieldName] || rawFieldName;
          const fromVal =
            rawFieldName === "SUPER_USRS"
              ? normalizeSuperUsersValue(r?.from)
              : normalizeAuditListValue(r?.from);
          const toVal =
            rawFieldName === "SUPER_USRS"
              ? normalizeSuperUsersValue(r?.to)
              : normalizeAuditListValue(r?.to);
          ws1.addRow({
            fielD_NAME: displayFieldName,
            from: fromVal,
            to: toVal,
            updateD_BY: r?.updateD_BY ?? "",
            updateD_DATETIME: r?.updateD_DATETIME
              ? moment(r.updateD_DATETIME).format("YYYY-MM-DD HH:mm:ss")
              : "",
          });
        });

        const ws2 = workbook.addWorksheet("Team Members");
        ws2.columns = columns;
        const sheet2FieldNameMap = {
          USR_NAME: "Name",
          IS_GUEST_USER: "Is Guest User",
          USR_PHONE: "Phone number",
          SLACK_USER_NAME: "Slack username",
          WORK_ADDRESS: "Work Address",
          WORK_ADDRESS_CITY: "Work Address City",
          WORK_ADDRESS_COUNTRY: "Work Address Country",
          HOME_ADDRESS: "Work Address",
          HOME_ADDRESS_CITY: "Work Address City",
          HOME_ADDRESS_COUNTRY: "Work Address Country",
          HAS_LICENSE: "Has License",
          IS_CONSULTANT: "Is Consultant",
          IS_DELETED: "Deactivated",
        };

        const sheet2ExcludedFields = new Set([
          "TEAM_MEMBERS_ID",
          "USR_ID",
          "TEAM_ID",
          "TIME_ZONE",
          "LastUpdatedDateTime",
          "LAST_UPDATED_BY",
          "LAST_UPDATED_ON",
        ]);

        sheet2Rows
          .filter((r) => {
            const fieldName = (r?.fielD_NAME ?? "").toString().trim();
            if (!fieldName) return false;
            return !sheet2ExcludedFields.has(fieldName);
          })
          .forEach((r) => {
          const rawFieldName = (r?.fielD_NAME ?? "").toString().trim();
          const label = sheet2FieldNameMap[rawFieldName] || rawFieldName;
          const rawUserName =
            (r?.username ?? r?.userName ?? r?.USR_NAME ?? "").toString().trim();
          const displayFieldName = rawUserName
            ? `${rawUserName} - ${label}`
            : label;
          ws2.addRow({
            fielD_NAME: displayFieldName,
            from: normalizeAuditListValue(r?.from),
            to: normalizeAuditListValue(r?.to),
            updateD_BY: r?.updateD_BY ?? "",
            updateD_DATETIME: r?.updateD_DATETIME
              ? moment(r.updateD_DATETIME).format("YYYY-MM-DD HH:mm:ss")
              : "",
          });
        });

        // Ensure export directory exists
        const exportDir = path.join(__dirname, "lib", "Export");
        if (!fs.existsSync(exportDir)) {
          fs.mkdirSync(exportDir, { recursive: true });
        }

        const timestampInSeconds = Math.floor(Date.now() / 1000);
        const safeTeamId = String(teamId || "team").replace(/[^a-zA-Z0-9_-]/g, "_");
        const fileName = `AuditTrail_${safeTeamId}_${timestampInSeconds}.xlsx`;
        const filePath = path.join(exportDir, fileName);
        await workbook.xlsx.writeFile(filePath);

        const companyData = teamObj?.details?.companyDetails || {};
        const slackToken = companyData.bot_access_token;
        if (!slackToken) throw new Error("Missing bot_access_token for Slack upload");

        // Upload using Slack external upload flow (same as incident export)
        const fileSize = fs.statSync(filePath).size;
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
          }
        );

        if (!getUploadUrlResponse.data?.ok) {
          throw new Error(
            getUploadUrlResponse.data?.error || "Failed to get upload URL"
          );
        }

        const { upload_url, file_id } = getUploadUrlResponse.data;
        if (!upload_url || !file_id) {
          throw new Error("Invalid response from Slack getUploadURLExternal");
        }

        const fileStream = fs.createReadStream(filePath);
        const uploadForm = new FormData();
        uploadForm.append("file", fileStream);

        await axios.post(upload_url, uploadForm, {
          headers: {
            ...uploadForm.getHeaders(),
          },
          maxContentLength: Infinity,
          maxBodyLength: Infinity,
        });

        const completeUploadResponse = await axios.post(
          "https://slack.com/api/files.completeUploadExternal",
          {
            files: [
              {
                id: file_id,
                title: `Audit Trail - ${teamId}`,
              },
            ],
            channel_id: channelId,
          //  initial_comment: "Audit trail export (2 sheets).",
          },
          {
            headers: {
              Authorization: `Bearer ${slackToken}`,
              "Content-Type": "application/json; charset=utf-8",
            },
          }
        );

        try {
          if (!completeUploadResponse?.data?.ok) {
            throw new Error(
              completeUploadResponse?.data?.error ||
                "Slack did not confirm upload completion"
            );
          }

          // Give Slack a moment to finish processing/rendering the file in channel.
         // await new Promise((r) => setTimeout(r, 1500));

          const readyText = "✅ Your file is ready";
          let updated = false;
          if (generatingMsgTs) {
            try {
              await teamObj?.details?.web?.chat?.update({
                channel: channelId,
                ts: generatingMsgTs,
                text: readyText,
              });
              updated = true;
            } catch (updateErr) {
              console.log("Failed to update generating message:", updateErr);
            }
          }
          if (!updated) {
            await teamObj?.details?.web?.chat?.postMessage({
              channel: channelId,
              text: readyText,
            });
          }
        } catch (e) {
          console.log("Failed to post ready message:", e);
        }
      } catch (err) {
        console.log("Audit trail export failed:", err);
        try {
          await teamObj?.details?.web?.chat?.postMessage({
            channel: channelId,
            text:
              "Failed to export audit trail. Please try again later.",
          });
        } catch (postErr) {
          console.log("Failed to post audit trail export error message:", postErr);
        }
      }
      return;
    }
  );
  slackInteractions.action(
    { actionId: /auditTrailMsg(Prev|Next)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        const actionValue = payload.actions?.[0]?.value || "";
        const parts = actionValue.split(":");
        const teamId = parts[0] || payload.team?.id;
        const page = parseInt(parts[1] || "0", 10) || 0;

        let teamObj = null;
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(
            payload.team.id,
            payload.user.id,
            true,
            true,
            true
          );

        const channelId = payload.channel?.id;
        const ts = payload.message?.ts;
        if (!channelId || !ts) return;

        const auditRes = await slackapi.getAuditTrailForTeam(teamId);
        const rows = auditRes || [];
        const safeRows = Array.isArray(rows) ? rows : [];
        const blocks = bot.buildAuditTrailTableBlocks(teamId, safeRows, page, 8);

        await teamObj.details.web.chat.update({
          channel: channelId,
          ts,
          text: "Audit Trail",
          blocks,
        });
      } catch (err) {
        console.log("auditTrailMsg page handler error:", err);
      }
      return;
    }
  );
  slackInteractions.action(
    { actionId: /mainDashboardBtnActionPopup:(\w+)/ },
    async (payload, respond) => {
      console.log(
        "received request in mainDashboardBtnActionPopup",
        new Date()
      );
      let token = payload.actions[0].action_id.split(":")[2];
      let actionValue = payload.actions[0].value;
      if (actionValue == "createOneTimeEvent") {
        testForm.title.text = "Create Incident";
      }
      const slackClient = new WebClient(token, slackClientOptions);
      slackClient.views
        .open({
          trigger_id: payload.trigger_id,
          view: testForm,
        })
        .then(async (res) => {
          await new Promise((r) => setTimeout(r, 3000));
          handleCreateIncident(payload, respond, res.view.id);
        });
      return true;
    }
  );
  slackInteractions.action(
    { actionId: /SubscribtionEmail:(\w+)/ },
    async (payload, respond) => {
      console.log("received request in SubscribtionEmail", new Date());
      let teamObj = await bot.handleBotAccess(
        payload.team.id,
        payload.user.id,
        true,
        false,
        true
      );
      console.log({ teamObj: teamObj });
      bot.handleAfterClickSubcribeButton(
        payload.user.id,
        payload.channel.id,
        teamObj
      );
      await bot.sendEmail(
        payload.user.name,
        teamObj.details.companyDetails.team_name,
        true,
        teamObj.details.teamMembers.teamMembers.length
      );
      return true;
    }
  );
  async function handleCreateIncident(payload, respond, viewId) {
    let teamObj = null;
    console.log("\n handleCreateIncident: ", {
      date: new Date(),
      teamDetails: bot.teamDetails,
    });
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == payload.team.id;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    else {
      console.log("\n getting data from db: ", new Date());
      teamObj = await bot.handleBotAccess(
        payload.team.id,
        payload.user.id,
        true,
        true,
        true
      );
    }
    console.log("\n ready to open loading popup: ", new Date());

    await bot
      .mainDashboardBtnAction(
        payload,
        payload.actions[0].value,
        respond,
        teamObj,
        viewId
      )
      .catch(console.error);
    console.log("\n function to open popup is run at: ", new Date());
    return;
  }
  slackInteractions.action(
    { actionId: "contactUs_btn_action" },
    async (payload, respond) => {
      acknowledge(payload);
      const {
        channel: { id: channelId },
        trigger_id: triggerId,
      } = payload;
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      await bot
        .sendContactUsForm(triggerId, channelId, teamObj)
        .catch(console.error);
    }
  );

  slackInteractions.action(
    { actionId: /submitEventCommentAction:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        let teamObj = null;
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);

        const reg = /submitEventCommentAction:(\S+)/;
        const eventId = payload.actions[0].action_id.match(reg)[1];
        let eventResponse = payload.actions[0].value;

        let runAt = null;
        if (eventResponse.split(":").length > 1) {
          const action = eventResponse.split(":");
          eventResponse = action[0];
          runAt = action[1].replace(/#/g, ":");
        }

        let commentText = "";
        if (
          payload.state.values != null &&
          payload.state.values.eventcomment_block != null
        ) {
          commentText =
            payload.state.values.eventcomment_block.eventcomment_action.value;
        }

        await bot.submitEventComment(
          commentText,
          eventResponse,
          eventId,
          payload.user.id,
          payload,
          respond,
          runAt,
          teamObj
        );
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while submitting event comment.`
        );
      }
    }
  );
  slackInteractions.viewSubmission(
    /createOneTimeEvent:(\w+)/,
    async (payload) => {
      try {
        console.log("Step 1 : " + new Date().toLocaleString());
        let teamObj = null;
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        console.log(
          "Step teamExists : " +
            (teamExists && teamExists.length > 0) +
            new Date().toLocaleString()
        );
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(
            payload.team.id,
            payload.user.id,
            false,
            true,
            true
          );
        console.log("Step 3 : " + new Date().toLocaleString());
        // Updated format: createOneTimeEvent:channelId:eventname:incidentType
        // Support both old format (3 parts) and new format (4 parts)
        const callbackParts = payload.view.callback_id.split(":");
        let privateMetadata = {};
        try {
          privateMetadata = payload.view.private_metadata
            ? JSON.parse(payload.view.private_metadata)
            : {};
        } catch (err) {
          console.log(
            "interactions.js: Failed to parse private_metadata:",
            err?.message || err
          );
        }
        let channelId =
          callbackParts.length >= 2 && callbackParts[1] ? callbackParts[1] : "";
        if (!channelId && privateMetadata.channelId) {
          channelId = privateMetadata.channelId;
        }
        const metadataEventName =
          typeof privateMetadata.eventName === "string"
            ? privateMetadata.eventName
            : "";
        const metadataDraftEventId =
          typeof privateMetadata.draftEventId === "string"
            ? privateMetadata.draftEventId
            : "";
        const metadataSourceEventId =
          typeof privateMetadata.sourceEventId === "string"
            ? privateMetadata.sourceEventId
            : "";
        const metadataIsDraftEvent =
          typeof privateMetadata.isDraftEvent === "boolean"
            ? privateMetadata.isDraftEvent
            : !!metadataDraftEventId;
        const callbackDraftName =
          callbackParts.length >= 3 && callbackParts[2] ? callbackParts[2] : "";
        let draftName = "";
        if (metadataIsDraftEvent) {
          draftName = metadataEventName || callbackDraftName;
        } else if (!metadataSourceEventId && callbackDraftName) {
          const hasMatchingDraft =
            teamObj?.details?.incidents?.some(
              (incident) =>
                incident.isDraft &&
                (incident.label === callbackDraftName ||
                  incident.label === `${callbackDraftName} (Recurring Incident)`)
            ) || false;
          if (hasMatchingDraft) {
            draftName = callbackDraftName;
          }
        }

        let formData = payload.view.state.values;
        const eventNameState = bot.resolveBlockState(
          formData,
          "eventName_block"
        );
        const templateState = bot.resolveBlockState(formData, "template_block");
        const eventNameBlockId = bot.getViewBlockId(
          payload.view.blocks,
          "eventName_block"
        );

        // Jump to the first required field if missing (Slack scrolls to block_id)
        const submittedEventName = eventNameState?.eventName_action?.value;
        if (isBlankString(submittedEventName)) {
          return Promise.resolve({
            response_action: "errors",
            errors: {
              [eventNameBlockId]: "Title is required.",
            },
          });
        }

        // If saving as template, template name must be present (when shown)
        const isTemplateSelected =
          formData?.saveAsTemplate?.save_as_template?.selected_options?.length >
          0;
        const isTemplateDropdownChanged =
          templateState?.templateChange?.selected_option?.value != "none";
        if (isTemplateSelected && !isTemplateDropdownChanged) {
          const templateNameState = bot.resolveBlockState(
            formData,
            "templateName"
          );
          const templateNameBlockId = bot.getViewBlockId(
            payload.view.blocks,
            "templateName"
          );
          const templateNameValue = templateNameState?.template?.value;
          if (isBlankString(templateNameValue)) {
            return Promise.resolve({
              response_action: "errors",
              errors: {
                [templateNameBlockId]: "Template Name is required.",
              },
            });
          }
        }

        // Channel access checks hit Slack APIs and often exceed the ~3s view_submission
        // limit (Slack shows "We had some trouble connecting"). Skip for template saves —
        // templates are not sent to channels. For live incidents, validate in the background
        // inside createOneTimeEvent instead of blocking the modal close.
        if (
          !isTemplateSelected &&
          teamObj?.details?.companyDetails?.bot_access_token &&
          teamObj?.details?.companyDetails?.bot_user_id
        ) {
          // Soft timeout: if validation is slow, proceed with save rather than stalling the modal.
          let channelAccessValidation = null;
          try {
            channelAccessValidation = await Promise.race([
              validateIncidentChannelSelections(
                formData,
                teamObj.details.companyDetails.bot_access_token,
                teamObj.details.companyDetails.bot_user_id
              ),
              new Promise((resolve) =>
                setTimeout(() => resolve({ timedOut: true }), 1200)
              ),
            ]);
          } catch (validationErr) {
            console.log(
              "validateIncidentChannelSelections failed; continuing submit:",
              validationErr?.message || validationErr
            );
          }
          if (
            channelAccessValidation &&
            !channelAccessValidation.timedOut &&
            hasInaccessibleIncidentChannels(channelAccessValidation)
          ) {
            return Promise.resolve({
              response_action: "update",
              view: applyIncidentChannelAccessWarnings(
                payload.view,
                channelAccessValidation
              ),
            });
          }
        }

        // Extract eventName with multiple fallbacks
        let eventName = null;
        
        // First, try to get from form submission (user entered or changed the value)
        if (eventNameState?.eventName_action?.value) {
          eventName = eventNameState.eventName_action.value;
          console.log("interactions.js: Extracted eventName from form submission:", eventName);
        }
        
        // Fallback 1: Try to get from private_metadata (preferred)
        if (
          (eventName == null || eventName === undefined || eventName === "") &&
          metadataEventName
        ) {
          eventName = metadataEventName;
          console.log(
            "interactions.js: Extracted eventName from private_metadata:",
            eventName
          );
        }
        
        // Fallback 2: Try to get from callback_id (if we stored it there)
        // Format: createOneTimeEvent:channelId:eventname:incidentType
        if ((eventName == null || eventName === undefined || eventName === "") && callbackParts.length >= 3 && callbackParts[2] && callbackParts[2] !== "") {
          eventName = callbackParts[2];
          console.log("interactions.js: Extracted eventName from callback_id (fallback 2):", eventName);
        }
        
        // Fallback 3: Try to get from initial_value in view blocks
        if ((eventName == null || eventName === undefined || eventName === "") && payload.view.blocks) {
          var eventNameBlock = bot.findViewBlock(
            payload.view.blocks,
            "eventName_block"
          );
          if (eventNameBlock && eventNameBlock.element && eventNameBlock.element.initial_value) {
            eventName = eventNameBlock.element.initial_value;
            console.log("interactions.js: Extracted eventName from initial_value in view blocks (fallback 3):", eventName);
          }
        }
        
        // Fallback 4: Check if template was selected (old logic)
        if ((eventName == null || eventName === undefined || eventName === "") && templateState?.templateChange?.selected_option?.value != "none") {
          var eventNameBlockTpl = bot.findViewBlock(
            payload.view.blocks,
            "eventName_block"
          );
          if (eventNameBlockTpl && eventNameBlockTpl.element && eventNameBlockTpl.element.initial_value) {
            eventName = eventNameBlockTpl.element.initial_value;
            console.log("interactions.js: Extracted eventName from initial_value (fallback 4 - template selected):", eventName);
          }
        }
        
        // Final fallback: If still null, use empty string
        if (eventName == null || eventName === undefined || eventName === "") {
          eventName = "";
          console.log("interactions.js: eventName is null/undefined after all fallbacks, using empty string");
        }
        const isTemplate =
          formData.saveAsTemplate.save_as_template.selected_options.length > 0;
        let isDraft = false;
        let eventObj = [];
        if (draftName != "" && !isTemplate) {
          isDraft = true;
          eventObj =
            teamObj?.details?.incidents?.filter(
              (incident) =>
                (incident.label === draftName ||
                  incident.label === `${draftName} (Recurring Incident)`) &&
                incident.isDraft
            ) || [];
        } else {
          eventObj =
            teamObj?.details?.incidents?.filter(
              (incident) =>
                (incident.label === eventName ||
                  incident.label === `${eventName} (Recurring Incident)`) &&
                !incident.isTemplate &&
                !incident.isDraft
            ) || [];
        }
        if (
          isDraft &&
          eventObj != null &&
          eventObj.length != 0 &&
          eventObj[0].value == null &&
          eventObj[0].value == ""
        ) {
          eventObj.push(await slackapi.getEventDataByName(draftName));
        }
        // console.log(
        //   "checking if the eventobj has value",
        //   teamObj.details.incidents
        // );
        console.log({ eventObj });
        let isDuplicateEvent = !isDraft && eventObj?.length ? true : false;
        let isDuplicateTemplate = false;
        var isTemplateChanged =
          templateState?.templateChange?.selected_option?.value != "none";
        console.log("Step 3 3: " + new Date().toLocaleString());
        const templateNameStateForDup = bot.resolveBlockState(
          formData,
          "templateName"
        );
        const selectedTemplateOption = isTemplateChanged
          ? templateState?.templateChange?.selected_option
          : null;
        // Same name the bot will save (bot.createOneTimeEvent): typed name, else the loaded
        // template's name when editing, else the title.
        const submittedTemplateName =
          templateNameStateForDup?.template?.value ||
          selectedTemplateOption?.text?.text ||
          eventName;
        const templateNameBlockIdForDup = bot.getViewBlockId(
          payload.view.blocks,
          "templateName"
        );
        if (isTemplate) {
          // Was filtering on a teamId property templates don't have, so it never matched.
          isDuplicateTemplate = bot.isDuplicateTemplateName(
            teamObj?.details?.templates,
            submittedTemplateName,
            selectedTemplateOption?.value || null
          );
        }

        if (isTemplate && isDuplicateTemplate) {
          // if same event name already exists then acknowledge with an error
          return Promise.resolve({
            response_action: "errors",
            errors: {
              [templateNameBlockIdForDup]:
                "The Template with the same name already exists! Please enter another template name.",
            },
          });
        } else if (
          (!isTemplate && !isDuplicateEvent) ||
          (isTemplate && !isDuplicateTemplate) ||
          (eventObj.isTemplate && !isTemplate && !isDuplicateEvent) ||
          isDraft
        ) {
          console.log("Step 4 : " + new Date().toLocaleString());
          // Do not await the full save here — Slack closes view_submission after ~3s and
          // shows "We had some trouble connecting" even when the save later succeeds.
          bot
            .createOneTimeEvent(
              payload.user.id,
              channelId,
              payload.view.state.values,
              payload,
              isTemplate,
              isDraft,
              eventObj[0] ? eventObj[0].value : null
            )
            .catch((err) => {
              console.log(
                "Error in createOneTimeEvent:",
                "Error creating one time event: " + new Date().toLocaleString()
              );
              console.log("Error details:", err);
              errorNotifyMailServer.sendEmail(
                err,
                payload.team.id,
                payload.user.id,
                isTemplate
                  ? `An error occurred while saving a template for team ${payload.team.id}.`
                  : `An error occurred while creating one time incident.`
              );
              const botToken =
                teamObj?.details?.companyDetails?.bot_access_token;
              if (botToken && channelId) {
                const slackClient = new WebClient(botToken, slackClientOptions);
                slackClient.chat
                  .postMessage({
                    channel: channelId,
                    text: isTemplate
                      ? ":x: Something went wrong. Your template could not be saved. Please try again later."
                      : ":x: Something went wrong. Your safety check message could not be sent. Please try again later.",
                  })
                  .catch((postErr) =>
                    console.log("Failed to post createOneTimeEvent error:", postErr)
                  );
              }
            });
          return;
        } else {
          // Duplicate-name error should scroll to the Title field
          return Promise.resolve({
            response_action: "errors",
            errors: {
              [eventNameBlockId]:
                "The incident with the same name already exists! Please enter another incident name.",
            },
          });
        }
      } catch (error) {
        console.log("Unexpected error in view submission: " + new Date().toLocaleString());
        console.log("Unexpected error details:", error);
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while creating one time incident.`
        );
        const errBlockId = bot.getViewBlockId(
          payload?.view?.blocks,
          "eventName_block"
        );
        // Return error to prevent popup from closing
        return Promise.resolve({
          response_action: "errors",
          errors: {
            [errBlockId]:
              "Something went wrong. Your safety check message could not be sent. Please try again later.",
          },
        });
      }
    }
  );

  slackInteractions.action(/ViewDashboard:(\w+)/, async (payload, respond) => {
    acknowledge(payload);
    let teamObj = null;
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == payload.team.id;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    else teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
    const reg = /ViewDashboard:(\w+)/;
    const channelId = payload.callback_id.match(reg)[1];
    bot
      .ViewDashboard(
        payload.user.id,
        channelId,
        payload.submission,
        respond,
        payload.team.id,
        null,
        0,
        null,
        false,
        null,
        teamObj?.details?.companyDetails.bot_access_token,
        null,
        "viewIncDetails",
        teamObj
      )
      .catch(console.error);
  });

  slackInteractions.action(/DeleteEvent:(\w+)/, async (payload, respond) => {
    acknowledge(payload);
    let teamObj = null;
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == payload.team.id;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    else teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
    const {
      user_id: adminUserId,
      superUsers,
      bot_access_token: botAccessToken,
    } = teamObj?.details?.companyDetails;
    const reg = /DeleteEvent:(\w+)/;
    const channelId = payload.callback_id.match(reg)[1];

    bot
      .deleteEvent(
        channelId,
        payload.submission,
        payload.team.id,
        payload.user.id,
        botAccessToken,
        null,
        false,
        teamObj
      )
      .catch(console.error);
    return Promise.resolve();
  });

  async function confirmAnnouncement(
    payload,
    respond,
    isRecurrEvent,
    incType,
    teamObj
  ) {
    if (!teamObj)
      teamObj = await bot.handleBotAccess(
        payload.team.id,
        payload.user.id,
        true,
        false,
        false
      );

    originalMsgtext = payload.original_message.text;
    originalMsgAttachment = payload.original_message.attachments;
    
    let reg = /confirmAnnouncement:(\S+)/;
    if (incType == "recurr") {
      reg = /confirmRecurrAnnouncement:(\S+)/;
    }
    let eventId = null;
    const match = payload.callback_id.match(reg);
    if (match && match[1]) {
      eventId = match[1];
    }
    
    // Handle ShowUserBreakdown button click first (before updating message)
    if (payload.actions[0].value && payload.actions[0].value.startsWith("ShowUserBreakdown")) {
      // Extract eventId from button value if not found in callback_id
      if (!eventId && payload.actions[0].value.includes(":")) {
        eventId = payload.actions[0].value.split(":")[1];
      }
      if (eventId) {
        let token = teamObj.details.companyDetails.bot_access_token;
        const slackClient = new WebClient(token, slackClientOptions);
        const breakdownModal = await bot.generateUserBreakdownFromEventData(eventId, teamObj);
        if (breakdownModal) {
          slackClient.views.open({
            trigger_id: payload.trigger_id,
            view: breakdownModal,
          });
        }
      }
      // Don't update the original message for info button
      respond({});
      return;
    }
    
    if (
      payload.actions[0].value !== "DoNothing" &&
      payload.actions[0].value !== "ShowUserList"
    ) {
      originalMsgAttachment[originalMsgAttachment.length - 1].text = "Yes / No";
      delete originalMsgAttachment[originalMsgAttachment.length - 1].actions;
      delete originalMsgAttachment[originalMsgAttachment.length - 1].fallback;
      if (payload.actions[0].value !== "sendToAdmin") {
        delete originalMsgAttachment[originalMsgAttachment.length - 2].actions;
      }
    }
    respond({
      text: originalMsgtext,
      attachments: originalMsgAttachment,
      replace_original: true,
    });
    
    let token = teamObj.details.companyDetails.bot_access_token;
    const slackClient = new WebClient(token, slackClientOptions);
    testForm.title.text = "Recipient list";
    
    if (payload.actions[0].value === "ShowUserList") {
      slackClient.views
        .open({
          trigger_id: payload.trigger_id,
          view: testForm,
        })
        .then(async (res) => {
          await new Promise((r) => setTimeout(r, 1000));
          bot.confirmAnnouncement(
            eventId,
            payload.user.id,
            payload.actions[0].value,
            payload.channel.id,
            payload.team.id,
            isRecurrEvent,
            payload,
            teamObj,
            res.view.id
          );
        });
    } else {
      bot.confirmAnnouncement(
        eventId,
        payload.user.id,
        payload.actions[0].value,
        payload.channel.id,
        payload.team.id,
        isRecurrEvent,
        payload,
        teamObj
      );
    }
  }

  slackInteractions.action(
    /confirmAnnouncement:(\w+)/,
    async (payload, respond) => {
      acknowledge(payload);
      confirmAnnouncement(payload, respond, false, "onetime");
    }
  );

  slackInteractions.action(
    /confirmRecurrAnnouncement:(\w+)/,
    async (payload, respond) => {
      acknowledge(payload);
      confirmAnnouncement(payload, respond, true, "recurr");
    }
  );

  slackInteractions.action(
    { actionId: "ShowUserBreakdown" },
    async (payload, respond) => {
      acknowledge(payload);
      try{

      
      // Extract eventId from button value
      let eventId = null;
      if (payload.actions[0].value && payload.actions[0].value.includes(":")) {
        eventId = payload.actions[0].value.split(":")[1];
      }
      
      if (eventId) {
        let teamObj = null;
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id, true, false, false);
        
        let token = teamObj.details.companyDetails.bot_access_token;
        const slackClient = new WebClient(token, slackClientOptions);
        const breakdownModal = await bot.generateUserBreakdownFromEventData(eventId, teamObj);
        if (breakdownModal) {
          slackClient.views.open({
            trigger_id: payload.trigger_id,
            view: breakdownModal,
          });
        }
      }
      
      respond({});
      return Promise.resolve();}
      catch(ex){
        console.log(ex)
      }
    }
  );

  slackInteractions.action(
    { actionId: /processAnnouncement:(\w+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      const action = payload.actions[0].value.split(":");
      const actionValue = action[0].toLowerCase();
      const eventId = action[1];
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);

      let runAt = null;
      if (action.length == 3 && action[2] != null) {
        runAt = action[2].replace(/#/g, ":");
      }
      console.log("step 1:" + new Date());
      bot.processAnnouncement(
        eventId,
        payload.user.id,
        actionValue,
        respond,
        payload,
        payload.team.id,
        runAt,
        teamObj
      );
      return Promise.resolve();
    }
  );

  slackInteractions.action(/authorize:(\w+)/, async (payload) =>
    bot.initiateAuthorize(payload.user.id)
  );

  slackInteractions.viewSubmission(
    /createRecurrEvent:(\w+)/,
    async (payload) => {
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      const channelId = payload.view.callback_id.split(":")[1];
      let draftName = "";
      if (payload.view.callback_id.split(":").length > 2)
        draftName = payload.view.callback_id.split(":")[2];

      let formData = payload.view.state.values;
      const eventNameState = bot.resolveBlockState(
        formData,
        "eventName_block"
      );
      const templateState = bot.resolveBlockState(formData, "template_block");
      const eventNameBlockId = bot.getViewBlockId(
        payload.view.blocks,
        "eventName_block"
      );

      // Jump to the first required field if missing (Slack scrolls to block_id)
      const submittedEventName = eventNameState?.eventName_action?.value;
      if (isBlankString(submittedEventName)) {
        return Promise.resolve({
          response_action: "errors",
          errors: {
            [eventNameBlockId]: "Name of Incident is required.",
          },
        });
      }

      // If saving as template, template name must be present (when shown)
      const isTemplateSelected =
        formData?.saveAsTemplate?.save_as_template?.selected_options?.length > 0;
      const isTemplateDropdownChanged =
        templateState?.templateChange?.selected_option?.value != "none";
      if (isTemplateSelected && !isTemplateDropdownChanged) {
        const templateNameState = bot.resolveBlockState(
          formData,
          "templateName"
        );
        const templateNameBlockId = bot.getViewBlockId(
          payload.view.blocks,
          "templateName"
        );
        const templateNameValue = templateNameState?.template?.value;
        if (isBlankString(templateNameValue)) {
          return Promise.resolve({
            response_action: "errors",
            errors: {
              [templateNameBlockId]: "Template Name is required.",
            },
          });
        }
      }

      // Same as one-time: don't let channel validation blow the 3s modal timeout.
      if (
        !isTemplateSelected &&
        teamObj?.details?.companyDetails?.bot_access_token &&
        teamObj?.details?.companyDetails?.bot_user_id
      ) {
        let channelAccessValidation = null;
        try {
          channelAccessValidation = await Promise.race([
            validateIncidentChannelSelections(
              formData,
              teamObj.details.companyDetails.bot_access_token,
              teamObj.details.companyDetails.bot_user_id
            ),
            new Promise((resolve) =>
              setTimeout(() => resolve({ timedOut: true }), 1200)
            ),
          ]);
        } catch (validationErr) {
          console.log(
            "validateIncidentChannelSelections failed; continuing submit:",
            validationErr?.message || validationErr
          );
        }
        if (
          channelAccessValidation &&
          !channelAccessValidation.timedOut &&
          hasInaccessibleIncidentChannels(channelAccessValidation)
        ) {
          return Promise.resolve({
            response_action: "update",
            view: applyIncidentChannelAccessWarnings(
              payload.view,
              channelAccessValidation
            ),
          });
        }
      }

      let eventName = eventNameState?.eventName_action?.value;
      if (
        eventName == null &&
        templateState?.templateChange?.selected_option?.value != "none"
      ) {
        var eventNameBlock = bot.findViewBlock(
          payload.view.blocks,
          "eventName_block"
        );
        if (eventNameBlock && eventNameBlock.element) {
          eventName = eventNameBlock.element.initial_value;
        }
      }
      const isTemplate =
        formData.saveAsTemplate.save_as_template.selected_options.length > 0;

      let isDraft = false;
      let eventObj = [];
      if (draftName != "" && !isTemplate) {
        isDraft = true;
        eventObj = await slackapi.getEventDataByName(draftName);
      } else eventObj = await slackapi.getEventDataByName(eventName);

      let isDuplicateEvent = false;
      if (eventObj && !isDraft && eventObj.eventname && !eventObj.isTemplate)
        isDuplicateEvent = true;
      let isDuplicateTemplate = false;
      var isTemplateChanged =
        templateState?.templateChange?.selected_option?.value != "none";
      const templateNameStateForDup = bot.resolveBlockState(
        formData,
        "templateName"
      );
      const selectedTemplateOption = isTemplateChanged
        ? templateState?.templateChange?.selected_option
        : null;
      const submittedTemplateName =
        templateNameStateForDup?.template?.value ||
        selectedTemplateOption?.text?.text ||
        eventName;
      const templateNameBlockIdForDup = bot.getViewBlockId(
        payload.view.blocks,
        "templateName"
      );
      if (isTemplate) {
        isDuplicateTemplate = bot.isDuplicateTemplateName(
          teamObj?.details?.templates,
          submittedTemplateName,
          selectedTemplateOption?.value || null
        );
      }

      if (isTemplate && isDuplicateTemplate) {
        // if same event name already exists then acknowledge with an error
        return Promise.resolve({
          response_action: "errors",
          errors: {
            [templateNameBlockIdForDup]:
              "The Template with the same name already exists! Please enter another template name.",
          },
        });
      } else if (
        (!isTemplate && !isDuplicateEvent) ||
        (isTemplate && !isDuplicateTemplate) ||
        (eventObj.isTemplate && !isTemplate && !isDuplicateEvent) ||
        isDraft
      ) {
        bot
          .createRecurrEvent(
            payload.user.id,
            channelId,
            payload.team.id,
            payload.view.state.values,
            payload,
            isTemplate,
            eventObj.isDraft,
            eventObj.id,
            teamObj
          )
          .catch(console.error);
      } else {
        // Duplicate-name error should scroll to the Title field
        return Promise.resolve({
          response_action: "errors",
          errors: {
            [eventNameBlockId]:
              "The incident with the same name already exists! Please enter another incident name.",
          },
        });
      }
    }
  );

  slackInteractions.viewSubmission(/contactUsForm:(\w+)/, async (payload) => {
    try {
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      const reg = /contactUsForm:(\w+)/;
      const channelId = payload.view.callback_id.match(reg)[1];

      let formData = payload.view.state.values;

      let emailId = formData.email_input_block.email_input_action.value;

      if (emailId) {
        let isEmail = /^[\w-\.]+@([\w-]+\.)+[\w-]{2,4}$/;

        if (isEmail.test(emailId)) {
          bot
            .submitContactUsForm(
              payload.user.id,
              channelId,
              payload.team.id,
              formData,
              teamObj
            )
            .then((feedbackDataObj) =>
              bot.sendFeedbackEmailToAdmin(feedbackDataObj)
            )
            .catch(console.error);
        } else {
          // if it isn’t a valid email, acknowledge with an error
          return Promise.resolve({
            response_action: "errors",
            errors: {
              email_input_block: "Please enter a valid email address",
            },
          });
        }
      }
    } catch (error) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while sending feedback email to admin.`
      );
    }
  });

  slackInteractions.viewSubmission(/settingsForm:(\w+)/, async (payload) => {
    try {
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      const reg = /settingsForm:(\w+)/;
      const channelId = payload.view.callback_id.match(reg)[1];
      let formData = payload.view.state.values;
      if (
        formData.Safe_btn.Safe_text_input_action.value.length > 20 &&
        formData.Assistance_btn.Assistance_text_input_action.value.length > 20
      ) {
        return Promise.resolve({
          response_action: "errors",
          errors: {
            Safe_btn: "Text cannot exceed 20 characters",
            Assistance_btn: "Text cannot exceed 20 characters",
          },
        });
      } else if (formData.Safe_btn.Safe_text_input_action.value.length > 20) {
        return Promise.resolve({
          response_action: "errors",
          errors: {
            Safe_btn: "Text cannot exceed 20 characters",
          },
        });
      } else if (
        formData.Assistance_btn.Assistance_text_input_action.value.length > 20
      ) {
        return Promise.resolve({
          response_action: "errors",
          errors: {
            Assistance_btn: "Text cannot exceed 20 characters",
          },
        });
      } else {
        bot.submitSettingsForm(
          teamObj?.details?.companyDetails?.user_id,
          channelId,
          payload.team.id,
          formData,
          teamObj,
          payload.user.id,
          payload.view?.id
        );
      }
    } catch (error) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving setting form.`
      );
    }
  });

  slackInteractions.viewSubmission(/MessagesForm:(\w+)/, async (payload) => {
    try {
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      const reg = /MessagesForm:(\w+)/;
      const channelId = payload.view.callback_id.match(reg)[1];
      let formData = payload.view.state.values;
      if (
        formData.safetyCheckMsg_block.safetyCheckMsg_action.value.indexOf(
          "<incident_name>"
        ) == -1
      ) {
        return Promise.resolve({
          response_action: "errors",
          errors: {
            safetyCheckMsg_block:
              "Safety check message should contain <incident_name> tag.",
          },
        });
      }
      bot.submitMessagesForm(channelId, payload.team.id, formData, teamObj,payload.user.id);
    } catch (error) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while saving setting form.`
      );
    }
  });

  slackInteractions.action(
    { actionId: /viewRecurringFullReport_action:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        const reg = /viewRecurringFullReport_action:(\S+)/;
        const eventId = payload.actions[0].action_id.match(reg)[1];

        let teamObj = null;
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
        const eventData = await slackapi.getEventData(eventId);
        bot.viewReccurEventDashboard(
          eventData,
          payload.channel.id,
          "full-report",
          respond,
          teamObj
        );
      } catch (error) {
        console.log(error);
      }
    }
  );

  slackInteractions.action(
    { actionId: "dummy-action" },
    async (payload, respond) => {
      return;
    }
  );
  slackInteractions.action(
    { actionId: "manage-license" },
    async (payload, respond) => {
      return;
    }
  );
  slackInteractions.action(
    { actionId: "delete_template" },
    async (payload, respond) => {
      acknowledge(payload);
      var templateState = bot.resolveBlockState(
        payload.view.state.values,
        "template_block"
      );
      var selTemplate = templateState?.templateChange?.selected_option;
      if (selTemplate && selTemplate.value != "none") {
        slackapi.deleteEventData(selTemplate.value).then(async () => {
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          if (teamExists && teamExists.length > 0) {
            teamObj = teamExists[0];
            teamObj.details.templates = teamObj.details.templates.filter(
              (temp) => {
                return temp.value != selTemplate.value;
              }
            );
          } else
            teamObj = await bot.handleBotAccess(
              payload.team.id,
              payload.user.id,
              true,
              true,
              false
            );
          if (payload.view.callback_id.indexOf("createOneTimeEvent") != -1) {
            const reg = /createOneTimeEvent:(\w+)/;
            const channelId = payload.view.callback_id.match(reg)[1];
            bot.displayOneTimeIncidentView(
              payload,
              respond,
              channelId,
              false,
              null,
              false,
              teamObj
            );
          } else {
            const reg = /createRecurrEvent:(\w+)/;
            const channelId = payload.view.callback_id.match(reg)[1];
            bot.displayRecurringIncidentView(
              payload,
              respond,
              channelId,
              false,
              null,
              false,
              teamObj
            );
          }
        });
        return Promise.resolve("Successfully posted the Modal");
      } else {
        // if same event name already exists then acknowledge with an error
        return Promise.resolve("Please select the template.");
      }
    }
  );
  slackInteractions.action(
    { actionId: "delete_draft_attachment" },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        let teamObj = null;
        var teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else
          teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);

        const actionValue = payload.actions?.[0]?.value;
        if (!actionValue) return Promise.resolve(true);

        const [draftEventIdRaw, fileIndexRaw] = actionValue.split(":");
        const draftEventId = draftEventIdRaw;
        const fileIndex = parseInt(fileIndexRaw, 10);
        if (!draftEventId || Number.isNaN(fileIndex)) {
          return Promise.resolve(true);
        }

        let eventData = await slackapi.getEventData(draftEventId);
        if (!eventData) return Promise.resolve(true);

        // eventData.files can be stored as JSON string or array.
        let files = eventData.files;
        if (typeof files === "string") {
          try {
            files = JSON.parse(files);
          } catch (e) {
            files = [];
          }
        }
        if (!Array.isArray(files)) files = [];
        if (fileIndex < 0 || fileIndex >= files.length) {
          return Promise.resolve(true);
        }

        const updatedFiles = files.filter((_, i) => i !== fileIndex);
        const updatedEventData = {
          ...eventData,
          id: draftEventId,
          files: updatedFiles,
          // The template UPDATE branch only changes attachments when asked to; drafts always replace.
          ...(eventData.isTemplate ? { replaceFiles: true } : {}),
        };

        await slackapi.addOrUpdtEventData(updatedEventData);

        const isRecurringForm = String(payload.view?.callback_id || "").startsWith(
          "createRecurrEvent"
        );
        if (eventData.isTemplate || isRecurringForm) {
          // Template being edited, or a recurring form (rebuilding would switch it to one-time):
          // only refresh the attachment rows in the open modal. Rebuilding the
          // whole form could reset the template dropdown / typed values; same block_ids keep them.
          const currentBlocks = JSON.parse(JSON.stringify(payload.view.blocks || []));
          const isAttachmentRow = (b) =>
            b?.block_id === "draft_attachments_header" ||
            String(b?.block_id || "").startsWith("draft_attachment_row_");
          const firstRowIdx = currentBlocks.findIndex(isAttachmentRow);
          const blocks = currentBlocks.filter((b) => !isAttachmentRow(b));
          const previewBlocks = updatedFiles.length
            ? bot.buildDraftAttachmentPreviewBlocks(draftEventId, updatedFiles)
            : [];
          if (previewBlocks.length > 1) {
            const uploadIdx = blocks.findIndex((b) => b?.block_id === "fileInput_block");
            const insertIdx =
              uploadIdx >= 0 ? uploadIdx : firstRowIdx >= 0 ? firstRowIdx : blocks.length;
            blocks.splice(insertIdx, 0, ...previewBlocks);
          }
          await teamObj?.details?.web.views.update({
            view_id: payload.view.id,
            view: {
              type: payload.view.type,
              title: payload.view.title,
              blocks,
              private_metadata: payload.view.private_metadata,
              callback_id: payload.view.callback_id,
              submit: payload.view.submit,
              close: payload.view.close,
            },
          });
          return Promise.resolve(true);
        }

        const channelId = payload.view.callback_id.split(":")[1] || "";
        const incidentType = parseInt(updatedEventData.incidentType, 10) || 1;
        bot.displayOneTimeIncidentView(
          payload,
          respond,
          channelId,
          false,
          updatedEventData,
          false,
          teamObj,
          false,
          incidentType
        );

        return Promise.resolve(true);
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while deleting draft attachment.`
        );
        return Promise.resolve(true);
      }
    }
  );
  slackInteractions.action(
    { actionId: "recurrence_radio_btn_action" },
    async (payload, respond) => {
      acknowledge(payload);
      const isTemplate =
        payload.view.state.values.saveAsTemplate?.save_as_template
          ?.selected_options?.length > 0;
      if (
        payload.actions.length > 0 &&
        payload.actions[0].action_id == "recurrence_radio_btn_action"
      ) {
        try {
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
          else
            teamObj = await bot.handleBotAccess(
              payload.team.id,
              payload.user.id
            );
          if (
            payload.actions[0].selected_option.value.indexOf("recurrence") != -1
          ) {
            const reg = /createOneTimeEvent:(\w+)/;
            const channelId = payload.view.callback_id.match(reg)[1];
            await bot
              .displayRecurringIncidentView(
                payload,
                respond,
                channelId,
                isTemplate,
                null,
                false,
                teamObj
              )
              .then(() => {
                return Promise.resolve("Successfully posted the Modal");
              })
              .catch(console.error);
          } else if (payload.actions[0].selected_option.value == "oneTime") {
            const reg = /createRecurrEvent:(\w+)/;
            const channelId = payload.view.callback_id.match(reg)[1];
            await bot
              .displayOneTimeIncidentView(
                payload,
                respond,
                channelId,
                isTemplate,
                null,
                false,
                teamObj
              )
              .then(() => {
                return Promise.resolve("Successfully posted the Modal");
              })
              .catch(console.error);
          }
        } catch (ex) {
          console.log(ex);
        }
      }
    }
  );
  slackInteractions.action(
    { actionId: /^cityChange(.*)$/ },
    async (payload, respond) => {
      return Promise.resolve("successfull");
    }
  );
  slackInteractions.action(
    { actionId: "countryChange" },
    async (payload, respond) => {
      acknowledge(payload);
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      const channelId = payload.view.callback_id.split(":")[1];
      const templateState = bot.resolveBlockState(
        payload.view.state.values,
        "template_block"
      );
      var templateId =
        templateState?.templateChange?.selected_option?.value;
      let eventData = null;
      // Keep filter context from the selected template, but do not treat this as a
      // template reload (that was wiping Title/Guidance on country change).
      if (templateId && templateId !== "none") {
        eventData = await slackapi.getEventData(templateId);
      }
      //return res.send();
      bot.displayOneTimeIncidentView(
        payload,
        respond,
        channelId,
        false,
        eventData,
        false, // isTemplateChange
        teamObj,
        true // isCountryChange
      );
      return Promise.resolve("Successfully posted the Modal");
    }
  );

  slackInteractions.action(
    { actionId: /^incidentType_action/ },
    async (payload, respond) => {
      acknowledge(payload);
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      if (
        payload.actions.length > 0 &&
        (payload.actions[0].action_id === "incidentType_action" ||
         payload.actions[0].action_id.startsWith("incidentType_action_template_") ||
         payload.actions[0].action_id.startsWith("incidentType_action_load_"))
      ) {
        var incidentType =
          parseInt(payload.actions[0].selected_option.value) || 1; // 1 = Safety Check, 2 = Safety Alert
        const channelId = payload.view.callback_id.split(":")[1];
        const isTemplate =
          payload.view.state.values.saveAsTemplate &&
          payload.view.state.values.saveAsTemplate.save_as_template &&
          payload.view.state.values.saveAsTemplate.save_as_template
            .selected_options &&
          payload.view.state.values.saveAsTemplate.save_as_template
            .selected_options.length > 0;
        bot.displayOneTimeIncidentView(
          payload,
          respond,
          channelId,
          isTemplate,
          null,
          false,
          teamObj,
          false,
          incidentType
        );
        return Promise.resolve("Successfully posted the Modal");
      }
    }
  );

  slackInteractions.action(
    { actionId: "templateChange" },
    async (payload, respond) => {
      acknowledge(payload);
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      if (
        payload.actions.length > 0 &&
        payload.actions[0].action_id == "templateChange"
      ) {
        var templateId = payload.actions[0].selected_option.value;
        const isTemplate =
          payload.view.state.values.saveAsTemplate &&
          payload.view.state.values.saveAsTemplate.save_as_template &&
          payload.view.state.values.saveAsTemplate.save_as_template
            .selected_options &&
          payload.view.state.values.saveAsTemplate.save_as_template
            .selected_options.length > 0;
        if (templateId != "none") {
          // Ignore stale responses if THIS user quickly switches templates in THIS modal.
          // Counter is per modal (view.id): a shared counter let one user's load discard another's.
          if (!bot._templateLoadSeqByView) bot._templateLoadSeqByView = new Map();
          const viewKey = payload.view?.id || payload.user?.id || "unknown";
          const loadSeq = (bot._templateLoadSeqByView.get(viewKey) || 0) + 1;
          bot._templateLoadSeqByView.set(viewKey, loadSeq);
          const selectedTemplateId = templateId;
          slackapi.getEventData(templateId).then((eventData) => {
            if (loadSeq !== bot._templateLoadSeqByView.get(viewKey)) {
              console.log(
                "Ignoring stale template load for",
                selectedTemplateId
              );
              return;
            }
            bot._templateLoadSeqByView.delete(viewKey);
            if (!eventData || !eventData.id) {
              console.log("templateChange: empty eventData for", selectedTemplateId);
              return;
            }
            const channelId = payload.view.callback_id.split(":")[1];
            if (eventData.eventType == "recurring") {
              bot.displayRecurringIncidentView(
                payload,
                respond,
                channelId,
                isTemplate,
                eventData,
                true,
                teamObj
              );
            } else {
              // Pass incidentType from eventData when loading template (1 = Safety Check, 2 = Safety Alert)
              const incidentType = parseInt(eventData.incidentType) || 1;
              bot.displayOneTimeIncidentView(
                payload,
                respond,
                channelId,
                isTemplate,
                eventData,
                true,
                teamObj,
                false,
                incidentType
              );
            }
          });
        }
        return Promise.resolve("Successfully posted the Modal");
      }
    }
  );

  slackInteractions.action(
    { actionId: "save_as_template" },
    async (payload, respond) => {
      acknowledge(payload);
      if (
        payload.actions.length > 0 &&
        payload.actions[0].action_id == "save_as_template"
      ) {
        let func = async () => {
          let isTemplate =
            payload.actions[0].selected_options &&
            payload.actions[0].selected_options.length > 0 &&
            payload.actions[0].selected_options[0].value == "saveAsTemplate";
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
          else teamObj = bot.handleBotAccess(payload.team.id, payload.user.id);
          if (payload.view.callback_id.indexOf("createOneTimeEvent") != -1) {
            // Updated format: createOneTimeEvent:channelId:eventname:incidentType
            // Support both old format (3 parts) and new format (4 parts)
            const callbackParts = payload.view.callback_id.split(":");
            const channelId = callbackParts.length >= 2 ? callbackParts[1] : "";
            // Never reload template eventData here — that re-applies saved guest/fields
            // over the user's current modal edits. Preserve view state via setPreviousValues.
            bot.displayOneTimeIncidentView(
              payload,
              respond,
              channelId,
              isTemplate,
              null,
              false,
              teamObj
            );
          } else {
            const reg = /createRecurrEvent:(\w+)/;
            const channelId = payload.view.callback_id.match(reg)[1];
            // Same as one-time: toggle Template Name only; keep current modal values.
            bot.displayRecurringIncidentView(
              payload,
              respond,
              channelId,
              isTemplate,
              null,
              false,
              teamObj
            );
          }
        };
        func();
        return Promise.resolve("Successfully posted the Modal");
      }
    }
  );
  slackInteractions.action(
    { actionId: "send_to" },
    async (payload, respond) => {
      acknowledge(payload);
    }
  );
  slackInteractions.action(
    { actionId: "useSingleSmsLinkInSms_action" },
    async (payload, respond) => {
      acknowledge(payload);
      return Promise.resolve("success");
    }
  );
  slackInteractions.action(
    { actionId: "send_Reminder" },
    async (payload, respond) => {
      acknowledge(payload);
      const {
        user: { id: userId },
        team: { id: teamId },
        trigger_id: triggerId,
      } = payload;
      const reg = /settingsForm:(\w+)/;
      const channelId = payload.view.callback_id.match(reg)[1];
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);
      const trackedSuperUsers = bot.getSettingsSuperUsers(payload.view?.id);
      const slackSuperUsers =
        payload.view?.state?.values?.superUsers_block?.superusers_select_action
          ?.selected_conversations;
      // Prefer Slack's current view state; tracked is only a fallback.
      const currentSuperUsers = Array.isArray(slackSuperUsers)
        ? slackSuperUsers
        : Array.isArray(trackedSuperUsers)
          ? trackedSuperUsers
          : undefined;
      bot.sendSettingsForm(
        teamId,
        userId,
        channelId,
        triggerId,
        true,
        payload.actions[0].selected_options.length == 1,
        teamObj,
        payload.view.id,
        currentSuperUsers
      );
    }
  );
  slackInteractions.action(
    { actionId: "allowGuestUser_action" },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        let teamObj = null;
        const teamExists = bot.teamDetails?.filter((details) => {
          return details.teamId == payload.team.id;
        });
        if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
        else teamObj = await bot.handleBotAccess(payload.team.id, payload.user.id);

        const isTemplate =
          payload?.view?.state?.values?.saveAsTemplate?.save_as_template
            ?.selected_options?.length > 0;

        // Force the checkbox action's selected_options into view state so the rebuild
        // keeps the checked/unchecked value the user just chose.
        if (payload?.view?.state?.values) {
          const guestSelected = payload.actions?.[0]?.selected_options || [];
          const guestStateKey =
            Object.keys(payload.view.state.values).find((k) =>
              bot.matchesBlockId(k, "allowGuestUser_block")
            ) || "allowGuestUser_block";
          payload.view.state.values[guestStateKey] = {
            ...(payload.view.state.values[guestStateKey] || {}),
            allowGuestUser_action: {
              ...((payload.view.state.values[guestStateKey] || {})
                .allowGuestUser_action || {}),
              selected_options: guestSelected,
            },
          };
        }

        // Do not reload template eventData — preserve current modal values from view state.
        if (payload?.view?.callback_id?.indexOf("createOneTimeEvent") != -1) {
          const callbackParts = payload.view.callback_id.split(":");
          const channelId = callbackParts.length >= 2 ? callbackParts[1] : "";
          bot.displayOneTimeIncidentView(
            payload,
            respond,
            channelId,
            isTemplate,
            null,
            false,
            teamObj
          );
        } else if (payload?.view?.callback_id?.indexOf("createRecurrEvent") != -1) {
          const callbackParts = payload.view.callback_id.split(":");
          const channelId = callbackParts.length >= 2 ? callbackParts[1] : "";
          bot.displayRecurringIncidentView(
            payload,
            respond,
            channelId,
            isTemplate,
            null,
            false,
            teamObj
          );
        }
      } catch (error) {
        console.log("Error updating modal after allowGuestUser_action:", error);
      }
      return Promise.resolve(true);
    }
  );
  slackInteractions.action(
    { actionId: "allowConsultants_action" },
    async (payload, respond) => {
      return Promise.resolve("successfull");
    }
  );
  slackInteractions.action(
    { actionId: "cityChange" },
    async (payload, respond) => {
      return Promise.resolve("successfull");
    }
  );
  slackInteractions.action(
    { actionId: /incidentDashboardAction:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      bot.incidentDashboardAction(payload, respond);
      return Promise.resolve(true);
    }
  );
  slackInteractions.action(
    { actionId: /incidentDashboardActionPopup:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      console.log("Inside incidentDashboardActionPopup", { time: new Date() });
      let token = payload.actions[0].action_id.split(":")[3];
      const slackClient = new WebClient(token, slackClientOptions);
      testForm.title.text = "Incident details";
      slackClient.views
        .open({
          trigger_id: payload.trigger_id,
          view: testForm,
        })
        .then(async (res) => {
          await new Promise((r) => setTimeout(r, 1000));
          let teamObj = null;
          var teamExists = bot.teamDetails?.filter((details) => {
            return details.teamId == payload.team.id;
          });
          console.log("Inside handleIncidentDashboardBtn function", {
            time: new Date(),
            teamExistslength: teamExists?.length,
          });
          if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
          else
            teamObj = await bot.handleBotAccess(
              payload.team.id,
              payload.user.id,
              true,
              true,
              true
            );
          handleIncidentDashboardBtn(payload, respond, teamObj, res.view.id);
        });
      return Promise.resolve(true);
    }
  );
  async function handleIncidentDashboardBtn(payload, respond, teamObj, viewId) {
    const {
      channel: { id: channelId },
      user: { id: userId },
      team: { id: teamId },
      trigger_id: triggerId,
    } = payload;
    console.log("Opening the test model now", {
      time: new Date(),
    });

    console.log("Completed opening the test model ", {
      time: new Date(),
    });
    await new Promise((r) => setTimeout(r, 2000));
    const log = bot.getLogObj();
    let companyData = teamObj?.details?.companyDetails;
    const botAccessToken = companyData.bot_access_token;
    const actionValue = payload.actions[0].value.split("__")[0];
    const eventName = payload.actions[0].value.split("__")[1];
    const eventTimezone = payload.actions[0].value.split("__")[2];
    const eventId = payload.actions[0].action_id.match(
      /incidentDashboardActionPopup:(\S+)/
    )[1];
    const formData = { IncidentList: eventId };
    bot.ViewDashboardStatusByType(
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
      eventName,
      teamObj,
      viewId,
      eventTimezone
    );
  }
  async function handleIncidentDetailsPagination(
    payload,
    respond,
    paginationAction
  ) {
    acknowledge(payload);
    try {
      let teamObj = null;
      var teamExists = bot.teamDetails?.filter((details) => {
        return details.teamId == payload.team.id;
      });
      if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
      else
        teamObj = await bot.handleBotAccess(
          payload.team.id,
          payload.user.id,
          true,
          true,
          true
        );

      await bot.refreshIncidentDetailsModal(payload, teamObj, paginationAction);
      return Promise.resolve(true);
    } catch (error) {
      errorNotifyMailServer.sendEmail(
        error,
        "",
        "",
        `An error occurred while paginating incident details.`
      );
      return Promise.resolve(true);
    }
  }
  slackInteractions.action(
    { actionId: /^incidentDetailsShowMore:/ },
    async (payload, respond) => {
      return handleIncidentDetailsPagination(payload, respond, "showMore");
    }
  );
  slackInteractions.action(
    { actionId: /^incidentDetailsShowAll:/ },
    async (payload, respond) => {
      return handleIncidentDetailsPagination(payload, respond, "showAll");
    }
  );
  slackInteractions.action(
    { actionId: /^incidentDetailsShowLess:/ },
    async (payload, respond) => {
      return handleIncidentDetailsPagination(payload, respond, "showLess");
    }
  );
  slackInteractions.action(
    { actionId: /copyIncident:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        handleCopyIncident(payload, respond, "Copy Incident");
        return Promise.resolve(true);
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while copy incident.`
        );
      }
    }
  );
  async function handleCopyIncident(payload, respond, loadingText) {
    const {
      channel: { id: channelId },
      user: { id: userId },
      team: { id: teamId },
      trigger_id: triggerId,
    } = payload;
    let teamObj = null;
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == payload.team.id;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    else teamObj = await bot.handleBotAccess(teamId, userId, true, true, true);
    testForm.title.text = loadingText;
    teamObj?.details?.web.views
      .open({
        trigger_id: triggerId,
        view: testForm,
        channel: channelId,
      })
      .then(async (res) => {
        await new Promise((r) => setTimeout(r, 3000));
        const {
          channel: { id: channelId },
          user: { id: userId },
          team: { id: teamId },
          trigger_id: triggerId,
        } = payload;
        const reg = /copyIncident:(\S+)/;
        const eventId = payload.actions[0].action_id.match(reg)[1];
        await bot.copyIncident(
          eventId,
          userId,
          channelId,
          triggerId,
          teamId,
          payload,
          teamObj,
          res.view.id
        );
      });
  }
  slackInteractions.action(
    { actionId: /editIncident:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        handleEditIncident(payload, respond, "Edit Incident");
        return Promise.resolve(true);
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while edit incident.`
        );
      }
    }
  );
  async function handleEditIncident(payload, respond, loadingText) {
    const {
      channel: { id: channelId },
      user: { id: userId },
      team: { id: teamId },
      trigger_id: triggerId,
    } = payload;
    let teamObj = null;
    var teamExists = bot.teamDetails?.filter((details) => {
      return details.teamId == payload.team.id;
    });
    if (teamExists && teamExists.length > 0) teamObj = teamExists[0];
    else teamObj = await bot.handleBotAccess(teamId, userId);

    const reg = /editIncident:(\S+)/;
    const eventId = payload.actions[0].action_id.match(reg)[1];
    testForm.title.text = loadingText;
    teamObj?.details?.web.views
      .open({
        trigger_id: triggerId,
        view: testForm,
        channel: channelId,
      })
      .then(async (res) => {
        await new Promise((r) => setTimeout(r, 3000));
        await bot.editIncident(
          eventId,
          userId,
          channelId,
          triggerId,
          teamId,
          payload,
          teamObj,
          res.view.id
        );
      });
  }
  slackInteractions.action(
    { actionId: /closeOrOpenIncident:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        handleCloseReopenIncident(payload, respond);
        return true;
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while open or close incident.`
        );
      }
    }
  );
  async function handleCloseReopenIncident(payload, respond) {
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
    else teamObj = bot.handleBotAccess(teamId, userId);

    const actionValue = payload.actions[0].value.split("_")[0];
    const eventname = payload.actions[0].value.split("_")[1];
    let isIncidentClosed = false;
    if (actionValue == "closeIncident") {
      isIncidentClosed = true;
    }

    const reg = /closeOrOpenIncident:(\S+)/;
    const eventId = payload.actions[0].action_id.match(reg)[1];
    bot.closeOrOpenIncident(
      payload,
      eventId,
      channelId,
      isIncidentClosed,
      eventname,
      teamObj
    );
  }
  slackInteractions.action(
    { actionId: /ResendIncident:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        handleResendIncident(payload, respond);
        return Promise.resolve();
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while open or close incident.`
        );
      }
    }
  );
  async function handleResendIncident(payload, resend) {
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
      (mr) => mr.INC_ID == eventData.incId && !mr.RESPONSE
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
        teamObj
      );

      // Batch trial quota for SMS resend (avoid per-user API calls).
      const company = teamObj?.details?.companyDetails || {};
      const smsCandidates = incResponses.filter(
        (ir) => ir.USR_ID.indexOf("External") !== -1 && ir.USR_PHONE && ir.USR_PHONE !== ""
      );
      let allowedSms = smsCandidates.length;
      const isTrialTeam = !company?.subscriptionEndDate;
      const quotaTeamId = company?.team_id || teamId;
      if (isTrialTeam && quotaTeamId && smsCandidates.length > 0) {
        try {
          const quota = await slackapi.consumeTrialSmsQuotaBatch(
            quotaTeamId,
            smsCandidates.length,
            eventId,
            userId
          );
          allowedSms = Math.max(
            0,
            Math.min(smsCandidates.length, quota?.allowedCount  ?? 0)
          );

          if (allowedSms < smsCandidates.length) {
            await teamObj?.details?.web.chat.postMessage({
              token: company?.bot_access_token,
              channel: channelId,
              text: `Trial SMS limit reached — only the first ${allowedSms} SMS will be sent. Subscribe to re-enable unlimited SMS.`,
            });
          }
        } catch (quotaErr) {
          console.log("Resend batch quota check failed:", quotaErr);
          allowedSms = smsCandidates.length; // fail open
        }
      }

      let smsSentSoFar = 0;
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
              ""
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
              ""
            );
          } else if (ir.USR_PHONE && ir.USR_PHONE != "") {
            if (smsSentSoFar < allowedSms) {
              smsSentSoFar++;
              bot.sendSMSToUser(
                ir.USR_PHONE,
                eventData.eventname,
                teamObj.details.companyDetails,
                eventId,
                userId,
                { skipQuotaCheck: true }
              );
            } else {
              slackapi.saveAllTypeQuerylogs(
                userId,
                "SMS",
                "",
                eventId,
                "TRIAL_SMS_LIMIT_REACHED",
                "Manual_Resend",
                "",
                eventData.eventname,
                "",
                ""
              );
            }
          }
        } catch (err) {
          console.log({ err });
          errorNotifyMailServer.sendEmail(
            err,
            teamObj.details.companyDetails.team_name,
            teamObj.details.userId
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
  }
  slackInteractions.action(
    { actionId: /exportIncident:(\S+)/ },
    async (payload, respond) => {
      acknowledge(payload);
      try {
        handleexportIncident(payload, respond);
        return Promise.resolve();
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while open or close incident.`
        );
      }
    }
  );
  function parseDate(dateStr) {
    return dateStr ? new Date(dateStr) : new Date(0);
  }
  async function handleexportIncident(payload, resend) {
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
    const reg = /exportIncident:(\S+)/;
    const eventId = payload.actions[0].action_id.match(reg)[1];
    const eventTimezone = payload.actions[0].value.split(":_:")[2];
    let eventData = await slackapi.getEventDataForExport(eventId);
    try {
      var xlsx = require("node-xlsx");

      let companyData = teamObj?.details?.companyDetails;
      console.log(companyData);
      const slackToken = companyData.bot_access_token;
      const workbook = new ExcelJS.Workbook();
      let evData = eventData.Table[0];
      
      // Get the incident ID to filter members for this specific incident
      // Use eventId (which is the incident ID) as primary, fallback to evData fields
      const incidentId = eventId || evData.INC_ID || evData.incId;
      
      // Filter and deduplicate: only include members for this specific incident
      // Remove duplicates based on member name (MEMBER_RESPONDED) or user ID (USR_ID)
      const seenMembers = new Set();
      const filteredTable = eventData.Table.filter((data) => {
        // Skip entries without member information
        if (!data.MEMBER_RESPONDED && !data.USR_ID) {
          return false;
        }
        
        // Filter by incident ID if available (convert to string for comparison)
        if (incidentId && data.INC_ID) {
          const dataIncId = data.INC_ID.toString();
          const filterIncId = incidentId.toString();
          if (dataIncId !== filterIncId) {
            return false;
          }
        }
        
        // Remove duplicates based on member name or user ID
        const memberKey = (data.MEMBER_RESPONDED || data.USR_ID || '').toString().trim();
        if (!memberKey || seenMembers.has(memberKey)) {
          return false;
        }
        seenMembers.add(memberKey);
        return true;
      });
      
      console.log(`Export: Original table size: ${eventData.Table.length}, Filtered table size: ${filteredTable.length}, Incident ID: ${incidentId}`);
      
      // Use filtered data instead of original
      eventData.Table = filteredTable;
      
      const worksheet1 = workbook.addWorksheet(
        `${evData.CREATED_BY}_${moment(evData.CREATED_DATE)
          .tz(eventTimezone)
          .format("M-D-yyyy")}`
      );
      
      // Get incident type from evData (check multiple possible field names)
      const incidentType = evData.INCIDENT_TYPE || evData.incidentType || evData.INCIDENTTYPE || 1;
      const isSafetyCheck = incidentType === 1 || incidentType == 1;
      
      // Sort data based on incident type
      if (isSafetyCheck) {
        // For Safety Check (type 1): sort by response value
        eventData.Table.sort((a, b) => {
          if (a.RESPONSE_VALUE === false && b.RESPONSE_VALUE !== false) return -1;
          if (a.RESPONSE_VALUE !== false && b.RESPONSE_VALUE === false) return 1;
          if (a.RESPONSE_VALUE === true && b.RESPONSE_VALUE === null) return -1;
          if (a.RESPONSE_VALUE === null && b.RESPONSE_VALUE === true) return 1;

          // If RESPONSE_VALUE is the same, sort by RESPONSE_UPDATED_AT (latest date first)
          return (
            parseDate(b.RESPONSE_UPDATED_AT) - parseDate(a.RESPONSE_UPDATED_AT)
          );
        });
      } else {
        // For other types: sort by delivery status and member name
        eventData.Table.sort((a, b) => {
          const aDelivered = a.MESSAGE_DELIVERED === 1 || a.MESSAGE_DELIVERED === true;
          const bDelivered = b.MESSAGE_DELIVERED === 1 || b.MESSAGE_DELIVERED === true;
          if (!aDelivered && bDelivered) return -1;
          if (aDelivered && !bDelivered) return 1;
          // If same delivery status, sort by member name
          return (a.MEMBER_RESPONDED || "").localeCompare(b.MEMBER_RESPONDED || "");
        });
      }
      
      worksheet1.name = `${evData.CREATED_BY}`;
      
      // Set columns based on incident type
      if (isSafetyCheck) {
        // For Safety Check (type 1): show all columns
        worksheet1.columns = [
          {
            header: "",
            key: "SrNo",
            width: 5,
            type: "int",
          },
          {
            header: "Team members",
            key: "memberResponded",
            width: 30,
            type: "string",
          },
          {
            header: "Response",
            key: "response",
            width: 25,
            type: "string",
          },
          {
            header: "Responded on",
            key: "respondedOn",
            width: 25,
            type: "string",
          },
        ];
      } else {
        // For other types (not 1): only show Team members and Delivery status
        worksheet1.columns = [
          {
            header: "",
            key: "SrNo",
            width: 5,
            type: "int",
          },
          {
            header: "Team members",
            key: "memberResponded",
            width: 30,
            type: "string",
          },
          {
            header: "Delivery status",
            key: "deliveryStatus",
            width: 25,
            type: "string",
          },
        ];
      }
      
      eventData.Table.map((data, i) => {
        if (isSafetyCheck) {
          // For Safety Check (type 1): use existing logic
          worksheet1.addRow({
            SrNo: i + 1,
            memberResponded: data.MEMBER_RESPONDED,
            response: data.RESPONSE
              ? data.RESPONSE_VALUE
                ? companyData.safe_btn_text
                  ? companyData.safe_btn_text
                  : "I am safe"
                : companyData.assistance_btn_txt
                ? companyData.assistance_btn_txt
                : "I need assistance"
              : "Not Responded",
            respondedOn: data.RESPONSE_UPDATED_AT
              ? moment(data.RESPONSE_UPDATED_AT)
                  .tz(eventTimezone)
                  .format("M/D/yyyy h:mm A")
              : "",
          });
          const lastRow = worksheet1.lastRow;
          if (data.RESPONSE) {
            let color = data.RESPONSE_VALUE ? "FF00B050" : "FFFF0000";
            lastRow.eachCell((cell) => {
              if (cell.col > 1) {
                cell.fill = {
                  type: "pattern",
                  pattern: "solid",
                  fgColor: { argb: color },
                };
              }
            });
          }
        } else {
          // For other types (not 1): only show Team members and Delivery status
          const messageDelivered = data.MESSAGE_DELIVERED === 1 || data.MESSAGE_DELIVERED === true || data.MESSAGE_DELIVERED === "1";
          const deliveryStatus = messageDelivered ? "Delivered" : "Not Delivered";
          
          worksheet1.addRow({
            SrNo: i + 1,
            memberResponded: data.MEMBER_RESPONDED,
            deliveryStatus: deliveryStatus,
          });
        }
      });
      const timestampInSeconds = Math.floor(Date.now() / 1000); // Returns the current timestamp in seconds
      console.log(timestampInSeconds);
      await workbook.xlsx.writeFile(
        __dirname +
          `/lib/Export/${eventData.Table[0].INC_NAME}_${timestampInSeconds}.xlsx`
      );
      const dataDirPath1 = path.join(
        __dirname +
          `/lib/Export/${eventData.Table[0].INC_NAME}_${timestampInSeconds}.xlsx`
      );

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
        }
      );

      if (!getUploadUrlResponse.data.ok) {
        console.error("Failed to get upload URL:", getUploadUrlResponse.data);
        throw new Error(getUploadUrlResponse.data.error || "Failed to get upload URL");
      }

      const { upload_url, file_id } = getUploadUrlResponse.data;
      
      if (!upload_url || !file_id) {
        console.error("Invalid response from getUploadURLExternal:", getUploadUrlResponse.data);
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
      if (!channelId || (!channelId.startsWith('C') && !channelId.startsWith('G') && !channelId.startsWith('D'))) {
        console.error("Invalid channel_id:", channelId);
        throw new Error("Invalid channel ID format");
      }

      const completeUploadResponse = await axios.post(
        "https://slack.com/api/files.completeUploadExternal",
        {
          files: [
            {
              id: file_id,
              title: `Incident Export - ${eventData.Table[0].INC_NAME}`,
            },
          ],
          channel_id: channelId,
          initial_comment:
            "Here is the spreadsheet containing details for the Incident - " +
            eventData.Table[0].INC_NAME,
        },
        {
          headers: {
            Authorization: `Bearer ${slackToken}`,
            "Content-Type": "application/json; charset=utf-8",
          },
        }
      );

      if (completeUploadResponse.data.ok) {
        console.log("File uploaded successfully:", file_id);
      } else {
        console.error("Failed to complete upload:", completeUploadResponse.data);
        throw new Error(completeUploadResponse.data.error || "Failed to complete upload");
      }
      console.log("enter in export");
    } catch (err) {
      console.log(err);
    }
  }
  slackInteractions.action(
    { actionId: /deleteIncident:(\S+)/ },
    async (payload, respond) => {
      console.log("inside deleteIncident", new Date());
      acknowledge(payload);
      try {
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
        const reg = /deleteIncident:(\S+)/;
        const eventId = payload.actions[0].action_id.match(reg)[1];
        // const isDeleted = await bot.deleteEvent(channelId, null, eventId, true);
        slackapi.deleteEventData(eventId);

        const ts = payload.message.ts;
        let eventIndex = 0;
        const blockPrevNext = payload.message.blocks.find(
          (b) => b.block_id == "block_previous_next"
        );
        if (blockPrevNext != null && blockPrevNext.elements.length > 0) {
          const btnObj = blockPrevNext.elements[0];
          if (btnObj.value == "previousIncident") {
            eventIndex = Number(btnObj.action_id.split(":")[1]) + 2;
          } else {
            eventIndex = Number(btnObj.action_id.split(":")[1]) - 2;
          }
        }
        bot.ViewDashboard(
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
          teamObj?.details?.companyDetails?.bot_access_token,
          null,
          "viewIncDetails",
          teamObj
        );
      } catch (error) {
        errorNotifyMailServer.sendEmail(
          error,
          "",
          "",
          `An error occurred while deleting incident.`
        );
      }
      return true;
    }
  );
};

async function acknowledge(payload) {
  try {
    axios
      .post(payload.response_url, {})
      .then(() => {
        console.log("Finished the acknowledge", { finishedDate: new Date() });
      })
      .catch((err) => {
        console.log("got error in ackowledge - expected.");
      });
  } catch (ex) {
    console.log("got issue");
  }
}
module.exports.listenForInteractions = listenForInteractions;
