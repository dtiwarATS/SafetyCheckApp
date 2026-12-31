/* =====================================================================
   Safety Check: tenant-v1: 10 SOS RESPONDER RULES PER TEAM (feature, run after 07)
   Adds an optional team scope to SOS responder rules:
     dbo.SosResponderRule.ScopeTeamId nvarchar(255) NULL
       NULL  = a location rule (country/state/city/department), as today. Every existing row stays NULL.
       value = a team rule: SOS from an active member of that team goes to the rule's responders.
     No foreign key to dbo.Team: removing a team never fails. The API ignores a rule whose team is gone.
   Team rules are hidden from all legacy code paths:
     - vw_LegacySOSResponder returns location rules only (WHERE r.ScopeTeamId IS NULL).
       Before any team rule exists it returns exactly the same rows as before.
     - The view's INSERT trigger matches an existing rule among location rules only, so an insert
       through the view never touches a team rule. The UPDATE / DELETE triggers work by the view's ID,
       which never includes a team rule: unchanged.
   Re-runnable: each step checks first; the view and trigger are CREATE OR ALTER with the same body.
   ===================================================================== */
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() NOT IN (N'AreYouSafeTeamsAppProduction', N'AreYouSafeTeamsAppProduction_Copy', N'DevelopmentAreYouSafeTeamsApp')
  THROW 50100, '10: unexpected database, stopped', 1;
IF OBJECT_ID(N'dbo.SosResponderRule', N'U') IS NULL OR OBJECT_ID(N'dbo.vw_LegacySOSResponder', N'V') IS NULL
  THROW 50101, '10: dbo.SosResponderRule or dbo.vw_LegacySOSResponder is missing (run 01..07 first), stopped', 1;

IF COL_LENGTH(N'dbo.SosResponderRule', N'ScopeTeamId') IS NULL
  ALTER TABLE dbo.SosResponderRule ADD ScopeTeamId nvarchar(255) NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.SosResponderRule') AND name = N'IX_SosRule_Tenant_ScopeTeam')
  CREATE INDEX IX_SosRule_Tenant_ScopeTeam ON dbo.SosResponderRule (TenantId, ScopeTeamId);
GO

/* ---------------- MSTeamsSOSResponder shape ----------------
   Responder rules are per tenant; the view repeats each rule once per team of the tenant so
   legacy "WHERE TEAM_ID = @team" reads and writes keep working. ID = SosResponderRuleId.
   Location rules only: team rules (ScopeTeamId set, script 10) are read by the API directly. */
CREATE OR ALTER VIEW dbo.vw_LegacySOSResponder AS
SELECT r.SosResponderRuleId AS ID, t.TeamId AS TEAM_ID, r.Country AS COUNTRY, r.State AS STATE, r.City AS CITY,
       r.Department AS DEPARTMENT,
       ISNULL((SELECT '[' + STRING_AGG(CAST('"' + STRING_ESCAPE(u.AadObjectId, 'json') + '"' AS nvarchar(max)), ',') + ']'
               FROM dbo.SosResponderRuleUser ru JOIN dbo.TenantUser u ON u.TenantUserId = ru.TenantUserId
               WHERE ru.SosResponderRuleId = r.SosResponderRuleId), '[]') AS RESPONDER,
       CAST(r.UpdatedOn AS datetime) AS LastUpdatedDateTime, r.TenantId
FROM dbo.SosResponderRule r
JOIN dbo.Team t ON t.TenantId = r.TenantId
WHERE r.ScopeTeamId IS NULL;
GO

CREATE OR ALTER TRIGGER dbo.trg_vw_LegacySOSResponder_I ON dbo.vw_LegacySOSResponder INSTEAD OF INSERT AS
BEGIN
  SET NOCOUNT ON;
  DECLARE @tenant nvarchar(64), @c nvarchar(200), @s nvarchar(200), @ci nvarchar(200), @d nvarchar(200), @resp nvarchar(max), @rule int;
  DECLARE cur CURSOR LOCAL FAST_FORWARD FOR
    SELECT COALESCE(i.TenantId, t.TenantId), NULLIF(LTRIM(RTRIM(i.COUNTRY)), ''), NULLIF(LTRIM(RTRIM(i.STATE)), ''),
           NULLIF(LTRIM(RTRIM(i.CITY)), ''), NULLIF(LTRIM(RTRIM(i.DEPARTMENT)), ''), i.RESPONDER
    FROM inserted i LEFT JOIN dbo.Team t ON t.TeamId = i.TEAM_ID;
  OPEN cur; FETCH NEXT FROM cur INTO @tenant, @c, @s, @ci, @d, @resp;
  WHILE @@FETCH_STATUS = 0
  BEGIN
    IF @tenant IS NOT NULL
    BEGIN
      SET @rule = (SELECT TOP 1 SosResponderRuleId FROM dbo.SosResponderRule WHERE TenantId = @tenant
                   AND ScopeTeamId IS NULL
                   AND ISNULL(Country, '') = ISNULL(@c, '') AND ISNULL(State, '') = ISNULL(@s, '')
                   AND ISNULL(City, '') = ISNULL(@ci, '') AND ISNULL(Department, '') = ISNULL(@d, ''));
      IF @rule IS NULL
      BEGIN
        INSERT dbo.SosResponderRule (TenantId, Country, State, City, Department) VALUES (@tenant, @c, @s, @ci, @d);
        SET @rule = SCOPE_IDENTITY();
      END
      ELSE UPDATE dbo.SosResponderRule SET UpdatedOn = SYSUTCDATETIME() WHERE SosResponderRuleId = @rule;
      EXEC dbo.uspSetSosRuleUsers @rule, @tenant, @resp;
    END
    FETCH NEXT FROM cur INTO @tenant, @c, @s, @ci, @d, @resp;
  END
  CLOSE cur; DEALLOCATE cur;
END;
GO

/* check: the column, the index, the view filter and all three view triggers are in place */
SELECT
  CASE WHEN COL_LENGTH(N'dbo.SosResponderRule', N'ScopeTeamId') IS NOT NULL THEN 'OK' ELSE 'FAIL' END AS ScopeTeamIdColumn,
  CASE WHEN EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.SosResponderRule') AND name = N'IX_SosRule_Tenant_ScopeTeam') THEN 'OK' ELSE 'FAIL' END AS ScopeTeamIndex,
  CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'dbo.vw_LegacySOSResponder')) LIKE N'%ScopeTeamId IS NULL%' THEN 'OK' ELSE 'FAIL' END AS ViewFilter,
  CASE WHEN OBJECT_DEFINITION(OBJECT_ID(N'dbo.trg_vw_LegacySOSResponder_I')) LIKE N'%ScopeTeamId IS NULL%' THEN 'OK' ELSE 'FAIL' END AS InsertTrigger,
  (SELECT COUNT(*) FROM sys.triggers WHERE parent_id = OBJECT_ID(N'dbo.vw_LegacySOSResponder')) AS ViewTriggerCount,  -- expect 3
  (SELECT COUNT(*) FROM dbo.SosResponderRule WHERE ScopeTeamId IS NOT NULL) AS TeamRules;
