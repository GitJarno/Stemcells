// Geometry and scroll-detent math for the home header's status capsule (`scope.tsx`):
// sizes the pill tightly when everything fits, caps it once plans overflow so it never crowds
// the wordmark, and maps horizontal scroll offset to discrete haptic ticks.

const PILL_FOLDER = 32;
const PILL_BATTERY = 32;
export const PILL_PLAN = 34;
export const PILL_GAP = 4;
export const PILL_STEP = PILL_PLAN + PILL_GAP;

/** Maximum pill width that leaves room for the wordmark and trailing controls. */
export function pillMaxWidth(windowWidth: number, sidebar: boolean, uprightPhone: boolean): number {
  if (sidebar) return 196;
  if (uprightPhone) return Math.min(200, Math.max(152, Math.floor(windowWidth - 188)));
  return Math.min(234, Math.max(188, Math.floor(windowWidth - 220)));
}

interface PillLayout {
  readonly contentWidth: number;
  readonly width: number;
  readonly overflows: boolean;
  readonly itemCount: number;
}

/** Measures the capsule's faces and whether horizontal scrolling is needed. */
export function pillLayout(input: {
  readonly hasBattery: boolean;
  readonly planCount: number;
  readonly maxWidth: number;
}): PillLayout {
  const widths = [
    PILL_FOLDER,
    ...(input.hasBattery ? [PILL_BATTERY] : []),
    ...Array.from({ length: Math.max(0, input.planCount) }, () => PILL_PLAN),
  ];
  const contentWidth =
    widths.reduce((sum, each) => sum + each, 0) + Math.max(0, widths.length - 1) * PILL_GAP;
  return {
    contentWidth,
    width: Math.min(contentWidth, input.maxWidth),
    overflows: contentWidth > input.maxWidth,
    itemCount: widths.length,
  };
}

/** Discrete detent index for a horizontal scroll offset, used to fire one subtle haptic per item. */
export function pillTickIndex(offsetX: number, itemCount: number, step = PILL_STEP): number {
  if (itemCount <= 1 || step <= 0) return 0;
  return Math.max(0, Math.min(itemCount - 1, Math.round(Math.max(0, offsetX) / step)));
}
