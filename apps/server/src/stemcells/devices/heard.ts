// What the send path heard, handed to the Devices service. `ws.ts` builds its handlers before
// any service of ours is in reach, so the two meet here: the seam hands a message over, and the
// service, once it listens, takes what was handed before and everything after.

import type { HeardDevice } from "../../../../../stemcells/devices/devices.ts";

export interface HeardMessage extends HeardDevice {
  readonly messageId: string;
  readonly threadId: string;
  /** ISO time the server took it. */
  readonly at: string;
}

/** Messages heard before the service listens: a few at a start, never many. */
const EARLY_AT_MOST = 1_000;
const early: HeardMessage[] = [];
let listener: ((message: HeardMessage) => void) | null = null;

export function hear(message: HeardMessage): void {
  if (listener) listener(message);
  else if (early.length < EARLY_AT_MOST) early.push(message);
}

/** Hands `take` every message heard, those from before first; the returned function stops it. */
export function listen(take: (message: HeardMessage) => void): () => void {
  listener = take;
  for (const message of early.splice(0)) take(message);
  return () => {
    if (listener === take) listener = null;
  };
}
