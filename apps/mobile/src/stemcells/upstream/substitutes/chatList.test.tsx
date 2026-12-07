import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

// What our list hands the package's, each render: the list's native side can't load in Node.
type Handed = Record<string, unknown> & {
  readonly onLayout: (event: { nativeEvent: { layout: { height: number } } }) => void;
  readonly onContentSizeChange: (width: number, height: number) => void;
  readonly onReady: () => void;
  readonly refScrollView: (node: unknown) => void;
  readonly ref: (node: unknown) => void;
};
const handed: Array<Handed> = [];
vi.mock("@legendapp/list/keyboard", () => ({
  KeyboardAwareLegendList: (props: Handed) => {
    handed.push(props);
    return null;
  },
  useKeyboardChatComposerInset: () => null,
  useKeyboardScrollToEnd: () => null,
}));

const platform = { OS: "ios" };
let deviceType = "phone";
vi.mock("react-native", () => ({
  Platform: platform,
  View: (props: { readonly children?: unknown; readonly style?: unknown }) =>
    props.children ?? null,
}));
vi.mock("../../../native/native-layout-metrics", () => ({
  useDeviceType: () => deviceType,
}));

// The keyboard's native side can't load in Node either: it is down unless a case raises it.
const keyboard = { height: 0 };
const keyboardHeard = new Map<string, () => void>();
vi.mock("react-native-keyboard-controller", () => ({
  KeyboardController: { state: () => keyboard },
  KeyboardEvents: {
    addListener: (name: string, listener: () => void) => void keyboardHeard.set(name, listener),
  },
}));

const { KeyboardAwareLegendList } = await import("./legendapp-list-keyboard");
const { feedDrawn } = await import("../../send/feedScrollRef");
const { endLaunch, launch } = await import("../../send/launch");
const { cancelPin, expectPin, heldPin, PIN_TURN_GAP, pinBarOffset, pinFree, pinOf, sayPinSpace } =
  await import("../../send/pin");
const { isDipped } = await import("../../send/farSend");
const { CHAT_LIST_ANCHOR_OFFSET } = await import("@t3tools/shared/chatList");

const KEY = "env-1:thread-1";
const SPACER = { anchorIndex: 0, anchorOffset: 16 };
const last = () => handed.at(-1)!;
// A list left mounted would draw again at every pin, and be the last one handed anything.
const roots: Array<ReturnType<typeof createRoot>> = [];

function shown(props: Record<string, unknown> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const render = (next: Record<string, unknown> = {}) =>
    act(() =>
      root.render(
        // oxlint-disable-next-line t3code/require-registered-list-scroll -- the package's list is a stub here; only the props handed to it count.
        <KeyboardAwareLegendList
          dataKey={KEY}
          data={[]}
          renderItem={() => null}
          alignItemsAtEnd
          maintainVisibleContentPosition
          anchoredEndSpace={SPACER}
          contentInset={{ top: 100 }}
          {...props}
          {...next}
        />,
      ),
    );
  render();
  /** The list `viewport` tall, holding content `content` tall, as UIKit reports them. */
  const measure = (viewport: number, content: number) =>
    act(() => {
      last().onLayout({ nativeEvent: { layout: { height: viewport } } });
      last().onContentSizeChange(400, content);
    });
  return { render, measure };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  handed.length = 0;
  keyboard.height = 0;
  platform.OS = "ios";
  deviceType = "phone";
});
afterEach(() => {
  act(() => roots.splice(0).forEach((root) => root.unmount()));
  document.body.replaceChildren();
});

it("a chat lays out from its top: its list never holds a short chat at its end", () => {
  shown();
  expect(last().alignItemsAtEnd).toBe(false);
});

it("a chat that fits its screen holds no rows in place and has no spacer under its message", () => {
  const list = shown();
  // Until it has measured, upstream's own.
  expect(last()).toMatchObject({ maintainVisibleContentPosition: true, anchoredEndSpace: SPACER });
  list.measure(800, 300);
  expect(last().maintainVisibleContentPosition).toBe(false);
  expect(last()).not.toHaveProperty("anchoredEndSpace");
});

