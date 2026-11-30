// Where the flying message's words and pictures stand, for its ghosts to land on: our own views
// inside the message (`upstream/substitutes/SelectableMarkdownText.tsx`, `chat/MessageImages.tsx`)
// hand their refs in as they mount, and the flight measures them every frame.
import { useState, useSyncExternalStore } from "react";
import type { View } from "react-native";
import { type AnimatedRef, makeMutable } from "react-native-reanimated";

import type { FlightBox } from "../line/kit";
import { flyingLaunch } from "./launch";

export interface SentLook {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontFamily: string | undefined;
  readonly color: string | undefined;
}

export interface Targets {
  readonly words: AnimatedRef<View> | null;
  readonly look: SentLook | null;
  readonly pictures: ReadonlyArray<AnimatedRef<View>>;
}

/** The flight's clock: the message's entrance starts it, so its showing and the ghosts agree. */
export interface Clock {
  readonly id: number;
  /** The frame time the ghosts took off, 0 until the first frame after the entrance. */
  readonly start: number;
  readonly length: number;
  /** When the message shows: the last picture's landing. */
  readonly hold: number;
  /** The message's row where it was placed, for words that find no view of ours to land on. */
  readonly row: FlightBox;
}

/** Where the send left from, measured on the UI thread as Send was pressed (`capture.ts`). */
export interface FlightFrom {
  readonly id: number;
  /** The editor's frame: the composer carries the words and the tray with it as the keyboard goes. */
  readonly field: FlightBox | null;
  readonly words: FlightBox | null;
  readonly pictures: ReadonlyArray<FlightBox>;
}

export const FLIGHT_FROM = makeMutable<FlightFrom>({
  id: 0,
  field: null,
  words: null,
  pictures: [],
});

export const FLIGHT_CLOCK = makeMutable<Clock>({
  id: 0,
  start: 0,
  length: 0,
  hold: 0,
  row: { x: 0, y: 0, width: 0, height: 0 },
});

const EMPTY: Targets = { words: null, look: null, pictures: [] };
let id = 0;
let targets: Targets = EMPTY;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function handIn(launchId: number, change: (was: Targets) => Targets): void {
  if (id !== launchId) {
    id = launchId;
    targets = EMPTY;
  }
  targets = change(targets);
  changed();
}

/** The targets the launch `launchId` has so far. */
export function useTargets(launchId: number): Targets {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (id === launchId ? targets : EMPTY),
  );
}

/** In a message's words: the flying launch's id when these are its words, decided once. */
export function useFlyingWords(text: string): number | null {
  const [launchId] = useState(() => {
    const flying = flyingLaunch();
    return flying !== null && flying.text === text.trim() ? flying.id : null;
  });
  return launchId;
}

/** In a message's pictures: the flying launch's id when these are its pictures, decided once. */
export function useFlyingPictures(keys: ReadonlyArray<string>): number | null {
  const [launchId] = useState(() => {
    const flying = flyingLaunch();
    return flying !== null && flying.pictures.some((picture) => keys.includes(picture.key))
      ? flying.id
      : null;
  });
  return launchId;
}

export const handInWords = (launchId: number, words: AnimatedRef<View>, look: SentLook) =>
  handIn(launchId, (was) => ({ ...was, words, look }));

export const handInPicture = (launchId: number, index: number, picture: AnimatedRef<View>) =>
  handIn(launchId, (was) => {
    const pictures = [...was.pictures];
    pictures[index] = picture;
    return { ...was, pictures };
  });
