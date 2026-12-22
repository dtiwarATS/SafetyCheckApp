const { sql, getPool } = require("./db");

const PAID_SUBSCRIPTION_TYPE = 3;
const PAID_EXPIRY_GRACE_DAYS = 3;
const MAX_UPDATE_USERS = 5000;
const IN_CHUNK_SIZE = 500;

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// Tenant model: users are stored once per tenant (dbo.TenantUser); teams are only links
// (dbo.TeamMember). The teams listed are the tenant's teams that still have the bot.
const TENANT_TEAMS_SQL = `
  SELECT TeamId AS team_id
  FROM dbo.Team
  WHERE TenantId = @tenantId
    AND IsBotInstalled = 1
`;

const USERS_SQL = `
  SELECT
    U.AadObjectId AS aadObjectId,
    U.DisplayName AS UserName,
    U.Email AS UserEmail,
    U.BotUserId AS UserId,
    CAST(U.HasLicense AS INT) AS hasLicense,
    CASE WHEN EXISTS (
      SELECT 1 FROM dbo.TenantAdmin A WHERE A.TenantId = U.TenantId AND A.TenantUserId = U.TenantUserId
    ) THEN 1 ELSE 0 END AS isAdmin,
    (SELECT COUNT(*) FROM dbo.TeamMember M
       JOIN dbo.Team T ON T.TeamId = M.TeamId AND T.IsBotInstalled = 1
      WHERE M.TenantUserId = U.TenantUserId) AS teamCount
  FROM dbo.TenantUser U
  WHERE U.TenantId = @tenantId
    AND U.IsActive = 1
  ORDER BY U.DisplayName
`;

const toDateOnly = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toISOString().split("T")[0];
};

const describePlan = (termUnit) => {
  switch (termUnit) {
    case "P1Y":
      return "Annual";
    case "P1M":
      return "Monthly";
    default:
      return termUnit || "";
  }
};

// Status column first (set by the webhook), then the legacy rules.
const computeStatus = (sub) => {
  const action = (sub.Action || "").toString();
  if (Number(sub.SubscriptionType) !== PAID_SUBSCRIPTION_TYPE) return "Unsubscribed";
  if (sub.Status === "Suspended" || /^suspend/i.test(action)) return "Suspended";
  if (sub.Status === "Unsubscribed" || /^unsubscribe/i.test(action)) return "Unsubscribed";
  if (sub.ExpiryDate) {
    const expiry = new Date(sub.ExpiryDate);
    if (!Number.isNaN(expiry.getTime())) {
      // Paid plans stay Active until ExpiryDate + 3 days. Display still uses stored ExpiryDate.
      const graceExpiry = new Date(
        expiry.getTime() + PAID_EXPIRY_GRACE_DAYS * 24 * 60 * 60 * 1000,
      );
      if (graceExpiry < new Date()) return "Expired";
    }
  }
  return "Active";
};

// `executor` is either a pool or a transaction; both expose request().
const newRequest = (executor, tenantId) => {
  const request = executor.request();
  request.input("tenantId", sql.NVarChar(64), tenantId);
  return request;
};

const getTenantSubscription = async (executor, tenantId, { lock = false } = {}) => {
  const hint = lock ? "WITH (UPDLOCK, HOLDLOCK)" : "";
  const result = await newRequest(executor, tenantId).query(`
    SELECT TOP 1
      TenantSubscriptionId,
      MarketplaceSubscriptionId AS SubscriptionId, SubscriptionDate, ExpiryDate, TermUnit,
      SubscriptionType, UserLimit, LastAction AS Action, PurchaserEmail AS UserEmailId, Status
    FROM dbo.TenantSubscription ${hint}
    WHERE TenantId = @tenantId AND IsCurrent = 1
  `);
  const row = result.recordset[0];
  if (!row) return null;
  const status = computeStatus(row);
  return {
    tenantSubscriptionId: row.TenantSubscriptionId,
    subscriptionId: row.SubscriptionId,
    startDate: toDateOnly(row.SubscriptionDate),
    endDate: toDateOnly(row.ExpiryDate),
    termUnit: row.TermUnit,
    planType: describePlan(row.TermUnit),
    subscriptionType: row.SubscriptionType,
    userLimit: Number(row.UserLimit) || 0,
    action: row.Action,
    purchaserEmail: row.UserEmailId,
    status,
    isActive: status === "Active",
  };
};

