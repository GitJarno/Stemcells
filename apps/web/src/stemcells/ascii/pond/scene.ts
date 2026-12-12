// The koi pond as a scene the motor draws: it holds what the person did and hands the shader one
// frame of `motion.ts` at a time.

import type { Scene } from "../motor.ts";
import {
  boatAt,
  dropsPebble,
  eyesOf,
  holds,
  KEY_RING,
  MAX_MARKS,
  MAX_RINGS,
  NO_EVENTS,
  type Pond,
  type PondEvents,
  pondFrame,
  rains,
  type Ring,
  RING_LIFE,
  sails,
  SEND,
  sends,
  skips,
  SPINE,
  types,
  type Visit,
  WAKE_BEAT,
  wordOf,
  writes,
} from "./motion.ts";
import type { Rgb } from "../protocol.ts";
import { POND_CELL } from "./shader.ts";
import { finsOf, spineOf, startles, type Swimmer, swimmerAt, swims } from "./swim.ts";

export interface PondColours {
  /** The page's ink, Aski's gold, and the new Cell's agent's colour: 0–255 channels. */
  readonly ink: Rgb;
  readonly living: Rgb;
  readonly tone: Rgb;
}

const unit = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;

/** The swim's own step, and the longest gap it swims through: past it (a held scene) the koi picks up where it was. */
const STEP = 1 / 120;
const GAP = 0.1;
/** How far ahead of the wanted place it steers for, in its own lengths. */
const LEAD = 0.5;
/** With words in the field and no key for this long, it waits: three slow bubbles, again and again. */
const WAITS = { after: 4, every: 2.6, apart: 0.28 } as const;
/** The words in a draft the pond answers. */
const SPELLS: Readonly<Record<string, "boat" | "rain">> = {
  ship: "boat",
  ships: "boat",
  shipping: "boat",
  deploy: "boat",
  launch: "boat",
  release: "boat",
  boat: "boat",
  rain: "rain",
};

export class KoiPond implements Scene {
  readonly cell = POND_CELL;
  /** The wave the words make is what washes the pond away, once they have landed. */
  readonly exit = { name: "wash", after: SEND.fall + 0.04 } as const;
  #events: PondEvents = NO_EVENTS;
  #colours: PondColours;
  readonly #visit: Visit;
  /** Aski as it swims (`swim.ts`), made on a first frame and again for a new pond. */
  #koi: { readonly pond: Pond; readonly swimmer: Swimmer; at: number } | null = null;
  /** The rings it has laid where it really was: its wake, a bubble for each key. */
  #laid: Ring[] = [];
  #bubbled = -Infinity;
  #wake = -1;
  /** Since when words have stood in the field, and the last bubble it blew while waiting on them. */
  #wrote: number | null = null;
  #waited = -Infinity;

  constructor(colours: PondColours, visit: Visit) {
    this.#colours = colours;
    this.#visit = visit;
  }

  get events(): PondEvents {
    return this.#events;
  }

  paint(colours: PondColours): void {
    this.#colours = colours;
  }

  writes(t: number, on: boolean): void {
    this.#events = writes(this.#events, t, on);
    if (!on) this.#wrote = null;
    else this.#wrote ??= t;
  }

  types(t: number): void {
    this.#events = types(this.#events, t);
  }

  /** A tap at a spot, as shares of the stage: a pebble falls there. */
  touches(t: number, spot: readonly [number, number]): void {
    this.#events = dropsPebble(this.#events, t, spot);
    // One that falls right by Aski makes it dart off before it comes back to look.
    const koi = this.#koi;
    if (!koi) return;
    const at = [spot[0] * koi.pond.W, spot[1] * koi.pond.H] as const;
    if (Math.hypot(at[0] - koi.swimmer.x, at[1] - koi.swimmer.y) < koi.pond.len * 0.7)
      startles(koi.swimmer, at, koi.pond.len);
  }

  /** A finger rests on the water, moves or (null) lifts: Aski comes to it and follows. */
  holds(t: number, spot: readonly [number, number] | null): void {
    this.#events = holds(this.#events, t, spot);
  }

