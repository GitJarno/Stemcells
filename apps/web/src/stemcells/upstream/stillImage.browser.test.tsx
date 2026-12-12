// Contract: upstream's chat picture (`ChatMarkdownImage`, our seam) keeps the box it drew first while
// its URL comes and its picture loads, so the chat around it never moves; a reply's words frame
// their pictures and a tool's row tiles them. Upstream drew a 16:9 stand-in, then the picture at
// its own size.
import { describe, expect, it, vi } from "vite-plus/test";

import { ChatMarkdownImage } from "../../components/chat/ChatMarkdownMedia";
import { StillBoxScope } from "../media/StillImage";
import type { StillBoxKind } from "../media/stillBox";
import ChatMarkdown from "./substitutes/ChatMarkdown";
import { render } from "./testRender";

const COLUMN = 600;

function Picture(props: { readonly box: StillBoxKind; readonly src: string | null }) {
  return (
    <div data-testid="column" style={{ width: COLUMN }}>
      <StillBoxScope value={props.box}>
        <ChatMarkdownImage
          src={props.src}
          alt="Shot"
          copyMarkdown={undefined}
          standalone
          actionsSource={{ kind: "image", name: "Shot", src: props.src }}
        />
      </StillBoxScope>
    </div>
  );
}

const sizeOf = (element: Element) => {
  const { width, height } = element.getBoundingClientRect();
  return { width, height };
};

/** Shows `box`'s picture as its URL is still coming, then with it, until the picture is up. */
async function arrive(box: StillBoxKind, src: string) {
  const screen = await render(<Picture box={box} src={null} />);
  const column = screen.container.querySelector("[data-testid=column]")!;
  const before = sizeOf(column);
  await screen.rerender(<Picture box={box} src={src} />);
  const image = await vi.waitFor(() => {
    const shown = column.querySelector("img");
    expect(shown?.complete && shown.naturalWidth > 0 && getComputedStyle(shown).opacity).toBe("1");
    return shown!;
  });
  return { screen, column, before, image };
}

describe("a chat's picture keeps its box", () => {
  it("keeps the image description available when decoding fails", async () => {
    await using screen = await render(<Picture box="frame" src="data:image/png;base64,AA==" />);
    await expect.element(screen.getByRole("alert")).toBeVisible();
    await expect.element(screen.getByRole("img", { name: "Shot" })).toBeInTheDocument();
  });

  it("holds a reply's 16:9 frame from before its URL until it loads, the picture inside", async () => {
    const { screen, column, before, image } = await arrive("frame", "/favicon-32x32.png?frame");
    await using _ = screen;
    expect(sizeOf(column)).toEqual(before);
    expect(sizeOf(image)).toEqual({ width: 480, height: 270 });
    expect(getComputedStyle(image).objectFit).toBe("scale-down");
  });

  it("holds a tool's picture in a square tile, cropped to fill it", async () => {
    const { screen, column, before, image } = await arrive("tile", "/favicon-32x32.png?tile");
    await using _ = screen;
    expect(sizeOf(column)).toEqual(before);
    expect(sizeOf(image)).toEqual({ width: 160, height: 160 });
    expect(getComputedStyle(image).objectFit).toBe("cover");
  });

  it("fades in a picture that arrives, and shows one the browser holds at once", async () => {
    const src = "/favicon-32x32.png?again";
    const first = await arrive("frame", src);
    expect(first.image.style.transition).toContain("opacity");
    await first.screen[Symbol.asyncDispose]();

    await using again = await render(<Picture box="frame" src={src} />);
    const image = again.container.querySelector("img")!;
    expect(image.style.opacity).toBe("1");
    expect(image.style.transition).toBe("");
  });

  it("frames a reply's own picture, and leaves one inline in its words as upstream draws it", async () => {
    await using screen = await render(
      <ChatMarkdown
        cwd={undefined}
        text={`![Shot](${location.origin}/favicon-32x32.png?reply)\n\nA badge ![Badge](${location.origin}/favicon-16x16.png) inline.`}
      />,
    );
    await vi.waitFor(() =>
      expect(screen.container.querySelectorAll("[data-still-box=frame]")).toHaveLength(1),
    );
    const badge = screen.container.querySelector<HTMLImageElement>("img[alt=Badge]");
    expect(badge?.closest("[data-still-box]")).toBeNull();
  });
});
