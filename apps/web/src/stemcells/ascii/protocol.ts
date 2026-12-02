// What a host and the motor's page (`page.ts`) say to each other; no DOM here, so the phone reads it.

/** When a send has played enough for the screen to move on, in seconds: every scene plays to it. */
export const TAKEN = 0.95;
/** A scene's clock starts here, so every episode before the visit has a whole past. */
export const CLOCK_START = 1000;
/** The moment Reduce Motion holds. */
export const STILL_AT = 1003.1;

/** The scenes the page plays: the koi pond for a project, the fireside for a casual chat. */
export type SceneName = "pond" | "fireside";

/** sRGB channels, 0–255. */
export type Rgb = readonly [number, number, number];

/** What the host puts on the page before it runs. */
export interface PageSetup {
  readonly ink: Rgb;
  readonly living: Rgb;
  readonly tone: Rgb;
  readonly reduced: boolean;
  readonly font: { readonly family: string; readonly size: number; readonly line: number };
  /** A visit's own pond and the hour, when a harness wants a given one; else this visit's. */
  readonly seed?: number;
  readonly hour?: number;
  /** The scene to open on (else the pond), and how many casual chats came before: a star each. */
  readonly scene?: SceneName;
  readonly past?: number;
}

/** What the host says. */
export type ToPage =
  | { readonly type: "writing"; readonly on: boolean }
  | { readonly type: "key" }
  | { readonly type: "send"; readonly words: string; readonly tone: Rgb | null }
  | { readonly type: "hold"; readonly on: boolean }
  | { readonly type: "paint"; readonly ink: Rgb; readonly living: Rgb; readonly tone: Rgb }
  | { readonly type: "reduced"; readonly on: boolean }
  | { readonly type: "scene"; readonly name: SceneName; readonly past: number };

/** What the page says: ready on a first frame, taken when the screen may move on, gone when a sent scene has left. */
export type FromPage =
  | { readonly type: "ready" }
  | { readonly type: "taken" }
  | { readonly type: "gone" }
  | { readonly type: "failed" };
