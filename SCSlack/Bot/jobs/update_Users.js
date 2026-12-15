const { parentPort } = require("worker_threads");
const axios = require("axios");
const sendIntegrationStatusEmail = require("../lib/sendEmail.js");
const MailServer = require("../lib/mailServer.js");
const errorNotifyMailServer = new MailServer("html", false);
const slackapi = require("../lib/api.js");

const CHUNK_SIZE = 100;
const EMAIL_RECIPIENTS =
  "dtiwari@ats360.com;npingale@ats360.com;dtiwari@ats360.com";

const buildEmailHtml = (title, statusColor, statusLabel, bodyRows) => {
  const rows = bodyRows
    .map(
      (r) => `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#555;font-size:14px;white-space:nowrap;">${r.label}</td>
      <td style="padding:8px 12px;border-bottom:1px solid #eee;font-size:14px;">${r.value}</td>
    </tr>`,
    )
    .join("");

  return `
<div style="font-family:Segoe UI,Arial,sans-serif;max-width:640px;margin:0 auto;">
  <div style="background:${statusColor};padding:16px 20px;border-radius:8px 8px 0 0;">
    <h2 style="margin:0;color:#fff;font-size:18px;">${title}</h2>
    <span style="color:#fff;font-size:13px;font-weight:600;">${statusLabel}</span>
  </div>
  <div style="border:1px solid #e0e0e0;border-top:none;border-radius:0 0 8px 8px;padding:4px 0;">
    <table style="width:100%;border-collapse:collapse;">${rows}</table>
  </div>
</div>`;
};

const FOOTER_HTML = `<p style="color:#999;font-size:12px;margin-top:16px;border-top:1px solid #eee;padding-top:12px;">This is an automated message from ${process.env.APP_NAME || "SafetyBot"}.</p>`;

const buildTeamSummaryHtml = (teamResults) => {
  if (!teamResults.length)
    return `<p style='color:#888;'>No teams processed.</p>${FOOTER_HTML}`;

  return (
    teamResults
      .map((t) => {
        const hasError = !!t.error;
        const hasFailures = (t.failures ?? 0) > 0;
        const isMatch = !!t.isMatch;
        const isFail = !isMatch || hasFailures;

        const badgeColor = hasError ? "#dc3545" : isFail ? "#dc3545" : "#28a745";
        const badgeText = hasError ? "ERROR" : isFail ? "FAIL" : "SUCCESS";

        let detail = "";
        if (hasError) {
          detail = `<div style="color:#dc3545;font-size:13px;margin-top:4px;">${t.error}</div>`;
        } else {
          const slackActiveCount = t.slackActiveCount ?? 0;
          const dbActiveCount = t.dbActiveCount ?? 0;
          const missingInDbCount = t.missingInDbCount ?? 0;
          const missingInSlackCount = t.missingInSlackCount ?? 0;

          detail = `
            <div style="font-size:13px;margin-top:4px;">
              <span style="color:#17a2b8;">Slack(active): <b>${slackActiveCount}</b></span>
              &nbsp;|&nbsp;
              <span style="color:#6c757d;">DB(active): <b>${dbActiveCount}</b></span>
            </div>`;

          if (!isMatch) {
            detail += `
              <div style="color:#dc3545;font-size:12px;margin-top:4px;">
                Missing in DB: <b>${missingInDbCount}</b>
                &nbsp;|&nbsp;
                Missing in Slack: <b>${missingInSlackCount}</b>
              </div>`;
          }

          if (hasFailures) {
            detail += `
              <div style="color:#dc3545;font-size:12px;margin-top:4px;">
                Update failures: <b>${t.failures}</b>
              </div>`;
          }

          if (t.failureDetails?.length) {
            const failLines = t.failureDetails
              .map(
                (f) =>
                  `<div style="color:#dc3545;font-size:12px;padding:2px 0 2px 12px;">[${f.operation}] userId=${f.userId}: ${f.errorMessage}</div>`,
              )
              .join("");
            detail += failLines;
          }
        }

        return `
  <div style="border:1px solid #e0e0e0;border-radius:6px;padding:12px 16px;margin-bottom:8px;">
    <div style="display:flex;align-items:center;gap:8px;">
      <span style="background:${badgeColor};color:#fff;font-size:11px;font-weight:700;padding:2px 8px;border-radius:4px;">${badgeText}</span>
      <span style="font-weight:600;font-size:14px;">Team ${t.teamId}</span>
    </div>
    ${detail}
  </div>`;
      })
      .join("") + FOOTER_HTML
  );
};

