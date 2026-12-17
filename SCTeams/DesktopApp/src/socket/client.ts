import { invoke } from "@tauri-apps/api/core";
import { io, type Socket } from "socket.io-client";
import { commandRegistry } from "../commands";
import { appConfig } from "../config";
import { logger } from "../logging";
import type { DesktopSosAcceptPayload } from "../registration/sosAssistanceApi";
import type { SosTriggerSource } from "../emergency/types";
import { useAppStore } from "../stores/appStore";
import type { AgentCommand, PairingResult, RegisterDevicePayload } from "../types";
import type { CommandAckPayload } from "../types/socket";
import { syncTrayStatus } from "../tray/status";
import { SOCKET_NAMESPACE } from "../types/socket";

const HEARTBEAT_INTERVAL_MS = 30_000;
/** Server must ack heartbeat within this window or we treat the link as dead. */
const HEARTBEAT_ACK_TIMEOUT_MS = 8_000;
const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 60_000;
/** Wait for socket.io + register_device before SOS emit. */
const SOS_ENSURE_CONNECTED_TIMEOUT_MS = 10_000;
/** Server acks sos_request after saveAssistance (delivery runs after the ack). */
const SOS_REQUEST_ACK_TIMEOUT_MS = 15_000;
const REGISTER_DEVICE_ACK_TIMEOUT_MS = 15_000;

interface RegisterAck {
  success: boolean;
  deviceId?: string;
  error?: string;
}

interface SosRequestPayload {
  userId: string;
  userName: string;
  /** Use `"null"` for all-teams / personal scope (server Tab parity). */
  teamId: string;
  adminlist: Array<{
    user_aadobject_id: string;
    user_name: string;
    email?: string;
    team_id?: string;
    team_name?: string;
    user_id?: string;
    serviceUrl?: string | null;
    user_tenant_id?: string | null;
  }>;
  /** Initiator Teams user row for saveAssistance (from contacts bootstrap). */
  initiator?: {
    user_id: string;
    user_name?: string;
    user_aadobject_id?: string;
    team_id?: string;
  };
  /** Stored as MSTeamsAssistance.trigger_source. */
  source: SosTriggerSource;
  /** Same id on retries of one trigger — server returns the original ack. */
  clientRequestId: string;
}

interface SosRequestAck {
  success: boolean;
  sosRequestId?: string | number;
  sentToNames?: string;
  error?: string;
}

interface IncomingSosPayload {
  requestAssistanceid?: string | number;
  userAadObjId?: string;
  userName?: string;
  teamId?: string;
  messageBody?: string;
  acceptButtonLabel?: string;
  status?: string;
  confirmationMessage?: string | null;
  FIRST_RESPONDER?: string | null;
  FIRST_RESPONDER_RESPONDED_AT?: string | null;
  firstResponder?: {
    name?: string;
    id?: string;
    email?: string;
    chatUrl?: string | null;
    callUrl?: string | null;
  } | null;
  ui?: Record<string, string | undefined> | null;
  comment?: string;
  commentDate?: string;
}

class DesktopSocketClient {
  private socket: Socket | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffMs = MIN_BACKOFF_MS;
  private intentionalDisconnect = false;
  private activeDevice: PairingResult | null = null;
  private machineName = "";
  private connectPromise: Promise<void> | null = null;
  private connectGeneration = 0;

  private clearHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private setConnected(connected: boolean): void {
    if (useAppStore.getState().socketConnected === connected) {
      return;
    }
    useAppStore.getState().setSocketConnected(connected);
    this.updateTrayLabel();
  }

  private updateTrayLabel(): void {
    const { pairingStatus, pairedDevice, socketConnected } = useAppStore.getState();
    if (pairingStatus === "paired" && pairedDevice) {
      const connection = socketConnected ? "Online" : "Offline";
      void syncTrayStatus(`Paired as ${pairedDevice.userName} · ${connection}`);
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalDisconnect || !this.activeDevice) {
      return;
    }

    this.clearReconnectTimer();
    const delay = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);

    void logger.warn("socket", "Scheduling socket reconnect", { delayMs: delay });

