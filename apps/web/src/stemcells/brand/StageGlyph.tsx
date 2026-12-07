import type { SVGProps } from "react";

import {
  GLYPH_VIEW_BOX,
  STAGE_GLYPHS,
  type StageGlyphName,
  type StageGlyphSpec,
} from "../../../../../stemcells/brand/mark.ts";

// The stages' glyphs (`stemcells/brand/mark.ts`), sized and coloured by their place as an icon is.

type GlyphProps = Omit<SVGProps<SVGSVGElement>, "ref"> & {
  readonly active?: boolean;
};

function Glyph(props: GlyphProps & { readonly glyph: StageGlyphName }) {
  const { glyph, active = false, ...rest } = props;
  const spec: StageGlyphSpec = STAGE_GLYPHS[glyph];
  const filled = active && spec.fillOnActive === true;
  const strokeWidth = active ? spec.activeStrokeWidth : spec.strokeWidth;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox={GLYPH_VIEW_BOX}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {spec.paths.map((d) => (
        <path key={d} d={d} fill={filled ? "currentColor" : "none"} />
      ))}
      {spec.dot ? (
        <circle
          cx={spec.dot.cx}
          cy={spec.dot.cy}
          r={active ? spec.dot.activeR : spec.dot.r}
          fill="currentColor"
          stroke="none"
        />
      ) : null}
    </svg>
  );
}

/** Input's question mark. */
export function InputIcon(props: GlyphProps) {
  return <Glyph glyph="input" {...props} />;
}

/** Active's bolt, and Wake's. */
export function ActiveIcon(props: GlyphProps) {
  return <Glyph glyph="active" {...props} />;
}

/** Settled's completion ring, and Settle's. */
export function SettledIcon(props: GlyphProps) {
  return <Glyph glyph="settled" {...props} />;
}
