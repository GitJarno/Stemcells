// The hand-off from Add to Chat to T3's photo picking: the card stages what it picked and runs
// T3's picking, whose picker returns them (`upstream/substitutes/expo-image-picker.ts`), to read
// and size by T3's rules. Originals skip T3's reading and sizing and join the draft as files
// (`originals.ts`, through `upstream/substitutes/composerImages.ts`).

import type { ImagePickerAsset } from "expo-image-picker";

let staged: { readonly assets: readonly ImagePickerAsset[]; readonly originals: boolean } | null =
  null;

/**
 * Runs `pick`, T3's photo picking, with `assets` as what its picker returns, once; nothing stays
 * staged after. With `originals`, they are the library's own files, to go as they are.
 */
export async function pickingThese(
  assets: readonly ImagePickerAsset[],
  pick: () => Promise<void>,
  originals = false,
): Promise<void> {
  staged = { assets, originals };
  try {
    await pick();
  } finally {
    staged = null;
  }
}

/**
 * The photos staged for T3's picker, taken, when they are `originals` or not as asked: null when
 * the card staged none of that kind and the system's picker should open.
 */
export function takeStaged(originals = false): ImagePickerAsset[] | null {
  if (staged === null || staged.originals !== originals) return null;
  const { assets } = staged;
  staged = null;
  return [...assets];
}
