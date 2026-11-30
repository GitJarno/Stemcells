// A Cell cut around a mark at its side, as an avatar is around its status: the cut is the Cell's
// own, so whatever stands behind it (glass, the page) shows through, never a painted ring.

import type { ReactNode } from "react";
import { Defs, G, Mask, Rect } from "react-native-svg";

/** A rounded square cut from a Cell's picture, in points from its box's top left. */
export type Notch = {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly radius: number;
};

/**
 * A picture's inks with `notch` cut out. `box` is where the Cell's box starts in the picture's
 * units and `unit` the points one unit is drawn.
 */
export function Notched(props: {
  readonly notch: Notch | undefined;
  readonly width: number;
  readonly height: number;
  readonly box: { readonly x: number; readonly y: number };
  readonly unit: number;
  readonly children: ReactNode;
}) {
  const { notch, unit } = props;
  if (notch === undefined) return props.children;
  return (
    <>
      <Defs>
        <Mask
          id="notch"
          maskUnits="userSpaceOnUse"
          x={0}
          y={0}
          width={props.width}
          height={props.height}
        >
          <Rect x={0} y={0} width={props.width} height={props.height} fill="white" />
          <Rect
            x={props.box.x + notch.x / unit}
            y={props.box.y + notch.y / unit}
            width={notch.size / unit}
            height={notch.size / unit}
            rx={notch.radius / unit}
            fill="black"
          />
        </Mask>
      </Defs>
      <G mask="url(#notch)">{props.children}</G>
    </>
  );
}
