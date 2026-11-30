// The words a sent message shows, read as upstream's feed shows them (`ThreadFeed.tsx`,
// `UserMessageContent`): a picture's token is its picture, any other context its label. The
// composer's draft carries a picture as `![name](t3-context://…)`; the feed's words, as a link.
import { replaceComposerContextReferences } from "@t3tools/shared/composerContextReferences";

export function shownWords(text: string): string {
  return replaceComposerContextReferences(text, (reference) =>
    reference.kind === "image" ? "" : reference.label,
  ).trim();
}
