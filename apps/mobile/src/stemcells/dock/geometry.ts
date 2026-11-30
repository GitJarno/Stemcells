// The dock over a chat's composer: one row of floating controls at the composer's top right,
// riding its top edge. Every measure is the composer's own (`upstream/dock.ts` reads them from
// upstream's composer), so the row reads as part of it. Pure.

/** The smallest box a finger hits reliably: an item drawn smaller is padded to it, not grown. */
export const TOUCH = 44;

/** Of the composer's width, how much the row may take before its count pills fold to icon and count. */
export const FOLD_AT = 2 / 3;

/** What the dock is drawn from, as upstream's composer draws itself. */
export interface ComposerMeasure {
  /** The send button's circle, across. */
  readonly send: number;
  /** The box the send button stands in, across: its centre is half of it in from the capsule's right edge. */
  readonly sendBox: number;
  /** The capsule's corner radius as set; a one-line capsule shorter than twice it rounds at half its height. */
  readonly radius: number;
  /** The capsule's padding above and below its row of buttons, each as tall as `TOUCH`. */
  readonly padding: number;
  /** From the composer's column to its capsule: above it, and at its sides. */
  readonly inset: { readonly top: number; readonly side: number };
}

export interface DockGeometry {
  /** Each item's drawn height: the send button's circle. */
  readonly height: number;
  /** Each item's corner: a capsule's, half its height. */
  readonly radius: number;
  /** Between items, and between the row and the composer: the capsule's own inset round its send button. */
  readonly gap: number;
  /** Above and below each item, to reach `TOUCH`. */
  readonly slop: number;
  /** From the composer's column's right edge to the row's: its last cap stands over the send button. */
  readonly right: number;
  /** From the column's top to the row's: up by the row and its gap, down by the column's own inset. */
  readonly top: number;
}

/**
 * The dock's measures. The gap is the capsule's end radius less the send button's, so the
 * button and the capsule's end are concentric and the row's caps, at the button's own radius,
 * stand that far off as well.
 */
export function dockGeometry(composer: ComposerMeasure): DockGeometry {
  const height = composer.send;
  const radius = height / 2;
  const end = Math.min(composer.radius, (TOUCH + 2 * composer.padding) / 2);
  const gap = end - radius;
  return {
    height,
    radius,
    gap,
    slop: Math.max(0, (TOUCH - height) / 2),
    right: composer.inset.side + composer.sendBox / 2 - radius,
    top: composer.inset.top - gap - height,
  };
}

/** What can stand in the dock, by its role. */
export type DockItemKind = "aski" | "end" | "devices" | "browser" | "subcells" | "queue" | "status";

/** The order the dock keeps, from its right edge: Aski, the jump to the end, then the pills. */
export const DOCK_ORDER: ReadonlyArray<DockItemKind> = [
  "aski",
  "end",
  "devices",
  "browser",
  "subcells",
  "queue",
  "status",
];

/** The items present, right to left. */
export function dockOrder(present: ReadonlySet<DockItemKind>): DockItemKind[] {
  return DOCK_ORDER.filter((kind) => present.has(kind));
}

/** The pills that fold to their icon and count when the row runs long. */
export const FOLDS: ReadonlySet<DockItemKind> = new Set([
  "devices",
  "browser",
  "subcells",
  "queue",
]);

/**
 * Whether the count pills fold: when the row with each at full width, `widths` (the items'
 * widths, any order), would pass `FOLD_AT` of the composer's width.
 */
export function folds(widths: ReadonlyArray<number>, gap: number, composer: number): boolean {
  if (widths.length === 0 || composer <= 0) return false;
  const row = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
  return row > composer * FOLD_AT;
}
