import { describe, expect, it } from "vite-plus/test";

import { flightAt, flightFor, flightRiding, pictureDelay, SEND_FLIGHT, within } from "./sendFlight";

const field = { x: 40, y: 900, width: 300, height: 22 };
const bubble = { x: 260, y: 620, width: 150, height: 44 };
const share = (at: { x: number; y: number }) => ({
  across: (at.x - field.x) / (bubble.x - field.x),
  up: (field.y - at.y) / (field.y - bubble.y),
});

describe("the send's flight", () => {
  it("follows the reference: across is nearly done in 100 ms, up takes about 400", () => {
    const flight = flightFor(SEND_FLIGHT.way);
    const early = share(flightAt(field, bubble, 33, flight));
    expect(early.across).toBeCloseTo(0.55, 1);
    expect(early.up).toBeCloseTo(0.13, 1);
    const tenth = share(flightAt(field, bubble, 100, flight));
    expect(tenth.across).toBeGreaterThan(0.9);
    expect(tenth.up).toBeCloseTo(0.57, 1);
    expect(share(flightAt(field, bubble, 400, flight)).up).toBeGreaterThan(0.99);
  });

  it("starts on the typed words and lands exactly on the message", () => {
    const flight = flightFor(400);
    expect(flightAt(field, bubble, 0, flight)).toEqual(field);
    expect(flightAt(field, bubble, flight.length, flight)).toEqual(bubble);
  });

  it("stretches a long way's flight, within bounds", () => {
    expect(flightFor(SEND_FLIGHT.way).length).toBe(Math.round(SEND_FLIGHT.settle * SEND_FLIGHT.up));
    expect(flightFor(900).length).toBeGreaterThan(flightFor(SEND_FLIGHT.way).length);
    expect(flightFor(9000).scale).toBe(SEND_FLIGHT.stretchBounds[1]);
    expect(flightFor(10).scale).toBe(SEND_FLIGHT.stretchBounds[0]);
  });

  it("fills the bubble and brings the placeholder back inside the flight", () => {
    const flight = flightFor(SEND_FLIGHT.way);
    expect(within(0, SEND_FLIGHT.fill, flight)).toBe(0);
    expect(within(flight.length, SEND_FLIGHT.fill, flight)).toBe(1);
    expect(SEND_FLIGHT.placeholder[1]).toBeLessThan(flight.length);
  });

  it("lets many pictures go in order without the last waiting long", () => {
    expect(pictureDelay(0)).toBe(0);
    expect(pictureDelay(1)).toBe(SEND_FLIGHT.stagger);
    expect(pictureDelay(40)).toBe(pictureDelay(SEND_FLIGHT.staggered - 1));
  });

  it("rides a target that moves on its own, and lands on it where it is", () => {
    const flight = flightFor(SEND_FLIGHT.way);
    const slid = { ...bubble, y: bubble.y + 300 };
    expect(flightRiding(field, bubble, slid, 0, flight).y).toBe(field.y + 300);
    expect(flightRiding(field, bubble, slid, flight.length, flight)).toEqual(slid);
  });
});
