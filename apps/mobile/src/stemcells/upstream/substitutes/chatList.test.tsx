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

const { KeyboardAwareLegendList } = await import("./legendapp-list-keyboard");
const { feedDrawn } = await import("../../send/feedScrollRef");
const { endLaunch, launch } = await import("../../send/launch");

const KEY = "env-1:thread-1";
const SPACER = { anchorIndex: 0, anchorOffset: 16 };
const last = () => handed.at(-1)!;

function shown(props: Record<string, unknown> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = () =>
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