it("a chat that outgrows its screen holds its rows and keeps the spacer, as upstream's does", () => {
  const list = shown();
  list.measure(800, 300);
  // The top inset is room the content doesn't have.
  list.measure(800, 750);
  expect(last()).toMatchObject({ maintainVisibleContentPosition: true, anchoredEndSpace: SPACER });
  list.measure(800, 650);
  expect(last().maintainVisibleContentPosition).toBe(false);
});

/** A list as LegendList's ref hands it, following its end until told otherwise. */
function followingList() {
  const end = { following: true, notify: () => {} };
  const list = {
    getState: () => ({
      isFollowingEnd: end.following,
      listen: (_signal: string, notify: () => void) => {
        end.notify = notify;
        return () => {};
      },
    }),
  };
  const scrollBack = () =>
    act(() => {
      end.following = false;
      end.notify();
    });
  return { list, scrollBack };
}

it("a tall chat holds no rows in place while it follows its end, and holds them once scrolled back", () => {
  const own = vi.fn();
  const chat = shown({ ref: own, maintainScrollAtEnd: { animated: false } });
  chat.measure(800, 1500);
  expect(last().maintainVisibleContentPosition).toBe(true);
  const { list, scrollBack } = followingList();
  act(() => last().ref(list));
  expect(own).toHaveBeenCalledWith(list);
  expect(last().maintainVisibleContentPosition).toBe(false);
  // The spacer is upstream's, as before.
  expect(last()).toMatchObject({ anchoredEndSpace: SPACER });
  scrollBack();
  expect(last().maintainVisibleContentPosition).toBe(true);
});

it("a chat that isn't following its end, as while it jumps to a message, holds its rows", () => {
  const chat = shown({ maintainScrollAtEnd: false });
  chat.measure(800, 1500);
  act(() => last().ref(followingList().list));
  expect(last().maintainVisibleContentPosition).toBe(true);
});

it("the feed hands its scroll view on to upstream's own ref, the same ref every render", () => {
  const own = vi.fn();
  const list = shown({ refScrollView: own });
  const ref = last().refScrollView;
  list.render();
  expect(last().refScrollView).toBe(ref);
  const scrollView = { getInnerViewRef: () => null };
  act(() => ref(scrollView));
  expect(own).toHaveBeenCalledWith(scrollView);
});

it("says its rows are drawn once the list is ready, until a new view mounts", () => {
  const ready = vi.fn();
  shown({ onReady: ready });
  act(() => last().refScrollView({ getInnerViewRef: () => null }));
  expect(feedDrawn(KEY)).toBe(false);
  act(() => last().onReady());
  expect(ready).toHaveBeenCalledOnce();
  expect(feedDrawn(KEY)).toBe(true);
  act(() => last().refScrollView({ getInnerViewRef: () => null }));
  expect(feedDrawn(KEY)).toBe(false);
});

it("glides to its end while the person's own send flies to it, and follows a reply at once", () => {
  const follow = { animated: false, onDataChange: true };
  shown({ maintainScrollAtEnd: follow });
  expect(last().maintainScrollAtEnd).toBe(follow);
  const send = (threadKey: string) => {
    let id = 0;
    act(() => {
      id = launch({
        threadKey,
        draftKey: threadKey,
        fields: [threadKey],
        text: "Hello",
        look: null,
        editor: null,
        pictures: [],
      }).id;
    });
    return id;
  };
  const elsewhere = send("env-1:thread-2");
  expect(last().maintainScrollAtEnd).toBe(follow);
  const own = send(KEY);
  expect(last().maintainScrollAtEnd).toEqual({ ...follow, animated: true });
  act(() => {
    endLaunch(own);
    endLaunch(elsewhere);
  });
  expect(last().maintainScrollAtEnd).toBe(follow);
});

