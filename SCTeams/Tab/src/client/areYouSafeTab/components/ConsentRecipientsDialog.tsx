import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as ReactDOM from "react-dom";
import { Spinner } from "@fluentui/react-components";
import type { ConsentRecipient, ConsentRecipientChannel } from "../service/botService";
import { useTranslation } from "../utils/translations";
import {
  CONSENT_CELL_STATUS_ORDER,
  CONSENT_CHANNEL_LABELS,
  CONSENT_CHANNEL_ORDER,
  consentCellStatus,
  formatConsentDateLabel,
  missingFilterLabel,
  recipientMatchesFilter,
  userIsSelectedRecipient,
  userNeedsConsent,
  type ConsentCellStatus,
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

type SortKey = "name" | ConsentRecipientChannel;

const CHANNEL_LABEL_KEYS: Record<ConsentRecipientChannel, string> = {
  sms: "sms",
  whatsapp: "whatsapp",
  voice: "voiceCalls",
  email: "email",
};

const STATUS_ICONS: Record<
  ConsentCellStatus,
  { color: string; shape: React.ReactNode }
> = {
  consented: {
    color: "#0e700e",
    shape: <path d="M4.5 12.5l5 5 10-11" strokeWidth={2.8} />,
  },
  pending: {
    color: "#a35c00",
    shape: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3.5 2.5" />
      </>
    ),
  },
  missing: {
    color: "#b10e1c",
    shape: (
      <>
        <path d="M12 3L2 20.5h20z" />
        <path d="M12 9.5v5M12 17.4v.1" />
      </>
    ),
  },
  not_requested: {
    color: MUTED,
    shape: <path d="M8 12h8" />,
  },
};

const StatusIcon: React.FC<{ status: ConsentCellStatus }> = ({ status }) => (
  <svg
    width={20}
    height={20}
    viewBox="0 0 24 24"
    fill="none"
    stroke={STATUS_ICONS[status].color}
    strokeWidth={2.2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ display: "block", flexShrink: 0 }}
  >
    {STATUS_ICONS[status].shape}
  </svg>
);

type StatusTip = { text: string; x: number; top: number; bottom: number };

