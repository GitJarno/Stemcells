// Replaces `components/chat/TimelineWorkEntryRow.tsx` (`plugin.ts`): a turn that failed while its
// disk is full says so, with Free space, where upstream says "Provider error" (`disk/DiskFullRow.tsx`);
// other rows stay upstream's. A picture a tool read or made is a still tile (`media/StillImage.tsx`),
// and the pictures a Cell viewed together a sheet of them filling the row (`media/sheet.css`).
import { ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE } from "@t3tools/contracts";
import { type ComponentProps, type CSSProperties, memo, use } from "react";

import {
  SimpleWorkEntryRow as UpstreamSimpleWorkEntryRow,
  ViewedImagesTimelineRow as UpstreamViewedImagesTimelineRow,
} from "../../../components/chat/TimelineWorkEntryRow";
import { TimelineRowCtx } from "../../../components/chat/timelineRowContext";
import { DiskFullRow } from "../../disk/DiskFullRow";
import { StillBoxScope } from "../../media/StillImage";
import { STILL_BOX } from "../../media/stillBox";
import "../../media/sheet.css";

export * from "../../../components/chat/TimelineWorkEntryRow";

const SHEET = {
  display: "contents",
  "--sc-sheet-min": `${STILL_BOX.sheet.minCell}px`,
  "--sc-sheet-gap": `${STILL_BOX.sheet.gap}px`,
} as CSSProperties;

export function ViewedImagesTimelineRow(
  props: ComponentProps<typeof UpstreamViewedImagesTimelineRow>,
) {
  return (
    <StillBoxScope value="tile">
      <div data-stemcells-still-sheet style={SHEET}>
        <UpstreamViewedImagesTimelineRow {...props} />
      </div>
    </StillBoxScope>
  );
}

export const SimpleWorkEntryRow = memo(function SimpleWorkEntryRow(
  props: ComponentProps<typeof UpstreamSimpleWorkEntryRow>,
) {
  const ctx = use(TimelineRowCtx);
  const item = props.workEntry.projectedItem?.item;
  const upstream = (
    <StillBoxScope value="tile">
      <UpstreamSimpleWorkEntryRow {...props} />
    </StillBoxScope>
  );
  if (
    item?.type !== "error" ||
    item.status !== "failed" ||
    item.failure.class === "usage_limit" ||
    item.failure.code === ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE
  ) {
    return upstream;
  }
  return (
    <DiskFullRow
      entryId={props.workEntry.id}
      environmentId={ctx.activeThreadEnvironmentId}
      createdAt={props.workEntry.createdAt}
      timestampFormat={ctx.timestampFormat}
      fallback={upstream}
    />
  );
});
