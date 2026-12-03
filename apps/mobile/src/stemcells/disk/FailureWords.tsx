import { DISK_FULL } from "../../../../../stemcells/words/disk.ts";
import { useMachineDisk } from "../upstream/machineDisk";
import { diskFailure } from "./kit";

/** A failed turn: its machine and the turn, so its words can say the disk was why. */
export interface Failure {
  /** Stopped by a failure, not a limit: only then can the disk be why. */
  readonly failed: boolean;
  readonly environmentId: string;
  /** The stopped turn, so the line says "was full" once there's room again. */
  readonly runId: string;
}

/**
 * A failed Cell's line on its home card: the disk's words while its machine
 * is full, or was when it stopped; else the error T3 shows (`words`).
 */
export function useFailureWords(failure: Failure, words: string): string {
  const disk = useMachineDisk(failure.failed ? failure.environmentId : null);
  const reason = disk == null ? null : diskFailure(failure.runId, disk.free);
  return reason === "full" ? DISK_FULL.title : reason === "freed" ? DISK_FULL.freedTitle : words;
}
