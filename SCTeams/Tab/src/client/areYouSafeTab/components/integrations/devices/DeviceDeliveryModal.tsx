/**
 * Incident card › Devices › View: which devices were alerted for an incident.
 * UI reference: "Incidents › Devices alerted" screen of the device integrations mockup.
 */
import * as React from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Input,
  Spinner,
  tokens,
} from "@fluentui/react-components";
import {
  CheckmarkCircle16Filled,
  DismissCircle16Filled,
  Dismiss20Regular,
  Search16Regular,
} from "@fluentui/react-icons";
import { useTranslation } from "../../../utils/translations";
import { getDeliveryDetails, DeliveryDetails } from "./deviceApi";

interface Props {
  open: boolean;
  userId: string;
  incId: number;
  onClose: () => void;
  /** Called with fresh counts so the card can update without waiting for its own refresh. */
  onLoaded?: (d: DeliveryDetails) => void;
}

const REFRESH_MS = 5000;

const DeviceDeliveryModal: React.FC<Props> = ({ open, userId, incId, onClose, onLoaded }) => {
  const { t } = useTranslation();
  const [data, setData] = React.useState<DeliveryDetails | null>(null);
  const [error, setError] = React.useState("");
  const [filter, setFilter] = React.useState<"all" | "failed">("all");
  const [query, setQuery] = React.useState("");
  const [reloadKey, setReloadKey] = React.useState(0);

  // Load when opened; refresh every 5 s while any device is still sending.
  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    let timer: any;
    const load = async () => {
      try {
        const d = await getDeliveryDetails(userId, incId);
        if (!alive) return;
        setData(d);
        setError("");
        onLoaded?.(d);
        if (d.sending > 0) timer = setTimeout(load, REFRESH_MS);
      } catch (e: any) {
        if (alive) setError(e?.message || t("devicesLoadError"));
      }
    };
    load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, userId, incId, reloadKey]);

  React.useEffect(() => {
    if (open) {
      setFilter("all");
      setQuery("");
    }
  }, [open]);

  const all = data?.devices || [];
  const q = query.trim().toLowerCase();
  const rows = all.filter(
    (d) =>
      (filter === "all" || d.status === "failed") &&
      (!q || `${d.name} ${d.group} ${d.meta} ${d.ref}`.toLowerCase().includes(q)),
  );

  const statusCell = (s: string) => {
    if (s === "sent")
      return (
        <>
          <CheckmarkCircle16Filled style={{ color: "#0E700E" }} aria-hidden />
          {t("deviceStatusSent")}
        </>
      );
    if (s === "failed")
      return (
        <>
          <DismissCircle16Filled style={{ color: "#C50F1F" }} aria-hidden />
          {t("deviceStatusFailed")}
        </>
      );
    return (
      <>
        <Spinner size="extra-tiny" aria-hidden />
        {t("deviceStatusSending")}
      </>
    );
  };

  return (
    <Dialog open={open} onOpenChange={(_, d) => !d.open && onClose()}>
      <DialogSurface style={{ width: "min(660px, calc(100vw - 32px))", maxWidth: "min(660px, calc(100vw - 32px))" }}>
        <DialogBody style={{ height: "min(560px, calc(100vh - 64px))", gridTemplateRows: "auto 1fr auto" }}>
          <DialogTitle
            action={<Button appearance="subtle" aria-label={t("close")} icon={<Dismiss20Regular />} onClick={onClose} />}
          >
            {t("devicesLabel")}
          </DialogTitle>
          <DialogContent style={{ display: "flex", flexDirection: "column", gap: 12, minHeight: 0, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: tokens.fontSizeBase300, color: "#424242" }}>
                {t("showLabel")}
                <select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as any)}
                  style={{ height: 30, border: "1px solid #d1d1d1", borderRadius: 4, padding: "0 8px", fontSize: tokens.fontSizeBase300, fontFamily: "inherit", background: "#fff" }}
                >
                  <option value="all">{t("allDevices")}</option>
                  <option value="failed">{t("deviceStatusFailed")}</option>
                </select>
              </label>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Input
                  size="small"
                  contentBefore={<Search16Regular />}
                  placeholder={t("searchDevices")}
                  aria-label={t("searchDevices")}
                  value={query}
                  onChange={(_, d) => setQuery(d.value)}
                  style={{ width: 220 }}
                />
                {data && (
                  <span style={{ fontSize: tokens.fontSizeBase200, color: "#616161", whiteSpace: "nowrap" }}>
                    {t("devicesShownOfTotal").replace("{shown}", String(rows.length)).replace("{total}", String(data.total))}
                  </span>
                )}
              </div>
            </div>

            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", borderTop: "1px solid #e0e0e0" }}>
              {!data && !error && (
                <div style={{ padding: 24 }}>
                  <Spinner size="small" />
                </div>
              )}
              {error && !data && (
                <div style={{ padding: "12px 4px", fontSize: tokens.fontSizeBase300, color: "#C50F1F", display: "flex", gap: 12, alignItems: "center" }}>
                  {error}
                  <Button size="small" onClick={() => setReloadKey((k) => k + 1)}>
                    {t("retry")}
                  </Button>
                </div>
              )}
              {data &&
                rows.map((d) => (
                  <div
                    key={`${d.group}|${d.ref}`}
                    style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "9px 4px", borderBottom: "1px solid #f0f0f0" }}
                  >
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                      <div style={{ fontSize: tokens.fontSizeBase300, wordBreak: "break-word" }}>{d.name}</div>
                      <div style={{ fontSize: tokens.fontSizeBase200, color: "#616161" }}>
                        {d.meta ? `${d.group} · ${d.meta}` : d.group}
                      </div>
                      {d.status === "failed" && d.reason && (
                        <div style={{ fontSize: tokens.fontSizeBase200, color: "#C50F1F" }}>{d.reason}</div>
                      )}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0, fontSize: tokens.fontSizeBase300, paddingTop: 2 }}>
                      {statusCell(d.status)}
                    </div>
                  </div>
                ))}
              {data && rows.length === 0 && (
                <div style={{ fontSize: tokens.fontSizeBase300, color: "#616161", padding: "12px 4px" }}>
                  {filter === "failed" && !q ? t("noFailedDevices") : t("noDevicesMatch")}
                </div>
              )}
            </div>
          </DialogContent>
          <DialogActions>
            <Button appearance="primary" onClick={onClose}>
              {t("close")}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
};

export default DeviceDeliveryModal;
