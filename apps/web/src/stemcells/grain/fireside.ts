// The fireside in grains: what moves is still `ascii/fireside/motion.ts`; this says how each grain
// looks. A grain's size is its light, so the night is left dark: the stars, tonight's moon, a star
// for every casual chat before, the fire, and whatever the fire reaches.

import {
  type FireEvents,
  fireFrame,
  firesideOf,
  isSky,
  MAX_MARKS,
  NO_EVENTS,
  pokes,
  STONES,
  TONE,
  types,
  writes,
} from "../ascii/fireside/motion.ts";
import { LINE_MOST } from "./glsl.ts";
import type { Grid, Painter } from "./motor.ts";
import type { Conditions } from "./world.ts";

type Rgb = readonly [number, number, number];

const FIRE = /* glsl */ `
#define MAX_MARKS ${MAX_MARKS}
#define STONES ${STONES}

uniform vec3 uLiving;
uniform float uSeed;
uniform float uU;
uniform float uGround;
uniform vec2 uFire;
uniform float uFlame;
uniform float uLevel;
uniform float uGlow;
uniform float uWind;
uniform vec3 uLobes[5];
uniform float uGoo;
uniform vec4 uEyes;
uniform float uEyeHalf;
uniform float uBlink;
uniform vec4 uSeat;
uniform vec4 uLogs[2];
uniform float uLogR;
uniform vec4 uStones[STONES];
uniform vec4 uMarks[MAX_MARKS];
uniform int uMarkCount;
uniform vec3 uMoon;
uniform float uMoonLit;
uniform float uWaxing;
uniform float uFrost;
uniform float uSnow;
/** A star shot from a tap: where from, and when. */
uniform vec3 uShot;
uniform int uLine[${LINE_MOST}];
uniform int uLineCount;
uniform vec4 uLineAt;

vec3 heatColour(float h) {
  vec3 c = mix(vec3(0.5, 0.08, 0.04), vec3(1.0, 0.36, 0.08), smoothstep(0.05, 0.4, h));
  c = mix(c, vec3(1.0, 0.72, 0.2), smoothstep(0.38, 0.68, h));
  return mix(c, vec3(1.0, 0.96, 0.78), smoothstep(0.72, 0.97, h));
}

/** The fire's light reaching p, flickering with it. */
float lightAt(vec2 p) {
  vec2 d = (p - (uFire - vec2(0.0, uFlame * 0.2))) / (uU * vec2(0.9, 0.6));
  return uGlow * exp(-dot(d, d));
}

/**
 * The flame at p: 0 outside, toward 1 at its heart; and how far up it is. Four tongues on a bed of
 * embers, each on its own pace; heat rising through them tears their tips away.
 */
float flameAt(vec2 p, out float up) {
  float h = uFlame * pow(uLevel, 0.8), wide = uFlame * pow(uLevel, 0.3);
  vec2 q = vec2((p.x - uFire.x) / wide, (uFire.y - p.y) / h);
  up = q.y;
  if (q.y < -0.2 || q.y > 1.5 || abs(q.x) > 0.9) return 0.0;
  float y = max(q.y, 0.0);
  float x = q.x - uWind * 0.28 * y * y;
  float f = -1.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float pace = 1.1 + 0.37 * k + 0.23 * fract(uSeed * (k + 1.3));
    float tall = (i == 1 || i == 2 ? 0.9 : 0.55) * (0.72 + 0.2 * sin(uTime * pace + k * 2.1 + uSeed)
      + 0.08 * sin(uTime * pace * 2.7 + k));
    float mid = (k - 1.5) * 0.14 + 0.05 * sin(uTime * (0.9 + 0.3 * k) + k * 1.7 + y * 3.0) * y;
    float w = (i == 1 || i == 2 ? 0.15 : 0.11) * pow(max(1.0 - y / tall, 0.0), 0.6);
    f = max(f, w > 0.0 ? 1.0 - abs(x - mid) / w : -1.0);
  }
  f = max(f, 1.0 - abs(x) / 0.32 - 3.0 * smoothstep(0.0, 0.18, y) - 4.0 * smoothstep(-0.02, -0.16, q.y));
  f = max(f, -1.0);
  float n = fbm(vec2(x * 4.2 + uSeed, y * 2.8 - uTime * 2.4));
  float n2 = noise(vec2(x * 9.0 - 2.0, y * 6.5 - uTime * 4.2 + uSeed));
  f = f * (1.0 - 0.25 * y) + (n - 0.5) * (0.5 + 0.8 * y) + (n2 - 0.5) * 0.3;
  return clamp(f, 0.0, 1.0);
}

float askiAt(vec2 q) {
  float d = 1e9;
  for (int i = 0; i < 5; i++) d = smin(d, length(q - uLobes[i].xy) - uLobes[i].z, uGoo);
  return d;
}

/** How much the fire lights a thing at p that faces \`n\`. */
float facing(vec2 p, vec2 n) {
  vec2 to = normalize(uFire - vec2(0.0, uFlame * 0.35) - p);
  return clamp(dot(n, to) * 0.6 + 0.45, 0.0, 1.0);
}

/** Lays a thing over what is there: its colour, and how much light it has (the grain's size). */
void lay(inout vec3 c, inout float a, vec3 top, float light, float cover) {
  c = mix(c, top, cover);
  a = mix(a, light, cover);
}

// A grain's size is its light. The night is left dark: only the stars, the moon, the fire and
// what the fire reaches are drawn, each as bright as it is lit.
void paint(vec2 p, out vec4 colour, out vec4 matter) {
  vec2 cellId = floor(p);
  float H = float(uGrid.y);
  float light = lightAt(p);
  vec3 warm = vec3(1.0, 0.56, 0.2);
  vec3 c = vec3(0.6, 0.66, 0.9);
  float a = 0.0, glow = 0.0, mass = 0.5;

  // The sky: a far band of dust across it, and stars, more of them along the band.
  float across = (p.y - uGround * 0.4 + (p.x - uFire.x) * 0.28) / uU;
  float band = exp(-across * across / 0.06);
  float dust = fbm(vec2(p.x + p.y * 0.5, p.y - p.x * 0.3) / uU * 2.6 + uSeed);
  bool sky = p.y < uGround - uU * 0.1;
  if (sky) {
    float s = hash(cellId + uSeed);
    if (s < 0.018 + 0.05 * band * dust) {
      float mag = hash(cellId + 9.1);
      float tw = 0.62 + 0.38 * sin(uTime * (0.5 + 2.2 * hash(cellId + 3.1)) + s * 400.0);
      float b = (0.1 + 0.9 * mag * mag * mag) * tw;
      c = hash(cellId + 5.5) < 0.72 ? vec3(0.8, 0.87, 1.0) : vec3(1.0, 0.9, 0.76);
      a = max(a, b);
      glow = b * mag * 0.9;
      mass = 0.06;
    }
    // The moon, lit as it is tonight; its dark side a breath of grains.
    vec2 md = (p - uMoon.xy) / uMoon.z;
    float mr = length(md);
    if (mr < 1.1) {
      float limb = sqrt(max(1.0 - md.y * md.y, 0.0));
      float edge = limb * (1.0 - 2.0 * uMoonLit);
      float lit = uWaxing > 0.5 ? smoothstep(edge - 0.12, edge + 0.12, md.x) : smoothstep(-edge + 0.12, -edge - 0.12, md.x);
      float disc = 1.0 - smoothstep(0.9, 1.1, mr);
      vec3 face = vec3(0.98, 0.96, 0.88) * (0.84 + 0.16 * noise(md * 2.6 + 4.0));
      lay(c, a, face, mix(0.06, 0.82 + 0.18 * noise(md * 2.2 + 9.0), lit), disc);
      glow = mix(glow, lit * 0.6, disc);
      mass = mix(mass, 0.15, disc);
    }
  }

  // The fire's light in the air, and its smoke going where the wind takes it.
  vec2 air = (p - uFire + vec2(0.0, uFlame * 0.5)) / (uU * vec2(0.3, 0.42));
  float haze = exp(-dot(air, air)) * uGlow;
  if (haze > 0.08 && p.y < uGround) {
    // A few warm grains in the air near it, rising, none of them staying.
    vec2 id = floor(vec2(p.x, p.y + uTime * 5.0) / 2.0);
    float mote = step(0.86 - 0.3 * haze, hash(id + 7.7)) * step(length(fract(vec2(p.x, p.y + uTime * 5.0) / 2.0) - 0.5), 0.3);
    lay(c, a, mix(vec3(0.9, 0.3, 0.1), warm, haze), 0.1 + 0.25 * haze, mote * (1.0 - smoothstep(0.3, 0.7, a)));
  }
  float rise = (uFire.y - uFlame * uLevel * 0.85 - p.y) / uU;
  if (rise > 0.0) {
    float cx = uFire.x + uWind * uU * 0.4 * pow(rise, 1.2) + sin(rise * 3.0 + uTime * 0.4) * uU * 0.03;
    float acrossIt = (p.x - cx) / (uU * (0.05 + 0.22 * rise));
    float body = exp(-acrossIt * acrossIt) * smoothstep(0.0, 0.1, rise) * (1.0 - smoothstep(0.25, 0.8, rise));
    float n = fbm(vec2(p.x / (uU * 0.13), p.y / (uU * 0.1) + uTime * 0.9));
    float smoke = body * smoothstep(0.36, 0.72, n);
    lay(c, a, mix(vec3(0.5, 0.52, 0.62), vec3(0.9, 0.5, 0.26), exp(-rise * 7.0)), 0.12 + 0.1 * n, smoke * (1.0 - smoothstep(0.4, 0.8, a)));
  }

  // The ground: only where the fire reaches it, as a pool of light on dark earth.
  float below = p.y - uGround;
  if (below > -0.6) {
    float depth = max(below, 0.0) / max(H * 0.8 - uGround, 1.0);
    float reach = uGlow * exp(-pow((p.x - uFire.x) / (uU * (0.72 + 0.6 * depth)), 2.0)) * (1.0 - 0.9 * depth);
    float blades = 0.45 + 0.55 * noise(vec2(p.x * 1.1, p.y * 0.45 + 7.0));
    float side = sign(p.x - uFire.x);
    float seat = smoothstep(uSeat.x - uU * 0.3, uSeat.x, p.x) * (1.0 - smoothstep(uSeat.z - 1.0, uSeat.z + 1.0, p.x));
    float aski = smoothstep(uLobes[3].x - uLobes[3].z, uLobes[3].x, p.x) * (1.0 - smoothstep(uLobes[4].x + uLobes[4].z, uLobes[4].x + uLobes[4].z + uU * 0.5, p.x));
    float shade = 1.0 - 0.8 * max(side < 0.0 ? seat : 0.0, side > 0.0 ? aski : 0.0);
    vec3 earth = mix(mix(vec3(0.95, 0.5, 0.2), vec3(0.6, 0.36, 0.2), depth), vec3(0.86, 0.84, 0.92), uFrost * 0.7);
    // The line where the ground begins is its brightest; it thins to nothing toward the headline.
    float line = 1.0 - smoothstep(0.0, 1.4, abs(below));
    c = earth;
    a = clamp(reach * shade * (0.2 + 0.4 * blades + 0.3 * line) * (1.0 - smoothstep(0.25, 0.75, depth)), 0.0, 0.8);
    a = max(a, uFrost * 0.1 * blades * (1.0 - smoothstep(0.1, 0.6, depth)) * step(0.0, below));
    glow = 0.0;
    mass = 0.85;
  }

  // The empty seat: a log, its cut end toward the fire.
  {
    float d = capsule(p, vec4(uSeat.x, uSeat.y, uSeat.z, uSeat.y), uSeat.w);
    float log_ = 1.0 - smoothstep(-0.4, 0.4, d);
    if (log_ > 0.0) {
      float round_ = clamp((p.y - uSeat.y) / uSeat.w, -1.0, 1.0);
      float nearFire = smoothstep(uSeat.x - uU * 0.1, uSeat.z, p.x);
      float bark = noise(vec2(p.x * 0.5, p.y * 1.7 + 2.0));
      float lit = min(light * 1.7, 1.0) * (0.25 + 0.75 * nearFire);
      vec3 wood = mix(vec3(0.6, 0.4, 0.27), vec3(0.86, 0.56, 0.3), lit) * (0.8 + 0.3 * bark);
      float cut = 1.0 - smoothstep(-0.4, 0.4, ellipse(p, vec4(uSeat.z, uSeat.y, uSeat.w * 0.5, uSeat.w)));
      float rings = 0.75 + 0.25 * sin(length((p - vec2(uSeat.z, uSeat.y)) / vec2(0.5, 1.0)) * 2.4);
      float rim = 1.0 - smoothstep(0.0, 1.2, -d);
      float l = clamp(0.12 + 0.2 * rim * (0.5 - 0.5 * round_) + lit * (0.45 + 0.3 * bark - 0.25 * round_), 0.0, 1.0);
      wood = mix(wood, vec3(0.9, 0.93, 1.0), uFrost * smoothstep(-0.25, -0.7, round_));
      l = max(l, uFrost * 0.5 * smoothstep(-0.25, -0.7, round_));
      lay(c, a, wood, l, log_);
      lay(c, a, mix(vec3(0.95, 0.72, 0.45), warm, 0.3) * rings, clamp(0.2 + min(light * 1.9, 1.0) * 0.75 * rings, 0.0, 1.0), cut);
      glow *= 1.0 - log_;
      mass = mix(mass, 0.95, log_);
    }
  }

  // Aski, sitting by the fire: gold where the fire reaches it, a dim outline on its far side.
  {
    float d = askiAt(p);
    float body = 1.0 - smoothstep(-0.4, 0.4, d);
    if (body > 0.0) {
      vec2 n = normalize(vec2(askiAt(p + vec2(0.6, 0.0)) - askiAt(p - vec2(0.6, 0.0)), askiAt(p + vec2(0.0, 0.6)) - askiAt(p - vec2(0.0, 0.6))) + 1e-5);
      float inside = clamp(-d / (uU * 0.08), 0.0, 1.0);
      float lit = facing(p, n) * min(uGlow, 1.4);
      lit = mix(lit, lit * 0.8 + 0.06, inside) * (0.45 + 0.55 * smoothstep(uU * 0.5, -uU * 0.1, p.x - uLobes[0].x));
      float rim = 1.0 - smoothstep(0.0, 1.3, -d);
      vec3 gold = mix(uLiving * vec3(0.85, 0.8, 0.95), uLiving * 1.03 + warm * 0.12, smoothstep(0.1, 0.8, lit));
      gold += warm * 0.3 * smoothstep(0.75, 1.0, lit) * (1.0 - inside);
      float l = clamp(0.1 + 0.2 * rim + 0.9 * smoothstep(0.1, 0.8, lit), 0.0, 1.0);
      lay(c, a, gold, l, body);
      glow = glow * (1.0 - body) + body * 0.16 * lit;
      mass = mix(mass, 0.55, body);
    }
    for (int e = 0; e < 2; e++) {
      vec2 at = e == 0 ? uEyes.xy : uEyes.zw;
      vec2 q = abs(p - at);
      float tall = uBlink > 0.5 ? 0.5 : max(uEyeHalf, 0.9);
      float wide = max(uEyeHalf * 0.42, 0.8);
      float eye = (1.0 - smoothstep(wide - 0.3, wide + 0.3, q.x)) * (1.0 - smoothstep(tall - 0.3, tall + 0.3, q.y));
      // Its eyes are openings: the night shows through.
      lay(c, a, vec3(0.1, 0.07, 0.05), 0.0, eye);
      glow *= 1.0 - eye;
    }
  }

  // The stones round the fire, each warm on its side toward it.
  for (int i = 0; i < STONES; i++) {
    float d = ellipse(p, uStones[i]);
    float stone = 1.0 - smoothstep(-0.4, 0.4, d);
    if (stone <= 0.0) continue;
    vec2 n = normalize((p - uStones[i].xy) / uStones[i].zw + 1e-5);
    float lit = facing(p, n) * min(uGlow, 1.4);
    vec3 grey = mix(vec3(0.56, 0.56, 0.64), vec3(1.0, 0.66, 0.36), lit * lit);
    float l = clamp(0.14 + 0.1 * noise(p * 0.8 + float(i) * 7.0) + 0.75 * lit * lit, 0.0, 1.0);
    float snow = uFrost * smoothstep(-0.25, -0.7, n.y);
    lay(c, a, mix(grey, vec3(0.9, 0.93, 1.0), snow), max(l, snow * 0.5), stone);
    glow *= 1.0 - stone;
    mass = mix(mass, 1.0, stone);
  }

  // The fire's logs: charred, their cracks alight.
  for (int i = 0; i < 2; i++) {
    float d = capsule(p, uLogs[i], uLogR);
    float log_ = 1.0 - smoothstep(-0.4, 0.4, d);
    if (log_ <= 0.0) continue;
    float crack = smoothstep(0.5, 0.74, noise(p * 0.9 + vec2(uTime * 0.25, float(i) * 5.0)) + 0.12 * sin(uTime * 2.0 + p.x));
    lay(c, a, mix(vec3(0.6, 0.26, 0.12), heatColour(0.35 + 0.45 * crack), crack), 0.32 + 0.6 * crack, log_);
    glow = mix(glow, 0.7 * crack, log_);
    mass = mix(mass, 0.9, log_);
  }

  // The flame over its logs.
  {
    float y;
    float f = flameAt(p, y);
    float body = smoothstep(0.02, 0.22, f);
    if (body > 0.0) {
      float heat = clamp(f * 1.3 - 0.32 * max(y, 0.0), 0.0, 1.0);
      lay(c, a, heatColour(heat), 0.35 + 0.65 * smoothstep(0.0, 0.6, heat), body);
      glow = max(glow * (1.0 - body), body * (0.45 + 0.55 * heat));
      mass = mix(mass, 0.03, body);
    }
  }

  // Snow in the air, gone where the fire's warmth reaches.
  if (uSnow > 0.0) {
    for (int layer = 0; layer < 2; layer++) {
      float f = float(layer);
      float size = 9.0 + 5.0 * f;
      vec2 g = (p + vec2(sin(uTime * 0.4 + f * 2.0) * 3.0 + uTime * (1.0 + f), -uTime * (4.0 + 2.5 * f))) / size;
      vec2 id = floor(g);
      vec2 at = (id + 0.2 + 0.6 * hash2(id + f * 9.1)) * size;
      vec2 q = g * size - at + vec2(sin(uTime * 1.3 + hash(id) * 9.0) * 1.2, 0.0);
      if (hash(id + 4.4 + f) < 0.4 * uSnow) {
        float flake = (1.0 - smoothstep(0.2, 0.7, length(q))) * (1.0 - smoothstep(0.1, 0.45, light)) * step(p.y, uGround + 1.0);
        lay(c, a, vec3(0.9, 0.93, 1.0), 0.3 + 0.25 * f, flake * (1.0 - smoothstep(0.5, 0.9, a)));
        if (flake > 0.4) mass = 0.05;
      }
    }
  }

  // Sparks, the stars of chats before, a shooting star.
  for (int i = 0; i < MAX_MARKS; i++) {
    if (i >= uMarkCount) break;
    vec4 mk = uMarks[i];
    if (mk.w <= 0.01) continue;
    int tone = int(mk.z + 0.5);
    float dist = length(p - mk.xy - 0.5);
    bool star = tone == ${TONE.star} || tone == ${TONE.warm};
    float size = star ? 1.25 : 0.9;
    float body = 1.0 - smoothstep(size - 0.5, size, dist);
    if (body <= 0.0) continue;
    vec3 mc = tone == ${TONE.hot} ? vec3(1.0, 0.95, 0.75) : tone == ${TONE.flame} ? vec3(1.0, 0.55, 0.16)
      : tone == ${TONE.ember} ? vec3(0.92, 0.25, 0.1) : tone == ${TONE.star} ? vec3(0.82, 0.88, 1.0)
      : tone == ${TONE.warm} ? vec3(1.0, 0.84, 0.56) : uLiving;
    lay(c, a, mc, mk.w, body);
    glow = max(glow, body * mk.w * (star ? 1.0 : 0.85));
    mass = mix(mass, 0.02, body);
  }
  if (uShot.z > 0.0) {
    float age = uTime - uShot.z;
    if (age < 0.9) {
      vec2 dir = normalize(vec2(-1.0, 0.42));
      vec2 head = uShot.xy + dir * uU * 1.5 * age;
      vec2 q = p - head;
      float along = -dot(q, dir), off = abs(q.x * dir.y - q.y * dir.x);
      float tail = uU * 0.34 * min(1.0, age * 5.0);
      float streak = step(0.0, along) * (1.0 - smoothstep(0.0, tail, along)) * (1.0 - smoothstep(0.3, 0.9, off)) * (1.0 - smoothstep(0.5, 0.9, age));
      lay(c, a, vec3(0.92, 0.95, 1.0), streak, step(0.02, streak));
      glow = max(glow, streak);
      if (streak > 0.3) mass = 0.02;
    }
  }

  // Nothing comes near the headline: the scene ends in clear air above it.
  a *= 1.0 - smoothstep(0.74, 0.8, p.y / H);

  // The words sent, over the fire: they catch from white to gold.
  if (uLineAt.z > 0.0) {
    int index;
    float lit = lineAt(p, uLineAt.xy, uLine, uLineCount, index) * uLineAt.z;
    lay(c, a, heatColour(uLineAt.w), 1.0, lit);
    glow = max(glow, lit * 0.9);
    if (lit > 0.5) mass = 0.02;
  }

  colour = vec4(c, a);
  matter = vec4(glow, mass, 0.5, 0.0);
}
`;

