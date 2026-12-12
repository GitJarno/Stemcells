/**
 * Bounds how long a running command whose completion update was lost can pause ACP's
 * `promptInactivityTimeout`. Approvals, subagents and non-command tools (such as schedules) still
 * pause indefinitely; a running command pauses up to `postSettleCommandHold.timeout`.
 */
import * as Duration from "effect/Duration";

import type { AcpToolCallState } from "../runtimeModel.ts";

export type PromptInactivityPause = "paused" | "command-only" | "open";

export interface CommandHoldPolicy {
  readonly timeout: Duration.Input;
  readonly isCommand: (toolCall: AcpToolCallState) => boolean;
}

export function acpToolInactivityPause(
  tools: Iterable<AcpToolCallState>,
  statusOf: (status: AcpToolCallState["status"]) => string,
  commandHold: CommandHoldPolicy | undefined,
  ignoreTool?: (tool: AcpToolCallState) => boolean,
): PromptInactivityPause {
  let runningCommand = false;
  for (const tool of tools) {
    if (ignoreTool?.(tool)) continue;
    const status = statusOf(tool.status);
    if (status !== "pending" && status !== "running" && status !== "waiting") continue;
    if (status === "running" && commandHold?.isCommand(tool) === true) {
      runningCommand = true;
      continue;
    }
    return "paused";
  }
  return runningCommand ? "command-only" : "open";
}

export function acpEffectiveInactivityTimeout(
  pause: Exclude<PromptInactivityPause, "paused">,
  timeoutMillis: number,
  commandHold: CommandHoldPolicy | undefined,
): number {
  if (pause !== "command-only" || commandHold === undefined) return timeoutMillis;
  return Math.max(timeoutMillis, Duration.toMillis(commandHold.timeout));
}
