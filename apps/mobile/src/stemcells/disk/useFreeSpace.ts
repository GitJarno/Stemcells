import { CLEANUP_ASK } from "../../../../../stemcells/words/disk.ts";
import { Dialog, useOpenDiskCell } from "../upstream/disk";

/**
 * Free space on a machine: starts a new Cell in its Disk project with the cleanup ask
 * (or a focused finding ask) sent immediately, over what the person is on (or in Settings' place).
 * Null when that machine can't start one now.
 */
export function useFreeSpace(
  environmentId: string,
  how: "push" | "replace" = "push",
): ((ask?: string) => Promise<boolean>) | null {
  const openCell = useOpenDiskCell(environmentId, how);
  if (openCell === null) return null;
  return async (ask: string = CLEANUP_ASK) => {
    const opened = await openCell(ask);
    if (!opened) Dialog.alert("Couldn't start a Cell", "Try again in a moment.");
    return opened;
  };
}