/** The fireside's own stage: the grid less its foot, so the ground ends in clear air above the headline. */
const stageOf = (grid: Grid) => ({
  cols: grid.cols,
  rows: Math.round(grid.rows * 0.86),
  aspect: 1,
});

const unit = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;

export class GrainFireside implements Painter {
  readonly glsl = FIRE;
  #events: FireEvents = NO_EVENTS;
  #living: Rgb;
  readonly #seed: number;
  #past: number;
  #conditions: Conditions;
  #flare = -Infinity;
  #shot: readonly [number, number, number] = [0, 0, 0];
  #line: { readonly words: string; readonly at: number } = { words: "", at: -Infinity };
  #last: { grid: Grid; lobes: readonly (readonly [number, number, number])[] } | null = null;

  constructor(living: Rgb, seed: number, past: number, conditions: Conditions) {
    this.#living = living;
    this.#seed = seed;
    this.#past = past;
    this.#conditions = conditions;
  }

  paints(colours: { readonly living: Rgb }): void {
    this.#living = colours.living;
  }

  weathers(conditions: Conditions): void {
    this.#conditions = conditions;
  }

  remembers(past: number): void {
    this.#past = past;
  }

  writes(t: number, on: boolean): void {
    this.#events = writes(this.#events, t, on);
  }

