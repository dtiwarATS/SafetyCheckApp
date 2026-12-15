/*
  One-off data fix: teams with more than one INSTALLATION_DETAILS row (one row per installer).

  Before this fix each installer's row held its own settings, so admins saw different settings and
  saves were silently skipped. The new code reads/writes settings per TEAM, so all rows of a team
  must hold the same values first.

  What it does, per team with > 1 row:
    - SUPER_USRS  = union of every row's super users, unique by userid, installers removed
                    (installers are admins in the new code)
    - send / reminder options = values from the newest row (highest INSTALLATION_DETAILS_ID)

  Run order:
    1) STEP 0 backup
    2) STEP 1 preview -> review the MERGED_SUPER_USRS per team (expected teams on 2026-11-26:
       T026PEXRF, T0352FDBCFM, T0451MZP961, T050MNS4N, T9U2U104U, TTDU86BUL)
    3) STEP 2 apply (in a transaction; check the row count, then COMMIT)
  Run in a quiet window (Basic tier). STEP 2 fires the audit triggers.
  Deploy order: API first, run this script, then deploy the bot.

  REQUIRES the API build with the getDataForReminders fix (IncidentRepository: both
  INSTALLATION_DETAILS subqueries use TOP 1 ... ORDER BY INSTALLATION_DETAILS_ID DESC).
  Without it, follow-up reminders fail with "Subquery returned more than 1 value" for every
  team whose rows all end up with SEND_REMINDERS = 1 (seen on prod 2026-11-26 for T026PEXRF).
*/

-- STEP 0: backup ---------------------------------------------------------------
SELECT * INTO INSTALLATION_DETAILS_BAK_20261126 FROM INSTALLATION_DETAILS;


-- STEP 1: preview --------------------------------------------------------------
IF OBJECT_ID('tempdb..#merged') IS NOT NULL DROP TABLE #merged;

WITH multi AS (
    SELECT TEAM_ID FROM INSTALLATION_DETAILS GROUP BY TEAM_ID HAVING COUNT(*) > 1
),
su AS (
    SELECT d.TEAM_ID, j.userid, j.username,
           ROW_NUMBER() OVER (PARTITION BY d.TEAM_ID, j.userid
                              ORDER BY d.INSTALLATION_DETAILS_ID DESC) AS rn
    FROM INSTALLATION_DETAILS d
    JOIN multi m ON m.TEAM_ID = d.TEAM_ID
    CROSS APPLY OPENJSON(CASE WHEN ISJSON(d.SUPER_USRS) = 1 THEN d.SUPER_USRS ELSE '[]' END)
         WITH (userid NVARCHAR(50) '$.userid', username NVARCHAR(255) '$.username') j
    WHERE j.userid IS NOT NULL
      AND j.userid NOT IN (SELECT x.USR_ID FROM INSTALLATION_DETAILS x WHERE x.TEAM_ID = d.TEAM_ID)
)
SELECT m.TEAM_ID,
       ISNULL((SELECT s.userid, s.username
               FROM su s
               WHERE s.TEAM_ID = m.TEAM_ID AND s.rn = 1
               ORDER BY s.username
               FOR JSON PATH), '[]') AS MERGED_SUPER_USRS
INTO #merged
FROM multi m;

-- current values per row next to the merged list
SELECT d.TEAM_ID, d.INSTALLATION_DETAILS_ID, d.USR_ID, d.USR_NAME,
       d.SUPER_USRS AS CURRENT_SUPER_USRS, mg.MERGED_SUPER_USRS,
       d.SEND_OG_MSG_VIA, d.SEND_FOLLOWUP_MSG_VIA, d.SEND_REMINDERS, d.REMINDER_COUNT, d.REMINDER_PERIOD,
       d.IsSingleResponseLinkInSMS
FROM INSTALLATION_DETAILS d
JOIN #merged mg ON mg.TEAM_ID = d.TEAM_ID
ORDER BY d.TEAM_ID, d.INSTALLATION_DETAILS_ID;


-- STEP 2: apply ----------------------------------------------------------------
BEGIN TRAN;

UPDATE d SET
    SUPER_USRS                = mg.MERGED_SUPER_USRS,
    SEND_OG_MSG_VIA           = n.SEND_OG_MSG_VIA,
    SEND_FOLLOWUP_MSG_VIA     = n.SEND_FOLLOWUP_MSG_VIA,
    SEND_REMINDERS            = n.SEND_REMINDERS,
    REMINDER_COUNT            = n.REMINDER_COUNT,
    REMINDER_PERIOD           = n.REMINDER_PERIOD,
    IsSingleResponseLinkInSMS = n.IsSingleResponseLinkInSMS
FROM INSTALLATION_DETAILS d
JOIN #merged mg ON mg.TEAM_ID = d.TEAM_ID
CROSS APPLY (SELECT TOP 1 z.SEND_OG_MSG_VIA, z.SEND_FOLLOWUP_MSG_VIA, z.SEND_REMINDERS,
                          z.REMINDER_COUNT, z.REMINDER_PERIOD, z.IsSingleResponseLinkInSMS
             FROM INSTALLATION_DETAILS z
             WHERE z.TEAM_ID = d.TEAM_ID
             ORDER BY z.INSTALLATION_DETAILS_ID DESC) n;

SELECT @@ROWCOUNT AS rows_updated;   -- expected: total rows of the multi-row teams (14 on 2026-11-26: 4 + 5 x 2)

-- check, then run ONE of:
-- COMMIT;
-- ROLLBACK;