const fetchAllSlackUsers = async (botToken) => {
  const allMembers = [];
  let cursor = "";
  do {
    let apiURL = "https://slack.com/api/users.list";
    if (cursor) apiURL += `?cursor=${cursor}`;

    const res = await axios.get(apiURL, {
      headers: { Authorization: `Bearer ${botToken}` },
    });

    if (!res.data.ok) {
      throw new Error(`Slack API error: ${res.data.error || "unknown"}`);
    }

    const members = res.data.members ?? [];
    allMembers.push(
      ...members.filter((m) => !m.is_bot && m.id !== "USLACKBOT"),
    );
    cursor = res.data.response_metadata?.next_cursor ?? "";
  } while (cursor);

  return allMembers;
};

const computeActiveUserIdDiff = (slackMembers, dbMembers) => {
  const slackActive = (slackMembers ?? []).filter((m) => !m.deleted);
  const dbActive = (dbMembers ?? []).filter((m) => !m.isDeleted);

  const slackIds = new Set(slackActive.map((m) => m.id));
  const dbIds = new Set(dbActive.map((m) => m.userId));

  const missingInDb = [];
  for (const id of slackIds) {
    if (!dbIds.has(id)) missingInDb.push(id);
  }

  const missingInSlack = [];
  for (const id of dbIds) {
    if (!slackIds.has(id)) missingInSlack.push(id);
  }

  return {
    slackActiveCount: slackIds.size,
    dbActiveCount: dbIds.size,
    missingInDbCount: missingInDb.length,
    missingInSlackCount: missingInSlack.length,
    isMatch: missingInDb.length === 0 && missingInSlack.length === 0,
  };
};

const diffUsers = (slackMembers, dbMembers) => {
  const dbMap = new Map(dbMembers.map((m) => [m.userId, m]));
  const toBeAdded = [];
  const toBeUpdated = [];

  for (const m of slackMembers) {
    const mapped = {
      userId: m.id,
      userName: m.profile.real_name,
      slackUserName: m.name,
      timeZone: m.tz ?? "",
      isGuestUser: m.is_restricted || m.is_ultra_restricted || false,
      isDeleted: m.deleted,
    };

    const dbMember = dbMap.get(m.id);
    if (dbMember) {
      const changed =
        dbMember.userName !== m.profile.real_name ||
        (dbMember.timeZone ?? "") !== mapped.timeZone ||
        dbMember.isGuestUser !==
          (m.is_restricted || m.is_ultra_restricted || false) ||
        dbMember.isDeleted !== m.deleted ||
        dbMember.slackUserName !== m.name;

      if (changed) {
        console.log(" Console changes - ", { mapped, dbMember });
        toBeUpdated.push(mapped);
      }
    } else if (!m.deleted) {
      toBeAdded.push(mapped);
    }
  }

  return { toBeAdded, toBeUpdated };
};

const sendInChunks = async (teamId, toBeAdded, toBeUpdated, chunkSize) => {
  const totals = { addedCount: 0, updatedCount: 0, failures: [] };

  const allItems = [
    ...toBeAdded.map((m) => ({ ...m, _op: "add" })),
    ...toBeUpdated.map((m) => ({ ...m, _op: "update" })),
  ];

  for (let i = 0; i < allItems.length; i += chunkSize) {
    const chunk = allItems.slice(i, i + chunkSize);
    const chunkToAdd = chunk
      .filter((m) => m._op === "add")
      .map(({ _op, ...rest }) => rest);
    const chunkToUpdate = chunk
      .filter((m) => m._op === "update")
      .map(({ _op, ...rest }) => rest);

    const result = await slackapi.updateTeamMembers({
      teamId,
      toBeAddedMembers: chunkToAdd,
      toBeUpdatedMembers: chunkToUpdate,
    });

    if (result) {
      totals.addedCount += result.addedCount ?? 0;
      totals.updatedCount += result.updatedCount ?? 0;
      if (result.failures?.length) totals.failures.push(...result.failures);
    }
  }

  return totals;
};

