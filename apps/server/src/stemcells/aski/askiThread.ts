// Apart from `needs/derive.ts`, which reaches the server's startup through `upstream/needs.ts`:
// upstream's ThreadManagementService loads this through our seam (`upstream/askiInstance.ts`), and
// that path would loop back into ThreadLaunchService before the module is defined.
import * as DateTime from "effect/DateTime";

import type { Shell } from "../upstream/needs.ts";
import { ASKI_INSTANCE_ID } from "./instanceId.ts";

/**
 * Aski's own chat among the Cells, whose asks show inline there: the
 * top-level chat on Aski's instance, the pinned one first, else the first
 * made, as the web's `askiChatAmong` picks it. Another chat on Aski's
 * instance (a new chat opened from Aski's page) is a Cell like any.
 */
export function askiThreadOf(shells: Iterable<Shell>): string | null {
  const rank = (shell: Shell) =>
    [shell.pinnedAt == null ? 1 : 0, DateTime.toEpochMillis(shell.createdAt)] as const;
  let aski: Shell | null = null;
  for (const shell of shells) {
    if (shell.providerInstanceId !== ASKI_INSTANCE_ID) continue;
    if (shell.lineage.parentThreadId !== null || shell.deletedAt !== null) continue;
    if (aski === null) {
      aski = shell;
      continue;
    }
    const [pinned, made] = rank(shell);
    const [askiPinned, askiMade] = rank(aski);
    if (pinned < askiPinned || (pinned === askiPinned && made < askiMade)) aski = shell;
  }
  return aski?.id ?? null;
}
