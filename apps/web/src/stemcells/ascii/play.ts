// The new chat's scenes on the ASCII motor, in a canvas a host gives: the phone's web view
// (`page.ts`) or a Mac's pane (`AsciiScene.tsx`). The host says what the person does; the scene
// comes in on a front, answers a finger, and a send lets it go (`exits.ts`). At most 30 frames a
// second while calm, every frame while grains move, none while held or hidden.

import { arrivalOf, type Exit, type ExitName, exitOf } from "./exits.ts";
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
  /** A finger rests at a spot, moves or (null) lifts; a flick goes from one spot toward another. */
  holds(t: number, spot: readonly [number, number] | null): void;
  flicks(t: number, from: readonly [number, number], to: readonly [number, number]): void;
  /** A word in the draft: whether the scene answers it. */
  spell(t: number, word: string): boolean;
  sends(t: number, words: string, tone: Rgb | null): void;
  clearSend(): void;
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
/** A finger down this long without moving far is resting (a hold); a quick, long stroke is a flick. */
const GESTURE = { rests: 0.32, still: 10, flick: 36, quick: 0.45 } as const;
/** How long after the front of a way out has crossed the scene the screen may move on. */
const LINGER = 0.2;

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
  let past = setup.past ?? 0;
  const fireside = new Fireside(colours, seed, past);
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
    arriving: { passage: Exit | null; readonly at: number } | null = null,
    gone = false,
    /** A send's "taken" still owed, and when: the sooner of the front's crossing and the limit. */
    takenAt = Infinity,
    cast = new Set<string>(),
    finger: {
      readonly id: number;
      readonly x: number;
      readonly y: number;
      readonly at: number;
      rest: number;
      holding: boolean;
    } | null = null;
  const timers = new Set<number>();
  const later = (act: () => void, ms: number) => {
    const timer = window.setTimeout(() => {
      timers.delete(timer);
      act();
    }, ms);
    timers.add(timer);
    return timer;
  };
  const release = () => {
    if (finger) {
      clearTimeout(finger.rest);
      timers.delete(finger.rest);
      finger = null;
    }
    scenes[showing].holds(clock(), null);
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
  /** A scene's heart in the grains, in points, and how far its farthest grain is from there. */
  const heartOf = (scene: Living) => {
    const wide = bodies.cols * bodies.w,
      tall = bodies.rows * bodies.h;
    const [x, y] = scene.heart();
    const origin = [x * wide, y * tall] as const;
    return {
      origin,
      far: Math.hypot(Math.max(origin[0], wide - origin[0]), Math.max(origin[1], tall - origin[1])),
    };
  };
  let takeTimer = 0;
  const taken = () => {
    if (takenAt === Infinity) return;
    clearTimeout(takeTimer);
    timers.delete(takeTimer);
    takenAt = Infinity;
    say({ type: "taken" });
  };
  const takeBy = (t: number, seconds: number) => {
    if (t + seconds >= takenAt) return;
    takenAt = t + seconds;
    if (host.clock) return;
    clearTimeout(takeTimer);
    timers.delete(takeTimer);
    takeTimer = later(taken, seconds * 1000);
  };
  const finishSend = () => {
    gone = true;
    moving = false;
    bodies.body.fill(0);
    // A resumed draft may draw the same instant again under Reduce Motion.
    leaving?.scene.clearSend();
    fireside.remembers(past);
    taken();
    say({ type: "gone" });
  };
  /** One passage's step up to its age now, in short steps, so a grain keeps to its path at any frame rate. */
  const pass = (passage: Exit, age: number, dt: number) => {
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let k = 1; k <= steps; k++) passage.step(bodies, age - dt + (dt * k) / steps, dt / steps);
  };
  const draw = () => {
    if (stopped) return;
    const t = reduced ? STILL_AT : clock();
    const dt = Math.min(0.05, Math.max(0, t - drawnAt));
    drawnAt = t;
    if (motor.fit(host.stage?.())) {
      const [w, h] = motor.cell;
      bodies = bodiesOf(motor.grid.cols, motor.grid.rows, seed, w / POINT, h / POINT);
      if (arriving) arriving.passage = null;
    }
    if (leaving && t >= leaving.at && !gone) {
      arriving = null;
      if (!leaving.exit) {
        // What each grain weighs is its ink, as the picture is when it lets go: the faint go first.
        const inks = motor.inks();
        rest(bodies);
        for (let i = 0; i < bodies.n; i++) bodies.mass[i] = inks[i]! / 255;
        leaving.exit = exitOf(leaving.scene.exit.name, heartOf(leaving.scene));
        if (takenAt !== Infinity) takeBy(t, leaving.exit.crossed + LINGER);
      }
      const age = t - leaving.at;
      pass(leaving.exit, age, dt);
      moving = true;
      if (age >= leaving.exit.lasts) finishSend();
    } else if (arriving && !gone) {
      arriving.passage ??= arrivalOf(scenes[showing].exit.name, heartOf(scenes[showing]));
      const age = t - arriving.at;
      pass(arriving.passage, age, dt);
      moving = true;
      if (age >= arriving.passage.lasts) {
        arriving = null;
        rest(bodies);
      }
    } else if (!gone && (moving || shocks.length > 0)) {
      shocks = shocks.filter((s) => t - s.at < SHOCK.life);
      moving = settle(bodies, { shocks }, t, dt);
    }
    if (stopped) return;
    motor.draw(t, moving || gone ? bodies : null);
    if (host.clock && t >= takenAt) taken();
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
    run();
  };
  const run = () => {
    if (host.clock) return;
    if (frame === 0 && !stopped && !held && !reduced && !gone && !document.hidden)
      frame = requestAnimationFrame(loop);
  };
  /** The scene comes in on its front, unless nothing may move. */
  const arrive = () => {
    gone = false;
    leaving = null;
    shocks = [];
    rest(bodies);
    arriving = reduced || held ? null : { passage: null, at: clock() };
  };
  /** Whatever is in motion is over at once: a scene that may not move shows whole, or not at all. */
  const still = () => {
    release();
    motor.show(scenes[showing]);
    if (leaving && !gone) finishSend();
    else if (!gone) rest(bodies);
    arriving = null;
    shocks = [];
    moving = false;
  };
  if (setup.whole) rest(bodies);
  else arrive();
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
    release();
    showing = name;
    rest(bodies);
    arriving = null;
    shocks = [];
    cast = new Set();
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
        // Words again after a send that left: the draft is still here, and so is its scene.
        if (m.on && gone) {
          arrive();
          draw();
          run();
        }
        break;
      case "words": {
        // A word is cast when it is first written, and again once it has been rubbed out.
        const words = new Set(m.text.toLowerCase().match(/[a-z]+/g) ?? []);
        for (const word of cast) if (!words.has(word)) cast.delete(word);
        for (const word of words) if (!cast.has(word) && scene.spell(t, word)) cast.add(word);
        break;
      }
      case "key":
        scene.types(t);
        break;
      case "send":
        if (reduced || held) {
          say({ type: "taken" });
          break;
        }
        if (leaving) break;
        release();
        scene.sends(t, m.words, m.tone);
        sentAt = t;
        leaving = { exit: null, scene, at: t + scene.exit.after };
        // A harness's own time has no timers: it hears at the frame that passes the moment.
        takeBy(t, TAKEN);
        run();
        break;
      case "hold": {
        const was = held;
        held = m.on;
        if (m.on) still();
        // Back in sight after a send that left: a new draft's scene.
        else if (was && gone) arrive();
        draw();
        run();
        break;
      }
      case "reduced":
        reduced = m.on;
        if (m.on) still();
        draw();
        run();
        break;
      case "paint":
        for (const s of Object.values(scenes))
          s.paint({ ink: m.ink, living: m.living, tone: m.tone });
        draw();
        break;
      case "scene": {
        past = m.past;
        const changed = fireside.remembers(past);
        if (changed && showing === "fireside" && m.name === showing && (reduced || held)) draw();
        if (gone && m.name !== showing && t - sentAt >= SENDING) {
          showing = m.name;
          motor.show(scenes[m.name]);
          arrive();
          draw();
          run();
        } else change(m.name, t);
        break;
      }
    }
  };
  /** A place on the page as shares of the stage, or null off it. */
  const spotOf = (clientX: number, clientY: number): readonly [number, number] | null => {
    const box = boxOf();
    const x = (clientX - box.left) / box.width,
      y = (clientY - box.top) / box.height;
    return x < 0 || y < 0 || x > 1 || y > 1 ? null : [x, y];
  };
  const quiet = () => reduced || stopped || held || leaving !== null || gone;
  const ring = (spot: readonly [number, number], t: number, strength: number) => {
    shocks = [
      ...shocks.slice(-5),
      { x: spot[0] * bodies.cols * bodies.w, y: spot[1] * bodies.rows * bodies.h, at: t, strength },
    ];
    say({ type: "touched" });
    run();
  };
  /** A tap at a place on the page: the scene answers it, and a ring passes through its characters. */
  const press = (clientX: number, clientY: number) => {
    const spot = spotOf(clientX, clientY);
    if (quiet() || !spot) return;
    const t = clock();
    scenes[showing].touches(t, spot);
    ring(spot, t, TAP);
  };
  /** A finger resting at a place, moving while it rests, or (null) lifting. */
  const hold = (at: readonly [number, number] | null) => {
    if (quiet()) return;
    const spot = at && spotOf(at[0], at[1]);
    scenes[showing].holds(clock(), spot);
    run();
  };
  /** A quick stroke from one place toward another. */
  const flick = (from: readonly [number, number], to: readonly [number, number]) => {
    const [a, b] = [spotOf(from[0], from[1]), spotOf(to[0], to[1])];
    if (quiet() || !a || !b) return;
    const t = clock();
    scenes[showing].flicks(t, a, b);
    ring(b, t, TAP);
  };
  // A finger on the scene: resting, it is a hold; lifted soon, a tap, or a flick if it went far.
  const down = (event: PointerEvent) => {
    if (quiet() || finger) return;
    const [x, y] = [event.clientX, event.clientY];
    const mine = { id: event.pointerId, x, y, at: performance.now(), rest: 0, holding: false };
    mine.rest = later(() => {
      if (finger !== mine) return;
      mine.holding = true;
      hold([x, y]);
      say({ type: "touched" });
    }, GESTURE.rests * 1000);
    finger = mine;
  };
  const moved = (event: PointerEvent) => {
    if (finger?.id !== event.pointerId) return;
    if (finger.holding) hold([event.clientX, event.clientY]);
    else if (Math.hypot(event.clientX - finger.x, event.clientY - finger.y) > GESTURE.still) {
      // On the move before it rested: it can still be a flick, never a hold.
      clearTimeout(finger.rest);
      timers.delete(finger.rest);
    }
  };
  const up = (event: PointerEvent) => {
    const was = finger;
    if (was?.id !== event.pointerId) return;
    release();
    if (was.holding || event.type !== "pointerup") return;
    const far = Math.hypot(event.clientX - was.x, event.clientY - was.y),
      quick = (performance.now() - was.at) / 1000 < GESTURE.quick;
    if (far > GESTURE.flick && quick) flick([was.x, was.y], [event.clientX, event.clientY]);
    else if (far <= GESTURE.still) press(was.x, was.y);
  };
  document.addEventListener("visibilitychange", run);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", moved);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", up);
  /** Ends the scenes for good: no frame, no timer, and the canvas's GPU context let go. */
  const stop = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    frame = 0;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    document.removeEventListener("visibilitychange", run);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", moved);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", up);
    canvas.removeEventListener("pointerleave", up);
    motor.release();
  };
  return {
    motor,
    pond,
    fireside,
    change,
    hear,
    press,
    hold,
    flick,
    /** Whether a send's way out is playing. */
    get leaving() {
      return leaving !== null && !gone;
    },
    draw,
    stop,
  };
}
