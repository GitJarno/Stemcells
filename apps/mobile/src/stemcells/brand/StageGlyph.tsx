// The stages' glyphs (`stemcells/brand/mark.ts`), the web's paths stroked in the place's own colour.
import Svg, { Circle, Path } from "react-native-svg";
import { withUniwind } from "uniwind";

import {
  GLYPH_VIEW_BOX,
  STAGE_GLYPHS,
  type StageGlyphName,
  type StageGlyphSpec,
} from "../../../../../stemcells/brand/mark.ts";

const ThemedSvg = withUniwind(Svg);

export type { StageGlyphName };

export function StageGlyph(props: {
  readonly glyph: StageGlyphName;
  readonly size: number;
  readonly colorClassName: string;
  readonly active?: boolean;
}) {
  const spec: StageGlyphSpec = STAGE_GLYPHS[props.glyph];
  const active = props.active === true;
  const filled = active && spec.fillOnActive === true;
  const strokeWidth = active ? spec.activeStrokeWidth : spec.strokeWidth;
  return (
    <ThemedSvg
      width={props.size}
      height={props.size}
      viewBox={GLYPH_VIEW_BOX}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      colorClassName={props.colorClassName}
      accessible={false}
    >
      {spec.paths.map((d) => (
        <Path key={d} d={d} fill={filled ? "currentColor" : "none"} />
      ))}
      {spec.dot ? (
        <Circle
          cx={spec.dot.cx}
          cy={spec.dot.cy}
          r={active ? spec.dot.activeR : spec.dot.r}
          fill="currentColor"
          stroke="none"
        />
      ) : null}
    </ThemedSvg>
  );
}
