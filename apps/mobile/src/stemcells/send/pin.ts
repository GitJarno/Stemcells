// A sent message stands at the top of its chat with the reply's room under it
// (`stemcells/docs/motion.md`, The send): which message each chat pins, the room the feed's list
// keeps under it, and where the list says the feed stands then, for the hold that keeps it there
// (`PinHold.ts`). Apart from it, so the list's substitute loads no Reanimated.

/** The room under a pinned message, as the list takes it (LegendList's `anchoredEndSpace`). */
export interface PinSpacer {
  readonly anchorIndex: number;
  readonly anchorOffset: number;
  readonly anchorMaxSize: number;
}

/** What the list's state says of its rows, as far as a pin reads it. */
export interface PinList {
  readonly getState: () => { readonly elementAtIndex: (index: number) => unknown };
}

/**
 * How the feed stands with its message pinned: the message's row `top` under the list's own top,
 * showing at most its last `most`, and the `space` the list keeps under the turn.
 */
export interface PinStand {
  readonly row: unknown;
  readonly top: number;
  readonly most: number;
  readonly space: number;
}

/** A message taller than this share of the feed under its bar shows its end: the reply keeps the rest. */
const MESSAGE_SHARE = 0.5;
/** A send that has brought no message this long after (ms) pins none: queued, refused, lost. */
const EXPECTED_FOR = 8000;
/**
 * The list is rearranging its end for this long (ms) after it changes the room: a scroll then may
 * be its own, to an end said late. One at any other time is somebody's.
 */
export const STIR = 600;

/**
 * The room a list `viewport` tall keeps under the row `index`, `top` under the list's own top:
 * none for a chat's first row, which stands at the top already.
 */
export function pinSpacer(index: number, viewport: number, top: number): PinSpacer | null {
  if (index <= 0 || viewport <= 0) return null;
  return {
    anchorIndex: index,
    anchorOffset: top,
    anchorMaxSize: Math.round(Math.max(0, viewport - top) * MESSAGE_SHARE),
  };
}

interface Pin {
  readonly messageId: string;
  /** The person has moved the feed since: it is theirs, and the pin only keeps the room. */
  readonly free: boolean;
}

let sends = 0;
const expected = new Map<string, { readonly send: number; readonly at: number }>();
const pins = new Map<string, Pin>();
const watched = new Map<string, { list: PinList; spacer: PinSpacer }>();
const spaces = new Map<string, number>();
const stands = new Map<string, PinStand>();
/** Chats whose pin has had room under it, and when each last changed that room. */
const roomed = new Set<string>();
const stirs = new Map<string, number>();
const stirred = new Map<string, Set<() => void>>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/**
 * The person sends a message in the chat `threadKey`: the next message of theirs to come into its
 * feed is pinned. Said by the composer for every send, flown or not (Reduce Motion flies none).
 */
export function expectPin(threadKey: string, at = Date.now()): void {
  expected.set(threadKey, { send: ++sends, at });
  changed();
}

/** The send the chat still expects a message of, by its number; null with none. */
export function expectedPin(threadKey: unknown, now = Date.now()): number | null {
  const waiting = typeof threadKey === "string" ? expected.get(threadKey) : undefined;
  return waiting === undefined || now - waiting.at > EXPECTED_FOR ? null : waiting.send;
}

/** The chat `threadKey` pins the message `messageId`: the one the person just sent there. */
export function pinTo(threadKey: string, messageId: string): void {
  expected.delete(threadKey);
  if (pins.get(threadKey)?.messageId === messageId) return;
  pins.set(threadKey, { messageId, free: false });
  roomed.delete(threadKey);
  spaces.delete(threadKey);
  changed();
}

export const pinOf = (threadKey: unknown): string | null =>
  typeof threadKey === "string" ? (pins.get(threadKey)?.messageId ?? null) : null;

/** Whether the person has taken the feed from its pin: nothing puts it back. */
export const pinFree = (threadKey: unknown): boolean =>
  typeof threadKey === "string" && pins.get(threadKey)?.free === true;

