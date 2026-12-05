// Holds a chat's feed where its pinned message stands (`pin.ts`), on the UI thread: the room
// under the message and the rows it makes way for reach the scroll view frames apart, so once the
// list has brought the feed there, a scroll that isn't the person's is undone in its own frame.
import { useEffect, useSyncExternalStore } from "react";
import type { View } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import {
  measure,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useSharedValue,
} from "react-native-reanimated";

import type { FeedScroll } from "./feedScroll";
import { standOf, subscribePins } from "./pin";

/** The feed has arrived at its pinned place within this (px), and is put back once it is further off than `OFF`. */
const ARRIVED = 1;
const OFF = 0.5;

export function usePinHold(threadKey: string, feed: FeedScroll): void {
  const stand = useSyncExternalStore(subscribePins, () => standOf(threadKey));
  const row = useAnimatedRef<View>();
  const pinned = useSharedValue({ top: 0, most: 0, space: 0 });
  const holding = useSharedValue(false);
  const stood = useSharedValue(-1);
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
  useAnimatedReaction(
    () => ({
      at: feed.offset.value?.y ?? null,
      pinned: pinned.value,
      // With the keyboard up or a finger on the feed, the feed is theirs.
      free: feed.held.value || keyboard.height.value !== 0,
    }),
    (now) => {
      // The turn fits while the list keeps room under it.
      const here = now.at === null || now.free || now.pinned.space <= 0 ? null : measure(row);
      const inner = here === null ? null : measure(feed.content);
      if (now.at === null || here === null || inner === null) {
        holding.value = false;
        return;
      }
      // Where the feed stands with the row at its place: rows measure in their content, which
      // Fabric draws frames behind the scroll, but both by as much.
      const to =
        here.pageY - inner.pageY - now.pinned.top + Math.max(0, here.height - now.pinned.most);
      // The list moving its rows moves the place too, and brings the feed there itself.
      if (Math.abs(to - stood.value) > OFF) {
        stood.value = to;
        holding.value = false;
      }
      const off = Math.abs(now.at - to);
      if (!holding.value) holding.value = off <= ARRIVED;
      else if (off > OFF) scrollTo(feed.scroll, 0, to, false);
    },
  );
}
