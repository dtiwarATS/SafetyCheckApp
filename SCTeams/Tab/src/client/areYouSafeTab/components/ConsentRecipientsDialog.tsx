import React, { useEffect, useMemo, useRef, useState } from "react";
import * as ReactDOM from "react-dom";
import { Spinner } from "@fluentui/react-components";
import type { ConsentRecipient, ConsentRecipientChannel } from "../service/botService";
import { useTranslation } from "../utils/translations";
import {
  consentDateLines,
  formatTeamColumn,
  latestConsentSortValue,
  missingFilterLabel,
  PHONE_CONSENT_CHANNELS,
  recipientMatchesFilter,
  userIsSelectedRecipient,
  userNeedsConsent,
  type ConsentRecipientFilter,
} from "./userConsentHelpers";

const PAGE_SIZE = 100;
const LINE = "#d1d1d1";
const SOFT = "#f5f5f5";
const INK = "#242424";
const MUTED = "#5c5c5c";
const ACCENT = "#5b5fc7";

const cellNowrap: React.CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

type SortKey = "name" | "team" | "email" | "phone" | "date";

type ConsentRecipientsDialogProps = {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  users: ConsentRecipient[];
  selectedChannels: ConsentRecipientChannel[];
  excludedUserIds: Record<string, true>;
  onExcludedUserIdsChange: (next: Record<string, true>) => void;
};

