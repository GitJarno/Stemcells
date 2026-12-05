// Holds a chat's feed where its pinned message stands (`pin.ts`), on the UI thread: the room
// under the message and the rows it makes way for reach the scroll view frames apart, so while
// the list is changing that room, a scroll no further than the change is its own and undone in
// its frame. Any other scroll is somebody's (a tap on the status bar, VoiceOver).
import { useEffect, useSyncExternalStore } from "react";
import type { View } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import {
  cancelAnimation,
  measure,
  ReduceMotion,
  runOnJS,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import type { FeedScroll } from "./feedScroll";
import { heldPin, holdStep, onPinStir, standOf, STIR, subscribePins } from "./pin";

/** A feed that has stood still this long (ms) off its place is not on its way there: it is brought. */
const REST = 160;
/** A clock, not a motion: Reduce Motion would end it at once. */
const TICK = { duration: 1, reduceMotion: ReduceMotion.Never } as const;

export function usePinHold(threadKey: string, feed: FeedScroll): void {
  const stand = useSyncExternalStore(subscribePins, () => standOf(threadKey));
  const row = useAnimatedRef<View>();
  const pinned = useSharedValue({ top: 0, most: 0, space: 0 });
  const holding = useSharedValue(false);
  const stood = useSharedValue(-1);
  const rested = useSharedValue(0);
  const brought = useSharedValue(-1);
  const stirredAt = useSharedValue(0);
  const stirredBy = useSharedValue(0);
  const saidAt = useSharedValue(0);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hears the list change the room as it does, ahead of the render that draws it.
  useEffect(
    () =>
      onPinStir(threadKey, (by) => {
        const now = Date.now();
        // Changes close together slip the feed together.
        stirredBy.set(now - stirredAt.get() < STIR ? stirredBy.get() + by : by);
        stirredAt.set(now);
      }),
    [threadKey, stirredAt, stirredBy],
  );
  const keyboard = useReanimatedKeyboardAnimation();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the list's pinned row and its room to the hold on the UI thread.
  useEffect(() => {
    const view = stand === null ? null : stand.row;
    let there = stand;
    try {
      row(view as never);
    } catch {
      // The list took the row down between saying where it stood and this: nothing to hold.
      there = null;
    }
    pinned.set(
      there === null
        ? { top: 0, most: 0, space: 0 }
        : { top: there.top, most: there.most, space: there.space },
    );
  }, [row, pinned, stand]);
  /** Where the feed stands with the row at its place; null while the feed is the person's. */
  const place = () => {
    "worklet";
    // With the keyboard up or a finger on the feed, the feed is theirs; the turn fits while the
    // list keeps room under it.
    if (feed.held.value || keyboard.height.value !== 0 || pinned.value.space <= 0) return null;
    const here = measure(row);
    const inner = here === null ? null : measure(feed.content);
    if (here === null || inner === null) return null;
    // Rows measure in their content, which Fabric draws frames behind the scroll, but both by
    // as much.
    const { top, most } = pinned.value;
    return here.pageY - inner.pageY - top + Math.max(0, here.height - most);
  };
  /** The list takes a scroll it did not make for the person's: it is told this one is the hold's. */
  const ours = () => {
    "worklet";
    const now = Date.now();
    if (now - saidAt.value < STIR / 4) return;
    saidAt.value = now;
    runOnJS(heldPin)(threadKey);
  };
  useAnimatedReaction(
    () => ({
      at: feed.offset.value?.y ?? null,
      pinned: pinned.value,
      free: feed.held.value || keyboard.height.value !== 0,
    }),
    (now) => {
      cancelAnimation(rested);
      rested.value = 0;
      const to = now.at === null ? null : place();
      if (now.at === null || to === null) {
        holding.value = false;
        return;
      }
      // The list moving its rows moves the place too, and brings the feed there itself.
      if (Math.abs(to - stood.value) > 0.5) {
        stood.value = to;
        holding.value = false;
      }
      const stirred = Date.now() - stirredAt.value < STIR ? stirredBy.value : 0;
      const next = holdStep(holding.value, now.at - to, stirred);
      holding.value = next.holding;
      if (next.undo) {
        ours();
        scrollTo(feed.scroll, 0, to, false);
      }
      // Off its place, the feed is on its way there or stranded: resting tells which.
      if (!next.holding && brought.value !== to) {
        rested.value = withDelay(REST, withTiming(1, TICK), ReduceMotion.Never);
      }
    },
  );
  // A row that measures while the keyboard goes down, an end the scroll view says late, or the
  // list's own slip back leaves the feed resting off its place with nothing due to move it: it
  // is brought there, once.
  useAnimatedReaction(
    () => rested.value === 1,
    (due, was) => {
      if (!due || was) return;
      const at = feed.offset.value?.y ?? null;
      const to = place();
      if (at === null || to === null || Math.abs(at - to) <= 1) return;
      brought.set(to);
      ours();
      scrollTo(feed.scroll, 0, to, true);
    },
  );
}
