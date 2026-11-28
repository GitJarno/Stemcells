import { CLEANUP_ASK } from "../../../../../stemcells/words/disk.ts";
import { Dialog, useOpenDiskCell } from "../upstream/disk";

/**
 * Free space on a machine: a new Cell in its Disk project, the cleanup ask
 * waiting unsent, over what the person is on (or in Settings' place). Null
 * when that machine can't start one now. It answers whether the Cell opened,
 * having said so itself when it didn't.
 */
export function useFreeSpace(
  environmentId: string,
  how: "push" | "replace" = "push",
): (() => Promise<boolean>) | null {
  const openCell = useOpenDiskCell(environmentId, how);
  if (openCell === null) return null;
  return async () => {
    const opened = await openCell(CLEANUP_ASK);
    if (!opened) Dialog.alert("Couldn't start a Cell", "Try again in a moment.");
    return opened;
  };
}
