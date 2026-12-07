// Replaces `@legendapp/list/keyboard` (`substitutes.cjs`): a chat starts at its top and follows
// its end once it fills the screen; a message sent from here stands at its top with the reply's
// room under it (`stemcells/docs/motion.md`, The send), and the feed's scroll view and readiness
// are handed to its chat for the send's ghosts (`send/feedScrollRef.ts`).
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type Ref,
} from "react";
import { KeyboardAwareLegendList as PackageList } from "@legendapp/list/keyboard";
import type { LegendListRef } from "@legendapp/list/react-native";
import { CHAT_LIST_ANCHOR_OFFSET } from "@t3tools/shared/chatList";
import { Platform, View } from "react-native";
import { KeyboardController, KeyboardEvents } from "react-native-keyboard-controller";

import { useDeviceType } from "../../../native/native-layout-metrics";
import { FAR_SEND, isDipped, isFar, subscribeDips, useFarSend } from "../../send/farSend";
import { feedReady, feedScrollRef } from "../../send/feedScrollRef";
import { launchesNow, type SentMessage, subscribeLaunch, takeLaunch } from "../../send/launch";
import { needsTurnGap, sentMessageOf } from "../sentRows";
import {
  expectedPin,
  freePin,
  keyboardSettled,
  movedPin,
  PIN_TURN_GAP,
  pinBarOffset,
  pinFree,
  pinHeld,
  pinOf,
  pinSpacer,
  pinTo,
  sayPinSpace,
  sendClosing,
  spaceOf,
  standOf,
  subscribePins,
  unpin,
  watchPin,
} from "../../send/pin";

export * from "@legendapp/list/keyboard";

/** Whether content this tall stands inside a list this tall below its top inset, once measured. */
const fitsScreen = (room: { content: number; viewport: number; top: number }) =>
  room.viewport > 0 && room.content > 0 && room.content + room.top <= room.viewport;

const handOn = <T,>(ref: Ref<T> | undefined, node: T | null) => {
  if (typeof ref === "function") ref(node);
  else if (ref) ref.current = node;
};

/** Further than this from its end (px), the feed glides there; nearer, it is put there. */
const FAR = 40;

/** What a list's handle reads when it is asked for its end, and its own scroll to its end. */
interface Live {
  readonly dataKey: unknown;
  readonly inset: number;
  readonly under: { readonly get: () => number } | undefined;
  readonly viewport: number;
}
const lives = new WeakMap<LegendListRef, Live>();

// A send takes the keyboard down (`sendClosing`) until it is down, or comes up again.
KeyboardEvents.addListener("keyboardDidHide", keyboardSettled);
KeyboardEvents.addListener("keyboardWillShow", keyboardSettled);

/** The list's own scrolls, as they were before its handle was made ours, and its end told anew. */
interface Own {
  readonly toEnd: LegendListRef["scrollToEnd"];
  readonly toOffset: LegendListRef["scrollToOffset"];
  readonly endNow: () => void;
}
const owns = new WeakMap<LegendListRef, Own>();

/** A jump to a row the person asked for (upstream's jump to a message) goes through these. */
const JUMPS = ["scrollToIndex", "scrollToItem", "scrollIndexIntoView", "scrollItemIntoView"];

type Insets = { readonly bottom?: number } | null | undefined;

/**
 * The scroll view reports its insets, a pinned message's room among them, frames after the list
 * changed that room, and the list takes the larger for its end. No report says more than `most`
 * (null leaves one alone), and the returned call tells the list the moment the room changes.
 */
function freshEnd(list: LegendListRef, most: () => number | null): () => void {
  const handle = list as unknown as Record<string, unknown>;
  const owns: Record<string, (inset: Insets, ...rest: Array<unknown>) => unknown> = {};
  let last: Insets = null;
  for (const name of ["reportContentInset", "reportContentInsetForScrollInternal"]) {
    const own = handle[name];
    if (typeof own !== "function") continue;
    owns[name] = (inset, ...rest) => own.call(list, inset, ...rest);
    handle[name] = (inset: Insets, ...rest: Array<unknown>) => {
      const now = inset?.bottom === undefined ? null : most();
      last = now === null || inset!.bottom! <= now ? inset : { ...inset, bottom: now };
      return owns[name]!(last, ...rest);
    };
  }
  return () => {
    const now = most();
    // Without following: the room changed because rows did, and the list scrolls for those itself.
    if (now !== null && last?.bottom !== undefined && last.bottom !== now) {
      last = { ...last, bottom: now };
      owns.reportContentInsetForScrollInternal?.(last);
    }
  };
}

