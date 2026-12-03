// What a home card reads of the phone's "Thread rows" setting: whether its rows are laid out as T3
// ships them, which our card stands in for. A layout the person arranged draws T3's lines.
// `rowLayout.contract.test.ts` pins it.

import {
  isDefaultSidebarRowLayout,
  MOBILE_DEFAULT_STORED_LAYOUT,
  resolveSidebarRowLayout,
  type SidebarRowLayout,
} from "@t3tools/client-runtime/thread-row-layout";

export type { SidebarRowLayout };

const SHIPPED = resolveSidebarRowLayout({}, MOBILE_DEFAULT_STORED_LAYOUT);

/**
 * Whether the rows are laid out as T3 ships them. A hidden item draws nothing, so the hidden line
 * never counts: the phone's list hides terminals itself, after the rest (`useThreadRowLayout`).
 */
export function isDefaultRowLayout(layout: SidebarRowLayout): boolean {
  return isDefaultSidebarRowLayout(
    { ...layout, hidden: SHIPPED.hidden },
    MOBILE_DEFAULT_STORED_LAYOUT,
  );
}
