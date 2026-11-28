import { type DiskPressure, FOOT_TONE } from "../disk/pressure";
import { batteryFaceLook } from "./face";
import type { MachineBattery } from "./marks";

/**
 * The Machines face: a battery, 30 by 15 and a nub, its number inside over the level's colour
 * at half strength; a bolt while it charges; an empty outline and a dimmed figure once its
 * machine went quiet. With no battery anywhere, a plain machine. A dot on its corner while a
 * drive runs low, in the disk's tone.
 */
export function BatteryFace(props: {
  battery: MachineBattery | null;
  drive: DiskPressure;
  appearance: "light" | "dark";
}) {
  const { battery, appearance } = props;
  const look = battery === null ? null : batteryFaceLook(battery, appearance);
  const quiet = look?.quiet === true;
  const charging = look?.bolt === true;
  const outline = quiet ? 0.3 : 0.55;
  // Three digits leave the bolt no room at the number's size.
  const tight = charging && battery !== null && battery.percent >= 100;
  return (
    <svg data-stemcells-battery="" viewBox="0 0 33 16" aria-hidden>
      {battery === null || look === null ? (
        <g fill="none" stroke="currentColor" strokeWidth="1.3" opacity="0.75">
          <rect x="8.65" y="1.65" width="14.7" height="9.7" rx="2.4" />
          <path d="M12.5 14.35h7" strokeLinecap="round" />
        </g>
      ) : (
        <>
          <rect
            x="0.65"
            y="1.15"
            width="28.7"
            height="13.7"
            rx="4.2"
            fill="none"
            stroke="currentColor"
            strokeOpacity={outline}
            strokeWidth="1.3"
          />
          <path
            d="M31 5.6v4.8c.9-.3 1.5-1.2 1.5-2.4s-.6-2.1-1.5-2.4z"
            fill="currentColor"
            opacity={outline}
          />
          {look.fill === null ? null : (
            <rect
              x="2"
              y="2.5"
              width={look.fill}
              height="11"
              rx="2.6"
              fill={look.fillColour ?? "currentColor"}
              opacity={look.fillOpacity}
            />
          )}
          <text
            x={tight ? 10.7 : charging ? 12.2 : 15}
            y={tight ? 11.1 : 11.4}
            textAnchor="middle"
            fontSize={tight ? 8.8 : 9.8}
            fontWeight="700"
            fill={look.numberColour ?? "currentColor"}
            opacity={quiet ? 0.45 : 1}
          >
            {battery.percent}
          </text>
          {charging ? (
            <path d="M22.9 3.2 19.7 8h2.1l-.9 3.7L24.1 7H22z" fill="currentColor" />
          ) : null}
        </>
      )}
      {props.drive === "calm" ? null : (
        <circle
          data-stemcells-battery-pip=""
          className={FOOT_TONE[props.drive]}
          cx="30.5"
          cy="1.5"
          r="3.2"
          fill="currentColor"
        />
      )}
    </svg>
  );
}
