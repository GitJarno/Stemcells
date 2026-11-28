// What the battery face draws of a charge: how far its fill stands, whose colour the fill and the
// number take, the bolt, and the empty outline of a machine gone quiet. Pure: the Mac and the
// phone each only draw it (`BatteryFace.tsx`).

import type { Charge } from "../../../../../stemcells/words/battery.ts";
import { fillColour, zoneOf } from "./marks";

/** The fill at a full charge, in the battery's own points, and the least that still shows. */
export const FILL_WIDTH = 26;
const LEAST_FILL = 2;

export interface BatteryFaceLook {
  /** How wide the fill stands; null for the empty outline of a machine gone quiet. */
  readonly fill: number | null;
  /** The level's colour; null for the ink's own, plugged in with nothing to watch. */
  readonly fillColour: string | null;
  /** How strong the fill stands under the number: the ink's own lighter, so the number reads. */
  readonly fillOpacity: number;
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
      numberColour: null,
      bolt: false,
      quiet: true,
    };
  }
  const colour = fillColour(battery, appearance);
  const zone = zoneOf(battery);
  return {
    fill: Math.min(FILL_WIDTH, Math.max(LEAST_FILL, (FILL_WIDTH * battery.percent) / 100)),
    fillColour: colour,
    fillOpacity: colour === null ? 0.3 : 0.55,
    numberColour: zone === "low" || zone === "last" ? colour : null,
    bolt: battery.power === "charging",
    quiet: false,
  };
}