const ConsentRecipientsDialog: React.FC<ConsentRecipientsDialogProps> = ({
  open,
  onClose,
  loading,
  users,
  selectedChannels,
  excludedUserIds,
  onExcludedUserIdsChange,
}) => {
  const { t } = useTranslation();
  const searchRef = useRef<HTMLInputElement | null>(null);
  const selectAllRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ConsentRecipientFilter>("all");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 } | null>(null);

  useEffect(() => {
    if (!open) return;
    setSearch("");
    setFilter("all");
    setPage(0);
    setSort(null);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  const showEmail = selectedChannels.includes("email");
  const showPhone = selectedChannels.some((ch) =>
    PHONE_CONSENT_CHANNELS.includes(ch),
  );

  const filterLabel = (key: ConsentRecipientFilter): string => {
    if (key === "all") return t("allUsers") || "All users";
    if (key === "not_requested") return t("notRequested") || "Not requested";
    if (key === "not_consented") return t("notConsented") || "Not consented";
    if (key === "consented") return t("consentedStatus") || "Consented";
    if (key === "missing") {
      const fallback = missingFilterLabel(selectedChannels);
      if (fallback === "Missing email") return t("missingEmail") || fallback;
      if (fallback === "Missing email or phone number") {
        return t("missingEmailOrPhone") || fallback;
      }
      return t("missingPhoneNumber") || fallback;
    }
    return t("noLicense") || "No license";
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = users.filter((u) => {
      if (!recipientMatchesFilter(u, filter, selectedChannels)) return false;
      if (!q) return true;
      return `${u.userName} ${u.email} ${u.team}`.toLowerCase().includes(q);
    });
    const collator = new Intl.Collator("en", { sensitivity: "base" });
    const emptyLast = (a: string, b: string) => {
      if (!a && !b) return 0;
      if (!a) return 1;
      if (!b) return -1;
      return 0;
    };
    list.sort((a, b) => {
      if (!sort) {
        const rank = (u: ConsentRecipient) =>
          userNeedsConsent(u, selectedChannels) ? 0 : u.hasLicense ? 1 : 2;
        return rank(a) - rank(b) || collator.compare(a.userName, b.userName);
      }
      const dir = sort.dir;
      if (sort.key === "date") {
        const av = latestConsentSortValue(a);
        const bv = latestConsentSortValue(b);
        if (!av || !bv) return (!av ? 1 : 0) - (!bv ? 1 : 0) || 0;
        return (av - bv) * dir;
      }
      const value = (u: ConsentRecipient) => {
        if (sort.key === "name") return u.userName || "";
        if (sort.key === "team") return u.team || "";
        if (sort.key === "email") return u.email || "";
        return u.phoneLast4 || "";
      };
      const av = value(a);
      const bv = value(b);
      const empty = emptyLast(av, bv);
      if (empty) return empty;
      return collator.compare(av, bv) * dir;
    });
    return list;
  }, [users, filter, search, selectedChannels, sort]);

  const lastPage = Math.max(0, Math.ceil(shown.length / PAGE_SIZE) - 1);
  const safePage = Math.min(page, lastPage);
  const pageStart = safePage * PAGE_SIZE;
  const pageUsers = shown.slice(pageStart, pageStart + PAGE_SIZE);
  const needing = shown.filter((u) => userNeedsConsent(u, selectedChannels));
  const selectedCount = users.filter((u) =>
    userIsSelectedRecipient(u, selectedChannels, excludedUserIds),
  ).length;
  const allNeedingSelected =
    needing.length > 0 &&
    needing.every((u) =>
      userIsSelectedRecipient(u, selectedChannels, excludedUserIds),
    );
  const someNeedingSelected = needing.some((u) =>
    userIsSelectedRecipient(u, selectedChannels, excludedUserIds),
  );

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        someNeedingSelected && !allNeedingSelected;
    }
  }, [someNeedingSelected, allNeedingSelected, open]);

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === 1 ? -1 : 1 }
        : { key, dir: 1 },
    );
    setPage(0);
  };

  const setUserExcluded = (userId: string, excluded: boolean) => {
    const next = { ...excludedUserIds };
    if (excluded) next[userId] = true;
    else delete next[userId];
    onExcludedUserIdsChange(next);
  };

  const toggleSelectAll = (checked: boolean) => {
    const next = { ...excludedUserIds };
    for (const user of needing) {
      if (checked) delete next[user.userId];
      else next[user.userId] = true;
    }
    onExcludedUserIdsChange(next);
  };

  const headerBtn: React.CSSProperties = {
    border: 0,
    background: "none",
    padding: 0,
    fontWeight: 600,
    cursor: "pointer",
    color: "inherit",
    textAlign: "start",
    font: "inherit",
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  };

  const fieldStyle: React.CSSProperties = {
    border: "1px solid " + LINE,
    borderRadius: 5,
    background: "#fff",
    minHeight: 40,
    padding: "0 12px",
    color: INK,
    font: "inherit",
    boxSizing: "border-box",
  };

  const gridTemplate = [
    "18px",
    "1.15fr",
    "0.85fr",
    showEmail ? "2.15fr" : "",
    showPhone ? "1.1fr" : "",
    "1.6fr",
  ]
    .filter(Boolean)
    .join(" ");

  const title = `${filterLabel(filter)} (${shown.length.toLocaleString("en-US")})`;

  if (!open) return null;

  const dialog = (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000001,
        background: "rgba(0,0,0,0.47)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        boxSizing: "border-box",
        fontFamily: '"Segoe UI", system-ui, sans-serif',
        color: INK,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-recipients-title"
        onClick={(event) => event.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: 8,
          width: "min(960px, 100%)",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          padding: "18px 22px",
          boxSizing: "border-box",
          boxShadow: "0 16px 40px rgba(0,0,0,0.28)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <h2
            id="consent-recipients-title"
            style={{
              margin: 0,
              flex: 1,
              minWidth: 0,
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            {title}
          </h2>
          <button
            type="button"
            aria-label={t("close") || "Close"}
            onClick={onClose}
            style={{
              border: 0,
              background: "none",
              width: 40,
              height: 40,
              fontSize: 26,
              lineHeight: 1,
              cursor: "pointer",
              color: INK,
            }}
          >
            ×
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <input
            ref={searchRef}
            style={{ ...fieldStyle, flex: "1 1 200px" }}
            placeholder={
              t("searchByNameEmailOrTeam") || "Search by name, email or team"
            }
            aria-label={
              t("searchByNameEmailOrTeam") || "Search by name, email or team"
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
          <select
            aria-label={t("show") || "Show"}
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value as ConsentRecipientFilter);
              setPage(0);
            }}
            style={{ ...fieldStyle, minWidth: 180 }}
          >
            {(
              [
                "all",
                "not_requested",
                "not_consented",
                "consented",
                "missing",
                "no_license",
              ] as ConsentRecipientFilter[]
            ).map((key) => (
              <option key={key} value={key}>
                {filterLabel(key)}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            height: 380,
            overflow: "auto",
            border: "1px solid " + LINE,
            borderRadius: 6,
            fontSize: 14.5,
          }}
        >
          {loading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                padding: 40,
              }}
            >
              <Spinner />
            </div>
          ) : (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: gridTemplate,
                  gap: 12,
                  padding: "10px 14px",
                  borderBottom: "1px solid " + LINE,
                  fontWeight: 600,
                  background: SOFT,
                  position: "sticky",
                  top: 0,
                  zIndex: 1,
                  alignItems: "center",
                }}
              >
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allNeedingSelected}
                  disabled={!needing.length}
                  onChange={(e) => toggleSelectAll(e.target.checked)}
                  aria-label={t("selectAll") || "Select all"}
                  style={{
                    width: 18,
                    height: 18,
                    margin: 0,
                    accentColor: ACCENT,
                  }}
                />
                <button type="button" style={headerBtn} onClick={() => toggleSort("name")}>
                  {t("name") || "Name"}
                </button>
                <button type="button" style={headerBtn} onClick={() => toggleSort("team")}>
                  {t("team") || "Team"}
                </button>
                {showEmail ? (
                  <button type="button" style={headerBtn} onClick={() => toggleSort("email")}>
                    {t("email") || "Email"}
                  </button>
                ) : null}
                {showPhone ? (
                  <button type="button" style={headerBtn} onClick={() => toggleSort("phone")}>
                    {t("phoneNumber") || "Phone number"}
                  </button>
                ) : null}
                <button type="button" style={headerBtn} onClick={() => toggleSort("date")}>
                  {t("consentDate") || "Consent date"}
                </button>
              </div>
              {pageUsers.length === 0 ? (
                <p style={{ padding: 16, margin: 0 }}>
                  {t("noUsersFound") || "No users found."}
                </p>
              ) : (
                pageUsers.map((user) => {
                  const needs = userNeedsConsent(user, selectedChannels);
                  const checked = userIsSelectedRecipient(
                    user,
                    selectedChannels,
                    excludedUserIds,
                  );
                  const dates = consentDateLines(user);
                  const team = formatTeamColumn(user.team);
                  return (
                    <label
                      key={user.userId}
                      style={{
                        display: "grid",
                        gridTemplateColumns: gridTemplate,
                        gap: 12,
                        padding: "10px 14px",
                        borderBottom: "1px solid " + LINE,
                        alignItems: user.hasLicense ? "center" : "start",
                        cursor: needs ? "pointer" : "not-allowed",
                        background: user.hasLicense ? "transparent" : SOFT,
                        color: user.hasLicense ? INK : MUTED,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!needs}
                        onChange={(e) =>
                          setUserExcluded(user.userId, !e.target.checked)
                        }
                        style={{
                          width: 18,
                          height: 18,
                          margin: 0,
                          accentColor: ACCENT,
                        }}
                      />
                      <span style={{ minWidth: 0 }}>
                        <span
                          style={{ ...cellNowrap, display: "block" }}
                          title={user.userName || undefined}
                        >
                          {user.userName || "—"}
                        </span>
                        {!user.hasLicense ? (
                          <span
                            style={{
                              display: "inline-block",
                              marginTop: 4,
                              whiteSpace: "nowrap",
                              border: "1px solid " + LINE,
                              borderRadius: 10,
                              padding: "0 8px",
                              fontSize: 12.5,
                              color: MUTED,
                              background: "#fff",
                            }}
                          >
                            {t("noLicense") || "No license"}
                          </span>
                        ) : null}
                      </span>
                      <span style={cellNowrap} title={team.title || undefined}>
                        {team.display}
                      </span>
                      {showEmail ? (
                        <span style={cellNowrap} title={user.email || undefined}>
                          {user.email || "—"}
                        </span>
                      ) : null}
                      {showPhone ? (
                        <span style={cellNowrap}>
                          {user.phoneLast4
                            ? `•••••• ${user.phoneLast4}`
                            : "—"}
                        </span>
                      ) : null}
                      <span>
                        {dates.length
                          ? dates.map((line) => (
                              <div key={`${user.userId}-${line.dateLabel}`}>
                                <span style={{ color: "#0e700e" }}>
                                  {line.dateLabel}
                                </span>{" "}
                                <span style={{ color: MUTED }}>
                                  ({line.methodsLabel})
                                </span>
                              </div>
                            ))
                          : "—"}
                      </span>
                    </label>
                  );
                })
              )}
            </>
          )}
        </div>

        {shown.length > PAGE_SIZE ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span style={{ color: MUTED }}>
              {`${pageStart + 1} to ${pageStart + pageUsers.length} of ${shown.length}`}
            </span>
            <span style={{ flex: 1 }} />
            <button
              type="button"
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              style={{
                minHeight: 40,
                padding: "0 20px",
                border: "1px solid " + LINE,
                borderRadius: 5,
                background: "#fff",
                fontWeight: 600,
                cursor: safePage <= 0 ? "default" : "pointer",
                opacity: safePage <= 0 ? 0.45 : 1,
              }}
            >
              {t("previous") || "Previous"}
            </button>
            <button
              type="button"
              disabled={safePage >= lastPage}
              onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
              style={{
                minHeight: 40,
                padding: "0 20px",
                border: "1px solid " + LINE,
                borderRadius: 5,
                background: "#fff",
                fontWeight: 600,
                cursor: safePage >= lastPage ? "default" : "pointer",
                opacity: safePage >= lastPage ? 0.45 : 1,
              }}
            >
              {t("next") || "Next"}
            </button>
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "center",
          }}
        >
          <span>
            {(t("usersSelectedCount") || "{count} users selected").replace(
              "{count}",
              String(selectedCount),
            )}
          </span>
          <span style={{ flex: 1 }} />
          <button
            type="button"
            onClick={onClose}
            style={{
              minHeight: 40,
              padding: "0 20px",
              border: "1px solid " + ACCENT,
              borderRadius: 5,
              background: ACCENT,
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {t("done") || "Done"}
          </button>
        </div>
      </div>
    </div>
  );

  return ReactDOM.createPortal(dialog, document.body);
};

export default ConsentRecipientsDialog;
