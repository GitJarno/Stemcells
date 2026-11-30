import { expect, it } from "vite-plus/test";

import { railBleed } from "./railBleed";

it.each([
  ["under the Duo's bar on the right", "right", { left: 0, right: 84 }],
  ["under the Duo's bar on the left", "left", { left: 59, right: 0 }],
  ["nowhere without a bar, past a notch or a column", "none", { left: 0, right: 0 }],
] as const)("runs a veil on %s", (_, edge, expected) => {
  expect(railBleed(edge, { left: 59, right: 84 })).toEqual(expected);
});
