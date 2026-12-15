import { logger } from "../logging/logger";
import {
  isCommandExpired,
  isSupportedProtocol,
  PROTOCOL_VERSION,
  type AgentCommand,
  type CommandType,
} from "../types";
import { CommandDispatchError, type CommandHandler } from "./types";

export class CommandRegistry {
  private readonly handlers = new Map<CommandType, CommandHandler>();
  private readonly executedCommandIds = new Set<string>();

  register(handler: CommandHandler): void {
    if (this.handlers.has(handler.type)) {
      throw new Error(`Handler already registered for command type: ${handler.type}`);
    }
    this.handlers.set(handler.type, handler);
    logger.info("command", "Registered command handler", { type: handler.type });
  }

  unregister(type: CommandType): void {
    this.handlers.delete(type);
  }

  hasHandler(type: CommandType): boolean {
    return this.handlers.has(type);
  }

  getHandlerCount(): number {
    return this.handlers.size;
  }

  clearExecuted(): void {
    this.executedCommandIds.clear();
  }

  wasExecuted(commandId: string): boolean {
    return this.executedCommandIds.has(commandId);
  }

  async dispatch(command: AgentCommand): Promise<void> {
    if (!isSupportedProtocol(command)) {
      throw new CommandDispatchError(
        `Unsupported protocol version ${command.protocolVersion}; expected ${PROTOCOL_VERSION}`,
        command.commandId,
      );
    }

    if (isCommandExpired(command)) {
      logger.warn("command", "Ignoring expired command", {
        commandId: command.commandId,
        expiresAt: command.expiresAt,
      });
      return;
    }

    if (this.executedCommandIds.has(command.commandId)) {
      logger.warn("command", "Ignoring duplicate command", {
        commandId: command.commandId,
      });
      return;
    }

    const handler = this.handlers.get(command.type);
    if (!handler) {
      throw new CommandDispatchError(
        `No handler registered for command type: ${command.type}`,
        command.commandId,
      );
    }

    const commandId = command.commandId;
    const commandType = command.type;

    if (!handler.validate(command)) {
      throw new CommandDispatchError(
        `Command payload failed validation for type: ${commandType}`,
        commandId,
      );
    }

    const validatedCommand = command as AgentCommand & { payload: unknown };

    try {
      await handler.execute(validatedCommand);
      this.executedCommandIds.add(validatedCommand.commandId);
      logger.info("command", "Command executed", {
        commandId: validatedCommand.commandId,
        type: validatedCommand.type,
      });
    } catch (error) {
      logger.error("command", "Command execution failed", {
        commandId: validatedCommand.commandId,
        type: validatedCommand.type,
        error: error instanceof Error ? error.message : String(error),
      });

      if (handler.rollback) {
        try {
          await handler.rollback(validatedCommand);
          logger.info("command", "Command rollback completed", {
            commandId: validatedCommand.commandId,
            type: validatedCommand.type,
          });
        } catch (rollbackError) {
          logger.error("command", "Command rollback failed", {
            commandId: validatedCommand.commandId,
            type: validatedCommand.type,
            error:
              rollbackError instanceof Error
                ? rollbackError.message
                : String(rollbackError),
          });
        }
      }

      throw new CommandDispatchError(
        `Failed to execute command ${validatedCommand.commandId}`,
        validatedCommand.commandId,
        error,
      );
    }
  }
}

export const commandRegistry = new CommandRegistry();
