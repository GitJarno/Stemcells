/**
 * Bounds how long a running command whose completion update was lost can pause ACP's
 * `promptInactivityTimeout`. Approvals, subagents and non-command tools (such as schedules) still
 * pause indefinitely; a running command pauses up to `postSettleCommandHold.timeout`.
 */
import * as Duration from "effect/Duration";

import type { AcpToolCallState } from "../runtimeModel.ts";

export function runningCommandHold(
  tools: Iterable<AcpToolCallState>,
  statusOf: (status: AcpToolCallState["status"]) => string,
  policy:
    | {
        readonly timeout: Duration.Input;
        readonly isCommand: (tool: AcpToolCallState) => boolean;
      }
    | undefined,
) {
  if (!policy) return;
  const ignore = (tool: AcpToolCallState) =>
    statusOf(tool.status) === "running" && policy.isCommand(tool);
  for (const tool of tools) {
    if (ignore(tool)) return { ignore, millis: Duration.toMillis(policy.timeout) };
  }
}
