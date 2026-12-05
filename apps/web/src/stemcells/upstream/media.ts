/**
 * Upstream's media as the media viewer reads it: a chat's pictures and videos (its messages,
 * their attachments and embedded markdown media, the pictures its Cell viewed), how a click
 * opens one, and the pieces that draw one (video player, context menu, asset URLs).
 * `media.contract.test.ts` pins them.
 */
import { useAtomValue } from "@effect/atom-react";
import { parseScopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import { resolveMediaSource } from "@t3tools/client-runtime/media-source";
import {
  resolveViewedImageAsset,
  workEntryViewedImagePath,
} from "@t3tools/client-runtime/work-log/presentation";
import type { AssetResource, EnvironmentId, ThreadId } from "@t3tools/contracts";
import { parseComposerContextHref } from "@t3tools/shared/composerContextReferences";
import { projectScriptCwd } from "@t3tools/shared/projectScripts";
import {
  isWindowsDrivePathHref,
  normalizeMarkdownLinkDestination,
} from "@t3tools/shared/markdownLinks";
import { chatMarkdownImageSources } from "@t3tools/shared/markdownPipeline";

import { useAssetUrlRefresh, useAssetUrlState, useAssetUrls } from "../../assets/assetUrls";
import { expandedImagePreviewAtom } from "../../components/chat/ExpandedImageDialog";
import {
  buildAttachmentVideoPreview,
  type ExpandedImageItem,
  type ExpandedImagePreview,
} from "../../components/chat/ExpandedImagePreview";
import { resolveExternalWebLinkHost } from "../../components/chat/externalLinkContextMenu";
import { markdownImageItems } from "../../components/chat/markdownImageGallery";
import { resolveProtocolRelativeMediaUrl } from "../../components/media/mediaContent";
import { rewriteMarkdownFileUriHref } from "../../markdown-links";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { selectMessageImageResources, type TimelineEntry } from "../../session-logic";
import { useProject, useQuietThreadShell } from "../../state/entities";
import { isFileAttachment, isImageAttachment, isVideoAttachment } from "../../types";

export { AttachmentImage } from "../../components/media/AttachmentImage";
export type { AttachPreviewFile } from "../../components/media/mediaContent";
export { composerFloatingLayerProps } from "../../components/chat/composerEventScope";
/** Upstream's drawing tools, which draw in the fitted picture `ZoomableImage` holds as its `overlay`. */
export {
  ImageAnnotationOverlay,
  type EditedImage,
  type ImageAnnotationTarget,
} from "../../components/chat/ImageAnnotationOverlay";
export { ZoomableImage } from "../../components/chat/ZoomableImage";
/** Whether this chat's pane is the one that answers the window's keys (the focused pane). */
export { useOwnsChatWindowInput } from "../../components/chat/chatWindowInput";
/** The picture's menu; and its hook, whose `readAttachmentFile` reads the item as a `File` for the composer. */
export {
  MediaActions,
  useMediaActions,
  type MediaActionSource,
} from "../../components/media/MediaActions";
export { MediaVideoPlayer } from "../../components/media/MediaVideoPlayer";
export { isContextMenuOpen } from "../../contextMenuFallback";
export { windowControlsOverlayHeight } from "../../lib/windowControlsOverlay";
export { useAssetUrlRefresh, useAssetUrlState };

/** One picture or video, as upstream's viewer takes it. */
export type MediaItem = ExpandedImageItem;
/** What a click opens: a list of items and the one clicked. */
export type MediaPreview = ExpandedImagePreview;
export type TimelineEntries = ReadonlyArray<TimelineEntry>;
export type { AssetResource };

/**
 * Upstream's mark on an element that takes the keyboard for itself: the
 * app's root shortcuts (the sidebar, history, reopening a view) stand down
 * for keys inside it.
 */
export const keybindingCaptureProps = { "data-keybinding-capture": "" } as const;

/** Each row of a chat's timeline: where the chat's own thumbnails are, apart from its composer and side panel. */
export const TIMELINE_ROW = "[data-timeline-row-id]";

/** Where a chat's media paths resolve: its environment, its thread, its working folder. */
export interface ChatPlace {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly cwd: string | undefined;
}

/** A chat's place, from the key upstream's preview host is given; its folder as `ChatView`'s `gitCwd`. */
export function useChatPlace(threadKey: string): ChatPlace | null {
  const threadRef = parseScopedThreadKey(threadKey);
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null);
  if (threadRef === null) return null;
  const cwd = project
    ? projectScriptCwd({
        project: { cwd: project.workspaceRoot },
        worktreePath: shell?.worktreePath ?? null,
      })
    : undefined;
  return { environmentId: threadRef.environmentId, threadId: threadRef.threadId, cwd };
}

