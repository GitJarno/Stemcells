import { describe, expect, it } from "vite-plus/test";

import { COMPOSER } from "../upstream/composerMeasure";
import { dockGeometry, dockOrder, folds } from "./geometry";

/** The phone's composer as upstream draws it. */
const PHONE = COMPOSER.regular;
/** Its large controls: the iPad, and the Duo's side bars. */
const LARGE = COMPOSER.large;

describe("the dock's geometry", () => {
  it("draws each item as tall as the send button, padded to a finger's reach", () => {
    expect(dockGeometry(PHONE)).toMatchObject({ height: 30, radius: 15, slop: 7 });
    expect(dockGeometry(LARGE)).toMatchObject({ height: 44, radius: 22, slop: 0 });
  });

  it("spaces by the capsule's inset round its send button, from the radius it really rounds at", () => {
    // A one-line phone capsule is 48 tall, so it rounds at 24, not the 27 it asks for.
    expect(dockGeometry(PHONE).gap).toBe(24 - 15);
    expect(dockGeometry(LARGE).gap).toBe(31 - 22);
  });

  it("ends its row with a cap whose centre stands over the send button's", () => {
    const geometry = dockGeometry(PHONE);
    const sendCentre = PHONE.inset.side + PHONE.sendBox / 2;
    expect(geometry.right + geometry.radius).toBe(sendCentre);
    expect(dockGeometry(LARGE).right + dockGeometry(LARGE).radius).toBe(12 + 31);
  });

  it("sits one gap over the capsule's top", () => {
    const geometry = dockGeometry(PHONE);
    const capsuleTop = PHONE.inset.top;
    expect(capsuleTop - (geometry.top + geometry.height)).toBe(geometry.gap);
  });
});

describe("the dock's order", () => {
  it("keeps Aski rightmost, then the jump to the end, then the pills", () => {
    expect(dockOrder(new Set(["status", "subcells", "end", "aski", "devices"]))).toEqual([
      "aski",
      "end",
      "devices",
      "subcells",
      "status",
    ]);
  });

  it("closes up when one is missing", () => {
    expect(dockOrder(new Set(["subcells", "devices"]))).toEqual(["devices", "subcells"]);
  });
});

describe("folding the pills", () => {
  const { gap } = dockGeometry(PHONE);

  // An iPhone's composer is 378 across, so the row may take 252.
  it("keeps the pills whole while the row stays within two thirds of the composer", () => {
    // The jump, a devices pill and a Subcells pill: 210 and two gaps.
    expect(folds([30, 120, 60], gap, 378)).toBe(false);
  });

  it("folds them once the row would pass it", () => {
    // Aski joins them: 240 and three gaps.
    expect(folds([30, 30, 120, 60], gap, 378)).toBe(true);
    expect(folds([30, 120, 60], gap, 300)).toBe(true);
  });

  it("never folds an empty row", () => {
    expect(folds([], gap, 300)).toBe(false);
  });
});