  /** A flick from one spot toward another: a stone skips on across the water. */
  flicks(t: number, from: readonly [number, number], to: readonly [number, number]): void {
    const pond = this.#koi?.pond;
    this.#events = pond ? skips(this.#events, t, from, to, pond) : dropsPebble(this.#events, t, to);
  }

  /** A word in the draft: some set a paper boat on the water, one calls a shower. */
  spell(t: number, word: string): boolean {
    const what = SPELLS[word];
    if (what === "boat") this.#events = sails(this.#events, t);
    else if (what === "rain") this.#events = rains(this.#events, t);
    return what !== undefined;
  }

  clearSend(): void {
    this.#events = { ...this.#events, sent: null };
  }

  sends(t: number, words: string, tone: Rgb | null): void {
    if (tone) this.#colours = { ...this.#colours, tone };
    this.#events = sends(this.#events, t, words);
  }

  /** Where the words land, as shares of the stage: the wave starts there. */
  heart(): readonly [number, number] {
    return this.#events.sent?.spot ?? [0.5, 0.45];
  }

  /**
   * Swims Aski up to t, toward where the motion has it: left to itself it follows its wander;
   * called, it turns and darts across, and eases in once it is near.
   */
  #swim(t: number, P: Pond, wanted: readonly [number, number][]): Swimmer {
    const [head, neck] = [wanted[0]!, wanted[1]!];
    if (this.#koi === null || this.#koi.pond !== P || t < this.#koi.at) {
      // A resize can rebuild the swim while its target is circling a touch beyond the bank.
      const x = head[0] - P.cx;
      const y = head[1] - P.cy;
      const scale = Math.max(1, Math.hypot(x / P.rx, y / P.ry) / 0.8);
      this.#koi = {
        pond: P,
        swimmer: swimmerAt(
          P.cx + x / scale,
          P.cy + y / scale,
          Math.atan2(head[1] - neck[1], head[0] - neck[0]),
          P.len,
        ),
        at: t,
      };
    }
    const koi = this.#koi;
    // It makes for a point a little ahead of where it is wanted, so it follows and never circles.
    const ahead = Math.hypot(head[0] - neck[0], head[1] - neck[1]) || 1;
    const to = [
      head[0] + ((head[0] - neck[0]) / ahead) * P.len * LEAD,
      head[1] + ((head[1] - neck[1]) / ahead) * P.len * LEAD,
    ] as const;
    for (let left = Math.min(t - koi.at, GAP); left > 1e-6; left -= STEP) {
      const far = Math.hypot(to[0] - koi.swimmer.x, to[1] - koi.swimmer.y);
      swims(koi.swimmer, to, far > P.len * 1.6 ? 1 : 0.25, P.len, Math.min(STEP, left), P);
    }
    koi.at = t;
    return koi.swimmer;
  }

  readonly uniforms: Scene["uniforms"] = (gl, program, t, grid) => {
    const at = (name: string) => gl.getUniformLocation(program, name);
    const f = pondFrame(t, grid, this.#events, this.#visit);
    const P = f.pond;
    const { ink, living, tone } = this.#colours;
    gl.uniform3fv(at("uInk"), unit(ink));
    // A dark ink means a light ground.
    gl.uniform1f(
      at("uLight"),
      (0.2126 * ink[0] + 0.7152 * ink[1] + 0.0722 * ink[2]) / 255 < 0.5 ? 1 : 0,
    );
    gl.uniform3fv(at("uLiving"), unit(living));
    gl.uniform3fv(at("uTone"), unit(tone));
    gl.uniform4f(at("uPond"), P.cx, P.cy, P.rx, P.ry);
    gl.uniform1f(at("uScale"), P.scale);
    gl.uniform1f(at("uNight"), f.night);
    gl.uniform2f(at("uMoon"), P.moon[0], P.moon[1]);
    gl.uniform2f(at("uMarkings"), P.markings[0], P.markings[1]);
    gl.uniform1i(at("uPadCount"), P.pads.length);
    gl.uniform1i(at("uLotus"), P.lotus);
    if (P.pads.length > 0) gl.uniform4fv(at("uPads"), P.pads.flat());

    // With nothing calling it, it keeps a paper boat company.
    const boat = boatAt(P, this.#events, t);
    const free =
      boat !== null &&
      this.#events.held === null &&
      this.#wrote === null &&
      t - (this.#events.pebble?.at ?? -Infinity) > 7;
    const aski = this.#swim(
      t,
      P,
      free
        ? [
            [boat[0] - P.len * 0.9, boat[1] + P.len * 0.45],
            [boat[0] - P.len * 1.4, boat[1] + P.len * 0.45],
          ]
        : f.aski.spine,
    );
    const spine = spineOf(aski, P.len, P.half, SPINE);
    const eyes = eyesOf(spine, P.len, P.half);
    // Its rings are laid where it is: its wake, stronger the faster it goes, and a bubble a key.
    const up = f.aski.depth <= 0.3;
    const beat = Math.floor(t / WAKE_BEAT);
    if (up && beat !== this.#wake) {
      this.#wake = beat;
      this.#laid.push([aski.x, aski.y, t, 0.1 + 0.2 * Math.min(1, aski.speed / (P.len * 2))]);
    }
    const key = this.#events.keys.at(-1);
    if (key !== undefined && key > this.#bubbled) {
      this.#bubbled = key;
      this.#laid.push([aski.x, aski.y, key, KEY_RING]);
    }
    // Words in the field and no key for a while: it waits on them, three bubbles at a time.
    const idle = t - Math.max(this.#wrote ?? Infinity, key ?? -Infinity);
    if (up && idle > WAITS.after && t - this.#waited > WAITS.every) {
      this.#waited = t;
      for (let k = 0; k < 3; k++) this.#laid.push([aski.x, aski.y, t + k * WAITS.apart, 0.2]);
    }
    this.#laid = this.#laid.filter((r) => t - r[2] <= RING_LIFE);
    const rings = [...f.world, ...this.#laid.filter((r) => r[2] <= t)].slice(0, MAX_RINGS);
    gl.uniform1i(at("uRingCount"), rings.length);
    if (rings.length > 0) gl.uniform4fv(at("uRings"), rings.flat());

    gl.uniform2fv(at("uSpine"), spine.flat());
    // Aski's fins and tail, then the Cell's (or none, far off).
    gl.uniform4fv(at("uStrokes"), [
      ...finsOf(spine, aski, P.len, P.half).flat(),
      ...(f.cell?.strokes.flat() ?? new Array(16).fill(-1e4)),
    ]);
    gl.uniform1f(at("uHalf"), f.aski.half);
    gl.uniform1f(at("uDepth"), f.aski.depth);
    gl.uniform4f(at("uEyes"), ...eyes[0]!, ...eyes[1]!);
    gl.uniform1f(at("uBlink"), f.aski.blink ? 1 : 0);

    const cell = f.cell;
    gl.uniform2fv(
      at("uCellSpine"),
      cell ? cell.spine.flat() : new Float32Array(SPINE * 2).fill(-1e4),
    );
    gl.uniform1f(at("uCellHalf"), cell?.half ?? 1);
    gl.uniform1f(at("uCellDepth"), cell?.depth ?? 1);
    gl.uniform1f(at("uCellFormed"), cell?.formed ?? 0);
    const word = [...(cell?.word ?? wordOf(""))].map((c) => c.charCodeAt(0));
    gl.uniform1iv(
      at("uCellWord"),
      Int32Array.from({ length: 8 }, (_, k) => word[k] ?? 32),
    );
    gl.uniform1i(at("uCellWordLength"), word.length);

    const marks = f.marks.slice(0, MAX_MARKS);
    gl.uniform1i(at("uMarkCount"), marks.length);
    if (marks.length > 0) {
      gl.uniform4fv(
        at("uMarks"),
        marks.flatMap((m) => [m.x, m.y, m.ch.charCodeAt(0), m.ink]),
      );
      gl.uniform2fv(
        at("uMarkLook"),
        marks.flatMap((m) => [m.tone, m.under]),
      );
    }
  };
}
