// What a sent message's pictures and videos take from upstream on the phone: its attachments and
// drafts, the server's copy and its cache key, the viewer, a video's first frame and the native
// player the feed's video links open, and the spinner. A pending picture's
// `uploadedAttachmentId` is its sent attachment's id (upstream's `attachmentUpload.test.ts`).

export type { ChatAttachment, EnvironmentId } from "@t3tools/contracts";
export type { DraftComposerAttachment } from "../../lib/composerImages";
export { composerImageGallery } from "../../lib/composerImageGallery";
export { assetImageSource } from "../../lib/assetImageSource";
export { filePreviewSourceIdentifier } from "../../lib/filePreviewGallery";
export { useAssetUrl, useRefreshAssetUrl } from "../../state/assets";
// Our modules get upstream's originals, so the chat-wide gallery comes from its substitute.
export { useFilePreviewGallery } from "./substitutes/FilePreviewGallery";
export type {
  FilePreviewItem,
  FilePreviewSource,
} from "../../components/ui/FilePreviewModal.types";
export { PresentationSource } from "../../components/ui/NativePresentation";
export { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
export { SymbolView } from "../../components/ui/AppSymbol";
export { VideoThumbnailImage } from "../../components/VideoThumbnailImage";
export { type VideoPreviewSource, VideoPreviewModal } from "../../components/ui/VideoPreviewModal";
export { attachmentVideoPreviewSource } from "../../lib/videoPreviewSource";
export { MediaActionsMenu } from "../../components/MediaActionsMenu";
export { useMediaActions } from "../../state/mediaActions";
export {
  ThreadMediaRetainContext,
  ThreadMediaVisibleContext,
} from "../../features/threads/ThreadMarkdownVideo";
