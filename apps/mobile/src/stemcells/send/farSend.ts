// A message sent from far up its chat (`stemcells/docs/motion.md`, The send): the feed dips out,
// is put at its end unseen, and comes back as the message's row is drawn. The list says when
// (`upstream/substitutes/legendapp-list-keyboard.tsx`); the flight layer dims the feed
// (`FarSendVeil.ts`), so the list loads no Reanimated and stands in no other view.
import { useEffect, useEffectEvent, useState } from "react";

/**
 * The feed's dip (ms): out as the keyboard starts down, back as the words land, or after `wait`.
 * It is put `run` (px) before its end, and scrolls that last stretch.
 */
export const FAR_SEND = { out: 90, back: 180, wait: 400, run: 160 } as const;

/** Further from its end than its own height, a feed shares no row with where a send leaves it. */
export const isFar = (fromEnd: number, viewport: number): boolean =>
  viewport > 0 && fromEnd > viewport;

const dipped = new Set<string>();
const listeners = new Set<() => void>();

function dip(threadKey: unknown, on: boolean): void {
  if (typeof threadKey !== "string" || dipped.has(threadKey) === on) return;
  if (on) dipped.add(threadKey);
  else dipped.delete(threadKey);
  listeners.forEach((listener) => listener());
}

/** Whether the chat's feed is dipped out of sight now. */
export const isDipped = (threadKey: unknown): boolean =>
  typeof threadKey === "string" && dipped.has(threadKey);

export function subscribeDips(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Dips the chat's feed as a send starts far from its end: `place` puts it there once it is out
 * of sight, and it comes back when `drawn` says the sent message's row is, or after a wait for a
 * send that adds none.
 */
export function useFarSend(input: {
  readonly threadKey: unknown;
  readonly sending: boolean;
  readonly far: () => boolean;
  readonly place: () => void;
  readonly drawn: boolean;
}): void {
  const { threadKey, sending, drawn } = input;
  const [placed, setPlaced] = useState(false);
  const far = useEffectEvent(input.far);
  const place = useEffectEvent(input.place);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A send starts outside this list (`launch.ts`), and where the feed stands then is the list's to say.
  useEffect(() => {
    if (!sending || isDipped(threadKey) || !far()) return;
    dip(threadKey, true);
    let out = false;
    const timer = setTimeout(() => {
      out = true;
      place();
      setPlaced(true);
    }, FAR_SEND.out);
    return () => {
      clearTimeout(timer);
      // A send refused or let go before the feed was out of sight: it never was put anywhere.
      if (!out) dip(threadKey, false);
    };
  }, [sending, threadKey]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Brings the feed back once the list has drawn the message's row, which only the list knows.
  useEffect(() => {
    if (!placed) return;
    const back = () => {
      setPlaced(false);
      dip(threadKey, false);
    };
    if (drawn) return back();
    const timer = setTimeout(back, FAR_SEND.wait);
    return () => clearTimeout(timer);
  }, [placed, drawn, threadKey]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A chat left mid-dip is in sight when it is opened again.
  useEffect(() => () => dip(threadKey, false), [threadKey]);
}
