// The new chat's scenes on the grain motor, in a canvas a host gives. The host says what the person
// does; the scenes answer in grains. A send lets the picture go (`exits.ts`): the message is taken
// at once and the grains leave over the chat that arrives. Calm, it draws 30 frames a second; with
// grains on the move, every frame; none while held or hidden.

import { type Bodies, bodiesOf, rest, settle, type Shock, SHOCK } from "./bodies.ts";
import { type Exit, type ExitName, exitOf } from "./exits.ts";
import { GrainFireside } from "./fireside.ts";
import { PRELUDE } from "./glsl.ts";
import { GrainMotor, type Sprite, type Stage } from "./motor.ts";
import { GrainPond } from "./pond.ts";
import { type Spell, spellOf } from "./spells.ts";
import { type Conditions, conditionsAt } from "./world.ts";

export type SceneName = "pond" | "fireside";
type Rgb = readonly [number, number, number];

export interface GrainSetup {
  readonly scene: SceneName;
  /** Aski's gold, the new Cell's agent's colour and the page's own ground: 0–255 channels. */
  readonly living: Rgb;
  readonly tone: Rgb;
  readonly ground: Rgb;
  readonly reduced: boolean;
  /** A cell's pitch in CSS pixels. */
  readonly pitch?: number;
  /** A visit's own scene and its date, when a harness wants a given one; else this visit's. */
  readonly seed?: number;
  readonly date?: number;
  /** How many casual chats came before: a star each. */
  readonly past?: number;
}

/** What the host says. Places are CSS pixels in the canvas. */
export type ToGrains =
  | { readonly type: "writing"; readonly on: boolean }
  | { readonly type: "key" }
  /** The draft's words as they stand: some are spells (`spells.ts`). */
  | { readonly type: "words"; readonly text: string }
  | { readonly type: "pointer"; readonly at: readonly [number, number] | null }
  | { readonly type: "press"; readonly at: readonly [number, number] }
  | {
      readonly type: "send";
      readonly words: string;
      /** Where the new Cell goes. */
      readonly target: readonly [number, number];
      /** The way out, when a harness wants a given one; else the scene's own. */
      readonly exit?: ExitName;
    }
  | { readonly type: "hold"; readonly on: boolean }
  | { readonly type: "reduced"; readonly on: boolean }
  | { readonly type: "scene"; readonly name: SceneName; readonly past: number };

/** What the scenes say: ready on a first frame, taken when the chat may arrive, gone when nothing is left. */
export type FromGrains =
  | { readonly type: "ready" }
  | { readonly type: "taken" }
  | { readonly type: "gone" }
  | { readonly type: "failed" };

export interface GrainHost {
  readonly canvas: HTMLCanvasElement;
  /** Where the scene stands in the canvas now. */
  readonly stage: () => Stage;
  readonly say: (message: FromGrains) => void;
  /** Seconds, when a harness keeps its own time (it then calls `frame` itself). */
  readonly clock?: () => number;
}

const CALM_MS = 1000 / 30;
/** How long after a send the chat may arrive under the leaving grains. */
const TAKEN = 0.18;
/** After the words land, how long the scene answers them before it lets go. */
const BEAT = 0.34;
/** Each scene's own way out. */
const OWN_EXIT: Record<SceneName, ExitName> = { pond: "wash", fireside: "updraft" };
const START = 1000;
/** Where the words land on the pond, as shares of the stage. */
const LANDS = [0.5, 0.5] as const;
/** Whether a page's ground is a light one. */
const lightOn = (ground: Rgb) => 0.2126 * ground[0] + 0.7152 * ground[1] + 0.0722 * ground[2] > 128;

export type GrainsPlaying = NonNullable<ReturnType<typeof playGrains>>;

