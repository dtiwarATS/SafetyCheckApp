import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  tokens,
  Button,
  Input,
  Spinner,
  Checkbox,
} from "@fluentui/react-components";
import { Dismiss24Regular } from "@fluentui/react-icons";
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

const cellNowrap: React.CSSProperties = {
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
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
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  };

  const gridTemplate = [
    "28px",
    "minmax(0, 1.15fr)",
    "minmax(0, 1fr)",
    showEmail ? "minmax(0, 1.7fr)" : "",
    showPhone ? "minmax(0, 1fr)" : "",
    "minmax(0, 1.2fr)",
  ]
    .filter(Boolean)
    .join(" ");

  const title = `${filterLabel(filter)} (${shown.length.toLocaleString("en-US")})`;

  if (!open) return null;

  return (
    <div
      role="presentation"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-recipients-title"
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "min(960px, 100%)",
          maxWidth: 960,
          maxHeight: "min(92vh, 100%)",
          minWidth: 0,
          background: tokens.colorNeutralBackground1,
          color: tokens.colorNeutralForeground1,
          borderRadius: 8,
          boxShadow: "0 16px 40px rgba(0,0,0,0.28)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          padding: "16px 18px",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexShrink: 0,
          }}
        >
          <h2
            id="consent-recipients-title"
            style={{
              margin: 0,
              flex: 1,
              minWidth: 0,
              fontSize: 20,
              fontWeight: 600,
              lineHeight: 1.3,
            }}
          >
            {title}
          </h2>
          <Button
            appearance="subtle"
            icon={<Dismiss24Regular />}
            aria-label={t("close") || "Close"}
            onClick={onClose}
          />
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            flexShrink: 0,
          }}
        >
          <Input
            ref={searchRef}
            style={{ flex: "1 1 200px" }}
            placeholder={
              t("searchByNameEmailOrTeam") || "Search by name, email or team"
            }
            aria-label={
              t("searchByNameEmailOrTeam") || "Search by name, email or team"
            }
            value={search}
            onChange={(_, d) => {
              setSearch(d.value);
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
            style={{
              minHeight: 32,
              border: "1px solid " + tokens.colorNeutralStroke1,
              borderRadius: 4,
              padding: "0 8px",
              background: tokens.colorNeutralBackground1,
              color: tokens.colorNeutralForeground1,
            }}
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
            flex: "1 1 auto",
            height: 380,
            maxHeight: "min(380px, 46vh)",
            overflow: "auto",
            border: "1px solid " + tokens.colorNeutralStroke1,
            borderRadius: 6,
            fontSize: 14,
            minHeight: 0,
            minWidth: 0,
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
                  borderBottom: "1px solid " + tokens.colorNeutralStroke1,
                  fontWeight: 600,
                  background: tokens.colorNeutralBackground3,
                  position: "sticky",
                  top: 0,
                  zIndex: 1,
                  minWidth: 0,
                }}
              >
                <Checkbox
                  checked={
                    allNeedingSelected
                      ? true
                      : someNeedingSelected
                        ? "mixed"
                        : false
                  }
                  disabled={!needing.length}
                  onChange={(_, d) => toggleSelectAll(!!d.checked)}
                  aria-label={t("selectAll") || "Select all"}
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
                        borderBottom:
                          "1px solid " + tokens.colorNeutralStroke1,
                        alignItems: "center",
                        minWidth: 0,
                        cursor: needs ? "pointer" : "not-allowed",
                        background: user.hasLicense
                          ? "transparent"
                          : tokens.colorNeutralBackground3,
                        color: user.hasLicense
                          ? tokens.colorNeutralForeground1
                          : tokens.colorNeutralForeground3,
                      }}
                    >
                      <Checkbox
                        checked={checked}
                        disabled={!needs}
                        onChange={(_, d) =>
                          setUserExcluded(user.userId, !d.checked)
                        }
                      />
                      <span style={{ ...cellNowrap }}>
                        {user.userName || "—"}
                        {!user.hasLicense ? (
                          <span
                            style={{
                              display: "inline-block",
                              marginLeft: 6,
                              border:
                                "1px solid " + tokens.colorNeutralStroke1,
                              borderRadius: 10,
                              padding: "0 8px",
                              fontSize: 12,
                              color: tokens.colorNeutralForeground3,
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
                                <span
                                  style={{
                                    color: tokens.colorNeutralForeground3,
                                  }}
                                >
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
              flexShrink: 0,
            }}
          >
            <span style={{ color: tokens.colorNeutralForeground3 }}>
              {`${pageStart + 1} to ${pageStart + pageUsers.length} of ${shown.length}`}
            </span>
            <span style={{ flex: 1 }} />
            <Button
              disabled={safePage <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              {t("previous") || "Previous"}
            </Button>
            <Button
              disabled={safePage >= lastPage}
              onClick={() => setPage((p) => Math.min(lastPage, p + 1))}
            >
              {t("next") || "Next"}
            </Button>
          </div>
        ) : null}

        <div
          style={{
            display: "flex",
            alignItems: "center",
            flexShrink: 0,
          }}
        >
          <span>
            {(t("usersSelectedCount") || "{count} users selected").replace(
              "{count}",
              String(selectedCount),
            )}
          </span>
          <span style={{ flex: 1 }} />
          <Button appearance="primary" onClick={onClose}>
            {t("done") || "Done"}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ConsentRecipientsDialog;
