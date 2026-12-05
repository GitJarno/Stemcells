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
