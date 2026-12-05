import type { SVGProps } from "react";

import {
  ACTIVE_GLYPH,
  GLYPH_STROKE,
  GLYPH_VIEW_BOX,
  SETTLED_GLYPH,
} from "../../../../../stemcells/brand/mark.ts";

// The stages' glyphs (`stemcells/brand/mark.ts`), sized and coloured by their place as an icon is.

type GlyphProps = Omit<SVGProps<SVGSVGElement>, "ref" | "d">;

function Glyph(props: GlyphProps & { readonly d: string }) {
  const { d, ...rest } = props;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox={GLYPH_VIEW_BOX}
      fill="none"
      stroke="currentColor"
      strokeWidth={GLYPH_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      <path d={d} />
    </svg>
  );
}

/** Active's bolt, and Wake's. */
export function ActiveIcon(props: GlyphProps) {
  return <Glyph d={ACTIVE_GLYPH} {...props} />;
}

/** Settled's crescent, and Settle's. */
export function SettledIcon(props: GlyphProps) {
  return <Glyph d={SETTLED_GLYPH} {...props} />;
}
