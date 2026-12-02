// A user message's pictures and videos, as one set from the tap of Send to the sent message.
// While the message is pending they're the drafts this phone picked; once the server holds it,
// its attachments, which keep showing what this phone already had of what it sent this session.

import { imageMimeType, trayPosterKey, videoMimeType } from "../upstream/attachments";
import type { ChatAttachment, DraftComposerAttachment } from "../upstream/messageImages";

export interface SentMedia {
  /** Its place in the set, the same while pending and once sent, so its tile stays mounted. */
  readonly key: string;
  readonly kind: "picture" | "video";
  /** Its id among its message's attachments, or its draft's while pending. */
  readonly id: string;
  readonly name: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  /** The server's copy, once uploaded. */
  readonly attachmentId: string | null;
  /** A picture's own file on this phone, shown until the server's copy has loaded. */
  readonly localUri: string | null;
  /** A video's first frame is kept under this: the tray's, from Send to the sent message. */
  readonly posterKey: string;
  /** The draft it was sent from, while the message is pending. */
  readonly draft: DraftComposerAttachment | null;
}

interface Attached {
  readonly type: string;
  readonly name: string;
  readonly mimeType: string;
}

function kindOf(attachment: Attached): SentMedia["kind"] | null {
  if (attachment.type === "image" || imageMimeType(attachment) !== null) return "picture";
  return attachment.type === "file" && videoMimeType(attachment) !== null ? "video" : null;
}

/** Pictures, then videos, as the Mac's set and the viewer's reel order them. */
function inSet<A extends Attached>(attachments: ReadonlyArray<A>) {
  const media = attachments.flatMap((attachment) => {
    const kind = kindOf(attachment);
    return kind === null ? [] : [{ attachment, kind }];
  });
  return [
    ...media.filter((item) => item.kind === "picture"),
    ...media.filter((item) => item.kind === "video"),
  ];
}

/** What upstream's rows still draw: everything but the pictures and videos `MessageMedia` draws. */
export function withoutMedia<A extends Attached>(
  attachments: ReadonlyArray<A> | undefined,
): ReadonlyArray<A> {
  return attachments?.filter((attachment) => kindOf(attachment) === null) ?? [];
}

// What this phone had of the last media it sent: a picture's file, or the key of a video's first
// frame. Delivery gives each attachment a new id, so these go by message and place, as upstream's
// sent pictures do. A pasted picture's inline data runs to megabytes, so its sent message loads
// it from the server instead.
const REMEMBERED_MAX = 64;
const remembered = new Map<string, string>();

function rememberedKey(environmentId: string, messageId: string, key: string) {
  return JSON.stringify([environmentId, messageId, key]);
}

/** Keeps what this phone had of each picture and video it sent, for the sent message to show. */
export function rememberSentMedia(
  environmentId: string,
  messageId: string,
  media: ReadonlyArray<SentMedia>,
) {
  for (const item of media) {
    if (item.draft === null) continue;
    const kept = item.kind === "video" ? item.posterKey : item.localUri;
    if (kept === null || kept.startsWith("data:")) continue;
    const key = rememberedKey(environmentId, messageId, item.key);
    remembered.delete(key);
    remembered.set(key, kept);
  }
  for (const key of remembered.keys()) {
    if (remembered.size <= REMEMBERED_MAX) break;
    remembered.delete(key);
  }
}

export function sentMedia(
  environmentId: string,
  messageId: string,
  attachments: ReadonlyArray<ChatAttachment>,
  pending: ReadonlyArray<DraftComposerAttachment>,
): SentMedia[] {
  const sent = inSet(attachments);
  if (sent.length > 0) {
    return sent.map(({ attachment, kind }, index) => {
      const key = String(index);
      const kept = remembered.get(rememberedKey(environmentId, messageId, key)) ?? null;
      return {
        key,
        kind,
        id: attachment.id,
        name: attachment.name,
        mimeType: attachment.mimeType,
        sizeBytes: "sizeBytes" in attachment ? attachment.sizeBytes : 0,
        attachmentId: attachment.id,
        localUri: kind === "picture" ? kept : null,
        posterKey:
          kind === "video" && kept !== null
            ? kept
            : JSON.stringify(["sent-video", environmentId, attachment.id]),
        draft: null,
      };
    });
  }
  return inSet(pending).map(({ attachment: draft, kind }, index) => ({
    key: String(index),
    kind,
    id: draft.id,
    name: draft.name,
    mimeType: draft.mimeType,
    sizeBytes: draft.sizeBytes,
    attachmentId:
      draft.uploadEnvironmentId === environmentId ? (draft.uploadedAttachmentId ?? null) : null,
    localUri: kind === "video" ? null : draft.type === "image" ? draft.previewUri : draft.fileUri,
    posterKey: trayPosterKey(draft.id),
    draft,
  }));
}
