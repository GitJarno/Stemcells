// Whether the person is reading a chat back through its history: their finger has carried the feed
// toward older turns. Where iOS won't slide the bar away for it (the open Duo, the home beside the
// chat), the capsule, the ring and the Code menu slide up with the blur (`header.ts`), and come back
// when the feed is carried toward the newest turn or rests there.
import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

/** How far the finger carries the feed before the bar answers, either way. */
const TRAVEL = 24;
/** Within this of the newest turn, the feed rests at its end. */
const AT_END = 24;

export interface Reading {
  readonly back: boolean;
  /** The offset the feed turned at: the newest it stood while forward, the oldest while back. */
  readonly turn: number;
}

export const READING_FORWARD: Reading = { back: false, turn: 0 };

/**
 * The reading after the feed stands at `offset`, `end` its newest. Only a person's scroll turns
 * it back: a feed scrolled by the app to a new turn reads forward once it rests at its end, and
 * a message sent from wherever the feed stood reads forward at once (`sending`): its feed is put
 * at the new turn, whose end the scroll view may say a moment late.
 */
export function readOn(
  reading: Reading,
  at: {
    readonly offset: number;
    readonly end: number;
    readonly touched: boolean;
    readonly sending?: boolean;
  },
): Reading {
  if (at.sending || at.offset >= at.end - AT_END) return { back: false, turn: at.offset };
  if (!at.touched) return { ...reading, turn: at.offset };
  if (reading.back)
    return at.offset > reading.turn + TRAVEL
      ? { back: false, turn: at.offset }
      : { back: true, turn: Math.min(reading.turn, at.offset) };
  return at.offset < reading.turn - TRAVEL
    ? { back: true, turn: at.offset }
    : { back: false, turn: Math.max(reading.turn, at.offset) };
}

const backs = new Set<string>();
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setReadingBack(threadId: string, back: boolean): void {
  if (backs.has(threadId) === back) return;
  if (back) backs.add(threadId);
  else backs.delete(threadId);
  for (const listener of listeners) listener();
}

export function useReadingBack(threadId: string): boolean {
  return useSyncExternalStore(subscribe, () => backs.has(threadId));
}

type Scrolled = ((event: NativeSyntheticEvent<NativeScrollEvent>) => void) | undefined;

/** A chat feed's scroll handlers that follow its reading, each handing on to the feed's own. */
export function useReadsBack(
  threadId: string | null,
  own: {
    readonly onScroll: Scrolled;
    readonly onScrollBeginDrag: Scrolled;
    readonly onScrollEndDrag: Scrolled;
    readonly onMomentumScrollEnd: Scrolled;
  },
  sending = false,
) {
  const reading = useRef(READING_FORWARD);
  const touched = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a send starts outside the feed (`send/launch.ts`), and brings the bar back before the feed next scrolls
  useLayoutEffect(() => {
    if (threadId === null || !sending) return;
    reading.current = { back: false, turn: reading.current.turn };
    touched.current = false;
    setReadingBack(threadId, false);
  }, [threadId, sending]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a chat that leaves stops reading back, so its bar never comes back hidden
  useLayoutEffect(() => {
    if (threadId === null) return;
    return () => setReadingBack(threadId, false);
  }, [threadId]);
  return {
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (threadId !== null) {
        const { contentOffset, contentSize, contentInset, layoutMeasurement } = event.nativeEvent;
        reading.current = readOn(reading.current, {
          offset: contentOffset.y,
          end: contentSize.height + (contentInset?.bottom ?? 0) - layoutMeasurement.height,
          touched: touched.current,
          sending,
        });
        setReadingBack(threadId, reading.current.back);
      }
      own.onScroll?.(event);
    },
    onScrollBeginDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      touched.current = true;
      own.onScrollBeginDrag?.(event);
    },
    onScrollEndDrag: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // A fling carries on as the person's own scroll until it rests.
      if (Math.abs(event.nativeEvent.velocity?.y ?? 0) < 0.01) touched.current = false;
      own.onScrollEndDrag?.(event);
    },
    onMomentumScrollEnd: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      touched.current = false;
      own.onMomentumScrollEnd?.(event);
    },
  };
}
