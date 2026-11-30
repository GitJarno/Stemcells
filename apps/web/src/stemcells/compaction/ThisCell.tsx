import { CONTEXT, CONTEXT_TIDIES, contextFull } from "../../../../../stemcells/words/machines.ts";
import type { CellRef } from "../tabs/layout";
import { useCellContextWindow } from "../upstream/compaction";
import { towardCompaction } from "./meter";

/**
 * What stands first in the card a chat's ring opens: the Cell's context, filling toward where it
 * tidies itself (its label says so to a screen reader). Nothing until the chat's provider has
 * said how much it holds.
 */
export function ThisCell(props: { cell: CellRef }) {
  const usage = useCellContextWindow(props.cell);
  const used = usage === null ? null : towardCompaction(usage).usedPercentage;
  if (used === null) return null;
  const full = Math.round(used);
  return (
    <section data-stemcells-plans-plan="" data-current="">
      <ul>
        <li
          data-stemcells-plans-row=""
          aria-label={`${CONTEXT}: ${contextFull(full)}. ${CONTEXT_TIDIES}`}
        >
          <span data-stemcells-plans-label="">{CONTEXT}</span>
          <span data-stemcells-plans-when="" />
          <span data-stemcells-plans-used="">{contextFull(full)}</span>
          <span data-stemcells-plans-bar="">
            {full > 0 ? <i style={{ width: `${full}%`, background: "var(--sc-dim)" }} /> : null}
          </span>
        </li>
      </ul>
    </section>
  );
}