export function playGrains(setup: GrainSetup, host: GrainHost) {
  const { canvas, say } = host;
  const seed = setup.seed ?? Math.floor(Math.random() * 2 ** 31);
  const date = () => new Date(setup.date ?? Date.now());
  const clock = host.clock ?? (() => START + performance.now() / 1000);
  let conditions: Conditions = conditionsAt(date());
  const pond = new GrainPond(
    { living: setup.living, light: lightOn(setup.ground) },
    seed,
    conditions,
  );
  const fireside = new GrainFireside(setup.living, seed, setup.past ?? 0, conditions);
  const scenes = { pond, fireside } as const;
  const pitch = setup.pitch ?? 3;
  let motor: GrainMotor;
  try {
    motor = new GrainMotor(canvas, PRELUDE, pitch);
  } catch (error) {
    console.error(error);
    say({ type: "failed" });
    return null;
  }

  let showing = setup.scene,
    held = false,
    reduced = setup.reduced,
    stopped = false,
    ready = false,
    gone = false,
    frameId = 0,
    lastDraw = -Infinity,
    last = clock(),
    moving = false,
    stage: Stage = host.stage(),
    bodies: Bodies = bodiesOf(1, 1, seed),
    pointer: { x: number; y: number } | null = null,
    shocks: Shock[] = [],
    leaving: {
      exit: Exit | null;
      name: ExitName;
      at: number;
      target: readonly [number, number];
    } | null = null,
    spells: { spell: Spell; at: number }[] = [],
    cast = new Set<string>(),
    tone = setup.tone;

  const cellOf = (at: readonly [number, number]): [number, number] => {
    const { cols } = motor.grid;
    const left = stage.x + (stage.width - cols * pitch) / 2;
    return [(at[0] - left) / pitch, (at[1] - stage.y) / pitch];
  };

  /** The conditions with every spell cast laid over them, each easing in and, in time, out. */
  const weather = (t: number): Conditions => {
    let c = conditionsAt(date());
    spells = spells.filter((s) => t - s.at < s.spell.lasts);
    for (const { spell, at } of spells) {
      const age = t - at;
      const k = Math.min(1, age / 1.6) * Math.min(1, (spell.lasts - age) / 2.5);
      c = spell.weather?.(c, k) ?? c;
    }
    return c;
  };

  const draw = (t: number) => {
    const dt = Math.min(0.05, Math.max(0, t - last));
    last = t;
    stage = host.stage();
    if (motor.fit(stage)) bodies = bodiesOf(motor.grid.cols, motor.grid.rows, seed);
    if (gone) {
      motor.present(bodies, [], unit(setup.ground));
      return;
    }
    conditions = weather(t);
    pond.weathers(conditions);
    fireside.weathers(conditions);
    motor.paint(scenes[showing], t);
    let sprites: readonly Sprite[] = [];
    if (leaving && t >= leaving.at) {
      if (!leaving.exit) {
        // What each grain weighs, from the picture as it is when it lets go.
        const matter = motor.read("matter");
        for (let i = 0; i < bodies.n; i++) bodies.mass[i] = matter[i * 4 + 1]! / 255;
        const { cols, rows } = motor.grid;
        const origin = showing === "fireside" ? fireside.hearth(motor.grid) : LANDS;
        leaving.exit = exitOf(leaving.name, {
          origin: [origin[0] * cols, origin[1] * rows],
          target: cellOf(leaving.target),
          tone: unit(tone),
        });
      }
      const age = t - leaving.at;
      // Short steps, so a fast grain keeps to its path at any frame rate.
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (let k = 1; k <= steps; k++)
        sprites = leaving.exit.step(bodies, age - dt + (dt * k) / steps, dt / steps);
      moving = true;
      if (age >= leaving.exit.lasts) {
        gone = true;
        moving = false;
        bodies.body.fill(0);
        sprites = [];
        say({ type: "gone" });
      }
    } else {
      shocks = shocks.filter((s) => t - s.at < SHOCK.life);
      moving = settle(bodies, { pointer, shocks }, t, dt);
    }
    motor.present(bodies, sprites, unit(setup.ground));
    if (!ready) {
      ready = true;
      say({ type: "ready" });
    }
  };

  const loop = (now: number) => {
    frameId = 0;
    if (stopped || held || reduced || gone || document.hidden) return;
    if (moving || now - lastDraw >= CALM_MS - 2) {
      lastDraw = now;
      draw(clock());
    }
    frameId = requestAnimationFrame(loop);
  };
  const run = () => {
    if (host.clock) return;
    if (frameId === 0 && !stopped && !held && !reduced && !gone && !document.hidden)
      frameId = requestAnimationFrame(loop);
  };
  draw(clock());
  run();

  const hear = (m: ToGrains) => {
    if (stopped || gone) return;
    const t = clock();
    const scene = scenes[showing];
    switch (m.type) {
      case "writing":
        scene.writes(t, m.on);
        break;
      case "key":
        scene.types(t);
        break;
      case "words": {
        // A spell is cast when its word is first written, and again once it has been rubbed out.
        const words = new Set(m.text.toLowerCase().match(/[a-z]+/g) ?? []);
        for (const word of cast) if (!words.has(word)) cast.delete(word);
        for (const word of words) {
          const spell = spellOf(word);
          if (!spell || cast.has(word)) continue;
          cast.add(word);
          spells.push({ spell, at: t });
          const { cols, rows } = motor.grid;
          if (spell.shock)
            shocks.push({
              x: cols * spell.shock[0],
              y: rows * spell.shock[1],
              at: t,
              strength: 1.3,
            });
          if (spell.flare) fireside.flares(t);
        }
        break;
      }
      case "pointer":
        if (m.at === null) pointer = null;
        else {
          const [x, y] = cellOf(m.at);
          pointer = { x, y };
        }
        break;
      case "press": {
        if (leaving) break;
        const [x, y] = cellOf(m.at);
        const { cols, rows } = motor.grid;
        if (x < 0 || y < 0 || x > cols || y > rows) break;
        shocks = [...shocks.slice(-5), { x, y, at: t, strength: 1 }];
        scene.touches(t, [x / cols, y / rows]);
        break;
      }
      case "send": {
        if (leaving) break;
        if (reduced || held) {
          gone = true;
          draw(t);
          say({ type: "taken" });
          say({ type: "gone" });
          break;
        }
        const words = m.words.replace(/\s+/g, " ").trim();
        if (showing === "pond") pond.sends(t, words, LANDS);
        else fireside.sends(t, words);
        pointer = null;
        leaving = { exit: null, name: m.exit ?? OWN_EXIT[showing], at: t + BEAT, target: m.target };
        moving = true;
        if (host.clock) say({ type: "taken" });
        else window.setTimeout(() => say({ type: "taken" }), TAKEN * 1000);
        break;
      }
      case "hold":
        held = m.on;
        last = clock();
        break;
      case "reduced":
        reduced = m.on;
        break;
      case "scene":
        fireside.remembers(m.past);
        if (m.name !== showing) {
          showing = m.name;
          rest(bodies);
          // The new scene comes in as a ring through the grains.
          const { cols, rows } = motor.grid;
          shocks = [{ x: cols / 2, y: rows / 2, at: t, strength: 1.4 }];
        }
        break;
    }
    run();
  };

  const visible = () => run();
  document.addEventListener("visibilitychange", visible);
  return {
    hear,
    /** Draws the scene at a time: a harness's own frame. */
    frame: (t: number) => {
      if (!stopped) draw(t);
    },
    paints: (colours: { readonly living: Rgb; readonly tone: Rgb }) => {
      tone = colours.tone;
      pond.paints({ living: colours.living, light: lightOn(setup.ground) });
      fireside.paints(colours);
    },
    get grid() {
      return motor.grid;
    },
    stop: () => {
      stopped = true;
      cancelAnimationFrame(frameId);
      document.removeEventListener("visibilitychange", visible);
      motor.release();
    },
  };
}

const unit = (c: Rgb): readonly [number, number, number] => [c[0] / 255, c[1] / 255, c[2] / 255];
