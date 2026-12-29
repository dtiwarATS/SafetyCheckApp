// Tenant, TenantSetting, TenantUsage + tenant bootstrap on first install.
// getCompany() returns a row shaped like the legacy MSTeamsInstallationDetails
// row, so `new Company(row)` and existing readers keep working (parity).
const { sql, q, one, clean } = require("./sql");

// legacy column name -> TenantSetting column (whitelist for updates)
const SETTING_COLUMNS = {
  send_sms: "SendSms",
  SEND_WHATSAPP: "SendWhatsapp",
  SEND_EMAIL: "SendEmail",
  PHONE_FIELD: "PhoneField",
  SMS_INFO_DISPLAY: "SmsInfoDisplay",
  FILTER_ENABLED: "LocationFilterEnabled",
  EMERGENCY_CONTACTS: "EmergencyContactsJson",
  SEND_INCIDENT_MESSAGES_VIA: "IncidentChannels",
  FOLLOW_UP_INCIDENT_NOTIFICATION: "FollowUpChannels",
  SOS_NOTIFICATION: "SosChannels",
  WHO_CAN_CREATE_INCIDENT: "WhoCanCreateIncident",
  LANGUAGE: "DefaultLanguage",
  SHOW_SOS_BUTTON: "ShowSosButton",
  DisableAIGenerateMessage: "DisableAiGenerateMessage",
  EnableSafetycheckForVisitors: "VisitorCheckEnabled",
  SafetycheckForVisitorsQuestion1: "VisitorQuestion1",
  SafetycheckForVisitorsQuestion2: "VisitorQuestion2",
  SafetycheckForVisitorsQuestion3: "VisitorQuestion3",
  IsReminderEnabledBeforeAcknowledgement: "SosRemindBeforeAckEnabled",
  MaxReminderCountBeforeAcknowledgement: "SosRemindBeforeAckMaxCount",
  ReminderIntervalMinutesBeforeAcknowledgement: "SosRemindBeforeAckIntervalMin",
  NotifyInitiatorIfNoResponseBeforeAcknowledgement: "SosRemindBeforeAckNotifyInitiator",
  NotifyNoResponseBeforeAcknowledgementMessage: "SosRemindBeforeAckMessage",
  IsReminderEnabledAfterAcknowledgement: "SosRemindAfterAckEnabled",
  MaxReminderCountAfterAcknowledgement: "SosRemindAfterAckMaxCount",
  ReminderIntervalMinutesAfterAcknowledgement: "SosRemindAfterAckIntervalMin",
  NotifyInitiatorAndResponderIfNoResponseAfterAcknowledgement: "SosRemindAfterAckNotifyBoth",
  NotifyNoResponseAfterAcknowledgementMessage: "SosRemindAfterAckMessage",
  SOS_REMINDER_BEFORE_ACKNOWLEDGEMENT_UPDATED_AT: "SosReminderBeforeUpdatedOn",
  SOS_REMINDER_AFTER_ACKNOWLEDGEMENT_UPDATED_AT: "SosReminderAfterUpdatedOn",
  INTEGRATION_CONFIGURE: "IntegrationConfigJson",
  WHATSAPP_TOKEN: "WhatsappTokenEnc",
  WHATSAPP_PHONE_NUMBER_ID: "WhatsappPhoneNumberId",
};
// Tenant-table flags that the legacy code toggled on the install row
const TENANT_COLUMNS = {
  IS_APP_PERMISSION_GRANTED: "IsAppPermissionGranted",
  refresh_token: "RefreshTokenEnc",
  welcomeMessageSent: "WelcomeMessageSent",
  twoDaysPostInstallation: "PostInstall2DaySent",
  sevenDaysPostInstallation: "PostInstall7DaySent",
  fifteenDaysPostInstallation: "PostInstall15DaySent",
  freeAccessConfirmMessageSent: "FreeAccessConfirmSent",
  BotBlockedByTenant: "BotBlockedByTenant",
  serviceUrl: "ServiceUrl",
  LAST_ACCESS_DATE_TIME: "LastAccessOn",
};
const USAGE_COLUMNS = {
  sent_sms_count: "SmsSentCount",
  SENT_WHATSAPP_COUNT: "WhatsappSentCount",
  SENT_VOICE_CALL_COUNT: "VoiceCallCount",
  AI_TOKENS_USED: "AiTokensUsed",
};

