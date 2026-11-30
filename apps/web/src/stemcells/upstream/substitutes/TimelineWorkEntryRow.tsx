// Replaces `components/chat/TimelineWorkEntryRow.tsx` (`plugin.ts`): a turn that failed while its
// disk is full says so, with Free space, where upstream says "Provider error" (`disk/DiskFullRow.tsx`);
// other rows stay upstream's. A picture a tool read or made is a still tile (`media/StillImage.tsx`).
import { ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE } from "@t3tools/contracts";
import { type ComponentProps, memo, use } from "react";

import {
  SimpleWorkEntryRow as UpstreamSimpleWorkEntryRow,
  ViewedImagesTimelineRow as UpstreamViewedImagesTimelineRow,
} from "../../../components/chat/TimelineWorkEntryRow";
import { TimelineRowCtx } from "../../../components/chat/timelineRowContext";
import { DiskFullRow } from "../../disk/DiskFullRow";
import { StillBoxScope } from "../../media/StillImage";

export * from "../../../components/chat/TimelineWorkEntryRow";

export function ViewedImagesTimelineRow(
  props: ComponentProps<typeof UpstreamViewedImagesTimelineRow>,
) {
  return (
    <StillBoxScope value="tile">
      <UpstreamViewedImagesTimelineRow {...props} />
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