    this.reconnectTimer = setTimeout(() => {
      if (!this.activeDevice) {
        return;
      }
      void this.connect(this.activeDevice, this.machineName);
    }, delay);
  }

  private startHeartbeat(deviceId: string): void {
    this.clearHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      void this.sendHeartbeat(deviceId);
    }, HEARTBEAT_INTERVAL_MS);
  }

  /**
   * Keep Online honest: require a live socket + server ack.
   * Half-open or dead links flip Offline and reconnect.
   */
  private async sendHeartbeat(deviceId: string): Promise<void> {
    if (!this.socket?.connected) {
      this.handleHeartbeatFailure("socket not connected");
      return;
    }

    try {
      const ack = await this.socket
        .timeout(HEARTBEAT_ACK_TIMEOUT_MS)
        .emitWithAck("heartbeat", {
          deviceId,
          timestamp: new Date().toISOString(),
        });

      const ok =
        ack == null ||
        typeof ack !== "object" ||
        (ack as { ok?: boolean }).ok !== false;

      if (!ok || !this.socket?.connected) {
        this.handleHeartbeatFailure("heartbeat ack rejected or socket dropped");
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.handleHeartbeatFailure(message);
    }
  }

  private handleHeartbeatFailure(reason: string): void {
    void logger.warn("socket", "Heartbeat failed; forcing offline reconnect", {
      reason,
    });
    this.setConnected(false);
    this.clearHeartbeat();

    if (this.intentionalDisconnect || !this.activeDevice) {
      return;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.scheduleReconnect();
  }

  private async registerDevice(device: PairingResult, machineName: string): Promise<void> {
    if (!this.socket) {
      throw new Error("Socket is not initialized");
    }

    const payload: RegisterDevicePayload = {
      deviceId: device.deviceId,
      machineName,
      agentVersion: appConfig.agentVersion,
    };

    const ack = await this.socket
      .timeout(REGISTER_DEVICE_ACK_TIMEOUT_MS)
      .emitWithAck("register_device", payload);
    const response = ack as RegisterAck;

    if (!response?.success) {
      throw new Error(response?.error || "Device registration failed");
    }

    if (!this.socket.connected) {
      throw new Error("Socket disconnected before register_device completed");
    }

    this.startHeartbeat(device.deviceId);
    this.setConnected(true);
    this.backoffMs = MIN_BACKOFF_MS;

    await logger.info("socket", "Device registered on socket", {
      deviceId: device.deviceId,
      socketId: this.socket.id,
    });
  }

  private attachCommandListener(): void {
    if (!this.socket) {
      return;
    }

    this.socket.on("command", (command: AgentCommand) => {
      void logger.info("socket", "Inbound desktop command received", {
        commandId: command.commandId,
        type: command.type,
        deviceId: command.deviceId,
        incId:
          typeof command.payload?.incId === "string"
            ? command.payload.incId
            : undefined,
      });
      void this.handleIncomingCommand(command);
    });

    this.socket.on(
      "sos_assistance_update",
      (payload: DesktopSosAcceptPayload) => {
        void this.handleSosAssistanceUpdate(payload);
      },
    );

    this.socket.on("incoming_sos", (payload: IncomingSosPayload) => {
      void this.handleIncomingSos(payload);
    });

    this.socket.on("sos_taken", (payload: IncomingSosPayload) => {
      void this.handleSosTaken(payload);
    });

    this.socket.on("sos_comment", (payload: IncomingSosPayload) => {
      void this.handleSosComment(payload);
    });

    this.socket.on(
      "sos_contacts_updated",
      (payload: { teamId?: string; reason?: string } | undefined) => {
        void this.handleSosContactsUpdated(payload);
      },
    );
  }

  private async handleSosContactsUpdated(payload?: {
    teamId?: string;
    reason?: string;
  }): Promise<void> {
    await logger.info("sos", "Received sos_contacts_updated; refreshing cache", {
      teamId: payload?.teamId,
      reason: payload?.reason,
    });
    try {
      const { invalidateSosContactsCache } = await import(
        "../registration/sosAvailability"
      );
      await invalidateSosContactsCache(payload?.reason || "socket");
    } catch (error) {
      await logger.warn("sos", "Failed to refresh SOS contacts after invalidate", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async handleIncomingSos(payload: IncomingSosPayload): Promise<void> {
    const { pairedDevice } = useAppStore.getState();
    const victimId = payload?.userAadObjId?.trim().toLowerCase() || "";
    const selfId = pairedDevice?.userAadObjectId?.trim().toLowerCase() || "";

    if (!payload?.requestAssistanceid) {
      await logger.warn("sos", "Ignoring incoming_sos without request id");
      return;
    }

    const sosId = String(payload.requestAssistanceid);

    // Do not alert / navigate for our own outbound SOS (Dashboard panel owns that UX).
    try {
      const { getVictimSosSession } = await import("../emergency/victimSosStore");
      const session = getVictimSosSession();
      const ownOutbound =
        (victimId && selfId && victimId === selfId) ||
        session.status === "sending" ||
        (session.status === "active" &&
          session.sosRequestId != null &&
          String(session.sosRequestId) === sosId);
      if (ownOutbound) {
        await logger.info("sos", "Ignoring incoming_sos for own outbound SOS", {
          requestAssistanceid: payload.requestAssistanceid,
          userAadObjId: payload.userAadObjId,
          sessionStatus: session.status,
        });
        return;
      }
    } catch {
      if (victimId && selfId && victimId === selfId) {
        return;
      }
    }

    try {
      const { upsertIncomingOfficerSos } = await import(
        "../alert/sosOfficerChatStore"
      );
      upsertIncomingOfficerSos(payload);

      const { playScAlertSound } = await import("../alert/playScAlertSound");
      await playScAlertSound();

      const { isMainAgentOpen } = await import("../windows/isMainAgentOpen");
      if (await isMainAgentOpen()) {
        const { openMainChatTab } = await import("../alert/openMainChatTab");
        await openMainChatTab({
          hideToast: false,
          focus: { kind: "sos", id: sosId },
        });
        await logger.info("sos", "Incoming SOS routed to Chat (agent open)", {
          requestAssistanceid: payload.requestAssistanceid,
          userAadObjId: payload.userAadObjId,
          userName: payload.userName,
        });
        return;
      }

      const { appendAlertSessionItem } = await import(
        "../alert/alertSessionStore"
      );
      const { showAlertSession } = await import("../alert/showIncidentAlert");
      appendAlertSessionItem({
        kind: "sos",
        id: sosId,
        sortAt: new Date().toISOString(),
      });
      await showAlertSession(true);

      const name = payload.userName?.trim();
      const { showOsAlertToast } = await import("../notifications/osToast");
      await showOsAlertToast({
        kind: "sos",
        id: sosId,
        title: "SOS — needs assistance",
        body: name ? `${name} needs assistance.` : "Someone needs assistance.",
      });

      await logger.info("sos", "Incoming SOS appended to alert session", {
        requestAssistanceid: payload.requestAssistanceid,
        userAadObjId: payload.userAadObjId,
        userName: payload.userName,
      });
    } catch (error) {
      await logger.error("sos", "Failed to surface incoming SOS in alert session", {
        error: error instanceof Error ? error.message : String(error),
        requestAssistanceid: payload.requestAssistanceid,
      });
    }
  }

  private async handleSosComment(payload: IncomingSosPayload): Promise<void> {
    const { pairedDevice } = useAppStore.getState();
    const victimId = payload?.userAadObjId?.trim().toLowerCase() || "";
    const selfId = pairedDevice?.userAadObjectId?.trim().toLowerCase() || "";
    const comment = payload?.comment?.trim() || "";

    if (!payload?.requestAssistanceid || !comment) {
      await logger.warn("sos", "Ignoring sos_comment without id or comment");
      return;
    }

    // Victim already sees their own comment in SosChatPanel.
    if (victimId && selfId && victimId === selfId) {
      return;
    }

    try {
      const { appendOfficerSosComment } = await import(
        "../alert/sosOfficerChatStore"
      );
      const sosId = String(payload.requestAssistanceid);
      appendOfficerSosComment(payload);

      const { isMainAgentOpen } = await import("../windows/isMainAgentOpen");
      if (await isMainAgentOpen()) {
        const { openMainChatTab } = await import("../alert/openMainChatTab");
        await openMainChatTab({
          hideToast: false,
          focus: { kind: "sos", id: sosId },
        });
      } else {
        const { appendAlertSessionItem } = await import(
          "../alert/alertSessionStore"
        );
        const { showAlertSession } = await import("../alert/showIncidentAlert");
        appendAlertSessionItem({
          kind: "sos",
          id: sosId,
          sortAt: new Date().toISOString(),
        });
        await showAlertSession(true);
      }

      const name = payload.userName?.trim();
      const { showOsAlertToast } = await import("../notifications/osToast");
      await showOsAlertToast({
        kind: "sos",
        id: sosId,
        title: "SOS — new comment",
        body: name ? `${name} added a comment.` : "Someone added a comment.",
      });

      await logger.info("sos", "SOS comment applied for officer", {
        requestAssistanceid: payload.requestAssistanceid,
        userAadObjId: payload.userAadObjId,
      });
    } catch (error) {
      await logger.error("sos", "Failed to apply sos_comment", {
        error: error instanceof Error ? error.message : String(error),
        requestAssistanceid: payload.requestAssistanceid,
      });
    }
  }

  private async handleSosTaken(payload: IncomingSosPayload): Promise<void> {
    const { pairedDevice } = useAppStore.getState();
    const victimId = payload?.userAadObjId?.trim().toLowerCase() || "";
    const selfId = pairedDevice?.userAadObjectId?.trim().toLowerCase() || "";
    const responderId =
      (payload?.FIRST_RESPONDER || payload?.firstResponder?.id || "")
        .trim()
        .toLowerCase();

    if (!payload?.requestAssistanceid) {
      await logger.warn("sos", "Ignoring sos_taken without request id");
      return;
    }

    // Victim already gets sos_assistance_update; accepter gets their own accept UI.
    if (victimId && selfId && victimId === selfId) {
      return;
    }
    if (responderId && selfId && responderId === selfId) {
      return;
    }

    try {
      const { applyOfficerSosTaken } = await import(
        "../alert/sosOfficerChatStore"
      );
      const { loadAlertSession, appendAlertSessionItem } = await import(
        "../alert/alertSessionStore"
      );
      const { showAlertSession } = await import("../alert/showIncidentAlert");
      const sosId = String(payload.requestAssistanceid);
      applyOfficerSosTaken({
        ...payload,
        status: payload.status || "taken",
      });

      const session = loadAlertSession();
      const inSession = session.items.some(
        (item) => item.kind === "sos" && item.id === sosId,
      );
      // Only reopen/focus if this SOS is already in the open session.
      if (session.open && inSession) {
        appendAlertSessionItem({
          kind: "sos",
          id: sosId,
          sortAt: new Date().toISOString(),
        });
        await showAlertSession(true);
      }

      await logger.info("sos", "SOS taken updated (session if open)", {
        requestAssistanceid: payload.requestAssistanceid,
        FIRST_RESPONDER: payload.FIRST_RESPONDER,
        confirmationMessage: payload.confirmationMessage,
      });
    } catch (error) {
      await logger.error("sos", "Failed to update sos_taken", {
        error: error instanceof Error ? error.message : String(error),
        requestAssistanceid: payload.requestAssistanceid,
      });
    }
  }

  private async handleSosAssistanceUpdate(
    payload: DesktopSosAcceptPayload,
  ): Promise<void> {
    const isClosed =
      typeof payload?.status === "string" &&
      payload.status.trim().toLowerCase() === "closed";

    if (isClosed) {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("show_sos_closed_alert", { payload });
      } catch (error) {
        await logger.error("socket", "Failed to surface SOS closed alert", {
          error: error instanceof Error ? error.message : String(error),
        });
      }

      await logger.info("socket", "SOS closed update received", {
        requestAssistanceid: payload?.requestAssistanceid,
        userAadObjId: payload?.userAadObjId,
        closedByName: payload?.closedByName,
      });
      return;
    }

    try {
      const { emit, emitTo } = await import("@tauri-apps/api/event");
      // Main Chat embeds victim SOS; overlay may still be open for legacy paths.
      await Promise.all([
        emitTo("main", "emergency-overlay:assistance-update", payload).catch(
          () => undefined,
        ),
        emitTo(
          "emergency-overlay",
          "emergency-overlay:assistance-update",
          payload,
        ).catch(() => undefined),
        emit("emergency-overlay:assistance-update", payload),
      ]);
    } catch (error) {
      await logger.warn("socket", "Failed to forward SOS assistance update", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    await logger.info("socket", "SOS assistance update received", {
      requestAssistanceid: payload?.requestAssistanceid,
      userAadObjId: payload?.userAadObjId,
      firstResponder: payload?.firstResponder?.name,
      hasConfirmationMessage: Boolean(payload?.confirmationMessage),
    });
  }

  private async handleIncomingCommand(command: AgentCommand): Promise<void> {
    const { pairedDevice } = useAppStore.getState();

    if (
      !pairedDevice ||
      command.deviceId.toLowerCase() !== pairedDevice.deviceId.toLowerCase()
    ) {
      await logger.warn("socket", "Ignoring command for different device", {
        commandId: command.commandId,
        expectedDeviceId: pairedDevice?.deviceId,
        receivedDeviceId: command.deviceId,
      });
      return;
    }

    try {
      await commandRegistry.dispatch(command);

      if (command.requiresAck && this.socket?.connected) {
        this.socket.emit("command_ack", {
          commandId: command.commandId,
          deviceId: command.deviceId,
          status: "displayed",
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      await logger.error("socket", "Command dispatch failed", {
        commandId: command.commandId,
        type: command.type,
        error: error instanceof Error ? error.message : String(error),
      });

      if (command.requiresAck && this.socket?.connected) {
        this.socket.emit("command_ack", {
          commandId: command.commandId,
          deviceId: command.deviceId,
          status: "failed",
          timestamp: new Date().toISOString(),
        });
      }
    }
  }

  async connect(device: PairingResult, machineName: string): Promise<void> {
    if (this.connectPromise) {
      return this.connectPromise;
    }

    this.connectPromise = this.connectInternal(device, machineName).finally(() => {
      this.connectPromise = null;
    });

    return this.connectPromise;
  }

  private async connectInternal(
    device: PairingResult,
    machineName: string,
  ): Promise<void> {
    const generation = ++this.connectGeneration;
    this.activeDevice = device;
    this.machineName = machineName;
    this.intentionalDisconnect = false;
    this.clearReconnectTimer();
    this.setConnected(false);

    if (this.socket?.connected) {
      try {
        await this.registerDevice(device, machineName);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        if (/not found or revoked/i.test(message)) {
          this.intentionalDisconnect = true;
          this.clearReconnectTimer();
          this.setConnected(false);
          const { clearPairingDueToServerRevoke } = await import(
            "../registration/pairingService"
          );
          await clearPairingDueToServerRevoke(message);
          return;
        }
        this.setConnected(false);
        this.scheduleReconnect();
      }
      return;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }

    const namespaceUrl = `${appConfig.apiBaseUrl.replace(/\/$/, "")}${SOCKET_NAMESPACE}`;

    await logger.info("socket", "Connecting to desktop namespace", {
      url: namespaceUrl,
      path: appConfig.socketPath,
    });

    const socket = io(namespaceUrl, {
      path: appConfig.socketPath,
      transports: ["websocket", "polling"],
      reconnection: false,
      autoConnect: false,
      timeout: 10_000,
    });

    this.socket = socket;
    this.attachCommandListener();

    socket.on("connect", () => {
      if (generation !== this.connectGeneration) {
        return;
      }

      void this.registerDevice(device, machineName).catch(async (error) => {
        this.setConnected(false);
        const message =
          error instanceof Error ? error.message : String(error);
        await logger.error("socket", "register_device failed after connect", {
          error: message,
        });

        if (/not found or revoked/i.test(message)) {
          this.intentionalDisconnect = true;
          this.clearReconnectTimer();
          socket.disconnect();
          const { clearPairingDueToServerRevoke } = await import(
            "../registration/pairingService"
          );
          await clearPairingDueToServerRevoke(message);
          return;
        }

        socket.removeAllListeners();
        socket.disconnect();
        if (this.socket === socket) {
          this.socket = null;
        }
        this.scheduleReconnect();
      });
    });

    socket.on("disconnect", async (reason) => {
      if (generation !== this.connectGeneration) {
        return;
      }

      this.clearHeartbeat();
      this.setConnected(false);
      await logger.warn("socket", "Socket disconnected", { reason });
      if (!this.intentionalDisconnect) {
        this.scheduleReconnect();
      }
    });

    socket.on("connect_error", async (error) => {
      if (generation !== this.connectGeneration) {
        return;
      }

      this.setConnected(false);
      await logger.error("socket", "Socket connect_error", {
        error: error.message,
      });
      socket.removeAllListeners();
      socket.disconnect();
      if (this.socket === socket) {
        this.socket = null;
      }
      if (!this.intentionalDisconnect) {
        this.scheduleReconnect();
      }
    });

    socket.connect();
  }

  disconnect(): void {
    this.connectGeneration += 1;
    this.connectPromise = null;
    this.intentionalDisconnect = true;
    this.activeDevice = null;
    this.machineName = "";
    this.clearHeartbeat();
    this.clearReconnectTimer();
    this.backoffMs = MIN_BACKOFF_MS;

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }

    this.setConnected(false);
  }

  reconnect(): void {
    const { pairedDevice } = useAppStore.getState();
    if (!pairedDevice) {
      return;
    }

    this.backoffMs = MIN_BACKOFF_MS;
    void invokeMetadataAndConnect(pairedDevice);
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  /**
   * Ensure a live socket + completed register_device before SOS.
   * Recovers stale Zustand "Online" (e.g. after HMR) by reconnecting.
   */
  async ensureConnectedForSos(): Promise<void> {
    if (this.socket?.connected && useAppStore.getState().socketConnected) {
      return;
    }

    if (useAppStore.getState().socketConnected && !this.socket?.connected) {
      this.setConnected(false);
      await logger.warn(
        "socket",
        "SOS found stale Online flag; syncing offline and reconnecting",
      );
    }

    const pairedDevice = useAppStore.getState().pairedDevice;
    if (!pairedDevice) {
      this.setConnected(false);
      throw new Error(
        "Not connected. Reconnect from the tray menu and try again.",
      );
    }

    if (!this.socket?.connected && !this.connectPromise) {
      this.backoffMs = MIN_BACKOFF_MS;
      void invokeMetadataAndConnect(pairedDevice).catch(async (error) => {
        await logger.warn("socket", "SOS reconnect attempt failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }

    const deadline = Date.now() + SOS_ENSURE_CONNECTED_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (this.socket?.connected && useAppStore.getState().socketConnected) {
        return;
      }
      if (this.connectPromise) {
        try {
          await this.connectPromise;
        } catch {
          // keep polling until timeout
        }
      }
      if (this.socket?.connected && useAppStore.getState().socketConnected) {
        return;
      }
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 150);
      });
    }

    this.setConnected(false);
    throw new Error(
      "Not connected. Reconnect from the tray menu and try again.",
    );
  }

  async emitCommandAck(payload: CommandAckPayload): Promise<void> {
    if (!this.socket?.connected) {
      await logger.warn("socket", "Cannot emit command_ack while disconnected", {
        commandId: payload.commandId,
        status: payload.status,
      });
      return;
    }

    this.socket.emit("command_ack", payload);
    await logger.info("socket", "command_ack emitted", {
      commandId: payload.commandId,
      status: payload.status,
    });
  }

  async submitSosRequest(payload: SosRequestPayload): Promise<SosRequestAck> {
    await this.ensureConnectedForSos();

    if (!this.socket?.connected) {
      this.setConnected(false);
      throw new Error("Socket is not connected");
    }

    let ack: unknown;
    try {
      ack = await this.socket
        .timeout(SOS_REQUEST_ACK_TIMEOUT_MS)
        .emitWithAck("sos_request", payload);
    } catch (error) {
      await logger.error("sos", "SOS request ack timed out", {
        clientRequestId: payload.clientRequestId,
        error: error instanceof Error ? error.message : String(error),
      });
      throw new Error(
        "No confirmation from the server — your SOS may not have been delivered. Please retry.",
      );
    }
    const response = ack as SosRequestAck;

    if (!response?.success) {
      throw new Error(response?.error || "SOS request failed");
    }

    await logger.info("sos", "SOS request sent", {
      source: payload.source,
      clientRequestId: payload.clientRequestId,
      sosRequestId: response.sosRequestId,
      sentToNames: response.sentToNames,
    });

    return response;
  }
}

async function invokeMetadataAndConnect(device: PairingResult): Promise<void> {
  const metadata = await invoke<{ machineName: string }>("get_device_metadata", {
    agentVersion: appConfig.agentVersion,
  });
  await socketClient.connect(device, metadata.machineName);
}

export const socketClient = new DesktopSocketClient();

export async function connectSocketForPairedDevice(
  device: PairingResult,
): Promise<void> {
  await invokeMetadataAndConnect(device);
}

export function disconnectSocket(): void {
  socketClient.disconnect();
}

export function reconnectSocket(): void {
  socketClient.reconnect();
}