// Legacy-shaped "installation" row. @teamId optional: without it the first installed team is used
// for team_id/channel (callers still treat a non-empty teamId as "bot installed in a team").
const COMPANY_SELECT = `
SELECT TOP 1
  NULL AS id,
  inst.BotUserId AS user_id, t.TenantId AS user_tenant_id, t.InstalledByAadObjectId AS user_obj_id,
  inst.DisplayName AS user_name, inst.Email AS email,
  tm.TeamId AS team_id, COALESCE(tm.Name, t.DisplayName) AS team_name,
  CONVERT(varchar(30), t.InstalledOn, 127) + 'Z' AS created_date,
  (SELECT STRING_AGG(CAST(au.AadObjectId AS nvarchar(max)), ',') FROM dbo.TenantAdmin a
     JOIN dbo.TenantUser au ON au.TenantUserId = a.TenantUserId WHERE a.TenantId = t.TenantId) AS super_users,
  t.WelcomeMessageSent AS welcomeMessageSent, CAST(1 AS bit) AS isUserInfoSaved,
  COALESCE(tm.ServiceUrl, t.ServiceUrl) AS serviceUrl,
  tm.GeneralChannelId AS channelId, tm.GeneralChannelName AS channelName,
  CASE WHEN t.Status = 'Uninstalled' THEN CONVERT(varchar(30), t.UninstalledOn, 127) + 'Z' END AS uninstallation_date,
  s.VisitorCheckEnabled AS EnableSafetycheckForVisitors, s.VisitorQuestion1 AS SafetycheckForVisitorsQuestion1,
  s.VisitorQuestion2 AS SafetycheckForVisitorsQuestion2, s.VisitorQuestion3 AS SafetycheckForVisitorsQuestion3,
  t.IsAppPermissionGranted AS IS_APP_PERMISSION_GRANTED, t.RefreshTokenEnc AS refresh_token,
  s.SendSms AS send_sms, s.SendWhatsapp AS SEND_WHATSAPP, s.SendEmail AS SEND_EMAIL,
  u.SmsSentCount AS sent_sms_count, u.VoiceCallCount AS SENT_VOICE_CALL_COUNT, u.WhatsappSentCount AS SENT_WHATSAPP_COUNT,
  CAST(u.AiTokensUsed AS nvarchar(40)) AS AI_TOKENS_USED,
  sub.SubscriptionType, sub.TenantSubscriptionId AS SubscriptionDetailsId,
  s.PhoneField AS PHONE_FIELD, s.LocationFilterEnabled AS FILTER_ENABLED, s.EmergencyContactsJson AS EMERGENCY_CONTACTS,
  s.WhatsappTokenEnc AS WHATSAPP_TOKEN, s.WhatsappPhoneNumberId AS WHATSAPP_PHONE_NUMBER_ID,
  s.SmsInfoDisplay AS SMS_INFO_DISPLAY, s.DefaultLanguage AS LANGUAGE, s.SosChannels AS SOS_NOTIFICATION,
  s.FollowUpChannels AS FOLLOW_UP_INCIDENT_NOTIFICATION, s.IncidentChannels AS SEND_INCIDENT_MESSAGES_VIA,
  s.WhoCanCreateIncident AS WHO_CAN_CREATE_INCIDENT, s.IntegrationConfigJson AS INTEGRATION_CONFIGURE,
  s.ShowSosButton AS SHOW_SOS_BUTTON, s.DisableAiGenerateMessage,
  s.SosRemindBeforeAckEnabled AS IsReminderEnabledBeforeAcknowledgement,
  s.SosRemindBeforeAckMaxCount AS MaxReminderCountBeforeAcknowledgement,
  s.SosRemindBeforeAckIntervalMin AS ReminderIntervalMinutesBeforeAcknowledgement,
  s.SosRemindBeforeAckNotifyInitiator AS NotifyInitiatorIfNoResponseBeforeAcknowledgement,
  s.SosRemindBeforeAckMessage AS NotifyNoResponseBeforeAcknowledgementMessage,
  s.SosRemindAfterAckEnabled AS IsReminderEnabledAfterAcknowledgement,
  s.SosRemindAfterAckMaxCount AS MaxReminderCountAfterAcknowledgement,
  s.SosRemindAfterAckIntervalMin AS ReminderIntervalMinutesAfterAcknowledgement,
  s.SosRemindAfterAckNotifyBoth AS NotifyInitiatorAndResponderIfNoResponseAfterAcknowledgement,
  s.SosRemindAfterAckMessage AS NotifyNoResponseAfterAcknowledgementMessage,
  t.BotBlockedByTenant, t.Status AS TenantStatus, sub.IsTrialExpired AS isTrialExpired,
  (SELECT COUNT(*) FROM dbo.TenantUser cu WHERE cu.TenantId = t.TenantId AND cu.IsActive = 1) AS membersCount, 'Tenant' AS AVAILABLE_FOR
FROM dbo.Tenant t
JOIN dbo.TenantSetting s ON s.TenantId = t.TenantId
JOIN dbo.TenantUsage u ON u.TenantId = t.TenantId
LEFT JOIN dbo.TenantSubscription sub ON sub.TenantId = t.TenantId AND sub.IsCurrent = 1
LEFT JOIN dbo.TenantUser inst ON inst.TenantId = t.TenantId AND inst.AadObjectId = t.InstalledByAadObjectId
OUTER APPLY (SELECT TOP 1 x.* FROM dbo.Team x WHERE x.TenantId = t.TenantId
  AND (x.TeamId = @teamId OR (@teamId IS NULL AND x.IsBotInstalled = 1))
  ORDER BY CASE WHEN x.TeamId = @teamId THEN 0 ELSE 1 END, x.InstalledOn) tm`;

