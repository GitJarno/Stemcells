// The home's column meets its header's ends, so a row's right edge is the capsule's. On the folded
// Duo UIKit sets the capsule on the column's very edge, beside the rail: the home reaches it, as far
// from the rail as from the screen's other edge. On an upright iPhone the bar keeps UIKit's margin
// from both edges: the home stands in to it. No imports: the foot's module reads this too.

/** A row's inset from the home's sides (`thread-list-v2-row-appearance.ts`, the card). */
export const ROW_INSET = 12;

/** UIKit's side margin for an iPhone's bar: wider on the largest phones. */
const barMargin = (width: number) => (width >= 414 ? 20 : 16);

/** How far the home stands in from its column on each side (less than 0: reaches past it). */
export function homeEdges(
  upright: "phone" | "duo-folded" | null,
  width: number,
): { readonly left: number; readonly right: number } {
  if (upright === "duo-folded") return { left: 0, right: -ROW_INSET };
  if (upright === "phone") {
    const trim = barMargin(width) - ROW_INSET;
    return { left: trim, right: trim };
  }
  return { left: 0, right: 0 };
}
