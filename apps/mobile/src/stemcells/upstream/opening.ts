// How a chat starts loading before its screen opens: T3 starts at the press, on its way to the chat.
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { startOpeningEnvironmentThread as upstreamStartOpening } from "../../state/threads";

export function startOpeningEnvironmentThread(environmentId: string, threadId: string): void {
  upstreamStartOpening(environmentId as EnvironmentId, threadId as ThreadId);
}
