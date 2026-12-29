/* =====================================================================
   Safety Check: tenant-v1: 08 MERGE PER-TEAM SETTINGS (one-off fix, run after 02..07)
   02-migrate (rule D3) kept only the latest-updated team's settings per tenant.
   Tenants with several teams lost values set in their other teams. This script
   adds them back from dbo.zz_legacy_MSTeamsInstallationDetails (copy-time data):
     - EmergencyContactsJson / WhoCanCreateIncident: current list kept as is (incl.
       edits made after cutover), ids from the old teams appended (newest team first,
       then old list order). Only GUIDs that are users of the tenant (dbo.TenantUser).
     - SendSms, SendEmail, LocationFilterEnabled (O365 integration), VisitorCheckEnabled:
       turned ON where some installed old team had them on. Nothing is turned off.
     - VisitorQuestion1-3: when visitor check is turned on here and all three are NULL,
       copied from the latest-updated old team that had visitor check on.
   @Apply = 0 (default): dry run, prints the changes, writes nothing.
   @Apply = 1: saves old values to mig.SettingFix08Backup, then updates dbo.TenantSetting
   in one transaction. Re-runnable: a second run finds nothing to change.
   Undo: UPDATE TenantSetting from mig.SettingFix08Backup (old values per TenantId).
   ===================================================================== */
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @Apply bit = 0;   -- 0 = dry run, 1 = apply
DECLARE @By nvarchar(100) = N'fix:08-merge-team-settings';

IF DB_NAME() NOT IN (N'AreYouSafeTeamsAppProduction', N'AreYouSafeTeamsAppProduction_Copy', N'DevelopmentAreYouSafeTeamsApp')
  THROW 50080, '08: unexpected database, stopped', 1;
IF OBJECT_ID(N'dbo.zz_legacy_MSTeamsInstallationDetails', N'U') IS NULL
  THROW 50081, '08: dbo.zz_legacy_MSTeamsInstallationDetails is missing, stopped', 1;

DROP TABLE IF EXISTS #L, #Cur, #Add, #Plan;

-- 1. old team rows (installed only) of tenants that have a TenantSetting row; rn 1 = latest updated
SELECT l.user_tenant_id AS TenantId,
       l.EMERGENCY_CONTACTS AS Ec, l.WHO_CAN_CREATE_INCIDENT AS Wc,
       TRY_CONVERT(bit, l.send_sms) AS Sms, TRY_CONVERT(bit, l.SEND_EMAIL) AS Em,
       TRY_CONVERT(bit, l.FILTER_ENABLED) AS Flt, TRY_CONVERT(bit, l.EnableSafetycheckForVisitors) AS Vis,
       l.SafetycheckForVisitorsQuestion1 AS Q1, l.SafetycheckForVisitorsQuestion2 AS Q2, l.SafetycheckForVisitorsQuestion3 AS Q3,
       ROW_NUMBER() OVER (PARTITION BY l.user_tenant_id ORDER BY l.LastUpdatedDateTime DESC, l.id DESC) AS Rn
INTO #L
FROM dbo.zz_legacy_MSTeamsInstallationDetails l
WHERE ISNULL(l.user_tenant_id, '') <> ''
  AND (l.uninstallation_date IS NULL OR LTRIM(RTRIM(l.uninstallation_date)) IN ('', 'null', 'undefined'))
  AND EXISTS (SELECT 1 FROM dbo.TenantSetting ts WHERE ts.TenantId = l.user_tenant_id);

-- 2. ids in the current lists
SELECT ts.TenantId, CAST('ec' AS char(2)) AS K, LOWER(LTRIM(RTRIM(s.value))) AS Id
INTO #Cur
FROM dbo.TenantSetting ts CROSS APPLY STRING_SPLIT(ISNULL(ts.EmergencyContactsJson, ''), ',') s
UNION ALL
SELECT ts.TenantId, 'wc', LOWER(LTRIM(RTRIM(s.value)))
FROM dbo.TenantSetting ts CROSS APPLY STRING_SPLIT(ISNULL(ts.WhoCanCreateIncident, ''), ',') s;

-- 3. old ids to add: GUID, not in the current list, a user of the tenant; first occurrence wins
;WITH S AS (
  SELECT l.TenantId, CAST('ec' AS char(2)) AS K, LOWER(LTRIM(RTRIM(s.value))) AS Id, l.Rn, s.ordinal AS Ord
  FROM #L l CROSS APPLY STRING_SPLIT(ISNULL(l.Ec, ''), ',', 1) s
  UNION ALL
  SELECT l.TenantId, 'wc', LOWER(LTRIM(RTRIM(s.value))), l.Rn, s.ordinal
  FROM #L l CROSS APPLY STRING_SPLIT(ISNULL(l.Wc, ''), ',', 1) s
), F AS (
  SELECT S.*, ROW_NUMBER() OVER (PARTITION BY S.TenantId, S.K, S.Id ORDER BY S.Rn, S.Ord) AS Pick
  FROM S
  WHERE LEN(S.Id) = 36 AND TRY_CONVERT(uniqueidentifier, S.Id) IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM #Cur c WHERE c.TenantId = S.TenantId AND c.K = S.K AND c.Id = S.Id)
    AND EXISTS (SELECT 1 FROM dbo.TenantUser tu WHERE tu.TenantId = S.TenantId AND tu.AadObjectId = S.Id)
)
SELECT TenantId, K, Id, Rn, Ord INTO #Add FROM F WHERE Pick = 1;

