// SOS reminders only "going forward": the reminder jobs skip SOS requests (and, after acknowledgement,
// first-responder replies) from before SOS_REMINDERS_START_AT, so turning reminders on for everyone
// at deploy does not send a burst of reminders for requests that were already open.
//
// SOS_REMINDERS_START_AT: UTC date-time, e.g. 2027-01-10T18:00:00Z.
// Not set -> DEFAULT_SOS_REMINDERS_START_AT (30 Dec 2026, 12:00 PM IST).
// Not a valid date -> the same default, with a warning.

const DEFAULT_SOS_REMINDERS_START_AT = "2026-12-30T06:30:00Z"; // 30 Dec 2026 12:00 IST (UTC+05:30)

/** Returns a SQL datetime2 literal for the start time (never null). */
const getSosRemindersStartSql = () => {
  const raw = String(process.env.SOS_REMINDERS_START_AT || "").trim();
  let d = new Date(raw || DEFAULT_SOS_REMINDERS_START_AT);
  if (Number.isNaN(d.getTime())) {
    console.warn(
      `SOS_REMINDERS_START_AT is not a valid date; using the default ${DEFAULT_SOS_REMINDERS_START_AT}`,
    );
    d = new Date(DEFAULT_SOS_REMINDERS_START_AT);
  }
  // ISO 8601 (style 126), from a parsed Date only, so nothing user-typed reaches the SQL text
  return `CONVERT(datetime2, '${d.toISOString().slice(0, 23)}', 126)`;
};

module.exports = { getSosRemindersStartSql, DEFAULT_SOS_REMINDERS_START_AT };
