-- Device integrations v5: source of each alarm alert, shown by Settings > Alarms & Sensors "Test"
-- ("Test alert received just now from FA-PUNE-A (Fire alarm - Building A)").
-- Source = CAP <sender>/<senderName>, JSON source/sourceName (services/devices/alarmInbound.js).
-- Additive and idempotent: safe to run more than once. Requires device-integrations.sql.
-- Run it BEFORE deploying the BOTAPI build that writes these columns.

IF COL_LENGTH('dbo.DEVICE_ALERT_LOG', 'source_ref') IS NULL
  ALTER TABLE dbo.DEVICE_ALERT_LOG ADD source_ref NVARCHAR(255) NULL
GO
IF COL_LENGTH('dbo.DEVICE_ALERT_LOG', 'source_name') IS NULL
  ALTER TABLE dbo.DEVICE_ALERT_LOG ADD source_name NVARCHAR(255) NULL
GO
