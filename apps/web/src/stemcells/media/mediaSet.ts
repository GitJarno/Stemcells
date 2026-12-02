// A sent message's pictures and videos as one set on the Mac, by the phone's rule (`stillBox.ts`,
// `mediaSet`): upstream's media block takes these props, and `set.css` draws it from the numbers
// the ref writes, measured from the message's row, as it resizes.
import "./set.css";

import { observeResize } from "../upstream/ui";
import { mediaSet, STILL_BOX } from "./stillBox";

/** A message reaches 80% of its row (`TimelineUserMessageRow`'s `max-w-[80%]`). */
const ROW_SHARE = 0.8;

type SetRef = (element: HTMLElement | null) => (() => void) | undefined;
const refs = new Map<number, SetRef>();

function fitTo(count: number): SetRef {
  const known = refs.get(count);
  if (known) return known;
  const ref: SetRef = (element) => {
    // The row is upstream's `@container`, the width its message's 80% comes from.
    const row = element?.closest<HTMLElement>(".\\@container");
    if (!element || !row) return undefined;
    const fit = () => {
      const { columns, cell } = mediaSet(row.clientWidth * ROW_SHARE, count, STILL_BOX.set.gap);
      element.style.setProperty("--sc-set-cols", String(columns));
      element.style.setProperty("--sc-set-cell", `${cell}px`);
      element.style.setProperty("--sc-set-gap", `${STILL_BOX.set.gap}px`);
    };
    fit();
    return observeResize(row, fit);
  };
  refs.set(count, ref);
  return ref;
}

/**
 * Props for upstream's media block. A lone picture keeps upstream's own shape (192 px tall, as
 * wide as it is), which the web sizes from the file without moving the chat; a snapshot keeps
 * its frame; a guest's or a folded message's media stays in its bubble.
 */
export function mediaSetRoot(
  standalone: boolean,
  images: ReadonlyArray<{ readonly source?: { readonly kind: string } | undefined }>,
  videos: number,
) {
  const count = images.length + videos;
  const lone = videos === 0 && images.length === 1;
  const snapshot = images.some((image) => image.source?.kind === "snap-shot");
  if (!standalone || count === 0 || lone || snapshot) return {};
  return { "data-stemcells-media-set": "", ref: fitTo(count) };
}

/** Files sent alone stand as cards, side by side where two fit, the stack's right edge kept. */
export const FILE_CARDS = "flex flex-wrap justify-end gap-1";
