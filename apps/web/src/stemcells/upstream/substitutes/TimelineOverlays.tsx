// Replaces `components/chat/TimelineOverlays.tsx` (`plugin.ts`): the button back to a chat's end
// docks at the composer's top right, as the phone's dock does (`composer/endDock.css`), and says
// Subcell where the chat's summary says subagent ("Subcell waiting · 2 queued";
// `stemcells/words/subcells.ts`).
import { T } from "gt-react";
import { ChevronDownIcon } from "lucide-react";
import type { ComponentProps, CSSProperties } from "react";

import { ScrollToEndButton as UpstreamScrollToEndButton } from "../../../components/chat/TimelineOverlays";
import { Button } from "../../../components/ui/button";
import { inSubcellWords } from "../../../../../../stemcells/words/subcells.ts";
import "../../composer/endDock.css";

export * from "../../../components/chat/TimelineOverlays";

export function ScrollToEndButton(props: ComponentProps<typeof UpstreamScrollToEndButton>) {
  const summary = props.summary === null ? null : inSubcellWords(props.summary);
  return (
    <div
      data-stemcells-end-dock=""
      className="pointer-events-none absolute inset-x-0 z-30"
      style={{ "--sc-end-dock-clearance": `${props.bottom}px` } as CSSProperties}
    >
      {/* The composer's own lane and width, so the row's right edge is the composer's. */}
      <div className="chat-composer-lane">
        <div
          data-stemcells-end-dock-row=""
          className="mx-auto flex w-full max-w-(--chat-content-max-width) justify-end"
        >
          <Button
            data-scroll-to-end="true"
            onPointerDown={(event) => event.preventDefault()}
            onClick={props.onScrollToEnd}
            className="pointer-events-auto"
            size={summary === null ? "icon" : "default"}
            variant="glass"
          >
            <ChevronDownIcon />
            <span className="sr-only">
              <T>Scroll to end</T>
            </span>
            {summary === null ? null : <span className="text-muted-foreground">{summary}</span>}
          </Button>
        </div>
      </div>
    </div>
  );
}