const tenantInput = (tenantId) => ({ tenantId: { type: sql.NVarChar(64), value: tenantId } });

/** Legacy-shaped company row for a tenant (team context optional). */
const getCompany = (tenantId, teamId = null) =>
  one(`${COMPANY_SELECT} WHERE t.TenantId = @tenantId`, { ...tenantInput(tenantId), teamId: { type: sql.NVarChar(256), value: teamId } }, "tenantRepo.getCompany");

/**
 * Tenant of a team id (SQL expression on @teamId). Old incidents and SOS requests can carry the id of a
 * team that no longer has a Team row (removed before the migration); they still store their TenantId.
 */
const TEAM_TENANT_SQL = `COALESCE(
  (SELECT TenantId FROM dbo.Team WHERE TeamId = @teamId),
  (SELECT TOP 1 TenantId FROM dbo.Incident WHERE OriginTeamId = @teamId AND TenantId IS NOT NULL),
  (SELECT TOP 1 TenantId FROM dbo.SosRequest WHERE OriginTeamId = @teamId))`;

/** Same, resolved from a team id (transition helper for callers that only have teamId). */
const getCompanyByTeam = (teamId) =>
  one(`${COMPANY_SELECT} WHERE t.TenantId = ${TEAM_TENANT_SQL}`,
    { teamId: { type: sql.NVarChar(256), value: teamId } }, "tenantRepo.getCompanyByTeam");

const getTenantIdByTeam = async (teamId) =>
  (await one(`SELECT ${TEAM_TENANT_SQL} AS TenantId`, { teamId: { type: sql.NVarChar(256), value: teamId } }))?.TenantId || null;

/**
 * Tenant of a request (SQL expression on @teamId and @aad). Users belong to the tenant; a team is optional.
 * The given team's tenant first, else the user's tenant (a user with no team, e.g. an admin-center install).
 */
const TENANT_OF_SQL = `COALESCE(
  ${TEAM_TENANT_SQL},
  (SELECT TOP 1 TenantId FROM dbo.TenantUser WHERE AadObjectId = @aad ORDER BY IsActive DESC, TenantUserId))`;

/** Literal form of TENANT_OF_SQL for the legacy string-built queries. */
const tenantOfSqlLiteral = (teamId, aad) => {
  const lit = (v) => (v && v !== "null" && v !== "undefined" ? `N'${String(v).replace(/'/g, "''")}'` : "NULL");
  return TENANT_OF_SQL.replace(/@teamId/g, lit(teamId)).replace(/@aad/g, lit(aad));
};

