// Where the phone home's foot stands, from T3's layout and the composer's gutter, and what
// stands there: the one bar on the Duo (`home/footSearch.ts`). Apart from `home.ts` because the
// composer's module reaches the thread list, which draws our rows.

import { useKeyboardState } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  COMPOSER_BOTTOM_GUTTER,
  useComposerBottomInset,
  useComposerChrome,
} from "../../components/ComposerSurface";
import { useWorkspaceTabs } from "../../features/layout/workspace/WorkspaceTabsContext";
import {
  useCompactWorkspaceTabs,
  useSidebarWorkspaceTabs,
} from "../../features/layout/workspace/useSystemWorkspaceTabBar";
import { isDuoDevice } from "../../lib/device-type";
import {
  useDeviceType,
  useDuoBottomBarInset,
  useNativeColumnLayoutMetrics,
  useNativeLayoutMetrics,
} from "../../native/native-layout-metrics";
import { ROW_INSET } from "../home/edge";
import { footBar, type FootBar } from "../home/footSearch";
import { homeFoot } from "./homeFoot";

/** The home's foot on iOS (`homeFoot.ts`), and the sides a view over it keeps. */
export function useOverSearch(): {
  readonly notice: number;
  readonly pill: number;
  readonly rest: number;
  readonly above: number;
  readonly hits: number;
  readonly bar: FootBar;
  readonly left: number;
  readonly right: number;
} {
  const insets = useSafeAreaInsets();
  const deviceType = useDeviceType();
  const workspace = useWorkspaceTabs();
  // Upright, what stands over the list keeps the rows' edges (`home/edge.ts`).
  const sides =
    deviceType === "phone" || deviceType === "duo-folded"
      ? { left: ROW_INSET, right: ROW_INSET }
      : { left: 20, right: 20 };
  const sidebarPicker = useSidebarWorkspaceTabs() === "picker";
  // Where T3 floats its tab bar at the foot, it sets its composer level with it and as tall.
  const composer = useComposerChrome();
  const composerFoot = useComposerBottomInset() + COMPOSER_BOTTOM_GUTTER;
  const tabBar = composer.usesLargeControls ? composerFoot + 2 * composer.borderRadius : undefined;
  // As T3's toolbar stands its search at the foot (`WorkspaceToolbar.tsx`, `bottomSearch`).
  const bar = footBar(isDuoDevice(deviceType) && !sidebarPicker, workspace?.state.tabs.threads);
  const foot = homeFoot({
    deviceType,
    insetsBottom: insets.bottom,
    column: useNativeColumnLayoutMetrics(),
    root: useNativeLayoutMetrics(),
    searchMode: workspace?.state.tabs.threads.searchMode,
    bottomClearance: workspace?.bottomClearance ?? 0,
    sidebarPicker,
    compactTabs: useCompactWorkspaceTabs(),
    duoBar: useDuoBottomBarInset(),
    keyboardHeight: useKeyboardState((keyboard) => keyboard.height),
    composerGutter: COMPOSER_BOTTOM_GUTTER,
    bar,
    tabBar,
  });
  return { ...foot, ...sides, bar };
}
