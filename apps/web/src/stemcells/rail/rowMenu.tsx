/**
 * The column's row menu: upstream's thread menu, opened on a row by a right-click or the
 * keyboard's menu key, as upstream's sidebar opens it on its thread rows. One for the column,
 * mounted once; Rename opens the row's own title for a new name.
 */
import { useEffect, useRef } from "react";
import { create } from "zustand";

import { RenameField } from "../rename/RenameField";
import { type ContextMenuSource, useCellMenuAt, useCellRenaming } from "../upstream/chatHeader";

type Ref = { readonly environmentId: string; readonly threadId: string };

interface MenuAt {
  readonly cell: Ref;
  readonly x: number;
  readonly y: number;
  readonly source: ContextMenuSource;
}

const useRowMenu = create<{ readonly at: MenuAt | null; readonly renaming: string | null }>(() => ({
  at: null,
  renaming: null,
}));

export function openRowMenu(at: MenuAt): void {
  useRowMenu.setState({ at });
}

/** Whether the row of `threadId` has its title open for a new name. */
export function useRowRenaming(threadId: string): boolean {
  return useRowMenu((state) => state.renaming === threadId);
}

const renameRow = (threadId: string | null) => useRowMenu.setState({ renaming: threadId });

export function RowMenu() {
  const at = useRowMenu((state) => state.at);
  const open = useCellMenuAt(at ? { ...at.cell, draftId: null } : null, () => {
    if (at) renameRow(at.cell.threadId);
  });
  const shown = useRef<MenuAt | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The menu is upstream's, shown by its own API once the row's chat is read for it.
  useEffect(() => {
    if (at === null || open === null || shown.current === at) return;
    shown.current = at;
    open({ x: at.x, y: at.y }, at.source);
  }, [at, open]);
  return null;
}

/** The row's title open for a new name: Enter or leaving keeps it, Escape doesn't. */
export function RowRename(props: { cell: Ref }) {
  const { title, commitRename } = useCellRenaming({ ...props.cell, draftId: null });
  return (
    <span
      data-cells-row-rename=""
      // The field's presses are its own, never the row's open.
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <RenameField
        value={title ?? ""}
        label="Title"
        onCommit={(value) => {
          const refused = commitRename(value);
          if (refused === undefined) renameRow(null);
          return refused;
        }}
        onCancel={() => renameRow(null)}
      />
    </span>
  );
}
