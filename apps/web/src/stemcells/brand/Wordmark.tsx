import { WORDMARK, WORDMARK_VIEW_BOX } from "../../../../../stemcells/brand/mark.ts";
import { OPENING_MOTION } from "../../../../../stemcells/brand/opening.ts";
import { landOpening, useHoldOpening } from "../opening/handle";
import { useAllEnvironmentShellsBootstrapped } from "../upstream/opening";

// The wordmark, `stemcells`, where upstream draws the T3 logo beside "Code".
// Outfit's outlines from `stemcells/brand`, in the place's own colour; the
// link around it carries the name for assistive tech.

/** The sidebar's top-left, where the opening's word lands once the sidebar has its rows. */
export function SidebarWordmark() {
  // Each saved machine's Cells, kept or sent: only a machine with none kept waits, and not long.
  useHoldOpening("shells", !useAllEnvironmentShellsBootstrapped(), OPENING_MOTION.network);
  return (
    <svg
      aria-hidden
      ref={landOpening}
      data-opening-landing
      className="block h-[13px] w-auto shrink-0"
      viewBox={WORDMARK_VIEW_BOX}
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d={WORDMARK} fill="currentColor" />
    </svg>
  );
}