  types(t: number): void {
    this.#events = types(this.#events, t);
  }

  /** The fire's foot, as shares of the stage: where its heat spreads from. */
  hearth(grid: Grid): readonly [number, number] {
    const F = firesideOf(stageOf(grid));
    return [F.fire[0] / grid.cols, (F.fire[1] - F.flame * 0.25) / grid.rows];
  }

  /** A tap at a spot, as shares of the stage: on Aski, in the sky (a star shoots), or a poke at the fire. */
  touches(t: number, spot: readonly [number, number]): void {
    const last = this.#last;
    if (!last) return;
    const x = spot[0] * last.grid.cols,
      y = spot[1] * last.grid.rows;
    const onAski = last.lobes.some(([lx, ly, r]) => Math.hypot(x - lx, y - ly) < r * 1.15);
    if (!onAski && isSky(firesideOf(stageOf(last.grid)), x, y)) this.#shot = [x, y, t];
    else this.#events = pokes(this.#events, t, onAski);
  }

  /** The fire flares, as when it is fed. */
  flares(t: number): void {
    this.#flare = t;
  }

  /** The words sent rise into a line over the fire and catch; the fire flares with them. */
  sends(t: number, words: string): void {
    this.#line = { words, at: t };
    this.#flare = t + 0.1;
  }

