import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  tokens,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  Button,
  Input,
  Spinner,
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHeaderCell,
  TableCell,
  Badge,
  Checkbox,
} from "@fluentui/react-components";
import {
  Dismiss24Regular,
  Search20Regular,
  Filter20Regular,
  ArrowSortUp20Regular,
  ArrowSortDown20Regular,
  ChevronLeft20Regular,
  ChevronRight20Regular,
} from "@fluentui/react-icons";
import {
  getUserConsentList,
  type ConsentUserListItem,
} from "../service/botService";
import { useTranslation } from "../utils/translations";

const PAGE_SIZE = 10;
const FETCH_PAGE_SIZE = 500;

const CHANNEL_TITLE_KEYS: Record<string, string> = {
  sms: "sms",
  whatsapp: "whatsapp",
  voice: "voiceCalls",
  email: "email",
};

const CHANNEL_TITLE_FALLBACKS: Record<string, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
  voice: "Voice Calls",
  email: "Email",
};

type SortColumn = "name" | "status";

type ConsentStatusDialogProps = {
  open: boolean;
  onClose: () => void;
  tenantId: string;
  channel: string;
};

const ConsentStatusDialog: React.FC<ConsentStatusDialogProps> = ({
  open,
  onClose,
  tenantId,
  channel,
}) => {
  const { t } = useTranslation();
  const filterRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [allUsers, setAllUsers] = useState<ConsentUserListItem[]>([]);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [filterConsented, setFilterConsented] = useState(true);
  const [filterNotConsented, setFilterNotConsented] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortBy, setSortBy] = useState<SortColumn>("status");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const channelKey = CHANNEL_TITLE_KEYS[channel];
  const channelFallback = CHANNEL_TITLE_FALLBACKS[channel] || channel;
  const channelTranslated = channelKey ? t(channelKey) : "";
  const channelLabel =
    channelTranslated && channelTranslated !== channelKey
      ? channelTranslated
      : channelFallback;

  // Load once per open/channel (and when search changes). Sort/page/filter are client-side.
  const load = useCallback(async () => {
    if (!open || !tenantId || !channel) return;
    setLoading(true);
    try {
      const result = await getUserConsentList({
        tenantId,
        channel,
        search: debouncedSearch,
        statuses: ["consented", "not_consented"],
        page: 1,
        pageSize: FETCH_PAGE_SIZE,
        sortBy: "name",
        sortDir: "asc",
      });
      if (result) {
        setAllUsers(result.users || []);
      } else {
        setAllUsers([]);
      }
    } finally {
      setLoading(false);
    }
  }, [open, tenantId, channel, debouncedSearch]);

  useEffect(() => {
    if (!open) return;
    setPage(1);
    setSearchInput("");
    setDebouncedSearch("");
    setFilterConsented(true);
    setFilterNotConsented(true);
    setFilterOpen(false);
    setSortBy("status");
    setSortDir("asc");
  }, [open, channel]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput, open]);

  useEffect(() => {
    if (!filterOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        filterRef.current &&
        !filterRef.current.contains(e.target as Node)
      ) {
        setFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [filterOpen]);

  const filteredSorted = useMemo(() => {
    let list = allUsers.slice();
    // If neither selected, treat as both (show all)
    const showConsented = filterConsented || (!filterConsented && !filterNotConsented);
    const showNotConsented =
      filterNotConsented || (!filterConsented && !filterNotConsented);
    list = list.filter((u) => {
      if (u.status === "consented") return showConsented;
      return showNotConsented;
    });
    list.sort((a, b) => {
      let cmp = 0;
      if (sortBy === "name") {
        cmp = (a.userName || "").localeCompare(b.userName || "", undefined, {
          sensitivity: "base",
        });
      } else {
        const av = a.status === "consented" ? 0 : 1;
        const bv = b.status === "consented" ? 0 : 1;
        cmp = av - bv;
        if (cmp === 0) {
          cmp = (a.userName || "").localeCompare(b.userName || "", undefined, {
            sensitivity: "base",
          });
        }
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [allUsers, filterConsented, filterNotConsented, sortBy, sortDir]);

  const total = filteredSorted.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const from = total === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const to = Math.min(safePage * PAGE_SIZE, total);
  const pageUsers = filteredSorted.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageNumbers = useMemo(() => {
    const pages: (number | "…")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (safePage > 3) pages.push("…");
    for (
      let i = Math.max(2, safePage - 1);
      i <= Math.min(totalPages - 1, safePage + 1);
      i++
    ) {
      pages.push(i);
    }
    if (safePage < totalPages - 2) pages.push("…");
    pages.push(totalPages);
    return pages;
  }, [safePage, totalPages]);

  const title = `${channelLabel} consent status`;

  const toggleSort = (column: SortColumn) => {
    if (sortBy === column) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortDir("asc");
    }
    setPage(1);
  };

  const SortIcon = ({ column }: { column: SortColumn }) => {
    if (sortBy !== column) return null;
    return sortDir === "asc" ? (
      <ArrowSortUp20Regular />
    ) : (
      <ArrowSortDown20Regular />
    );
  };

  const headerBtnStyle: React.CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    background: "none",
    border: "none",
    padding: 0,
    cursor: "pointer",
    font: "inherit",
    color: "inherit",
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(_, data) => {
        if (!data.open) onClose();
      }}
    >
      <DialogSurface style={{ maxWidth: 560, width: "92vw" }}>
        <DialogBody>
          <DialogTitle
            action={
              <Button
                appearance="subtle"
                icon={<Dismiss24Regular />}
                aria-label={t("close")}
                onClick={onClose}
              />
            }
          >
            {title}
          </DialogTitle>
          <DialogContent>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginBottom: 12,
                position: "relative",
              }}
            >
              <Input
                style={{ flex: 1 }}
                contentBefore={<Search20Regular />}
                placeholder={t("searchByName") || "Search by name"}
                value={searchInput}
                onChange={(_, d) => setSearchInput(d.value)}
              />
              <div ref={filterRef} style={{ position: "relative" }}>
                <Button
                  appearance="outline"
                  icon={<Filter20Regular />}
                  aria-label={t("filter") || "Filter"}
                  aria-expanded={filterOpen}
                  onClick={() => setFilterOpen((v) => !v)}
                />
                {filterOpen ? (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 4px)",
                      right: 0,
                      zIndex: 5,
                      minWidth: 180,
                      background: tokens.colorNeutralBackground1,
                      border: "1px solid " + tokens.colorNeutralStroke1,
                      borderRadius: 6,
                      boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
                      padding: "8px 12px",
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    <Checkbox
                      checked={filterConsented}
                      onChange={(_, d) => {
                        setFilterConsented(!!d.checked);
                        setPage(1);
                      }}
                      label={t("consentedStatus") || "Consented"}
                    />
                    <Checkbox
                      checked={filterNotConsented}
                      onChange={(_, d) => {
                        setFilterNotConsented(!!d.checked);
                        setPage(1);
                      }}
                      label={t("notConsented") || "Not consented"}
                    />
                  </div>
                ) : null}
              </div>
            </div>

            <div style={{ minHeight: 320, position: "relative" }}>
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
                <Table aria-label={title} style={{ width: "100%" }}>
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>
                        <button
                          type="button"
                          onClick={() => toggleSort("name")}
                          style={headerBtnStyle}
                        >
                          {t("user") || "User"}
                          <SortIcon column="name" />
                        </button>
                      </TableHeaderCell>
                      <TableHeaderCell>
                        <button
                          type="button"
                          onClick={() => toggleSort("status")}
                          style={headerBtnStyle}
                        >
                          {t("status") || "Status"}
                          <SortIcon column="status" />
                        </button>
                      </TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageUsers.length === 0 ? (
                      <TableRow>
                        <TableCell>
                          {t("noUsersFound") || "No users found."}
                        </TableCell>
                        <TableCell />
                      </TableRow>
                    ) : (
                      pageUsers.map((u) => (
                        <TableRow key={u.userId}>
                          <TableCell>
                            <div style={{ fontWeight: 600, color: tokens.colorNeutralForeground1 }}>
                              {u.userName || "—"}
                            </div>
                          </TableCell>
                          <TableCell>
                            {u.status === "consented" ? (
                              <Badge
                                appearance="tint"
                                style={{
                                  background: "#dff6dd",
                                  color: "#0e700e",
                                }}
                              >
                                {t("consentedStatus") || "Consented"}
                              </Badge>
                            ) : (
                              <Badge
                                appearance="tint"
                                style={{
                                  background: tokens.colorNeutralBackground3,
                                  color: tokens.colorNeutralForeground2,
                                }}
                              >
                                {t("notConsented") || "Not consented"}
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              )}
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginTop: 16,
                flexWrap: "wrap",
              }}
            >
              <span style={{ fontSize: 12, color: tokens.colorNeutralForeground2 }}>
                {t("showingUsersRange")
                  ?.replace("{from}", String(from))
                  .replace("{to}", String(to))
                  .replace("{total}", String(total)) ||
                  `Showing ${from} to ${to} of ${total} users`}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <Button
                  appearance="subtle"
                  icon={<ChevronLeft20Regular />}
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                />
                {pageNumbers.map((p, idx) =>
                  p === "…" ? (
                    <span key={`e-${idx}`} style={{ padding: "0 4px" }}>
                      …
                    </span>
                  ) : (
                    <Button
                      key={p}
                      appearance={p === safePage ? "outline" : "subtle"}
                      size="small"
                      onClick={() => setPage(p as number)}
                      style={
                        p === safePage
                          ? {
                              borderColor: tokens.colorBrandStroke1,
                              minWidth: 32,
                            }
                          : { minWidth: 32 }
                      }
                    >
                      {p}
                    </Button>
                  ),
                )}
                <Button
                  appearance="subtle"
                  icon={<ChevronRight20Regular />}
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                />
              </div>
            </div>
          </DialogContent>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default ConsentStatusDialog;
