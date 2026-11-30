// Where the composer's words and tray stand, for the send to fly from: probes laid over upstream's
// editor and strip (`upstream/substitutes/ComposerEditor.tsx`, `ComposerAttachmentStrip.tsx`),
// measured on the UI thread as Send is pressed, where the keyboard has really put them.
import { useEffect, useSyncExternalStore } from "react";
import type { View } from "react-native";
import { type AnimatedRef, useAnimatedRef } from "react-native-reanimated";

export interface Tray {
  readonly ref: AnimatedRef<View>;
  readonly ids: ReadonlyArray<string>;
  readonly size: number;
}

const editors = new Map<string, AnimatedRef<View>>();
const trays = new Set<Tray>();

/** A probe for the editor of the draft `draftKey`. */
export function useEditorProbe(draftKey: string | undefined): AnimatedRef<View> {
  const ref = useAnimatedRef<View>();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the probe to the send while this editor is on screen.
  useEffect(() => {
    if (draftKey === undefined) return;
    editors.set(draftKey, ref);
    return () => {
      if (editors.get(draftKey) === ref) editors.delete(draftKey);
    };
  }, [draftKey, ref]);
  return ref;
}

/** A probe for a strip of attachment tiles, the ids in its order. */
export function useTrayProbe(ids: ReadonlyArray<string>, size: number): AnimatedRef<View> {
  const ref = useAnimatedRef<View>();
  const key = ids.join(",");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands the probe to the send while this strip is on screen.
  useEffect(() => {
    const tray = { ref, ids: key.split(","), size };
    trays.add(tray);
    return () => {
      trays.delete(tray);
    };
  }, [key, ref, size]);
  return ref;
}

export const editorProbe = (draftKey: string) => editors.get(draftKey) ?? null;

/** The strip showing the attachment `id`, if one is on screen. */
export const trayProbe = (id: string): Tray | null =>
  [...trays].find((tray) => tray.ids.includes(id)) ?? null;

const hidden = new Set<string>();
const hiddenListeners = new Set<() => void>();

/** While the send's ghost stands on the field, the field's placeholder waits under it. */
export function hideField(draftKey: string, hide: boolean): void {
  if (hidden.has(draftKey) === hide) return;
  if (hide) hidden.add(draftKey);
  else hidden.delete(draftKey);
  hiddenListeners.forEach((listener) => listener());
}

export function useFieldHidden(draftKey: string | undefined): boolean {
  return useSyncExternalStore(
    (listener) => {
      hiddenListeners.add(listener);
      return () => hiddenListeners.delete(listener);
    },
    () => draftKey !== undefined && hidden.has(draftKey),
  );
}