// Rows as upstream's feed hands them: a reply's, and the person's own message.
const reply = (id: string) => ({ type: "work", id });
// A message is a send's own only if made after it: no clock is read to say so.
const LATER = "2999-01-01T00:00:00.000Z";
const said = (id: string, text: string, createdAt = LATER) => ({
  type: "message",
  id,
  message: { id, role: "user", text, createdAt },
});
const feed = {
  keyExtractor: (row: { id: string }) => row.id,
  getItemType: (row: { type: string }) => row.type,
  scrollIndicatorInsets: { top: 60 },
  maintainScrollAtEnd: { animated: false, onDataChange: true },
};
const sent = (text: string) =>
  launch({
    threadKey: KEY,
    draftKey: KEY,
    fields: [KEY],
    text,
    look: null,
    editor: null,
    pictures: [],
  });

const assistant = (id: string, extra: Record<string, unknown> = {}) => ({
  type: "message",
  id,
  message: {
    id,
    role: "assistant",
    text: "Done.",
    createdAt: "2020-01-01T00:00:00.000Z",
    ...extra,
  },
});

it("stands the message just sent at the top, under the bar, with the reply's room below it", () => {
  const rows = [said("m1", "Earlier", "2020-01-01T00:00:00.000Z"), assistant("a1")];
  const list = shown({ ...feed, data: rows });
  list.measure(600, 2000);
  let id = 0;
  act(() => {
    expectPin(KEY);
    id = sent("Hello").id;
  });
  // The earlier message is no send of this one: nothing is pinned until the new row comes.
  expect(last().anchoredEndSpace).toBe(SPACER);
  list.render({ data: [...rows, said("m2", "Hello"), reply("r2")] });
  const top = 60 + pinBarOffset("phone", "ios", CHAT_LIST_ANCHOR_OFFSET);
  expect(last().anchoredEndSpace).toMatchObject({
    anchorIndex: 2,
    anchorOffset: top,
    anchorMaxSize: Math.round((600 - top) / 2),
  });
  act(() => endLaunch(id));
});

it("tucks a tight mid-turn predecessor behind the Duo pills while keeping the bubble below them", () => {
  deviceType = "duo-unfolded";
  const rows = [
    said("m1", "Earlier", "2020-01-01T00:00:00.000Z"),
    assistant("a1", { streaming: true }),
  ];
  const list = shown({
    ...feed,
    dataKey: "env-1:thread-duo",
    data: rows,
    scrollIndicatorInsets: { top: 86 },
    renderItem: () => <span />,
  });
  list.measure(700, 2000);
  act(() => expectPin("env-1:thread-duo"));
  const steer = {
    ...said("m2", "Steer"),
    message: { ...said("m2", "Steer").message, inputIntent: "steer" },
  };
  list.render({ data: [...rows, steer, reply("r2")] });
  const top = 86 + pinBarOffset("duo-unfolded", "ios", CHAT_LIST_ANCHOR_OFFSET);
  expect(last().anchoredEndSpace).toMatchObject({
    anchorIndex: 2,
    anchorOffset: top - PIN_TURN_GAP,
    anchorMaxSize: Math.round((700 - top) / 2) + PIN_TURN_GAP,
  });
  // The tight-preceded steer row receives top turn spacing, while the finished first row does not.
  const renderItem = last().renderItem as (info: { item: unknown; index: number }) => unknown;
  const wrapped = renderItem({ item: steer, index: 2 }) as {
    props?: { style?: { paddingTop?: number } };
  };
  expect(wrapped?.props?.style?.paddingTop).toBe(PIN_TURN_GAP);
  const first = renderItem({ item: rows[0], index: 0 }) as {
    props?: { style?: { paddingTop?: number } };
  };
  expect(first?.props?.style?.paddingTop).toBeUndefined();
});

it("pins a message sent from further up, whose row the list never drew", async () => {
  const rows = [said("m1", "Earlier", "2020-01-01T00:00:00.000Z"), reply("r1")];
  const list = shown({ ...feed, dataKey: "env-1:thread-3", data: rows });
  list.measure(600, 2000);
  let id = 0;
  act(() => {
    expectPin("env-1:thread-3");
    id = launch({
      threadKey: "env-1:thread-3",
      draftKey: "d",
      fields: ["d"],
      text: "From up there",
      look: null,
      editor: null,
      pictures: [],
    }).id;
  });
  // No row's render takes the send: the list's rows do, once the message is among them.
  list.render({ data: [...rows, said("m9", "From up there")] });
  await act(async () => {});
  expect(last().anchoredEndSpace).toMatchObject({ anchorIndex: 2 });
  act(() => endLaunch(id));
});