-- 4. new values per tenant
;WITH A AS (
  SELECT TenantId,
    STRING_AGG(CASE WHEN K = 'ec' THEN CAST(Id AS nvarchar(max)) END, ',') WITHIN GROUP (ORDER BY Rn, Ord) AS EcAdd,
    STRING_AGG(CASE WHEN K = 'wc' THEN CAST(Id AS nvarchar(max)) END, ',') WITHIN GROUP (ORDER BY Rn, Ord) AS WcAdd,
    SUM(CASE WHEN K = 'ec' THEN 1 ELSE 0 END) AS EcN, SUM(CASE WHEN K = 'wc' THEN 1 ELSE 0 END) AS WcN
  FROM #Add GROUP BY TenantId
), T AS (
  SELECT TenantId,
    MAX(CASE WHEN Sms = 1 THEN 1 ELSE 0 END) AS Sms, MAX(CASE WHEN Em = 1 THEN 1 ELSE 0 END) AS Em,
    MAX(CASE WHEN Flt = 1 THEN 1 ELSE 0 END) AS Flt, MAX(CASE WHEN Vis = 1 THEN 1 ELSE 0 END) AS Vis
  FROM #L GROUP BY TenantId
)
SELECT ts.TenantId,
  ISNULL(a.EcN, 0) AS EcN, ISNULL(a.WcN, 0) AS WcN,
  CASE WHEN a.EcAdd IS NULL THEN ts.EmergencyContactsJson
       WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.EmergencyContactsJson, ''))), '') IS NULL THEN a.EcAdd
       ELSE ts.EmergencyContactsJson + ',' + a.EcAdd END AS NewEc,
  CASE WHEN a.WcAdd IS NULL THEN ts.WhoCanCreateIncident
       WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.WhoCanCreateIncident, ''))), '') IS NULL THEN a.WcAdd
       ELSE ts.WhoCanCreateIncident + ',' + a.WcAdd END AS NewWc,
  CAST(CASE WHEN ISNULL(ts.SendSms, 0) = 0 AND t.Sms = 1 THEN 1 ELSE 0 END AS bit) AS SmsOn,
  CAST(CASE WHEN ISNULL(ts.SendEmail, 0) = 0 AND t.Em = 1 THEN 1 ELSE 0 END AS bit) AS EmOn,
  CAST(CASE WHEN ISNULL(ts.LocationFilterEnabled, 0) = 0 AND t.Flt = 1 THEN 1 ELSE 0 END AS bit) AS FltOn,
  CAST(CASE WHEN ISNULL(ts.VisitorCheckEnabled, 0) = 0 AND t.Vis = 1 THEN 1 ELSE 0 END AS bit) AS VisOn,
  CAST(CASE WHEN ISNULL(ts.VisitorCheckEnabled, 0) = 0 AND t.Vis = 1
             AND ts.VisitorQuestion1 IS NULL AND ts.VisitorQuestion2 IS NULL AND ts.VisitorQuestion3 IS NULL
             AND q.Q1 IS NOT NULL THEN 1 ELSE 0 END AS bit) AS QFill,
  q.Q1, q.Q2, q.Q3
INTO #Plan
FROM dbo.TenantSetting ts
LEFT JOIN A a ON a.TenantId = ts.TenantId
LEFT JOIN T t ON t.TenantId = ts.TenantId
OUTER APPLY (SELECT TOP 1 l.Q1, l.Q2, l.Q3 FROM #L l
             WHERE l.TenantId = ts.TenantId AND l.Vis = 1
               AND (l.Q1 IS NOT NULL OR l.Q2 IS NOT NULL OR l.Q3 IS NOT NULL)
             ORDER BY l.Rn) q;

DELETE FROM #Plan WHERE EcN = 0 AND WcN = 0 AND SmsOn = 0 AND EmOn = 0 AND FltOn = 0 AND VisOn = 0;

