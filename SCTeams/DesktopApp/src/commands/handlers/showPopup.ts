import { invoke } from "@tauri-apps/api/core";
import { logger } from "../../logging";
import {
  notifyActiveIncidentsChanged,
  openMainChatTab,
  showAlertSession,
} from "../../alert";
import { appendAlertSessionItem } from "../../alert/alertSessionStore";
import { upsertActiveIncidentFromPayload } from "../../alert/incidentTimelineStore";
import { playScAlertSound } from "../../alert/playScAlertSound";
import { useAppStore } from "../../stores/appStore";
import { isMainAgentOpen } from "../../windows/isMainAgentOpen";
import type { AgentCommand } from "../../types";
import type {
  IncidentNotificationPayload,
  NotificationLevel,
} from "../../types/notification";
import type { CommandHandler } from "../types";

type AgentPrefs = {
  soundEnabled: boolean;
  alertPosition: "center" | "bottom_right" | "top_right";
  alertSound?: string;
};

function isNotificationLevel(value: unknown): value is NotificationLevel {
  return (
    value === "information" ||
    value === "reminder" ||
    value === "warning" ||
    value === "critical"
  );
}

async function shouldPlayScAlertSound(): Promise<boolean> {
  try {
    const prefs = await invoke<AgentPrefs>("get_agent_prefs");
    return prefs.soundEnabled !== false;
  } catch {
    return true;
  }
}

export const showPopupHandler: CommandHandler<IncidentNotificationPayload> = {
  type: "showPopup",
  validate(
    command,
  ): command is AgentCommand & { payload: IncidentNotificationPayload } {
    const payload = command.payload;
    return (
      typeof payload.incId === "string" &&
      typeof payload.incTitle === "string" &&
      isNotificationLevel(payload.level)
    );
  },
  async execute(command) {
    const { pairedDevice } = useAppStore.getState();
    const enrichedPayload = {
      ...command.payload,
      deviceId: pairedDevice?.deviceId ?? command.deviceId,
      userAadObjectId: pairedDevice?.userAadObjectId,
      userName: pairedDevice?.userName,
      teamId: command.payload.teamId || pairedDevice?.teamId,
    };

    await upsertActiveIncidentFromPayload({
      ...enrichedPayload,
      commandId: command.commandId,
    });
    await notifyActiveIncidentsChanged();

    if (await shouldPlayScAlertSound()) {
      await playScAlertSound();
    }

    const agentOpen = await isMainAgentOpen();
    if (agentOpen) {
      await openMainChatTab({
        hideToast: false,
        focus: { kind: "incident", id: command.payload.incId },
      });
      await logger.info("command", "showPopup routed to Chat (agent open)", {
        commandId: command.commandId,
        incId: command.payload.incId,
        level: command.payload.level,
      });
      return;
    }

    appendAlertSessionItem({
      kind: "incident",
      id: command.payload.incId,
      sortAt: new Date().toISOString(),
    });
    await showAlertSession();

    const body =
      command.payload.messageBody?.trim() ||
      command.payload.creator?.name?.trim() ||
      command.payload.incGuidance?.trim() ||
      undefined;
    const { showOsAlertToast } = await import("../../notifications/osToast");
    await showOsAlertToast({
      kind: "incident",
      id: command.payload.incId,
      title: command.payload.incTitle?.trim() || "Safety Check",
      body,
    });

    await logger.info("command", "showPopup alert session opened", {
      commandId: command.commandId,
      incId: command.payload.incId,
      level: command.payload.level,
    });
  },
};