it("pins a send that flies nothing (Reduce Motion, a file alone), and no message it did not send", () => {
  const key = "env-1:thread-6";
  const rows = [said("m1", "Earlier"), reply("r1")];
  const list = shown({ ...feed, dataKey: key, data: rows });
  list.measure(600, 2000);
  // A message from elsewhere, with no send here: the chat follows its end as before.
  const more = [...rows, said("m2", "From another device"), reply("r2")];
  list.render({ data: more });
  expect(last().anchoredEndSpace).toBe(SPACER);
  act(() => expectPin(key));
  // The newest message was here before the send: it is not the one.
  expect(last().anchoredEndSpace).toBe(SPACER);
  list.render({ data: [...more, said("m3", "Mine")] });
  expect(pinOf(key)).toBe("m3");
  expect(last().anchoredEndSpace).toMatchObject({ anchorIndex: 4 });
});

it("sizes the rows that come in while a chat is open apart from the rows it opened with", () => {
  const rows = [reply("r1"), reply("r2")];
  const list = shown({ ...feed, dataKey: "env-1:thread-4", data: rows });
  const kind = (data: ReadonlyArray<unknown>, index: number) =>
    (last().getItemType as (row: unknown, index: number) => string)(data[index], index);
  expect(kind(rows, 1)).toBe("work");
  const more = [...rows, reply("r3")];
  list.render({ data: more });
  expect([kind(more, 1), kind(more, 2)]).toEqual(["work", "work:new"]);
});

it("sizes a turn's new rows apart in a chat opened mid-turn, whose live row keeps one name", () => {
  const live = { type: "work", id: "live-row" };
  const rows = [reply("r1"), live];
  const list = shown({ ...feed, dataKey: "env-1:thread-7", data: rows });
  const kind = (data: ReadonlyArray<unknown>, index: number) =>
    (last().getItemType as (row: unknown, index: number) => string)(data[index], index);
  const more = [reply("r1"), reply("r2"), live];
  list.render({ data: more });
  // The live row was among the rows the chat opened with, and stands after the first new one.
  expect([kind(more, 0), kind(more, 1), kind(more, 2)]).toEqual(["work", "work:new", "work:new"]);
  // Earlier rows loaded above are no turn's new rows, and make none of the rows under them new.
  const older = [reply("r0"), reply("r1"), live];
  list.render({ data: older });
  expect([kind(older, 0), kind(older, 1), kind(older, 2)]).toEqual(["work", "work", "work"]);
});

it("dips the feed for a send made far from its end, and leaves upstream's scroll out meanwhile", () => {
  vi.useFakeTimers();
  const key = "env-1:thread-5";
  const scrollToEnd = vi.fn((_: { animated: boolean }) => Promise.resolve());
  const scrollToOffset = vi.fn();
  const node = {
    scrollToEnd,
    scrollToOffset,
    getState: () => ({
      isFollowingEnd: false,
      distanceFromEnd: 5000,
      scroll: 1000,
      listen: () => () => {},
      elementAtIndex: () => null,
    }),
  };
  const list = shown({ ...feed, dataKey: key, data: [reply("r1")] });
  act(() => last().ref(node));
  list.measure(600, 9000);
  let id = 0;
  act(() => {
    id = launch({
      threadKey: key,
      draftKey: "d",
      fields: ["d"],
      text: "x",
      look: null,
      editor: null,
      pictures: [],
    }).id;
  });
  expect(isDipped(key)).toBe(true);
  // Upstream's own scroll to the end, as the keyboard closes, would cross the whole chat in sight.
  void node.scrollToEnd({ animated: true });
  expect(scrollToEnd).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(100));
  // Put a short run before the end, and scrolled the rest.
  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 6000 - 160, animated: false });
  expect(scrollToEnd).toHaveBeenCalledWith({ animated: true });
  // A send that adds no row: the feed comes back after its wait.
  act(() => void vi.advanceTimersByTime(500));
  expect(isDipped(key)).toBe(false);
  act(() => endLaunch(id));
  vi.useRealTimers();
});

