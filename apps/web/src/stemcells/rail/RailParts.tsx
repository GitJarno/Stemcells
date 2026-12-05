import { useNavigate } from "@tanstack/react-router";
import { ChartNoAxesColumnIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { useUsageEntryShown } from "../upstream/rail";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../upstream/ui";

/**
 * The rail's tooltip: to the right of the item, at once, its name and a
 * second line when there is more to say.
 */
export function RailTip(props: { title: string; detail?: string | null; trigger: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger delay={0} render={props.trigger} />
      <TooltipPopup side="right">
        <div data-stemcells-rail-tip="">
          <div>{props.title}</div>
          {props.detail ? <div data-stemcells-rail-tip-detail="">{props.detail}</div> : null}
        </div>
      </TooltipPopup>
    </Tooltip>
  );
}

/** One of the rail's items: a glyph on a plate, lit when it is where you are. */
export function RailButton(props: {
  label: string;
  detail?: string | null;
  on?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <RailTip
      title={props.label}
      detail={props.detail ?? null}
      trigger={
        <button
          type="button"
          aria-label={props.label}
          aria-current={props.on ? "page" : undefined}
          data-stemcells-rail-plate=""
          data-on={props.on ? "true" : "false"}
          onClick={props.onClick}
        >
          {props.children}
        </button>
      }
    />
  );
}

/** Usage's button in the column's foot, unless the person hid it in Settings. */
export function UsageButton(props: { on: boolean }) {
  const navigate = useNavigate();
  if (!useUsageEntryShown()) return null;
  return (
    <RailButton label="Usage" on={props.on} onClick={() => void navigate({ to: "/usage" })}>
      <ChartNoAxesColumnIcon />
    </RailButton>
  );
}

/** Where one of the capsule's faces stands, which says where its card opens. */
export type CardPlace = keyof typeof CARD_PLACE;

export const CARD_PLACE = {
  /** The Cells column's head: under the face, kept inside the window. */
  head: { side: "bottom", align: "end", sideOffset: 8 },
  /** The narrow rail's foot: beside it. */
  rail: { side: "right", align: "end", sideOffset: 10 },
  /** A pane's buttons: under the ring. */
  pane: { side: "bottom", align: "end", sideOffset: 8 },
} as const;