const resolveTenantId = async ({ teamId = null, aad = null } = {}) => {
  const norm = (v) => (v && v !== "null" && v !== "undefined" ? String(v) : null);
  return (await one(`SELECT ${TENANT_OF_SQL} AS TenantId`, {
    teamId: { type: sql.NVarChar(256), value: norm(teamId) },
    aad: { type: sql.NVarChar(64), value: norm(aad) },
  }, "tenantRepo.resolveTenantId"))?.TenantId || null;
};

/** The app is installed for a user when they are an active user of a tenant that is not uninstalled (no team needed). */
const isInstalledForUser = async (aad) =>
  !!(await one(
    `SELECT TOP 1 1 AS ok FROM dbo.TenantUser u JOIN dbo.Tenant t ON t.TenantId = u.TenantId
     WHERE u.AadObjectId = @aad AND u.IsActive = 1 AND t.Status <> 'Uninstalled'`,
    { aad: { type: sql.NVarChar(64), value: aad || null } },
    "tenantRepo.isInstalledForUser",
  ));

const getTenant = (tenantId) => one("SELECT * FROM dbo.Tenant WHERE TenantId = @tenantId", tenantInput(tenantId));

/**
 * Creates (or re-activates) the tenant on any install. First install also creates
 * TenantSetting, TenantUsage and the Free subscription (type 1, 10 users), as the
 * legacy addTypeOneSubscriptionDetails did. Returns { isNew }.
 */
const ensureTenant = async ({ tenantId, serviceUrl, source, installer }) => {
  const r = await one(
    `
SET XACT_ABORT ON;
BEGIN TRAN;
DECLARE @isNew bit = 0;
IF NOT EXISTS (SELECT 1 FROM dbo.Tenant WITH (UPDLOCK, HOLDLOCK) WHERE TenantId = @tenantId)
BEGIN
  SET @isNew = 1;
  INSERT dbo.Tenant (TenantId, Status, FirstInstallSource, InstalledOn, InstalledByAadObjectId, ServiceUrl)
  VALUES (@tenantId, 'Active', @source, SYSUTCDATETIME(), @aad, @serviceUrl);
  INSERT dbo.TenantSetting (TenantId) VALUES (@tenantId);
  INSERT dbo.TenantUsage (TenantId) VALUES (@tenantId);
END
ELSE
  UPDATE dbo.Tenant SET
    Status = CASE WHEN Status = 'Uninstalled' THEN 'Active' ELSE Status END,
    UninstalledOn = NULL, UninstalledByAadObjectId = NULL,
    ServiceUrl = COALESCE(@serviceUrl, ServiceUrl), UpdatedOn = SYSUTCDATETIME()
  WHERE TenantId = @tenantId;
IF NOT EXISTS (SELECT 1 FROM dbo.TenantSubscription WHERE TenantId = @tenantId)
  INSERT dbo.TenantSubscription (TenantId, SubscriptionType, Status, UserLimit, SubscriptionDate, InitDate,
    PurchaserEmail, PurchaserAadObjectId, IsProcessed, IsCurrent)
  VALUES (@tenantId, 1, 'Active', 10, CAST(SYSUTCDATETIME() AS date), SYSUTCDATETIME(), @email, @aad, 1, 1);
COMMIT;
SELECT @isNew AS isNew;`,
    {
      ...tenantInput(tenantId),
      source: { type: sql.VarChar(20), value: source || "Team" },
      aad: { type: sql.NVarChar(64), value: clean(installer?.aadObjectId) },
      email: { type: sql.NVarChar(256), value: clean(installer?.email) },
      serviceUrl: { type: sql.NVarChar(256), value: clean(serviceUrl) },
    },
    "tenantRepo.ensureTenant",
  );
  return { isNew: !!r?.isNew };
};

/**
 * Marks the tenant uninstalled only when no installed team and no personal install remain.
 * Migrated users have HasPersonalInstall = 0 (the old data had no such flag), so another active user
 * with a bot chat (ConversationId) also counts as "still installed".
 */
