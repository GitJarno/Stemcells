// The home's foot on the iPhone Duo is one bar: the stages, and the search as a round button
// beside them (`SearchButton.tsx`). T3's field stands in the bar's place only while the search
// is open, handed over at T3's seam (`features/layout/workspace/WorkspaceToolbar.tsx`). Pure:
// T3's toolbar reads it too.

interface SearchTab {
  readonly query: string;
  readonly searchMode: "resting" | "active" | "expanded";
}

/** The round button, points across. */
export const SEARCH_BUTTON = 44;
/** Between the stages' pill and the button. */
export const BAR_GAP = 8;
/** How far over the bar's foot T3's own pill would stand, centred on the taller button: the bar's row hangs this far under it. */
export const BAR_LIFT = 4;

/** The home's foot: no bar of ours, the stages with the button, or the search in their place. */
export type FootBar = "none" | "resting" | "searching";

/** Whether a list's foot is one bar: the home's, where T3 stands its search at the foot (the Duo beside its rail). */
export function oneBarFoot(searchAtFoot: boolean, tabName: string): boolean {
  return searchAtFoot && tabName === "threads";
}

/**
 * Whether the search is open: its field is held, or holds words. A field let go with nothing in
 * it is shut however it was let go: iOS's own close button may only blur it, which T3 keeps as
 * `expanded`, and with the rail's button gone nothing else would bring the stages back.
 */
export function searchOpen(tab: SearchTab): boolean {
  return tab.searchMode === "active" || tab.query.trim() !== "";
}

/** The home's foot, from where T3 stands its search and the home's own search; none outside the workspace. */
export function footBar(searchAtFoot: boolean, tab: SearchTab | undefined): FootBar {
  if (tab === undefined || !oneBarFoot(searchAtFoot, "threads")) return "none";
  return searchOpen(tab) ? "searching" : "resting";
}

/** Whether T3's toolbar hands UIKit the search's field: off the one bar always, on it while open. */
export function searchStands(searchAtFoot: boolean, tabName: string, tab: SearchTab): boolean {
  return !oneBarFoot(searchAtFoot, tabName) || searchOpen(tab);
}
