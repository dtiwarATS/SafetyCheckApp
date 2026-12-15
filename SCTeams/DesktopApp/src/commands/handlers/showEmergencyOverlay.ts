import { logger } from "../../logging";
import { showEmergencyOverlay } from "../../emergency";
import type { AgentCommand } from "../../types";
import type {
  IncidentNotificationPayload,
  NotificationLevel,
} from "../../types/notification";
import type { CommandHandler } from "../types";

function isNotificationLevel(value: unknown): value is NotificationLevel {
  return (
    value === "information" ||
    value === "reminder" ||
    value === "warning" ||
    value === "critical"
  );
}

export const showEmergencyOverlayHandler: CommandHandler<IncidentNotificationPayload> =
  {
    type: "showEmergencyOverlay",
    validate(
      command,
    ): command is AgentCommand & { payload: IncidentNotificationPayload } {
      const payload = command.payload;
      return (
        typeof payload.incTitle === "string" &&
        isNotificationLevel(payload.level)
      );
    },
    async execute(command) {
      await showEmergencyOverlay({
        mode: "command",
        incId: command.payload.incId,
        incTitle: command.payload.incTitle,
        incGuidance: command.payload.incGuidance,
        level: command.payload.level,
        commandId: command.commandId,
      });

      await logger.info("command", "Emergency overlay opened", {
        commandId: command.commandId,
        incId: command.payload.incId,
        level: command.payload.level,
      });
    },
  };
