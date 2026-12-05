// The app's side of the opening (`driver.ts`): what holds the word and where it lands. Once the
// word has gone, or in tests with no page around it, both do nothing.
import { useLayoutEffect } from "react";

import type { OpeningHandle } from "./driver.ts";

const opening = (): OpeningHandle | undefined =>
  (globalThis as { __stemcellsOpening?: OpeningHandle }).__stemcellsOpening;

function holdOpening(): () => void {
  return opening()?.hold() ?? (() => {});
}

/** A ref: the element is a wordmark the word can land on while it is mounted. */
export function landOpening(element: Element | null): (() => void) | undefined {
  return element === null ? undefined : opening()?.land(element);
}

/** Holds the word while `waiting`: the first screen would change in sight once it stops. */
export function useHoldOpening(waiting: boolean): void {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds the opening, a page script outside React, while this part of the first screen waits
  useLayoutEffect(() => (waiting ? holdOpening() : undefined), [waiting]);
}
