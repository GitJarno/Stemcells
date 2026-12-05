// A sent message stands at the top of its chat with the reply's room under it
// (`stemcells/docs/motion.md`, The send): which message each chat pins, the room the feed's list
// keeps under it, and where the list says the feed stands then, for the hold that keeps it there
// (`PinHold.tsx`). Apart from it, so the list's substitute loads no Reanimated.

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

const pins = new Map<string, string>();
const watched = new Map<string, { list: PinList; spacer: PinSpacer }>();
const spaces = new Map<string, number>();
const stands = new Map<string, PinStand>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/** The chat `threadKey` pins the message `messageId`: the one the person just sent there. */
export function pinTo(threadKey: string, messageId: string): void {
  if (pins.get(threadKey) === messageId) return;
  pins.set(threadKey, messageId);
  // A message is pinned as its row first draws: the list hears once that render is done.
  queueMicrotask(changed);
}

export const pinOf = (threadKey: unknown): string | null =>
  typeof threadKey === "string" ? (pins.get(threadKey) ?? null) : null;

/** The chat's list has gone: its next visit follows its end again. */
export function unpin(threadKey: unknown): void {
  if (typeof threadKey !== "string") return;
  const had = pins.delete(threadKey);
  watched.delete(threadKey);
  spaces.delete(threadKey);
  if (stands.delete(threadKey) || had) changed();
}

function stand(threadKey: string): void {
  const now = watched.get(threadKey);
  const space = spaces.get(threadKey);
  if (now === undefined || space === undefined) return;
  const { anchorIndex, anchorOffset, anchorMaxSize } = now.spacer;
  const row = now.list.getState().elementAtIndex(anchorIndex) ?? null;
  const was = stands.get(threadKey);
  if (row === null) {
    if (stands.delete(threadKey)) changed();
    return;
  }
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
  watched.set(threadKey, { list, spacer });
  stand(threadKey);
  return () => {
    if (watched.get(threadKey)?.spacer !== spacer) return;
    watched.delete(threadKey);
    if (stands.delete(threadKey)) changed();
  };
}

/** The list keeps `space` under the pinned message's turn; null once it pins none. */
export function sayPinSpace(threadKey: unknown, space: number | null): void {
  if (typeof threadKey !== "string") return;
  if (space === null) spaces.delete(threadKey);
  else spaces.set(threadKey, space);
  stand(threadKey);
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
