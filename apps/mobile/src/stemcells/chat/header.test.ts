import { expect, it } from "vite-plus/test";

import type { NativeLayoutMetrics } from "../upstream/reservedRegions";
import { glassStart, titleRowWidth, withoutMaximize } from "./header";

// The unfolded Duo in portrait, as upstream's tests have it: the status block holds the top
// band's right end, and the bar's buttons stand beside it.
const unfolded: NativeLayoutMetrics = {
  width: 669,
  height: 951,
  hasHinge: true,
  horizontalSizeClass: "regular",
  verticalBarEdge: "none",
  safeArea: { top: 82, bottom: 34, left: 0, right: 0 },
  reservedRegions: [{ kind: "occlusion", x: 535, y: 0, width: 134, height: 82 }],
};

it.each([
  ["beside the Duo's status block", unfolded, 535],
  ["under a notch or an island", { ...unfolded, reservedRegions: [] }, 669],
  ["before the column has measured", null, null],
] as const)("gives the title row its width %s", (_, metrics, expected) => {
  expect(titleRowWidth(metrics)).toBe(expected);
});

const beside = { visible: true };
const hidden = { visible: false };
const openDuo = { chat: true, deviceType: "duo-unfolded", homeFloats: false };

it.each([
  ["no button to maximize a chat on the open Duo", beside, openDuo, null],
  ["the way back to a hidden home", hidden, openDuo, hidden],
  ["the button of a home floating over the chat", beside, { ...openDuo, homeFloats: true }, beside],
  ["another page's button", beside, { ...openDuo, chat: false }, beside],
  ["the iPad's", beside, { ...openDuo, deviceType: "pad" }, beside],
] as const)("leaves a bar %s", (_, toggle, bar, expected) => {
  expect(withoutMaximize(toggle, bar)).toBe(expected);
});

// Each posture as UIKit lays its bar out on iOS 27, measured in the simulator: where the glass
// after the title begins, so the capsule ends a gap short of it.
const iPhone: NativeLayoutMetrics = {
  ...unfolded,
  width: 402,
  hasHinge: false,
  horizontalSizeClass: "compact",
  reservedRegions: [],
};
const folded: NativeLayoutMetrics = {
  ...iPhone,
  width: 382,
  hasHinge: true,
  verticalBarEdge: "right",
};
const bar = { inspector: 0, code: true, ring: true } as const;

it.each([
  [
    "an iPhone's Code menu and ring",
    { ...bar, metrics: iPhone, window: 402, device: "phone" },
    284,
  ],
  [
    "an iPhone's Code menu alone",
    { ...bar, ring: false, metrics: iPhone, window: 402, device: "phone" },
    342,
  ],
  [
    "the folded Duo's, against its vertical bar",
    { ...bar, metrics: folded, window: 466, device: "duo-folded" },
    276,
  ],
  [
    "the folded Duo's Code menu alone",
    { ...bar, ring: false, metrics: folded, window: 466, device: "duo-folded" },
    334,
  ],
  [
    "an iPad's, beside an inspector",
    { ...bar, ring: false, inspector: 300, metrics: iPhone, window: 756, device: "pad" },
    402,
  ],
  [
    "the unfolded Duo's, beside its status block",
    { ...bar, metrics: unfolded, window: 669, device: "duo-unfolded" },
    409,
  ],
] as const)("starts the bar's glass after the title at %s", (_, posture, expected) => {
  expect(glassStart(posture)).toBe(expected);
});
