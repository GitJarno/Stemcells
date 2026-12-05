import { expect, it } from "vite-plus/test";

import type { NativeLayoutMetrics } from "../upstream/reservedRegions";
import {
  capsuleWidth,
  composeInBar,
  glassStart,
  launchOf,
  titleRowWidth,
  withoutMaximize,
} from "./header";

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
// The status block a Live Activity widens.
const live = { kind: "occlusion", x: 433, y: 0, width: 236, height: 82 } as const;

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
const bar = { code: true, ring: true, compose: false } as const;
const phone = { x: 0, width: 402 };

it.each([
  [
    "an iPhone's Code menu and ring",
    { ...bar, metrics: iPhone, screen: phone, device: "phone" },
    284,
  ],
  [
    "an iPhone's Code menu alone",
    { ...bar, ring: false, metrics: iPhone, screen: phone, device: "phone" },
    342,
  ],
  [
    "the folded Duo's, against its vertical bar",
    { ...bar, metrics: folded, screen: { x: 0, width: 382 }, device: "duo-folded" },
    276,
  ],
  [
    "the folded Duo's Code menu alone",
    { ...bar, ring: false, metrics: folded, screen: { x: 0, width: 382 }, device: "duo-folded" },
    334,
  ],
  [
    "the open Duo's, beside the home, against its vertical bar",
    {
      ...bar,
      metrics: { ...folded, width: 600, horizontalSizeClass: "regular" },
      screen: { x: 320, width: 600 },
      device: "duo-unfolded",
    },
    814,
  ],
  [
    "an iPad's, beside the home",
    { ...bar, ring: false, metrics: iPhone, screen: { x: 281, width: 475 }, device: "pad" },
    702,
  ],
  [
    "the unfolded Duo's, beside its status block",
    { ...bar, metrics: unfolded, screen: { x: 0, width: 669 }, device: "duo-unfolded" },
    409,
  ],
  // Upright, with a Live Activity widening the status block, as the Duo draws it: the New Cell
  // button's glass at 247 and the Code menu's and ring's at 307.
  [
    "the upright Duo's New Cell button, before the Code menu and ring",
    {
      ...bar,
      compose: true,
      metrics: { ...unfolded, reservedRegions: [live] },
      screen: { x: 0, width: 669 },
      device: "duo-unfolded",
    },
    247,
  ],
  [
    "the upright Duo's Code menu and ring, with no New Cell button",
    {
      ...bar,
      metrics: { ...unfolded, reservedRegions: [live] },
      screen: { x: 0, width: 669 },
      device: "duo-unfolded",
    },
    307,
  ],
  [
    "the upright Duo's New Cell button alone",
    {
      code: false,
      ring: false,
      compose: true,
      metrics: unfolded,
      screen: { x: 0, width: 669 },
      device: "duo-unfolded",
    },
    467,
  ],
] as const)("starts the bar's glass after the title at %s", (_, posture, expected) => {
  expect(glassStart(posture)).toBe(expected);
});

const asked = { device: "duo-unfolded", metrics: unfolded, offered: true, draft: false } as const;

it.each([
  ["holds it on the upright open Duo", asked, true],
  ["leaves it to the vertical bar beside the column", { ...asked, metrics: folded }, false],
  ["has none in a draft", { ...asked, draft: true }, false],
  ["has none where the workspace offers none", { ...asked, offered: false }, false],
  ["has none on the folded Duo", { ...asked, device: "duo-folded" }, false],
  ["has none on an iPad, whose button leads the bar", { ...asked, device: "pad" }, false],
  ["has none on an iPhone", { ...asked, device: "phone" }, false],
] as const)("a chat's bar and the New Cell button: %s", (_, bar, expected) => {
  expect(composeInBar(bar)).toBe(expected);
});

it.each([
  ["stops at its widest on a wide screen", 423, 244],
  ["fills a phone's room", 230, 230],
  ["stays a round end cap in the narrowest room", 20, 48],
] as const)("the capsule %s", (_, room, expected) => {
  expect(capsuleWidth(room, 48)).toBe(expected);
});

it("finds the first message a new chat is drawn from, queued, then delivered", () => {
  const first = { threadId: "chat", creation: {} };
  const later = { threadId: "chat" };
  const other = { threadId: "other", creation: {} };
  expect(launchOf("chat", { "env:chat": [later, first], "env:other": [other] }, {})).toBe(first);
  expect(launchOf("chat", {}, { "env:chat": { message: first } })).toBe(first);
  expect(launchOf("chat", { "env:chat": [later] }, {})).toBeNull();
  expect(launchOf("chat", { "env:other": [other] }, {})).toBeNull();
});
