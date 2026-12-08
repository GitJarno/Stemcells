// What the new chat's stage (`draft/DraftStage.tsx`) takes from upstream: the screen's scroll view,
// the switch that keeps UIKit's scroll-edge blur off it, and the composer's bottom inset, which
// its sticky view gives back as the keyboard opens.

export { ScreenScrollView } from "../../components/ui/ScreenScrollView";
export { NativeScrollEdgeEffectsContext } from "../../native/NativeScrollViewMarker";
export { useComposerBottomInset } from "../../components/ComposerSurface";
