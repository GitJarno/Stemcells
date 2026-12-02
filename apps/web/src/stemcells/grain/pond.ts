// The koi pond in grains: the pond's own life is still `ascii/pond/motion.ts`, and the koi swim
// (`swim.ts`); this says how each grain looks. Seen from above, and mostly dark: a grain's size is its light, so the water is faint
// strokes and a web of light, and what lives in it (koi, pads, a lotus, rings) is what shines.

import {
  dropsPebble,
  MAX_MARKS,
  MAX_RINGS,
  NO_EVENTS,
  type Pond,
  type PondEvents,
  pondFrame,
  RING_SPEED,
  SPINE,
  TONE,
  writes,
} from "../ascii/pond/motion.ts";
import { LINE_MOST } from "./glsl.ts";
import type { Grid, Painter } from "./motor.ts";
import { eyesOf, finsOf, spineOf, startles, type Swimmer, swimmerAt, swims } from "./swim.ts";
import type { Conditions } from "./world.ts";

type Rgb = readonly [number, number, number];

/** The koi in the pond: Aski, and two that live there, deeper down. */
const KOI = 3;

const POND = /* glsl */ `
#define MAX_RINGS ${MAX_RINGS}
#define MAX_MARKS ${MAX_MARKS}
#define SPINE ${SPINE}
#define KOI ${KOI}
#define RING_SPEED ${RING_SPEED.toFixed(3)}

uniform vec3 uLiving;
/** 1 on a light page, where colours deepen to hold. */
uniform float uLight;
uniform float uSeed;
uniform vec4 uPond;
uniform float uScale;
uniform vec4 uRings[MAX_RINGS];
uniform int uRingCount;
uniform vec4 uPads[4];
uniform int uPadCount;
uniform int uLotus;
uniform float uNight;
uniform vec2 uMoon;
uniform float uMoonLit;
uniform vec2 uMarkings;
uniform float uFrost;
uniform float uLeaves;
uniform float uBlossom;
uniform float uSnow;

uniform vec2 uSpines[KOI * SPINE];
uniform vec4 uFins[KOI * 4];
/** A koi's half-width, how deep it swims, and which it is. */
uniform vec3 uKoi[KOI];
uniform vec4 uEyes;
uniform float uBlink;

uniform vec4 uMarks[MAX_MARKS];
uniform int uMarkCount;

uniform int uLine[${LINE_MOST}];
uniform int uLineCount;
uniform vec3 uLineAt;

vec3 waterColour() { return mix(mix(vec3(0.56, 0.78, 0.9), vec3(0.2, 0.42, 0.56), uLight), mix(vec3(0.55, 0.62, 0.95), vec3(0.3, 0.34, 0.62), uLight), uNight); }
vec3 goldColour() { return mix(uLiving, uLiving * vec3(0.95, 0.72, 0.42), uLight); }

/** The surface's height at p and its slope, from every ring on it. */
vec3 waves(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < MAX_RINGS; i++) {
    if (i >= uRingCount) break;
    vec4 r = uRings[i];
    float age = uTime - r.z;
    if (age < 0.0) continue;
    vec2 d = p - r.xy;
    float dist = length(d) + 1e-4;
    float u = (dist - age * RING_SPEED * uScale) / uScale;
    float env = exp(-u * u / 2.4);
    if (env < 0.003) continue;
    float a = r.w * exp(-age / 1.1) / (1.0 + 0.07 * dist / uScale);
    float k = 2.2;
    float dh = a * env * (-k * sin(u * k) - u / 1.2 * cos(u * k)) / uScale;
    sum += vec3(a * cos(u * k) * env, dh * d / dist);
  }
  return sum;
}

/**
 * How much of a ripple's line is at p: each ring a thin lead line and a fainter one behind it,
 * fading as it spreads.
 */
float crestAt(vec2 p) {
  float best = 0.0;
  for (int i = 0; i < MAX_RINGS; i++) {
    if (i >= uRingCount) break;
    vec4 r = uRings[i];
    float age = uTime - r.z;
    if (age < 0.0) continue;
    float dist = length(p - r.xy);
    float radius = age * RING_SPEED * uScale;
    float a = r.w * exp(-age / 1.15) / (1.0 + 0.05 * dist / uScale);
    if (a < 0.1 || dist > radius + 1.5) continue;
    float lead = 1.0 - smoothstep(0.35, 0.9, abs(dist - radius));
    float behind = radius > 2.4 * uScale ? (1.0 - smoothstep(0.3, 0.8, abs(dist - radius + 2.4 * uScale))) * 0.45 : 0.0;
    best = max(best, max(lead, behind) * min(a, 1.0));
  }
  return best;
}

/** Light on the floor: a slow web, bent by the surface above it. */
float caustic(vec2 q, float t) {
  vec2 a = q;
  for (int n = 0; n < 3; n++) {
    float f = float(n);
    a += vec2(sin(a.y * 1.21 + t * 0.53 + f * 1.3), cos(a.x * 1.07 - t * 0.47 + f * 2.1)) * 0.62;
  }
  float l = abs(sin(a.x * 1.4)) * abs(sin(a.y * 1.4));
  return pow(1.0 - l, 7.0);
}

struct Fish { float r; float along; float side; float edge; };

Fish fishAt(vec2 p, int which, float halfW) {
  float best = 1e9, along = 0.0, side = 1.0;
  int o = which * SPINE;
  for (int k = 0; k < SPINE - 1; k++) {
    vec2 a = uSpines[o + k], b = uSpines[o + k + 1], ab = b - a;
    float l2 = max(dot(ab, ab), 1e-6);
    float u = clamp(dot(p - a, ab) / l2, 0.0, 1.0);
    vec2 q = a + u * ab;
    float d = length(p - q);
    if (d < best) {
      best = d;
      along = (float(k) + u) / float(SPINE - 1);
      side = (p.x - q.x) * ab.y - (p.y - q.y) * ab.x < 0.0 ? -1.0 : 1.0;
    }
  }
  float s = along;
  float w = halfW * (s < 0.12 ? sqrt(s / 0.12) * 0.78 + 0.16
    : s < 0.36 ? mix(0.94, 1.0, (s - 0.12) / 0.24)
    : s < 0.88 ? mix(1.0, 0.16, pow((s - 0.36) / 0.52, 1.1))
    : 0.16 * max(0.0, 1.0 - (s - 0.88) / 0.12));
  return Fish(best / max(w, 1e-3), s, side, best - w);
}

/** A fin or a tail's lobe: a blade from a stroke's root, widest two thirds along, to a point. */
float blade(vec2 p, vec4 l, float width) {
  vec2 ab = l.zw - l.xy;
  float u = clamp(dot(p - l.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  float w = width * (0.25 + 0.75 * sin(min(u * 1.5, 1.0) * PI * 0.5)) * (1.0 - smoothstep(0.75, 1.0, u) * 0.8);
  return 1.0 - smoothstep(w - 0.35, w + 0.35, length(p - l.xy - u * ab));
}

float finsAt(int which, vec2 p, float halfW) {
  int o = which * 4;
  float fins = max(blade(p, uFins[o], halfW * 0.42), blade(p, uFins[o + 1], halfW * 0.42));
  float tail = max(blade(p, uFins[o + 2], halfW * 0.62), blade(p, uFins[o + 3], halfW * 0.62));
  return max(fins, tail);
}

/** A pad at p: how much of its leaf covers it, where across it (x: out from the middle, y: round it). */
float padAt(vec2 p, vec4 pad, out vec2 where) {
  vec2 d = p - pad.xy;
  float r = length(d), R = pad.z * 1.3;
  float a = atan(d.y, d.x) - pad.w;
  a = atan(sin(a), cos(a));
  where = vec2(r / R, a);
  float notch = r * sin(abs(a) - 0.26);
  float edge = max(r - R, r > R * 0.12 ? -notch : -1e3);
  return 1.0 - smoothstep(-0.35, 0.35, edge);
}

/** Lays a thing over what is there: its colour, and how much light it has (the grain's size). */
void lay(inout vec3 c, inout float a, vec3 top, float light, float cover) {
  c = mix(c, top, cover);
  a = mix(a, light, cover);
}

// A grain's size is its light. The water is nearly dark: faint strokes drifting in lanes, a web of
// light under them. What lives in it is what shines.
void paint(vec2 p, out vec4 colour, out vec4 matter) {
  colour = vec4(0.0);
  matter = vec4(0.0, 0.5, 0.5, 0.0);
  vec2 cellId = floor(p);
  float seed = hash(cellId);
  vec2 o = (p - uPond.xy) / uPond.zw;
  float ang = atan(o.y, o.x);
  float shore = length(o) + 0.045 * sin(3.0 * ang + 0.7) + 0.03 * sin(7.0 * ang + 2.0);
  float m = 1.0 - smoothstep(0.6, 1.0, shore);
  vec3 water = waterColour();
  vec3 c = water;
  float a = 0.0, glow = 0.0, mass = 0.5;

  if (m > 0.0) {
    vec3 wv = waves(p);
    vec2 slope = wv.yz;
    float web = caustic(p / uScale * 0.11 + slope * 0.6, uTime * 0.4) * (1.0 - 0.6 * uNight);

    // The surface: short strokes drifting in lanes, each row its own pace and way, a little
    // brighter where the floor's light shows through; between them a few points of light.
    float lane = hash(vec2(cellId.y, 3.7));
    float drift = uTime * (0.22 + 0.3 * lane) * (lane < 0.5 ? 1.0 : -0.7) * uScale;
    float n = noise(vec2((p.x + slope.x * 2.5 * uScale + drift) / (2.4 * uScale), cellId.y * 1.7 + lane * 9.0));
    float th = 0.69 - 0.14 * web;
    a = smoothstep(th, th + 0.2, n) * (0.09 + 0.14 * web + 0.12 * (n - th));
    if (seed < 0.02) a = max(a, 0.07 + 0.3 * web * (0.6 + 0.4 * sin(uTime * 1.3 + seed * 80.0)));
    c = mix(water, mix(vec3(0.42, 0.92, 0.82), vec3(0.2, 0.5, 0.5), uLight), 0.4 * web);

    // By night the moon lies on the water as a disc the ripples break into strokes.
    if (uNight > 0.02) {
      vec2 q = (p + slope * 3.0 * uScale - uMoon) / (uScale * vec2(4.4, 3.4));
      float disc = 1.0 - length(q);
      float broken = sin(p.y * 1.5 + uTime * 0.8 + sin(p.x * 0.5 + uTime * 0.6)) * 0.5 + 0.5;
      float lit = step(0.0, disc) * step(0.4 - disc * 0.55, broken) * uNight * (0.35 + 0.65 * uMoonLit);
      lay(c, a, mix(vec3(1.0, 0.96, 0.82), vec3(0.6, 0.52, 0.3), uLight), 0.3 + 0.7 * clamp(disc * 1.6, 0.0, 1.0), lit);
      glow = max(glow, lit * 0.5 * clamp(disc * 1.6, 0.0, 1.0));
    }

    // The koi, deepest first. A koi that sinks dims: its grains grow small.
    for (int which = KOI - 1; which >= 0; which--) {
      float halfW = uKoi[which].x, sunkBy = uKoi[which].y;
      int kind = int(uKoi[which].z + 0.5);
      if (halfW <= 0.0 || sunkBy >= 0.98) continue;
      vec2 bent = p + slope * (0.4 + 2.6 * sunkBy) * uScale;
      Fish f = fishAt(bent, which, halfW);
      float body = 1.0 - smoothstep(-0.3, 0.3, f.edge);
      float fins = finsAt(which, bent, halfW);
      if (body <= 0.0 && fins <= 0.0) continue;
      vec3 skin = kind == 0 ? goldColour() : kind == 1 ? mix(vec3(0.97, 0.95, 0.9), vec3(0.62, 0.6, 0.58), uLight) : mix(vec3(0.5, 0.56, 0.74), vec3(0.2, 0.22, 0.32), uLight);
      vec3 mark = kind == 2 ? vec3(0.98, 0.62, 0.14) : mix(vec3(0.98, 0.36, 0.2), vec3(0.85, 0.2, 0.1), uLight);
      float acrossIt = clamp(f.r, 0.0, 1.0);
      float dome = sqrt(max(1.0 - acrossIt * acrossIt, 0.0));
      vec2 patchAt = vec2(f.along * 5.0, f.side * f.r * 1.2) + uMarkings + float(which) * 7.3;
      float marked = smoothstep(0.52, 0.6, noise(patchAt));
      vec3 b = mix(skin, mark, marked) * (0.72 + 0.4 * dome);
      float sunk = smoothstep(0.15, 0.85, sunkBy);
      float seen = 1.0 - 0.82 * sunk;
      b = mix(b, water, sunk * 0.55);
      // Its back is its brightest: the light falls off to its sides, as a round thing's does.
      float light = (0.5 + 0.5 * dome) * seen;
      vec3 fin = mix(mix(skin, mark, 0.2), vec3(1.0, 0.97, 0.9), 0.3);
      lay(c, a, mix(fin, water, sunk * 0.55), 0.5 * seen, fins * (1.0 - body));
      lay(c, a, b, light, body);
      glow = mix(glow, kind == 0 ? 0.22 * dome * seen : 0.0, body);
      mass = mix(mass, 0.3, body);
    }
    if (uKoi[0].y <= 0.42) {
      float eye = min(length(p - uEyes.xy), length(p - uEyes.zw));
      float lid = uBlink > 0.5 ? 0.3 : 1.0;
      float cover = 1.0 - smoothstep(0.45 * lid, 0.85 * lid, eye);
      lay(c, a, mix(goldColour() * 0.2, vec3(0.1, 0.07, 0.05), uLight), 0.85, cover * (1.0 - uKoi[0].y));
      glow *= 1.0 - cover;
    }

    // Ripples: thin bright rings.
    float crest = crestAt(p);
    lay(c, a, mix(water, mix(vec3(1.0), vec3(0.1, 0.25, 0.36), uLight), 0.45), 0.25 + 0.7 * crest, smoothstep(0.08, 0.5, crest) * (1.0 - smoothstep(0.5, 0.9, a)));
    glow = max(glow, 0.3 * crest * (1.0 - smoothstep(0.5, 0.9, a)));

    // Ice in from the shore in winter: a pale rim, cracked.
    if (uFrost > 0.0) {
      float reach = 0.9 - (0.14 + 0.14 * fbm(p / uScale * 0.22 + 4.0)) * uFrost;
      float ice = smoothstep(reach - 0.02, reach + 0.02, shore) * (0.55 + 0.45 * smoothstep(0.03, 0.1, stones(p / uScale * 0.45 + 7.0).y));
      lay(c, a, mix(vec3(0.8, 0.9, 1.0), vec3(0.45, 0.6, 0.75), uLight), 0.16 + 0.14 * fbm(p * 0.3), ice * uFrost * (1.0 - smoothstep(0.4, 0.8, a)));
    }

    // What fell on the water: leaves in autumn, petals in spring, few, each drifting and turning.
    float fallen = max(uLeaves, uBlossom);
    if (fallen > 0.0) {
      vec2 g = (p + vec2(uTime * 0.5, uTime * 0.22) * uScale * 0.3) / (uScale * 6.0);
      vec2 id = floor(g);
      if (hash(id + 2.2) < 0.26 * fallen) {
        vec2 q2 = (fract(g) - 0.25 - 0.5 * hash2(id)) * 6.0;
        float turn = hash(id + 8.0) * TAU + uTime * 0.12;
        q2 = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q2;
        float leaf = 1.0 - smoothstep(0.75, 1.1, length(q2 * vec2(1.0, 1.9)));
        float own = hash(id + 5.5);
        vec3 lc = own < 0.4 ? vec3(0.96, 0.5, 0.14) : own < 0.75 ? vec3(0.86, 0.26, 0.14) : vec3(0.98, 0.78, 0.24);
        lay(c, a, mix(lc, vec3(1.0, 0.74, 0.84), uBlossom), 0.8, leaf);
        mass = mix(mass, 0.1, leaf);
      }
    }

    // The pads float over all of it: a leaf of veins with a firm rim, a lotus on the largest.
    for (int i = 0; i < 4; i++) {
      if (i >= uPadCount) break;
      vec4 pad = uPads[i];
      pad.xy += slope * 0.4 * uScale;
      vec2 where;
      float leaf = padAt(p, pad, where);
      if (leaf > 0.0) {
        vec3 green = mix(mix(vec3(0.36, 0.72, 0.42), vec3(0.56, 0.8, 0.44), hash(vec2(float(i), uSeed))), vec3(0.16, 0.44, 0.26), uLight);
        float vein = pow(abs(cos(where.y * 4.5)), 10.0) * smoothstep(0.15, 0.5, where.x);
        float rim = smoothstep(0.72, 0.95, where.x);
        float light = 0.3 + 0.3 * vein + 0.5 * rim;
        green = mix(green, vec3(0.86, 0.94, 1.0), 0.6 * uFrost * smoothstep(0.4, 0.6, fbm(p * 0.5 + float(i))));
        lay(c, a, green * (0.85 + 0.25 * rim), light, leaf);
        glow *= 1.0 - leaf;
        mass = mix(mass, 0.22, leaf);
      }
      if (i < uLotus) {
        vec2 fd = p - pad.xy - vec2(-pad.z * 0.3, -pad.z * 0.15);
        float fr = length(fd), fa = atan(fd.y, fd.x);
        float R = pad.z * 0.5 + 1.5;
        float outer = 1.0 - smoothstep(-0.3, 0.3, fr - R * (0.62 + 0.38 * abs(cos(fa * 2.5 + 0.4))));
        float heart = 1.0 - smoothstep(-0.25, 0.25, fr - R * 0.24);
        vec3 petal = mix(mix(vec3(1.0, 0.6, 0.76), vec3(0.9, 0.34, 0.52), uLight), vec3(1.0, 0.9, 0.94), smoothstep(0.35, 1.0, fr / R) * (1.0 - uLight));
        lay(c, a, petal, 0.95, outer);
        lay(c, a, mix(vec3(1.0, 0.86, 0.4), vec3(0.93, 0.6, 0.1), uLight), 1.0, heart);
        glow = max(glow * (1.0 - outer), max(outer * 0.3, heart * 0.6));
        mass = mix(mass, 0.12, outer);
      }
    }

    // What the motion places by hand: fireflies, petals, a frog.
    for (int i = 0; i < MAX_MARKS; i++) {
      if (i >= uMarkCount) break;
      vec4 mk = uMarks[i];
      int tone = int(mk.z + 0.5);
      float dist = length(p - mk.xy - 0.5);
      if (tone == ${TONE.glow}) {
        float pool = exp(-dist * dist / (uScale * uScale * 5.0)) * mk.w;
        a = max(a, pool * 0.25);
        c = mix(c, vec3(0.8, 0.95, 0.4), pool * 0.6);
        float body = 1.0 - smoothstep(0.5, 0.95, dist);
        lay(c, a, vec3(0.95, 1.0, 0.5), mk.w, body);
        glow = max(glow, body * mk.w);
      } else if (tone == ${TONE.blossom}) {
        lay(c, a, vec3(1.0, 0.7, 0.82), 0.8 * mk.w, 1.0 - smoothstep(0.6, 1.1, dist));
      } else if (tone == ${TONE.leaf}) {
        lay(c, a, mix(vec3(0.45, 0.8, 0.4), vec3(0.2, 0.5, 0.25), uLight), 0.9 * mk.w, 1.0 - smoothstep(0.7, 1.3, dist));
      } else if (tone == ${TONE.pale}) {
        lay(c, a, vec3(0.97, 0.98, 0.86), mk.w, 1.0 - smoothstep(0.3, 0.7, dist));
      }
    }
    // Figures hold a little past where the water has faded.
    a *= mix(m, max(m, 0.35), smoothstep(0.3, 0.6, a));
    // And nothing comes near the headline: the scene ends in clear air above it.
    a *= 1.0 - smoothstep(0.7, 0.8, p.y / float(uGrid.y));
  }

  // Snow in the air: a few flakes, each on a slow fall of its own.
  if (uSnow > 0.0) {
    for (int layer = 0; layer < 2; layer++) {
      float f = float(layer);
      float size = 9.0 + 5.0 * f;
      vec2 g = (p + vec2(sin(uTime * 0.4 + f * 2.0) * 3.0 + uTime * (1.0 + f), -uTime * (4.0 + 2.5 * f))) / size;
      vec2 id = floor(g);
      vec2 at = (id + 0.2 + 0.6 * hash2(id + f * 9.1)) * size;
      vec2 fq = g * size - at + vec2(sin(uTime * 1.3 + hash(id) * 9.0) * 1.2, 0.0);
      if (hash(id + 4.4 + f) < 0.4 * uSnow) {
        float flake = (1.0 - smoothstep(0.2, 0.7, length(fq))) * (1.0 - smoothstep(0.66, 0.8, p.y / float(uGrid.y)));
        lay(c, a, mix(vec3(0.92, 0.95, 1.0), vec3(0.55, 0.62, 0.75), uLight), 0.3 + 0.25 * f, flake);
        if (flake > 0.4) mass = 0.05;
      }
    }
  }

  // The words sent, as grains of light on the water.
  if (uLineAt.z > 0.0) {
    int index;
    float lit = lineAt(p, uLineAt.xy, uLine, uLineCount, index) * uLineAt.z;
    lay(c, a, mix(vec3(1.0, 0.96, 0.82), goldColour(), uLight), 1.0, lit);
    glow = max(glow, lit * 0.85);
    if (lit > 0.5) mass = 0.02;
  }

  colour = vec4(c, a);
  matter = vec4(glow, mass, 0.5, 0.0);
}
`;

