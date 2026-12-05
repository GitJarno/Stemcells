import { useLayoutEffect } from "react";

import { opening } from "./state";

/** Holds the opening's word at the middle while `waiting`: the first screen isn't complete. */
export function useHoldOpening(waiting: boolean): void {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds the opening, outside React, in the commit that still waits, so it never flies over a frame that will change
  useLayoutEffect(() => (waiting ? opening.hold() : undefined), [waiting]);
}
