// How a file joins a composer's draft, from upstream, for Add to Chat's originals: T3's copy into
// the draft, its limits, and its draft types. No views, so the upload path can load it.

export { PROVIDER_SEND_TURN_MAX_ATTACHMENTS } from "@t3tools/contracts";
export { clampFileAttachmentUploadBytes } from "@t3tools/client-runtime/state/attachments";
export {
  createComposerFileAttachment,
  type DraftComposerAttachment,
} from "../../lib/composerImages";
