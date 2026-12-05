import { expect, it } from "vite-plus/test";

import { READING_FORWARD, type Reading, readOn } from "./readingBack";

const END = 1000;

function read(offsets: ReadonlyArray<number>, touched = true, from: Reading = READING_FORWARD) {
  return offsets.reduce((reading, offset) => readOn(reading, { offset, end: END, touched }), from);
}

it("reads back once the finger carries the feed toward older turns", () => {
  expect(read([1000, 990, 980]).back).toBe(false);
  expect(read([1000, 990, 960, 900]).back).toBe(true);
});

it("reads forward again once carried back toward the newest turn", () => {
  const back = read([1000, 800, 600]);
  expect(back.back).toBe(true);
  expect(read([590, 580, 600], true, back).back).toBe(true);
  expect(read([580, 610], true, back).back).toBe(false);
});

it("reads forward at the newest turn, however it got there", () => {
  const back = read([1000, 500]);
  expect(read([990], false, back).back).toBe(false);
});

it("never turns back on a scroll the app made", () => {
  expect(read([1000, 600, 300], false).back).toBe(false);
});

it("reads forward as a message is sent, wherever the feed stood", () => {
  const back = read([1000, 500]);
  expect(back.back).toBe(true);
  expect(readOn(back, { offset: 500, end: END, touched: true, sending: true }).back).toBe(false);
});
