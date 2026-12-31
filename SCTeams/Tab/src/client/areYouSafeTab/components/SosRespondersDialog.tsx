import React, { useCallback, useMemo, useState } from "react";
import {
  tokens,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Table,
  TableHeader,
  TableRow,
  TableHeaderCell,
  TableBody,
  TableCell,
  Tooltip,
  SearchBox,
  Spinner,
  Popover,
  PopoverTrigger,
  PopoverSurface,
  MessageBar,
  MessageBarBody,
  FluentProvider,
  makeStyles,
} from "@fluentui/react-components";
import {
  Add20Regular,
  Edit20Regular,
  Delete20Regular,
  Save20Regular,
  DataFunnel24Regular,
} from "@fluentui/react-icons";
import * as type from "../type.tsx";
import AutoPlacedMultiSelect from "./AutoPlacedMultiSelect";
import { useTranslation } from "../utils/translations";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import { SosTeamRulesData, saveSosTeamRule, deleteSosTeamRule } from "../service/botService";

/**
 * SOS responders by team (Settings > SOS, location off, more than one installed team).
 * Same flow as the city/country screen (RecipientSelector): pick a team and users, "+", then a table.
 *  - Team rows: an SOS from a member of the team goes to its contacts. Saved immediately.
 *  - "All teams" row (first, can not be deleted, like the All/All row): the tenant's emergency
 *    contacts, used for everyone whose team has no row. Kept in the Settings state and saved with
 *    the Settings "Save" button, exactly like the emergency contacts dropdown it replaces.
 */
type Props = {
  open: boolean;
  onClose: () => void;
  /** Team of the tab ("" in the personal tab) and the signed-in user's AAD id. */
  contextTeamId: string;
  userId: string;
  /** Every user of the tenant (the Settings member list). */
  users: type.membersType[];
  data: SosTeamRulesData;
  /** Reload the team rules after a save or delete. */
  onChanged: () => Promise<void> | void;
  /** Emergency contacts (Settings state) and how to change them. */
  emergencyContacts: type.membersType[];
  onEmergencyContactsChange: (selected: type.membersType[]) => void;
};

const useStyles = makeStyles({
  // same size as the city/country dialog (RecipientSelector recipientDialogSurfaceSettingsFilter)
  surface: {
    minWidth: "75vw",
    height: "58vh",
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    "@media (min-width: 1999px) and (min-height: 900px) and (max-height: 999px)": {
      minWidth: "44vw",
      height: "56vh",
    },
    "@media (min-width: 1610px) and (max-width: 1900px) and (max-height: 899px)": {
      minWidth: "46vw",
      height: "58vh",
    },
    "@media (min-width: 1400px) and (max-width: 1600px) and (max-height: 899px)": {
      minWidth: "54vw",
      height: "58vh",
    },
    "@media (min-width: 1200px) and (max-width: 1300px) and (max-height: 899px)": {
      minWidth: "65vw",
      height: "58vh",
    },
  },
  body: {
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    height: "100%",
    maxHeight: "100%",
    overflow: "hidden",
  },
  content: { overflowY: "auto", minHeight: 0, flex: 1, paddingRight: "6px" },
  topRow: { display: "flex", gap: "16px", alignItems: "center", flexWrap: "wrap" },
  stickyHeader: {
    position: "sticky",
    top: 0,
    zIndex: 1,
    backgroundColor: tokens.colorNeutralBackground1,
  },
  muted: { color: tokens.colorNeutralForeground2, fontSize: tokens.fontSizeBase200 },
});

const ALL_TEAMS = "__all_teams__";
const aadOf = (u: type.membersType) => String(u.userAadObjId || u.value || "");
const norm = (v: unknown) => String(v ?? "").toLowerCase();

