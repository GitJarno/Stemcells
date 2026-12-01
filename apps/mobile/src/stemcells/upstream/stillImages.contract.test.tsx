import type { ReactElement, ReactNode } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

/**
 * Contract: upstream's chat picture (`ThreadMarkdownImage.tsx`, our seam) keeps the box it drew
 * first while its URL, its size and its pixels arrive, so the chat around it never moves; a reply's
 * markdown frames its pictures, and a tool's picture is a tile. Upstream drew a 16:9 stand-in, then
 * resized it to the size the URL brought, and again to the size the picture decoded at.
 */

const harness = vi.hoisted(() => ({
  image: null as null | Record<string, unknown>,
  renderers: null as null | { image?: (block: unknown) => ReactElement | undefined },
}));

vi.mock("react-native", () => {
  const View = ({ children, style }: { children?: ReactNode; style?: unknown }) => (
    <div data-style={JSON.stringify(style)}>{children}</div>
  );
  return {
    ActivityIndicator: () => null,
    Platform: { OS: "ios" },
    Pressable: (props: { children?: ReactNode; style?: unknown }) => (
      <div data-frame={JSON.stringify(props.style)}>{props.children}</div>
    ),
    StyleSheet: { absoluteFill: {}, create: <T,>(styles: T) => styles },
    View,
  };
});
vi.mock("react-native-gesture-handler", () => {
  const gesture: object = new Proxy({}, { get: () => () => gesture });
  return {
    Gesture: { Pinch: () => gesture, Pan: () => gesture, Simultaneous: () => gesture },
    GestureDetector: ({ children }: { children?: ReactNode }) => children,
  };
});
vi.mock("react-native-reanimated", async () => {
  const { useState } = await import("react");
  return {
    default: { View: ({ children }: { children?: ReactNode }) => <div>{children}</div> },
    runOnJS: (callback: () => void) => callback,
    useAnimatedStyle: () => ({}),
    useSharedValue: <T,>(initial: T) =>
      useState(() => {
        let value = initial;
        return { get: () => value, set: (next: T) => void (value = next) };
      })[0],
  };
});
vi.mock("expo-image", () => ({
  Image: (props: Record<string, unknown>) => {
    harness.image = props;
    return <img alt="" />;
  },
}));
vi.mock("expo/fetch", () => ({ fetch: vi.fn() }));
vi.mock("react-native-svg", () => ({ parse: vi.fn(), SvgAst: () => null }));
vi.mock("react-native-enriched-markdown", () => ({
  EnrichedMarkdownText: (props: { renderers?: typeof harness.renderers }) => {
    harness.renderers = props.renderers ?? null;
    return null;
  },
}));
vi.mock("../chart/ChartBlock", () => ({ ChartBlock: () => null }));
vi.mock("../settings/SettingBlock", () => ({ SettingBlock: () => null }));
vi.mock("../aski/plan/PlanFence", () => ({ PlanFence: () => null }));
vi.mock("@t3tools/client-runtime/state/assets", () => ({ MISSING_FILE_ACCESS_MESSAGE: "" }));
vi.mock("../../components/ui/AppText", () => ({
  AppText: ({ children }: { children?: ReactNode }) => <span>{children}</span>,
}));
vi.mock("../../components/MediaActionsMenu", () => ({
  MediaActionsMenu: ({ children }: { children?: ReactNode }) => children,
}));
vi.mock("../../components/ui/NativePresentation", () => ({
  PresentationSource: ({ children }: { children?: ReactNode }) => children,
}));
vi.mock("../../state/mediaActions", () => ({ useMediaActions: () => ({ actions: [] }) }));
vi.mock("../../state/assets", () => ({ useAssetUrlState: vi.fn() }));

import { EnvironmentId, ThreadId } from "@t3tools/contracts";

import {
  MarkdownImageAvailableWidthContext,
  ThreadMarkdownImage,
} from "../../features/threads/ThreadMarkdownImage";
import { useAssetUrlState } from "../../state/assets";
import { EnrichedMarkdownText } from "./substitutes/react-native-enriched-markdown";

