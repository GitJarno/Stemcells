// The app's side of the opening (`driver.ts`): what holds the word and where it lands. Once the
// word has gone, or in tests with no page around it, both do nothing.
import { useLayoutEffect } from "react";

import type { OpeningHandle } from "./driver.ts";

const opening = (): OpeningHandle | undefined =>
  (globalThis as { __stemcellsOpening?: OpeningHandle }).__stemcellsOpening;

function holdOpening(name: string, within?: number): () => void {
  return opening()?.hold(name, within) ?? (() => {});
}

/** Whether the word still stands over the app: what shows now comes with the first screen. */
export function openingStands(): boolean {
  return opening() !== undefined;
}

/** A ref: the element is a wordmark the word can land on while it is mounted. */
export function landOpening(element: Element | null): (() => void) | undefined {
  return element === null ? undefined : opening()?.land(element);
}

/**
 * Holds the word while `waiting`, by `name`: the first screen would change in sight once it stops.
 * With `within`, for at most that long from the first frame.
 */
export function useHoldOpening(name: string, waiting: boolean, within?: number): void {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds the opening, a page script outside React, while this part of the first screen waits
  useLayoutEffect(() => (waiting ? holdOpening(name, within) : undefined), [name, waiting, within]);
}
