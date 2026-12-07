import { describe, expect, it } from "vite-plus/test";

import { batteryFaceLook, FILL_HEIGHT } from "./face";

const look = (percent: number, power: "battery" | "charging" | "plugged", away = false) =>
  batteryFaceLook({ percent, power, away }, "dark");

describe("the upright power cell battery face", () => {
  it("rises to the charge in the level's colour with a meniscus while there is plenty", () => {
    const face = look(62, "battery");
    expect(face.fill).toBeCloseTo(FILL_HEIGHT * 0.62);
    expect(face.fillColour).not.toBeNull();
    expect(face).toMatchObject({
      rimColour: null,
      meniscus: true,
      numberColour: null,
      bolt: false,
      quiet: false,
    });
  });

  it("colours the number and rim too from 20% down, on battery only", () => {
    expect(look(21, "battery")).toMatchObject({ numberColour: null, rimColour: null });
    const low = look(20, "battery");
    expect(low.numberColour).toBe(low.fillColour);
    expect(low.rimColour).toBe(low.fillColour);
    expect(low.numberColour).not.toBeNull();
    expect(look(9, "battery").numberColour).not.toBe(low.numberColour);
    expect(look(9, "charging").numberColour).toBeNull();
  });

  it("charging lights the rim, meniscus and bolt in one green, whatever the level", () => {
    const charging = look(34, "charging");
    expect(charging).toMatchObject({ bolt: true, numberColour: null, meniscus: true });
    expect(charging.rimColour).toBe(charging.fillColour);
    expect(charging.fillColour).toBe(look(90, "charging").fillColour);
  });

  it("plugged in and not charging takes no colour and no meniscus", () => {
    expect(look(80, "plugged").fillOpacity).toBeLessThan(look(80, "battery").fillOpacity);
    expect(look(80, "plugged")).toMatchObject({
      fillColour: null,
      rimColour: null,
      meniscus: false,
      numberColour: null,
      bolt: false,
    });
  });

  it("a machine gone quiet is an empty outline, whatever it last said", () => {
    expect(look(9, "battery", true)).toEqual({
      fill: null,
      fillColour: null,
      fillOpacity: 0,
      rimColour: null,
      meniscus: false,
      numberColour: null,
      bolt: false,
      quiet: true,
    });
    expect(look(41, "charging", true).bolt).toBe(false);
  });

  it("a nearly empty charge still shows a sliver, and none overflows the cell", () => {
    expect(look(1, "battery").fill).toBeGreaterThan(1);
    expect(look(1, "battery").meniscus).toBe(false);
    expect(look(140, "plugged").fill).toBe(FILL_HEIGHT);
  });
});
