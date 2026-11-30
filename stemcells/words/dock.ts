/**
 * What the phone's dock over a chat's composer reads aloud where its words are ours
 * (`apps/mobile/src/stemcells/dock/Dock.tsx`); upstream's pills say thread and agents.
 */
import { CELL } from "./cells.ts";
import { SUBCELL } from "./subcells.ts";

export const DOCK = {
  devicesHint: `Watch and control devices open in this ${CELL.one}`,
  browserHint: `Watch and control browser tabs open in this ${CELL.one}`,
  /** The Subcells pill, with its count read aloud ("2 of 5 Subcells flying"). */
  subcells: (count: string) => `Open ${SUBCELL.many}, ${count}`,
  subcellsHint: `Opens this turn's ${SUBCELL.many}`,
} as const;
