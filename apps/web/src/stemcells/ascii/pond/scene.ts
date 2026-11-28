// The koi pond as a scene the motor draws: it holds what the person did and hands the shader one
// frame of `motion.ts` at a time.

import type { Scene } from "../motor.ts";
import {
  dropsPebble,
  MAX_MARKS,
  NO_EVENTS,
  type PondEvents,
  pondFrame,
  sends,
  SPINE,
  types,
  type Visit,
  wordOf,
  writes,
} from "./motion.ts";
import type { Rgb } from "../protocol.ts";
import { POND_CELL } from "./shader.ts";

export interface PondColours {
  /** The page's ink, Aski's gold, and the new Cell's agent's colour: 0–255 channels. */
  readonly ink: Rgb;
  readonly living: Rgb;
  readonly tone: Rgb;
}

const unit = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;

export class KoiPond implements Scene {
  readonly cell = POND_CELL;
  #events: PondEvents = NO_EVENTS;
  #colours: PondColours;
  readonly #visit: Visit;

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
  }

  types(t: number): void {
    this.#events = types(this.#events, t);
  }

  /** A tap at a spot, as shares of the stage: a pebble falls there. */
  touches(t: number, spot: readonly [number, number]): void {
    this.#events = dropsPebble(this.#events, t, spot);
  }

  sends(t: number, words: string, tone: Rgb | null): void {
    if (tone) this.#colours = { ...this.#colours, tone };
    this.#events = sends(this.#events, t, words);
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
    gl.uniform1i(at("uRingCount"), f.rings.length);
    if (f.rings.length > 0) gl.uniform4fv(at("uRings"), f.rings.flat());

    gl.uniform2fv(at("uSpine"), f.aski.spine.flat());
    // Aski's fins and tail, then the Cell's (or none, far off).
    gl.uniform4fv(at("uStrokes"), [
      ...f.aski.strokes.flat(),
      ...(f.cell?.strokes.flat() ?? new Array(16).fill(-1e4)),
    ]);
    gl.uniform1f(at("uHalf"), f.aski.half);
    gl.uniform1f(at("uDepth"), f.aski.depth);
    gl.uniform4f(at("uEyes"), ...f.aski.eyes[0]!, ...f.aski.eyes[1]!);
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
