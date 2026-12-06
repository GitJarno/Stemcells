// Originals: with the switch on, Add to Chat sends the library's own files untouched (full size, as
// shot, all metadata, location too) as draft files that never go to a model as images
// (`upstream/substitutes/composerImages.ts`): an agent gets a file only as its path on the Mac.
// Off unless the person turns it on; kept in a file of ours on this phone.

import { useSyncExternalStore } from "react";
import type { ImagePickerAsset } from "expo-image-picker";

import {
  clampFileAttachmentUploadBytes,
  createComposerFileAttachment,
  type DraftComposerAttachment,
  PROVIDER_SEND_TURN_MAX_ATTACHMENTS,
} from "../upstream/draftFiles";
import { readKept, writeKept } from "../upstream/kept";

/** What starts an original's draft id: the draft keeps it through restarts and the outbox. */
const MARK = "original-";

/** Whether `attachment` is an original, which goes as a file only. */
export function isOriginal(attachment: { readonly type: string; readonly id: string }): boolean {
  return attachment.type === "file" && attachment.id.startsWith(MARK);
}

/**
 * `assets`, the library's own files, as draft files with their bytes untouched; up to what a
 * message has room for, and no larger than the Mac takes a file (`maxBytes`, none when it
 * takes no files).
 */
export async function attachOriginals(
  assets: readonly ImagePickerAsset[],
  input: { readonly existingCount: number; readonly maxBytes?: number },
): Promise<{
  readonly attachments: readonly DraftComposerAttachment[];
  readonly error: string | null;
}> {
  if (input.maxBytes === undefined) {
    return { attachments: [], error: "This Mac doesn't take files, so originals can't go to it." };
  }
  const maxBytes = clampFileAttachmentUploadBytes(input.maxBytes);
  const room = PROVIDER_SEND_TURN_MAX_ATTACHMENTS - input.existingCount;
  const attachments: DraftComposerAttachment[] = [];
  let error: string | null = null;
  for (const asset of assets) {
    if (attachments.length >= room) {
      error = `A message takes up to ${PROVIDER_SEND_TURN_MAX_ATTACHMENTS} attachments.`;
      break;
    }
    const name = asset.fileName?.trim() || "original";
    try {
      const file = await createComposerFileAttachment({
        uri: asset.uri,
        name,
        mimeType: asset.mimeType ?? "application/octet-stream",
        sizeBytes: asset.fileSize ?? null,
        maxBytes,
      });
      attachments.push({ ...file, id: `${MARK}${file.id}` });
    } catch (cause) {
      error = cause instanceof Error ? cause.message : `Couldn't read '${name}'.`;
    }
  }
  return { attachments, error };
}

const FILE = "attach-originals";
const ON = "on";

let on: boolean | null = null;
const listeners = new Set<() => void>();

const read = (): boolean => {
  on ??= readKept(FILE) === ON;
  return on;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function setOriginalsOn(next: boolean): void {
  on = next;
  for (const listener of listeners) listener();
  void writeKept(FILE, next ? ON : "off");
}

export function useOriginalsOn(): boolean {
  return useSyncExternalStore(subscribe, read);
}
