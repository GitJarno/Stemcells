import {
  act,
  type CSSProperties,
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

type Layout = (event: { nativeEvent: { layout: { height: number } } }) => void;
type Box = { children?: ReactNode; style?: CSSProperties; onLayout?: Layout };

// The folded Duo's window: no bar up top (its bar is the rail), so upstream's too-short rule stays
// off with the keyboard up.
const WINDOW = { width: 466, height: 678 };
const HERO = 200;

// Each view's onLayout, by its element: a test lays the stage out as UIKit would, after a commit.
const layouts = new Map<Element, Layout>();

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  useWindowDimensions: () => WINDOW,
  View: ({ children, style, onLayout }: Box) => (
    <div
      data-style={JSON.stringify(style ?? {})}
      ref={(element) => {
        if (element && onLayout) layouts.set(element, onLayout);
      }}
    >
      {children}
    </div>
  ),
}));
vi.mock("../upstream/draft", () => ({
  NativeScrollEdgeEffectsContext: ({ children }: { children?: ReactNode }) => children,
  // A scroll view whose offset the stage sets, kept on its element.
  ScreenScrollView: (props: { children?: ReactNode; ref?: Ref<unknown> }) => {
    const element = useRef<HTMLDivElement>(null);
    useImperativeHandle(props.ref, () => ({
      scrollTo: ({ y }: { y: number }) => {
        if (element.current) element.current.dataset.scrollY = String(y);
      },
    }));
    return (
      <div ref={element} data-scroll="">
        {props.children}
      </div>
    );
  },
}));
vi.mock("../aski/AskiStanding", () => ({
  AskiStanding: (props: { height: number }) => <div data-scene="" data-height={props.height} />,
}));

const { DraftStage } = await import("./DraftStage");

const styleOf = (element: Element): CSSProperties & Record<string, number | string> =>
  JSON.parse((element as HTMLElement).dataset.style ?? "{}");

/** Where an element's top stands on the screen: views in flow stack, absolute ones sit at their top, a scroll view's offset lifts what it holds. */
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
    const parent = node.parentElement as HTMLElement | null;
    if (parent?.hasAttribute("data-scroll")) y -= Number(parent.dataset.scrollY ?? 0);
  }
  return y;
}

function staged() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (bottomInset: number, short: boolean) =>
    act(() =>
      root.render(
        <DraftStage bottomInset={bottomInset} short={short}>
          <span data-hero="" />
        </DraftStage>,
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
  return { show, layOut, scene, optionsFoot };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  layouts.clear();
  document.body.replaceChildren();
});

it("holds the scene where it stands as the keyboard comes and goes, the options riding over it", () => {
  const stage = staged();
  const composer = 134;
  const keyboard = 290;
  const steps = [
    { inset: composer, short: false },
    { inset: composer + keyboard, short: false },
    { inset: composer + keyboard + 60, short: true },
    { inset: composer, short: false },
  ];
  stage.show(composer, false);
  stage.layOut();
  for (const step of steps) {
    stage.show(step.inset, step.short);
    // The frame between a change and UIKit's layout of it, too: the scene never leaves.
    expect(stage.scene()).toBe(0);
    stage.layOut();
    expect(stage.scene()).toBe(0);
    const foot = stage.optionsFoot();
    if (foot !== null) expect(foot).toBeLessThanOrEqual(WINDOW.height - step.inset);
  }
});
