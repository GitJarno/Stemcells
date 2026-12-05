import { expect, it } from "vite-plus/test";

import { pinOf, pinSpacer, pinTo, sayPinSpace, standOf, unpin, watchPin } from "./pin";

it("keeps room under any message but a chat's first, which stands at the top already", () => {
  expect(pinSpacer(0, 600, 70)).toBeNull();
  expect(pinSpacer(-1, 600, 70)).toBeNull();
  expect(pinSpacer(4, 600, 70)).toEqual({ anchorIndex: 4, anchorOffset: 70, anchorMaxSize: 265 });
});

it("shows at most half the feed under its bar of a long message, so the reply keeps the rest", () => {
  expect(pinSpacer(4, 678, 102)?.anchorMaxSize).toBe(288);
  // A list not laid out yet has no room to say.
  expect(pinSpacer(4, 0, 102)).toBeNull();
});

it("says where the feed stands once the list has drawn the row and said its room", () => {
  const row = {};
  let drawn: unknown = null;
  const list = { getState: () => ({ elementAtIndex: () => drawn }) };
  const spacer = pinSpacer(3, 600, 70)!;
  pinTo("a", "m1");
  expect(pinOf("a")).toBe("m1");
  const done = watchPin("a", list, spacer);
  sayPinSpace("a", 400);
  // Its row is under the screen: nothing to hold yet.
  expect(standOf("a")).toBeNull();
  drawn = row;
  sayPinSpace("a", 380);
  expect(standOf("a")).toEqual({ row, top: 70, most: 265, space: 380 });
  done();
  expect(standOf("a")).toBeNull();
  unpin("a");
  expect(pinOf("a")).toBeNull();
});
