import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { IncidentAlertApp } from "./alert";
import { EmergencyOverlayApp } from "./emergency";
import App from "./App";

type WindowKind = "main" | "alert" | "emergency";

function resolveWindowKind(): WindowKind {
  const params = new URLSearchParams(window.location.search);
  const queryWindow = params.get("window");

  if (queryWindow === "alert") {
    return "alert";
  }

  if (queryWindow === "emergency") {
    return "emergency";
  }

  try {
    const label = getCurrentWindow().label;
    if (label === "incident-alert") {
      return "alert";
    }
    if (label === "emergency-overlay") {
      return "emergency";
    }
  } catch {
    // Browser-only dev fallback.
  }

  return "main";
}

const windowKind = resolveWindowKind();

const RootComponent =
  windowKind === "alert"
    ? IncidentAlertApp
    : windowKind === "emergency"
      ? EmergencyOverlayApp
      : App;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <RootComponent />
  </React.StrictMode>,
);