/**
 * What upstream's `openExpandedImagePreview` opened for the chat `threadKey`: every thumbnail in
 * a chat opens through it. `fromTimeline` is true when a message's thumbnail opened it (not the
 * composer's or a queued message's): only then does upstream offer to add the file to the draft.
 * Null when nothing is open there.
 */
export function useOpenedMedia(
  threadKey: string,
): { readonly preview: MediaPreview; readonly fromTimeline: boolean } | null {
  const opened = useAtomValue(expandedImagePreviewAtom);
  return opened?.threadKey === threadKey ? opened : null;
}

/** Closes what is open for `threadKey`, if anything still is. */
export function closeOpenedMedia(threadKey: string): void {
  if (appAtomRegistry.get(expandedImagePreviewAtom)?.threadKey === threadKey) {
    appAtomRegistry.set(expandedImagePreviewAtom, null);
  }
}

/** The item a markdown picture on screen stands for, as it registered itself. */
export function registeredMediaItem(element: Element): MediaItem | undefined {
  return markdownImageItems.get(element);
}

/**
 * The pictures attached to the chat's messages. A message row resolves
 * their URLs itself (`selectMessageImageResources`), so the viewer asks for
 * the same ones and shares the answers.
 */
export function attachedPictureResources(entries: TimelineEntries): AssetResource[] {
  return entries.flatMap((entry) =>
    entry.kind === "message" ? selectMessageImageResources(entry.message.attachments) : [],
  );
}

/** The URLs of `resources` (null until one resolves), as the message rows read them. */
export function useAttachedPictureUrls(
  environmentId: EnvironmentId,
  resources: readonly AssetResource[],
): ReadonlyArray<string | null> {
  return useAssetUrls(environmentId, resources);
}

/**
 * A message's or a plan's markdown, as the reel reads it: `id` names whose
 * it is, and `settled` is false while a Cell is still writing it.
 */
export interface MarkdownText {
  readonly id: string;
  readonly markdown: string;
  readonly settled: boolean;
}

/**
 * One of a chat's pictures or videos. An attachment also says where it sits (`at`: its message
 * and place among its attachments), which holds while its URL and stored id change: a sending
 * picture's blob becomes the stored file's URL, it gets its stored id, and URLs are re-signed.
 */
export interface ChatMedia {
  readonly item: MediaItem;
  readonly at?: string;
}

/**
 * A timeline entry's media in the order its row shows them: a message's
 * pictures, then its videos, then what its text embeds; a proposed plan's
 * embedded media; the picture a tool call viewed. `pictureUrl` gives an
 * attached picture's resolved URL.
 */
export function entryMedia(
  entry: TimelineEntry,
  place: ChatPlace,
  pictureUrl: (attachmentId: string) => string | undefined,
  markdownSources: (text: MarkdownText) => readonly string[],
): ChatMedia[] {
  if (entry.kind === "proposed-plan") {
    const plan = entry.proposedPlan;
    const text = { id: `plan:${plan.id}`, markdown: plan.planMarkdown, settled: true };
    return markdownMedia(markdownSources(text), place);
  }
  if (entry.kind === "work") return viewedMedia(workEntryViewedImagePath(entry.entry), place);
  if (entry.kind !== "message") return [];
  const message = entry.message;
  const attached = (message.attachments ?? []).map((attachment, index) => ({
    attachment,
    at: `message:${message.id}:${index}`,
  }));
  const pictures = attached.flatMap(({ attachment: image, at }): ChatMedia[] => {
    // Annotated previews show as context, not in the message's pictures.
    if (!isImageAttachment(image) || image.name.startsWith("preview-annotation-")) return [];
    const src = image.previewUrl ?? pictureUrl(image.id) ?? null;
    // A picture still sending is only its own copy in memory: the server
    // doesn't know it by this id yet (`selectMessageImageResources`).
    const sending = /^(?:blob|data):/.test(image.previewUrl ?? "");
    const item: MediaItem = {
      src,
      name: image.name,
      mimeType: image.mimeType,
      ...(image.source?.kind === "snap-shot" ? { source: image.source } : {}),
      // The stored file: fetched when the URL isn't known yet, and what the
      // picture's menu copies and saves from, minted afresh.
      actionsSource: {
        kind: "image",
        name: image.name,
        src,
        ...(sending
          ? {}
          : {
              asset: {
                environmentId: place.environmentId,
                resource: { _tag: "attachment" as const, attachmentId: image.id },
              },
            }),
      },
    };
    return [{ item, at }];
  });
  const videos = attached.flatMap(({ attachment: file, at }): ChatMedia[] => {
    if (!isFileAttachment(file) || !isVideoAttachment(file)) return [];
    return (buildAttachmentVideoPreview(place.environmentId, file)?.images ?? []).map((item) => ({
      item,
      at,
    }));
  });
  const text = { id: `message:${message.id}`, markdown: message.text, settled: !message.streaming };
  return [...pictures, ...videos, ...markdownMedia(markdownSources(text), place)];
}

