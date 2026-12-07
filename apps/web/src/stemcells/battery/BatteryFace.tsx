import { useId } from "react";

import { type DiskPressure, FOOT_TONE } from "../disk/pressure";
import { batteryFaceLook, CELL_BODY } from "./face";
import type { MachineBattery } from "./marks";

/**
 * The Machines face: an upright power cell (28×32 viewBox) whose height matches the plan disc
 * beside it. Liquid rises from the bottom with a crisp meniscus, the charging bolt sits neatly
 * under the figure so 3 digits never crowd, a quiet machine shows an empty dimmed outline, and a
 * dot on its corner marks a low drive.
 */
export function BatteryFace(props: {
  battery: MachineBattery | null;
  drive: DiskPressure;
  appearance: "light" | "dark";
}) {
  const { battery, appearance } = props;
  const clipId = useId();
  const look = battery === null ? null : batteryFaceLook(battery, appearance);
  const quiet = look?.quiet === true;
  const charging = look?.bolt === true;
  const dark = appearance === "dark";
  const rimStroke = look?.rimColour ?? "currentColor";
  const rimOpacity = look?.rimColour !== null ? 0.92 : quiet ? 0.28 : dark ? 0.34 : 0.26;
  const wellOpacity = dark ? 0.08 : 0.06;
  const fillBottom = CELL_BODY.y + CELL_BODY.height;
  const fillY = look?.fill == null ? fillBottom : fillBottom - look.fill;
  return (
    <svg data-stemcells-battery="" viewBox="0 0 28 32" aria-hidden>
      {battery === null || look === null ? (
        <g fill="none" stroke="currentColor" strokeWidth="1.35" opacity="0.75">
          <rect x="6" y="8.5" width="16" height="11" rx="2.5" />
          <path d="M10.5 23.2h7" strokeLinecap="round" />
        </g>
      ) : (
        <>
          <defs>
            <clipPath id={clipId}>
              <rect
                x={CELL_BODY.x}
                y={CELL_BODY.y}
                width={CELL_BODY.width}
                height={CELL_BODY.height}
                rx={CELL_BODY.rx}
              />
            </clipPath>
          </defs>
          <rect
            x="9.8"
            y="1.8"
            width="8.4"
            height="2.2"
            rx="1.1"
            fill={rimStroke}
            opacity={rimOpacity}
          />
          <rect
            x={CELL_BODY.x}
            y={CELL_BODY.y}
            width={CELL_BODY.width}
            height={CELL_BODY.height}
            rx={CELL_BODY.rx}
            fill="currentColor"
            opacity={wellOpacity}
          />
          {look.fill === null ? null : (
            <g clipPath={`url(#${clipId})`}>
              <rect
                x={CELL_BODY.x}
                y={fillY}
                width={CELL_BODY.width}
                height={look.fill + 1}
                fill={look.fillColour ?? "currentColor"}
                opacity={look.fillOpacity}
              />
              {look.meniscus ? (
                <line
                  x1={CELL_BODY.x}
                  y1={fillY}
                  x2={CELL_BODY.x + CELL_BODY.width}
                  y2={fillY}
                  stroke={look.fillColour ?? "currentColor"}
                  strokeWidth="1.2"
                />
              ) : null}
            </g>
          )}
          <rect
            x={CELL_BODY.x}
            y={CELL_BODY.y}
            width={CELL_BODY.width}
            height={CELL_BODY.height}
            rx={CELL_BODY.rx}
            fill="none"
            stroke={rimStroke}
            strokeOpacity={rimOpacity}
            strokeWidth="1.2"
          />
          <text
            x="14"
            y={charging ? 15.1 : 17.6}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={battery.percent >= 100 ? 8.8 : 9.6}
            fontWeight="700"
            letterSpacing="-0.04em"
            fill={look.numberColour ?? "currentColor"}
            opacity={quiet ? 0.45 : 1}
          >
            {battery.percent}
          </text>
          {charging ? (
            <path
              d="M14.9 20.5 12.4 24.0h1.5l-.6 2.8 2.5-3.5h-1.5z"
              fill={look.fillColour ?? "currentColor"}
            />
          ) : null}
        </>
      )}
      {props.drive === "calm" ? null : (
        <circle
          data-stemcells-battery-pip=""
          className={FOOT_TONE[props.drive]}
          cx="24.2"
          cy="5.6"
          r="3"
          fill="currentColor"
        />
      )}
    </svg>
  );
}
