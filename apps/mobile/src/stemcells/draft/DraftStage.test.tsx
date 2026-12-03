import { act, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

type Layout = (event: { nativeEvent: { layout: { height: number } } }) => void;
type Style = CSSProperties & { transform?: ReadonlyArray<{ translateY?: number }> };
type Box = { children?: ReactNode; style?: Style | ReadonlyArray<Style>; onLayout?: Layout };

// The folded Duo's window: no bar up top (its bar is the rail), so upstream's too-short rule stays
// off with the keyboard up.
const WINDOW = { width: 466, height: 678 };
const HERO = 200;
const COMPOSER = 134;
const KEYBOARD = 290;

// Each view's onLayout, by its element: a test lays the stage out as UIKit would, after a commit.
const layouts = new Map<Element, Layout>();
/**
 * The keyboard as each side sees it: `frame` is where it stands on screen this frame, the height
 * the composer rides on the UI thread; `heard` is what React last heard of it.
 */
const keyboard = { frame: 0, heard: 0 };

const flat = (style: Box["style"]): Style =>
  Array.isArray(style) ? Object.assign({}, ...style) : ((style as Style | undefined) ?? {});
const Box = ({ children, style, onLayout }: Box) => (
  <div
    data-style={JSON.stringify(flat(style))}
    ref={(element) => {
      if (element && onLayout) layouts.set(element, onLayout);
    }}
  >
    {children}
  </div>
);

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  useWindowDimensions: () => WINDOW,
  View: Box,
}));
// Each render reads the frame it is drawn on, as the UI thread does.
vi.mock("react-native-reanimated", () => ({
  default: { View: Box },
  Easing: {
    bezier: () => (through: number) => through,
    out: () => (through: number) => through,
    sin: (through: number) => through,
  },
  useAnimatedStyle: (style: () => Style) => style(),
  withTiming: (to: number) => to,
}));
vi.mock("react-native-keyboard-controller", () => ({
  useReanimatedKeyboardAnimation: () => ({ height: { value: -keyboard.frame } }),
  useKeyboardState: <T,>(select: (state: { height: number }) => T) =>
    select({ height: keyboard.heard }),
}));
vi.mock("../upstream/draft", () => ({
  NativeScrollEdgeEffectsContext: ({ children }: { children?: ReactNode }) => children,
  ScreenScrollView: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));
// The sends flying now, as the composer launches them.
const sends = {
  now: [] as ReadonlyArray<{ readonly threadKey: string }>,
  heard: new Set<() => void>(),
};
const sendNow = (now: ReadonlyArray<{ readonly threadKey: string }>) =>
  act(() => {
    sends.now = now;
    sends.heard.forEach((listener) => listener());
  });
vi.mock("../send/launch", () => ({
  launchesNow: () => sends.now,
  subscribeLaunch: (listener: () => void) => {
    sends.heard.add(listener);
    return () => sends.heard.delete(listener);
  },
}));
vi.mock("../aski/AskiStanding", () => ({
  AskiStanding: (props: { height: number }) => <div data-scene="" data-height={props.height} />,
}));

const { DraftStage, heroRise } = await import("./DraftStage");
const { ChatInView } = await import("../chat/inView");

const styleOf = (element: Element): Style & Record<string, unknown> =>
  JSON.parse((element as HTMLElement).dataset.style ?? "{}");

/** Where an element's top stands on the screen: views in flow stack, absolute ones sit at their top, a translation moves what it holds. */
function topOf(element: Element, host: Element): number {
  let y = 0;
  for (let node: Element | null = element; node && node !== host; node = node.parentElement) {
    const style = styleOf(node);
    if (style.position === "absolute") y += Number(style.top ?? 0);
    else {
      for (let before = node.previousElementSibling; before; before = before.previousElementSibling)
        if (styleOf(before).position !== "absolute")
          y += Number((before as HTMLElement).dataset.height ?? styleOf(before).height ?? 0);
      y += Number(style.marginTop ?? 0);
    }
    y += Number(style.transform?.[0]?.translateY ?? 0);
  }
  return y;
}

function staged() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (bottomInset: number, short = false) =>
    act(() =>
      root.render(
        <ChatInView value={{ environmentId: "env-1", threadId: "chat-new" }}>
          <DraftStage bottomInset={bottomInset} short={short}>
            <span data-hero="" />
          </DraftStage>
        </ChatInView>,
      ),
    );
  const hero = () => host.querySelector("[data-hero]")?.parentElement ?? null;
  /** UIKit's layout pass: the hero is its height, an absolute view the screen less its insets. */
  const layOut = () =>
    act(() => {
      for (const [element, layout] of layouts) {
        if (!element.isConnected) continue;
        const style = styleOf(element);
        const height =
          element === hero()
            ? HERO
            : WINDOW.height - Number(style.top ?? 0) - Number(style.bottom ?? 0);
        layout({ nativeEvent: { layout: { height } } });
      }
    });
  const scene = () => topOf(host.querySelector("[data-scene]")!, host);
  const optionsFoot = () => {
    const box = hero();
    return box === null ? null : topOf(box, host) + HERO;
  };
  /** How much of the stage shows: the scene's frame and the headline in it. */
  const shown = () =>
    Number(styleOf(host.querySelector("[data-scene]")!.parentElement!.parentElement!).opacity ?? 1);
  return { show, layOut, scene, optionsFoot, shown };
}

