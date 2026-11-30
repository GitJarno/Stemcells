// The side the Duo's vertical bar stands on, and how upstream runs a page on under it: a screen's
// scroll view widens under the bar its column pads away (`native/NativeScrollViewMarker.tsx`).

import { useNativeLayoutMetrics } from "../../native/native-layout-metrics";

export function useVerticalBarEdge(): "none" | "left" | "right" {
  return useNativeLayoutMetrics()?.verticalBarEdge ?? "none";
}
