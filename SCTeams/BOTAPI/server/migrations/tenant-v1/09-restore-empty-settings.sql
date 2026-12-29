/* =====================================================================
   Safety Check: tenant-v1: 09 RESTORE EMPTY TENANT SETTINGS (one-off fix, run after 08)
   02-migrate (rule D3) took each tenant setting from the latest-updated team. Where that
   team had a field empty and another team had it set, the value was lost. This script fills
   those fields from dbo.zz_legacy_MSTeamsInstallationDetails (copy-time data):
     PhoneField, IntegrationConfigJson, IncidentChannels, FollowUpChannels,
     SmsInfoDisplay, SosChannels, DefaultLanguage.
   Rule: only a field that is NULL or blank NOW is filled (a value set after cutover is never
   overwritten), from the latest-updated old team of the tenant that had a non-blank value.
   @Apply = 0 (default): dry run, prints the changes, writes nothing.
   @Apply = 1: saves old values to mig.SettingFix09Backup, then updates dbo.TenantSetting
   in one transaction. Re-runnable: a second run finds nothing to change.
   ===================================================================== */
SET NOCOUNT ON;
SET XACT_ABORT ON;

DECLARE @Apply bit = 0;   -- 0 = dry run, 1 = apply
DECLARE @By nvarchar(100) = N'fix:09-restore-empty-settings';

IF DB_NAME() NOT IN (N'AreYouSafeTeamsAppProduction', N'AreYouSafeTeamsAppProduction_Copy', N'DevelopmentAreYouSafeTeamsApp')
  THROW 50090, '09: unexpected database, stopped', 1;
IF OBJECT_ID(N'dbo.zz_legacy_MSTeamsInstallationDetails', N'U') IS NULL
  THROW 50091, '09: dbo.zz_legacy_MSTeamsInstallationDetails is missing, stopped', 1;

DROP TABLE IF EXISTS #V, #Plan;

-- 1. non-blank old values per tenant and field, latest-updated team first
SELECT l.user_tenant_id AS TenantId, v.F, v.Val,
       ROW_NUMBER() OVER (PARTITION BY l.user_tenant_id, v.F ORDER BY l.LastUpdatedDateTime DESC, l.id DESC) AS Rn
INTO #V
FROM dbo.zz_legacy_MSTeamsInstallationDetails l
CROSS APPLY (VALUES
  ('PhoneField',            CAST(l.PHONE_FIELD AS nvarchar(max))),
  ('IntegrationConfigJson', CAST(l.INTEGRATION_CONFIGURE AS nvarchar(max))),
  ('IncidentChannels',      CAST(l.SEND_INCIDENT_MESSAGES_VIA AS nvarchar(max))),
  ('FollowUpChannels',      CAST(l.FOLLOW_UP_INCIDENT_NOTIFICATION AS nvarchar(max))),
  ('SmsInfoDisplay',        CAST(l.SMS_INFO_DISPLAY AS nvarchar(max))),
  ('SosChannels',           CAST(l.SOS_NOTIFICATION AS nvarchar(max))),
  ('DefaultLanguage',       CAST(l.LANGUAGE AS nvarchar(max)))
) v(F, Val)
WHERE ISNULL(l.user_tenant_id, '') <> ''
  AND NULLIF(LTRIM(RTRIM(v.Val)), '') IS NOT NULL
  AND LOWER(LTRIM(RTRIM(v.Val))) NOT IN ('null', 'undefined')
  AND EXISTS (SELECT 1 FROM dbo.TenantSetting ts WHERE ts.TenantId = l.user_tenant_id);
DELETE FROM #V WHERE Rn > 1;

-- 2. what to fill: fields that are blank now and have an old value
SELECT ts.TenantId,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.PhoneField, ''))), '') IS NULL THEN pf.Val END AS PhoneField,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.IntegrationConfigJson, ''))), '') IS NULL THEN ic.Val END AS IntegrationConfigJson,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.IncidentChannels, ''))), '') IS NULL THEN ich.Val END AS IncidentChannels,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.FollowUpChannels, ''))), '') IS NULL THEN fu.Val END AS FollowUpChannels,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(CAST(ts.SmsInfoDisplay AS nvarchar(max)), ''))), '') IS NULL THEN sd.Val END AS SmsInfoDisplay,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(CAST(ts.SosChannels AS nvarchar(max)), ''))), '') IS NULL THEN sc.Val END AS SosChannels,
  CASE WHEN NULLIF(LTRIM(RTRIM(ISNULL(ts.DefaultLanguage, ''))), '') IS NULL THEN dl.Val END AS DefaultLanguage
INTO #Plan
FROM dbo.TenantSetting ts
LEFT JOIN #V pf  ON pf.TenantId  = ts.TenantId AND pf.F  = 'PhoneField'
LEFT JOIN #V ic  ON ic.TenantId  = ts.TenantId AND ic.F  = 'IntegrationConfigJson'
LEFT JOIN #V ich ON ich.TenantId = ts.TenantId AND ich.F = 'IncidentChannels'
LEFT JOIN #V fu  ON fu.TenantId  = ts.TenantId AND fu.F  = 'FollowUpChannels'
LEFT JOIN #V sd  ON sd.TenantId  = ts.TenantId AND sd.F  = 'SmsInfoDisplay'
LEFT JOIN #V sc  ON sc.TenantId  = ts.TenantId AND sc.F  = 'SosChannels'
LEFT JOIN #V dl  ON dl.TenantId  = ts.TenantId AND dl.F  = 'DefaultLanguage';

