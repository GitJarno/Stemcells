// Architectural Specimen Colony artwork for Web/Mac: 10 evolutionary stages (`Spore` 0 .. `Apex` 9)
// across 5 distinct cellular/architectural habitat forms, painted in each provider's authentic hue
// with atmospheric radial lighting, dual-facet shading, and precision observatory hairlines.

import { useId } from "react";

import type { ColonyIdentity } from "../../../../../stemcells/words/progression.ts";

const CX = 110;
const FLOOR = 84;

export function ColonyArt(props: {
  readonly form: ColonyIdentity["form"];
  readonly stage: number;
  readonly tint: string;
}) {
  const { form, stage, tint } = props;
  const s = Math.max(0, Math.min(9, Math.floor(stage)));
  const uid = useId().replaceAll(":", "");

  const glowId = `cg-${uid}`;
  const mainGradId = `cm-${uid}`;
  const shadowGradId = `cs-${uid}`;
  const horizonId = `ch-${uid}`;
  const coreId = `cc-${uid}`;

  return (
    <svg
      className="h-[102px] w-full"
      viewBox="0 0 220 104"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={glowId} cx="50%" cy="74%" rx="48%" ry="58%">
          <stop offset="0%" stopColor={tint} stopOpacity={0.28 + s * 0.018} />
          <stop offset="48%" stopColor={tint} stopOpacity={0.09 + s * 0.006} />
          <stop offset="100%" stopColor={tint} stopOpacity={0} />
        </radialGradient>
        <linearGradient id={mainGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.55} />
          <stop offset="22%" stopColor={tint} stopOpacity={0.95} />
          <stop offset="100%" stopColor={tint} stopOpacity={0.38} />
        </linearGradient>
        <linearGradient id={shadowGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={tint} stopOpacity={0.68} />
          <stop offset="100%" stopColor={tint} stopOpacity={0.18} />
        </linearGradient>
        <linearGradient id={horizonId} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={tint} stopOpacity={0} />
          <stop offset="22%" stopColor={tint} stopOpacity={0.28} />
          <stop offset="50%" stopColor={tint} stopOpacity={0.55} />
          <stop offset="78%" stopColor={tint} stopOpacity={0.28} />
          <stop offset="100%" stopColor={tint} stopOpacity={0} />
        </linearGradient>
        <radialGradient id={coreId} cx="50%" cy="50%" rx="50%" ry="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity={0.92} />
          <stop offset="45%" stopColor={tint} stopOpacity={0.75} />
          <stop offset="100%" stopColor={tint} stopOpacity={0} />
        </radialGradient>
      </defs>

      <rect x={0} y={0} width={220} height={104} fill={`url(#${glowId})`} />

      <path
        d={`M 36 ${FLOOR} A 74 74 0 0 1 184 ${FLOOR}`}
        fill="none"
        stroke={tint}
        strokeOpacity={0.1}
        strokeWidth={0.75}
      />
      {s >= 3 ? (
        <path
          d={`M 58 ${FLOOR} A 52 52 0 0 1 162 ${FLOOR}`}
          fill="none"
          stroke={tint}
          strokeOpacity={0.12}
          strokeWidth={0.65}
          strokeDasharray="2 3"
        />
      ) : null}
      <line
        x1={CX}
        y1={14}
        x2={CX}
        y2={FLOOR}
        stroke={tint}
        strokeOpacity={0.08}
        strokeWidth={0.6}
      />

      <ellipse
        cx={CX}
        cy={FLOOR + 2}
        rx={34 + s * 4.8}
        ry={5}
        fill={tint}
        opacity={0.14 + s * 0.01}
      />
      <line x1={16} y1={FLOOR} x2={204} y2={FLOOR} stroke={`url(#${horizonId})`} strokeWidth={1} />
      <line
        x1={CX - 54}
        y1={FLOOR - 2}
        x2={CX - 54}
        y2={FLOOR + 2}
        stroke={tint}
        strokeOpacity={0.28}
        strokeWidth={0.75}
      />
      <line
        x1={CX + 54}
        y1={FLOOR - 2}
        x2={CX + 54}
        y2={FLOOR + 2}
        stroke={tint}
        strokeOpacity={0.28}
        strokeWidth={0.75}
      />

      {s >= 7 ? (
        <>
          <ellipse
            cx={CX}
            cy={34 - (s - 7) * 2.5}
            rx={44 + (s - 7) * 6}
            ry={8.5}
            fill="none"
            stroke={tint}
            strokeWidth={0.9}
            strokeOpacity={0.48}
          />
          <circle
            cx={CX - (44 + (s - 7) * 6)}
            cy={34 - (s - 7) * 2.5}
            r={1.8}
            fill="currentColor"
            opacity={0.8}
          />
          <circle
            cx={CX + (44 + (s - 7) * 6)}
            cy={34 - (s - 7) * 2.5}
            r={1.8}
            fill={tint}
            opacity={0.9}
          />
        </>
      ) : null}

      {form === "prism" ? (
        <PrismForm
          s={s}
          tint={tint}
          mainGrad={mainGradId}
          shadowGrad={shadowGradId}
          core={coreId}
        />
      ) : form === "coral" ? (
        <CoralForm
          s={s}
          tint={tint}
          mainGrad={mainGradId}
          shadowGrad={shadowGradId}
          core={coreId}
        />
      ) : form === "circuit" ? (
        <CircuitForm
          s={s}
          tint={tint}
          mainGrad={mainGradId}
          shadowGrad={shadowGradId}
          core={coreId}
        />
      ) : form === "tidepool" ? (
        <TidepoolForm
          s={s}
          tint={tint}
          mainGrad={mainGradId}
          shadowGrad={shadowGradId}
          core={coreId}
        />
      ) : (
        <BloomForm
          s={s}
          tint={tint}
          mainGrad={mainGradId}
          shadowGrad={shadowGradId}
          core={coreId}
        />
      )}

      <circle cx={68} cy={56 - s * 2.2} r={1.3} fill={tint} opacity={0.55} />
      {s >= 2 ? (
        <circle cx={154} cy={52 - s * 2} r={1.5} fill="currentColor" opacity={0.5} />
      ) : null}
      {s >= 4 ? <circle cx={50} cy={44 - s} r={1.2} fill={tint} opacity={0.48} /> : null}
      {s >= 6 ? <circle cx={170} cy={38 - s * 0.8} r={1.6} fill={tint} opacity={0.58} /> : null}
      {s >= 8 ? (
        <>
          <circle cx={CX} cy={12} r={4.5} fill={`url(#${coreId})`} />
          <path
            d={`M ${CX} 7.5 L ${CX + 1.4} 10.6 L ${CX + 4.5} 12 L ${CX + 1.4} 13.4 L ${CX} 16.5 L ${CX - 1.4} 13.4 L ${CX - 4.5} 12 L ${CX - 1.4} 10.6 Z`}
            fill="currentColor"
            opacity={0.92}
          />
        </>
      ) : null}
    </svg>
  );
}

interface FormProps {
  readonly s: number;
  readonly tint: string;
  readonly mainGrad: string;
  readonly shadowGrad: string;
  readonly core: string;
}

function PrismForm({ s, tint, mainGrad, shadowGrad, core }: FormProps) {
  const tipY = Math.max(20, 56 - s * 3.8);
  const halfW = 13 + Math.min(13, s * 1.35);

  return (
    <>
      {s >= 4 ? (
        <>
          <polygon
            points={`56,${64 - s * 1.4} 66,${FLOOR} 46,${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.7}
          />
          <polygon
            points={`56,${64 - s * 1.4} 56,${FLOOR} 46,${FLOOR}`}
            fill={`url(#${mainGrad})`}
            opacity={0.45}
          />
          <polygon
            points={`164,${64 - s * 1.4} 174,${FLOOR} 154,${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.7}
          />
          <polygon
            points={`164,${64 - s * 1.4} 164,${FLOOR} 154,${FLOOR}`}
            fill={`url(#${mainGrad})`}
            opacity={0.45}
          />
        </>
      ) : null}

      {s >= 1 ? (
        <>
          <polygon
            points={`78,${56 - s * 2.2} 91,${FLOOR} 66,${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.85}
          />
          <polygon
            points={`78,${56 - s * 2.2} 78,${FLOOR} 66,${FLOOR}`}
            fill={`url(#${mainGrad})`}
            opacity={0.7}
          />
          <line
            x1={78}
            y1={56 - s * 2.2}
            x2={78}
            y2={FLOOR}
            stroke="currentColor"
            strokeOpacity={0.28}
            strokeWidth={0.75}
          />

          <polygon
            points={`142,${56 - s * 2.2} 154,${FLOOR} 129,${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.85}
          />
          <polygon
            points={`142,${56 - s * 2.2} 142,${FLOOR} 129,${FLOOR}`}
            fill={`url(#${mainGrad})`}
            opacity={0.7}
          />
          <line
            x1={142}
            y1={56 - s * 2.2}
            x2={142}
            y2={FLOOR}
            stroke="currentColor"
            strokeOpacity={0.28}
            strokeWidth={0.75}
          />
        </>
      ) : null}

      <polygon
        points={`${CX},${tipY} ${CX},${FLOOR} ${CX - halfW},${FLOOR}`}
        fill={`url(#${mainGrad})`}
      />
      <polygon
        points={`${CX},${tipY} ${CX + halfW},${FLOOR} ${CX},${FLOOR}`}
        fill={`url(#${shadowGrad})`}
      />
      <line
        x1={CX}
        y1={tipY}
        x2={CX}
        y2={FLOOR}
        stroke="currentColor"
        strokeOpacity={0.55}
        strokeWidth={0.9}
      />
      <line
        x1={CX}
        y1={tipY}
        x2={CX - halfW}
        y2={FLOOR}
        stroke="currentColor"
        strokeOpacity={0.3}
        strokeWidth={0.75}
      />
      <line
        x1={CX}
        y1={tipY}
        x2={CX + halfW}
        y2={FLOOR}
        stroke={tint}
        strokeOpacity={0.6}
        strokeWidth={0.75}
      />

      {s >= 3 ? (
        <polygon
          points={`${CX},${tipY + 14} ${CX + halfW * 0.34},${(tipY + FLOOR) / 2 + 6} ${CX},${FLOOR - 10} ${CX - halfW * 0.34},${(tipY + FLOOR) / 2 + 6}`}
          fill="currentColor"
          opacity={0.18}
        />
      ) : null}
      <circle cx={CX} cy={tipY + 9} r={4.5} fill={`url(#${core})`} />
    </>
  );
}

function CoralForm({ s, tint, mainGrad, shadowGrad, core }: FormProps) {
  const topY = Math.max(22, 54 - s * 3.4);
  const halfW = 19 + s * 1.4;
  const innerW = halfW * 0.56;
  const innerTop = topY + 16;

  return (
    <>
      {s >= 4 ? (
        <>
          <path
            d={`M 50 ${FLOOR} L 50 ${60 - s} A 14 14 0 0 1 78 ${60 - s} L 78 ${FLOOR} Z`}
            fill={`url(#${shadowGrad})`}
            opacity={0.62}
          />
          <path
            d={`M 142 ${FLOOR} L 142 ${60 - s} A 14 14 0 0 1 170 ${60 - s} L 170 ${FLOOR} Z`}
            fill={`url(#${shadowGrad})`}
            opacity={0.62}
          />
        </>
      ) : null}

      {s >= 1 ? (
        <>
          <path
            d={`M ${CX - halfW - 14} ${FLOOR} L ${CX - halfW - 14} ${54 - s * 1.6} A 13 13 0 0 1 ${CX - halfW + 12} ${54 - s * 1.6} L ${CX - halfW + 12} ${FLOOR} Z`}
            fill={`url(#${shadowGrad})`}
            opacity={0.82}
          />
          <path
            d={`M ${CX + halfW - 12} ${FLOOR} L ${CX + halfW - 12} ${54 - s * 1.6} A 13 13 0 0 1 ${CX + halfW + 14} ${54 - s * 1.6} L ${CX + halfW + 14} ${FLOOR} Z`}
            fill={`url(#${shadowGrad})`}
            opacity={0.82}
          />
        </>
      ) : null}

      <path
        d={`M ${CX - halfW} ${FLOOR} L ${CX - halfW} ${topY + halfW * 0.72} Q ${CX - halfW} ${topY} ${CX} ${topY} Q ${CX + halfW} ${topY} ${CX + halfW} ${topY + halfW * 0.72} L ${CX + halfW} ${FLOOR} Z`}
        fill={`url(#${mainGrad})`}
      />
      <path
        d={`M ${CX - halfW} ${FLOOR} L ${CX - halfW} ${topY + halfW * 0.72} Q ${CX - halfW} ${topY} ${CX} ${topY} Q ${CX + halfW} ${topY} ${CX + halfW} ${topY + halfW * 0.72} L ${CX + halfW} ${FLOOR}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.36}
        strokeWidth={0.85}
      />

      <path
        d={`M ${CX - innerW} ${FLOOR} L ${CX - innerW} ${innerTop + innerW * 0.75} Q ${CX - innerW} ${innerTop} ${CX} ${innerTop} Q ${CX + innerW} ${innerTop} ${CX + innerW} ${innerTop + innerW * 0.75} L ${CX + innerW} ${FLOOR} Z`}
        fill="var(--sc-surface)"
        opacity={0.32}
      />
      <path
        d={`M ${CX - innerW * 0.65} ${FLOOR} L ${CX - innerW * 0.65} ${innerTop + 10} Q ${CX} ${innerTop + 2} ${CX + innerW * 0.65} ${innerTop + 10} L ${CX + innerW * 0.65} ${FLOOR} Z`}
        fill={`url(#${core})`}
        opacity={0.62}
      />
      <line
        x1={CX - halfW + 4}
        y1={FLOOR - 10}
        x2={CX + halfW - 4}
        y2={FLOOR - 10}
        stroke="currentColor"
        strokeOpacity={0.18}
        strokeWidth={0.75}
      />
      {s >= 5 ? (
        <path
          d={`M ${CX - halfW * 0.8} ${topY - 6} Q ${CX} ${topY - 14} ${CX + halfW * 0.8} ${topY - 6}`}
          fill="none"
          stroke={tint}
          strokeOpacity={0.55}
          strokeWidth={1}
        />
      ) : null}
    </>
  );
}

function CircuitForm({ s, tint, mainGrad, shadowGrad, core }: FormProps) {
  const towerTop = Math.max(24, 52 - s * 3.1);
  const towerHalf = 15 + Math.min(11, s * 1.1);
  const plinthHalf = 32 + s * 2.4;

  return (
    <>
      <path
        d={`M ${CX - plinthHalf} ${FLOOR - 4} L ${CX - plinthHalf - 16} ${FLOOR - 4} L ${CX - plinthHalf - 22} ${FLOOR - 10}`}
        fill="none"
        stroke={tint}
        strokeOpacity={0.55}
        strokeWidth={1.1}
      />
      <circle cx={CX - plinthHalf - 23} cy={FLOOR - 11} r={2.1} fill={tint} opacity={0.85} />
      <path
        d={`M ${CX + plinthHalf} ${FLOOR - 4} L ${CX + plinthHalf + 16} ${FLOOR - 4} L ${CX + plinthHalf + 22} ${FLOOR - 10}`}
        fill="none"
        stroke={tint}
        strokeOpacity={0.55}
        strokeWidth={1.1}
      />
      <circle cx={CX + plinthHalf + 23} cy={FLOOR - 11} r={2.1} fill={tint} opacity={0.85} />

      {s >= 2 ? (
        <>
          <path
            d={`M ${CX - towerHalf} ${towerTop + 14} L ${CX - towerHalf - 14} ${towerTop + 14} L ${CX - towerHalf - 20} ${towerTop + 8}`}
            fill="none"
            stroke={tint}
            strokeOpacity={0.62}
            strokeWidth={1}
          />
          <circle
            cx={CX - towerHalf - 21}
            cy={towerTop + 7}
            r={2}
            fill="currentColor"
            opacity={0.78}
          />
          <path
            d={`M ${CX + towerHalf} ${towerTop + 14} L ${CX + towerHalf + 14} ${towerTop + 14} L ${CX + towerHalf + 20} ${towerTop + 8}`}
            fill="none"
            stroke={tint}
            strokeOpacity={0.62}
            strokeWidth={1}
          />
          <circle
            cx={CX + towerHalf + 21}
            cy={towerTop + 7}
            r={2}
            fill="currentColor"
            opacity={0.78}
          />
        </>
      ) : null}

      {s >= 3 ? (
        <>
          <rect
            x={CX - plinthHalf + 2}
            y={towerTop + 16}
            width={11}
            height={FLOOR - (towerTop + 16) - 8}
            rx={2}
            fill={`url(#${shadowGrad})`}
            opacity={0.8}
          />
          <rect
            x={CX + plinthHalf - 13}
            y={towerTop + 16}
            width={11}
            height={FLOOR - (towerTop + 16) - 8}
            rx={2}
            fill={`url(#${shadowGrad})`}
            opacity={0.8}
          />
        </>
      ) : null}

      <polygon
        points={`${CX - plinthHalf + 5},${FLOOR - 11} ${CX + plinthHalf - 5},${FLOOR - 11} ${CX + plinthHalf},${FLOOR} ${CX - plinthHalf},${FLOOR}`}
        fill={`url(#${shadowGrad})`}
      />
      <line
        x1={CX - plinthHalf + 5}
        y1={FLOOR - 11}
        x2={CX + plinthHalf - 5}
        y2={FLOOR - 11}
        stroke="currentColor"
        strokeOpacity={0.32}
        strokeWidth={0.8}
      />

      <polygon
        points={`${CX - towerHalf + 4},${towerTop} ${CX + towerHalf - 4},${towerTop} ${CX + towerHalf},${towerTop + 4} ${CX + towerHalf},${FLOOR - 10} ${CX - towerHalf},${FLOOR - 10} ${CX - towerHalf},${towerTop + 4}`}
        fill={`url(#${mainGrad})`}
      />
      <polygon
        points={`${CX - towerHalf + 4},${towerTop} ${CX + towerHalf - 4},${towerTop} ${CX + towerHalf},${towerTop + 4} ${CX + towerHalf},${FLOOR - 10} ${CX - towerHalf},${FLOOR - 10} ${CX - towerHalf},${towerTop + 4}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.36}
        strokeWidth={0.85}
      />

      <rect
        x={CX - 8}
        y={towerTop + 8}
        width={16}
        height={Math.max(10, FLOOR - towerTop - 26)}
        rx={2.5}
        fill="var(--sc-surface)"
        opacity={0.3}
      />
      <circle cx={CX} cy={towerTop + 15} r={5} fill={`url(#${core})`} />
      <line
        x1={CX - 5}
        y1={FLOOR - 22}
        x2={CX + 5}
        y2={FLOOR - 22}
        stroke="currentColor"
        strokeOpacity={0.4}
        strokeWidth={1}
      />
      {s >= 5 ? (
        <>
          <line
            x1={CX - 6}
            y1={towerTop}
            x2={CX - 6}
            y2={towerTop - 8}
            stroke={tint}
            strokeWidth={1.3}
          />
          <circle cx={CX - 6} cy={towerTop - 9.5} r={1.8} fill="currentColor" opacity={0.85} />
          <line
            x1={CX + 6}
            y1={towerTop}
            x2={CX + 6}
            y2={towerTop - 8}
            stroke={tint}
            strokeWidth={1.3}
          />
          <circle cx={CX + 6} cy={towerTop - 9.5} r={1.8} fill="currentColor" opacity={0.85} />
        </>
      ) : null}
    </>
  );
}

function TidepoolForm({ s, tint, mainGrad, shadowGrad, core }: FormProps) {
  const r = 17 + s * 2.1;
  return (
    <>
      <ellipse
        cx={CX}
        cy={FLOOR}
        rx={r + 30}
        ry={7.5}
        fill="none"
        stroke={tint}
        strokeWidth={0.9}
        opacity={0.32}
      />
      <ellipse
        cx={CX}
        cy={FLOOR - 1}
        rx={r + 16}
        ry={5.5}
        fill="none"
        stroke={tint}
        strokeWidth={1}
        opacity={0.5}
      />
      {s >= 3 ? (
        <ellipse
          cx={CX}
          cy={FLOOR - 3}
          rx={r + 6}
          ry={4}
          fill="none"
          stroke="currentColor"
          strokeWidth={0.8}
          opacity={0.3}
        />
      ) : null}

      <path
        d={`M ${CX - r} ${FLOOR} A ${r} ${r} 0 0 1 ${CX + r} ${FLOOR} Z`}
        fill={`url(#${mainGrad})`}
      />
      <path
        d={`M ${CX - r} ${FLOOR} A ${r} ${r} 0 0 1 ${CX + r} ${FLOOR}`}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.42}
        strokeWidth={0.9}
      />
      <path
        d={`M ${CX - r * 0.58} ${FLOOR} A ${r * 0.58} ${r * 0.58} 0 0 1 ${CX + r * 0.58} ${FLOOR} Z`}
        fill={`url(#${shadowGrad})`}
        opacity={0.7}
      />
      <circle cx={CX} cy={FLOOR - r * 0.45} r={6} fill={`url(#${core})`} />
    </>
  );
}

function BloomForm({ s, tint, mainGrad, shadowGrad, core }: FormProps) {
  const spread = 20 + s * 3.4;
  const topY = Math.max(20, 52 - s * 3.4);

  return (
    <>
      {s >= 4 ? (
        <>
          <polygon
            points={`${CX},${FLOOR} ${CX - spread - 12},${topY + 26} ${CX - spread * 0.45},${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.62}
          />
          <polygon
            points={`${CX},${FLOOR} ${CX + spread + 12},${topY + 26} ${CX + spread * 0.45},${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.62}
          />
        </>
      ) : null}
      {s >= 1 ? (
        <>
          <polygon
            points={`${CX},${FLOOR} ${CX - spread},${topY + 14} ${CX - spread * 0.25},${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.84}
          />
          <polygon
            points={`${CX},${FLOOR} ${CX + spread},${topY + 14} ${CX + spread * 0.25},${FLOOR}`}
            fill={`url(#${shadowGrad})`}
            opacity={0.84}
          />
        </>
      ) : null}
      <polygon
        points={`${CX},${topY} ${CX + 14},${FLOOR - 18} ${CX},${FLOOR} ${CX - 14},${FLOOR - 18}`}
        fill={`url(#${mainGrad})`}
      />
      <line
        x1={CX}
        y1={topY}
        x2={CX}
        y2={FLOOR}
        stroke="currentColor"
        strokeOpacity={0.48}
        strokeWidth={0.85}
      />
      <circle cx={CX} cy={(topY + FLOOR) / 2} r={6} fill={`url(#${core})`} />
      {s >= 6 ? (
        <>
          <line
            x1={CX}
            y1={topY - 2}
            x2={CX - 18}
            y2={topY - 12}
            stroke={tint}
            strokeOpacity={0.45}
            strokeWidth={0.8}
          />
          <line
            x1={CX}
            y1={topY - 2}
            x2={CX + 18}
            y2={topY - 12}
            stroke={tint}
            strokeOpacity={0.45}
            strokeWidth={0.8}
          />
        </>
      ) : null}
    </>
  );
}