/** A list's handle with the scrolls and reports ours wraps, standing `fromEnd` off its end. */
function handle(fromEnd: number) {
  const end = { following: fromEnd === 0, notify: () => {} };
  // The list's own, as they were before ours stood in front of them.
  const own = {
    scrollToEnd: vi.fn((_: { animated: boolean }) => Promise.resolve()),
    scrollToOffset: vi.fn(),
    scrollToIndex: vi.fn(),
    reportContentInset: vi.fn(),
  };
  const node = {
    ...own,
    reportContentInsetForScrollInternal: vi.fn(),
    getState: () => ({
      isFollowingEnd: end.following,
      distanceFromEnd: end.following ? 0 : fromEnd,
      scroll: 1000,
      listen: (signal: string, notify: () => void) => {
        if (signal === "isFollowingEnd") end.notify = notify;
        return () => {};
      },
      elementAtIndex: () => null,
    }),
  };
  const follows = (following: boolean) =>
    act(() => {
      end.following = following;
      end.notify();
    });
  return { node, own, follows };
}
const flown = (threadKey: string) =>
  launch({
    threadKey,
    draftKey: "d",
    fields: ["d"],
    text: "x",
    look: null,
    editor: null,
    pictures: [],
  });

it("shows the feed again when a send made far from its end is refused before the feed was moved", () => {
  vi.useFakeTimers();
  const key = "env-1:thread-8";
  const { node, own } = handle(5000);
  const list = shown({ ...feed, dataKey: key, data: [reply("r1")] });
  act(() => last().ref(node));
  list.measure(600, 9000);
  let id = 0;
  act(() => {
    id = flown(key).id;
  });
  expect(isDipped(key)).toBe(true);
  // Refused or cancelled within the dip's first frames: the send is over, the feed never moved.
  act(() => endLaunch(id));
  expect(isDipped(key)).toBe(false);
  act(() => void vi.advanceTimersByTime(1000));
  expect(own.scrollToOffset).not.toHaveBeenCalled();
  vi.useRealTimers();
});

it("brings a far send that flies nothing to its end moving, from a short run before it", () => {
  const key = "env-1:thread-9";
  const { node, own } = handle(5000);
  const rows = [said("m1", "Earlier"), reply("r1")];
  const list = shown({ ...feed, dataKey: key, data: rows });
  act(() => last().ref(node));
  list.measure(600, 9000);
  act(() => expectPin(key));
  expect(isDipped(key)).toBe(false);
  list.render({ data: [...rows, said("m2", "Mine")] });
  expect(own.scrollToOffset).toHaveBeenCalledWith({ offset: 6000 - 160, animated: false });
  expect(own.scrollToEnd).toHaveBeenLastCalledWith({ animated: true });
});

it("lets a pinned feed go to a jump the person asked for, and to a scroll with no finger down", () => {
  const key = "env-1:thread-10";
  const { node, own, follows } = handle(0);
  const rows = [said("m1", "Earlier"), reply("r1")];
  const list = shown({ ...feed, dataKey: key, data: rows });
  act(() => last().ref(node));
  list.measure(600, 9000);
  const pinned = (id: string, data: ReadonlyArray<unknown>) => {
    act(() => expectPin(key));
    list.render({ data });
    expect(pinOf(key)).toBe(id);
    expect(pinFree(key)).toBe(false);
  };
  const first = [...rows, said("m2", "Mine")];
  pinned("m2", first);
  // Upstream's jump to a message goes through the list's handle.
  act(() => void (node.scrollToIndex as (asked: unknown) => void)({ index: 0 }));
  expect(own.scrollToIndex).toHaveBeenCalledWith({ index: 0 });
  expect(pinFree(key)).toBe(true);
  follows(true);
  pinned("m3", [...first, said("m3", "Again")]);
  // The status bar's tap, VoiceOver: the list is at rest, so the scroll is somebody's.
  own.scrollToEnd.mockClear();
  follows(false);
  expect(pinFree(key)).toBe(true);
  expect(own.scrollToEnd).not.toHaveBeenCalled();
});

