// How far a veil reaches past its column under the Duo's vertical bar. Upstream widens a screen's
// scroll view under the bar its column pads away (`native/NativeScrollViewMarker.tsx`), so the page
// scrolls on to the screen's edge there; its veil runs on with it, and nowhere else: not over a
// neighbouring column, not into a notch.

export interface Sides {
  readonly left: number;
  readonly right: number;
}

/** The bar's side of the column's safe area: the padding that keeps the column off the bar. */
export function railBleed(barEdge: "none" | "left" | "right", insets: Sides): Sides {
  return {
    left: barEdge === "left" ? insets.left : 0,
    right: barEdge === "right" ? insets.right : 0,
  };
}
