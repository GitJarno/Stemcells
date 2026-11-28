import { useSyncExternalStore } from "react";

import { diskPressure, type DiskPressure } from "../disk/pressure";
import { useDeadlinePassed, useMachineSnapshots } from "../upstream/battery";
import { useDiskMachines, useNowMinuteMs } from "../upstream/disk";
import { AWAY_AFTER_MS, isAway, keptCharges, leadBattery, type MachineBattery } from "./marks";

const kept = keptCharges();

let frontSince = Date.now();
const listeners = new Set<() => void>();
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    frontSince = Date.now();
    for (const listener of listeners) listener();
  });
}
const onFront = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const WORSE: Readonly<Record<DiskPressure, number>> = { calm: 0, soon: 1, now: 2 };

/**
 * What the Machines face shows: every machine's battery as last heard, the one the face leads
 * with, and the lowest any connected machine's home drive stands against its own warn level.
 */
export function useMachinesGlance(): {
  readonly batteries: ReadonlyArray<MachineBattery>;
  readonly lead: MachineBattery | null;
  readonly drive: DiskPressure;
} {
  const machines = useDiskMachines();
  const snapshots = useMachineSnapshots(
    machines.filter((machine) => machine.connected).map((machine) => machine.environmentId),
  );
  const since = useSyncExternalStore(onFront, () => frontSince);
  const settled = useDeadlinePassed(since + AWAY_AFTER_MS);
  const now = useNowMinuteMs();
  const batteries = machines.flatMap((machine) => {
    const heard = kept(
      machine.environmentId,
      snapshots.find((each) => each.environmentId === machine.environmentId)?.snapshot,
      now,
    );
    if (heard === null) return [];
    const away = isAway(machine.connected, settled, heard.heardAt, now);
    return [{ ...heard, environmentId: machine.environmentId, label: machine.label, away }];
  });
  let drive: DiskPressure = "calm";
  for (const { snapshot } of snapshots) {
    if (snapshot?.diskFreeBytes === undefined) continue;
    const pressure = diskPressure(snapshot.diskFreeBytes, snapshot.diskWarnBelowBytes);
    if (WORSE[pressure] > WORSE[drive]) drive = pressure;
  }
  return { batteries, lead: leadBattery(batteries), drive };
}
