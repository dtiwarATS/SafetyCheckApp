-- Safety Check subscription portal: one-time handoff keys (see server/session.js).
-- Only the SHA-256 of each key is stored. A key is valid for HANDOFF_TTL_SECONDS (60 s)
-- and can be used once (USED_ON is set atomically on exchange).
-- Run once per database (staging and production) before deploying the portal.
IF OBJECT_ID(N'dbo.SC_PORTAL_HANDOFF', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.SC_PORTAL_HANDOFF (
    CODE_HASH  CHAR(64)       NOT NULL CONSTRAINT PK_SC_PORTAL_HANDOFF PRIMARY KEY,
    PAYLOAD    NVARCHAR(2000) NOT NULL,  -- JSON: tenantId, oid, email, name, teamId, src, verified
    EXPIRES_ON DATETIME2      NOT NULL,
    USED_ON    DATETIME2      NULL,
    CREATED_ON DATETIME2      NOT NULL CONSTRAINT DF_SC_PORTAL_HANDOFF_CREATED DEFAULT (SYSUTCDATETIME())
  );
  CREATE INDEX IX_SC_PORTAL_HANDOFF_EXPIRES ON dbo.SC_PORTAL_HANDOFF (EXPIRES_ON);
END
