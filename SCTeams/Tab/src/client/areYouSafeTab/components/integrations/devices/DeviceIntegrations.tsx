/**
 * Settings › Integrations (device integrations v4): Cisco IP Phones, IP Speakers,
 * Digital Signage and Alarms & Sensors. One configuration per integration.
 * UI reference: settings-mockup-v4.html + Alarms & Sensors screenshot.
 * Design:       SC_Teams/docs/DEVICE_INTEGRATIONS_DESIGN.md
 *
 * Device settings are saved from their own panel (not by the Settings "Save" button).
 */
import * as React from "react";
import * as ReactDOM from "react-dom";
import * as XLSX from "xlsx";
import { Spinner, Tooltip, tokens } from "@fluentui/react-components";
import {
  Alert24Regular,
  Dismiss20Regular,
  Info16Regular,
  PhoneDesktop24Regular,
  SlideText24Regular,
  Speaker224Regular,
} from "@fluentui/react-icons";
import {
  ConfigsData,
  Ctx,
  DeviceConfig,
  DeviceType,
  ImportError,
  getAlarmTestStatus,
  getConfigs,
  getDeskPhones,
  getSpeakers,
  getVerifyStatus,
  importDeskPhones,
  importSpeakers,
  regenerateAlarmUrl,
  saveConfig,
  setIntegrationEnabled,
  verifyConfig,
} from "./deviceApi";

/* ---------------------------------- types --------------------------------- */

type Result = { kind: "success" | "error" | "info"; text: string } | null;

interface PanelState {
  type: DeviceType;
  values: { sbc: string; username: string; url: string };
  notify: { safetyCheck: boolean; followUps: boolean; safetyAlert: boolean };
  password: string; // only what the admin typed in this session
  clearPassword: boolean;
  sharedSecret: string;
  clearSharedSecret: boolean;
  errors: Record<string, string>;
  msg: Result; // save errors
  verify: Result;
  verifying: boolean;
  saving: boolean;
  confirmRegen: boolean;
  regenerating: boolean;
}

type ImportKind = "desk" | "speakers";

interface ImportState {
  kind: ImportKind;
  fileName: string;
  rows: any[] | null;
  error: string | null;
  busy: boolean;
  downloading: boolean;
}

export interface DeviceIntegrationsProps {
  userId: string;
  teamId: string;
  /** Settings' IntegrationsChannelRow, so device rows look like the other integrations. */
  Row: React.ComponentType<any>;
  configureLabel?: string;
  /** id of the element the side panel overlays (Settings main pane). */
  drawerHostId?: string;
}

/* -------------------------------- constants -------------------------------- */

const CARDS: { key: DeviceType; name: string; desc: string; title: string }[] = [
  { key: "cisco", name: "Cisco IP Phones", desc: "Call desk phones with each Safety Check", title: "Cisco IP Phones Configuration" },
  { key: "speakers", name: "IP Speakers", desc: "Play Safety Alerts on IP speakers and paging zones", title: "IP Speakers Configuration" },
  { key: "signage", name: "Digital Signage", desc: "Show Safety Alerts on digital signage screens", title: "Digital Signage Configuration" },
  { key: "alarms", name: "Alarms & Sensors", desc: "Receive alerts from panic buttons, fire alarms and sensors", title: "Alarms & Sensors Configuration" },
];

const ICONS: Record<DeviceType, React.ReactNode> = {
  cisco: <PhoneDesktop24Regular style={{ width: 24, height: 24 }} />,
  speakers: <Speaker224Regular style={{ width: 24, height: 24 }} />,
  signage: <SlideText24Regular style={{ width: 24, height: 24 }} />,
  alarms: <Alert24Regular style={{ width: 24, height: 24 }} />,
};

const TIPS = {
  sbcCisco: "Public address of your session border controller (SBC) that accepts calls from Safety Check. Example: sbc.company.com",
  sbcSpeakers: "Public address of the SBC that routes calls to your speakers. Pre-filled from Cisco IP Phones.",
  sbcAuth: "Required only if your SBC requires authentication for incoming calls.",
  signageAuth: "Required only if your signage system provides credentials with the alert URL.",
  url: "CAP alert URL generated in your signage system (for example, Yodeck CAP Handler, Rise Vision Web Service URL, OptiSigns CAP Alert webhook). Screens are selected in your signage system.",
  desk: "Desk phone number for each user, entered as your SBC dials it (include a site prefix if required).",
  speakers: "Name and extension of each speaker or paging zone. Each must have its own extension, set to auto-answer.",
  verifyCisco: "Checks that your SBC can be reached. No phone will ring.",
  verifySpeakers: "Checks that your SBC can be reached. No speaker will play.",
  verifySignage: "Sends a test alert to the screens linked to this URL.",
  alertUrl: "Enter this URL in your alarm system, panic button or sensor platform. It accepts CAP 1.2 or JSON alerts.",
  secret: "Optional. When set, your alarm system must send it in the X-API-Key header (or as a Bearer token).",
  verifyAlarms: "Send a test alert from your alarm system to this URL. Safety Check confirms it arrived. No SOS is started.",
};

