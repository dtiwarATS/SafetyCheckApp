export const PROTOCOL_VERSION = 1;

export type CommandType =
  | "showToast"
  | "showPopup"
  | "showModal"
  | "showEmergencyOverlay"
  | "playSound"
  | "openUrl"
  | "showMessage"
  | "restartConnection"
  | "checkForUpdates";

export type CommandPriority = "low" | "normal" | "high" | "critical";

export interface AgentCommand {
  protocolVersion: number;
  commandId: string;
  organizationId: string;
  deviceId: string;
  type: CommandType;
  priority: CommandPriority;
  requiresAck: boolean;
  expiresAt: string;
  payload: Record<string, unknown>;
  timestamp: string;
}

export function isCommandExpired(command: AgentCommand, now = new Date()): boolean {
  return new Date(command.expiresAt).getTime() < now.getTime();
}

export function isSupportedProtocol(command: AgentCommand): boolean {
  return command.protocolVersion === PROTOCOL_VERSION;
}
