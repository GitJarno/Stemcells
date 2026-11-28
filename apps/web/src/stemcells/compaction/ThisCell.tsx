import {
  CONTEXT,
  CONTEXT_TIDIES,
  contextFull,
  THIS_CELL,
} from "../../../../../stemcells/words/machines.ts";
import type { CellRef } from "../tabs/layout";
import { useCellContextWindow } from "../upstream/compaction";
import { towardCompaction } from "./meter";

/**
 * What stands first in the card a chat's ring opens: the Cell's context, filling toward
 * where it tidies itself. Nothing until the chat's provider has said how much it holds.
 */
export function ThisCell(props: { cell: CellRef }) {
  const usage = useCellContextWindow(props.cell);
  const used = usage === null ? null : towardCompaction(usage).usedPercentage;
  if (used === null) return null;
  const full = Math.round(used);
  return (
    <>
      <h3>{THIS_CELL}</h3>
      <section data-stemcells-plans-plan="" data-current="">
        <ul>
          <li data-stemcells-plans-row="">
            <span data-stemcells-plans-label="">{CONTEXT}</span>
            <span data-stemcells-plans-when="">{CONTEXT_TIDIES}</span>
            <span data-stemcells-plans-used="">{contextFull(full)}</span>
            <span data-stemcells-plans-bar="">
              {full > 0 ? <i style={{ width: `${full}%`, background: "var(--sc-dim)" }} /> : null}
            </span>
          </li>
        </ul>
      </section>
    </>
  );
}
