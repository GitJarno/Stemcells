// Replaces `features/threads/thread-list-v2-row-appearance.ts` (`substitutes.cjs`; Android keeps
// T3's): on the phone's own screen each row is a card with its Cell beside it (`home/RowCell.tsx`),
// and its menu starts a New Cell. The iPad's and the unfolded Duo's sidebar keep T3's look.
import type { ViewStyle } from "react-native";

import * as Upstream from "../../../features/threads/thread-list-v2-row-appearance";
import type { MobileThemeVariables } from "../../../lib/mobileTheme";
import { ROW_INSET } from "../../home/edge";

export * from "../../../features/threads/thread-list-v2-row-appearance";

export function getThreadListV2NewBranchMenuTitle(
  _branch: string,
): ReturnType<typeof Upstream.getThreadListV2NewBranchMenuTitle> {
  return "New Cell on branch";
}

export const THREAD_LIST_V2_ROW_CONTENT_CLASS_NAME = "pl-3 pr-4 py-3";
export const THREAD_LIST_V2_ROW_DIVIDERS = false;

/** A card: inset from the screen's edges, apart from the next, its corners round; a swipe stays inside it. */
const CARD = {
  marginHorizontal: ROW_INSET,
  marginBottom: 8,
  borderRadius: 20,
  overflow: "hidden",
} satisfies ViewStyle;

/** Sidebar rows put the 2 pt gap outside the pill, keeping the same row height while letting a selected row's light fill it edge-to-edge. */
const SIDEBAR_CONTAINER = {
  ...Upstream.THREAD_LIST_V2_SIDEBAR_ROW_CONTAINER_STYLE,
  marginVertical: 2,
} satisfies ViewStyle;

export function getThreadListV2RowAppearance(
  theme: MobileThemeVariables,
  sidebarPane: boolean,
  selected: boolean,
): ReturnType<typeof Upstream.getThreadListV2RowAppearance> {
  const kept = Upstream.getThreadListV2RowAppearance(theme, sidebarPane, selected);
  if (sidebarPane) {
    return {
      ...kept,
      cardStyle: kept.cardStyle ? { ...kept.cardStyle, paddingVertical: 8 } : kept.cardStyle,
      swipeContainerStyle: SIDEBAR_CONTAINER,
    };
  }
  const card = theme["--color-grouped-card"];
  return {
    ...kept,
    className: "bg-grouped-card",
    swipeContainerStyle: CARD,
    swipeBackgroundColor: card,
    providerIconSurfaceColor: card,
  };
}