const IMPORT: Record<ImportKind, { title: string; download: string; help: string; file: string; columns: string[] }> = {
  desk: {
    title: "Import desk phone numbers",
    download: "Download user list (CSV)",
    help: "Includes Name, Email and any desk phone numbers already added. Add or update the Desk phone number column.",
    file: "SafetyCheck_DeskPhoneNumbers",
    columns: ["Name", "Email", "Desk phone number"],
  },
  speakers: {
    title: "Import speakers",
    download: "Download speaker list (CSV)",
    help: "Includes speakers already added. Columns: Name, Extension. The imported file replaces the current list.",
    file: "SafetyCheck_Speakers",
    columns: ["Name", "Extension"],
  },
};

const SAVED_PH = "Saved – type to replace";
const n = (v: number) => v.toLocaleString("en-US");

/* ---------------------------------- styles --------------------------------- */

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.04em",
  color: "#424242",
  display: "flex",
  alignItems: "center",
  gap: 4,
  marginBottom: 6,
  whiteSpace: "nowrap",
};
const inputStyle = (err?: boolean): React.CSSProperties => ({
  height: 32,
  boxSizing: "border-box",
  width: "100%",
  padding: "0 10px",
  border: `1px solid ${err ? "#C50F1F" : "#d1d1d1"}`,
  borderRadius: 4,
  fontSize: 14,
  color: "#242424",
  background: "#ffffff",
  fontFamily: "inherit",
});
const btn = (primary?: boolean, disabled?: boolean): React.CSSProperties => ({
  height: 32,
  fontSize: 13,
  fontWeight: 600,
  padding: "0 14px",
  border: `1px solid ${primary ? "#5B5FC7" : "#d1d1d1"}`,
  borderRadius: 4,
  background: primary ? "#5B5FC7" : "#ffffff",
  color: primary ? "#ffffff" : "#242424",
  cursor: disabled ? "default" : "pointer",
  whiteSpace: "nowrap",
  fontFamily: "inherit",
  opacity: disabled ? 0.5 : 1,
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
});
const linkBtn: React.CSSProperties = {
  border: "none",
  background: "none",
  padding: 0,
  color: "#5B5FC7",
  fontSize: 13,
  cursor: "pointer",
  fontWeight: 600,
  fontFamily: "inherit",
};
const errText: React.CSSProperties = { color: "#C50F1F", fontSize: 12, marginTop: 4 };
const RESULT_COLOR = { success: "#107C10", error: "#C50F1F", info: "#616161" };