/** The person moved the feed, by hand or by a jump they asked for: the pin lets it go. */
export function freePin(threadKey: unknown): void {
  if (typeof threadKey !== "string") return;
  const pin = pins.get(threadKey);
  if (pin === undefined || pin.free) return;
  pins.set(threadKey, { ...pin, free: true });
  stands.delete(threadKey);
  changed();
}

/** The chat's list has gone: its next visit follows its end again. */
export function unpin(threadKey: unknown): void {
  if (typeof threadKey !== "string") return;
  expected.delete(threadKey);
  watched.delete(threadKey);
  if (drop(threadKey)) changed();
}

/** Forgets the chat's pin; whether there was anything to forget. */
function drop(threadKey: string): boolean {
  const had = pins.delete(threadKey);
  roomed.delete(threadKey);
  spaces.delete(threadKey);
  stirs.delete(threadKey);
  return stands.delete(threadKey) || had;
}

function stand(threadKey: string): void {
  const now = watched.get(threadKey);
  const space = spaces.get(threadKey);
  const held = pins.get(threadKey)?.free === false;
  const row =
    now === undefined || space === undefined || !held
      ? null
      : (now.list.getState().elementAtIndex(now.spacer.anchorIndex) ?? null);
  if (now === undefined || space === undefined || row === null) {
    if (stands.delete(threadKey)) changed();
    return;
  }
  const { anchorOffset, anchorMaxSize } = now.spacer;
  const was = stands.get(threadKey);
  if (
    was?.row === row &&
    was.top === anchorOffset &&
    was.most === anchorMaxSize &&
    was.space === space
  )
    return;
  stands.set(threadKey, { row, top: anchorOffset, most: anchorMaxSize, space });
  changed();
}

/** The chat's list pins with `spacer`: where it stands is read from `list`, until this is undone. */
export function watchPin(threadKey: unknown, list: PinList, spacer: PinSpacer): () => void {
  if (typeof threadKey !== "string") return () => {};
  const watching = { list, spacer };
  watched.set(threadKey, watching);
  stand(threadKey);
  return () => {
    if (watched.get(threadKey) !== watching) return;
    watched.delete(threadKey);
    if (stands.delete(threadKey)) changed();
  };
}

/**
 * The list keeps `space` under the pinned message's turn; null once it pins none. A reply that
 * has taken all the room it had ends the pin: the list draws every row from a pinned one on, so
 * a pin kept would keep all that follows drawn.
 */
export function sayPinSpace(threadKey: unknown, space: number | null, now = Date.now()): void {
  if (typeof threadKey !== "string") return;
  if (space === null) {
    spaces.delete(threadKey);
    return stand(threadKey);
  }
  if (space === 0 && roomed.has(threadKey)) {
    if (drop(threadKey)) changed();
    return;
  }
  if (space > 0) roomed.add(threadKey);
  if (spaces.get(threadKey) !== space) {
    stirs.set(threadKey, now);
    stirred.get(threadKey)?.forEach((listener) => listener());
  }
  spaces.set(threadKey, space);
  stand(threadKey);
}

/** Whether the list changed the room under the chat's pin within `STIR`. */
export const pinStirred = (threadKey: unknown, now = Date.now()): boolean =>
  typeof threadKey === "string" && now - (stirs.get(threadKey) ?? -Infinity) < STIR;

/** Hears each change of the room under the chat's pin as the list makes it, before it is drawn. */
export function onPinStir(threadKey: string, listener: () => void): () => void {
  const heard = stirred.get(threadKey) ?? new Set();
  stirred.set(threadKey, heard);
  heard.add(listener);
  return () => {
    heard.delete(listener);
    if (heard.size === 0) stirred.delete(threadKey);
  };
}

/** The room the list keeps under the pinned message's turn now, as it last said; null with none. */
export const spaceOf = (threadKey: unknown): number | null =>
  typeof threadKey === "string" ? (spaces.get(threadKey) ?? null) : null;

/** The list placed its rows again: the pinned one may stand elsewhere in it. */
export function movedPin(threadKey: unknown): void {
  if (typeof threadKey === "string") stand(threadKey);
}

export const standOf = (threadKey: string): PinStand | null => stands.get(threadKey) ?? null;

export function subscribePins(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
