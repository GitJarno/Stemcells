// Replaces `@legendapp/list/keyboard` (`substitutes.cjs`): a chat starts at its top and follows
// its end once it fills the screen (`stemcells/docs/motion.md`), and the feed's scroll view and
// readiness are handed in by its chat for the send's ghosts (`send/feedScrollRef.ts`).
import { useRef, useState } from "react";
import { KeyboardAwareLegendList as PackageList } from "@legendapp/list/keyboard";

import { feedReady, feedScrollRef } from "../../send/feedScrollRef";

export * from "@legendapp/list/keyboard";

/** Whether content this tall stands inside a list this tall below its top inset, once measured. */
const fitsScreen = (room: { content: number; viewport: number; top: number }) =>
  room.viewport > 0 && room.content > 0 && room.content + room.top <= room.viewport;

// Upstream anchors a chat's first message at the top with a spacer below it; ours is there
// already. The spacer lands a commit after the rows it pads, and the end follow between them
// moves the message as a row under it grows.
function ChatList<ItemT>({ anchoredEndSpace, ...props }: Parameters<typeof PackageList<ItemT>>[0]) {
  const { dataKey, onContentSizeChange, onLayout } = props;
  // A chat that fits its screen has nothing above to keep in place, and holding its rows there
  // moved it a frame and back as a reply's rows measured in: it holds them once it outgrows it,
  // and until it has measured, as upstream's does.
  const [fits, setFits] = useState(false);
  const room = useRef({ content: 0, viewport: 0 });
  const measured = () =>
    setFits(fitsScreen({ ...room.current, top: props.contentInset?.top ?? 0 }));
  return (
    <PackageList
      {...props}
      alignItemsAtEnd={false}
      maintainVisibleContentPosition={fits ? false : props.maintainVisibleContentPosition}
      {...(fits || anchoredEndSpace === undefined ? {} : { anchoredEndSpace })}
      onContentSizeChange={(width: number, height: number) => {
        onContentSizeChange?.(width, height);
        room.current.content = height;
        measured();
      }}
      onLayout={(event) => {
        onLayout?.(event);
        room.current.viewport = event.nativeEvent.layout.height;
        measured();
      }}
      refScrollView={feedScrollRef(dataKey, props.refScrollView)}
      onReady={feedReady(dataKey, props.onReady)}
    />
  );
}

export const KeyboardAwareLegendList: typeof PackageList = (props) => <ChatList {...props} />;
