// Replaces `lib/composerImages.ts` for upstream's importers (`substitutes.cjs`): the originals Add
// to Chat staged (`attach/originals.ts`) join the draft as files with their bytes untouched, and
// an original is never promoted to an image, which would hand its bytes, where it was taken
// too, to the model. Everything else is T3's.
import * as Upstream from "../../../lib/composerImages";

import { attachOriginals, isOriginal } from "../../attach/originals";
import { takeStaged } from "../../attach/staged";

export * from "../../../lib/composerImages";

export async function pickComposerMedia(
  input: Parameters<typeof Upstream.pickComposerMedia>[0],
): ReturnType<typeof Upstream.pickComposerMedia> {
  const originals = takeStaged(true);
  return originals === null
    ? Upstream.pickComposerMedia(input)
    : attachOriginals(originals, {
        existingCount: input.existingCount,
        ...(input.maxVideoBytes === undefined ? {} : { maxBytes: input.maxVideoBytes }),
      });
}

export function isComposerImageAttachment(
  attachment: Upstream.DraftComposerAttachment,
): attachment is Upstream.DraftComposerImageAttachment {
  return !isOriginal(attachment) && Upstream.isComposerImageAttachment(attachment);
}
