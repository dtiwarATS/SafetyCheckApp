const slackapi = require("../lib/api.js");

// Helper function to split array into batches
function chunkArray(array, batchSize) {
  const batches = [];
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize));
  }
  return batches;
}

// Main function to sync Slack data (channels + members) to your database
async function syncSlackData() {
  console.log("Fetching all teams...");

  // Fetch all teams stored in our system (each team has a Slack token)
  const allTeams = await slackapi.getAllTeams();

  // If no teams found, log and exit
  if (!allTeams || allTeams.length === 0) {
    console.log("❌ No teams found");
    return;
  }

  // Loop through each team
  for (const team of allTeams) {
    const TEAM_ID = team.teamId; // Our internal team ID
    const BOT_TOKEN = team.accesstoken; // Slack Bot token for API calls

    console.log("\n============================================");
    console.log("Processing team: ", TEAM_ID);
    console.log("============================================");

    // ----------------------------------------------------------
    // 1️⃣ Fetch all Slack channels for this team (public + private)
    // ----------------------------------------------------------
    let slackChannels = [];
    try {
      // Fetch all channels with pagination support
      // types parameter: "public_channel,private_channel" to get both public and private channels
      let cursor = "";
      while (true) {
        const url =
          "https://slack.com/api/conversations.list?types=public_channel,private_channel" +
          (cursor ? `&cursor=${cursor}` : "");

        const res = await fetch(url, {
          method: "GET",
          headers: { Authorization: `Bearer ${BOT_TOKEN}` }, // Bearer token auth
        });

        const json = await res.json();

        if (!json.ok) {
          console.log("Slack API Error:", json.error);
          break;
        }

        slackChannels.push(...(json.channels || [])); // Extract channels or empty array

        // Pagination: break if no next cursor
        cursor = json.response_metadata?.next_cursor;
        if (!cursor) break;
      }

      // Filter out archived channels
      const totalFetched = slackChannels.length;
      slackChannels = slackChannels.filter((ch) => !ch.is_archived);
      const archivedCount = totalFetched - slackChannels.length;

      console.log(`Fetched ${totalFetched} total channels (public + private)`);
      if (archivedCount > 0) {
        console.log(`  → Excluded ${archivedCount} archived channels`);
      }
      console.log(`  → Processing ${slackChannels.length} active channels`);
    } catch (error) {
      console.log("Slack channels fetch error:", error);
      continue; // Skip this team if Slack API fails
    }

    // Extract only channel IDs for later use
    const slackChannelIds = slackChannels.map((ch) => ch.id);

    // ----------------------------------------------------------
    // 🔥 DELETE channels from DB that no longer exist in Slack
    // ----------------------------------------------------------
    if (slackChannelIds.length > 0) {
      await slackapi.deleteMissingChannels(TEAM_ID, slackChannelIds);
    } else {
      console.log("⚠️ Skipping deleteMissingChannels — no Slack channels fetched");
    }

    // ----------------------------------------------------------
    // Prepare payload for bulk insert/update in DB
    // ----------------------------------------------------------
    const channelPayload = slackChannels.map((ch) => ({
      team_id: TEAM_ID,
      channel_id: ch.id,
      channel_name: ch.name,
      is_private: ch.is_private,
      is_archived: ch.is_archived,
    }));

    // ----------------------------------------------------------
    // 2️⃣ BULK INSERT / UPDATE channels in DB
    //    - If more than 50 channels → process in batches
    //    - Otherwise → send all in a single request
    // ----------------------------------------------------------
    let channelBulkResult = [];

    if (channelPayload.length > 50) {
      const BATCH_SIZE = 50;
      const channelBatches = chunkArray(channelPayload, BATCH_SIZE);

      console.log(
        `Processing ${channelPayload.length} channels in ${channelBatches.length} batch(es) (${BATCH_SIZE} per batch)...`,
      );

      for (let i = 0; i < channelBatches.length; i++) {
        console.log(
          `  → Processing batch ${i + 1}/${channelBatches.length} (${channelBatches[i].length} channels)`,
        );
        const batchResult = await slackapi.insertOrUpdateChannel(
          channelBatches[i],
        );

        if (batchResult && Array.isArray(batchResult)) {
          channelBulkResult.push(...batchResult);
        } else {
          console.log(`⚠️ Batch ${i + 1} failed for team: ${TEAM_ID}`);
        }
      }
    } else {
      console.log(
        `Processing ${channelPayload.length} channels in a single batch...`,
      );
      const batchResult = await slackapi.insertOrUpdateChannel(channelPayload);

      if (batchResult && Array.isArray(batchResult)) {
        channelBulkResult.push(...batchResult);
      } else {
        console.log(
          "⚠️ Channel insert in single batch failed for team:",
          TEAM_ID,
        );
      }
    }

    // If bulk insert/update failed, log warning and skip this team
    if (!channelBulkResult || channelBulkResult.length === 0) {
      console.log("⚠️ Bulk channel insert failed for team:", TEAM_ID);
      console.log("Result type:", typeof channelBulkResult, "Value:", channelBulkResult);
     continue;
    }

    // Map Slack channel ID → DB team_channel_id for later use
    const channelIdMap = {};
    for (const c of channelBulkResult) {
      if (c && c.channel_id && c.team_channel_id) {
        channelIdMap[c.channel_id] = c.team_channel_id;
      }
    }
 const channelIdMapdata = {};
    for (const c of channelBulkResult) {
      if (c && c.channel_id && c.team_channel_id) {
        channelIdMapdata[c.team_channel_id] = c.channel_id;
      }
    }
    // ----------------------------------------------------------
    // 3️⃣ Fetch existing channel members from DB for comparison
    // ----------------------------------------------------------
    const teamChannelIds = Array.from(
      new Set(Object.values(channelIdMapdata).filter((value) => !!value)),
    );

    let existingChannelUsers = [];
    let existingMembersByChannel = {}; // { team_channel_id: Set(user_id) }

    try {
      if (teamChannelIds.length > 0) {
        existingChannelUsers = await slackapi.getTeamChannelUsers(
          TEAM_ID,
          teamChannelIds,
        );
      }
    } catch (err) {
      console.log(
        "⚠️ getTeamChannelUsers failed for team:",
        TEAM_ID,
        "error:",
        err,
      );
      existingChannelUsers = [];
    }

    if (Array.isArray(existingChannelUsers) && existingChannelUsers.length > 0) {
      for (const userMeta of existingChannelUsers) {
        const teamChannelId = userMeta?.team_channel_id || userMeta?.channel_id;
        const userId = userMeta?.user_id || userMeta?.slack_user_id;
        if (!teamChannelId || !userId) continue;

        if (!existingMembersByChannel[teamChannelId]) {
          existingMembersByChannel[teamChannelId] = new Set();
        }
        existingMembersByChannel[teamChannelId].add(userId);
      }
    }

    // ----------------------------------------------------------
    // 4️⃣ Fetch all channel members from Slack and diff vs DB
    // ----------------------------------------------------------
    let channelMembersPayload = []; // Payload to insert/update members in DB
    let memberMapForDeleteCheck = {}; // Used to delete removed members

    for (const ch of slackChannels) {
      console.log("→ Channel:", ch.name);

      let members = [];
      let cursor = "";

      try {
        // Keep fetching until no more pages
        while (true) {
          const url =
            "https://slack.com/api/conversations.members?channel=" +
            ch.id +
            (cursor ? `&cursor=${cursor}` : "");

          const res = await fetch(url, {
            method: "GET",
            headers: { Authorization: `Bearer ${BOT_TOKEN}` },
          });

          const json = await res.json();

          if (!json.ok) {
            console.log("Slack API Error:", json.error);
            break;
          }

          members.push(...json.members);

          // Pagination: break if no next cursor
          cursor = json.response_metadata?.next_cursor;
          if (!cursor) break;
        }
      } catch (error) {
        console.log("Slack member fetch error:", error);
        continue;
      }

      console.log(`Fetched ${members.length} members for channel ${ch.name}`);

      const TEAM_CHANNEL_ID = channelIdMap[ch.id];
      if (!TEAM_CHANNEL_ID) {
        console.log("❌ Missing TEAM_CHANNEL_ID for:", ch.id);
        continue;
      }

      const existingMembersSet =
        existingMembersByChannel[ch.id] ||
        new Set(); // members already in DB
      const slackMembersSet = new Set(members); // members currently in Slack

      const membersToInsert = [];
      const membersToDelete = [];

      // Members present in Slack but not in DB → need to INSERT
      for (const slackUserId of slackMembersSet) {
        if (!existingMembersSet.has(slackUserId)) {
          membersToInsert.push(slackUserId);
        }
      }

      // Members present in DB but no longer in Slack → need to DELETE
      for (const dbUserId of existingMembersSet) {
        if (!slackMembersSet.has(dbUserId)) {
          membersToDelete.push(dbUserId);
        }
      }

      if (membersToDelete.length > 0) {
        memberMapForDeleteCheck[TEAM_CHANNEL_ID] = membersToDelete;
      }

      for (const slackUserId of membersToInsert) {
        channelMembersPayload.push({
          team_channel_id: TEAM_CHANNEL_ID,
          slack_user_id: slackUserId,
          team_id: TEAM_ID,
        });
      }
    }

    // ----------------------------------------------------------
    // 🔥 DELETE removed channel users in DB
    // ----------------------------------------------------------
    // Sends dictionary { team_channel_id: [userIds] } to backend
    await slackapi.deleteMissingChannelUsers(memberMapForDeleteCheck);

    // ----------------------------------------------------------
    // 4️⃣ BULK INSERT / UPDATE channel users in DB (in batches)
    // ----------------------------------------------------------
    // Use fixed batch size instead of percentage to avoid large batches
    const MEMBER_BATCH_SIZE = 50; // Fixed batch size to prevent timeouts
    const memberBatches = chunkArray(channelMembersPayload, MEMBER_BATCH_SIZE);
    let allBatchesSuccessful = true;

    console.log(`Processing ${channelMembersPayload.length} channel members in ${memberBatches.length} batch(es) (${MEMBER_BATCH_SIZE} per batch)...`);
    
    for (let i = 0; i < memberBatches.length; i++) {
      console.log(`  → Processing batch ${i + 1}/${memberBatches.length} (${memberBatches[i].length} members)`);
      const batchResult = await slackapi.insertOrUpdateChannelUser(memberBatches[i]);
      
      if (!batchResult || !batchResult.success) {
        console.log(`⚠️ Member batch ${i + 1} failed for team: ${TEAM_ID}`);
        allBatchesSuccessful = false;
      }
      
      // Add delay between batches to avoid overwhelming the server (except for the last batch)
      if (i < memberBatches.length - 1) {
        const delayMs = 1000; // 1 second delay between batches
        console.log(`  → Waiting ${delayMs}ms before next batch...`);
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }

    // Log success or failure
    if (!allBatchesSuccessful) {
      console.log("⚠️ Some bulk channel-user inserts failed for team:", TEAM_ID);
    } else {
      console.log("✔ Members synced for team:", TEAM_ID);
    }
  }

  console.log("\n✔ Slack Sync Finished Successfully");
}

// Execute the main sync function
syncSlackData().catch((err) => console.error(err));
