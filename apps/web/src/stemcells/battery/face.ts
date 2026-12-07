// What the battery face draws of a charge: an upright power cell whose liquid rises from the
// bottom, its rim and meniscus, the bolt tucked under the figure while charging, and the empty
// outline of a machine gone quiet. Pure: the Mac and the phone each only draw it (`BatteryFace.tsx`).

import type { Charge } from "../../../../../stemcells/words/battery.ts";
import { fillColour, zoneOf } from "./marks";

/** Geometry of the upright power cell inside its 28×32 viewBox. */
export const CELL_BODY = { x: 2.5, y: 5, width: 23, height: 24.5, rx: 6.2 } as const;
/** The fill at a full charge, in the cell's vertical points, and the least that still shows. */
export const FILL_HEIGHT = CELL_BODY.height;
const LEAST_FILL = 2;

export interface BatteryFaceLook {
  /** How tall the liquid fill stands from the bottom; null for the empty outline of a quiet machine. */
  readonly fill: number | null;
  /** The level's colour; null for the ink's own, plugged in with nothing to watch. */
  readonly fillColour: string | null;
  /** How strong the fill stands under the number: plugged stays whisper-quiet, active reads cleanly. */
  readonly fillOpacity: number;
  /** The cell rim and cathode cap colour while charging or low; null for the default ink. */
  readonly rimColour: string | null;
  /** Whether to draw the bright meniscus line across the liquid's top edge. */
  readonly meniscus: boolean;
  /** The colour the number takes once the charge runs low; null for the ink. */
  readonly numberColour: string | null;
  readonly bolt: boolean;
  readonly quiet: boolean;
}

export function batteryFaceLook(
  battery: Charge & { readonly away: boolean },
  appearance: "light" | "dark",
): BatteryFaceLook {
  if (battery.away) {
    return {
      fill: null,
      fillColour: null,
      fillOpacity: 0,
      rimColour: null,
      meniscus: false,
      numberColour: null,
      bolt: false,
      quiet: true,
    };
  }
  const colour = fillColour(battery, appearance);
  const zone = zoneOf(battery);
  const dark = appearance === "dark";
  const clampedPercent = Math.max(0, Math.min(100, battery.percent));
  return {
    fill: Math.min(FILL_HEIGHT, Math.max(LEAST_FILL, (FILL_HEIGHT * clampedPercent) / 100)),
    fillColour: colour,
    fillOpacity: colour === null ? (dark ? 0.17 : 0.11) : dark ? 0.4 : 0.3,
    rimColour: zone === "charging" || zone === "low" || zone === "last" ? colour : null,
    meniscus: colour !== null && clampedPercent > 3 && clampedPercent < 98,
    numberColour: zone === "low" || zone === "last" ? colour : null,
    bolt: battery.power === "charging",
    quiet: false,
  };
}
