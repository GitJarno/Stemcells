import { expect, it } from "vite-plus/test";

import { isFar } from "./farSend";

it("is far once nothing on screen would still be there with the feed at its end", () => {
  expect(isFar(599, 600)).toBe(false);
  expect(isFar(601, 600)).toBe(true);
  // A list not laid out yet is nowhere.
  expect(isFar(5000, 0)).toBe(false);
});