DELETE FROM #Plan WHERE PhoneField IS NULL AND IntegrationConfigJson IS NULL AND IncidentChannels IS NULL
  AND FollowUpChannels IS NULL AND SmsInfoDisplay IS NULL AND SosChannels IS NULL AND DefaultLanguage IS NULL;

-- 3. report (same in dry run and apply)
SELECT LEFT(p.TenantId, 8) AS tenant8,
  CASE sub.SubscriptionType WHEN 3 THEN 'paid' WHEN 2 THEN 'trial' ELSE 'free' END AS [plan],
  p.PhoneField AS phone_field,
  CASE WHEN p.IntegrationConfigJson IS NULL THEN '' ELSE CONCAT(LEN(p.IntegrationConfigJson), ' chars, o365=',
       ISNULL(JSON_VALUE(p.IntegrationConfigJson, '$.office365.enabled'), '?'), ', sms=',
       ISNULL(JSON_VALUE(p.IntegrationConfigJson, '$.channels.sms.enabled'), '?')) END AS integration_config,
  CASE WHEN ts.LocationFilterEnabled = 1 THEN 'on' ELSE 'off' END AS o365_setting_now,
  CASE WHEN ts.SendSms = 1 THEN 'on' ELSE 'off' END AS sms_setting_now,
  ISNULL(p.IncidentChannels, '') AS incident_channels, ISNULL(p.FollowUpChannels, '') AS followup_channels,
  ISNULL(p.SmsInfoDisplay, '') AS sms_info, ISNULL(p.SosChannels, '') AS sos_channels, ISNULL(p.DefaultLanguage, '') AS language
FROM #Plan p
JOIN dbo.TenantSetting ts ON ts.TenantId = p.TenantId
OUTER APPLY (SELECT TOP 1 x.SubscriptionType FROM dbo.TenantSubscription x WHERE x.TenantId = p.TenantId AND x.IsCurrent = 1) sub
ORDER BY CASE sub.SubscriptionType WHEN 3 THEN 0 WHEN 2 THEN 1 ELSE 2 END, p.TenantId;

SELECT CASE WHEN @Apply = 1 THEN 'APPLY' ELSE 'DRY RUN' END AS mode, COUNT(*) AS tenants,
  COUNT(PhoneField) AS phone_field, COUNT(IntegrationConfigJson) AS integration_config,
  COUNT(IncidentChannels) AS incident_channels, COUNT(FollowUpChannels) AS followup_channels,
  COUNT(SmsInfoDisplay) AS sms_info, COUNT(SosChannels) AS sos_channels, COUNT(DefaultLanguage) AS language
FROM #Plan;

IF @Apply = 0
BEGIN
  PRINT '09: dry run only, nothing changed. Set @Apply = 1 to apply.';
  RETURN;
END;

-- 4. apply
IF OBJECT_ID(N'mig.SettingFix09Backup', N'U') IS NULL
  CREATE TABLE mig.SettingFix09Backup (
    BackupId int IDENTITY(1,1) PRIMARY KEY,
    TenantId nvarchar(64) NOT NULL,
    PhoneField nvarchar(max) NULL, IntegrationConfigJson nvarchar(max) NULL,
    IncidentChannels nvarchar(max) NULL, FollowUpChannels nvarchar(max) NULL,
    SmsInfoDisplay nvarchar(max) NULL, SosChannels nvarchar(max) NULL, DefaultLanguage nvarchar(max) NULL,
    UpdatedOn datetime2 NULL, UpdatedBy nvarchar(255) NULL,
    SavedOn datetime2 NOT NULL DEFAULT SYSUTCDATETIME());

BEGIN TRAN;

INSERT INTO mig.SettingFix09Backup (TenantId, PhoneField, IntegrationConfigJson, IncidentChannels, FollowUpChannels,
  SmsInfoDisplay, SosChannels, DefaultLanguage, UpdatedOn, UpdatedBy)
SELECT ts.TenantId, ts.PhoneField, ts.IntegrationConfigJson, ts.IncidentChannels, ts.FollowUpChannels,
  ts.SmsInfoDisplay, ts.SosChannels, ts.DefaultLanguage, ts.UpdatedOn, ts.UpdatedBy
FROM dbo.TenantSetting ts JOIN #Plan p ON p.TenantId = ts.TenantId;

UPDATE ts SET
  PhoneField            = COALESCE(p.PhoneField, ts.PhoneField),
  IntegrationConfigJson = COALESCE(p.IntegrationConfigJson, ts.IntegrationConfigJson),
  IncidentChannels      = COALESCE(p.IncidentChannels, ts.IncidentChannels),
  FollowUpChannels      = COALESCE(p.FollowUpChannels, ts.FollowUpChannels),
  SmsInfoDisplay        = COALESCE(p.SmsInfoDisplay, ts.SmsInfoDisplay),
  SosChannels           = COALESCE(p.SosChannels, ts.SosChannels),
  DefaultLanguage       = COALESCE(p.DefaultLanguage, ts.DefaultLanguage),
  UpdatedOn             = SYSUTCDATETIME(),
  UpdatedBy             = @By
FROM dbo.TenantSetting ts JOIN #Plan p ON p.TenantId = ts.TenantId;

DECLARE @n int = @@ROWCOUNT;
COMMIT;
PRINT CONCAT('09: applied, TenantSetting rows updated: ', @n);
