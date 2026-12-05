// Adding a message's picture to the chat's draft from our viewer, as upstream's viewer does: the
// word shows only when the chat hands the viewer its `onAttachFile`, and the chat gets the item
// read as a file through upstream's media actions.
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import type { AttachPreviewFile, MediaItem } from "../upstream/media";
import { render } from "../upstream/testRender";
import { MediaViewer } from "./MediaViewer";

async function picture(): Promise<{ item: MediaItem; file: File }> {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 200;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#808080";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  const file = new File([blob!], "chart.png", { type: "image/png" });
  const src = URL.createObjectURL(file);
  return {
    file,
    item: {
      src,
      name: "chart.png",
      mimeType: "image/png",
      actionsSource: { kind: "image", name: "chart.png", src },
    },
  };
}

async function openViewer(item: MediaItem, onAttachFile?: AttachPreviewFile) {
  const screen = await render(
    <MediaViewer
      reel={[item]}
      own={[item]}
      start={item}
      scope={null}
      source={null}
      opener={null}
      onAttachFile={onAttachFile}
      onClosed={() => {}}
    />,
  );
  await vi.waitFor(() => {
    const caption = document.querySelector<HTMLElement>("[data-stemcells-media-caption]");
    expect(caption?.style.opacity).toBe("1");
  });
  return screen;
}

const addButton = () => page.getByRole("button", { name: "Add to chat", exact: true });

describe("adding a picture to the draft from the viewer", () => {
  it("is offered only when the chat hands the viewer a way to add it", async () => {
    const { item } = await picture();
    const without = await openViewer(item);
    await expect.element(addButton()).not.toBeInTheDocument();
    await without[Symbol.asyncDispose]();

    await using _ = await openViewer(item, async () => {});
    await expect.element(addButton()).toBeInTheDocument();
  });

  it("hands the chat the picture as a file, and takes no second click until the draft has it", async () => {
    const { item, file } = await picture();
    let finish = () => {};
    const read: Promise<File>[] = [];
    const onAttachFile = vi.fn<AttachPreviewFile>((readFile) => {
      read.push(readFile());
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    await using _ = await openViewer(item, onAttachFile);

    await userEvent.click(addButton());
    await expect.element(addButton()).toHaveAttribute("aria-disabled", "true");
    // Playwright won't press a button marked disabled; a person's click still lands on it.
    (addButton().element() as HTMLButtonElement).click();
    expect(onAttachFile).toHaveBeenCalledTimes(1);

    const added = await read[0]!;
    expect(added.name).toBe("chart.png");
    expect(added.type).toBe("image/png");
    expect(new Uint8Array(await added.arrayBuffer())).toEqual(
      new Uint8Array(await file.arrayBuffer()),
    );

    finish();
    await expect.element(addButton()).not.toHaveAttribute("aria-disabled");
    expect(document.querySelector("[data-stemcells-media]")).not.toBeNull();
  });
});