it("follows its end again when the hold put the feed back, which the list takes for a scroll", () => {
  const key = "env-1:thread-11";
  const { node, own, follows } = handle(0);
  const rows = [said("m1", "Earlier"), reply("r1")];
  const list = shown({ ...feed, dataKey: key, data: rows });
  act(() => last().ref(node));
  list.measure(600, 9000);
  act(() => expectPin(key));
  list.render({ data: [...rows, said("m2", "Mine")] });
  act(() => {
    sayPinSpace(key, 300);
    heldPin(key);
  });
  own.scrollToEnd.mockClear();
  follows(false);
  expect(pinFree(key)).toBe(false);
  expect(own.scrollToEnd).toHaveBeenCalledWith({ animated: false });
});

it("takes no end from the scroll view beyond the room the list keeps now, nor while a send closes the keyboard", () => {
  const key = "env-1:thread-12";
  const { node, own } = handle(0);
  const rows = [said("m1", "Earlier"), reply("r1")];
  const list = shown({ ...feed, dataKey: key, data: rows, contentInset: { top: 100, bottom: 20 } });
  act(() => last().ref(node));
  list.measure(600, 9000);
  const report = (bottom: number) => {
    (node.reportContentInset as (inset: unknown) => void)({ bottom });
    return (own.reportContentInset.mock.lastCall as [{ bottom: number }])[0].bottom;
  };
  // No pin: the scroll view's word stands.
  expect(report(900)).toBe(900);
  act(() => expectPin(key));
  list.render({ data: [...rows, said("m2", "Mine")] });
  act(() => sayPinSpace(key, 300));
  // A report made for the room as it was frames ago says more than the list keeps.
  expect(report(500)).toBe(320);
  expect(report(200)).toBe(200);
  // With the keyboard up the inset is the keyboard's to say,
  keyboard.height = 336;
  keyboardHeard.get("keyboardWillShow")!();
  expect(report(500)).toBe(500);
  // but not while a send takes it down, flown or not,
  const send = expectPin(key);
  expect(report(500)).toBe(320);
  // unless it was refused, and the keyboard stays.
  cancelPin(key, send);
  expect(report(500)).toBe(500);
  expectPin(key);
  keyboardHeard.get("keyboardDidHide")!();
  expect(report(500)).toBe(500);
});

it("restores drawn readiness immediately when a warm chat's scroll view re-attaches after Activity hide/show", () => {
  const key = "env-1:thread-13";
  shown({ ...feed, dataKey: key, data: [reply("r1")] });
  const scrollView = { getInnerViewRef: () => null };
  act(() => {
    last().refScrollView(scrollView);
  });
  expect(feedDrawn(key)).toBe(false);
  act(() => {
    last().onReady();
  });
  expect(feedDrawn(key)).toBe(true);
  // React `<Activity mode="hidden">` detaches the scroll ref, then re-attaches it on return
  // without LegendList firing `onReady` again.
  act(() => {
    last().refScrollView(null);
  });
  expect(feedDrawn(key)).toBe(false);
  act(() => {
    last().refScrollView(scrollView);
  });
  expect(feedDrawn(key)).toBe(true);
});

it("keeps renderItem referentially stable across layout re-renders when data and renderItem are unchanged", () => {
  const renderRow = () => <span />;
  const rows = [said("m1", "First"), reply("r1")];
  const list = shown({
    ...feed,
    dataKey: "env-1:thread-stable-render",
    data: rows,
    renderItem: renderRow,
  });
  const firstRenderItem = last().renderItem;
  list.measure(600, 1200);
  expect(last().renderItem).toBe(firstRenderItem);
});
