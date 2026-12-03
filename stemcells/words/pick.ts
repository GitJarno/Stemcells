/**
 * What the model pick says about favorites, alike on the Mac (`PickLineup.tsx`) and the phone
 * (`CellPick.tsx`): the starred models' line, and the Model section's star.
 */
export const PICK_FAVORITES = {
  line: "Favorites",
  /** The "+N" a folded Favorites line ends in. */
  more: (count: number) => `${count} more favorites`,
  star: (model: string) => `Star ${model}`,
  unstar: (model: string) => `Unstar ${model}`,
} as const;
