import { create } from "zustand";
import {
  DEFAULT_ORGANIZATION_POLICY,
  type OrganizationPolicy,
  type PairingResult,
  type PairingStatus,
} from "../types";

export type AppView = "home" | "pairing";

export type SosReadiness = "loading" | "ready" | "unavailable";

interface AppState {
  pairingStatus: PairingStatus;
  trayStatusLabel: string;
  currentView: AppView;
  socketConnected: boolean;
  organizationPolicy: OrganizationPolicy;
  pairedDevice: PairingResult | null;
  sosReadiness: SosReadiness;
  setPairingStatus: (status: PairingStatus) => void;
  setTrayStatusLabel: (label: string) => void;
  setCurrentView: (view: AppView) => void;
  setSocketConnected: (connected: boolean) => void;
  setOrganizationPolicy: (policy: OrganizationPolicy) => void;
  setPairedDevice: (device: PairingResult | null) => void;
  /** Atomically set paired device + paired status (avoids tray "Not paired" flash). */
  hydratePairedDevice: (device: PairingResult) => void;
  clearPairedSession: () => void;
  setSosReadiness: (readiness: SosReadiness) => void;
}

function trayLabelForStatus(
  pairingStatus: PairingStatus,
  pairedDevice: PairingResult | null,
  socketConnected: boolean,
): string {
  if (pairingStatus === "paired" && pairedDevice) {
    const connection = socketConnected ? "Online" : "Offline";
    return `Paired as ${pairedDevice.userName} · ${connection}`;
  }
  if (pairingStatus === "pairing") {
    return "Pairing...";
  }
  if (pairingStatus === "revoked") {
    return "Revoked";
  }
  return "Not paired";
}

export const useAppStore = create<AppState>((set, get) => ({
  pairingStatus: "unpaired",
  trayStatusLabel: "Not paired",
  currentView: "home",
  socketConnected: false,
  organizationPolicy: DEFAULT_ORGANIZATION_POLICY,
  pairedDevice: null,
  sosReadiness: "loading",
  setPairingStatus: (pairingStatus) =>
    set({
      pairingStatus,
      trayStatusLabel: trayLabelForStatus(
        pairingStatus,
        get().pairedDevice,
        get().socketConnected,
      ),
    }),
  setTrayStatusLabel: (trayStatusLabel) => set({ trayStatusLabel }),
  setCurrentView: (currentView) => set({ currentView }),
  setSocketConnected: (socketConnected) =>
    set({
      socketConnected,
      trayStatusLabel: trayLabelForStatus(
        get().pairingStatus,
        get().pairedDevice,
        socketConnected,
      ),
    }),
  setOrganizationPolicy: (organizationPolicy) => set({ organizationPolicy }),
  setPairedDevice: (pairedDevice) =>
    set({
      pairedDevice,
      sosReadiness: "loading",
      trayStatusLabel: trayLabelForStatus(
        get().pairingStatus,
        pairedDevice,
        get().socketConnected,
      ),
    }),
  hydratePairedDevice: (device) =>
    set({
      pairedDevice: device,
      pairingStatus: "paired",
      sosReadiness: "loading",
      socketConnected: get().socketConnected,
      trayStatusLabel: trayLabelForStatus("paired", device, get().socketConnected),
    }),
  clearPairedSession: () =>
    set({
      pairedDevice: null,
      pairingStatus: "unpaired",
      sosReadiness: "loading",
      socketConnected: false,
      currentView: "pairing",
      trayStatusLabel: "Not paired",
    }),
  setSosReadiness: (sosReadiness) => set({ sosReadiness }),
}));
