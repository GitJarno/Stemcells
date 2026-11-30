import { describe, expect, it } from "vite-plus/test";

import { LIST_MOTION } from "./listMotion";
import { flightAt, flightLength, pictureDelay, SEND_FLIGHT, within } from "./sendFlight";

const field = { x: 40, y: 900, width: 300, height: 22 };
const bubble = { x: 260, y: 120, width: 150, height: 44 };

describe("the send's flight", () => {
  it("lifts a short way on Move and holds a long way to its ceiling", () => {
    expect(flightLength(60)).toBe(LIST_MOTION.move.duration);
    expect(flightLength(400)).toBeGreaterThan(LIST_MOTION.move.duration);
    expect(flightLength(4000)).toBe(SEND_FLIGHT.most);
  });

  it("starts on the typed words and ends on the message", () => {
    expect(flightAt(field, bubble, 0)).toEqual(field);
    const end = flightAt(field, bubble, 1);
    expect(end.x).toBeCloseTo(bubble.x);
    expect(end.y).toBeCloseTo(bubble.y);
    expect(end.width).toBeCloseTo(bubble.width);
  });

  it("rises before it leans: early on it has gone further up than across", () => {
    const at = flightAt(field, bubble, 0.25);
    const up = (field.y - at.y) / (field.y - bubble.y);
    const across = (at.x - field.x) / (bubble.x - field.x);
    expect(up).toBeGreaterThan(across + 0.2);
  });

  it("lets many pictures go in order without the last waiting long", () => {
    expect(pictureDelay(0)).toBe(0);
    expect(pictureDelay(1)).toBe(SEND_FLIGHT.stagger);
    expect(pictureDelay(40)).toBe(pictureDelay(SEND_FLIGHT.staggered - 1));
  });

  it("hands the words over and fills the bubble inside the flight", () => {
    expect(within(0, SEND_FLIGHT.words)).toBe(0);
    expect(within(1, SEND_FLIGHT.fill)).toBe(1);
    expect(SEND_FLIGHT.fill[1]).toBeLessThan(1);
  });
});
