export type DeviceStatus = "online" | "offline" | "sleeping";

export type PairingStatus = "unpaired" | "pairing" | "paired" | "revoked";

export interface DeviceMetadata {
  machineName: string;
  osVersion: string;
  agentVersion: string;
  currentUser: string;
  deviceFingerprint: string;
}

export interface DeviceRecord {
  deviceId: string;
  userAadObjectId: string;
  tenantId: string;
  /** Legacy; pairing and SOS are user-scoped via userAadObjectId. */
  teamId: string;
  machineName: string;
  osVersion: string;
  agentVersion: string;
  currentUser: string;
  status: DeviceStatus;
  pairedAt: string;
  lastSeenAt: string;
  revokedAt?: string;
  restartRequired: boolean;
  updateAvailable: boolean;
}

export interface PairingRequest {
  code: string;
  deviceMetadata: DeviceMetadata;
}

export interface StoredPairingState {
  deviceId: string;
  userAadObjectId: string;
  userName: string;
  email: string;
  tenantId: string;
  /**
   * Legacy field from pairing SELECT TOP 1 — not used for SOS readiness or
   * notification eligibility. Pairing is user-scoped (`userAadObjectId`).
   */
  teamId: string;
  pairedAt: string;
}

export interface PairingResult {
  success: boolean;
  deviceId: string;
  userAadObjectId: string;
  userName: string;
  email: string;
  tenantId: string;
  /**
   * Legacy / display only. SOS uses all-teams resolution by user.
   */
  teamId: string;
  message?: string;
}

export interface AppHealthStatus {
  pairingStatus: PairingStatus;
  socketConnected: boolean;
  lastHeartbeatAt?: string;
  agentVersion: string;
  restartRequired: boolean;
  updateAvailable: boolean;
}