const refreshInstallStatus = (tenantId, byAad = null) =>
  q(
    `UPDATE dbo.Tenant SET Status = 'Uninstalled', UninstalledOn = SYSUTCDATETIME(), UninstalledByAadObjectId = @by, UpdatedOn = SYSUTCDATETIME()
     WHERE TenantId = @tenantId AND Status <> 'Uninstalled'
       AND NOT EXISTS (SELECT 1 FROM dbo.Team WHERE TenantId = @tenantId AND IsBotInstalled = 1)
       AND NOT EXISTS (SELECT 1 FROM dbo.TenantUser WHERE TenantId = @tenantId AND IsActive = 1
                       AND (HasPersonalInstall = 1 OR ConversationId IS NOT NULL)
                       AND ISNULL(AadObjectId, '') <> ISNULL(@by, '~'))`,
    { ...tenantInput(tenantId), by: { type: sql.NVarChar(64), value: byAad } },
    "tenantRepo.refreshInstallStatus",
  );

/** Build SET list from a legacy-named patch using a whitelist map. */
const buildSet = (patch, map) => {
  const sets = [];
  const inputs = {};
  let i = 0;
  for (const [legacy, value] of Object.entries(patch || {})) {
    const col = map[legacy] || (Object.values(map).includes(legacy) ? legacy : null);
    if (!col) continue;
    const p = `p${i++}`;
    sets.push(`${col} = @${p}`);
    inputs[p] = value === undefined ? null : value;
  }
  return { sets, inputs };
};

/** Update tenant settings. Patch keys: legacy column names or new names. Unknown keys are ignored. */
const updateSettings = async (tenantId, patch, updatedBy = null) => {
  const { sets, inputs } = buildSet(patch, SETTING_COLUMNS);
  if (!sets.length) return 0;
  const r = await q(
    `UPDATE dbo.TenantSetting SET ${sets.join(", ")}, UpdatedOn = SYSUTCDATETIME(), UpdatedBy = @updatedBy
     WHERE TenantId = @tenantId; SELECT @@ROWCOUNT AS n;`,
    { ...inputs, ...tenantInput(tenantId), updatedBy: { type: sql.NVarChar(255), value: updatedBy } },
    "tenantRepo.updateSettings",
  );
  return r[0]?.n || 0;
};

/** Update Tenant flags (permission granted, onboarding flags, refresh token...). */
const updateTenantFlags = async (tenantId, patch) => {
  const { sets, inputs } = buildSet(patch, TENANT_COLUMNS);
  if (!sets.length) return 0;
  await q(`UPDATE dbo.Tenant SET ${sets.join(", ")}, UpdatedOn = SYSUTCDATETIME() WHERE TenantId = @tenantId`,
    { ...inputs, ...tenantInput(tenantId) }, "tenantRepo.updateTenantFlags");
  return 1;
};

/** Atomically add to a usage counter. counter: legacy or new name. */
const incrementUsage = async (tenantId, counter, by = 1) => {
  const col = USAGE_COLUMNS[counter] || (Object.values(USAGE_COLUMNS).includes(counter) ? counter : null);
  if (!col) throw new Error(`incrementUsage: unknown counter ${counter}`);
  await q(`UPDATE dbo.TenantUsage SET ${col} = ${col} + @by, UpdatedOn = SYSUTCDATETIME() WHERE TenantId = @tenantId`,
    { ...tenantInput(tenantId), by: { type: sql.BigInt, value: by } }, "tenantRepo.incrementUsage");
};

/** Is the tenant read-only (Suspended, Q2)? The Marketplace webhook sets the subscription status. */
const isSuspended = async (tenantId) =>
  (await one("SELECT Status FROM dbo.TenantSubscription WHERE TenantId = @tenantId AND IsCurrent = 1", tenantInput(tenantId)))
    ?.Status === "Suspended";

module.exports = {
  SETTING_COLUMNS, TENANT_COLUMNS, USAGE_COLUMNS,
  TEAM_TENANT_SQL, TENANT_OF_SQL, tenantOfSqlLiteral, resolveTenantId, isInstalledForUser,
  getCompany, getCompanyByTeam, getTenantIdByTeam, getTenant, ensureTenant, refreshInstallStatus,
  updateSettings, updateTenantFlags, incrementUsage, isSuspended,
};
