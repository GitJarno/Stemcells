// Android has no variable blur: the edge fades into the ground instead (`Veil.ios.tsx`). No bar
// minimizes or slides away over it, so a top veil has none to follow.
import type { ComponentProps } from "react";

import { Scrim } from "./Scrim";

export function Veil(
  props: ComponentProps<typeof Scrim> & {
    readonly followsBar?: boolean;
    /** No row slides away over Android's pages (`Veil.ios.tsx`). */
    readonly lift?: number;
  },
) {
  return <Scrim {...props} />;
}