/** Makes the list's handle ours: its end is told fresh, a dip keeps upstream's scroll out, and a jump frees the pin. */
function ours(node: LegendListRef): Own {
  const endNow = freshEnd(node, () => {
    const now = lives.get(node);
    const space = now ? spaceOf(now.dataKey) : null;
    // With the keyboard up the scroll view's inset is the keyboard's to say, but not while a
    // send takes it down: the reports then fall to the room frames behind the rows, and a row
    // measuring meanwhile sent the feed to an end that far too low.
    const keyboard = sendClosing(now?.dataKey) ? 0 : KeyboardController.state().height;
    if (!now || space === null || keyboard !== 0) return null;
    return now.inset + Math.min(now.viewport, Math.max(space, now.under?.get() ?? 0));
  });
  const toEnd = node.scrollToEnd;
  const toOffset = node.scrollToOffset;
  // Upstream scrolls to the end as a send's keyboard closes: a dipped feed is put there.
  node.scrollToEnd = (options) =>
    isDipped(lives.get(node)?.dataKey) ? Promise.resolve() : toEnd.call(node, options);
  const handle = node as unknown as Record<string, unknown>;
  for (const name of JUMPS) {
    const jump = handle[name];
    if (typeof jump !== "function") continue;
    handle[name] = (...asked: Array<unknown>) => {
      freePin(lives.get(node)?.dataKey);
      return jump.call(node, ...asked);
    };
  }
  return {
    toEnd: (options) => toEnd.call(node, options),
    toOffset: (options) => toOffset.call(node, options),
    endNow,
  };
}