// One row per (person, installed team) for the tenant, with the team name for display.
const USER_TEAMS_SQL = `
  SELECT U.AadObjectId AS aadObjectId, T.TeamId AS teamId, T.Name AS teamName
  FROM dbo.TenantUser U
  JOIN dbo.TeamMember M ON M.TenantUserId = U.TenantUserId
  JOIN dbo.Team T ON T.TeamId = M.TeamId AND T.IsBotInstalled = 1
  WHERE U.TenantId = @tenantId AND U.IsActive = 1
`;

const byTeamName = (a, b) => a.teamName.localeCompare(b.teamName, undefined, { sensitivity: "base" });

const getTenantUserTeams = async (executor, tenantId) => {
  const result = await newRequest(executor, tenantId).query(USER_TEAMS_SQL);
  const byUser = new Map();
  for (const row of result.recordset) {
    const key = String(row.aadObjectId).toLowerCase();
    if (!byUser.has(key)) byUser.set(key, []);
    byUser.get(key).push({ teamId: row.teamId, teamName: row.teamName || "" });
  }
  for (const teams of byUser.values()) teams.sort(byTeamName);
  return byUser;
};

const getTenantUsers = async (executor, tenantId) => {
  // Sequential on purpose: a transaction can only run one request at a time.
  const result = await newRequest(executor, tenantId).query(USERS_SQL);
  const teamsByUser = await getTenantUserTeams(executor, tenantId);
  return result.recordset.map((row) => ({
    teams: teamsByUser.get(String(row.aadObjectId).toLowerCase()) || [],
    aadObjectId: row.aadObjectId,
    UserId: row.aadObjectId, // stable key for the UI (distinct per person)
    teamsUserId: row.UserId,
    UserName: row.UserName,
    UserEmail: row.UserEmail,
    hasLicense: row.hasLicense === 1,
    isAdmin: row.isAdmin === 1,
    teamCount: row.teamCount,
  }));
};

const getTenantTeams = async (executor, tenantId) => {
  const result = await newRequest(executor, tenantId).query(
    `SELECT TeamId AS teamId, ISNULL(Name, '') AS teamName FROM dbo.Team WHERE TenantId = @tenantId AND IsBotInstalled = 1`
  );
  return result.recordset.sort(byTeamName);
};

const getPurchaserName = async (executor, tenantId, purchaserEmail) => {
  if (!purchaserEmail) return "";
  const request = newRequest(executor, tenantId);
  request.input("email", sql.NVarChar(320), purchaserEmail);
  const result = await request.query(`
    SELECT TOP 1 DisplayName AS user_name
    FROM dbo.TenantUser
    WHERE TenantId = @tenantId AND Email = @email
    ORDER BY IsActive DESC
  `);
  return result.recordset[0]?.user_name || "";
};

const buildPayload = async (executor, tenantId, subscription) => {
  // Sequential: executor may be a transaction.
  const users = await getTenantUsers(executor, tenantId);
  const teams = await getTenantTeams(executor, tenantId);
  const userName = await getPurchaserName(executor, tenantId, subscription.purchaserEmail);
  const usedLicense = users.filter((u) => u.hasLicense).length;
  return {
    tenantId,
    purchaserEmail: subscription.purchaserEmail || "",
    teams,
    SubscriptionId: subscription.subscriptionId,
    startDate: subscription.startDate,
    endDate: subscription.endDate,
    termUnit: subscription.termUnit,
    planType: subscription.planType,
    status: subscription.status,
    isActive: subscription.isActive,
    userName,
    totalLicensePurchased: subscription.userLimit,
    usedLicense,
    availableLicense: Math.max(subscription.userLimit - usedLicense, 0),
    teamCount: teams.length,
    teamMemberCount: users.length,
    isBotInstalledInTeam: teams.length > 0,
    userInfo: users,
  };
};

const getTenantLicenseData = async (tenantId) => {
  const pool = await getPool();
  const subscription = await getTenantSubscription(pool, tenantId);
  if (!subscription) {
    throw new HttpError(404, "No subscription found for this tenant.");
  }
  return buildPayload(pool, tenantId, subscription);
};

const chunk = (items, size) => {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
};

