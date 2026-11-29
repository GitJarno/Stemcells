// The scenes cost nothing they don't show: a held scene asks for no frame, and stopped ones
// leave no frame, timer or GPU context behind, so a Mac's pane out of sight or out of focus
// runs nothing.
import { describe, expect, it, vi } from "vite-plus/test";

import { fakeTimers } from "../upstream/testRender";
import { play } from "./play";
import type { FromPage } from "./protocol";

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

    scenes!.hear({ type: "hold", on: true });
    vi.advanceTimersToNextFrame();
    expect(vi.getTimerCount()).toBe(0);

    scenes!.hear({ type: "hold", on: false });
    expect(vi.getTimerCount()).toBe(1);

    scenes!.hear({ type: "send", words: "hello", tone: null });
    scenes!.stop();
    expect(vi.getTimerCount()).toBe(0);
    expect(canvas.getContext("webgl2")?.isContextLost()).toBe(true);
    scenes!.hear({ type: "hold", on: false });
    expect(vi.getTimerCount()).toBe(0);
  });
});
