// Apart from `needs/derive.ts`, which reaches the server's startup through `upstream/needs.ts`:
// upstream's ThreadManagementService loads this through our seam (`upstream/askiInstance.ts`), and
// that path would loop back into ThreadLaunchService before the module is defined.
import * as DateTime from "effect/DateTime";

import type { Shell } from "../upstream/needs.ts";
import { currentAskiThreadId } from "./identity.ts";
import { ASKI_INSTANCE_ID } from "./instanceId.ts";

/**
 * Aski's own chat among the Cells: first the server's recorded Aski thread (which stays Aski
 * regardless of which provider or model it currently uses), else the legacy top-level chat on
 * Aski's provider instance (pinned first, else earliest made).
 */
export function askiThreadOf(shells: Iterable<Shell>): string | null {
  const list = Array.isArray(shells) ? shells : [...shells];
  const recorded = currentAskiThreadId();
  if (recorded !== null) {
    const match = list.find(
      (shell) =>
        shell.id === recorded && shell.lineage.parentThreadId === null && shell.deletedAt === null,
    );
    if (match !== undefined) return match.id;
  }
  const rank = (shell: Shell) =>
    [shell.pinnedAt == null ? 1 : 0, DateTime.toEpochMillis(shell.createdAt)] as const;
  let aski: Shell | null = null;
  for (const shell of list) {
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
