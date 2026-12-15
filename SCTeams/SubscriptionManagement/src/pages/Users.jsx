import React, { useEffect, useMemo, useState } from "react";
import Spinner from "react-bootstrap/Spinner";
import { updateTenantLicenses } from "../graph";
import { plural, errorMessage, ADD_USERS_HELP_URL } from "../format";
import { useToast } from "../components/Toasts";
import { RemoveLicensesDialog } from "../components/RemoveLicensesDialog";
import { Person } from "../components/Person";
import { SearchIcon } from "../components/Icons";

const FILTERS = [
  ["all", "All"],
  ["licensed", "Licensed"],
  ["unlicensed", "No license"],
];

const ADMIN_MESSAGE =
  "This user is a Safety Check admin. Assign another team member as an admin or remove this user's admin access before removing their license.";

// Server user -> the shape the table works with.
function toRow(u) {
  const teams = Array.isArray(u.teams) ? u.teams : [];
  return {
    raw: u,
    userId: u.aadObjectId || u.UserId,
    name: u.UserName || "",
    email: u.UserEmail || "",
    isAdmin: !!(u.isAdmin || u.IsAdmin),
    hasLicense: !!u.hasLicense,
    teamIds: teams.filter((t) => t.teamName).map((t) => t.teamId),
    teamNames: teams.map((t) => t.teamName).filter(Boolean),
  };
}

function matchesSearch(u, needle) {
  if (!needle) return true;
  return `${u.name} ${u.email} ${u.teamNames.join(" ")}`.toLowerCase().includes(needle);
}

/**
 * Users tab. License switches and bulk actions are staged locally and applied together with
 * "Save changes". The server re-checks the license limit and admin rules inside a transaction.
 * Search / team / license filters run on the client against the loaded list.
 */
