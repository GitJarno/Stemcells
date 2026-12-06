import { describe, expect, it, vi } from "vite-plus/test";

import type { ImagePickerAsset } from "expo-image-picker";

/**
 * Originals (`originals.ts`, `upstream/substitutes/composerImages.ts`): what Add to Chat stages
 * as originals joins the draft as files with their bytes untouched, and never uploads as an
 * image, which would hand a model its bytes and so where it was taken. The case that matters
 * is a small JPEG: T3 would redraw it, then promote it to an image.
 */

const mocks = vi.hoisted(() => ({ systemPicker: vi.fn(), redraw: vi.fn() }));

vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: mocks.systemPicker }));
vi.mock("expo-image-manipulator", () => ({
  ImageManipulator: { manipulate: mocks.redraw },
  SaveFormat: { JPEG: "jpeg", PNG: "png" },
}));
vi.mock("expo-file-system", () => {
  const sizes: Record<string, number> = {
    "IMG_0001.JPG": 3_000_000,
    "IMG_0002.HEIC": 2_500_000,
    "IMG_0003.MOV": 400_000_000,
  };
  class Directory {
    readonly uri: string;
    constructor(root: { readonly uri: string }, name: string) {
      this.uri = `${root.uri}/${name}`;
    }
    create() {}
  }
  class File {
    readonly uri: string;
    constructor(at: string | Directory, name?: string) {
      this.uri = at instanceof Directory ? `${at.uri}/${name}` : at;
    }
    get name() {
      return this.uri.split("/").at(-1) ?? "";
    }
    get size() {
      return sizes[this.name.replace(/^attachment-id-/, "")] ?? null;
    }
    get exists() {
      return true;
    }
    async copy() {}
  }
  return {
    Directory,
    File,
    FileMode: { ReadOnly: "r", WriteOnly: "w" },
    Paths: { document: { uri: "file:///documents" } },
  };
});
vi.mock("../../lib/uuid", () => ({ uuidv4: () => "attachment-id" }));

const upstream = await import("../../lib/composerImages");
const { isComposerImageAttachment, pickComposerMedia } =
  await import("../upstream/substitutes/composerImages");
const { pickingThese } = await import("./staged");

const shot = (fileName: string, mimeType: string, fileSize: number): ImagePickerAsset => ({
  uri: `file:///library/${fileName}`,
  type: mimeType.startsWith("video/") ? "video" : "image",
  fileName,
  mimeType,
  fileSize,
  width: 0,
  height: 0,
});

const originals = [
  shot("IMG_0001.JPG", "image/jpeg", 3_000_000),
  shot("IMG_0002.HEIC", "image/heic", 2_500_000),
  shot("IMG_0003.MOV", "video/quicktime", 400_000_000),
];

const pickStaged = async (maxVideoBytes?: number) => {
  let picked: Awaited<ReturnType<typeof pickComposerMedia>> | undefined;
  await pickingThese(
    originals,
    async () => {
      picked = await pickComposerMedia({
        existingCount: 0,
        ...(maxVideoBytes === undefined ? {} : { maxVideoBytes }),
      });
    },
    true,
  );
  return picked!;
};

describe("originals from Add to Chat", () => {
  it("join the draft as untouched files that never upload as images", async () => {
    const picked = await pickStaged(1024 ** 3);

    expect(mocks.systemPicker).not.toHaveBeenCalled();
    expect(mocks.redraw).not.toHaveBeenCalled();
    expect(picked.error).toBeNull();
    expect(picked.attachments).toEqual(
      originals.map((original) =>
        expect.objectContaining({
          type: "file",
          name: original.fileName,
          mimeType: original.mimeType,
          sizeBytes: original.fileSize,
        }),
      ),
    );
    const jpeg = picked.attachments[0]!;
    // T3 alone would send this one to the model as an image.
    expect(upstream.isComposerImageAttachment(jpeg)).toBe(true);
    expect(picked.attachments.map(isComposerImageAttachment)).toEqual([false, false, false]);
  });

  it("add nothing to a Mac that takes no files", async () => {
    const picked = await pickStaged();
    expect(picked.attachments).toEqual([]);
    expect(picked.error).toMatch(/doesn't take files/);
  });
});
