// Where the composer's words and pictures stand, for the send to fly from: probes laid over
// upstream's editor, its strip of tiles and the closed composer's thumbnails
// (`upstream/substitutes/ComposerEditor.tsx`, `ComposerAttachmentStrip.tsx`), measured on the UI
// thread as Send is pressed, where the keyboard has really put them.
import { useEffect, useSyncExternalStore } from "react";
import type { LayoutChangeEvent, View } from "react-native";
import { type AnimatedRef, useAnimatedRef } from "react-native-reanimated";

/**
 * The editor, and where it draws its first line: its inset, or centred when it holds one. Its
 * size and caret say which of its lines it shows: it scrolls to keep the caret in sight.
 */
export interface Editor {
  readonly ref: AnimatedRef<View>;
  readonly inset: number;
  readonly centered: boolean;
  readonly caret: number | null;
  readonly size: { width: number; height: number };
}

/** Tiles in a row: the first `inset` into the probe, each `size` square, `gap` apart. */
export interface Tray {
  readonly ref: AnimatedRef<View>;
  readonly ids: ReadonlyArray<string>;
  readonly size: number;
  readonly inset: { readonly x: number; readonly y: number };
  readonly gap: number;
}

const editors = new Map<string, Editor>();
const trays = new Set<Tray>();

/** A probe for the editor of the draft `draftKey`: lay it over the editor, with its `onLayout`. */
export function useEditorProbe(
  draftKey: string | undefined,
  inset: number,
  centered: boolean,
  caret: number | null,
): { readonly ref: AnimatedRef<View>; readonly onLayout: (event: LayoutChangeEvent) => void } {
  const ref = useAnimatedRef<View>();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the probe to the send while this editor is on screen.
  useEffect(() => {
    if (draftKey === undefined) return;
    const editor = { ref, inset, centered, caret, size: sizeOf(ref) };
    editors.set(draftKey, editor);
    return () => {
      if (editors.get(draftKey) === editor) editors.delete(draftKey);
    };
  }, [draftKey, ref, inset, centered, caret]);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    Object.assign(sizeOf(ref), { width, height });
  };
  return { ref, onLayout };
}

/** Each probe's size, as it last laid out. */
const sizes = new WeakMap<AnimatedRef<View>, { width: number; height: number }>();

function sizeOf(ref: AnimatedRef<View>): { width: number; height: number } {
  let size = sizes.get(ref);
  if (size === undefined) {
    size = { width: 0, height: 0 };
    sizes.set(ref, size);
  }
  return size;
}

/** A probe for a row of attachment tiles, the ids in its order. */
export function useTrayProbe(
  ids: ReadonlyArray<string>,
  size: number,
  inset: { readonly x: number; readonly y: number },
  gap: number,
): AnimatedRef<View> {
  const ref = useAnimatedRef<View>();
  const key = ids.join(",");
  const { x, y } = inset;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the probe to the send while these tiles are on screen.
  useEffect(() => {
    const tray = { ref, ids: key.split(","), size, inset: { x, y }, gap };
    trays.add(tray);
    return () => {
      trays.delete(tray);
    };
  }, [key, ref, size, x, y, gap]);
  return ref;
}

export const editorProbe = (draftKey: string) => editors.get(draftKey) ?? null;

/** The tiles showing the attachment `id`, if any are on screen. */
export const trayProbe = (id: string): Tray | null =>
  [...trays].find((tray) => tray.ids.includes(id)) ?? null;

const hiders = new Map<string, ReadonlySet<number>>();
const hiddenListeners = new Set<() => void>();

/** While a send's ghost stands on the field, the field (and its placeholder) waits under it. */
export function hideField(draftKeys: ReadonlyArray<string>, launchId: number, hide: boolean): void {
  let changed = false;
  for (const draftKey of draftKeys) {
    const was = hiders.get(draftKey) ?? new Set<number>();
    if (was.has(launchId) === hide) continue;
    const now = new Set(was);
    if (hide) now.add(launchId);
    else now.delete(launchId);
    if (now.size === 0) hiders.delete(draftKey);
    else hiders.set(draftKey, now);
    changed = true;
  }
  if (changed) hiddenListeners.forEach((listener) => listener());
}

export function useFieldHidden(draftKey: string | undefined): boolean {
  return useSyncExternalStore(
    (listener) => {
      hiddenListeners.add(listener);
      return () => hiddenListeners.delete(listener);
    },
    () => draftKey !== undefined && hiders.has(draftKey),
  );
}
