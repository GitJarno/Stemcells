// How tall the new chat's scene stands over its headline. Pure.

/** As wide as the hero and half as tall, a stage and never a strip. */
const BOUNDS = { least: 160, most: 300 } as const;
/**
 * The most of the window's height it takes: on a wide, short window (the iPhone Duo open) half
 * the hero's width is most of the room, and the headline under it ended on the composer.
 */
const OF_WINDOW = 0.3;

/** The scene's height in a hero `width` across, in a window `windowHeight` tall; 0 before it is measured. */
export function stageHeight(width: number, windowHeight: number): number {
  if (width === 0) return 0;
  const byWidth = Math.min(BOUNDS.most, Math.max(BOUNDS.least, width * 0.5));
  return Math.round(Math.max(BOUNDS.least, Math.min(byWidth, windowHeight * OF_WINDOW)));
}
