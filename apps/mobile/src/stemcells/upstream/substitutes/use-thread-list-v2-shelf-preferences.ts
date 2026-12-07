// Replaces `features/threads/use-thread-list-v2-shelf-preferences.ts` (`substitutes.cjs`): on
// the home's tabs every shelf is open except Settled, which opens only while Settled is active
// (`StagePageContext`). T3's manual arranging stays off; elsewhere the person's choice stands.
import { use, useEffect, useState } from "react";

import * as Upstream from "../../../features/threads/use-thread-list-v2-shelf-preferences";
import { HomeStageContext, StagePageContext } from "../../home/state";

export * from "../../../features/threads/use-thread-list-v2-shelf-preferences";

const noop = () => undefined;
/** Past `StagePages`'s 200 ms fade-out so Settled keeps its rows until off screen, then releases them. */
const LEAVE_SETTLED_MS = 250;

export function useThreadListV2ShelfPreferences(): ReturnType<
  typeof Upstream.useThreadListV2ShelfPreferences
> {
  const kept = Upstream.useThreadListV2ShelfPreferences();
  const stage = use(HomeStageContext);
  const page = use(StagePageContext);
  const settledActive = stage === "asleep" && (page === null ? true : page.active);
  const [settledExpanded, setSettledExpanded] = useState(settledActive);
  if (settledActive && !settledExpanded) setSettledExpanded(true);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Collapses the settled shelf once the stage's fade-out finishes so an inactive `<Kept>` stage never pages through older settled threads off screen.
  useEffect(() => {
    if (settledActive || !settledExpanded) return;
    const timer = setTimeout(() => setSettledExpanded(false), LEAVE_SETTLED_MS);
    return () => clearTimeout(timer);
  }, [settledActive, settledExpanded]);
  if (stage === null) return kept;
  return {
    ...kept,
    workingShelfEnabled: true,
    workingShelfExpanded: true,
    // Open only while Settled is active (and during its fade-out): when `<Kept>` freezes props
    // off screen, an open shelf sees a stuck row count and pages through every older settled Cell.
    settledShelfExpanded: settledExpanded,
    snoozedShelfExpanded: true,
    toggleWorkingShelf: noop,
    toggleSettledShelf: noop,
    toggleSnoozedShelf: noop,
  };
}
