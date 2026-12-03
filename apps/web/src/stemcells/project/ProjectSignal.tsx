import { type ProjectRefs, useProjectSignal } from "../upstream/projectUse";

/**
 * A project's row in the new chat's picker, after its name: how many of its Cells are awake and
 * when it was last used (`stemcells/projects/signal.ts`), as the phone's list says it. Upstream's
 * picker hands it each row's projects (`components/chat/DraftHeroHeadline.tsx`).
 */
export function ProjectSignal(props: { readonly refs: ProjectRefs }) {
  const signal = useProjectSignal(props.refs);
  if (signal === null) return null;
  return (
    <span className="shrink-0 whitespace-nowrap text-muted-foreground text-xs tabular-nums">
      {signal}
    </span>
  );
}
