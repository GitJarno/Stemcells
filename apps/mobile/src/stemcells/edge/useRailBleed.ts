import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useVerticalBarEdge } from "../upstream/verticalBar";
import { railBleed, type Sides } from "./railBleed";

/** How far this column's veils run on under the Duo's bar (`railBleed.ts`). */
export function useRailBleed(): Sides {
  return railBleed(useVerticalBarEdge(), useSafeAreaInsets());
}
