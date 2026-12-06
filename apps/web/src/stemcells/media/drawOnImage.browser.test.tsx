// Drawing on a picture the composer holds, from our viewer: upstream's tools take the keys while
// they are up (the viewer heard every key first, so its letters and Escape never reached them),
// Escape leaves the drawing before the viewer, and a drawing kept shows in the viewer at once.
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import type { MediaItem } from "../upstream/media";
import { render } from "../upstream/testRender";
import { MediaViewer } from "./MediaViewer";

async function pngFile(name: string): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 200;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#808080";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return new File([blob!], name, { type: "image/png" });
}

/** A picture in the composer, as upstream's strip opens it; `saved` gets each drawing kept. */
async function composerPicture(editable: boolean) {
  const file = await pngFile("shot.png");
  const saved: { src: string; file: File }[] = [];
  const item: MediaItem = {
    src: URL.createObjectURL(file),
    name: "shot.png",
    mimeType: "image/png",
    ...(editable
      ? {
          edit: {
            file,
            name: "shot.png",
            mimeType: "image/png",
            save: async (drawn: File) => {
              const edited = { src: URL.createObjectURL(drawn), file: drawn };
              saved.push(edited);
              return edited;
            },
          },
        }
      : {}),
  };
  return { item, saved };
}

async function openViewer(item: MediaItem) {
  const onClosed = vi.fn();
  const screen = await render(
    <MediaViewer
      reel={[]}
      own={[item]}
      start={item}
      scope={null}
      source={null}
      opener={null}
      onClosed={onClosed}
    />,
  );
  await vi.waitFor(() => {
    const caption = document.querySelector<HTMLElement>("[data-stemcells-media-caption]");
    expect(caption?.style.opacity).toBe("1");
  });
  return { screen, onClosed };
}

const drawButton = () => page.getByRole("button", { name: "Draw", exact: true });
const doneButton = () => page.getByRole("button", { name: "Done", exact: true });

describe("drawing on a picture in the viewer", () => {
  it("is offered on a picture the composer holds, and on no other", async () => {
    const plain = await composerPicture(false);
    const first = await openViewer(plain.item);
    await expect.element(drawButton()).not.toBeInTheDocument();
    await first.screen[Symbol.asyncDispose]();

    const editable = await composerPicture(true);
    await using _ = (await openViewer(editable.item)).screen;
    await expect.element(drawButton()).toBeInTheDocument();
  });

  it("leaves the drawing on Escape, not the viewer, whose keys then come back", async () => {
    const { item, saved } = await composerPicture(true);
    const { screen, onClosed } = await openViewer(item);
    await using _ = screen;

    await userEvent.click(drawButton());
    await expect.element(doneButton()).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");

    await expect.element(doneButton()).not.toBeInTheDocument();
    await expect.element(drawButton()).toHaveFocus();
    expect(document.querySelector("[data-stemcells-media]")).not.toBeNull();
    expect(onClosed).not.toHaveBeenCalled();
    expect(saved).toEqual([]);

    // The viewer takes it and starts putting the picture away: its caption goes at once. Closed
    // waits on the landing's animation, which a busy page can hold up for seconds.
    const caption = () => document.querySelector<HTMLElement>("[data-stemcells-media-caption]");
    expect(caption()?.style.opacity).toBe("1");
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => expect(caption()?.style.opacity).toBe("0"));
  });

  it("keeps a drawing in the composer's copy, and shows that copy", async () => {
    const { item, saved } = await composerPicture(true);
    const { screen, onClosed } = await openViewer(item);
    await using _ = screen;

    await userEvent.click(drawButton());
    await expect.element(doneButton()).toHaveFocus();
    // Upstream's own shortcut for its text tool: the viewer would have held the letter.
    await userEvent.keyboard("t");
    await userEvent.click(page.getByRole("img", { name: "Draw on shot.png" }));
    await userEvent.keyboard("Look here{Enter}");
    await userEvent.click(doneButton());

    await expect.element(doneButton()).not.toBeInTheDocument();
    expect(saved).toHaveLength(1);
    const picture = document.querySelector("[data-stemcells-media-picture]");
    expect(picture?.getAttribute("src")).toBe(saved[0]!.src);
    expect(onClosed).not.toHaveBeenCalled();
  });
});