const unit = (c: Rgb) => [c[0] / 255, c[1] / 255, c[2] / 255] as const;

/** The wild koi: how big beside Aski, where their own water is (shares of the pond), how much deeper. */
const WILD = [
  { size: 0.78, off: [-0.24, -0.12], deeper: 0.35, kind: 1 },
  { size: 0.64, off: [0.26, 0.1], deeper: 0.5, kind: 2 },
] as const;

/** How long a pebble holds Aski (the swim there and a look), and how long a ring lives. */
const LOOK = 6.5;
const RING_LIFE = 3.2;
/** Where words in the field call it, as shares of the stage. */
const HOME = [0.5, 0.58] as const;
/** A turn round a spot it was called to, in seconds. */
const ORBIT = 5;
const STEP = 1 / 120;

type Ring = readonly [number, number, number, number];

export class GrainPond implements Painter {
  readonly glsl = POND;
  /** What the motion hears: words in the field and pebbles, which keep Aski up and ring the water. */
  #events: PondEvents = NO_EVENTS;
  #living: Rgb;
  #light: boolean;
  readonly #seed: number;
  #conditions: Conditions;
  #line: { readonly words: string; readonly at: number; readonly spot: readonly [number, number] } =
    { words: "", at: -Infinity, spot: [0.5, 0.5] };
  #writing = false;
  #pebble: { readonly spot: readonly [number, number]; readonly at: number } | null = null;
  /** The koi as they swim: Aski, then the wild ones. Made on a first frame, and again for a new grid. */
  #koi: { readonly grid: Grid; readonly swimmers: Swimmer[]; at: number; startled: number } | null =
    null;
  /** The rings the koi make themselves: a wake behind Aski, a bubble at its mouth for each key. */
  #made: Ring[] = [];
  #bubbles: number[] = [];

