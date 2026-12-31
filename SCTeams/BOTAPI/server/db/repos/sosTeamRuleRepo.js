// SOS responder rules per team (migrations/tenant-v1/10-sos-team-rules.sql).
// A team rule is a dbo.SosResponderRule row with ScopeTeamId set (no country/city). Location rules
// (ScopeTeamId NULL) are not read or written here; they keep going through vw_LegacySOSResponder.
const { sql, one, qAll, tx } = require("./sql");

const T = (tenantId) => ({ tenantId: { type: sql.NVarChar(64), value: tenantId } });

/** Has 10-sos-team-rules.sql been run on this DB? */
const isAvailable = async () =>
  !!(await one(`SELECT CASE WHEN COL_LENGTH(N'dbo.SosResponderRule', N'ScopeTeamId') IS NULL THEN 0 ELSE 1 END AS ok`,
    {}, "sosTeamRuleRepo.isAvailable"))?.ok;

/**
 * Everything the Tab needs for the "SOS responders" dialog:
 *  teams: installed teams of the tenant that have a name { teamId, teamName, memberIds[] (AAD ids of active users) }
 *  rules: team rules { ruleId, teamId, teamName, isInstalled, updatedOn, responders[{ id, name, email }] }
 */
const listTeamRules = async (tenantId) => {
  const [teams = [], members = [], rules = [], responders = []] = await qAll(
    `SELECT t.TeamId AS teamId, t.Name AS teamName FROM dbo.Team t
      WHERE t.TenantId = @tenantId AND t.IsBotInstalled = 1 AND NULLIF(LTRIM(RTRIM(t.Name)), '') IS NOT NULL
      ORDER BY t.Name, t.TeamId;
     SELECT m.TeamId AS teamId, u.AadObjectId AS id FROM dbo.TeamMember m
       JOIN dbo.Team t ON t.TeamId = m.TeamId AND t.TenantId = @tenantId AND t.IsBotInstalled = 1
       JOIN dbo.TenantUser u ON u.TenantUserId = m.TenantUserId AND u.TenantId = @tenantId AND u.IsActive = 1;
     SELECT r.SosResponderRuleId AS ruleId, r.ScopeTeamId AS teamId, t.Name AS teamName,
            CAST(CASE WHEN t.IsBotInstalled = 1 THEN 1 ELSE 0 END AS bit) AS isInstalled, r.UpdatedOn AS updatedOn
       FROM dbo.SosResponderRule r LEFT JOIN dbo.Team t ON t.TeamId = r.ScopeTeamId AND t.TenantId = r.TenantId
      WHERE r.TenantId = @tenantId AND r.ScopeTeamId IS NOT NULL ORDER BY t.Name, r.ScopeTeamId;
     SELECT ru.SosResponderRuleId AS ruleId, u.AadObjectId AS id, u.DisplayName AS name, u.Email AS email
       FROM dbo.SosResponderRuleUser ru
       JOIN dbo.SosResponderRule r ON r.SosResponderRuleId = ru.SosResponderRuleId
       JOIN dbo.TenantUser u ON u.TenantUserId = ru.TenantUserId
      WHERE r.TenantId = @tenantId AND r.ScopeTeamId IS NOT NULL ORDER BY u.DisplayName;`,
    T(tenantId),
    "sosTeamRuleRepo.listTeamRules",
  );
  const memberIds = new Map();
  members.forEach((m) => {
    if (!memberIds.has(m.teamId)) memberIds.set(m.teamId, []);
    memberIds.get(m.teamId).push(m.id);
  });
  return {
    teams: teams.map((t) => ({ ...t, memberIds: memberIds.get(t.teamId) || [] })),
    rules: rules.map((r) => ({
      ...r,
      isInstalled: !!r.isInstalled,
      responders: responders.filter((x) => x.ruleId === r.ruleId).map(({ id, name, email }) => ({ id, name, email })),
    })),
  };
};

/**
 * Create or replace the team rule of ruleTeamId. responderIds: AAD ids (users outside the tenant are ignored).
 * Returns { ok, error?, ruleId?, before, after } (before/after: responder AAD ids, comma-separated, for the audit row).
 */