/**
 * The sources of the pictures and videos a message's markdown embeds, in order, as the chat's
 * own pipeline reads them: image syntax (inline and by reference) and `<img>` tags. Links to
 * media are links, not media.
 */
export function markdownMediaSources(markdown: string): string[] {
  if (!markdown.includes("![") && !/<img\b/i.test(markdown)) return [];
  return chatMarkdownImageSources(markdown);
}

// react-markdown's defaultUrlTransform, as `ChatMarkdown.tsx` keeps it: relative URLs, and
// absolute ones with a safe protocol.
const SAFE_PROTOCOL = /^(?:https?|ircs?|mailto|xmpp)$/i;
function safeUrl(value: string): string {
  const colon = value.indexOf(":");
  const before = (character: string) => {
    const at = value.indexOf(character);
    return at !== -1 && colon > at;
  };
  return colon === -1 ||
    before("/") ||
    before("?") ||
    before("#") ||
    SAFE_PROTOCOL.test(value.slice(0, colon))
    ? value
    : "";
}

/** A markdown source as the chat's picture renderer reads it (`ChatMarkdown`'s URL transform). */
function markdownHref(source: string): string {
  const href = isWindowsDrivePathHref(source)
    ? source
    : (rewriteMarkdownFileUriHref(source) ?? safeUrl(source));
  const normalized = normalizeMarkdownLinkDestination(href);
  return isWindowsDrivePathHref(source) ? normalized.replaceAll("\\", "/") : normalized;
}

/** A picture the Cell opened, as its tool group's row of viewed pictures draws it. */
function viewedMedia(path: string | null, place: ChatPlace): ChatMedia[] {
  const viewed =
    path === null
      ? null
      : resolveViewedImageAsset(path, { threadId: place.threadId, workspaceRoot: place.cwd });
  if (viewed === null) return [];
  const asset = { environmentId: place.environmentId, resource: viewed.resource };
  const item: MediaItem = {
    src: null,
    name: viewed.alt,
    ...(viewed.srcFragment ? { srcFragment: viewed.srcFragment } : {}),
    actionsSource: { kind: "image", name: viewed.alt, src: null, asset },
  };
  return [{ item }];
}

function markdownMedia(sources: readonly string[], place: ChatPlace): ChatMedia[] {
  return sources.flatMap((source): ChatMedia[] => {
    const href = markdownHref(source);
    if (href === "" || parseComposerContextHref(href)) return [];
    const media = resolveMediaSource(href, {
      threadId: place.threadId,
      workspaceRoot: place.cwd,
      imageEmbed: true,
    });
    if (media === null || media.access === "unavailable") return [];
    const asset =
      media.access === "environment"
        ? { environmentId: place.environmentId, resource: media.resource }
        : undefined;
    const src = media.access === "direct" ? resolveProtocolRelativeMediaUrl(media.uri) : null;
    const originalUrl =
      media.access === "direct" && resolveExternalWebLinkHost(media.uri) !== null
        ? media.uri
        : undefined;
    const item: MediaItem = {
      src,
      name: media.name,
      mimeType: media.mimeType,
      ...(media.kind === "video" ? { type: "video" as const } : {}),
      ...(originalUrl ? { originalUrl } : {}),
      ...(media.srcFragment ? { srcFragment: media.srcFragment } : {}),
      actionsSource: {
        kind: media.kind,
        name: media.name,
        src,
        ...(media.reference ? { reference: media.reference } : {}),
        ...(asset ? { asset } : {}),
      },
    };
    return [{ item }];
  });
}
