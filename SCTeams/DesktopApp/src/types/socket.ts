import type { AgentCommand } from "./command";
import type { DeliveryStatus } from "./notification";
import type { DeviceMetadata } from "./device";

export interface RegisterDevicePayload {
  deviceId: string;
  machineName: string;
  agentVersion: string;
  metadata?: Partial<DeviceMetadata>;
}

export interface HeartbeatPayload {
  deviceId: string;
  timestamp: string;
}

export interface CommandAckPayload {
  commandId: string;
  deviceId: string;
  status: DeliveryStatus;
  timestamp: string;
  error?: string;
}

export interface PresenceUpdatePayload {
  deviceId: string;
  status: "online" | "offline" | "sleeping";
  timestamp: string;
}

export interface SocketEventMap {
  register_device: RegisterDevicePayload;
  heartbeat: HeartbeatPayload;
  command: AgentCommand;
  command_ack: CommandAckPayload;
  presence_update: PresenceUpdatePayload;
}

export type SocketClientEvent = keyof Pick<
  SocketEventMap,
  "register_device" | "heartbeat" | "command_ack"
>;

export type SocketServerEvent = keyof Pick<
  SocketEventMap,
  "command" | "presence_update"
>;

export const SOCKET_NAMESPACE = "/desktop";
