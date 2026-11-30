// Where our buttons stand in the Duo's side rail, laid over the window: over its tab group, the
// one thing there that stays put. UIKit moves the top group (a screen's own buttons) by screen
// and under a Live Activity, and reports nothing, so a button laid after it landed among it; one
// of its own changes with every screen's header. Aski's stands here on every screen. Pure.

/** The rail's measure, in points (measured on the Duo, open and closed). */
export const RAIL = {
  /** UIKit sets the rail's buttons on a line 14 pt in from the screen's edge. */
  edgeInset: 14,
  /** Its tab group starts 0.649 of the way down in every posture. */
  tabsStart: 0.649,
  /** Between the tab group and the button over it, as between the rail's own groups. */
  gap: 14,
  /** From one of ours to the next, as UIKit spaces its own. */
  pitch: 60,
} as const;

/**
 * Where the n-th of our `ours` buttons (0, 1, …) centres, from the window's top: the last just
 * over the tabs, the rest above it.
 */
export function railCentre(input: {
  readonly windowHeight: number;
  readonly index: number;
  readonly ours: number;
  readonly size: number;
}): number {
  const lowest = input.windowHeight * RAIL.tabsStart - RAIL.gap - input.size / 2;
  return lowest - (input.ours - 1 - input.index) * RAIL.pitch;
}

type Metrics = {
  readonly verticalBarEdge: string;
  readonly safeArea: { readonly left: number; readonly right: number };
} | null;

/** Whether the bars run down a side, in a rail wide enough for a button `size` across. */
export function railHolds(metrics: Metrics, size: number): boolean {
  const edge = metrics?.verticalBarEdge;
  if (metrics === null || (edge !== "left" && edge !== "right")) return false;
  return (edge === "right" ? metrics.safeArea.right : metrics.safeArea.left) >= size;
}

/** Where the n-th of our `ours` buttons stands in the rail, as a layer's absolute place; null without a rail wide enough. */
export function railStyle(input: {
  readonly metrics: Metrics;
  readonly window: { readonly height: number };
  readonly index: number;
  readonly ours: number;
  readonly size: number;
}): { readonly top: number; readonly left?: number; readonly right?: number } | null {
  const { metrics, size } = input;
  if (metrics === null || !railHolds(metrics, size)) return null;
  const edge = metrics.verticalBarEdge;
  const rail = edge === "right" ? metrics.safeArea.right : metrics.safeArea.left;
  const centre = railCentre({
    windowHeight: input.window.height,
    index: input.index,
    ours: input.ours,
    size,
  });
  const side = (rail + RAIL.edgeInset - size) / 2;
  const top = centre - size / 2;
  return edge === "right" ? { right: side, top } : { left: side, top };
}

/**
 * Where Aski's button stands: on a rail, the lowest of ours, just over the tabs, whatever the
 * screen (the trophy, when it shows, stands over it); without one, `offRail`.
 */
export function askiPlace(input: {
  readonly metrics: Metrics;
  readonly window: { readonly height: number };
  /** Ours in the rail as its store last heard; Aski is one from its first frame. */
  readonly ours: number;
  readonly size: number;
  readonly offRail: { readonly right: number; readonly bottom: number };
}): {
  readonly top?: number;
  readonly left?: number;
  readonly right?: number;
  readonly bottom?: number;
} {
  const ours = Math.max(input.ours, 1);
  return railStyle({ ...input, index: ours - 1, ours }) ?? input.offRail;
}

/**
 * Whether Aski's button stands on a screen: on a rail, on every one, the same button whatever the
 * screen; without one, only where it has a place to turn from (`here`: the home, a chat).
 */
export function askiStands(here: object | null, metrics: Metrics, size: number): boolean {
  return here !== null || railHolds(metrics, size);
}