const environmentId = EnvironmentId.make("environment-1");
const threadId = ThreadId.make("thread-1");
const loading = { _tag: "Loading" } as const;
const signed = {
  _tag: "Success",
  url: "https://example.test/picture.png",
  expiresAt: 0,
  imageDimensions: { width: 1000, height: 585 },
} as const;

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const container = document.createElement("div");
const root = createRoot(container);
afterEach(async () => {
  await act(async () => root.render(null));
  harness.image = null;
  harness.renderers = null;
});

/**
 * The picture's box as laid out now: its view's width limit, and the pressable frame inside. Yoga
 * takes a node's `aspectRatio` from its width before its `maxWidth`, so the two never share one.
 */
const frame = () => {
  const frames = container.querySelectorAll<HTMLElement>("[data-frame]");
  expect(frames).toHaveLength(1);
  const { alignSelf: _, ...size } = JSON.parse(frames[0]!.dataset.frame ?? "{}") as {
    readonly alignSelf?: string;
    readonly maxWidth?: number;
  };
  expect(size.maxWidth).toBeUndefined();
  const view = container.querySelector<HTMLElement>("[data-style]");
  const { maxWidth } = JSON.parse(view?.dataset.style ?? "{}") as { readonly maxWidth?: number };
  return { maxWidth, ...size };
};

/** Renders `picture` as its URL is first loading, then signed with its size: the box each time. */
async function boxes(picture: () => ReactNode) {
  // The feed hands its pictures its width, as it does a reply's.
  const view = () => (
    <MarkdownImageAvailableWidthContext value={345}>{picture()}</MarkdownImageAvailableWidthContext>
  );
  vi.mocked(useAssetUrlState).mockReturnValue(loading);
  await act(async () => root.render(view()));
  const first = frame();
  vi.mocked(useAssetUrlState).mockReturnValue(signed);
  await act(async () => root.render(view()));
  return { first, signed: frame() };
}

/** A reply's markdown picture, as the markdown view hands it to the package's renderer. */
async function replyPicture(picture: () => ReactElement) {
  await act(async () =>
    root.render(
      <EnrichedMarkdownText markdown="![](picture.png)" renderers={{ image: picture }} />,
    ),
  );
  const image = harness.renderers?.image;
  expect(image).toBeDefined();
  return () => image!({ kind: "image", id: "image-1", url: "picture.png" });
}

describe("a chat's pictures keep their box", () => {
  it("frames a reply's picture 16:9 from its first frame, its URL's size changing nothing", async () => {
    const resource = { _tag: "media-file", threadId, path: "/repo/picture.png" } as const;
    const picture = await replyPicture(() => (
      <ThreadMarkdownImage
        environmentId={environmentId}
        resource={resource}
        alt={null}
        onPressPreview={() => {}}
      />
    ));
    const { first, signed } = await boxes(picture);
    expect(signed).toEqual(first);
    expect(first).toEqual({ maxWidth: 480, width: "100%", aspectRatio: 16 / 9 });
    expect(harness.image).toMatchObject({ contentFit: "scale-down" });
  });

  it("draws a tool's picture as a square tile, cropped to fill it", async () => {
    const resource = { _tag: "tool-output-image", itemId: "item-1", index: 0 } as never;
    const { first, signed } = await boxes(() => (
      <ThreadMarkdownImage
        environmentId={environmentId}
        resource={resource}
        alt={null}
        onPressPreview={() => {}}
      />
    ));
    expect(signed).toEqual(first);
    expect(first).toEqual({ maxWidth: 160, width: "100%", aspectRatio: 1 });
    expect(harness.image).toMatchObject({ contentFit: "cover" });
  });

  it("waits quietly, and fades a picture in only when the cache didn't hold it", async () => {
    const resource = { _tag: "media-file", threadId, path: "/repo/picture.png" } as const;
    await boxes(() => (
      <ThreadMarkdownImage
        environmentId={environmentId}
        resource={resource}
        alt={null}
        onPressPreview={() => {}}
      />
    ));
    expect(container.textContent).toBe("");
    expect(harness.image).toMatchObject({
      transition: { effect: "cross-dissolve", skipOnCacheHit: "all" },
    });
  });
});
