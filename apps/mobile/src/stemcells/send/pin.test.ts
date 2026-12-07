import { expect, it } from "vite-plus/test";

import {
  cancelPin,
  expectedPin,
  expectPin,
  freePin,
  heldPin,
  holdStep,
  keyboardSettled,
  onPinStir,
  PIN_TURN_GAP,
  pinBarOffset,
  pinFree,
  pinHeld,
  pinOf,
  pinSpacer,
  pinTo,
  sayPinSpace,
  sendClosing,
  standOf,
  STIR,
  unpin,
  watchPin,
} from "./pin";

it("keeps room under any message but a chat's first, which stands at the top already", () => {
  expect(pinSpacer(0, 600, 70)).toBeNull();
  expect(pinSpacer(-1, 600, 70)).toBeNull();
  expect(pinSpacer(4, 600, 70)).toEqual({ anchorIndex: 4, anchorOffset: 70, anchorMaxSize: 265 });
  // A row with top padding places its bubble at `top` while pulling the tight row above behind the bar.
  expect(pinSpacer(4, 600, 86, PIN_TURN_GAP)).toEqual({
    anchorIndex: 4,
    anchorOffset: 70,
    anchorMaxSize: Math.round((600 - 86) / 2) + PIN_TURN_GAP,
  });
});

it("places a pinned bubble cleanly below the glass pills on each iOS posture, and keeps fallback on Android", () => {
  expect(pinBarOffset("duo-unfolded", "ios", 16)).toBe(0);
  expect(pinBarOffset("duo-folded", "ios", 16)).toBe(2);
  expect(pinBarOffset("phone", "ios", 16)).toBe(6);
  expect(pinBarOffset("pad", "ios", 16)).toBe(6);
  expect(pinBarOffset("phone", "android", 16)).toBe(16);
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

it("expects nothing of a send that made no message, unless a newer send is waiting", () => {
  const refused = expectPin("f", 1000);
  cancelPin("f", refused);
  expect(expectedPin("f", 1000)).toBeNull();
  const first = expectPin("f", 2000);
  const second = expectPin("f", 2100);
  // The first send's refusal says nothing of the second.
  cancelPin("f", first);
  expect(expectedPin("f", 2100)).toBe(second);
  unpin("f");
});

it("says a send is taking the keyboard down until it is down, comes up again, or the send is refused", () => {
  expect(sendClosing("g")).toBe(false);
  expectPin("g");
  expect(sendClosing("g")).toBe(true);
  keyboardSettled();
  expect(sendClosing("g")).toBe(false);
  cancelPin("g", expectPin("g"));
  expect(sendClosing("g")).toBe(false);
  unpin("g");
});

it("tells the hold how far the list changed the room, as it does", () => {
  const heard: Array<number> = [];
  pinTo("e", "m1");
  const stop = onPinStir("e", (by) => heard.push(by));
  // The room as first said is no change, nor is the same room said again.
  sayPinSpace("e", 300);
  sayPinSpace("e", 300);
  sayPinSpace("e", 277);
  sayPinSpace("e", 290);
  expect(heard).toEqual([23, 13]);
  stop();
  sayPinSpace("e", 260);
  expect(heard).toHaveLength(2);
  unpin("e");
});

it("undoes a scroll no further than the room just changed by, and lets any other go", () => {
  // On its way to its place the feed is not held; it is once it arrives.
  expect(holdStep(false, -40, 23)).toEqual({ holding: false, undo: false });
  expect(holdStep(false, 0.6, 0)).toEqual({ holding: true, undo: false });
  expect(holdStep(true, 0.3, 0)).toEqual({ holding: true, undo: false });
  // The list's own slip is a row's growth, either way.
  expect(holdStep(true, -23, 23)).toEqual({ holding: true, undo: true });
  expect(holdStep(true, 23.8, 23)).toEqual({ holding: true, undo: true });
  // The status bar's tap or VoiceOver while a reply streams: further than any row grew.
  expect(holdStep(true, -60, 23)).toEqual({ holding: false, undo: false });
  // With the list at rest every scroll is somebody's.
  expect(holdStep(true, -2, 0)).toEqual({ holding: false, undo: false });
});

it("takes the scroll after the hold moved the feed for the hold's, for a moment", () => {
  expect(pinHeld("h", 1000)).toBe(false);
  // No pin, nothing held.
  heldPin("h", 1000);
  expect(pinHeld("h", 1000)).toBe(false);
  pinTo("h", "m1");
  heldPin("h", 1000);
  expect(pinHeld("h", 1000 + STIR - 1)).toBe(true);
  expect(pinHeld("h", 1000 + STIR)).toBe(false);
  unpin("h");
});
