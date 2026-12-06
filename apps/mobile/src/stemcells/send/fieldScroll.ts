// Which of its lines the composer's editor showed as Send was pressed, for the typed words' ghost
// to show the same ones. The editor scrolls to keep its caret in sight (`scrollRectToVisible` in
// `modules/t3-composer-editor`), so words taller than it show the caret's line at its foot.

/** A line of the typed words as React Native laid them out (`onTextLayout`). */
export interface LaidLine {
  readonly y: number;
  readonly height: number;
  readonly text: string;
}

/** How far (px) the editor had scrolled `lines`, laid out at its width, with the caret at `caret`. */
export function fieldScroll(
  lines: ReadonlyArray<LaidLine>,
  editor: { readonly caret: number | null; readonly inset: number; readonly height: number },
): number {
  const last = lines.at(-1);
  if (last === undefined || editor.caret === null) return 0;
  const most = Math.max(0, last.y + last.height + 2 * editor.inset - editor.height);
  let start = 0;
  for (const line of lines) {
    start += line.text.length;
    if (editor.caret < start || line === last) {
      const below = editor.inset + line.y + line.height - editor.height;
      return line === last ? most : Math.min(most, Math.max(0, below));
    }
  }
  return 0;
}

/**
 * Synchronous frame-0 scroll estimate before native `onTextLayout` arrives, so a long message's
 * ghost stands on the first frame instead of stalling Send while CoreText lays out the full body.
 */
export function estimateFieldScroll(
  text: string,
  editor: {
    readonly width: number;
    readonly height: number;
    readonly inset: number;
    readonly caret: number | null;
  } | null,
  look: { readonly fontSize: number; readonly lineHeight: number } | null,
): number {
  if (editor === null || look === null || editor.caret === null || look.lineHeight <= 0) return 0;
  const visibleHeight = editor.height - 2 * editor.inset;
  if (visibleHeight <= 0) return 0;
  const charsPerLine = Math.max(1, Math.floor(editor.width / Math.max(1, look.fontSize * 0.56)));
  const paragraphs = text.split("\n");
  let totalLines = 0;
  let caretLine = 0;
  let seen = 0;
  let foundCaret = false;
  for (let index = 0; index < paragraphs.length; index += 1) {
    const paragraph = paragraphs[index]!;
    const wrapped = Math.max(1, Math.ceil(paragraph.length / charsPerLine));
    const end = seen + paragraph.length + (index < paragraphs.length - 1 ? 1 : 0);
    if (!foundCaret && (editor.caret <= end || index === paragraphs.length - 1)) {
      const offsetInParagraph = Math.max(0, Math.min(paragraph.length, editor.caret - seen));
      caretLine = totalLines + Math.min(wrapped - 1, Math.floor(offsetInParagraph / charsPerLine));
      foundCaret = true;
    }
    totalLines += wrapped;
    seen = end;
  }
  const most = Math.max(0, totalLines * look.lineHeight + 2 * editor.inset - editor.height);
  if (most === 0) return 0;
  if (caretLine >= totalLines - 1) return most;
  const below = editor.inset + (caretLine + 1) * look.lineHeight - editor.height;
  return Math.min(most, Math.max(0, below));
}