export function Users({ overview: o, data, onDataChange }) {
  const toast = useToast();
  const [q, setQ] = useState({ search: "", teamId: "", licensed: "all", sortDir: "asc" });
  const [selected, setSelected] = useState(new Set());
  // userId -> { user, to }: the license state the user will have after saving.
  const [staged, setStaged] = useState(new Map());
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [saving, setSaving] = useState(false);

  const allUsers = useMemo(() => (data.userInfo || []).map(toRow), [data.userInfo]);
  // Teams without a stored name can't be picked by name, so they are left out of the dropdown.
  const teams = (data.teams || []).filter((t) => t.teamName);

  useEffect(() => {
    if (!staged.size) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [staged.size]);

  const set = (patch) => {
    setQ((s) => ({ ...s, ...patch }));
    setSelected(new Set());
  };

  // Users matching search + team (before the license segment), for segment counts and the table.
  const scopedUsers = useMemo(() => {
    const needle = q.search.trim().toLowerCase();
    return allUsers.filter((u) => matchesSearch(u, needle) && (!q.teamId || u.teamIds.includes(q.teamId)));
  }, [allUsers, q.search, q.teamId]);

  const filtered = useMemo(() => {
    const list = scopedUsers.filter((u) => {
      if (q.licensed === "licensed" && !u.hasLicense) return false;
      if (q.licensed === "unlicensed" && u.hasLicense) return false;
      return true;
    });
    const dir = q.sortDir === "desc" ? -1 : 1;
    list.sort((a, b) => {
      const an = (a.name || a.email).toLowerCase();
      const bn = (b.name || b.email).toLowerCase();
      if (an < bn) return -1 * dir;
      if (an > bn) return 1 * dir;
      const ae = a.email.toLowerCase();
      const be = b.email.toLowerCase();
      if (ae < be) return -1 * dir;
      if (ae > be) return 1 * dir;
      return 0;
    });
    return list;
  }, [scopedUsers, q.licensed, q.sortDir]);

  // No paging: every matching user is listed and the table scrolls inside its card.
  const total = filtered.length;
  const pageUsers = filtered;

  const stagedList = [...staged.values()];
  const toAssign = stagedList.filter((s) => s.to);
  const toRemove = stagedList.filter((s) => !s.to);
  const free = o.quantity - o.assigned - toAssign.length + toRemove.length;
  const canEdit = o.isActive;
  const isOn = (u) => (staged.has(u.userId) ? staged.get(u.userId).to : u.hasLicense);
  const licensedAfterStaging = allUsers.filter(isOn).length;

  const stage = (users, to) => {
    let changing = users.filter((u) => isOn(u) !== to);
    if (!to) {
      const admins = changing.filter((u) => u.isAdmin);
      if (admins.length) {
        toast(ADMIN_MESSAGE, "error", 9000);
        changing = changing.filter((u) => !u.isAdmin);
      }
      if (changing.length && licensedAfterStaging - changing.length < 1) {
        toast("Please keep at least 1 user licensed.", "error");
        return false;
      }
    }
    if (to && changing.length > free) {
      toast(
        free > 0
          ? `Only ${plural(free, "license")} free. Select fewer users.`
          : `You can assign licenses to up to ${o.quantity} users. Remove a license first to assign another.`,
        "error",
      );
      return false;
    }
    if (!changing.length) return false;
    setStaged((prev) => {
      const next = new Map(prev);
      for (const u of changing) {
        if (u.hasLicense === to) next.delete(u.userId);
        else next.set(u.userId, { user: u, to });
      }
      return next;
    });
    return true;
  };

  const save = async () => {
    setSaving(true);
    try {
      const fresh = await updateTenantLicenses(
        stagedList.map((s) => ({ aadObjectId: s.user.raw.aadObjectId, hasLicense: s.to })),
      );
      const parts = [toAssign.length && `${plural(toAssign.length, "license")} assigned`, toRemove.length && `${plural(toRemove.length, "license")} removed`].filter(Boolean);
      toast(parts.length ? `Saved. ${parts.join(", ")}.` : "Saved.");
      setStaged(new Map());
      setSelected(new Set());
      setConfirmRemove(false);
      onDataChange(fresh);
    } catch (e) {
      setConfirmRemove(false);
      toast(errorMessage(e), "error", 9000);
    } finally {
      setSaving(false);
    }
  };

  const selectedUsers = pageUsers.filter((u) => selected.has(u.userId));
  const allOnPage = pageUsers.length > 0 && pageUsers.every((u) => selected.has(u.userId));
  const toggleAll = () => setSelected(allOnPage ? new Set() : new Set(pageUsers.map((u) => u.userId)));
  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const licensedInScope = scopedUsers.filter((u) => u.hasLicense).length;
  const counts = {
    all: scopedUsers.length,
    licensed: licensedInScope,
    unlicensed: Math.max(0, scopedUsers.length - licensedInScope),
  };
  const searching = !!q.search.trim();
  const narrowed = searching || !!q.teamId;

  return (
    <div className="tb-users">
      <div className="tb-row-between">
        <div className="tb-muted">Choose who gets a {o.planName} license.</div>
        <div className="tb-flex-wrap">
          <span className={`tb-pillstat ${free <= 0 ? "none" : ""}`}>
            <b>{Math.max(0, free)}</b> of {o.quantity} licenses free
          </span>
        </div>
      </div>

      {!canEdit && (
        <div className="tb-banner warn">
          <span>This subscription is {String(o.status || "").toLowerCase()}. Licenses can't be changed until it is active.</span>
        </div>
      )}

      <div className="tb-card tb-users-card">
        <div className="tb-toolbar">
          <label className={`tb-search ${searching ? "filtering" : ""}`}>
            <SearchIcon />
            <input placeholder="Search by name, email or team" value={q.search} onChange={(e) => set({ search: e.target.value })} aria-label="Search users" />
            {searching && (
              <span className="tb-search-hint" aria-live="polite">
                {total.toLocaleString("en-US")} match{total === 1 ? "" : "es"}
              </span>
            )}
          </label>
          <select className="tb-select" value={q.teamId} onChange={(e) => set({ teamId: e.target.value })} aria-label="Filter by team">
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.teamId} value={t.teamId}>
                {t.teamName}
              </option>
            ))}
          </select>
          <div className="tb-seg" role="group" aria-label="Filter by license">
            {FILTERS.map(([key, label]) => (
              <button key={key} className={q.licensed === key ? "on" : ""} aria-pressed={q.licensed === key} onClick={() => set({ licensed: key })}>
                {label}
                <small> {counts[key].toLocaleString("en-US")}</small>
              </button>
            ))}
          </div>
        </div>

        {selected.size > 0 && (
          <div className="tb-bulk">
            <b>{selected.size} selected</b>
            {canEdit && (
              <button className="tb-btn sm" disabled={saving || !selectedUsers.some((u) => !isOn(u))} onClick={() => stage(selectedUsers, true) && setSelected(new Set())}>
                Assign licenses
              </button>
            )}
            {canEdit && (
              <button className="tb-btn sm" disabled={saving || !selectedUsers.some(isOn)} onClick={() => stage(selectedUsers, false) && setSelected(new Set())}>
                Remove licenses
              </button>
            )}
            <button className="tb-link-btn" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </div>
        )}

        {staged.size > 0 && (
          <div className="tb-savebar" role="status">
            <span>
              <strong>{plural(staged.size, "unsaved change")}</strong>
              {toAssign.length > 0 && ` · ${toAssign.length} to assign`}
              {toRemove.length > 0 && ` · ${toRemove.length} to remove`}
            </span>
            <button className="tb-btn sm" disabled={saving} onClick={() => setStaged(new Map())}>
              Discard
            </button>
            <button className="tb-btn primary sm" disabled={saving} onClick={() => (toRemove.length ? setConfirmRemove(true) : save())}>
              {saving && !confirmRemove ? <Spinner size="sm" animation="border" /> : "Save changes"}
            </button>
          </div>
        )}

        {pageUsers.length === 0 ? (
          <div className="tb-empty">
            <h3>{q.search.trim() ? `No users match “${q.search.trim()}”` : q.teamId || q.licensed !== "all" ? "No users match these filters" : "No users yet"}</h3>
            <p className="tb-small">If the person isn't listed, they're not in a team where Safety Check is installed. Add them to one of those teams first.</p>
            <a className="tb-btn sm" href={ADD_USERS_HELP_URL} target="_blank" rel="noreferrer">
              How to add users to a team
            </a>
          </div>
        ) : (
          <div className="tb-table-scroll">
            <div className="tb-table" role="table" aria-label="Users">
              <div className="tb-tr tb-th" role="row">
                <div className="tb-c" role="columnheader">
                  <input type="checkbox" checked={allOnPage} onChange={toggleAll} aria-label="Select all listed users" />
                </div>
                <div role="columnheader">
                  <button onClick={() => set({ sortDir: q.sortDir === "asc" ? "desc" : "asc" })}>User {q.sortDir === "asc" ? "▲" : "▼"}</button>
                </div>
                <div role="columnheader">Teams</div>
                <div role="columnheader">License</div>
              </div>
              {pageUsers.map((u) => {
                const on = isOn(u);
                const pending = staged.has(u.userId);
                return (
                  <div key={u.userId} className={`tb-tr ${pending ? "pending" : ""}`} role="row">
                    <div className="tb-c" role="cell">
                      <input type="checkbox" checked={selected.has(u.userId)} onChange={() => toggle(u.userId)} aria-label={`Select ${u.name || u.email}`} />
                    </div>
                    <div role="cell">
                      <Person user={u} />
                    </div>
                    <div role="cell" className="tb-teams" title={u.teamNames.join(", ")}>
                      {u.teamNames.length > 0 && <span className="tb-team">{u.teamNames[0]}</span>}
                      {u.teamNames.length > 1 && <span className="tb-muted tb-small">+{u.teamNames.length - 1}</span>}
                    </div>
                    <div role="cell" className="tb-lic">
                      <button
                        className="tb-switch"
                        role="switch"
                        aria-checked={on}
                        aria-label={`License for ${u.name || u.email}`}
                        disabled={saving || !canEdit}
                        onClick={() => stage([u], !on)}
                      />
                      <span className={on ? "tb-lic-on" : "tb-muted"}>{pending ? (on ? "Will be licensed" : "Will be removed") : on ? "Licensed" : "No license"}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {total > 0 && (
          <div className="tb-foot">
            <span className="tb-muted tb-small">
              Showing {plural(total, "user")}
              {narrowed ? ` (filtered from ${allUsers.length.toLocaleString("en-US")})` : ""}
            </span>
          </div>
        )}
      </div>

      {confirmRemove && (
        <RemoveLicensesDialog
          show
          users={toRemove.map((s) => s.user)}
          assignCount={toAssign.length}
          busy={saving}
          onCancel={() => setConfirmRemove(false)}
          onConfirm={save}
        />
      )}
    </div>
  );
}
