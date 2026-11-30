// Replaces `@legendapp/list/keyboard` (`substitutes.cjs`): a chat starts at its top and follows
// its end once it fills the screen (`stemcells/docs/motion.md`), and the feed's scroll view is
// handed in by its chat for the send's ghosts (`send/feedScrollRef.ts`).
import { KeyboardAwareLegendList as PackageList } from "@legendapp/list/keyboard";

import { feedScrollRef } from "../../send/feedScrollRef";

export * from "@legendapp/list/keyboard";

export const KeyboardAwareLegendList: typeof PackageList = (props) => (
  <PackageList
    {...props}
    alignItemsAtEnd={false}
    refScrollView={feedScrollRef(props.dataKey, props.refScrollView)}
  />
);