// Upstream anchors a chat's first message at the top with a spacer below it; ours is there
// already. The spacer lands a commit after the rows it pads, and the end follow between them
// moves the message as a row under it grows.
function ChatList<ItemT>({
  anchoredEndSpace,
  ref: handed,
  ...props
}: Parameters<typeof PackageList<ItemT>>[0]) {
  const { data, dataKey, keyExtractor, onContentSizeChange, onLayout } = props;
  // A chat that fits its screen has nothing above to keep in place, and holding its rows there
  // moved it a frame and back as a reply's rows measured in: it holds them once it outgrows it,
  // and until it has measured, as upstream's does.
  const [fits, setFits] = useState(false);
  const [viewport, setViewport] = useState(0);
  const room = useRef({ content: 0, viewport: 0 });
  const measured = () =>
    setFits(fitsScreen({ ...room.current, top: props.contentInset?.top ?? 0 }));
  // While a tall chat follows its end, its end is what holds still. Holding the rows on screen
  // too took a reply's new row at its kind's average size, often a whole reply, and scrolled to
  // that end for a frame before the row measured. Once the person scrolls back, rows hold.
  const [list, setList] = useState<LegendListRef | null>(null);
  const [endNow, setEndNow] = useState<(() => void) | null>(null);
  const under = props.contentInsetEndAdjustment;
  const inset = props.contentInset?.bottom ?? 0;
  const attach = useCallback(
    (node: LegendListRef | null) => {
      // Once a handle: a ref handed in anew attaches the same list again.
      if (node && !owns.has(node)) owns.set(node, ours(node));
      const fresh = node ? (owns.get(node)?.endNow ?? null) : null;
      setEndNow(() => fresh);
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
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The list's handle is asked for its end long after the render that attached it: what it reads then is kept beside it.
  useLayoutEffect(() => {
    if (list) lives.set(list, { dataKey, inset, under, viewport });
  }, [list, dataKey, inset, under, viewport]);
  const follow = props.maintainScrollAtEnd;
  // The list sizes an undrawn row by its kind's average, so a turn's new rows moved every undrawn
  // row above and the scroll caught up frames later, a blank flash. Rows that come in while the
  // chat is open are kinds of their own: they say nothing of the rows it opened with.
  const [opened, setOpened] = useState<{ key: unknown; rows: ReadonlySet<string> } | null>(null);
  if (data !== undefined && data.length > 0 && keyExtractor && opened?.key !== dataKey)
    setOpened({ key: dataKey, rows: new Set(data.map(keyExtractor)) });
  // From the first row the chat did not open with, after one it did: a row that comes and goes
  // under one name (a turn's live row) is among the rows it opened with, and among every later
  // turn's too, and earlier rows loaded above them are no turn's new rows.
  let newFrom = Infinity;
  if (data !== undefined && keyExtractor !== undefined && opened) {
    const rows = opened.rows;
    const known = (index: number) => rows.has(keyExtractor(data[index]!, index));
    let first = 0;
    while (first < data.length && !known(first)) first += 1;
    while (first < data.length && known(first)) first += 1;
    newFrom = first;
  }
  const ownType = props.getItemType;
  // The message the person just sent here stands at the top, the room for its reply under it:
  // upstream's spacer, which it keeps to a chat's first message, under every send. Upstream hands
  // the bar's height as the scroll indicator's inset, and stands its own first message this far
  // under it.
  const pinnedId = useSyncExternalStore(subscribePins, () => pinOf(dataKey));
  // The composer says a send is on its way (`expectPin`), flown or not; the next message of the
  // person's own to come into these rows is the one: no clock is compared, and no row need draw.
  const expecting = useSyncExternalStore(subscribePins, () => expectedPin(dataKey));
  let newest: SentMessage | null = null;
  if ((expecting !== null || sending) && data !== undefined) {
    for (let index = data.length - 1; index >= 0 && newest === null; index -= 1)
      newest = sentMessageOf(data[index]);
  }
  const newestId = newest?.id ?? null;
  const [awaited, setAwaited] = useState<{ send: number; before: string | null } | null>(null);
  if (expecting !== null && awaited?.send !== expecting)
    setAwaited({ send: expecting, before: newestId });
  const come =
    expecting !== null && awaited?.send === expecting && newestId !== awaited.before
      ? newestId
      : null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The pin lives outside this list, for the hold on the UI thread to read.
  useEffect(() => {
    if (come !== null && typeof dataKey === "string") pinTo(dataKey, come);
  }, [come, dataKey]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A message sent while the person reads further up is under the screen, where the list draws no row to take its send's flight: the newest of the feed's rows does.
  useEffect(() => {
    if (
      sending &&
      newest !== null &&
      (awaited === null || expecting === null || newest.id !== awaited.before)
    ) {
      takeLaunch(newest, undefined, typeof dataKey === "string" ? dataKey : undefined);
    }
  }, [newest, sending, awaited, expecting, dataKey]);
  const dipped = useSyncExternalStore(subscribeDips, () => isDipped(dataKey));
  const [pinnedBefore, setPinnedBefore] = useState(pinnedId);
  if (!sending && !dipped && pinnedBefore !== pinnedId) setPinnedBefore(pinnedId);
  const drawn = useSyncExternalStore(
    subscribePins,
    () => typeof dataKey === "string" && standOf(dataKey) !== null,
  );
  useFarSend({
    threadKey: dataKey,
    sending,
    far: () => !!list && isFar(list.getState().distanceFromEnd, room.current.viewport),
    // Put a short run before its end and scrolled the rest: iOS brings back a bar it slid away
    // for reading back only as the feed scrolls on, and the feed comes back moving, as it does
    // under a send made at its end.
    place: () => {
      if (!list) return;
      const { scroll, distanceFromEnd } = list.getState();
      const own = owns.get(list);
      void own?.toOffset({
        offset: Math.max(0, scroll + distanceFromEnd - FAR_SEND.run),
        animated: false,
      });
      void own?.toEnd({ animated: true });
    },
    drawn: drawn && pinnedId !== pinnedBefore,
  });
  const device = useDeviceType();
  const top =
    (props.scrollIndicatorInsets?.top ?? 0) +
    pinBarOffset(device, Platform.OS, CHAT_LIST_ANCHOR_OFFSET);
  let pinIndex = -1;
  if (pinnedId !== null && keyExtractor !== undefined && data !== undefined) {
    // The newest message is at the end, or near it.
    pinIndex = data.length - 1;
    while (pinIndex >= 0 && keyExtractor(data[pinIndex]!, pinIndex) !== pinnedId) pinIndex -= 1;
  }
  const lead =
    pinIndex > 0 && data !== undefined && needsTurnGap(data, pinIndex, ownType) ? PIN_TURN_GAP : 0;
  const spacer = pinSpacer(pinIndex, viewport, top, lead);
  const pin = spacer && {
    ...spacer,
    onSizeChanged: (space: number) => {
      sayPinSpace(dataKey, space);
      endNow?.();
    },
  };
  // By its figures: the spacer is a new object each render where no compiler keeps it.
  const pinned = spacer !== null;
  const pinAt = spacer?.anchorIndex ?? -1;
  const pinTop = spacer?.anchorOffset ?? 0;
  const pinMost = spacer?.anchorMaxSize ?? 0;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Says where the list stands its pinned message, from the list's own events, to the hold on the UI thread (`send/PinHold.ts`).
  useEffect(() => {
    if (!pinned) return sayPinSpace(dataKey, null);
    if (list === null) return;
    const done = watchPin(dataKey, list, {
      anchorIndex: pinAt,
      anchorOffset: pinTop,
      anchorMaxSize: pinMost,
    });
    const unlisten = list.getState().listen("lastPositionUpdate", () => movedPin(dataKey));
    return () => {
      unlisten();
      done();
    };
  }, [list, dataKey, pinned, pinAt, pinTop, pinMost]);
  // While the pinned message's turn fits the screen the feed stands still under the hold, whose
  // undoing of the list's stray scrolls the list takes for the person scrolling back: its rows
  // are held only once a finger has moved the feed, as each change of holding lays the feed out
  // again from estimates, a blank frame.
  const roomLeft = useSyncExternalStore(
    subscribePins,
    () => typeof dataKey === "string" && (standOf(dataKey)?.space ?? 0) > 0,
  );
  const free = useSyncExternalStore(subscribePins, () => pinFree(dataKey));
  const still = pinned && roomLeft && !free;
  // The feed has stood at this pin once it has followed its end with it.
  const [arrived, setArrived] = useState<string | null>(null);
  if (pinned && following && arrived !== pinnedId) setArrived(pinnedId);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The list stops following its end outside React: when a message is pinned from further up, when the hold undoes a scroll of the list's own, and when somebody scrolls with no finger on the feed.
  useEffect(() => {
    if (!pinned || free || list === null || following) return;
    if (!follow || isDipped(dataKey)) return;
    const far = list.getState().distanceFromEnd > FAR;
    // On its way to a message just pinned, the feed is brought, moving when it was off its end:
    // iOS returns a bar it slid away only to a feed that scrolls on. A send that flies none
    // (Reduce Motion, a file alone) dips nothing, so it is put a short run before its end first.
    if (arrived !== pinnedId) {
      const { scroll, distanceFromEnd } = list.getState();
      if (far && !sending && distanceFromEnd > FAR_SEND.run)
        void owns.get(list)?.toOffset({
          offset: scroll + distanceFromEnd - FAR_SEND.run,
          animated: false,
        });
      return void owns.get(list)?.toEnd({ animated: far });
    }
    // Only while the list follows its end does it place rows and scroll in one frame, so a feed
    // the hold kept by its place follows again.
    if (!far && pinHeld(dataKey)) return void owns.get(list)?.toEnd({ animated: false });
    // Moved by no hold and with no finger down (the status bar's tap, VoiceOver, a jump to a
    // row): the feed is theirs.
    freePin(dataKey);
  }, [dataKey, following, list, pinned, pinnedId, arrived, free, follow, sending]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A chat left pins nothing when it is opened again: it shows its end.
  useEffect(() => () => unpin(dataKey), [dataKey]);
  const ownRenderItem = props.renderItem;
  const wrappedRenderItem = useCallback(
    (info: Parameters<NonNullable<typeof ownRenderItem>>[0]) => {
      const rendered = ownRenderItem?.(info);
      if (rendered == null || data === undefined || !needsTurnGap(data, info.index, ownType)) {
        return rendered;
      }
      return <View style={{ paddingTop: PIN_TURN_GAP }}>{rendered}</View>;
    },
    [ownRenderItem, data, ownType],
  );
  const renderItem = ownRenderItem === undefined ? undefined : wrappedRenderItem;
  return (
    <PackageList
      {...props}
      {...(renderItem === undefined ? {} : { renderItem })}
      ref={attach}
      {...(ownType === undefined
        ? {}
        : {
            getItemType: (item: ItemT, index: number) => {
              const kind = ownType(item, index);
              return index >= newFrom ? (`${String(kind)}:new` as typeof kind) : kind;
            },
          })}
      alignItemsAtEnd={false}
      maintainScrollAtEnd={
        sending && typeof follow === "object" ? { ...follow, animated: true } : follow
      }
      maintainVisibleContentPosition={
        fits || following || still ? false : props.maintainVisibleContentPosition
      }
      {...(pin !== null
        ? { anchoredEndSpace: pin }
        : fits || anchoredEndSpace === undefined
          ? {}
          : { anchoredEndSpace })}
      onContentSizeChange={(width: number, height: number) => {
        onContentSizeChange?.(width, height);
        room.current.content = height;
        measured();
      }}
      onLayout={(event) => {
        onLayout?.(event);
        room.current.viewport = event.nativeEvent.layout.height;
        setViewport(room.current.viewport);
        measured();
      }}
      onScrollBeginDrag={(event) => {
        props.onScrollBeginDrag?.(event);
        freePin(dataKey);
      }}
      refScrollView={feedScrollRef(dataKey, props.refScrollView)}
      onReady={feedReady(dataKey, props.onReady)}
    />
  );
}

export const KeyboardAwareLegendList: typeof PackageList = (props) => <ChatList {...props} />;
