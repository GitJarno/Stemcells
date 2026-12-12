// The scenes cost nothing they don't show: a held scene asks for no frame, and stopped ones
// leave no frame, timer or GPU context behind, so a Mac's pane out of sight or out of focus
// runs nothing.
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeTimers } from "../upstream/testRender";
import { play } from "./play";
import { type FromPage, TAKEN } from "./protocol";

const SETUP = {
  ink: [236, 236, 238],
  living: [255, 190, 60],
  tone: [61, 64, 238],
  reduced: false,
  font: { family: "monospace", size: 7, line: 8.5 },
  seed: 7,
  hour: 12,
} as const;

function canvasOf(): HTMLCanvasElement & Disposable {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "width:320px;height:200px";
  document.body.append(canvas);
  return Object.assign(canvas, { [Symbol.dispose]: () => canvas.remove() });
}

describe("the scenes' frames", () => {
  it("are asked for only while the scene plays", () => {
    using canvas = canvasOf();
    const said: FromPage[] = [];
    using _timers = fakeTimers();
    const scenes = play(SETUP, { canvas, say: (message) => said.push(message) });
    expect(scenes).not.toBeNull();
    expect(said).toEqual([{ type: "ready" }]);
    expect(vi.getTimerCount()).toBe(1);

    canvas.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1 }));
    scenes!.hear({ type: "hold", on: true });
    vi.advanceTimersToNextFrame();
    expect(vi.getTimerCount()).toBe(0);

    scenes!.hear({ type: "hold", on: false });
    expect(vi.getTimerCount()).toBe(1);

    scenes!.hear({ type: "send", words: "hello", tone: null });
    scenes!.hear({ type: "reduced", on: true });
    vi.advanceTimersToNextFrame();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(TAKEN * 1000);
    expect(said.map((m) => m.type)).toEqual(["ready", "taken", "gone"]);
    scenes!.hear({ type: "reduced", on: false });
    expect(vi.getTimerCount()).toBe(0);
    scenes!.hear({ type: "writing", on: true });
    expect(vi.getTimerCount()).toBe(1);

    scenes!.hear({ type: "send", words: "again", tone: null });
    scenes!.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(canvas.getContext("webgl2")?.isContextLost()).toBe(true);
    scenes!.hear({ type: "hold", on: false });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("a scene's answers", () => {
  /** The scenes on a clock the test keeps, drawn a frame at a time. */
  function playing(scene: "pond" | "fireside") {
    const canvas = canvasOf();
    const said: string[] = [];
    let t = 1000;
    const scenes = play(
      { ...SETUP, scene },
      { canvas, say: (message) => said.push(message.type), clock: () => t },
    )!;
    const run = (seconds: number) => {
      for (const until = t + seconds; t < until; t += 1 / 20) scenes.draw();
    };
    return Object.assign(scenes, {
      said,
      run,
      [Symbol.dispose]: () => {
        scenes.stop();
        canvas[Symbol.dispose]();
      },
    });
  }

  it.each(["pond", "fireside"] as const)(
    "the %s says the screen may move on once, before it has left, and within the limit",
    (scene) => {
      using scenes = playing(scene);
      scenes.run(1);
      scenes.hear({ type: "writing", on: true });
      scenes.hear({ type: "send", words: "fix the flaky test", tone: null });
      expect(scenes.leaving).toBe(true);
      scenes.run(TAKEN - 0.2);
      // A second send while it leaves is nothing.
      scenes.hear({ type: "send", words: "again", tone: null });
      scenes.run(0.25);
      expect(scenes.said).toEqual(["ready", "taken"]);
      scenes.run(2);
      expect(scenes.said).toEqual(["ready", "taken", "gone"]);
      expect(scenes.leaving).toBe(false);
      expect(scenes.pond.events.sent).toBeNull();
      expect(scenes.fireside.events.sent).toEqual([]);
      // Left, it answers no finger; words again bring it back.
      scenes.press(160, 100);
      expect(scenes.said).toHaveLength(3);
      scenes.hear({ type: "writing", on: true });
      scenes.run(2);
      scenes.press(160, 100);
      expect(scenes.said.at(-1)).toBe("touched");
    },
  );

  it.each(["pond", "fireside"] as const)(
    "leaves no sent text in a resumed %s, even at the fixed still time",
    (scene) => {
      using scenes = playing(scene);
      scenes.run(1);
      scenes.hear({ type: "send", words: "previous draft", tone: null });
      scenes.hear({ type: "hold", on: true });
      scenes.hear({ type: "hold", on: false });
      scenes.hear({ type: "reduced", on: true });
      expect(scenes.said).toEqual(["ready", "taken", "gone"]);
      expect(scenes.pond.events.sent).toBeNull();
      expect(scenes.fireside.events.sent).toEqual([]);
    },
  );

  it("answers a tap, a rest and a flick, each felt once, and a held scene none", () => {
    using scenes = playing("pond");
    scenes.run(1);
    scenes.press(160, 100);
    scenes.flick([60, 100], [140, 90]);
    expect(scenes.pond.events.stone.length).toBeGreaterThan(1);
    scenes.hold([200, 80]);
    expect(scenes.pond.events.held).not.toBeNull();
    scenes.hold(null);
    expect(scenes.pond.events.held).toBeNull();
    expect(scenes.said.filter((type) => type === "touched")).toHaveLength(2);
    scenes.hold([200, 80]);
    scenes.hear({ type: "hold", on: true });
    expect(scenes.pond.events.held).toBeNull();
    scenes.press(160, 100);
    scenes.flick([60, 100], [140, 90]);
    expect(scenes.said.filter((type) => type === "touched")).toHaveLength(2);
  });

  it("releases a held koi on a switch and keeps the still fire current as chats arrive", () => {
    using scenes = playing("pond");
    scenes.hold([160, 100]);
    scenes.hear({ type: "scene", name: "fireside", past: 0 });
    expect(scenes.pond.events.held).toBeNull();
    scenes.hear({ type: "reduced", on: true });
    const before = scenes.motor.inks();
    scenes.hear({ type: "scene", name: "fireside", past: 8 });
    expect(scenes.motor.inks()).not.toEqual(before);
  });

  it("answers a word when it is written, once, and again after it was rubbed out", () => {
    using scenes = playing("pond");
    scenes.run(1);
    scenes.hear({ type: "words", text: "we should shi" });
    expect(scenes.pond.events.boat).toBeNull();
    scenes.hear({ type: "words", text: "We should SHIP" });
    const sailed = scenes.pond.events.boat;
    expect(sailed).not.toBeNull();
    scenes.hear({ type: "words", text: "we should ship it, and let it rain" });
    expect(scenes.pond.events.boat).toBe(sailed);
    expect(scenes.pond.events.rain).not.toBeNull();
  });
});
