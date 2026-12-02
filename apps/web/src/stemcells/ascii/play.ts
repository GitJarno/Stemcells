// The new chat's scenes on the ASCII motor, in a canvas a host gives: the phone's web view
// (`page.ts`) or a Mac's pane (`AsciiScene.tsx`). The host says what the person does; a tap rings
// through the picture, a send lets it go (`exits.ts`). At most 30 frames a second while calm,
// every frame while grains move, none while held or hidden.

import { type Exit, type ExitName, exitOf } from "./exits.ts";
import { Fireside } from "./fireside/scene.ts";
import { type Bodies, bodiesOf, rest, settle, type Shock, SHOCK } from "./grains.ts";
import { Motor, POINT, type Scene, type Stage } from "./motor.ts";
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
  /** Its way out once words are sent, how long after the send it starts, and where from (shares of the stage). */
  readonly exit: { readonly name: ExitName; readonly after: number };
  heart(): readonly [number, number];
}

const FRAME_MS = 1000 / 30;
/** How long one scene takes to decode into the other, in seconds. */
const CHANGE = 0.7;
/**
 * After a send the screen moves on and the draft resets, which would change the scene as it goes:
 * for this long a change waits, then comes without decoding.
 */
const SENDING = 2;
/** How hard a tap pushes the characters round it: a ring to feel, not to read. */
const TAP = 0.5;

/** Where the scenes draw, and who hears what they say. */
export interface Host {
  readonly canvas: HTMLCanvasElement;
  readonly say: (message: FromPage) => void;
  /**
   * Where the scene stands in the canvas, when the canvas is more than the scene: the grains of a
   * scene that leaves fly past the scene's own box. Else the scene is the whole canvas.
   */
  readonly stage?: () => Stage;
  /** Seconds, when a harness keeps its own time: it then draws each frame itself. */
  readonly clock?: () => number;
}

/** The scenes playing, or null where the motor can't run (after saying so). */
export type Playing = ReturnType<typeof play>;

export function play(setup: PageSetup, host: Host) {
  const { canvas, say } = host;
  /** The scenes' clock: seconds since the page opened, from where every episode has a past. */
  const clock = host.clock ?? (() => CLOCK_START + performance.now() / 1000);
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
    stopped = false,
    drawnAt = clock(),
    bodies: Bodies = bodiesOf(1, 1, seed),
    shocks: Shock[] = [],
    moving = false,
    leaving: { exit: Exit | null; readonly scene: Living; readonly at: number } | null = null,
    gone = false,
    takenAt = Infinity;
  const timers = new Set<number>();
  const later = (act: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      act();
    }, ms);
    timers.add(timer);
    return timer;
  };
  /** The stage's box on the page, and a place on the page as a place in the grains, in points. */
  const boxOf = () => {
    const box = canvas.getBoundingClientRect();
    const stage = host.stage?.();
    return stage
      ? {
          left: box.left + stage.x,
          top: box.top + stage.y,
          width: stage.width,
          height: stage.height,
        }
      : box;
  };
  const draw = () => {
    const t = reduced ? STILL_AT : clock();
    const dt = Math.min(0.05, Math.max(0, t - drawnAt));
    drawnAt = t;
    if (motor.fit(host.stage?.())) {
      const [w, h] = motor.cell;
      bodies = bodiesOf(motor.grid.cols, motor.grid.rows, seed, w / POINT, h / POINT);
    }
    if (leaving && t >= leaving.at && !gone) {
      if (!leaving.exit) {
        // What each grain weighs is its ink, as the picture is when it lets go: the faint go first.
        const inks = motor.inks();
        for (let i = 0; i < bodies.n; i++) bodies.mass[i] = inks[i]! / 255;
        const wide = bodies.cols * bodies.w,
          tall = bodies.rows * bodies.h;
        const [x, y] = leaving.scene.heart();
        const origin = [x * wide, y * tall] as const;
        leaving.exit = exitOf(leaving.scene.exit.name, {
          origin,
          far: Math.hypot(
            Math.max(origin[0], wide - origin[0]),
            Math.max(origin[1], tall - origin[1]),
          ),
        });
      }
      const age = t - leaving.at;
      // Short steps, so a fast grain keeps to its path at any frame rate.
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (let k = 1; k <= steps; k++)
        leaving.exit.step(bodies, age - dt + (dt * k) / steps, dt / steps);
      moving = true;
      if (age >= leaving.exit.lasts) {
        gone = true;
        moving = false;
        bodies.body.fill(0);
        say({ type: "gone" });
      }
    } else if (!gone && (moving || shocks.length > 0)) {
      shocks = shocks.filter((s) => t - s.at < SHOCK.life);
      moving = settle(bodies, { shocks }, t, dt);
    }
    motor.draw(t, moving || gone ? bodies : null);
    if (host.clock && t >= takenAt) {
      takenAt = Infinity;
      say({ type: "taken" });
    }
    if (!ready) {
      ready = true;
      say({ type: "ready" });
    }
  };
  const loop = (now: number) => {
    frame = 0;
    if (held || reduced || gone || document.hidden) return;
    if (moving || now - last >= FRAME_MS - 2) {
      last = now;
      draw();
    }
    frame = requestAnimationFrame(loop);
  };
  const run = () => {
    if (host.clock) return;
    if (frame === 0 && !stopped && !held && !reduced && !gone && !document.hidden)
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
    rest(bodies);
    shocks = [];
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
        if (leaving) break;
        scene.sends(t, m.words, m.tone);
        sentAt = t;
        leaving = { exit: null, scene, at: t + scene.exit.after };
        // A harness's own time has no timers: it hears at the frame that passes the moment.
        if (host.clock) takenAt = t + TAKEN;
        else later(() => say({ type: "taken" }), TAKEN * 1000);
        run();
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
  /** A tap at a place on the page: the scene answers it, and a ring passes through its characters. */
  const press = (clientX: number, clientY: number) => {
    if (reduced || stopped || leaving) return;
    const box = boxOf();
    const x = (clientX - box.left) / box.width,
      y = (clientY - box.top) / box.height;
    if (x < 0 || y < 0 || x > 1 || y > 1) return;
    const t = clock();
    scenes[showing].touches(t, [x, y]);
    shocks = [
      ...shocks.slice(-5),
      { x: x * bodies.cols * bodies.w, y: y * bodies.rows * bodies.h, at: t, strength: TAP },
    ];
    run();
  };
  const touched = (event: PointerEvent) => press(event.clientX, event.clientY);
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
    press,
    draw: () => {
      if (!stopped) draw();
    },
    stop,
  };
}