(async () => {
  const startTime = new Date();
  const teamResults = [];
  let allTeams = [];

  try {
    allTeams = await slackapi.getAllCompaniesData();
    if (!Array.isArray(allTeams)) {
      throw new Error("getAllCompaniesData returned invalid data");
    }
  } catch (error) {
    await sendIntegrationStatusEmail(
      buildEmailHtml(
        "Slack User DB Sync Cron Job — Failed",
        "#dc3545",
        "Failed to start",
        [
          { label: "Start Time", value: startTime.toLocaleString() },
          {
            label: "Error",
            value: `<span style="color:#dc3545;font-weight:600;">${error.message || error}</span>`,
          },
        ],
      ) + FOOTER_HTML,
      EMAIL_RECIPIENTS,
      "Cron job Update",
      process.env.APP_NAME,
    );
    errorNotifyMailServer.sendEmail(error, "", "");
    if (parentPort) parentPort.postMessage("done");
    else process.exit(1);
    return;
  }

  sendIntegrationStatusEmail(
    buildEmailHtml(
      "Slack User DB Sync Cron Job — Started",
      "#007bff",
      "In Progress",
      [
        { label: "Start Time", value: startTime.toLocaleString() },
        { label: "Teams", value: `${allTeams.length} team(s) queued` },
      ],
    ),
    EMAIL_RECIPIENTS,
    "Cron job Update",
    process.env.APP_NAME,
  );

  for (let i = 0; i < allTeams.length; i++) {
    const team = allTeams[i];
    try {
      const dbTeamMembers = await slackapi.getTeamMembersForCronSync(
        team.team_id,
      );
      const slackMembers = await fetchAllSlackUsers(team.bot_access_token);
      const matchStats = computeActiveUserIdDiff(
        slackMembers,
        dbTeamMembers.teamMembers,
      );
      const { toBeAdded, toBeUpdated } = diffUsers(
        slackMembers,
        dbTeamMembers.teamMembers,
      );
      const result = await sendInChunks(
        team.team_id,
        toBeAdded,
        toBeUpdated,
        CHUNK_SIZE,
      );

      teamResults.push({
        teamId: team.team_id,
        fetched: slackMembers.length,
        ...matchStats,
        failures: result.failures.length,
        failureDetails: result.failures,
      });
    } catch (error) {
      teamResults.push({
        teamId: team.team_id,
        error: error.message || String(error),
      });
      errorNotifyMailServer.sendEmail(error, "", "");
    }
  }

  const endTime = new Date();
  const durationSec = ((endTime - startTime) / 1000).toFixed(1);
  const hasAnyError = teamResults.some((t) => t.error || t.failures > 0);
  const statusColor = hasAnyError ? "#dc3545" : "#28a745";
  const statusLabel = hasAnyError
    ? "Completed with issues"
    : "Completed successfully";

  await sendIntegrationStatusEmail(
    buildEmailHtml(
      "Slack User DB Sync Cron Job — Finished",
      statusColor,
      statusLabel,
      [
        { label: "Start Time", value: startTime.toLocaleString() },
        { label: "End Time", value: endTime.toLocaleString() },
        { label: "Duration", value: `${durationSec}s` },
        { label: "Teams Processed", value: `${teamResults.length}` },
      ],
    ) + buildTeamSummaryHtml(teamResults),
    EMAIL_RECIPIENTS,
    "Cron job Update",
    process.env.APP_NAME,
  );

  if (parentPort) parentPort.postMessage("done");
  else process.exit(0);
})();