const saveTeamRule = async (tenantId, ruleTeamId, responderIds, by) => {
  const ids = [...new Set((responderIds || []).map((v) => String(v || "").trim()).filter(Boolean))];
  if (!ids.length) return { ok: false, error: "responders required" };
  return tx(async (req) => {
    const team = (await req({ ...T(tenantId), teamId: { type: sql.NVarChar(255), value: ruleTeamId } }).query(
      `SELECT TOP 1 TeamId FROM dbo.Team WHERE TeamId = @teamId AND TenantId = @tenantId AND IsBotInstalled = 1`,
    )).recordset[0];
    if (!team) return { ok: false, error: "team not found in this tenant" };
    const r = (await req({
      ...T(tenantId),
      teamId: { type: sql.NVarChar(255), value: ruleTeamId },
      resp: { type: sql.NVarChar(sql.MAX), value: JSON.stringify(ids) },
      by: { type: sql.NVarChar(256), value: by || null },
    }).query(
      `SET XACT_ABORT ON;
       DECLARE @rule int, @before nvarchar(max), @after nvarchar(max);
       SELECT TOP 1 @rule = SosResponderRuleId FROM dbo.SosResponderRule WITH (UPDLOCK, HOLDLOCK)
        WHERE TenantId = @tenantId AND ScopeTeamId = @teamId ORDER BY SosResponderRuleId;
       IF @rule IS NULL
       BEGIN
         INSERT dbo.SosResponderRule (TenantId, ScopeTeamId) VALUES (@tenantId, @teamId);
         SET @rule = SCOPE_IDENTITY();
       END
       ELSE
       BEGIN
         SELECT @before = STRING_AGG(CAST(u.AadObjectId AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY u.AadObjectId)
           FROM dbo.SosResponderRuleUser ru JOIN dbo.TenantUser u ON u.TenantUserId = ru.TenantUserId
          WHERE ru.SosResponderRuleId = @rule;
         UPDATE dbo.SosResponderRule SET UpdatedOn = SYSUTCDATETIME() WHERE SosResponderRuleId = @rule;
       END
       EXEC dbo.uspSetSosRuleUsers @rule, @tenantId, @resp;
       SELECT @after = STRING_AGG(CAST(u.AadObjectId AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY u.AadObjectId)
         FROM dbo.SosResponderRuleUser ru JOIN dbo.TenantUser u ON u.TenantUserId = ru.TenantUserId
        WHERE ru.SosResponderRuleId = @rule;
       IF ISNULL(@before, N'') <> ISNULL(@after, N'')
         INSERT dbo.AUDIT_TRAIL (UPDATED_IN, ENTITY_ID, ACTION, TEAM_ID, TenantId, FIELD_NAME, [FROM], [TO], UPDATED_BY, UPDATED_DATETIME)
         VALUES ('SosResponderRule', CAST(@rule AS nvarchar(50)), CASE WHEN @before IS NULL THEN 'INSERT' ELSE 'UPDATE' END,
                 @teamId, @tenantId, 'SosTeamResponders', @before, @after, @by, SYSDATETIME());
       SELECT @rule AS ruleId, @before AS before, @after AS after;`,
    )).recordset[0];
    if (!r?.after) throw new Error("saveTeamRule: no responder belongs to this tenant");
    return { ok: true, ruleId: r.ruleId, before: r.before, after: r.after };
  });
};

/** Delete the team rule of ruleTeamId (its responders go with it: ON DELETE CASCADE). Returns rows deleted. */
const deleteTeamRule = async (tenantId, ruleTeamId, by) =>
  (await one(
    `SET XACT_ABORT ON;
     BEGIN TRAN;
     DECLARE @gone TABLE (ruleId int, before nvarchar(max));
     INSERT @gone (ruleId, before)
     SELECT r.SosResponderRuleId,
            (SELECT STRING_AGG(CAST(u.AadObjectId AS nvarchar(max)), ',') WITHIN GROUP (ORDER BY u.AadObjectId)
               FROM dbo.SosResponderRuleUser ru JOIN dbo.TenantUser u ON u.TenantUserId = ru.TenantUserId
              WHERE ru.SosResponderRuleId = r.SosResponderRuleId)
       FROM dbo.SosResponderRule r WITH (UPDLOCK, HOLDLOCK)
      WHERE r.TenantId = @tenantId AND r.ScopeTeamId = @teamId;
     DELETE r FROM dbo.SosResponderRule r WHERE r.SosResponderRuleId IN (SELECT ruleId FROM @gone);
     INSERT dbo.AUDIT_TRAIL (UPDATED_IN, ENTITY_ID, ACTION, TEAM_ID, TenantId, FIELD_NAME, [FROM], [TO], UPDATED_BY, UPDATED_DATETIME)
     SELECT 'SosResponderRule', CAST(g.ruleId AS nvarchar(50)), 'DELETE', @teamId, @tenantId, 'SosTeamResponders', g.before, NULL, @by, SYSDATETIME()
       FROM @gone g;
     COMMIT;
     SELECT COUNT(*) AS n FROM @gone;`,
    {
      ...T(tenantId),
      teamId: { type: sql.NVarChar(255), value: ruleTeamId },
      by: { type: sql.NVarChar(256), value: by || null },
    },
    "sosTeamRuleRepo.deleteTeamRule",
  ))?.n || 0;

/** Number of team rules of the tenant (0 when script 10 has not been run). */
const countTeamRules = async (tenantId) => {
  if (!(await isAvailable())) return 0;
  return (await one(`SELECT COUNT(*) AS n FROM dbo.SosResponderRule WHERE TenantId = @tenantId AND ScopeTeamId IS NOT NULL`,
    T(tenantId), "sosTeamRuleRepo.countTeamRules"))?.n || 0;
};

module.exports = { isAvailable, listTeamRules, saveTeamRule, deleteTeamRule, countTeamRules };