-- 5. report (same in dry run and apply)
SELECT LEFT(p.TenantId, 8) AS tenant8,
  CASE sub.SubscriptionType WHEN 3 THEN 'paid' WHEN 2 THEN 'trial' ELSE 'free' END AS [plan],
  p.EcN AS contacts_added, p.WcN AS creators_added,
  CASE WHEN p.SmsOn = 1 THEN 'ON' ELSE '' END AS sms, CASE WHEN p.EmOn = 1 THEN 'ON' ELSE '' END AS email,
  CASE WHEN p.FltOn = 1 THEN 'ON' ELSE '' END AS o365_filter,
  CASE WHEN p.VisOn = 1 THEN CASE WHEN p.QFill = 1 THEN 'ON+questions' ELSE 'ON' END ELSE '' END AS visitor
FROM #Plan p
OUTER APPLY (SELECT TOP 1 x.SubscriptionType FROM dbo.TenantSubscription x WHERE x.TenantId = p.TenantId AND x.IsCurrent = 1) sub
ORDER BY CASE sub.SubscriptionType WHEN 3 THEN 0 WHEN 2 THEN 1 ELSE 2 END, p.TenantId;

SELECT CASE WHEN @Apply = 1 THEN 'APPLY' ELSE 'DRY RUN' END AS mode,
  COUNT(*) AS tenants, SUM(EcN) AS contacts_added, SUM(WcN) AS creators_added,
  SUM(CAST(SmsOn AS int)) AS sms_on, SUM(CAST(EmOn AS int)) AS email_on,
  SUM(CAST(FltOn AS int)) AS o365_on, SUM(CAST(VisOn AS int)) AS visitor_on, SUM(CAST(QFill AS int)) AS questions_filled
FROM #Plan;

IF @Apply = 0
BEGIN
  PRINT '08: dry run only, nothing changed. Set @Apply = 1 to apply.';
  RETURN;
END;

-- 6. apply
IF OBJECT_ID(N'mig.SettingFix08Backup', N'U') IS NULL
  CREATE TABLE mig.SettingFix08Backup (
    BackupId int IDENTITY(1,1) PRIMARY KEY,
    TenantId nvarchar(64) NOT NULL,
    EmergencyContactsJson nvarchar(max) NULL, WhoCanCreateIncident nvarchar(max) NULL,
    SendSms bit NULL, SendEmail bit NULL, LocationFilterEnabled bit NULL, VisitorCheckEnabled bit NULL,
    VisitorQuestion1 nvarchar(max) NULL, VisitorQuestion2 nvarchar(max) NULL, VisitorQuestion3 nvarchar(max) NULL,
    UpdatedOn datetime2 NULL, UpdatedBy nvarchar(255) NULL,
    SavedOn datetime2 NOT NULL DEFAULT SYSUTCDATETIME());

BEGIN TRAN;

INSERT INTO mig.SettingFix08Backup (TenantId, EmergencyContactsJson, WhoCanCreateIncident, SendSms, SendEmail,
  LocationFilterEnabled, VisitorCheckEnabled, VisitorQuestion1, VisitorQuestion2, VisitorQuestion3, UpdatedOn, UpdatedBy)
SELECT ts.TenantId, ts.EmergencyContactsJson, ts.WhoCanCreateIncident, ts.SendSms, ts.SendEmail,
  ts.LocationFilterEnabled, ts.VisitorCheckEnabled, ts.VisitorQuestion1, ts.VisitorQuestion2, ts.VisitorQuestion3, ts.UpdatedOn, ts.UpdatedBy
FROM dbo.TenantSetting ts JOIN #Plan p ON p.TenantId = ts.TenantId;

UPDATE ts SET
  EmergencyContactsJson = p.NewEc,
  WhoCanCreateIncident  = p.NewWc,
  SendSms               = CASE WHEN p.SmsOn = 1 THEN 1 ELSE ts.SendSms END,
  SendEmail             = CASE WHEN p.EmOn  = 1 THEN 1 ELSE ts.SendEmail END,
  LocationFilterEnabled = CASE WHEN p.FltOn = 1 THEN 1 ELSE ts.LocationFilterEnabled END,
  VisitorCheckEnabled   = CASE WHEN p.VisOn = 1 THEN 1 ELSE ts.VisitorCheckEnabled END,
  VisitorQuestion1      = CASE WHEN p.QFill = 1 THEN p.Q1 ELSE ts.VisitorQuestion1 END,
  VisitorQuestion2      = CASE WHEN p.QFill = 1 THEN p.Q2 ELSE ts.VisitorQuestion2 END,
  VisitorQuestion3      = CASE WHEN p.QFill = 1 THEN p.Q3 ELSE ts.VisitorQuestion3 END,
  UpdatedOn             = SYSUTCDATETIME(),
  UpdatedBy             = @By
FROM dbo.TenantSetting ts JOIN #Plan p ON p.TenantId = ts.TenantId;

DECLARE @n int = @@ROWCOUNT;
COMMIT;
PRINT CONCAT('08: applied, TenantSetting rows updated: ', @n);