const Tip: React.FC<{ text: string; label: string }> = ({ text, label }) => (
  <Tooltip content={text} relationship="description" withArrow>
    <button
      type="button"
      aria-label={label}
      style={{ width: 16, height: 16, padding: 0, border: "none", background: "transparent", color: "#616161", cursor: "help", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
    >
      <Info16Regular />
    </button>
  </Tooltip>
);

const ResultLine: React.FC<{ r: Result }> = ({ r }) =>
  r ? (
    <div role={r.kind === "error" ? "alert" : "status"} style={{ fontSize: 13, color: RESULT_COLOR[r.kind] }}>
      {r.kind === "success" ? "✓ " : ""}
      {r.text}
    </div>
  ) : null;

/* ---------------------------------- CSV ---------------------------------- */

const downloadCsv = (fileName: string, rows: (string | number)[][]) => {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const csv = "﻿" + XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${fileName}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const norm = (h: unknown) => String(h ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Parse a CSV into rows for the API, or throw Error(message) when columns are missing. */
const parseImport = (kind: ImportKind, text: string) => {
  const wb = XLSX.read(text, { type: "string", raw: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const table = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "", blankrows: false });
  if (!table.length) throw new Error("The file is empty.");
  const head = (table[0] || []).map(norm);
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const body = table.slice(1);
  if (kind === "desk") {
    const email = col("email", "email address");
    const phone = col("desk phone number", "desk phone", "phone number");
    if (email < 0 || phone < 0) throw new Error("The file must have Email and Desk phone number columns.");
    const rows = body
      .map((r, i) => ({ line: i + 2, email: String(r[email] ?? "").trim(), phone: String(r[phone] ?? "").trim() }))
      .filter((r) => r.email || r.phone);
    if (!rows.length) throw new Error("The file has no rows.");
    return rows;
  }
  const name = col("name", "speaker name");
  const ext = col("extension", "ext", "ext.");
  if (name < 0 || ext < 0) throw new Error("The file must have Name and Extension columns.");
  const rows = body
    .map((r, i) => ({ line: i + 2, name: String(r[name] ?? "").trim(), extension: String(r[ext] ?? "").trim() }))
    .filter((r) => r.name || r.extension);
  if (!rows.length) throw new Error("The file has no rows.");
  return rows;
};

/* -------------------------------- component -------------------------------- */

const DeviceIntegrations: React.FC<DeviceIntegrationsProps> = ({
  userId,
  teamId,
  Row,
  configureLabel = "Configure",
  drawerHostId = "settings-drawer-host",
}) => {
  const ctx: Ctx = React.useMemo(() => ({ userId, teamId }), [userId, teamId]);
  const [data, setData] = React.useState<ConfigsData | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [toggleError, setToggleError] = React.useState<string | null>(null);
  const [panel, setPanel] = React.useState<PanelState | null>(null);
  const [imp, setImp] = React.useState<ImportState | null>(null);
  const [importErrors, setImportErrors] = React.useState<Record<ImportKind, ImportError[]>>({ desk: [], speakers: [] });
  const [copied, setCopied] = React.useState(false);
  const pollRef = React.useRef<number | null>(null);
  const panelTypeRef = React.useRef<DeviceType | null>(null);
  panelTypeRef.current = panel?.type || null;

  const cacheKey = `sc.deviceIntegrations.v4.${teamId}`;
  React.useEffect(() => {
    try {
      const cached = window.sessionStorage.getItem(cacheKey);
      if (cached) setData((d) => d || JSON.parse(cached));
    } catch (e) {
      /* storage blocked */
    }
  }, [cacheKey]);

  const reload = React.useCallback(async () => {
    if (!userId || !teamId) return null;
    try {
      const d = await getConfigs(ctx);
      setData(d);
      setLoadError(null);
      try {
        window.sessionStorage.setItem(cacheKey, JSON.stringify(d));
      } catch (e) {
        /* storage blocked */
      }
      return d;
    } catch (e: any) {
      setLoadError(e?.message || "Couldn’t load device integrations.");
      return null;
    }
  }, [ctx, userId, teamId, cacheKey]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const stopPolling = () => {
    if (pollRef.current) window.clearTimeout(pollRef.current);
    pollRef.current = null;
  };
  React.useEffect(() => () => stopPolling(), []);

  const update = (patch: Partial<PanelState>) => setPanel((cur) => (cur ? { ...cur, ...patch } : cur));

  /* ------------------------------ open / close ------------------------------ */

  const openPanel = (type: DeviceType) => {
    stopPolling();
    setCopied(false);
    const cfg = data?.configs[type];
    const v = cfg?.values || {};
    let sbc = v.sbc || "";
    let username = v.username || "";
    if (type === "speakers" && !sbc) {
      // "Pre-filled from Cisco IP Phones" (the password is not copied).
      sbc = data?.configs.cisco?.values.sbc || "";
      username = data?.configs.cisco?.values.username || "";
    }
    setPanel({
      type,
      values: { sbc, username, url: v.url || "" },
      notify: {
        safetyCheck: cfg?.notify.safetyCheck ?? true,
        followUps: cfg?.notify.followUps ?? false,
        safetyAlert: cfg?.notify.safetyAlert ?? true,
      },
      password: "",
      clearPassword: false,
      sharedSecret: "",
      clearSharedSecret: false,
      errors: {},
      msg: null,
      verify: null,
      verifying: false,
      saving: false,
      confirmRegen: false,
      regenerating: false,
    });
  };

  const closePanel = () => {
    if (panel?.saving) return;
    stopPolling();
    setPanel(null);
    setImp(null);
  };

  /* --------------------------------- toggle --------------------------------- */

  const setEnabledLocal = (type: DeviceType, on: boolean) =>
    setData((d) => (d ? { ...d, enabled: { ...d.enabled, [type]: on } } : d));

  const onToggle = async (type: DeviceType, checked: boolean) => {
    setToggleError(null);
    const cfg = data?.configs[type];
    const savedEnough = type === "alarms" || (type === "signage" ? !!cfg?.values.url : !!cfg?.values.sbc);
    if (checked && !savedEnough) {
      // Nothing saved yet: open the panel; Save turns the integration on.
      openPanel(type);
      return;
    }
    setEnabledLocal(type, checked);
    try {
      await setIntegrationEnabled(ctx, type, checked);
      if (!checked && panel?.type === type) closePanel();
    } catch (e: any) {
      setEnabledLocal(type, !checked);
      setToggleError(e?.message || "Couldn’t change the integration. Try again.");
    }
  };

  /* --------------------------------- verify --------------------------------- */

  const bodyOf = (p: PanelState) => ({
    values: p.type === "signage" ? { url: p.values.url, username: p.values.username } : { sbc: p.values.sbc, username: p.values.username },
    notify:
      p.type === "cisco" ? { safetyCheck: p.notify.safetyCheck, followUps: p.notify.followUps } : { safetyAlert: p.notify.safetyAlert },
    ...(p.password ? { password: p.password } : {}),
    ...(p.clearPassword && !p.password ? { clearPassword: true } : {}),
  });

  const pollProbe = (type: DeviceType, callSid: string, started: number) => {
    pollRef.current = window.setTimeout(async () => {
      if (panelTypeRef.current !== type) return;
      try {
        const r = await getVerifyStatus(ctx, type, callSid);
        if (r.status === "waiting" && Date.now() - started < 120000) return pollProbe(type, callSid, started);
        update({
          verifying: false,
          verify: r.kind ? { kind: r.kind, text: r.text || "" } : { kind: "error", text: "Can't reach the phone system." },
        });
        if (r.kind === "success") void reload();
      } catch (e: any) {
        update({ verifying: false, verify: { kind: "error", text: e?.message || "Couldn’t check the connection." } });
      }
    }, 2500);
  };

  const pollAlarm = (since: string, started: number) => {
    pollRef.current = window.setTimeout(async () => {
      if (panelTypeRef.current !== "alarms") return;
      try {
        const r = await getAlarmTestStatus(ctx, since);
        if (r.status === "waiting") {
          if (Date.now() - started < 180000) return pollAlarm(since, started);
          update({ verifying: false, verify: { kind: "error", text: "No test alert arrived. Check the URL in your alarm system and try again." } });
          return;
        }
        update({ verifying: false, verify: { kind: r.kind || "success", text: r.text || "Test alert received." } });
      } catch (e: any) {
        update({ verifying: false, verify: { kind: "error", text: e?.message || "Couldn’t check for a test alert." } });
      }
    }, 3000);
  };

  const onVerify = async () => {
    if (!panel || panel.verifying) return;
    stopPolling();
    const p = panel;
    if (p.type === "alarms") {
      const since = new Date().toISOString();
      update({ verifying: true, verify: { kind: "info", text: "Waiting for a test alert… Send one from your alarm system now." } });
      pollAlarm(since, Date.now());
      return;
    }
    update({ verifying: true, verify: null, errors: {}, msg: null });
    try {
      const r = await verifyConfig(ctx, p.type, bodyOf(p));
      if (r.errors) {
        update({ verifying: false, errors: r.errors, verify: { kind: "error", text: r.text || "Fix the highlighted fields." } });
      } else if (r.callSid) {
        update({ verify: { kind: "info", text: "Checking the connection…" } });
        pollProbe(p.type, r.callSid, Date.now());
      } else {
        update({ verifying: false, verify: { kind: r.kind || "error", text: r.text || "" } });
        if (r.kind === "success") void reload();
      }
    } catch (e: any) {
      update({ verifying: false, verify: { kind: "error", text: e?.message || "Couldn’t verify. Try again." } });
    }
  };

  /* ---------------------------------- save ---------------------------------- */

  const onSave = async () => {
    if (!panel || panel.saving) return;
    const p = panel;
    update({ saving: true, msg: null, errors: {} });
    try {
      const body =
        p.type === "alarms"
          ? {
              ...(p.sharedSecret ? { sharedSecret: p.sharedSecret } : {}),
              ...(p.clearSharedSecret && !p.sharedSecret ? { clearSharedSecret: true } : {}),
            }
          : bodyOf(p);
      await saveConfig(ctx, p.type, body);
      // Saving turns the integration on (same as the other integrations).
      if (!data?.enabled[p.type]) {
        try {
          await setIntegrationEnabled(ctx, p.type, true);
        } catch (e) {
          /* the switch can be turned on from the row */
        }
      }
      await reload();
      stopPolling();
      setPanel(null);
    } catch (e: any) {
      update({ saving: false, errors: e?.errors || {}, msg: { kind: "error", text: e?.message || "Couldn’t save. Try again." } });
    }
  };

  /* --------------------------------- alarms --------------------------------- */

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
    } catch (e) {
      const el = document.getElementById("device-alarm-url") as HTMLInputElement | null;
      el?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const onRegenerate = async () => {
    update({ regenerating: true });
    try {
      const r = await regenerateAlarmUrl(ctx);
      setData((d) => (d ? { ...d, configs: { ...d.configs, alarms: { ...d.configs.alarms, alertUrl: r.alertUrl } } } : d));
      update({ regenerating: false, confirmRegen: false, msg: { kind: "success", text: "New URL created. Update it in your alarm system." } });
    } catch (e: any) {
      update({ regenerating: false, msg: { kind: "error", text: e?.message || "Couldn’t create a new URL." } });
    }
  };

  /* --------------------------------- import --------------------------------- */

  const openImport = (kind: ImportKind) => setImp({ kind, fileName: "", rows: null, error: null, busy: false, downloading: false });

  const onDownloadList = async () => {
    if (!imp) return;
    const kind = imp.kind;
    setImp((s) => (s ? { ...s, downloading: true } : s));
    try {
      if (kind === "desk") {
        const { rows } = await getDeskPhones(ctx);
        downloadCsv(IMPORT.desk.file, [IMPORT.desk.columns, ...rows.map((r) => [r.name, r.email, r.phone])]);
      } else {
        const { rows } = await getSpeakers(ctx);
        downloadCsv(IMPORT.speakers.file, [IMPORT.speakers.columns, ...rows.map((r) => [r.name, r.extension])]);
      }
      setImp((s) => (s ? { ...s, downloading: false } : s));
    } catch (e: any) {
      setImp((s) => (s ? { ...s, downloading: false, error: e?.message || "Couldn’t download the list." } : s));
    }
  };

  const onFile = (file: File | null | undefined) => {
    if (!file || !imp) return;
    if (!/\.csv$/i.test(file.name)) {
      setImp((s) => (s ? { ...s, fileName: file.name, rows: null, error: "Choose a CSV file." } : s));
      return;
    }
    const kind = imp.kind;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rows = parseImport(kind, String(reader.result || ""));
        setImp((s) => (s ? { ...s, fileName: file.name, rows, error: null } : s));
      } catch (e: any) {
        setImp((s) => (s ? { ...s, fileName: file.name, rows: null, error: e?.message || "Couldn’t read the file." } : s));
      }
    };
    reader.onerror = () => setImp((s) => (s ? { ...s, fileName: file.name, rows: null, error: "Couldn’t read the file." } : s));
    reader.readAsText(file);
  };

  const onImport = async () => {
    if (!imp?.rows || imp.busy) return;
    const kind = imp.kind;
    setImp({ ...imp, busy: true, error: null });
    try {
      if (kind === "desk") {
        const r = await importDeskPhones(ctx, imp.rows);
        setImportErrors((s) => ({ ...s, desk: r.errors }));
        setData((d) => (d ? { ...d, deskPhones: r.stats } : d));
      } else {
        const r = await importSpeakers(ctx, imp.rows);
        setImportErrors((s) => ({ ...s, speakers: r.errors }));
        setData((d) =>
          d ? { ...d, configs: { ...d.configs, speakers: { ...d.configs.speakers, speakerCount: r.count, saved: true } } } : d,
        );
      }
      setImp(null);
    } catch (e: any) {
      if (Array.isArray(e?.errors)) setImportErrors((s) => ({ ...s, [kind]: e.errors }));
      setImp((s) => (s ? { ...s, busy: false, error: e?.message || "Couldn’t import the file." } : s));
    }
  };

  const downloadErrors = (kind: ImportKind) => {
    const list = importErrors[kind];
    downloadCsv(
      `${IMPORT[kind].file}_errors`,
      kind === "desk"
        ? [["Row", "Email", "Problem"], ...list.map((e) => [e.line, e.email || "", e.reason])]
        : [["Row", "Name", "Problem"], ...list.map((e) => [e.line, e.name || "", e.reason])],
    );
  };

  /* --------------------------------- render --------------------------------- */

  const rows = CARDS.map((c) => {
    const on = !!data?.enabled[c.key];
    return (
      <Row
        key={c.key}
        title={c.name}
        description={c.desc}
        icon={ICONS[c.key]}
        enabled={on}
        busy={!data}
        onToggle={(checked: boolean) => void onToggle(c.key, checked)}
        onConfigure={() => (panel?.type === c.key ? undefined : openPanel(c.key))}
        configureButtonId={`settings-integration-device-${c.key}-configure-btn`}
        configureDisabled={!on || !data}
        configureLabel={configureLabel}
      />
    );
  });

  const pane = typeof document !== "undefined" ? document.getElementById(drawerHostId) : null;
  const host = ((pane?.closest(".fui-DialogSurface") as HTMLElement | null) || pane) as HTMLElement | null;
  const panelEl = panel ? renderPanel(panel) : null;

  return (
    <>
      {loadError && (
        <div role="alert" style={{ background: "#FDF3F4", border: "1px solid #EEACB2", color: "#C50F1F", padding: "8px 12px", borderRadius: 4, fontSize: 13, marginBottom: 8 }}>
          {loadError}{" "}
          <button type="button" onClick={() => void reload()} style={{ ...linkBtn, textDecoration: "underline", fontWeight: 400 }}>
            Try again
          </button>
        </div>
      )}
      {toggleError && (
        <div role="alert" style={{ background: "#FDF3F4", border: "1px solid #EEACB2", color: "#C50F1F", padding: "8px 12px", borderRadius: 4, fontSize: 13, marginBottom: 8 }}>
          {toggleError}
        </div>
      )}
      {rows}
      {panelEl && (host ? ReactDOM.createPortal(panelEl, host) : panelEl)}
    </>
  );

  /* ------------------------------ panel markup ------------------------------ */

  function field(
    id: string,
    label: string,
    tip: string,
    input: React.ReactNode,
    error?: string,
  ) {
    return (
      <div style={{ minWidth: 0 }}>
        <div style={labelStyle}>
          <label htmlFor={id}>{label}</label>
          <Tip text={tip} label={`About ${label.toLowerCase()}`} />
        </div>
        {input}
        {error && <div style={errText}>{error}</div>}
      </div>
    );
  }

  function textInput(p: PanelState, id: string, key: "sbc" | "username" | "url", placeholder: string) {
    return (
      <input
        id={id}
        type="text"
        autoComplete="off"
        value={p.values[key]}
        placeholder={placeholder}
        onChange={(e) => {
          const errors = { ...p.errors };
          delete errors[key];
          update({ values: { ...p.values, [key]: e.target.value }, errors, verify: null, msg: null });
        }}
        style={inputStyle(!!p.errors[key])}
        maxLength={key === "url" ? 1000 : 253}
      />
    );
  }

  function passwordInput(p: PanelState, id: string, saved: boolean) {
    const showSaved = saved && !p.clearPassword;
    return (
      <>
        <input
          id={id}
          type="password"
          autoComplete="new-password"
          value={p.password}
          placeholder={showSaved ? SAVED_PH : "Optional"}
          onChange={(e) => update({ password: e.target.value, verify: null, msg: null })}
          style={inputStyle(!!p.errors.password)}
          maxLength={200}
        />
        {showSaved && !p.password && (
          <button type="button" onClick={() => update({ clearPassword: true, verify: null })} style={{ ...linkBtn, fontSize: 12, fontWeight: 400, marginTop: 4 }}>
            Remove saved password
          </button>
        )}
      </>
    );
  }

  function checkbox(label: string, checked: boolean, onChange: (v: boolean) => void) {
    return (
      <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, cursor: "pointer" }}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 16, height: 16, margin: 0, accentColor: "#5B5FC7" }} />
        {label}
      </label>
    );
  }

  function notifySection(p: PanelState) {
    const set = (k: keyof PanelState["notify"], v: boolean) => {
      const errors = { ...p.errors };
      delete errors._notify;
      update({ notify: { ...p.notify, [k]: v }, errors, msg: null });
    };
    return (
      <div>
        <div style={labelStyle}>SEND NOTIFICATIONS FOR</div>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          {p.type === "cisco" ? (
            <>
              {checkbox("Safety Check", p.notify.safetyCheck, (v) => set("safetyCheck", v))}
              {checkbox("Safety Check follow-ups", p.notify.followUps, (v) => set("followUps", v))}
            </>
          ) : (
            checkbox("Safety Alert", p.notify.safetyAlert, (v) => set("safetyAlert", v))
          )}
        </div>
        {p.errors._notify && <div style={errText}>{p.errors._notify}</div>}
      </div>
    );
  }

  function dataBox(kind: ImportKind) {
    let main: React.ReactNode;
    let sub: React.ReactNode = null;
    const errs = importErrors[kind];
    if (kind === "desk") {
      const s = data?.deskPhones || { total: 0, withPhone: 0 };
      main = s.withPhone ? `${n(s.withPhone)} of ${n(s.total)} users` : "No numbers added";
      if (s.withPhone || errs.length) {
        sub = (
          <>
            {s.withPhone ? "have a desk phone number" : ""}
            {errs.length > 0 && (
              <>
                {s.withPhone ? " · " : ""}
                {n(errs.length)} {errs.length === 1 ? "row" : "rows"} skipped (
                <button type="button" onClick={() => downloadErrors("desk")} style={{ ...linkBtn, fontSize: 12, fontWeight: 400 }}>
                  download errors
                </button>
                )
              </>
            )}
          </>
        );
      }
    } else {
      const c = data?.configs.speakers?.speakerCount || 0;
      main = c ? `${n(c)} ${c === 1 ? "speaker" : "speakers"}` : "No speakers added";
      if (errs.length) {
        sub = (
          <>
            {n(errs.length)} {errs.length === 1 ? "row" : "rows"} skipped (
            <button type="button" onClick={() => downloadErrors("speakers")} style={{ ...linkBtn, fontSize: 12, fontWeight: 400 }}>
              download errors
            </button>
            )
          </>
        );
      }
    }
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 12, border: "1px solid #e0e0e0", borderRadius: 4, padding: "10px 12px" }}>
        <div style={{ flex: 1, fontSize: 14 }}>
          {main}
          {sub && <small style={{ display: "block", fontSize: 12, color: "#616161" }}>{sub}</small>}
        </div>
        <button type="button" onClick={() => openImport(kind)} style={btn()}>
          Import
        </button>
      </div>
    );
  }

  function renderPanel(p: PanelState) {
    const card = CARDS.find((c) => c.key === p.type)!;
    const cfg: DeviceConfig | undefined = data?.configs[p.type];
    const busy = p.saving || p.verifying;
    const grid = (wide?: boolean): React.CSSProperties => ({
      display: "grid",
      gridTemplateColumns: wide ? "2fr 1fr 1fr" : "1fr 1fr 1fr",
      gap: 12,
    });
    const verifyTip =
      p.type === "cisco" ? TIPS.verifyCisco : p.type === "speakers" ? TIPS.verifySpeakers : p.type === "signage" ? TIPS.verifySignage : TIPS.verifyAlarms;

    let body: React.ReactNode;
    if (p.type === "cisco" || p.type === "speakers") {
      body = (
        <>
          {notifySection(p)}
          <div style={grid()}>
            {field(`dev-${p.type}-sbc`, "PHONE SYSTEM ADDRESS", p.type === "cisco" ? TIPS.sbcCisco : TIPS.sbcSpeakers, textInput(p, `dev-${p.type}-sbc`, "sbc", "sbc.company.com"), p.errors.sbc)}
            {field(`dev-${p.type}-user`, "USERNAME", TIPS.sbcAuth, textInput(p, `dev-${p.type}-user`, "username", "Optional"), p.errors.username)}
            {field(`dev-${p.type}-pass`, "PASSWORD", TIPS.sbcAuth, passwordInput(p, `dev-${p.type}-pass`, !!cfg?.hasPassword), p.errors.password)}
          </div>
          <div>
            <div style={labelStyle}>
              {p.type === "cisco" ? "DESK PHONE NUMBERS" : "SPEAKERS"}
              <Tip text={p.type === "cisco" ? TIPS.desk : TIPS.speakers} label={p.type === "cisco" ? "About desk phone numbers" : "About speakers"} />
            </div>
            {dataBox(p.type === "cisco" ? "desk" : "speakers")}
          </div>
        </>
      );
    } else if (p.type === "signage") {
      body = (
        <>
          {notifySection(p)}
          <div style={grid(true)}>
            {field("dev-signage-url", "ALERT URL", TIPS.url, textInput(p, "dev-signage-url", "url", "https://"), p.errors.url)}
            {field("dev-signage-user", "USERNAME", TIPS.signageAuth, textInput(p, "dev-signage-user", "username", "Optional"), p.errors.username)}
            {field("dev-signage-pass", "PASSWORD", TIPS.signageAuth, passwordInput(p, "dev-signage-pass", !!cfg?.hasPassword), p.errors.password)}
          </div>
        </>
      );
    } else {
      const url = cfg?.alertUrl || "";
      const savedSecret = !!cfg?.hasSharedSecret && !p.clearSharedSecret;
      body = (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 12, alignItems: "start" }}>
            {field(
              "device-alarm-url",
              "SAFETY CHECK ALERT URL",
              TIPS.alertUrl,
              <div style={{ display: "flex", gap: 6 }}>
                <input id="device-alarm-url" type="text" readOnly value={url} style={{ ...inputStyle(), background: "#f5f5f5", color: "#616161", flex: 1, minWidth: 0 }} onFocus={(e) => e.currentTarget.select()} />
                <button type="button" onClick={() => void copyUrl(url)} disabled={!url} style={btn(false, !url)}>
                  {copied ? "Copied" : "Copy"}
                </button>
                <button type="button" onClick={() => update({ confirmRegen: true, msg: null })} disabled={busy || p.regenerating} style={btn(false, busy)}>
                  Regenerate
                </button>
              </div>,
            )}
            {field(
              "device-alarm-secret",
              "SHARED SECRET",
              TIPS.secret,
              <>
                <input
                  id="device-alarm-secret"
                  type="password"
                  autoComplete="new-password"
                  value={p.sharedSecret}
                  placeholder={savedSecret ? SAVED_PH : "Optional"}
                  onChange={(e) => {
                    const errors = { ...p.errors };
                    delete errors.sharedSecret;
                    update({ sharedSecret: e.target.value, errors, msg: null });
                  }}
                  style={inputStyle(!!p.errors.sharedSecret)}
                  maxLength={200}
                />
                {savedSecret && !p.sharedSecret && (
                  <button type="button" onClick={() => update({ clearSharedSecret: true })} style={{ ...linkBtn, fontSize: 12, fontWeight: 400, marginTop: 4 }}>
                    Remove saved secret
                  </button>
                )}
              </>,
              p.errors.sharedSecret,
            )}
          </div>
          {p.confirmRegen && (
            <div role="alert" style={{ background: "#FFF9F5", border: "1px solid #FDCFB4", color: "#8A3707", borderRadius: 4, padding: "10px 12px", fontSize: 13, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ flex: 1, minWidth: 200 }}>The current URL will stop working straight away. Alarms sent to it will be rejected until you update your alarm system.</span>
              <button type="button" onClick={() => update({ confirmRegen: false })} disabled={p.regenerating} style={btn()}>
                Cancel
              </button>
              <button type="button" onClick={() => void onRegenerate()} disabled={p.regenerating} style={btn(true, p.regenerating)}>
                {p.regenerating && <Spinner size="extra-tiny" />}Regenerate
              </button>
            </div>
          )}
        </>
      );
    }

    return (
      <div style={{ position: "absolute", inset: 0, zIndex: 30, display: "flex", justifyContent: "flex-end" }}>
        <button type="button" aria-label="Close panel" onClick={closePanel} style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.10)", border: "none", padding: 0 }} />
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="device-panel-title"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !imp) closePanel();
          }}
          style={{
            position: "relative",
            width: 640,
            maxWidth: "100%",
            height: "100%",
            background: tokens.colorNeutralBackground1,
            boxShadow: "-8px 0 24px rgba(0,0,0,0.12)",
            display: "flex",
            flexDirection: "column",
            padding: "20px 24px 16px",
            boxSizing: "border-box",
            zIndex: 31,
            fontFamily: tokens.fontFamilyBase,
            fontSize: 14,
            color: tokens.colorNeutralForeground1,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, paddingBottom: 18 }}>
            <h3 id="device-panel-title" style={{ margin: 0, fontSize: 17, fontWeight: 600, lineHeight: 1.3 }}>
              {card.title}
            </h3>
            <button type="button" aria-label="Close panel" onClick={closePanel} style={{ ...linkBtn, color: "#424242", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Dismiss20Regular />
            </button>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: 18, paddingRight: 4 }}>
            {body}
            <ResultLine r={p.verify} />
            <ResultLine r={p.msg} />
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8, borderTop: "1px solid #e0e0e0", paddingTop: 12, marginTop: 12 }}>
            <button type="button" onClick={() => void onVerify()} disabled={busy} style={btn(false, busy)}>
              {p.verifying && <Spinner size="extra-tiny" />}
              Verify Connection
            </button>
            <Tip text={verifyTip} label="About Verify Connection" />
            <span style={{ flex: 1 }} />
            <button type="button" onClick={closePanel} disabled={p.saving} style={btn(false, p.saving)}>
              Cancel
            </button>
            <button type="button" onClick={() => void onSave()} disabled={busy} style={btn(true, busy)}>
              {p.saving && <Spinner size="extra-tiny" appearance="inverted" />}
              Save
            </button>
          </div>

          {imp && renderImport(imp)}
        </section>
      </div>
    );
  }

  function renderImport(s: ImportState) {
    const def = IMPORT[s.kind];
    const inputId = `device-import-file-${s.kind}`;
    const rowCount = s.rows?.length || 0;
    return (
      <div style={{ position: "absolute", inset: 0, zIndex: 40, background: "rgba(0,0,0,0.4)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="device-import-title"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !s.busy) setImp(null);
          }}
          style={{ width: 460, maxWidth: "100%", background: "#fff", borderRadius: 6, boxShadow: "0 8px 24px rgba(0,0,0,.2)", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 16, fontSize: 14 }}
        >
          <div id="device-import-title" style={{ fontSize: 17, fontWeight: 600 }}>
            {def.title}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <b style={stepDot}>1</b>
            <div>
              <button type="button" onClick={() => void onDownloadList()} disabled={s.downloading} style={{ ...linkBtn, display: "inline-flex", alignItems: "center", gap: 6 }}>
                {s.downloading && <Spinner size="extra-tiny" />}
                {def.download}
              </button>
              <div style={{ fontSize: 12, color: "#616161", marginTop: 2 }}>{def.help}</div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <b style={stepDot}>2</b>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, color: "#616161", marginBottom: 6 }}>Upload the completed file. Files without the required columns are rejected.</div>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  onFile(e.dataTransfer.files?.[0]);
                }}
                style={{ border: "1px dashed #b3b3b3", borderRadius: 4, padding: 14, textAlign: "center", fontSize: 13, color: "#616161" }}
              >
                {s.fileName ? (
                  <>
                    <div style={{ color: "#242424", wordBreak: "break-all" }}>{s.fileName}</div>
                    {s.rows && <div style={{ marginTop: 2 }}>{n(rowCount)} {rowCount === 1 ? "row" : "rows"} ready to import</div>}
                    <label htmlFor={inputId} style={{ ...linkBtn, display: "inline-block", marginTop: 4 }}>
                      Choose another file
                    </label>
                  </>
                ) : (
                  <>
                    Drag a CSV file here or{" "}
                    <label htmlFor={inputId} style={{ ...linkBtn, display: "inline" }}>
                      browse
                    </label>
                  </>
                )}
                <input
                  id={inputId}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    onFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </div>
              {s.error && (
                <div role="alert" style={errText}>
                  {s.error}
                </div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" onClick={() => setImp(null)} disabled={s.busy} style={btn(false, s.busy)}>
              Cancel
            </button>
            <button type="button" onClick={() => void onImport()} disabled={!s.rows || s.busy} style={btn(true, !s.rows || s.busy)}>
              {s.busy && <Spinner size="extra-tiny" appearance="inverted" />}
              Import
            </button>
          </div>
        </div>
      </div>
    );
  }
};

const stepDot: React.CSSProperties = {
  flex: "0 0 22px",
  height: 22,
  borderRadius: "50%",
  background: "#EBEBF7",
  color: "#5B5FC7",
  fontSize: 12,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

export default DeviceIntegrations;
