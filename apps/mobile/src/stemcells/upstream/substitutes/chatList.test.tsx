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

// The keyboard's native side can't load in Node either: it is down throughout.
vi.mock("react-native-keyboard-controller", () => ({
  KeyboardController: { state: () => ({ height: 0 }) },
}));

const { KeyboardAwareLegendList } = await import("./legendapp-list-keyboard");
const { feedDrawn } = await import("../../send/feedScrollRef");
const { endLaunch, launch, takeLaunch } = await import("../../send/launch");
const { isDipped } = await import("../../send/farSend");
const { CHAT_LIST_ANCHOR_OFFSET } = await import("@t3tools/shared/chatList");

const KEY = "env-1:thread-1";
const SPACER = { anchorIndex: 0, anchorOffset: 16 };
const last = () => handed.at(-1)!;

function shown(props: Record<string, unknown> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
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
});
afterEach(() => document.body.replaceChildren());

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

it("stands the message just sent at the top, under the bar, with the reply's room below it", () => {
  const rows = [said("m1", "Earlier", "2020-01-01T00:00:00.000Z"), reply("r1")];
  const list = shown({ ...feed, data: rows });
  list.measure(600, 2000);
  let id = 0;
  act(() => {
    id = sent("Hello").id;
  });
  // The earlier message is no send of this one: nothing is pinned until the new row comes.
  expect(last().anchoredEndSpace).toBe(SPACER);
  const mine = said("m2", "Hello");
  const next = [...rows, mine, reply("r2")];
  act(() => void takeLaunch(mine.message));
  list.render({ data: next });
  const top = 60 + CHAT_LIST_ANCHOR_OFFSET;
  expect(last().anchoredEndSpace).toMatchObject({
    anchorIndex: 2,
    anchorOffset: top,
    anchorMaxSize: Math.round((600 - top) / 2),
  });
  act(() => endLaunch(id));
});

it("pins a message sent from further up, whose row the list never drew", async () => {
  const rows = [said("m1", "Earlier", "2020-01-01T00:00:00.000Z"), reply("r1")];
  const list = shown({ ...feed, dataKey: "env-1:thread-3", data: rows });
  list.measure(600, 2000);
  let id = 0;
  act(() => {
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