  readonly uniforms: Painter["uniforms"] = (gl, program, t, grid) => {
    const at = (name: string) => gl.getUniformLocation(program, name);
    const f = fireFrame(t, stageOf(grid), this.#events, {
      seed: this.#seed,
      past: this.#past,
    });
    const F = f.fireside;
    this.#last = { grid, lobes: f.aski.lobes };
    const world = this.#conditions;
    const since = t - this.#flare;
    const flare = since > 0 ? 0.75 * Math.exp(-since / 0.5) * Math.min(1, since / 0.08) : 0;
    gl.uniform3fv(at("uLiving"), unit(this.#living));
    gl.uniform1f(at("uSeed"), (this.#seed % 997) / 97);
    gl.uniform1f(at("uU"), F.u);
    gl.uniform1f(at("uGround"), F.ground);
    gl.uniform2f(at("uFire"), F.fire[0], F.fire[1]);
    gl.uniform1f(at("uFlame"), F.flame);
    gl.uniform1f(at("uLevel"), f.level + flare);
    gl.uniform1f(at("uGlow"), f.glow * (1 + flare));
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
        marks.flatMap((m) => [m.x, m.y, m.tone, m.ink]),
      );
    gl.uniform3f(at("uMoon"), F.W * 0.17, F.H * 0.22, F.u * 0.075);
    gl.uniform1f(at("uMoonLit"), world.moonLit);
    gl.uniform1f(at("uWaxing"), world.waxing ? 1 : 0);
    gl.uniform1f(at("uFrost"), world.frost);
    gl.uniform1f(at("uSnow"), world.snow);
    gl.uniform3f(at("uShot"), this.#shot[0], this.#shot[1], this.#shot[2]);
    const codes = [...this.#line.words].slice(0, LINE_MOST).map((ch) => ch.charCodeAt(0));
    gl.uniform1iv(
      at("uLine"),
      Int32Array.from({ length: LINE_MOST }, (_, k) => codes[k] ?? 32),
    );
    gl.uniform1i(at("uLineCount"), codes.length);
    const age = t - this.#line.at;
    gl.uniform4f(
      at("uLineAt"),
      Math.round(F.fire[0] - codes.length * 3),
      Math.round(F.fire[1] - F.flame * 1.35 - 8 * Math.min(1, Math.max(0, age / 0.3))),
      codes.length > 0 ? Math.min(1, Math.max(0, age / 0.12)) : 0,
      // White as they arrive, then catching toward gold.
      1 - 0.45 * Math.min(1, Math.max(0, (age - 0.15) / 0.5)),
    );
  };
}
