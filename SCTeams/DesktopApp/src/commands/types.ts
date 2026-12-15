import type { AgentCommand, CommandType } from "../types";

export interface CommandHandler<TPayload = unknown> {
  type: CommandType;
  validate(command: AgentCommand): command is AgentCommand & { payload: TPayload };
  execute(command: AgentCommand & { payload: TPayload }): Promise<void>;
  rollback?(command: AgentCommand): Promise<void>;
}

export class CommandDispatchError extends Error {
  constructor(
    message: string,
    readonly commandId?: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CommandDispatchError";
  }
}
