// The new chat's scenes on the ASCII motor, in a canvas a host gives: the phone's web view
// (`page.ts`) or a Mac's pane (`AsciiScene.tsx`). The pond for a project, the fireside for a casual
// chat, one decoding into the other. The host says what the person does; the scenes say when they're
// ready and when a send has played enough. At most 30 frames a second, none while held or hidden.

import { Fireside } from "./fireside/scene.ts";
import { Motor, type Scene } from "./motor.ts";
import { KoiPond } from "./pond/scene.ts";
import {
  CLOCK_START,
  type FromPage,
  type PageSetup,
  type Rgb,
  type SceneName,
  STILL_AT,
  TAKEN,
  type ToPage,
} from "./protocol.ts";

/** What the person does, as each scene hears it. */
interface Living extends Scene {
  paint(colours: { readonly ink: Rgb; readonly living: Rgb; readonly tone: Rgb }): void;
  writes(t: number, on: boolean): void;
  types(t: number): void;
  touches(t: number, spot: readonly [number, number]): void;
  sends(t: number, words: string, tone: Rgb | null): void;
}

const FRAME_MS = 1000 / 30;
/** How long one scene takes to decode into the other, in seconds. */
const CHANGE = 0.7;
/**
 * After a send the screen moves on and the draft resets, which would change the scene as it goes:
 * for this long a change waits, then comes without decoding.
 */
const SENDING = 2;
/** The scenes' clock: seconds since the page opened, from where every episode has a past. */
const clock = () => CLOCK_START + performance.now() / 1000;

/** Where the scenes draw, and who hears what they say. */
export interface Host {
  readonly canvas: HTMLCanvasElement;
  readonly say: (message: FromPage) => void;
}

/** The scenes playing, or null where the motor can't run (after saying so). */
export type Playing = ReturnType<typeof play>;

export function play(setup: PageSetup, host: Host) {
  const { canvas, say } = host;
  const now = new Date();
  // Each visit its own pond and fire: never the same one twice.
  const seed = setup.seed ?? Math.floor(Math.random() * 2 ** 31);
  const colours = { ink: setup.ink, living: setup.living, tone: setup.tone };
  const pond = new KoiPond(colours, {
    seed,
    hour: setup.hour ?? now.getHours() + now.getMinutes() / 60,
  });
  const fireside = new Fireside(colours, seed, setup.past ?? 0);
  const scenes: Record<SceneName, Living> = { pond, fireside };
  let showing: SceneName = setup.scene ?? "pond";
  let motor: Motor;
  try {
    motor = new Motor(canvas, setup.font);
    motor.show(scenes[showing]);
  } catch (error) {
    console.error(error);
    say({ type: "failed" });
    return null;
  }

  let held = false,
    reduced = setup.reduced,
    writing = false,
    sentAt = -Infinity,
    waiting = 0,
    last = -Infinity,
    ready = false,
    frame = 0,
    stopped = false;
  const timers = new Set<number>();
  const later = (act: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      act();
    }, ms);
    timers.add(timer);
    return timer;
  };
  const draw = () => {
    motor.fit();
    motor.draw(reduced ? STILL_AT : clock());
    if (!ready) {
      ready = true;
      say({ type: "ready" });
    }
  };
  const loop = (now: number) => {
    frame = 0;
    if (held || reduced || document.hidden) return;
    if (now - last >= FRAME_MS - 2) {
      last = now;
      draw();
    }
    frame = requestAnimationFrame(loop);
  };
  const run = () => {
    if (frame === 0 && !stopped && !held && !reduced && !document.hidden)
      frame = requestAnimationFrame(loop);
  };
  draw();
  run();

  /** Changes scene: the one showing decodes into the next, character by character. */
  const change = (name: SceneName, t: number) => {
    clearTimeout(waiting);
    timers.delete(waiting);
    const sending = t - sentAt < SENDING;
    if (sending) {
      waiting = later(() => change(name, clock()), (sentAt + SENDING - t) * 1000);
      return;
    }
    if (name === showing) return;
    showing = name;
    // The scene coming in hears the words already in the field.
    scenes[name].writes(t, writing);
    motor.show(scenes[name], t, reduced || held || t - sentAt < SENDING + 0.1 ? 0 : CHANGE);
    draw();
  };

  const hear = (m: ToPage) => {
    if (stopped) return;
    const t = clock();
    const scene = scenes[showing];
    switch (m.type) {
      case "writing":
        writing = m.on;
        scene.writes(t, m.on);
        break;
      case "key":
        scene.types(t);
        break;
      case "send":
        if (reduced || held) {
          say({ type: "taken" });
          break;
        }
        scene.sends(t, m.words, m.tone);
        sentAt = t;
        later(() => say({ type: "taken" }), TAKEN * 1000);
        break;
      case "hold":
        held = m.on;
        run();
        break;
      case "reduced":
        reduced = m.on;
        draw();
        run();
        break;
      case "paint":
        for (const s of Object.values(scenes))
          s.paint({ ink: m.ink, living: m.living, tone: m.tone });
        draw();
        break;
      case "scene":
        fireside.remembers(m.past);
        change(m.name, t);
        break;
    }
  };
  const touched = (event: PointerEvent) => {
    if (reduced) return;
    const box = canvas.getBoundingClientRect();
    scenes[showing].touches(clock(), [
      (event.clientX - box.left) / box.width,
      (event.clientY - box.top) / box.height,
    ]);
  };
  document.addEventListener("visibilitychange", run);
  canvas.addEventListener("pointerdown", touched);
  /** Ends the scenes for good: no frame, no timer, and the canvas's GPU context let go. */
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    frame = 0;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    document.removeEventListener("visibilitychange", run);
    canvas.removeEventListener("pointerdown", touched);
    motor.release();
  };
  return {
    motor,
    pond,
    fireside,
    change,
    hear,
    draw: () => {
      if (!stopped) draw();
    },
    stop,
  };
}
