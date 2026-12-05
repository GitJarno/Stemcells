// Replaces `features/threads/thread-row-emphasis.ts` (`substitutes.cjs`): no Cell's card fades. T3
// dims a busy row's card to 55% so finished ones stand out; here a flying Cell's row wears its
// light instead. Its title's weight follows the shared rule, as on the Mac.
import type * as Upstream from "../../../features/threads/thread-row-emphasis";

export const shouldFadeThreadRow: typeof Upstream.shouldFadeThreadRow = () => false;
