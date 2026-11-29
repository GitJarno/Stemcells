// Where a new chat's scene and headline stand, on the phone and the Mac alike. Pure. The scene runs
// from the window's top edge, under the bar's buttons, so the eye lands on water and the koi; the
// headline stands on the pond's faint lower shore (`pond/shader.ts`).

/** Of the window's height the scene takes: the headline then starts a little above 40% of it. */
const SHARE = 0.46;
/** Never a strip, never the whole of a tall window. */
const BOUNDS = { least: 220, most: 440 } as const;
/** The part of the scene the headline stands over: the pond's faint lower shore. */
const SHORE = 0.12;

export interface StageLayout {
  /** The scene's height, from the window's top edge. */
  readonly scene: number;
  /** Where the headline's top stands, from the same edge. */
  readonly headline: number;
}

/**
 * The scene and the headline in a window `height` tall from its top edge; nothing before it is
 * measured. The window's whole height, not what the keyboard leaves, so the pond holds still as
 * the keyboard comes and goes.
 */
export function stageLayout(height: number): StageLayout {
  if (height <= 0) return { scene: 0, headline: 0 };
  const scene = Math.round(Math.min(BOUNDS.most, Math.max(BOUNDS.least, height * SHARE)));
  return { scene, headline: Math.round(scene * (1 - SHORE)) };
}
