// The stages' glyphs (`stemcells/brand/mark.ts`), the web's paths stroked in the place's own colour.
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

import {
  ACTIVE_GLYPH,
  GLYPH_STROKE,
  GLYPH_VIEW_BOX,
  SETTLED_GLYPH,
} from "../../../../../stemcells/brand/mark.ts";

const ThemedPath = withUniwind(Path);

const GLYPHS = { active: ACTIVE_GLYPH, settled: SETTLED_GLYPH } as const;

export type StageGlyphName = keyof typeof GLYPHS;

export function StageGlyph(props: {
  readonly glyph: StageGlyphName;
  readonly size: number;
  readonly colorClassName: string;
}) {
  return (
    <Svg width={props.size} height={props.size} viewBox={GLYPH_VIEW_BOX}>
      <ThemedPath
        d={GLYPHS[props.glyph]}
        colorClassName={props.colorClassName}
        fill="none"
        stroke="currentColor"
        strokeWidth={GLYPH_STROKE}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
