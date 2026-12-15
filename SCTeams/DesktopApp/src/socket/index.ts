export { socketClient, connectSocketForPairedDevice, disconnectSocket, reconnectSocket } from "./client";
export {
  startConnectionWatchdog,
  stopConnectionWatchdog,
  OFFLINE_ALERT_AFTER_MS,
} from "./connectionWatchdog";
export * from "./events";