  constructor(
    colours: { readonly living: Rgb; readonly light: boolean },
    seed: number,
    conditions: Conditions,
  ) {
    this.#living = colours.living;
    this.#light = colours.light;
    this.#seed = seed;
    this.#conditions = conditions;
  }

  paints(colours: { readonly living: Rgb; readonly light: boolean }): void {
    this.#living = colours.living;
    this.#light = colours.light;
  }

  weathers(conditions: Conditions): void {
    this.#conditions = conditions;
  }

  writes(t: number, on: boolean): void {
    this.#writing = on;
    this.#events = writes(this.#events, t, on);
  }

  /** A key at t: a bubble at Aski's mouth, at most one a beat. */
  types(t: number): void {
    if (t - (this.#bubbles.at(-1) ?? -Infinity) >= 0.14) this.#bubbles.push(t);
  }

  /** A tap at a spot, as shares of the stage: a pebble falls there, and Aski swims over to look. */
  touches(t: number, spot: readonly [number, number]): void {
    this.#events = dropsPebble(this.#events, t, spot);
    this.#pebble = { spot: this.#events.pebble?.spot ?? spot, at: t };
  }

  /** The words sent land on the water as a line of light, where shares of the stage say. */
  sends(t: number, words: string, spot: readonly [number, number]): void {
    this.#line = { words, at: t, spot };
    this.touches(t + 0.1, spot);
  }

  /**
   * Swims every koi up to t. Aski follows its wander until it is called (a pebble, words in the
   * field), then swims to a turn round that spot; the wild koi keep to their own wanders, and
   * dart from a pebble that falls near them.
   */
  #swim(t: number, grid: Grid, wanders: readonly (readonly [number, number][])[], P: Pond) {
    const lens = [P.len, ...WILD.map((w) => P.len * w.size)];
    if (
      this.#koi === null ||
      this.#koi.grid.cols !== grid.cols ||
      this.#koi.grid.rows !== grid.rows
    )
      this.#koi = {
        grid,
        swimmers: wanders.map((spine, k) => {
          const [head, neck] = [spine[0]!, spine[1]!];
          return swimmerAt(
            head[0],
            head[1],
            Math.atan2(head[1] - neck[1], head[0] - neck[0]),
            lens[k]!,
          );
        }),
        at: t,
        startled: -Infinity,
      };
    const koi = this.#koi;
    const pebble = this.#pebble;
    const looking = pebble !== null && t >= pebble.at && t - pebble.at < LOOK;
    const turn = (t / ORBIT) * Math.PI * 2;
    const round = (spot: readonly [number, number]): [number, number] => [
      spot[0] * grid.cols + P.orbit * 1.35 * Math.cos(turn),
      spot[1] * grid.rows + P.orbit * 0.75 * Math.sin(turn),
    ];
    const targets = wanders.map((spine, k): [readonly [number, number], number] => {
      if (k > 0) return [spine[0]!, 0];
      if (looking) {
        // It darts while the spot is far, and eases to a turn round it once it is there.
        const aski = koi.swimmers[0]!;
        const to = round(pebble.spot);
        return [to, Math.hypot(to[0] - aski.x, to[1] - aski.y) > P.len * 1.2 ? 1 : 0.35];
      }
      if (this.#writing) return [round(HOME), 0.3];
      return [spine[0]!, 0];
    });
    if (looking && koi.startled !== pebble.at) {
      koi.startled = pebble.at;
      const at = [pebble.spot[0] * grid.cols, pebble.spot[1] * grid.rows] as const;
      koi.swimmers.forEach((s, k) => {
        if (k > 0 && Math.hypot(s.x - at[0], s.y - at[1]) < P.len * 1.3) startles(s, at, lens[k]!);
      });
    }
    // A long gap (the scene was held) is not swum through: the koi pick up where they were.
    const span = Math.min(Math.max(t - koi.at, 0), 0.1);
    for (let left = span; left > 1e-6; left -= STEP)
      koi.swimmers.forEach((s, k) =>
        swims(s, targets[k]![0], targets[k]![1], lens[k]!, Math.min(STEP, left)),
      );
    koi.at = t;
    return koi.swimmers.map((s, k) => ({
      swimmer: s,
      len: lens[k]!,
      half: P.half * (k === 0 ? 1 : WILD[k - 1]!.size),
    }));
  }

  readonly uniforms: Painter["uniforms"] = (gl, program, t, grid) => {
    const at = (name: string) => gl.getUniformLocation(program, name);
    const world = this.#conditions;
    const stage = { ...grid, aspect: 1 };
    const f = pondFrame(t, stage, this.#events, { seed: this.#seed, hour: world.hour });
    const P = f.pond;
    gl.uniform3fv(at("uLiving"), unit(this.#living));
    gl.uniform1f(at("uLight"), this.#light ? 1 : 0);
    gl.uniform1f(at("uSeed"), (this.#seed % 997) / 97);
    gl.uniform4f(at("uPond"), P.cx, P.cy, P.rx, P.ry);
    gl.uniform1f(at("uScale"), P.scale);
    gl.uniform1f(at("uNight"), f.night);
    gl.uniform2f(at("uMoon"), P.moon[0], P.moon[1]);
    gl.uniform1f(at("uMoonLit"), world.moonLit);
    gl.uniform2f(at("uMarkings"), P.markings[0], P.markings[1]);
    gl.uniform1f(at("uFrost"), world.frost);
    gl.uniform1f(at("uLeaves"), world.leaves);
    gl.uniform1f(at("uBlossom"), world.blossom);
    gl.uniform1f(at("uSnow"), world.snow);
    gl.uniform1i(at("uPadCount"), P.pads.length);
    gl.uniform1i(at("uLotus"), world.frost > 0.5 ? 0 : P.lotus);
    if (P.pads.length > 0) gl.uniform4fv(at("uPads"), P.pads.flat());

    // Where each koi would wander left to itself: Aski's own swim uncalled, and for each wild koi
    // the same swim from a seed, a time and a water of its own.
    const free = pondFrame(t, stage, NO_EVENTS, { seed: this.#seed, hour: world.hour }).aski;
    const wild = WILD.map((w, k) => {
      const other = pondFrame(t + 37 * (k + 1), stage, NO_EVENTS, {
        seed: this.#seed + 977 * (k + 1),
        hour: world.hour,
      }).aski;
      const mid = other.spine[Math.floor(SPINE / 2)]!;
      return {
        depth: Math.min(0.92, other.depth * 0.5 + w.deeper),
        spine: other.spine.map(([x, y]): [number, number] => [
          mid[0] + (x - mid[0]) * w.size + w.off[0] * grid.cols,
          mid[1] + (y - mid[1]) * w.size + w.off[1] * grid.rows,
        ]),
      };
    });
    const swum = this.#swim(t, grid, [free.spine, ...wild.map((w) => w.spine)], P);
    const spines: number[] = [],
      fins: number[] = [],
      koi: number[] = [];
    let eyes: [number, number][] = [];
    swum.forEach(({ swimmer, len, half }, k) => {
      const spine = spineOf(swimmer, len, half, SPINE);
      spines.push(...spine.flat());
      fins.push(...finsOf(spine, swimmer, len, half).flat());
      koi.push(half, k === 0 ? f.aski.depth : wild[k - 1]!.depth, k === 0 ? 0 : WILD[k - 1]!.kind);
      if (k === 0) eyes = eyesOf(spine, len, half);
    });
    gl.uniform2fv(at("uSpines"), spines);
    gl.uniform4fv(at("uFins"), fins);
    gl.uniform3fv(at("uKoi"), koi);
    gl.uniform4f(at("uEyes"), ...eyes[0]!, ...eyes[1]!);
    gl.uniform1f(at("uBlink"), f.aski.blink ? 1 : 0);

    // The rings: the motion's (pebbles, drops, a frog), less the wake it lays where its own koi
    // would be (a wake is 0.15 strong there, a kiss 0.7), and the ones Aski makes where it is.
    const aski = swum[0]!.swimmer;
    const beat = Math.floor(t / 0.3);
    if (f.aski.depth < 0.3 && beat !== Math.floor((this.#made.at(-1)?.[2] ?? -1) / 0.3))
      this.#made.push([aski.x, aski.y, t, 0.08 + 0.24 * Math.min(1, aski.speed / (P.len * 2))]);
    for (const key of this.#bubbles) this.#made.push([aski.x, aski.y, key, 0.32]);
    this.#bubbles = [];
    this.#made = this.#made.filter((r) => t - r[2] <= RING_LIFE);
    const rings = [...f.rings.filter((r) => r[3] !== 0.15 && r[3] !== 0.7), ...this.#made].slice(
      0,
      MAX_RINGS,
    );
    gl.uniform1i(at("uRingCount"), rings.length);
    if (rings.length > 0) gl.uniform4fv(at("uRings"), rings.flat());

    const marks = f.marks.filter((m) => m.ink > 0.01).slice(0, MAX_MARKS);
    gl.uniform1i(at("uMarkCount"), marks.length);
    if (marks.length > 0)
      gl.uniform4fv(
        at("uMarks"),
        marks.flatMap((m) => [m.x, m.y, m.tone, m.ink]),
      );
    const codes = [...this.#line.words].slice(0, LINE_MOST).map((ch) => ch.charCodeAt(0));
    gl.uniform1iv(
      at("uLine"),
      Int32Array.from({ length: LINE_MOST }, (_, k) => codes[k] ?? 32),
    );
    gl.uniform1i(at("uLineCount"), codes.length);
    const shown = Math.min(1, Math.max(0, (t - this.#line.at) / 0.14));
    gl.uniform3f(
      at("uLineAt"),
      Math.round(this.#line.spot[0] * grid.cols - codes.length * 3),
      Math.round(this.#line.spot[1] * grid.rows - 3.5),
      codes.length > 0 ? shown : 0,
    );
  };
}
