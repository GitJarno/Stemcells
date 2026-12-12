// What a host and the motor's page (`page.ts`) say to each other; no DOM here, so the phone reads it.

/**
 * The longest a send holds the screen, in seconds. A scene says it is taken sooner: once the front
 * of its way out has crossed it.
 */
export const TAKEN = 1.4;
/** A scene's clock starts here, so every episode before the visit has a whole past. */
export const CLOCK_START = 1000;
/** The moment Reduce Motion holds, clear of both scenes' blinks. */
export const STILL_AT = 1005.8;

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
  /** Comes whole, with no arrival: it opens with the app, under the opening's ground. */
  readonly whole?: boolean;
}

/** What the host says. */
export type ToPage =
  | { readonly type: "writing"; readonly on: boolean }
  | { readonly type: "key" }
  /** The draft's words as they stand: a few of them the scene answers (`scene.ts`, spells). */
  | { readonly type: "words"; readonly text: string }
  | { readonly type: "send"; readonly words: string; readonly tone: Rgb | null }
  | { readonly type: "hold"; readonly on: boolean }
  | { readonly type: "paint"; readonly ink: Rgb; readonly living: Rgb; readonly tone: Rgb }
  | { readonly type: "reduced"; readonly on: boolean }
  | { readonly type: "scene"; readonly name: SceneName; readonly past: number };

/**
 * What the page says: ready on a first frame, touched when the scene answers a finger, taken when
 * the screen may move on, gone when a sent scene has left.
 */
export type FromPage =
  | { readonly type: "ready" }
  | { readonly type: "touched" }
  | { readonly type: "taken" }
  | { readonly type: "gone" }
  | { readonly type: "failed" };
