// Image normalization, crop, rotation, and SVG rasterization for the photo markup studio.
// Normalizing through ImageManipulator once bakes EXIF orientation into the pixels and drops GPS
// metadata so react-native-svg's <Image> always renders upright and exports cleanly.

import type { ImagePickerAsset } from "expo-image-picker";

import { type CropRect, cropRectToPixels } from "./geometry";

const MARKUP_CACHE_DIR = "stemcells-attach-markup";
const MAX_WORKING_EDGE = 2048;
const MAX_PNG_BYTES = 6 * 1024 * 1024;
const JPEG_QUALITY = 0.9;

let nextExportId = 1;

export interface PreparedMarkupImage {
  readonly uri: string;
  readonly width: number;
  readonly height: number;
}

export interface SvgExportHandle {
  readonly toDataURL: (callback: (base64: string) => void) => void;
}

async function cacheFile(extension: "jpg" | "png") {
  const { Directory, File, Paths } = await import("expo-file-system");
  const directory = new Directory(Paths.cache, MARKUP_CACHE_DIR);
  directory.create({ idempotent: true, intermediates: true });
  return new File(directory, `markup-${Date.now()}-${nextExportId++}.${extension}`);
}

async function persistManipulatorResult(
  saved: { readonly uri: string; readonly width: number; readonly height: number },
  extension: "jpg" | "png",
): Promise<PreparedMarkupImage> {
  const { File } = await import("expo-file-system");
  const destination = await cacheFile(extension);
  if (destination.exists) destination.delete();
  await new File(saved.uri).copy(destination);
  return { uri: destination.uri, width: saved.width, height: saved.height };
}

/**
 * Normalizes a captured or picked image into an upright, GPS-free working JPEG bounded at 2048 px
 * on its longest edge so drawing and Retina SVG baking stay instant and memory-safe.
 */
export async function prepareMarkupImage(uri: string): Promise<PreparedMarkupImage> {
  const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
  let rendered = await ImageManipulator.manipulate(uri).renderAsync();
  try {
    const longest = Math.max(rendered.width, rendered.height);
    if (longest > MAX_WORKING_EDGE) {
      const resize =
        rendered.width >= rendered.height
          ? { width: MAX_WORKING_EDGE }
          : { height: MAX_WORKING_EDGE };
      const scaled = await ImageManipulator.manipulate(rendered).resize(resize).renderAsync();
      rendered.release();
      rendered = scaled;
    }
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
    return await persistManipulatorResult(saved, "jpg");
  } finally {
    rendered.release();
  }
}

export async function rotateMarkupImageCW(uri: string): Promise<PreparedMarkupImage> {
  const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
  const rendered = await ImageManipulator.manipulate(uri).rotate(90).renderAsync();
  try {
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
    return await persistManipulatorResult(saved, "jpg");
  } finally {
    rendered.release();
  }
}

export async function cropMarkupImage(
  uri: string,
  crop: CropRect,
  imageWidth: number,
  imageHeight: number,
): Promise<PreparedMarkupImage> {
  const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
  const pixels = cropRectToPixels(crop, imageWidth, imageHeight);
  const rendered = await ImageManipulator.manipulate(uri).crop(pixels).renderAsync();
  try {
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.92 });
    return await persistManipulatorResult(saved, "jpg");
  } finally {
    rendered.release();
  }
}

/**
 * Bakes the live <Svg> (photo + all vector annotations) into a file through react-native-svg's
 * native CoreGraphics/Canvas renderer. Large PNGs are transcoded to JPEG so uploads stay fast and
 * well below the 10 MB image attachment limit.
 */
export async function exportSvgToAsset(
  svg: SvgExportHandle,
  baseName: string,
  width: number,
  height: number,
): Promise<ImagePickerAsset> {
  const rawBase64 = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out rendering markup.")), 8000);
    svg.toDataURL((encoded) => {
      clearTimeout(timer);
      if (!encoded) {
        reject(new Error("Could not render the marked-up image."));
        return;
      }
      resolve(encoded);
    });
  });

  // iOS encodes with line wraps (NSDataBase64EncodingEndLineWithLineFeed); strip whitespace first.
  const cleaned = rawBase64.replace(/\s+/g, "");
  const pngFile = await cacheFile("png");
  pngFile.create();
  pngFile.write(cleaned, { encoding: "base64" });

  const stem = baseName.replace(/\.[^.]+$/, "") || "markup";
  const pngSize = pngFile.size ?? 0;
  if (pngSize > 0 && pngSize <= MAX_PNG_BYTES) {
    return {
      type: "image",
      uri: pngFile.uri,
      fileName: `${stem}-markup.png`,
      mimeType: "image/png",
      fileSize: pngSize,
      width,
      height,
    };
  }

  const { ImageManipulator, SaveFormat } = await import("expo-image-manipulator");
  const rendered = await ImageManipulator.manipulate(pngFile.uri).renderAsync();
  try {
    const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY });
    const persisted = await persistManipulatorResult(saved, "jpg");
    const { File } = await import("expo-file-system");
    const jpgSize = new File(persisted.uri).size ?? undefined;
    return {
      type: "image",
      uri: persisted.uri,
      fileName: `${stem}-markup.jpg`,
      mimeType: "image/jpeg",
      fileSize: jpgSize,
      width: persisted.width,
      height: persisted.height,
    };
  } finally {
    rendered.release();
    if (pngFile.exists) pngFile.delete();
  }
}

export async function forgetMarkupCopies(): Promise<void> {
  const { Directory, Paths } = await import("expo-file-system");
  const directory = new Directory(Paths.cache, MARKUP_CACHE_DIR);
  if (directory.exists) directory.delete();
}