/** Dark tooltip above a status icon; fixed so the scrolling list can't clip it. */
const StatusTooltip: React.FC<{ tip: StatusTip }> = ({ tip }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const margin = 8;
    const left = Math.max(
      margin,
      Math.min(tip.x - width / 2, window.innerWidth - width - margin),
    );
    const above = tip.top - height - 6;
    setPos({ left, top: above >= margin ? above : tip.bottom + 6 });
  }, [tip]);

  return (
    <div
      ref={ref}
      role="tooltip"
      style={{
        position: "fixed",
        left: pos ? pos.left : 0,
        top: pos ? pos.top : 0,
        visibility: pos ? "visible" : "hidden",
        background: INK,
        color: "#fff",
        fontSize: 13,
        lineHeight: "18px",
        padding: "7px 10px",
        borderRadius: 4,
        maxWidth: "calc(100vw - 16px)",
        boxSizing: "border-box",
        pointerEvents: "none",
        zIndex: 2,
      }}
    >
      {tip.text}
    </div>
  );
};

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
  const [tip, setTip] = useState<StatusTip | null>(null);

  useEffect(() => {
    setTip(null);
  }, [open, search, filter, page, sort, users]);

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

  const columns = CONSENT_CHANNEL_ORDER.filter((ch) =>
    selectedChannels.includes(ch),
  );

  const tr = (key: string, fallback: string): string => {
    const value = t(key);
    return !value || value === key ? fallback : value;
  };

  const channelLabel = (ch: ConsentRecipientChannel): string =>
    tr(CHANNEL_LABEL_KEYS[ch], CONSENT_CHANNEL_LABELS[ch]);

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
    const byName = (a: ConsentRecipient, b: ConsentRecipient) =>
      collator.compare(a.userName || "", b.userName || "");
    list.sort((a, b) => {
      if (!sort) {
        const rank = (u: ConsentRecipient) =>
          userNeedsConsent(u, selectedChannels) ? 0 : u.hasLicense ? 1 : 2;
        return rank(a) - rank(b) || byName(a, b);
      }
      const dir = sort.dir;
      if (sort.key === "name") {
        if (!a.userName || !b.userName) {
          return (!a.userName ? 1 : 0) - (!b.userName ? 1 : 0);
        }
        return byName(a, b) * dir;
      }
      const av = consentCellStatus(a, sort.key);
      const bv = consentCellStatus(b, sort.key);
      const byStatus =
        CONSENT_CELL_STATUS_ORDER.indexOf(av.status) -
        CONSENT_CELL_STATUS_ORDER.indexOf(bv.status);
      const byDate =
        (av.date ? Date.parse(av.date) || 0 : 0) -
        (bv.date ? Date.parse(bv.date) || 0 : 0);
      return (byStatus || byDate) * dir || byName(a, b);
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
    "minmax(0, 1.8fr)",
    ...columns.map(() => "minmax(0, 1fr)"),
  ].join(" ");

  const statusLabel = (status: ConsentCellStatus): string => {
    if (status === "consented") return tr("consentedStatus", "Consented");
    if (status === "pending") return tr("consentPendingStatus", "Pending");
    if (status === "missing") return filterLabel("missing");
    return tr("notRequested", "Not requested");
  };

  const statusTipText = (
    ch: ConsentRecipientChannel,
    status: ConsentCellStatus,
    date: string | null,
  ): string => {
    const dateLabel = date ? formatConsentDateLabel(date) : "";
    if (status === "consented" && dateLabel) {
      return tr("consentedOnDate", "Consented on {date}").replace(
        "{date}",
        dateLabel,
      );
    }
    if (status === "pending" && dateLabel) {
      return tr(
        "consentPendingRequestedOnDate",
        "Pending, requested on {date}",
      ).replace("{date}", dateLabel);
    }
    if (status === "missing") {
      return ch === "email"
        ? tr("missingEmail", "Missing email")
        : tr("missingPhoneNumber", "Missing phone number");
    }
    return statusLabel(status);
  };

  const showTip = (el: HTMLElement, text: string) => {
    const r = el.getBoundingClientRect();
    setTip({ text, x: r.left + r.width / 2, top: r.top, bottom: r.bottom });
  };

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
          onScroll={() => setTip(null)}
          style={{
            height: 380,
            minHeight: 0,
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
                {columns.map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    style={headerBtn}
                    title={channelLabel(ch)}
                    onClick={() => toggleSort(ch)}
                  >
                    {channelLabel(ch)}
                  </button>
                ))}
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
                      {columns.map((ch) => {
                        const { status, date } = consentCellStatus(user, ch);
                        const text = statusTipText(ch, status, date);
                        return (
                          <span
                            key={ch}
                            role="img"
                            aria-label={`${channelLabel(ch)}: ${text}`}
                            data-consent-status={status}
                            onMouseEnter={(e) => showTip(e.currentTarget, text)}
                            onMouseLeave={() => setTip(null)}
                            style={{ display: "flex", justifySelf: "start" }}
                          >
                            <StatusIcon status={status} />
                          </span>
                        );
                      })}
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
            flexWrap: "wrap",
            gap: "6px 20px",
            marginTop: 10,
            fontSize: 14.5,
            color: MUTED,
          }}
        >
          {CONSENT_CELL_STATUS_ORDER.map((status) => (
            <span
              key={status}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <StatusIcon status={status} />
              {statusLabel(status)}
            </span>
          ))}
        </div>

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
      {tip ? <StatusTooltip tip={tip} /> : null}
    </div>
  );

  return ReactDOM.createPortal(dialog, document.body);
};

export default ConsentRecipientsDialog;
