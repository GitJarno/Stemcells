// Morphogenetic Colony artwork for React Native (`react-native-svg`): 10 evolutionary stages
// (`Spore` 0 .. `Apex` 9) across 5 distinct cellular/architectural habitat forms, painted in
// each provider's authentic tint. Static, GPU-idle, and crisp at any scale.

import Svg, { Circle, Ellipse, Line, Path, Polygon, Rect } from "react-native-svg";

import type { ColonyIdentity } from "../../../../../stemcells/words/progression.ts";

export function ColonyArt(props: {
  readonly form: ColonyIdentity["form"];
  /** Clamped visual stage 0..9. */
  readonly stage: number;
  readonly tint: string;
  readonly width?: number;
  readonly height?: number;
}) {
  const { form, stage, tint } = props;
  const w = props.width ?? 140;
  const h = props.height ?? 78;
  const s = Math.max(0, Math.min(9, Math.floor(stage)));

  return (
    <Svg width={w} height={h} viewBox="0 0 140 78">
      {/* Ground petri / horizon line */}
      <Rect x={18} y={66} width={104} height={4} rx={2} fill={tint} opacity={0.22 + s * 0.02} />
      {s >= 2 ? (
        <Ellipse cx={70} cy={67} rx={22 + s * 3.5} ry={4} fill={tint} opacity={0.14} />
      ) : null}

      {/* Apex orbital halo (stage 8..9) */}
      {s >= 8 ? (
        <Ellipse
          cx={70}
          cy={20}
          rx={s >= 9 ? 44 : 34}
          ry={7}
          fill="none"
          stroke={tint}
          strokeWidth={1.4}
          strokeDasharray="4 3"
          opacity={0.72}
        />
      ) : null}

      {form === "prism" ? (
        <PrismForm s={s} tint={tint} />
      ) : form === "coral" ? (
        <CoralForm s={s} tint={tint} />
      ) : form === "circuit" ? (
        <CircuitForm s={s} tint={tint} />
      ) : form === "tidepool" ? (
        <TidepoolForm s={s} tint={tint} />
      ) : (
        <BloomForm s={s} tint={tint} />
      )}

      {/* Ambient spore flecks growing with stage */}
      {s >= 1 ? <Circle cx={44} cy={44 - s * 2} r={1.8} fill={tint} opacity={0.65} /> : null}
      {s >= 3 ? <Circle cx={98} cy={38 - s * 1.5} r={2} fill={tint} opacity={0.6} /> : null}
      {s >= 5 ? <Circle cx={30} cy={30} r={1.6} fill={tint} opacity={0.5} /> : null}
      {s >= 6 ? <Circle cx={112} cy={24} r={2.2} fill={tint} opacity={0.55} /> : null}
      {s >= 9 ? <Circle cx={70} cy={6} r={3} fill={tint} opacity={0.95} /> : null}
    </Svg>
  );
}

function PrismForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const tipY = Math.max(10, 50 - s * 4.4);
  const halfW = 8 + Math.min(12, s * 1.3);
  return (
    <>
      {s >= 5 ? (
        <>
          <Polygon points={`28,${58 - s} 38,66 20,66`} fill={tint} opacity={0.38} />
          <Polygon points={`112,${58 - s} 120,66 102,66`} fill={tint} opacity={0.38} />
        </>
      ) : null}
      {s >= 2 ? (
        <>
          <Polygon points={`46,${52 - s * 2.1} 58,66 36,66`} fill={tint} opacity={0.58} />
          <Polygon points={`94,${52 - s * 2.1} 104,66 82,66`} fill={tint} opacity={0.58} />
        </>
      ) : null}
      <Polygon points={`70,${tipY} ${70 + halfW},66 ${70 - halfW},66`} fill={tint} opacity={0.9} />
      {s >= 4 ? (
        <Polygon
          points={`70,${tipY + 12} ${70 + halfW * 0.35},56 ${70 - halfW * 0.35},56`}
          fill="#ffffff"
          opacity={0.28}
        />
      ) : null}
      {s >= 7 ? <Circle cx={70} cy={tipY + 6} r={2.8} fill="#ffffff" opacity={0.85} /> : null}
    </>
  );
}

function CoralForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const domeTop = Math.max(14, 48 - s * 3.8);
  const w = 22 + s * 2.4;
  return (
    <>
      {s >= 3 ? (
        <>
          <Rect
            x={32}
            y={48 - s * 1.4}
            width={18}
            height={18 + s * 1.4}
            rx={5}
            fill={tint}
            opacity={0.52}
          />
          <Rect
            x={90}
            y={48 - s * 1.4}
            width={18}
            height={18 + s * 1.4}
            rx={5}
            fill={tint}
            opacity={0.52}
          />
        </>
      ) : null}
      {s >= 6 ? (
        <>
          <Circle cx={41} cy={48 - s * 1.4} r={9} fill={tint} opacity={0.62} />
          <Circle cx={99} cy={48 - s * 1.4} r={9} fill={tint} opacity={0.62} />
        </>
      ) : null}
      <Rect
        x={70 - w / 2}
        y={domeTop + 10}
        width={w}
        height={66 - (domeTop + 10)}
        rx={4}
        fill={tint}
        opacity={0.88}
      />
      <Path
        d={`M ${70 - w / 2} ${domeTop + 12} Q 70 ${domeTop - 6} ${70 + w / 2} ${domeTop + 12} Z`}
        fill={tint}
      />
      {s >= 2 ? (
        <Rect x={65} y={50} width={10} height={16} rx={5} fill="#ffffff" opacity={0.3} />
      ) : null}
      {s >= 4 ? (
        <>
          <Circle cx={61} cy={domeTop + 20} r={2.4} fill="#ffffff" opacity={0.75} />
          <Circle cx={79} cy={domeTop + 20} r={2.4} fill="#ffffff" opacity={0.75} />
        </>
      ) : null}
    </>
  );
}

function CircuitForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const topY = Math.max(16, 52 - s * 4);
  return (
    <>
      <Rect
        x={46 - s * 2}
        y={52}
        width={48 + s * 4}
        height={14}
        rx={3}
        fill={tint}
        opacity={0.55}
      />
      {s >= 2 ? (
        <Rect
          x={54 - s}
          y={topY + 12}
          width={32 + s * 2}
          height={42 - topY}
          rx={3}
          fill={tint}
          opacity={0.86}
        />
      ) : (
        <Rect x={60} y={44} width={20} height={22} rx={3} fill={tint} opacity={0.86} />
      )}
      {s >= 4 ? (
        <>
          <Line x1={52} y1={52} x2={52} y2={topY + 2} stroke={tint} strokeWidth={2.2} />
          <Circle cx={52} cy={topY} r={3} fill={tint} />
          <Line x1={88} y1={52} x2={88} y2={topY + 2} stroke={tint} strokeWidth={2.2} />
          <Circle cx={88} cy={topY} r={3} fill={tint} />
        </>
      ) : null}
      {s >= 6 ? (
        <>
          <Rect x={62} y={topY + 18} width={6} height={8} rx={1.5} fill="#ffffff" opacity={0.7} />
          <Rect x={72} y={topY + 18} width={6} height={8} rx={1.5} fill="#ffffff" opacity={0.7} />
        </>
      ) : null}
    </>
  );
}

function TidepoolForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const r = 10 + s * 2.1;
  return (
    <>
      <Ellipse
        cx={70}
        cy={62}
        rx={r + 18}
        ry={6}
        fill="none"
        stroke={tint}
        strokeWidth={1.6}
        opacity={0.45}
      />
      {s >= 3 ? (
        <Ellipse
          cx={70}
          cy={58}
          rx={r + 8}
          ry={5}
          fill="none"
          stroke={tint}
          strokeWidth={1.6}
          opacity={0.65}
        />
      ) : null}
      <Path d={`M ${70 - r} 62 A ${r} ${r} 0 0 1 ${70 + r} 62 Z`} fill={tint} opacity={0.86} />
      {s >= 5 ? (
        <Path
          d={`M ${70 - r * 0.5} 62 A ${r * 0.5} ${r * 0.5} 0 0 1 ${70 + r * 0.5} 62 Z`}
          fill="#ffffff"
          opacity={0.32}
        />
      ) : null}
    </>
  );
}

function BloomForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const spread = 12 + s * 3.2;
  const h = Math.max(12, 48 - s * 4);
  return (
    <>
      {s >= 3 ? (
        <>
          <Polygon
            points={`70,66 ${70 - spread},${h + 14} ${70 - spread * 0.4},66`}
            fill={tint}
            opacity={0.5}
          />
          <Polygon
            points={`70,66 ${70 + spread},${h + 14} ${70 + spread * 0.4},66`}
            fill={tint}
            opacity={0.5}
          />
        </>
      ) : null}
      <Polygon points={`70,${h} ${70 + 12},66 ${70 - 12},66`} fill={tint} opacity={0.9} />
      <Circle cx={70} cy={h + 14} r={3 + s * 0.3} fill="#ffffff" opacity={0.4} />
    </>
  );
}