/** The keyboard standing `frame` high, and React having heard `heard`. */
const keyboardAt = (frame: number, heard = frame) => Object.assign(keyboard, { frame, heard });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  keyboardAt(0);
  sends.now = [];
});
afterEach(() => {
  layouts.clear();
  document.body.replaceChildren();
});

it("holds the scene where it stands as the keyboard comes and goes, the options riding over it", () => {
  const stage = staged();
  const steps = [
    { composer: COMPOSER, keyboard: 0, short: false },
    { composer: COMPOSER, keyboard: KEYBOARD, short: false },
    { composer: COMPOSER + 60, keyboard: KEYBOARD, short: true },
    { composer: COMPOSER, keyboard: 0, short: false },
  ];
  stage.show(COMPOSER);
  stage.layOut();
  for (const step of steps) {
    keyboardAt(step.keyboard);
    stage.show(step.composer + step.keyboard, step.short);
    // The frame between a change and UIKit's layout of it, too: the scene never leaves.
    expect(stage.scene()).toBe(0);
    stage.layOut();
    expect(stage.scene()).toBe(0);
    const foot = stage.optionsFoot();
    if (foot !== null)
      expect(foot).toBeLessThanOrEqual(WINDOW.height - step.composer - step.keyboard);
  }
});

it("moves the options on the keyboard's own frames, never ahead of it or after it", () => {
  const stage = staged();
  const frames = [0, 60, 150, 240, KEYBOARD];
  stage.show(COMPOSER);
  stage.layOut();
  // Where the options stand with the keyboard at each frame and at rest there.
  const settled = frames.map((frame) => {
    keyboardAt(frame);
    stage.show(COMPOSER + frame);
    return stage.optionsFoot();
  });
  expect(settled[0]).toBeGreaterThan(settled.at(-1)!);

  // Going up, React hears the keyboard's whole height as it starts.
  for (const [index, frame] of frames.entries()) {
    keyboardAt(frame, KEYBOARD);
    stage.show(COMPOSER + KEYBOARD);
    expect(stage.optionsFoot()).toBe(settled[index]);
  }
  // Going down, React hears it only once it is gone.
  for (const [index, frame] of [...frames.entries()].reverse()) {
    keyboardAt(frame, KEYBOARD);
    stage.show(COMPOSER + KEYBOARD);
    expect(stage.optionsFoot()).toBe(settled[index]);
  }
});

it("rises only as far as the room asks, and never past the scene's top", () => {
  const stage = { headline: 275, hero: HERO, whole: WINDOW.height };
  expect(heroRise({ ...stage, inset: COMPOSER })).toBe(0);
  expect(heroRise({ ...stage, inset: COMPOSER + KEYBOARD })).toBe(237);
  expect(heroRise({ ...stage, inset: WINDOW.height })).toBe(275);
  expect(heroRise({ ...stage, whole: 0, inset: COMPOSER + KEYBOARD })).toBe(0);
});

it("goes as its chat's send leaves the composer, and comes back for a send that went nowhere", () => {
  const stage = staged();
  stage.show(COMPOSER);
  expect(stage.shown()).toBe(1);
  // Another chat's send is no send of this one.
  sendNow([{ threadKey: "env-1:chat-elsewhere" }]);
  expect(stage.shown()).toBe(1);
  sendNow([{ threadKey: "env-1:chat-new" }]);
  expect(stage.shown()).toBe(0);
  sendNow([]);
  expect(stage.shown()).toBe(1);
});
