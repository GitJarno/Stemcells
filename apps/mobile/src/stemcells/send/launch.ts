// The send's launches (`motion/sendFlight.ts`): what the composer held as Send was pressed, kept
// until the new message in the feed takes it, or until it goes stale and its ghost leaves. Sends
// may overlap, each flying on its own. Where each left from is measured on the UI thread
// (`targets.ts`, `FLIGHT_FROM`).
import { SEND_FLIGHT } from "../line/kit";
import { shownWords } from "../upstream/sentWords";

export interface TypedLook {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontFamily: string | undefined;
}

export interface TypedEditor {
  readonly width: number;
  readonly height: number;
  readonly inset: number;
  readonly caret: number | null;
}

export interface Launch {
  readonly id: number;
  readonly threadKey: string;
  readonly draftKey: string;
  /**
   * The drafts whose field the ghost stands on: the one sent from, and from a new chat its chat's
   * too, whose composer the new chat's becomes as it hands over.
   */
  readonly fields: ReadonlyArray<string>;
  readonly text: string;
  /** The typed words' type, or null for a send of pictures alone. */
  readonly look: TypedLook | null;
  /** The editor they were typed in, its size, inset and caret, or null when none was on screen. */
  readonly editor: TypedEditor | null;
  readonly pictures: ReadonlyArray<{ readonly key: string; readonly uri: string }>;
  readonly at: number;
}

/** The message a launch may become, as the feed draws it. */
export interface SentMessage {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
}

/** A message made this long before Send (ms; clocks differ a little) is no send of it. */
const EARLIER = 1000;
/** A launch this old (ms) is let go, flown or not. */
const STALE = 60_000;

let next = 1;
let launches: ReadonlyArray<Launch> = [];
const EMPTY_LAUNCHES: ReadonlyArray<Launch> = [];
const byThread = new Map<string, ReadonlyArray<Launch>>();
const takenBy = new Map<number, string>();
const listeners = new Set<() => void>();
const changed = () => {
  byThread.clear();
  for (const made of launches) {
    const existing = byThread.get(made.threadKey);
    byThread.set(made.threadKey, existing === undefined ? [made] : [...existing, made]);
  }
  listeners.forEach((listener) => listener());
};

export function launch(fields: Omit<Launch, "id" | "at">, at = Date.now()): Launch {
  const made = { ...fields, id: next++, at };
  // A send whose chat was left mid-flight ends when the chat shows again; one never shown again
  // is let go here.
  launches = [...launches.filter((old) => at - old.at < STALE), made];
  changed();
  return made;
}

/**
 * The launch a new message takes, by that message alone: the oldest fresh send whose words it
 * carries, else the oldest fresh send made before it. When `threadKey` is given, only launches
 * for that chat can match, so rapid sends across chats never steal each other's flight.
 */
export function takeLaunch(
  message: SentMessage,
  now = Date.now(),
  threadKey?: string,
): Launch | null {
  const own = launches.find((made) => takenBy.get(made.id) === message.id);
  if (own !== undefined) return own;
  const made = Date.parse(message.createdAt);
  const open = launches.filter(
    (candidate) =>
      !takenBy.has(candidate.id) &&
      (threadKey === undefined || candidate.threadKey === threadKey) &&
      now - candidate.at <= SEND_FLIGHT.longest &&
      !(made < candidate.at - EARLIER),
  );
  const taken =
    open.find((candidate) => candidate.text === shownWords(message.text)) ?? open[0] ?? null;
  if (taken !== null) takenBy.set(taken.id, message.id);
  return taken;
}

/** The launches a message has taken, flying now. */
export const flyingLaunches = (): ReadonlyArray<Launch> =>
  launches.filter((made) => takenBy.has(made.id));

export function endLaunch(id: number): void {
  if (!launches.some((made) => made.id === id)) return;
  launches = launches.filter((made) => made.id !== id);
  takenBy.delete(id);
  changed();
}

export const launchesNow = (): ReadonlyArray<Launch> => launches;

/** Referentially stable launches for one chat, so sends elsewhere do not re-render inactive layers. */
export const launchesForThread = (threadKey: string): ReadonlyArray<Launch> =>
  byThread.get(threadKey) ?? EMPTY_LAUNCHES;

export function subscribeLaunch(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const layers = new Map<string, number>();

/** A chat that draws sends' ghosts (`SendFlightLayer.tsx`) holds this while it is on screen. */
export function holdLayer(threadKey: string): () => void {
  layers.set(threadKey, (layers.get(threadKey) ?? 0) + 1);
  return () => {
    const left = (layers.get(threadKey) ?? 1) - 1;
    if (left === 0) layers.delete(threadKey);
    else layers.set(threadKey, left);
  };
}

export const hasLayer = (threadKey: string): boolean => layers.has(threadKey);

const standing = new Map<number, (stood: boolean) => void>();

/** Settles once the launch's ghost stands on the typed words, or with false after `within` ms. */
export function untilStood(id: number, within: number): Promise<boolean> {
  return new Promise((settle) => {
    const timer = setTimeout(() => {
      standing.delete(id);
      settle(false);
    }, within);
    standing.set(id, (stood) => {
      clearTimeout(timer);
      standing.delete(id);
      settle(stood);
    });
  });
}

export function stood(id: number): void {
  standing.get(id)?.(true);
}