const SosRespondersDialog: React.FC<Props> = ({
  open,
  onClose,
  contextTeamId,
  userId,
  users,
  data,
  onChanged,
  emergencyContacts,
  onEmergencyContactsChange,
}) => {
  const { t } = useTranslation();
  const theme = useTeamsFluentTheme();
  const classes = useStyles();

  // top row (new team row)
  const [newTeamIds, setNewTeamIds] = useState<string[]>([]);
  const [newUsers, setNewUsers] = useState<string[]>([]);
  // table
  const [editingId, setEditingId] = useState<string | null>(null); // team id or ALL_TEAMS
  const [editUsers, setEditUsers] = useState<string[]>([]);
  const [tableSearch, setTableSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<string | null>(null);

  const teamsById = useMemo(() => new Map(data.teams.map((x) => [x.teamId, x])), [data.teams]);
  const usersById = useMemo(() => new Map(users.map((u) => [aadOf(u), u])), [users]);
  const ruledTeamIds = useMemo(() => new Set(data.rules.map((r) => r.teamId)), [data.rules]);
  const teamName = (id: string) =>
    id === ALL_TEAMS
      ? t("sosAllTeams")
      : teamsById.get(id)?.teamName || data.rules.find((r) => r.teamId === id)?.teamName || id;
  const userName = (id: string, fallback?: string | null) => usersById.get(id)?.title || fallback || id;

  /** User options: members of the given teams first (by name), then everyone else. */
  const buildUserOptions = (teamIds: string[]) => {
    const members = new Set(
      teamIds.filter((id) => id && id !== ALL_TEAMS).flatMap((id) => teamsById.get(id)?.memberIds || []),
    );
    return users
      .filter((u) => !!aadOf(u))
      .sort((a, b) => {
        const am = members.has(aadOf(a)) ? 0 : 1;
        const bm = members.has(aadOf(b)) ? 0 : 1;
        return am - bm || norm(a.title).localeCompare(norm(b.title));
      })
      .map((u) => ({ label: u.title, value: aadOf(u) }));
  };
  const toValue = (ids: string[]) => ids.map((id) => ({ label: userName(id), value: id }));

  // The multi-select resets its menu when options/value/handlers are new objects on a re-render
  // (see the language picker in Settings), so everything passed to it is memoised.
  const newUserOptions = useMemo(() => buildUserOptions(newTeamIds), [newTeamIds, users, teamsById]);
  const editUserOptions = useMemo(
    () => (editingId ? buildUserOptions([editingId]) : []),
    [editingId, users, teamsById],
  );
  const newUsersValue = useMemo(() => toValue(newUsers), [newUsers, usersById]);
  const editUsersValue = useMemo(() => toValue(editUsers), [editUsers, usersById]);
  const onNewUsersChange = useCallback((selected: any[]) => setNewUsers(selected.map((x) => x.value)), []);
  const onEditUsersChange = useCallback((selected: any[]) => setEditUsers(selected.map((x) => x.value)), []);
  const selectUserText = t("selectUser");
  const valueRenderer = useCallback(
    (selected: any[]) => (selected.length === 0 ? selectUserText : selected.map((x) => x.label).join(", ")),
    [selectUserText],
  );
  const searchStrings = useMemo(() => ({ search: t("search") || "Search" }), [t("search")]);

  // team picker: several teams, like several cities on the city/country screen ("+" adds one row per team);
  // teams that already have a row are disabled
  const selectTeamText = t("sosSelectTeamForRule");
  // "All teams" (= emergency contacts) is offered only while it is empty; once set it is a table row
  const hasEmergencyContacts = (emergencyContacts || []).length > 0;
  const allTeamsText = t("sosAllTeams");
  const teamPickerOptions = useMemo(
    () => [
      ...(hasEmergencyContacts ? [] : [{ label: allTeamsText, value: ALL_TEAMS, disabled: false }]),
      ...data.teams
        .filter((x) => String(x.teamName || "").trim() !== "")
        .map((x) => ({ label: x.teamName, value: x.teamId, disabled: ruledTeamIds.has(x.teamId) })),
    ],
    [data.teams, ruledTeamIds, hasEmergencyContacts, allTeamsText],
  );
  const teamPickerValue = useMemo(
    () => teamPickerOptions.filter((o) => newTeamIds.includes(o.value)),
    [teamPickerOptions, newTeamIds],
  );
  const onTeamPick = useCallback(
    (selected: any[]) =>
      setNewTeamIds((selected || []).filter((x) => !x.disabled).map((x) => String(x.value))),
    [],
  );
  // same markup as the multi-select's default item; a team already in the table says how to change it
  const alreadyAddedText = t("sosTeamAlreadyAdded");
  const TeamItemRenderer = useCallback(
    ({ checked, option, onClick, disabled }: any) => {
      const body = (
        <div className={`item-renderer ${disabled ? "disabled" : ""}`}>
          <input type="checkbox" onChange={onClick} checked={checked} tabIndex={-1} disabled={disabled} />
          <span>{option.label}</span>
        </div>
      );
      return disabled ? (
        <Tooltip
          content={<span style={{ display: "block", maxWidth: 220 }}>{alreadyAddedText}</span>}
          relationship="description"
          positioning="after"
          withArrow
        >
          {body}
        </Tooltip>
      ) : (
        body
      );
    },
    [alreadyAddedText],
  );
  const teamValueRenderer = useCallback(
    (selected: any[]) => (selected.length === 0 ? selectTeamText : selected.map((x) => x.label).join(", ")),
    [selectTeamText],
  );

  type Row = { id: string; isAll: boolean; isInstalled: boolean; contacts: { id: string; name: string | null }[] };
  const rows: Row[] = useMemo(() => {
    const all: Row = {
      id: ALL_TEAMS,
      isAll: true,
      isInstalled: true,
      contacts: (emergencyContacts || []).map((m) => ({ id: aadOf(m), name: m.title })),
    };
    const teamRows: Row[] = data.rules
      .map((r) => ({ id: r.teamId, isAll: false, isInstalled: r.isInstalled, contacts: r.responders }))
      .sort((a, b) => norm(teamName(a.id)).localeCompare(norm(teamName(b.id))));
    const q = norm(tableSearch).trim();
    const match = (r: Row) =>
      !q || norm(teamName(r.id)).includes(q) || r.contacts.some((c) => norm(userName(c.id, c.name)).includes(q));
    // the "All teams" row is shown only when it has contacts (or is being edited)
    const showAll = all.contacts.length > 0 || editingId === ALL_TEAMS;
    return [...(showAll ? [all] : []), ...teamRows].filter(match);
  }, [data.rules, emergencyContacts, tableSearch, teamsById, usersById, editingId]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch {
      setError(t("sosTeamRuleSaveFailed"));
    } finally {
      setBusy(false);
    }
  };
  const saveTeam = async (teamId: string, ids: string[]) => {
    const r = await saveSosTeamRule(contextTeamId, userId, teamId, ids);
    if (!r?.success) throw new Error(r?.error || "failed");
    await onChanged();
  };

  // one row per selected team, each with the selected users
  const add = () =>
    run(async () => {
      const failed: string[] = [];
      if (newTeamIds.includes(ALL_TEAMS)) {
        // emergency contacts: Settings state, saved with the Settings "Save" button (as before)
        onEmergencyContactsChange(users.filter((u) => newUsers.includes(aadOf(u))));
      }
      for (const teamId of newTeamIds.filter((id) => id !== ALL_TEAMS)) {
        try {
          const r = await saveSosTeamRule(contextTeamId, userId, teamId, newUsers);
          if (!r?.success) failed.push(teamId);
        } catch {
          failed.push(teamId);
        }
      }
      await onChanged();
      setNewTeamIds(failed);
      if (failed.length) throw new Error("some teams failed");
      setNewUsers([]);
    });

  const startEdit = (row: Row) => {
    setEditingId(row.id);
    setEditUsers(row.contacts.map((c) => c.id));
    setError("");
  };
  const saveEdit = (row: Row) => {
    if (row.isAll) {
      // emergency contacts: Settings state, saved with the Settings "Save" button (as before)
      onEmergencyContactsChange(users.filter((u) => editUsers.includes(aadOf(u))));
      setEditingId(null);
      return;
    }
    if (!editUsers.length) {
      setError(t("sosSelectAtLeastOneResponder"));
      return;
    }
    void run(async () => {
      await saveTeam(row.id, editUsers);
      setEditingId(null);
    });
  };
  const confirmDelete = () => {
    const teamId = toDelete;
    setToDelete(null);
    if (!teamId) return;
    void run(async () => {
      const r = await deleteSosTeamRule(contextTeamId, userId, teamId);
      if (!r?.success) throw new Error(r?.error || "failed");
      if (editingId === teamId) setEditingId(null);
      await onChanged();
    });
  };

  return (
    <FluentProvider theme={theme}>
      <Dialog
        open={open}
        modalType="modal"
        onOpenChange={(_, d) => {
          if (!d.open && !busy) onClose();
        }}
      >
        <DialogSurface className={classes.surface}>
          <DialogBody className={classes.body}>
            <DialogTitle>{t("selectEmergencyContacts")}</DialogTitle>
            <DialogContent className={classes.content}>
              <div className={classes.topRow}>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <AutoPlacedMultiSelect
                    options={teamPickerOptions}
                    value={teamPickerValue}
                    onChange={onTeamPick}
                    ItemRenderer={TeamItemRenderer}
                    labelledBy={selectTeamText}
                    valueRenderer={teamValueRenderer}
                    disableSearch={false}
                    overrideStrings={searchStrings}
                    disabled={busy}
                    style={{ minWidth: "100%" }}
                  />
                </div>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <AutoPlacedMultiSelect
                    options={newUserOptions}
                    value={newUsersValue}
                    onChange={onNewUsersChange}
                    labelledBy={selectUserText}
                    valueRenderer={valueRenderer}
                    disableSearch={false}
                    overrideStrings={searchStrings}
                    disabled={busy}
                    style={{ minWidth: "100%" }}
                  />
                </div>
                <Tooltip content={t("add") || "Add"} relationship="label">
                  <Button
                    icon={busy && !editingId ? <Spinner size="tiny" /> : <Add20Regular />}
                    aria-label={t("add") || "Add"}
                    disabled={busy || !newTeamIds.length || !newUsers.length}
                    onClick={add}
                  />
                </Tooltip>
                <Popover withArrow>
                  <PopoverTrigger disableButtonEnhancement>
                    <Tooltip content={t("sosSearchTeamRules")} relationship="label">
                      <Button
                        appearance="subtle"
                        icon={<DataFunnel24Regular />}
                        aria-label={t("sosSearchTeamRules")}
                        style={
                          tableSearch
                            ? { backgroundColor: "var(--colorNeutralBackground3Pressed)" }
                            : undefined
                        }
                      />
                    </Tooltip>
                  </PopoverTrigger>
                  <PopoverSurface style={{ minWidth: 280 }}>
                    <SearchBox
                      appearance="outline"
                      placeholder={t("sosSearchTeamRules")}
                      aria-label={t("sosSearchTeamRules")}
                      value={tableSearch}
                      onChange={(_, d) => setTableSearch(d?.value ?? "")}
                      style={{ width: "100%" }}
                    />
                  </PopoverSurface>
                </Popover>
              </div>

              {error && (
                <MessageBar intent="error" style={{ marginTop: 12 }}>
                  <MessageBarBody>{error}</MessageBarBody>
                </MessageBar>
              )}

              <Table
                aria-label={t("selectEmergencyContacts")}
                style={{ width: "calc(100% - 12px)", marginTop: "25px" }}
              >
                <TableHeader className={classes.stickyHeader}>
                  <TableRow>
                    <TableHeaderCell style={{ width: "30%" }}>{t("sosTeamColumn")}</TableHeaderCell>
                    <TableHeaderCell>{t("contacts")}</TableHeaderCell>
                    <TableHeaderCell style={{ width: 110 }} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const editing = editingId === row.id;
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          {teamName(row.id)}
                          {!row.isInstalled && <div className={classes.muted}>({t("sosTeamNotInstalled")})</div>}
                        </TableCell>
                        <TableCell aria-label={t("contacts")}>
                          {editing ? (
                            <AutoPlacedMultiSelect
                              options={editUserOptions}
                              value={editUsersValue}
                              onChange={onEditUsersChange}
                              labelledBy={t("contacts")}
                              valueRenderer={valueRenderer}
                              disableSearch={false}
                              overrideStrings={searchStrings}
                              style={{ minWidth: "100%" }}
                            />
                          ) : (
                            row.contacts.map((c) => userName(c.id, c.name)).join(", ") || (
                              <span style={{ color: "#888" }}>-</span>
                            )
                          )}
                        </TableCell>
                        <TableCell>
                          {editing ? (
                            <Tooltip content={t("save")} relationship="label">
                              <Button
                                icon={busy ? <Spinner size="tiny" /> : <Save20Regular />}
                                appearance="primary"
                                style={{ marginRight: "0.5rem" }}
                                disabled={busy}
                                onClick={() => saveEdit(row)}
                                aria-label={t("save")}
                              />
                            </Tooltip>
                          ) : (
                            <Tooltip content={t("edit")} relationship="label">
                              <Button
                                icon={<Edit20Regular />}
                                appearance="subtle"
                                style={{ marginRight: "0.5rem" }}
                                disabled={busy || !row.isInstalled || (editingId !== null && !editing)}
                                onClick={() => startEdit(row)}
                                aria-label={`${t("edit")} ${teamName(row.id)}`}
                              />
                            </Tooltip>
                          )}
                          <Tooltip content={t("delete")} relationship="label">
                            <Button
                              icon={<Delete20Regular />}
                              appearance="subtle"
                              disabled={busy || row.isAll}
                              onClick={() => setToDelete(row.id)}
                              aria-label={`${t("delete")} ${teamName(row.id)}`}
                            />
                          </Tooltip>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </DialogContent>
            <DialogActions style={{ justifyContent: "flex-end", width: "100%" }}>
              <Button appearance="secondary" onClick={onClose} disabled={busy}>
                {t("close")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      <Dialog open={toDelete !== null} onOpenChange={(_, d) => !d.open && setToDelete(null)}>
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{t("confirmDelete")}</DialogTitle>
            <DialogContent>{t("areYouSureYouWantToDeleteThisMapping")}</DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={() => setToDelete(null)}>
                {t("cancel")}
              </Button>
              <Button appearance="primary" onClick={confirmDelete}>
                {t("delete")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </FluentProvider>
  );
};

export default SosRespondersDialog;
