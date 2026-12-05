import { expect, it } from "vite-plus/test";

import {
  expectedPin,
  expectPin,
  freePin,
  onPinStir,
  pinFree,
  pinOf,
  pinSpacer,
  pinStirred,
  pinTo,
  sayPinSpace,
  standOf,
  STIR,
  unpin,
  watchPin,
} from "./pin";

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

it("expects a message for a send until one is pinned, and gives up on a send that brings none", () => {
  expectPin("b", 1000);
  const send = expectedPin("b", 1000);
  expect(send).not.toBeNull();
  // A second send is another to wait for.
  expectPin("b", 2000);
  expect(expectedPin("b", 2000)).not.toBe(send);
  // Queued, refused or lost: a message that comes much later is no send of this one.
  expect(expectedPin("b", 11_000)).toBeNull();
  expectPin("b", 20_000);
  pinTo("b", "m1");
  expect(expectedPin("b", 20_000)).toBeNull();
  expect(expectedPin("elsewhere", 20_000)).toBeNull();
  unpin("b");
});

it("lets the feed go once the person moves it: the pin keeps its room, and nothing holds the feed", () => {
  const list = { getState: () => ({ elementAtIndex: () => ({}) }) };
  pinTo("c", "m1");
  const done = watchPin("c", list, pinSpacer(3, 600, 70)!);
  sayPinSpace("c", 300);
  expect(standOf("c")).not.toBeNull();
  freePin("c");
  expect(pinFree("c")).toBe(true);
  expect(pinOf("c")).toBe("m1");
  expect(standOf("c")).toBeNull();
  // The room changing under a freed pin gives the hold nothing to stand on either.
  sayPinSpace("c", 200);
  expect(standOf("c")).toBeNull();
  // The next send pins anew.
  pinTo("c", "m2");
  expect(pinFree("c")).toBe(false);
  done();
  unpin("c");
});

it("ends the pin once the reply has used the room it had, and not before it had any", () => {
  pinTo("d", "m1");
  // The list says no room before it has laid the message out: the pin stands.
  sayPinSpace("d", 0);
  expect(pinOf("d")).toBe("m1");
  sayPinSpace("d", 300);
  sayPinSpace("d", 120);
  expect(pinOf("d")).toBe("m1");
  sayPinSpace("d", 0);
  expect(pinOf("d")).toBeNull();
  expect(pinFree("d")).toBe(false);
});

it("says the list is stirring for a while after it changes the room, and tells the hold as it does", () => {
  const heard: Array<number> = [];
  pinTo("e", "m1");
  const stop = onPinStir("e", () => heard.push(heard.length));
  sayPinSpace("e", 300, 1000);
  expect(pinStirred("e", 1000 + STIR - 1)).toBe(true);
  expect(pinStirred("e", 1000 + STIR)).toBe(false);
  // The same room said again is no change.
  sayPinSpace("e", 300, 5000);
  expect(pinStirred("e", 5000)).toBe(false);
  sayPinSpace("e", 280, 6000);
  expect(pinStirred("e", 6000)).toBe(true);
  expect(heard).toHaveLength(2);
  stop();
  sayPinSpace("e", 260, 7000);
  expect(heard).toHaveLength(2);
  unpin("e");
});
