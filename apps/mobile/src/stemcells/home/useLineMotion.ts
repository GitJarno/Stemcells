// The home's stages under the lists' one motion (`listMotion.ts`, `hops.ts`): as each reading of
// the line comes in, a row new to a stage enters, a Cell on its way learns where it goes, and a
// stage's count holds a Cell until it lands.

import { useEffectEvent, useLayoutEffect, useRef } from "react";

import type { LineStage, ListReading } from "../line/kit";
import { cellKey } from "../line/line";
import { arrive, type HopStage, hopsNow, inbound, resolveHops, useHops } from "./hops";
import { enteredRows } from "./listMotion";

type Cell = { readonly environmentId: string; readonly id: string; readonly projectId: string };

const STAGES = ["needs", "awake", "asleep"] as const satisfies ReadonlyArray<LineStage>;

export function useLineMotion<C extends Cell>(
  line: Readonly<Record<LineStage, ReadonlyArray<C>>>,
  cells: ReadonlyArray<C>,
  inView: (cell: C) => boolean,
  counts: Readonly<Record<LineStage, number>>,
  /** The machines have sent their Cells: until then no reading is the first. */
  ready: boolean,
  /** What the picks let through: another is the list read again, not rows entering. */
  picks: string,
): Readonly<Record<LineStage, number>> {
  const hops = useHops();
  const before = useRef<Record<LineStage, ListReading> | null>(null);
  const isInView = useEffectEvent((cell: C) => inView(cell));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hand each reading of the line to the hops' store before it paints: the rows that entered a stage, and where the Cells on their way went.
  useLayoutEffect(() => {
    if (!ready) {
      before.current = null;
      return;
    }
    const keysIn = (stage: LineStage) => {
      const set = new Set<string>();
      for (const cell of line[stage]) {
        if (isInView(cell)) set.add(cellKey(cell));
      }
      return set;
    };
    // A machine whose first Cells just came in reads the list again too.
    const machineSet = new Set<string>();
    for (const cell of cells) machineSet.add(cell.environmentId);
    const machines = [...machineSet].sort().join(" ");
    const view = `${picks}|${machines}`;
    const now = {
      needs: { view, keys: keysIn("needs") },
      awake: { view, keys: keysIn("awake") },
      asleep: { view, keys: keysIn("asleep") },
    };
    for (const stage of STAGES)
      arrive(enteredRows(before.current?.[stage] ?? null, view, [...now[stage].keys]), stage);
    before.current = now;
    if (hopsNow().length > 0) {
      const stageSets: Readonly<Record<LineStage, ReadonlySet<string>>> = {
        needs: new Set(line.needs.map(cellKey)),
        awake: new Set(line.awake.map(cellKey)),
        asleep: new Set(line.asleep.map(cellKey)),
      };
      const allKeys = new Set(cells.map(cellKey));
      resolveHops(
        (key, stage) => stageSets[stage].has(key),
        (key) => allKeys.has(key),
      );
    }
  }, [line, cells, ready, picks]);
  const held = (stage: HopStage) => {
    if (hops.length === 0) return counts[stage];
    const visible = new Set<string>();
    for (const cell of line[stage]) {
      if (inView(cell)) visible.add(cellKey(cell));
    }
    return counts[stage] - inbound(hops, stage, (key) => visible.has(key));
  };
  // No Cell hops into Input: an ask arrives there, and leaves as it's answered.
  return { needs: counts.needs, awake: held("awake"), asleep: held("asleep") };
}
