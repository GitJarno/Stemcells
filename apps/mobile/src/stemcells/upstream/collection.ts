// What a feat's moment takes from upstream on the phone: the native Liquid Glass surface,
// Duo layout metrics (for hinge-safe placement), the overlay host, and navigation to Collection.

import { openSettings } from "../../features/settings/settings-navigation";
import { rootNavigationRef } from "../../lib/rootNavigation";

export { Button } from "../../components/ui/Button";
export { GlassSurface } from "../../components/ui/GlassSurface";
export { OverlayPortal } from "../../components/ui/OverlayPortal";
export { useControlTheme } from "../../components/ui/useControlTheme";
export {
  useDeviceType,
  useNativeColumnLayoutMetrics,
  useNativeLayoutMetrics,
} from "../../native/native-layout-metrics";

/** Opens Settings › Collection from outside the navigator, as the Settings list opens a page. */
export function openCollection(): void {
  if (rootNavigationRef.isReady()) openSettings(rootNavigationRef, "SettingsCollection");
}
