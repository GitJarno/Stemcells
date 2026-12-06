// Where each flying message's words and pictures stand, for its ghosts to land on: our own views
// inside the message (`upstream/substitutes/SelectableMarkdownText.tsx`, `chat/MessageMedia.tsx`)
// hand their refs in as they mount, and the flight measures them every frame.
import { useState, useSyncExternalStore } from "react";
import type { View } from "react-native";
import { type AnimatedRef, makeMutable } from "react-native-reanimated";

import type { Flight, FlightBox } from "../line/kit";
import { shownWords } from "../upstream/sentWords";
import { flyingLaunches } from "./launch";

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

/**
 * A flight's clock, made by the message's entrance and kept by its ghosts: global, so a flight
 * outlives its views being drawn again, and the message shows when the ghosts land.
 */
export interface Clock {
  /** Set as the ghosts take off, once where they land is measured. */
  readonly flight: Flight | null;
  /** The frame time the ghosts took off, 0 until then. */
  readonly start: number;
  /** Where the words and each picture's landing first stood: the ghosts ride them from there. */
  readonly wordsThen: FlightBox | null;
  readonly picturesThen: ReadonlyArray<FlightBox | null>;
  /** The frame time the ghosts landed and the message began to show under them, 0 until then. */
  readonly landedAt: number;
}

/**
 * Where a send left from, measured on the UI thread as Send was pressed (`capture.ts`): the typed
 * words' first line as if unscrolled, and the editor's box, the only place they showed.
 */
export interface FlightFrom {
  readonly words: FlightBox | null;
  readonly seen: FlightBox | null;
  readonly pictures: ReadonlyArray<FlightBox>;
}

/** Each launch's start and clock, by its id. */
export const FLIGHT_FROM = makeMutable<Readonly<Record<string, FlightFrom>>>({});
export const FLIGHT_CLOCK = makeMutable<Readonly<Record<string, Clock>>>({});

const EMPTY: Targets = { words: null, look: null, pictures: [] };
const targets = new Map<number, Targets>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function handIn(launchId: number, change: (was: Targets) => Targets): void {
  targets.set(launchId, change(targets.get(launchId) ?? EMPTY));
  changed();
}

export function forgetTargets(launchId: number): void {
  if (targets.delete(launchId)) changed();
}

/** The targets the launch `launchId` has so far. */
export function useTargets(launchId: number): Targets {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => targets.get(launchId) ?? EMPTY,
  );
}

/** In a message's words: the flying launch these are the words of, decided once. */
export function useFlyingWords(text: string): number | null {
  const [launchId] = useState(() => {
    const flying = flyingLaunches();
    if (flying.length === 0) return null;
    const words = shownWords(text);
    return words === "" ? null : (flying.find((made) => made.text === words)?.id ?? null);
  });
  return launchId;
}

/** In a message's pictures: the flying launch these are the pictures of, decided once. */
export function useFlyingPictures(keys: ReadonlyArray<string>): number | null {
  const [launchId] = useState(() => {
    if (keys.length === 0) return null;
    const flying = flyingLaunches();
    if (flying.length === 0) return null;
    return (
      flying.find((made) => made.pictures.some((picture) => keys.includes(picture.key)))?.id ?? null
    );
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