const validateUserList = (userList) => {
  if (!Array.isArray(userList) || userList.length === 0) {
    throw new HttpError(400, "userList must be a non-empty array.");
  }
  if (userList.length > MAX_UPDATE_USERS) {
    throw new HttpError(400, `userList cannot exceed ${MAX_UPDATE_USERS} users.`);
  }
  const changes = new Map();
  for (const entry of userList) {
    const id = entry && typeof entry.aadObjectId === "string" ? entry.aadObjectId.trim() : "";
    if (!id || typeof entry.hasLicense !== "boolean") {
      throw new HttpError(
        400,
        "Each user needs a string aadObjectId and a boolean hasLicense."
      );
    }
    changes.set(id.toLowerCase(), { aadObjectId: id, hasLicense: entry.hasLicense });
  }
  return changes;
};

const applyLicenseFlag = async (transaction, tenantId, aadObjectIds, hasLicense) => {
  for (const ids of chunk(aadObjectIds, IN_CHUNK_SIZE)) {
    const request = newRequest(transaction, tenantId);
    request.input("hasLicense", sql.Bit, hasLicense);
    const params = ids.map((id, i) => {
      request.input(`u${i}`, sql.NVarChar(64), id);
      return `@u${i}`;
    });
    // One row per person in the tenant; users of another tenant can't be touched.
    await request.query(`
      UPDATE dbo.TenantUser
      SET HasLicense = @hasLicense,
          LicenseAssignedOn = CASE WHEN @hasLicense = 1 THEN ISNULL(LicenseAssignedOn, SYSUTCDATETIME()) END,
          UpdatedOn = SYSUTCDATETIME()
      WHERE AadObjectId IN (${params.join(",")})
        AND TenantId = @tenantId
    `);
  }
};

const updateTenantLicenses = async (tenantId, userList) => {
  const changes = validateUserList(userList);
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    // Lock the subscription row so concurrent updates for a tenant serialise.
    const subscription = await getTenantSubscription(transaction, tenantId, { lock: true });
    if (!subscription) throw new HttpError(404, "No subscription found for this tenant.");
    if (!subscription.isActive) {
      throw new HttpError(
        409,
        `Licenses cannot be changed while the subscription is ${subscription.status}.`
      );
    }

    const users = await getTenantUsers(transaction, tenantId);
    // Same normalisation as validateUserList (trim + lower case) so ids always compare equal.
    const byId = new Map(users.map((u) => [String(u.aadObjectId).trim().toLowerCase(), u]));

    const toAssign = [];
    const toRemove = [];
    const adminBlocked = [];
    let unmatchedRemovals = 0;
    for (const [key, change] of changes) {
      const user = byId.get(key);
      if (!user) {
        // Not in the list above (e.g. inactive): apply anyway. The UPDATE only touches
        // rows of this tenant, so users of another tenant can't be changed this way.
        if (change.hasLicense) {
          toAssign.push(change.aadObjectId);
        } else {
          toRemove.push(change.aadObjectId);
          unmatchedRemovals += 1;
        }
        continue;
      }
      if (user.hasLicense === change.hasLicense) continue;
      if (change.hasLicense) {
        toAssign.push(user.aadObjectId);
      } else if (user.isAdmin) {
        adminBlocked.push(user.UserEmail || user.aadObjectId);
      } else {
        toRemove.push(user.aadObjectId);
      }
    }
    if (adminBlocked.length) {
      throw new HttpError(
        400,
        "Admin users must keep their license. Remove their admin access first.",
        { admins: adminBlocked }
      );
    }

    const currentUsed = users.filter((u) => u.hasLicense).length;
    const newUsed = currentUsed + toAssign.length - (toRemove.length - unmatchedRemovals);
    if (newUsed > subscription.userLimit && newUsed > currentUsed) {
      throw new HttpError(
        409,
        `You can assign licenses to up to ${subscription.userLimit} users.`,
        { limit: subscription.userLimit, requested: newUsed }
      );
    }
    if (newUsed < 1 && users.length > 0 && (toAssign.length || toRemove.length)) {
      throw new HttpError(400, "Please keep at least 1 user licensed.");
    }

    await applyLicenseFlag(transaction, tenantId, toAssign, true);
    await applyLicenseFlag(transaction, tenantId, toRemove, false);
    await transaction.commit();
  } catch (err) {
    try {
      await transaction.rollback();
    } catch (rollbackErr) {
      // transaction may already be rolled back by the driver
    }
    throw err;
  }
  return getTenantLicenseData(tenantId);
};

module.exports = {
  HttpError,
  getTenantLicenseData,
  updateTenantLicenses,
  getTenantSubscription,
  TENANT_TEAMS_SQL,
};
