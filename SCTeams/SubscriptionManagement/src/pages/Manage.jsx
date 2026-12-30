import React, { useEffect, useMemo, useState } from "react";
import { Overview } from "./Overview";
import { Users } from "./Users";

const STATUS_CHIPS = {
  Active: ["ok", "Active"],
  Suspended: ["danger", "Suspended"],
  Unsubscribed: ["warn", "Cancelled"],
  Expired: ["danger", "Expired"],
};

// The server payload -> the flat summary the Overview and Users tabs work with.
function summarize(data) {
  const quantity = data.totalLicensePurchased || 0;
  const assigned = data.usedLicense || 0;
  return {
    status: data.status,
    isActive: data.isActive !== false,
    quantity,
    assigned,
    totalUsers: data.teamMemberCount ?? (data.userInfo || []).length,
    teamCount: data.teamCount,
    overLimitBy: Math.max(0, assigned - quantity),
    planName: "Safety Check Premium",
    plan: data.planType || "",
    termEnd: data.endDate,
    purchasedOn: data.startDate,
    purchaserEmail: data.purchaserEmail || "",
    purchaserName: data.userName || "",
  };
}

export function Manage({ data, onDataChange, cancelSubscription, canCancelNow, isPurchaser }) {
  const [tab, setTab] = useState(() => (new URLSearchParams(window.location.search).get("tab") === "users" ? "users" : "overview"));
  // The Users tab is mounted on first open and then stays mounted, so unsaved changes survive tab switches.
  const [usersOpened, setUsersOpened] = useState(tab === "users");
  useEffect(() => {
    if (tab === "users") setUsersOpened(true);
  }, [tab]);

  const overview = useMemo(() => summarize(data), [data]);
  const [chipClass, chipText] = STATUS_CHIPS[overview.status] || ["", overview.status || "Unknown"];

  return (
    <>
      <div className="tb-tabbar">
        <div className="tb-tabs" role="tablist">
          <button role="tab" aria-selected={tab === "overview"} className={`tb-tab ${tab === "overview" ? "on" : ""}`} onClick={() => setTab("overview")}>
            Overview
          </button>
          <button role="tab" aria-selected={tab === "users"} className={`tb-tab ${tab === "users" ? "on" : ""}`} onClick={() => setTab("users")}>
            Users <span className="tb-count">{(overview.totalUsers ?? 0).toLocaleString("en-US")}</span>
          </button>
        </div>
        <div className="tb-chips">
          <span className={`tb-chip ${chipClass}`}>
            <span className="dot" />
            {chipText}
          </span>
        </div>
      </div>
      <div hidden={tab !== "overview"}>
        <Overview overview={overview} cancelSubscription={cancelSubscription} canCancelNow={canCancelNow} isPurchaser={isPurchaser} onGoUsers={() => setTab("users")} />
      </div>
      {usersOpened && (
        <div className="tb-users-panel" hidden={tab !== "users"}>
          <Users overview={overview} data={data} onDataChange={onDataChange} />
        </div>
      )}
    </>
  );
}
