// Replaces `@legendapp/list/keyboard` (`substitutes.cjs`): a chat starts at its top and follows
// its end once it fills the screen (`stemcells/docs/motion.md`), and the feed's scroll view is
// handed in by its chat for the send's ghosts (`send/feedScrollRef.ts`).
import { KeyboardAwareLegendList as PackageList } from "@legendapp/list/keyboard";

import { feedScrollRef } from "../../send/feedScrollRef";

export * from "@legendapp/list/keyboard";

// Upstream anchors a chat's first message at the top with a spacer below it; ours is there
// already. The spacer lands a commit after the rows it pads, and the end follow between them
// moves the message as a row under it grows.
export const KeyboardAwareLegendList: typeof PackageList = ({ anchoredEndSpace: _, ...props }) => (
  <PackageList
    {...props}
    alignItemsAtEnd={false}
    refScrollView={feedScrollRef(props.dataKey, props.refScrollView)}
  />
);
