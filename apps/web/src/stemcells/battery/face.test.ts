import { describe, expect, it } from "vite-plus/test";

import { batteryFaceLook, FILL_WIDTH } from "./face";

const look = (percent: number, power: "battery" | "charging" | "plugged", away = false) =>
  batteryFaceLook({ percent, power, away }, "dark");

describe("the battery face", () => {
  it("fills to the charge in the level's colour, the number in the ink while there is plenty", () => {
    const face = look(62, "battery");
    expect(face.fill).toBeCloseTo(FILL_WIDTH * 0.62);
    expect(face.fillColour).not.toBeNull();
    expect(face).toMatchObject({ numberColour: null, bolt: false, quiet: false });
  });

  it("colours the number too from 20% down, on battery only", () => {
    expect(look(21, "battery").numberColour).toBeNull();
    const low = look(20, "battery");
    expect(low.numberColour).toBe(low.fillColour);
    expect(low.numberColour).not.toBeNull();
    expect(look(9, "battery").numberColour).not.toBe(low.numberColour);
    expect(look(9, "charging").numberColour).toBeNull();
  });

  it("charging is a bolt and one green, whatever the level", () => {
    expect(look(34, "charging")).toMatchObject({ bolt: true, numberColour: null });
    expect(look(34, "charging").fillColour).toBe(look(90, "charging").fillColour);
  });

  it("plugged in and not charging takes no colour", () => {
    expect(look(80, "plugged").fillOpacity).toBeLessThan(look(80, "battery").fillOpacity);
    expect(look(80, "plugged")).toMatchObject({
      fillColour: null,
      numberColour: null,
      bolt: false,
    });
  });

  it("a machine gone quiet is an empty outline, whatever it last said", () => {
    expect(look(9, "battery", true)).toEqual({
      fill: null,
      fillColour: null,
      fillOpacity: 0,
      numberColour: null,
      bolt: false,
      quiet: true,
    });
    expect(look(41, "charging", true).bolt).toBe(false);
  });

  it("a nearly empty charge still shows a sliver, and none overflows the body", () => {
    expect(look(1, "battery").fill).toBeGreaterThan(1);
    expect(look(140, "plugged").fill).toBe(FILL_WIDTH);
  });
});
