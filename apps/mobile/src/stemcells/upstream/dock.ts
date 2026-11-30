// What the dock over a chat's composer (`dock/Dock.tsx`) takes from upstream: the composer's own
// measures, the parts its floating controls were drawn with, and the shapes of what they show.
import { useComposerChrome } from "../../components/ComposerSurface";
import { useAndroidControlSizing } from "../../components/ui/useAndroidControlSizing";
import type { ComposerMeasure } from "../dock/geometry";
import { COMPOSER } from "./composerMeasure";

export type { SubagentPillSegment } from "@t3tools/client-runtime/state/thread-subagents";
export { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
export { AppText } from "../../components/ui/AppText";
export { SymbolView } from "../../components/ui/AppSymbol";
export { GlassSurface } from "../../components/ui/GlassSurface";
export type {
  FloatingStatusAction,
  FloatingWorkingStatus,
} from "../../features/threads/floating-working-status";
export { ShimmeringWorkContent } from "../../features/threads/thread-work-log";

/** The composer on this screen: its size, Android's text scale, and the chrome's own radius and padding. */
export function useComposerMeasure(): ComposerMeasure {
  const chrome = useComposerChrome();
  const { scale } = useAndroidControlSizing();
  const size = chrome.usesLargeControls ? COMPOSER.large : COMPOSER.regular;
  return {
    ...size,
    send: Math.round(size.send * scale),
    radius: chrome.borderRadius,
    padding: chrome.paddingVertical,
  };
}
