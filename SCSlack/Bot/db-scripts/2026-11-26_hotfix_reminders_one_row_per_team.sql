/*
  PROD HOTFIX (data only, no deploy): follow-up reminders failing for T026PEXRF
  Error: "Subquery returned more than 1 value" in getDataForReminders (every 2 minutes).

  Why: after the multi-install-row merge, every row of a team has SEND_REMINDERS = 1.
    - getDataForReminders reads (SELECT REMINDER_COUNT ... WHERE TEAM_ID = @T AND SEND_REMINDERS = 1)
      -> returns one value per row -> SQL error.
    - getTeamsForReminders returns one entry per row with SEND_REMINDERS = 1
      -> the job would process the same team several times per run.

  Fix: keep SEND_REMINDERS = 1 only on the newest row of each multi-row team
  (the newest row is the one the merge copied from; its SEND_REMINDER_ENABLED_AT is the original date).
  1 -> 0 does NOT fire trg_UpdateSendReminderEnabled (it only reacts to 0 -> 1 or a REMINDER_COUNT change).

  Safe to keep after the API deploy too: the fixed API reads the newest row.
  NOTE: once the new bot is live, saving Settings sets all rows of the team again, so the API build
  with the getDataForReminders / getTeamsForReminders fix must be deployed together with (or before) the bot.
*/

-- 1) PREVIEW: rows that will be switched off (expect T026PEXRF x3, plus 1 per two-row team that has reminders on)
SELECT d.TEAM_ID, d.INSTALLATION_DETAILS_ID, d.USR_ID, d.USR_NAME, d.SEND_REMINDERS, d.REMINDER_COUNT, d.SEND_REMINDER_ENABLED_AT
FROM INSTALLATION_DETAILS d
WHERE d.SEND_REMINDERS = 1
  AND EXISTS (SELECT 1 FROM INSTALLATION_DETAILS n
              WHERE n.TEAM_ID = d.TEAM_ID
                AND n.INSTALLATION_DETAILS_ID > d.INSTALLATION_DETAILS_ID)
ORDER BY d.TEAM_ID, d.INSTALLATION_DETAILS_ID;

-- 2) APPLY
BEGIN TRAN;

UPDATE d SET SEND_REMINDERS = 0
FROM INSTALLATION_DETAILS d
WHERE d.SEND_REMINDERS = 1
  AND EXISTS (SELECT 1 FROM INSTALLATION_DETAILS n
              WHERE n.TEAM_ID = d.TEAM_ID
                AND n.INSTALLATION_DETAILS_ID > d.INSTALLATION_DETAILS_ID);

SELECT @@ROWCOUNT AS rows_switched_off;   -- must match the preview row count

-- 3) CHECK: every team must now have at most 1 row with SEND_REMINDERS = 1 (expect no rows)
SELECT TEAM_ID, COUNT(*) AS reminder_rows
FROM INSTALLATION_DETAILS
WHERE SEND_REMINDERS = 1
GROUP BY TEAM_ID
HAVING COUNT(*) > 1;

-- then run ONE of:
-- COMMIT;
-- ROLLBACK;
