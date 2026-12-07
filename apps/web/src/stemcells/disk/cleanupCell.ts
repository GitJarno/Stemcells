import { toastManager, type useOpenDiskCell } from "../upstream/disk";
import { CLEANUP_ASK } from "../../../../../stemcells/words/disk.ts";

/** Starts the cleanup Cell with its ask (or a focused finding ask), or says it couldn't. */
export async function openCleanupCell(
  openCell: NonNullable<ReturnType<typeof useOpenDiskCell>>,
  ask: string = CLEANUP_ASK,
): Promise<void> {
  if (await openCell(ask)) return;
  toastManager.add({
    type: "error",
    title: "Couldn't start a Cell",
    description: "Try Free space again in a moment.",
  });
}
