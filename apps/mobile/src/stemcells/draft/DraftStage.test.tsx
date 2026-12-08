import { act, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

type Layout = (event: { nativeEvent: { layout: { y: number; height: number } } }) => void;
type Style = CSSProperties & { transform?: ReadonlyArray<{ translateY?: number }> };
type Box = {
  children?: ReactNode;
  /** A style, a list of them, or an animated style (the mock's useAnimatedStyle hands a plain one). */
  style?: unknown;
  onLayout?: Layout;
  onTouchEnd?: () => void;
  testID?: string;
};

// An iPhone's window, and the composer's inset at rest as upstream hands it over.
const IPHONE = { width: 402, height: 874 };
const WINDOW = { ...IPHONE };
const COMPOSER = 127;
const KEYBOARD = 329;
/** What the composer gives back of its bottom inset once the keyboard is up (the home bar's). */
const GIVE_BACK = { value: 34 };
// The headline and options, the chips' top in them and their height, and the project's line.
const HERO = 200;
const CHIPS_AT = 105;
const CHIPS = 36;
const PROJECT = 40;

// Each view's onLayout, by its element: a test lays the stage out as UIKit would, after a commit.
const layouts = new Map<Element, Layout>();
/**
 * The keyboard as each side sees it: `frame` is where it stands on screen this frame, the height
 * the composer rides on the UI thread; `heard` is what React last heard of it.
 */
const keyboard = { frame: 0, heard: 0 };
const dismissed = vi.fn();

const flat = (style: unknown): Style =>
  Array.isArray(style) ? Object.assign({}, ...style) : ((style as Style | undefined) ?? {});
const Box = ({ children, style, onLayout, onTouchEnd, testID }: Box) => (
  <div
    data-style={JSON.stringify(flat(style))}
    data-testid={testID}
    onClick={onTouchEnd}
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
  withDelay: (_delay: number, value: number) => value,
  withTiming: (to: number) => to,
}));
vi.mock("react-native-keyboard-controller", () => ({
  KeyboardController: { dismiss: () => dismissed() },
  useReanimatedKeyboardAnimation: () => ({
    height: { value: -keyboard.frame },
    progress: { value: keyboard.frame / Math.max(keyboard.heard, keyboard.frame, 1) },
  }),
  useKeyboardState: <T,>(select: (state: { height: number }) => T) =>
    select({ height: keyboard.heard }),
}));
vi.mock("../upstream/draft", () => ({
  NativeScrollEdgeEffectsContext: ({ children }: { children?: ReactNode }) => children,
  ScreenScrollView: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  useComposerBottomInset: () => GIVE_BACK.value,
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

const { DraftStage } = await import("./DraftStage");
const { useStageParts } = await import("./stageParts");
const { SHORE_AIR, TYPING_GAP } = await import("./stageMotion");
const { ChatInView } = await import("../chat/inView");

/** The headline and options as the screen hands them over, telling the stage their places. */
function Hero() {
  const parts = useStageParts();
  return (
    <>
      <Box style={[{ height: CHIPS_AT }, parts?.headline]} testID="headline" />
      <Box
        onLayout={(event) =>
          parts?.placeChips(event.nativeEvent.layout.y, event.nativeEvent.layout.height)
        }
        style={parts?.chips}
        testID="chips"
      >
        <Box
          onLayout={(event) => parts?.placeProject(event.nativeEvent.layout.height)}
          style={[{ position: "absolute", top: -PROJECT }, parts?.project]}
          testID="project"
        />
        <Box style={{ height: CHIPS }} />
      </Box>
    </>
  );
}

const styleOf = (element: Element): Style & Record<string, unknown> =>
  JSON.parse((element as HTMLElement).dataset.style ?? "{}");

/** A view's height in flow: its own, else what it holds. */
const heightOf = (element: Element): number => {
  const own = (element as HTMLElement).dataset.height ?? styleOf(element).height;
  if (own !== undefined) return Number(own);
  return element.firstElementChild ? heightOf(element.firstElementChild) : 0;
};

/** Where an element's top stands on the screen: views in flow stack, absolute ones sit at their top, a translation moves what it holds. */
function topOf(element: Element, host: Element): number {
  let y = 0;
  for (let node: Element | null = element; node && node !== host; node = node.parentElement) {
    const style = styleOf(node);
    if (style.position === "absolute") y += Number(style.top ?? 0);
    else {
      for (let before = node.previousElementSibling; before; before = before.previousElementSibling)
        if (styleOf(before).position !== "absolute") y += heightOf(before);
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
  /** What the stage last told the screen: whether upstream's composer row shows. */
  const told = { short: false };
  const show = (bottomInset: number, headerInset = 0) =>
    act(() =>
      root.render(
        <ChatInView value={{ environmentId: "env-1", threadId: "chat-new" }}>
          <DraftStage
            headerInset={headerInset}
            bottomInset={bottomInset}
            onShort={(short) => (told.short = short)}
          >
            <Hero />
          </DraftStage>
        </ChatInView>,
      ),
    );
  const part = (name: string) => host.querySelector(`[data-testid="${name}"]`)!;
  const hero = () => part("headline").parentElement!;
  /** UIKit's layout pass: each part its measure, an absolute view the screen less its insets. */
  const layOut = () =>
    act(() => {
      for (const [element, layout] of layouts) {
        if (!element.isConnected) continue;
        const style = styleOf(element);
        const measured =
          element === hero()
            ? { y: 0, height: HERO }
            : element === part("chips")
              ? { y: CHIPS_AT, height: CHIPS }
              : element === part("project")
                ? { y: -PROJECT, height: PROJECT }
                : {
                    y: 0,
                    height: WINDOW.height - Number(style.top ?? 0) - Number(style.bottom ?? 0),
                  };
        layout({ nativeEvent: { layout: measured } });
      }
    });
  const scene = () => topOf(host.querySelector("[data-scene]")!, host);
  /** The scene's frame, which ends at the composer's top. */
  const frame = () => {
    let node = host.querySelector("[data-scene]")!;
    while (styleOf(node).overflow !== "hidden") node = node.parentElement!;
    return node;
  };
  const composer = () => WINDOW.height - Number(styleOf(frame()).bottom);
  /** Where the headline stands: on the scene's shore. */
  const shore = () => topOf(hero(), host);
  const chipsTop = () => topOf(part("chips"), host);
  const opacity = (element: Element) => Number(styleOf(element).opacity ?? 1);
  return {
    show,
    layOut,
    scene,
    composer,
    shore,
    chipsTop,
    chipsFoot: () => chipsTop() + CHIPS,
    question: () => opacity(part("headline")),
    projectLine: () => opacity(part("project")),
    /** Whether the headline and options show, or stand aside for the composer's row. */
    standing: () => opacity(hero()),
    /** How much of the stage shows. */
    shown: () => opacity(frame()),
    tap: () => act(() => (frame().parentElement as HTMLElement).click()),
    told,
  };
}

/** The keyboard standing `frame` high, and React having heard `heard`. */
const keyboardAt = (frame: number, heard = frame) => Object.assign(keyboard, { frame, heard });

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  keyboardAt(0);
  sends.now = [];
  dismissed.mockClear();
});
afterEach(() => {
  layouts.clear();
  document.body.replaceChildren();
  Object.assign(WINDOW, IPHONE);
  GIVE_BACK.value = 34;
});

it("hands the stage to the pond as the keyboard comes: the question goes, the chips settle on the composer, the pond holds still", () => {
  const stage = staged();
  stage.show(COMPOSER);
  stage.layOut();
  const rest = stage.chipsTop();
  expect(rest).toBe(stage.shore() + CHIPS_AT);
  expect(stage.question()).toBe(1);
  expect(stage.projectLine()).toBe(0);

  // Going up, React hears the keyboard's whole height as it starts.
  for (const frame of [0, 90, 200, KEYBOARD]) {
    keyboardAt(frame, KEYBOARD);
    stage.show(COMPOSER + KEYBOARD);
    expect(stage.scene()).toBe(0);
    expect(stage.chipsFoot()).toBeLessThanOrEqual(stage.composer() - TYPING_GAP);
    expect(stage.told.short).toBe(false);
  }
  expect(stage.chipsFoot()).toBe(stage.composer() - TYPING_GAP);
  expect(stage.question()).toBe(0);
  expect(stage.projectLine()).toBe(1);
  expect(stage.standing()).toBe(1);

  // A tap on the stage puts the keyboard away; at rest a tap there does nothing.
  stage.tap();
  expect(dismissed).toHaveBeenCalledTimes(1);
  keyboardAt(0);
  stage.show(COMPOSER);
  expect(stage.chipsTop()).toBe(rest);
  expect(stage.question()).toBe(1);
  expect(stage.projectLine()).toBe(0);
  stage.tap();
  expect(dismissed).toHaveBeenCalledTimes(1);
});

it("keeps the stage on the open Duo with its keyboard up, where upstream's 380 pt rule swapped it for the composer's row", () => {
  // The open Duo with its bar and split keyboard: 669 - 75 - 241 = 353 pt, under upstream's 380.
  Object.assign(WINDOW, { width: 951, height: 669 });
  GIVE_BACK.value = 20;
  const [bar, keyboardUp] = [75, 241];
  const stage = staged();
  stage.show(COMPOSER, bar);
  stage.layOut();
  keyboardAt(keyboardUp);
  stage.show(COMPOSER + keyboardUp, bar);
  expect(stage.told.short).toBe(false);
  expect(stage.standing()).toBe(1);
  expect(stage.chipsFoot()).toBe(stage.composer() - TYPING_GAP);
  expect(stage.chipsTop() - PROJECT).toBeGreaterThanOrEqual(bar);
  // The pond rises just enough that its shore stays clear of the project's line.
  expect(stage.shore() + SHORE_AIR).toBeLessThanOrEqual(stage.chipsTop() - PROJECT);
});

it("gives its pickers to the composer's row only while even the chips can't stand, and takes them back", () => {
  // A phone on its side: 393 pt tall, a short bar, the keyboard most of the rest.
  Object.assign(WINDOW, { width: 852, height: 393 });
  GIVE_BACK.value = 0;
  const [bar, keyboardUp] = [32, 200];
  const stage = staged();
  stage.show(COMPOSER, bar);
  stage.layOut();
  expect(stage.told.short).toBe(false);
  keyboardAt(keyboardUp);
  stage.show(COMPOSER + keyboardUp, bar);
  expect(stage.told.short).toBe(true);
  expect(stage.standing()).toBe(0);
  expect(stage.scene()).toBe(0);
  // The row makes the composer taller; the keyboard going gives the stage back.
  stage.show(COMPOSER + 70 + keyboardUp, bar);
  expect(stage.told.short).toBe(true);
  keyboardAt(0);
  stage.show(COMPOSER + 70, bar);
  expect(stage.told.short).toBe(false);
  expect(stage.standing()).toBe(1);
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
