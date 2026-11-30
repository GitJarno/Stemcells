/**
 * What a chat's still picture (`media/StillImage.tsx`) takes of upstream's markdown pictures: the
 * register a click reads to open the viewer on the chat's pictures, and the preview it opens.
 * `stillImage.contract.test.tsx` pins that upstream hands such a picture over.
 */
export {
  markdownImageGallery,
  markdownImageItems,
} from "../../components/chat/markdownImageGallery";
export type { ExpandedImagePreview } from "../../components/chat/ExpandedImagePreview";
export type { MediaActionSource } from "../../components/media/MediaActions";
