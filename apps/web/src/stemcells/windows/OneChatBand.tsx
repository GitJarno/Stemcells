/**
 * The quiet top band in One chat (vanilla non-tabular) mode: drags the window across its width,
 * and offers native pop-out, merge into main window, and Gather / Put back controls at its right
 * edge when running in the desktop app.
 */
import { SquareArrowDownLeft, SquareArrowOutUpRight } from "lucide-react";

import type { CellRef } from "../tabs/layout";
import { shortcutLabel } from "../upstream/keys";
import { Button, Tooltip, TooltipPopup, TooltipTrigger } from "../upstream/ui";
import { GatherButton } from "./GatherButton";
import { mergeIntoMainWindow, POPOUT_SHORTCUT, popOutCell, useWindowRole } from "./popout";

export function OneChatBand(props: {
  /** Focused Cell in this window; null for Aski or while no chat is focused. */
  readonly cell: CellRef | null;
}) {
  const role = useWindowRole();
  if (!role.desktop) return <div data-stemcells-band="" aria-hidden />;
  const showMerge = role.many && !role.isLead;
  const showPopout = props.cell !== null && !showMerge;
  return (
    <div data-stemcells-band="">
      <div data-stemcells-band-actions="">
        {showMerge ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Merge into main window"
                  onClick={() => void mergeIntoMainWindow()}
                />
              }
            >
              <SquareArrowDownLeft />
            </TooltipTrigger>
            <TooltipPopup>Merge into main window</TooltipPopup>
          </Tooltip>
        ) : null}
        {showPopout ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Open in new window"
                  onClick={() => {
                    if (props.cell) void popOutCell(props.cell);
                  }}
                />
              }
            >
              <SquareArrowOutUpRight />
            </TooltipTrigger>
            <TooltipPopup>{`Open in new window (${shortcutLabel(POPOUT_SHORTCUT)})`}</TooltipPopup>
          </Tooltip>
        ) : null}
        <GatherButton />
      </div>
    </div>
  );
}
