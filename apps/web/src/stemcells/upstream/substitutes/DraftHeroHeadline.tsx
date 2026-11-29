// Replaces `components/chat/DraftHeroHeadline.tsx` (`plugin.ts`): in a Cell's
// pane, the new chat's scene runs across the chat's top with the headline on
// its shore (`stemcells/ascii/AsciiScene.tsx`); where it can't, and outside a
// pane, Aski stands over the headline (`stemcells/aski/AskiStanding.tsx`).
import { type ComponentProps, use } from "react";

import { DraftHeroHeadline as UpstreamHeadline } from "../../../components/chat/DraftHeroHeadline";
import { AsciiScene } from "../../ascii/AsciiScene";
import { AskiStanding } from "../../aski/AskiStanding";
import { PaneCellContext } from "../../tabs/paneCell";

export * from "../../../components/chat/DraftHeroHeadline";

export function DraftHeroHeadline(props: ComponentProps<typeof UpstreamHeadline>) {
  const cell = use(PaneCellContext);
  const headline = <UpstreamHeadline {...props} />;
  const standing = (
    <div className="relative w-full">
      <AskiStanding draftId={cell?.draftId ?? null} />
      {headline}
    </div>
  );
  if (cell === null || props.draftId === null) return standing;
  return (
    <AsciiScene
      draftId={props.draftId}
      environmentId={cell.environmentId}
      projectRef={props.activeProjectRef}
      fallback={standing}
    >
      {headline}
    </AsciiScene>
  );
}
