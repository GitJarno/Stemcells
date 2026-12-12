// The fireside as a scene the motor draws: it holds what the person did and hands the shader one
// frame of `motion.ts` at a time.

import type { Scene } from "../motor.ts";
import type { Rgb } from "../protocol.ts";
import {
  type FireEvents,
  fireFrame,
  CAUGHT,
  MAX_MARKS,
  NO_EVENTS,
  pokes,
  pours,
  sends,
  types,
  wishes,
  writes,
} from "./motion.ts";
import { FIRE_CELL } from "./shader.ts";

export interface FireColours {
  /** The page's ink and Aski's gold: 0–255 channels. */
  readonly ink: Rgb;
  readonly living: Rgb;
}

const unit = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;

/** The words in a draft the fireside answers. */
const SPELLS: Readonly<Record<string, "mug" | "wish">> = {
  coffee: "mug",
  tea: "mug",
  cocoa: "mug",
  wish: "wish",
};

export class Fireside implements Scene {
  readonly cell = FIRE_CELL;
  /** The words catch, and the fire's heat takes the rest up with them. */
  readonly exit = { name: "updraft", after: CAUGHT } as const;
  #events: FireEvents = NO_EVENTS;
  #colours: FireColours;
  readonly #seed: number;
  #past: number;
  /** The last frame's stage, to tell a tap on Aski from a poke at the fire. */
  #lastAski: { readonly lobes: readonly (readonly [number, number, number])[] } | null = null;
  #lastStage: { readonly W: number; readonly H: number } | null = null;
  #hearth: readonly [number, number] = [0.5, 0.8];

  constructor(colours: FireColours, seed: number, past: number) {
    this.#colours = colours;
    this.#seed = seed;
    this.#past = past;
  }

  get events(): FireEvents {
    return this.#events;
  }

  paint(colours: FireColours): void {
    this.#colours = colours;
  }

  /**
   * How many casual chats came before this one: a star each. Once words are sent, this chat's own
   * star is on its way, and the count that now includes it is not taken.
   */
  remembers(past: number): boolean {
    if (this.#events.sent.length > 0 || this.#past === past) return false;
    this.#past = past;
    return true;
  }

  writes(t: number, on: boolean): void {
    this.#events = writes(this.#events, t, on);
  }

  types(t: number): void {
    this.#events = types(this.#events, t);
  }

  /** A tap at a spot, as shares of the stage: on Aski, or a poke at the fire. */
  touches(t: number, spot: readonly [number, number]): void {
    const stage = this.#lastStage,
      aski = this.#lastAski;
    const x = spot[0] * (stage?.W ?? 0),
      y = spot[1] * (stage?.H ?? 0);
    const onAski = aski?.lobes.some(([lx, ly, r]) => Math.hypot(x - lx, y - ly) < r * 1.2) ?? false;
    this.#events = pokes(this.#events, t, onAski);
  }

  /** A finger resting on the scene is nothing to the fire. */
  holds(): void {}

  /** A flick is a tap where it began. */
  flicks(t: number, from: readonly [number, number]): void {
    this.touches(t, from);
  }

  /** A word in the draft: a mug for the seat, a star for a wish. */
  spell(t: number, word: string): boolean {
    const what = SPELLS[word];
    if (what === "mug") this.#events = pours(this.#events, t);
    else if (what === "wish") this.#events = wishes(this.#events, t);
    return what !== undefined;
  }

  clearSend(): void {
    this.#events = { ...this.#events, sent: [] };
  }

  sends(t: number, words: string): void {
    this.#events = sends(this.#events, t, words);
  }

  /** The fire's foot, as shares of the stage: its heat spreads from there. */
  heart(): readonly [number, number] {
    return this.#hearth;
  }

  readonly uniforms: Scene["uniforms"] = (gl, program, t, grid) => {
    const at = (name: string) => gl.getUniformLocation(program, name);
    const f = fireFrame(t, grid, this.#events, { seed: this.#seed, past: this.#past });
    const F = f.fireside;
    this.#lastStage = F;
    this.#hearth = [F.fire[0] / F.W, (F.fire[1] - F.flame * 0.25) / F.H];
    this.#lastAski = f.aski;
    const { ink, living } = this.#colours;
    gl.uniform3fv(at("uInk"), unit(ink));
    // A dark ink means a light ground.
    gl.uniform1f(
      at("uLight"),
      (0.2126 * ink[0] + 0.7152 * ink[1] + 0.0722 * ink[2]) / 255 < 0.5 ? 1 : 0,
    );
    gl.uniform3fv(at("uLiving"), unit(living));
    gl.uniform1f(at("uSeed"), (this.#seed % 997) / 97);
    gl.uniform1f(at("uU"), F.u);
    gl.uniform1f(at("uGround"), F.ground);
    gl.uniform2f(at("uFire"), F.fire[0], F.fire[1]);
    gl.uniform1f(at("uFlame"), F.flame);
    gl.uniform1f(at("uLevel"), f.level);
    gl.uniform1f(at("uGlow"), f.glow);
    gl.uniform1f(at("uWind"), f.wind);

    gl.uniform3fv(at("uLobes"), f.aski.lobes.flat());
    gl.uniform1f(at("uGoo"), f.aski.goo);
    gl.uniform4f(at("uEyes"), ...f.aski.eyes[0]!, ...f.aski.eyes[1]!);
    gl.uniform1f(at("uEyeHalf"), f.aski.eyeHalf);
    gl.uniform1f(at("uBlink"), f.aski.blink ? 1 : 0);

    gl.uniform4fv(at("uSeat"), F.seat);
    gl.uniform4fv(at("uLogs"), F.logs.flat());
    gl.uniform1f(at("uLogR"), F.logR);
    gl.uniform4fv(at("uStones"), F.stones.flat());

    const marks = f.marks.slice(0, MAX_MARKS);
    gl.uniform1i(at("uMarkCount"), marks.length);
    if (marks.length > 0)
      gl.uniform4fv(
        at("uMarks"),
        marks.flatMap((m) => [m.x, m.y, m.ch.charCodeAt(0) + 128 * m.tone, m.ink]),
      );
  };
}
