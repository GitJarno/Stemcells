// How tall a Cell stands in what it wears: its feet are always on its box's last row, its top
// is its head's or its hat's. What centres a Cell beside words centres this, not its box,
// which keeps room over every head for the tallest hat.

import { MARGIN, sceneFor, wornLook } from "./kit";

const tops = new Map<string, number>();

/** The first row of its box a Cell standing in `look` draws, in miniature cells: 6 bare-headed, 0 under the tallest hat. */
export function drawnTop(look: readonly string[] | undefined): number {
  const key = (look ?? []).join("+");
  let top = tops.get(key);
  if (top === undefined) {
    const rows = sceneFor(wornLook(look ?? []), "awake", undefined, 0).mini[0]?.drawn.rows ?? [];
    top = Math.max(0, rows.findIndex((row) => /[^.]/.test(row)) - MARGIN.y);
    tops.set(key, top);
  }
  return top;
}
