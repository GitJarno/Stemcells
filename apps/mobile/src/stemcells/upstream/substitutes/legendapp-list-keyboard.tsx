// Replaces `@legendapp/list/keyboard` (`substitutes.cjs`): a chat starts at its top and follows
// its end once it fills the screen, gliding there while a send of its own flies
// (`stemcells/docs/motion.md`), and the feed's scroll view and readiness are handed in by its chat
// for the send's ghosts (`send/feedScrollRef.ts`).
import { useCallback, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { KeyboardAwareLegendList as PackageList } from "@legendapp/list/keyboard";
import type { LegendListRef } from "@legendapp/list/react-native";

import { feedReady, feedScrollRef } from "../../send/feedScrollRef";
import { launchesNow, subscribeLaunch } from "../../send/launch";

export * from "@legendapp/list/keyboard";

/** Whether content this tall stands inside a list this tall below its top inset, once measured. */
const fitsScreen = (room: { content: number; viewport: number; top: number }) =>
  room.viewport > 0 && room.content > 0 && room.content + room.top <= room.viewport;

const handOn = <T,>(ref: Ref<T> | undefined, node: T | null) => {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
};

// Upstream anchors a chat's first message at the top with a spacer below it; ours is there
// already. The spacer lands a commit after the rows it pads, and the end follow between them
// moves the message as a row under it grows.
function ChatList<ItemT>({
  anchoredEndSpace,
  ref: handed,
  ...props
}: Parameters<typeof PackageList<ItemT>>[0]) {
  const { dataKey, onContentSizeChange, onLayout } = props;
  // A chat that fits its screen has nothing above to keep in place, and holding its rows there
  // moved it a frame and back as a reply's rows measured in: it holds them once it outgrows it,
  // and until it has measured, as upstream's does.
  const [fits, setFits] = useState(false);
  const room = useRef({ content: 0, viewport: 0 });
  const measured = () =>
    setFits(fitsScreen({ ...room.current, top: props.contentInset?.top ?? 0 }));
  // While a tall chat follows its end, its end is what holds still. Holding the rows on screen
  // too took a reply's new row at its kind's average size, often a whole reply, and scrolled to
  // that end for a frame before the row measured. Once the person scrolls back, rows hold.
  const [list, setList] = useState<LegendListRef | null>(null);
  const attach = useCallback(
    (node: LegendListRef | null) => {
      setList(node);
      handOn(handed, node);
    },
    [handed],
  );
  const listen = useCallback(
    (notify: () => void) => (list ? list.getState().listen("isFollowingEnd", notify) : () => {}),
    [list],
  );
  const following = useSyncExternalStore(
    listen,
    () => !!props.maintainScrollAtEnd && !!list?.getState().isFollowingEnd,
  );
  // The person's own message comes in at the end as they send: the chat glides up to take it, as
  // the send's ghosts fly there, where a reply's rows are followed at once, as they stream.
  const sending = useSyncExternalStore(subscribeLaunch, () =>
    launchesNow().some((made) => made.threadKey === dataKey),
  );
  const follow = props.maintainScrollAtEnd;
  return (
    <PackageList
      {...props}
      ref={attach}
      alignItemsAtEnd={false}
      maintainScrollAtEnd={
        sending && typeof follow === "object" ? { ...follow, animated: true } : follow
      }
      maintainVisibleContentPosition={
        fits || following ? false : props.maintainVisibleContentPosition
      }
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
