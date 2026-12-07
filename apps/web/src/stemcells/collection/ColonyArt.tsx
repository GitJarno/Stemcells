// Morphogenetic Colony artwork for Web/Mac: 10 evolutionary stages (`Spore` 0 .. `Apex` 9)
// across 5 distinct cellular/architectural habitat forms, painted in each provider's CSS hue.

import type { ColonyIdentity } from "../../../../../stemcells/words/progression.ts";

export function ColonyArt(props: {
  readonly form: ColonyIdentity["form"];
  readonly stage: number;
  readonly tint: string;
}) {
  const { form, stage, tint } = props;
  const s = Math.max(0, Math.min(9, Math.floor(stage)));

  return (
    <svg width={148} height={78} viewBox="0 0 140 78" aria-hidden="true">
      <rect x={18} y={66} width={104} height={4} rx={2} fill={tint} opacity={0.22 + s * 0.02} />
      {s >= 2 ? (
        <ellipse cx={70} cy={67} rx={22 + s * 3.5} ry={4} fill={tint} opacity={0.14} />
      ) : null}
      {s >= 8 ? (
        <ellipse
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

      {s >= 1 ? <circle cx={44} cy={44 - s * 2} r={1.8} fill={tint} opacity={0.65} /> : null}
      {s >= 3 ? <circle cx={98} cy={38 - s * 1.5} r={2} fill={tint} opacity={0.6} /> : null}
      {s >= 5 ? <circle cx={30} cy={30} r={1.6} fill={tint} opacity={0.5} /> : null}
      {s >= 6 ? <circle cx={112} cy={24} r={2.2} fill={tint} opacity={0.55} /> : null}
      {s >= 9 ? <circle cx={70} cy={6} r={3} fill={tint} opacity={0.95} /> : null}
    </svg>
  );
}

function PrismForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const tipY = Math.max(10, 50 - s * 4.4);
  const halfW = 8 + Math.min(12, s * 1.3);
  return (
    <>
      {s >= 5 ? (
        <>
          <polygon points={`28,${58 - s} 38,66 20,66`} fill={tint} opacity={0.38} />
          <polygon points={`112,${58 - s} 120,66 102,66`} fill={tint} opacity={0.38} />
        </>
      ) : null}
      {s >= 2 ? (
        <>
          <polygon points={`46,${52 - s * 2.1} 58,66 36,66`} fill={tint} opacity={0.58} />
          <polygon points={`94,${52 - s * 2.1} 104,66 82,66`} fill={tint} opacity={0.58} />
        </>
      ) : null}
      <polygon points={`70,${tipY} ${70 + halfW},66 ${70 - halfW},66`} fill={tint} opacity={0.9} />
      {s >= 4 ? (
        <polygon
          points={`70,${tipY + 12} ${70 + halfW * 0.35},56 ${70 - halfW * 0.35},56`}
          fill="currentColor"
          opacity={0.22}
        />
      ) : null}
      {s >= 7 ? <circle cx={70} cy={tipY + 6} r={2.8} fill="currentColor" opacity={0.75} /> : null}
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
          <rect
            x={32}
            y={48 - s * 1.4}
            width={18}
            height={18 + s * 1.4}
            rx={5}
            fill={tint}
            opacity={0.52}
          />
          <rect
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
          <circle cx={41} cy={48 - s * 1.4} r={9} fill={tint} opacity={0.62} />
          <circle cx={99} cy={48 - s * 1.4} r={9} fill={tint} opacity={0.62} />
        </>
      ) : null}
      <rect
        x={70 - w / 2}
        y={domeTop + 10}
        width={w}
        height={66 - (domeTop + 10)}
        rx={4}
        fill={tint}
        opacity={0.88}
      />
      <path
        d={`M ${70 - w / 2} ${domeTop + 12} Q 70 ${domeTop - 6} ${70 + w / 2} ${domeTop + 12} Z`}
        fill={tint}
      />
      {s >= 2 ? (
        <rect x={65} y={50} width={10} height={16} rx={5} fill="currentColor" opacity={0.22} />
      ) : null}
      {s >= 4 ? (
        <>
          <circle cx={61} cy={domeTop + 20} r={2.4} fill="currentColor" opacity={0.65} />
          <circle cx={79} cy={domeTop + 20} r={2.4} fill="currentColor" opacity={0.65} />
        </>
      ) : null}
    </>
  );
}

function CircuitForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const topY = Math.max(16, 52 - s * 4);
  return (
    <>
      <rect
        x={46 - s * 2}
        y={52}
        width={48 + s * 4}
        height={14}
        rx={3}
        fill={tint}
        opacity={0.55}
      />
      {s >= 2 ? (
        <rect
          x={54 - s}
          y={topY + 12}
          width={32 + s * 2}
          height={42 - topY}
          rx={3}
          fill={tint}
          opacity={0.86}
        />
      ) : (
        <rect x={60} y={44} width={20} height={22} rx={3} fill={tint} opacity={0.86} />
      )}
      {s >= 4 ? (
        <>
          <line x1={52} y1={52} x2={52} y2={topY + 2} stroke={tint} strokeWidth={2.2} />
          <circle cx={52} cy={topY} r={3} fill={tint} />
          <line x1={88} y1={52} x2={88} y2={topY + 2} stroke={tint} strokeWidth={2.2} />
          <circle cx={88} cy={topY} r={3} fill={tint} />
        </>
      ) : null}
      {s >= 6 ? (
        <>
          <rect
            x={62}
            y={topY + 18}
            width={6}
            height={8}
            rx={1.5}
            fill="currentColor"
            opacity={0.6}
          />
          <rect
            x={72}
            y={topY + 18}
            width={6}
            height={8}
            rx={1.5}
            fill="currentColor"
            opacity={0.6}
          />
        </>
      ) : null}
    </>
  );
}

function TidepoolForm({ s, tint }: { readonly s: number; readonly tint: string }) {
  const r = 10 + s * 2.1;
  return (
    <>
      <ellipse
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
        <ellipse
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
      <path d={`M ${70 - r} 62 A ${r} ${r} 0 0 1 ${70 + r} 62 Z`} fill={tint} opacity={0.86} />
      {s >= 5 ? (
        <path
          d={`M ${70 - r * 0.5} 62 A ${r * 0.5} ${r * 0.5} 0 0 1 ${70 + r * 0.5} 62 Z`}
          fill="currentColor"
          opacity={0.25}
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
          <polygon
            points={`70,66 ${70 - spread},${h + 14} ${70 - spread * 0.4},66`}
            fill={tint}
            opacity={0.5}
          />
          <polygon
            points={`70,66 ${70 + spread},${h + 14} ${70 + spread * 0.4},66`}
            fill={tint}
            opacity={0.5}
          />
        </>
      ) : null}
      <polygon points={`70,${h} ${70 + 12},66 ${70 - 12},66`} fill={tint} opacity={0.9} />
      <circle cx={70} cy={h + 14} r={3 + s * 0.3} fill="currentColor" opacity={0.3} />
    </>
  );
}
