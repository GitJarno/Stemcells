/**
 * What a planned row adds to a Cell's line in Awake: the Cell condensing in its box through the
 * spawn's glyphs. The rest of the row is the list's own from the moment it lands.
 */
import { type RefObject, useLayoutEffect } from "react";

import { reducedMotion } from "../tokens/motion";
import { glyphsIn } from "../words/spawn/play";
import type { Arrival } from "./arrivals";

/**
 * Plays a planned row's arrival in `line` once, as it first shows: its Cell's glyphs in the Cell's
 * box, counted in beats from when it landed. A row seen later, or under Reduce Motion, just stands.
 */
export function useArrivalPlays(line: RefObject<HTMLElement | null>, arrival: Arrival | null) {
  const at = arrival?.forms ? arrival.at : undefined;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Start the Cell's one-shot forming on its DOM as the row mounts, before paint.
  useLayoutEffect(() => {
    const element = line.current;
    if (element === null || at === undefined || reducedMotion()) return;
    const box = element.querySelector<HTMLElement>("[data-cells-row-cell]");
    if (box) void glyphsIn(box, at);
  }, [line, at]);
}
