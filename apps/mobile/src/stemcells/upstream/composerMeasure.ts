// Upstream's composer in numbers, for the dock over it (`dock.ts`), with nothing of React Native's
// so its contract test can read it in Node.
import type { ComposerMeasure } from "../dock/geometry";

/** Round the capsule: `ThreadComposer`'s root pads its column 6 above and 12 at the sides. */
const INSET = { top: 6, side: 12 } as const;

/**
 * Upstream's composer in its two sizes, pinned by `dock.contract.test.ts`: the send button
 * (`ComposerActionButton`: a circle in a box a finger wide, wider for large controls), and the
 * capsule's radius and padding as `useComposerChrome` sets them on a phone and on an iPad or
 * the Duo's side bars.
 */
export const COMPOSER = {
  regular: { send: 30, sendBox: 44, radius: 27, padding: 2, inset: INSET },
  large: { send: 44, sendBox: 62, radius: 31, padding: 9, inset: INSET },
} as const satisfies Record<string, ComposerMeasure>;
