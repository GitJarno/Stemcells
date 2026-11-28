import { keptDisks } from "../disk/kept";
import { diskPressure } from "../disk/kit";
import { useWarnBelowOf } from "../disk/warn";
import { useMachineSnapshots } from "../upstream/battery";
import { useMachines } from "../upstream/disk";
import { worstPressure } from "./rows";

/** Kept for the app's run, as the home's notice keeps its own: the header mounts again with each tab. */
const kept = keptDisks();

/**
 * Whether a connected machine's disk runs low, as the home's notice reads each
 * (`disk/DiskPlate.tsx`): under its warn level, and urgent under half of it. From the host
 * resources the batteries already read, so the face asks no machine anything more. Among the
 * machines `picked`, when the home is narrowed to some.
 */
export function useLowDrive(picked: ReadonlyArray<string>): "soon" | "now" | null {
  const connected = useMachines()
    .filter((machine) => machine.connection === "connected")
    .map((machine) => String(machine.environmentId))
    .filter((id) => picked.length === 0 || picked.includes(id));
  const snapshots = useMachineSnapshots(connected);
  const warnBelowOf = useWarnBelowOf();
  return worstPressure(
    snapshots.flatMap(({ environmentId, snapshot }) => {
      const disk = kept(
        environmentId,
        snapshot === undefined
          ? undefined
          : snapshot?.diskFreeBytes === undefined || snapshot.diskTotalBytes === undefined
            ? null
            : {
                free: snapshot.diskFreeBytes,
                total: snapshot.diskTotalBytes,
                ...(snapshot.diskWarnBelowBytes === undefined
                  ? {}
                  : { warnBelow: snapshot.diskWarnBelowBytes }),
              },
      );
      return disk == null
        ? []
        : [diskPressure(disk.free, warnBelowOf(environmentId, disk.warnBelow))];
    }),
  );
}
