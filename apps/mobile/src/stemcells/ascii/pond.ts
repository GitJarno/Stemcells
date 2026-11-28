// A sent message's moment in the new chat's scene (`AsciiScene.tsx`): the draft waits on it after
// the message is safely queued and before it turns into the Cell's chat, so the words are seen to
// go in (into the pond, or up from the fire). With no scene in sight (the keyboard over it, Reduce
// Motion, a phone too short) it waits on nothing.

import { TAKEN } from "../../../../web/src/stemcells/ascii/protocol.ts";

type Take = (words: string) => Promise<void>;

let take: Take | null = null;

/** The scene in sight says how it takes words; null when it goes out of sight. */
export function pondTakesWith(next: Take | null): void {
  take = next;
}

/** Plays a send in the scene, if one is in sight, and resolves when the screen may move on. */
export function pondTakes(words: string): Promise<void> {
  if (!take || words.trim().length === 0) return Promise.resolve();
  // A page that never answers must not hold the send.
  return Promise.race([
    take(words),
    new Promise<void>((resolve) => setTimeout(resolve, TAKEN * 1000 + 500)),
  ]);
}
