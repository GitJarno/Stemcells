// The fireside's cell pass: how each cell looks, where `motion.ts` says what moves. A night sky, a
// fire of rising noise that never burns the same way twice, its light on the ground, the stones, an
// empty seat and Aski. Edges are drawn by shape (the motor's `glyphOf`), as a pen draws; everything
// the fire lights flickers with it.

import { MAX_MARKS, STONES } from "./motion.ts";

const ch = (c: string) => c.charCodeAt(0);
/** The flame's body, light to dense: upright marks, as heat climbs. */
const FIRE = " .':;!|*";

export const FIRE_CELL = /* glsl */ `
#define MAX_MARKS ${MAX_MARKS}
#define STONES ${STONES}
const int FIRE_COUNT = ${FIRE.length};
const int FIRE[FIRE_COUNT] = int[](${[...FIRE].map(ch).join(", ")});

uniform vec3 uInk;
uniform float uLight;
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

/** Placed characters: where, the character plus 128 times its tone, and how much shows. */
uniform vec4 uMarks[MAX_MARKS];
uniform int uMarkCount;

// The palette, for a dark ground and a light one.
vec3 hotColour() { return mix(vec3(1.0, 0.95, 0.8), vec3(0.95, 0.62, 0.1), uLight); }
vec3 yellowColour() { return mix(vec3(1.0, 0.8, 0.32), vec3(0.92, 0.52, 0.04), uLight); }
vec3 flameColour() { return mix(vec3(1.0, 0.5, 0.16), vec3(0.86, 0.33, 0.05), uLight); }
vec3 emberColour() { return mix(vec3(0.9, 0.22, 0.12), vec3(0.72, 0.14, 0.06), uLight); }
vec3 starColour() { return mix(vec3(0.76, 0.82, 0.96), vec3(0.34, 0.4, 0.6), uLight); }
vec3 warmStarColour() { return mix(vec3(1.0, 0.88, 0.66), vec3(0.78, 0.5, 0.16), uLight); }
vec3 woodColour() { return mix(vec3(0.66, 0.5, 0.38), vec3(0.42, 0.29, 0.19), uLight); }
vec3 stoneColour() { return mix(vec3(0.64, 0.64, 0.68), vec3(0.42, 0.42, 0.46), uLight); }
vec3 goldColour() { return mix(uLiving, uLiving * vec3(0.95, 0.72, 0.42), uLight); }
/** Thin strokes on a light ground need more ink to read as the same weight. */
float inked(float a) { return min(1.0, a * mix(1.3, 1.45, uLight)); }

/** A heat, 0 to 1, as the fire's colour: white at its heart, through gold and orange, to red. */
vec3 heatColour(float h) {
  vec3 c = mix(emberColour(), flameColour(), smoothstep(0.08, 0.4, h));
  c = mix(c, yellowColour(), smoothstep(0.42, 0.7, h));
  return mix(c, hotColour(), smoothstep(0.74, 0.96, h));
}

/** A mark's colour by its tone (\`motion.ts\`, TONE). */
vec3 toneColour(int tone) {
  return tone == 0 ? uInk : tone == 1 ? goldColour() : tone == 2 ? yellowColour()
    : tone == 3 ? flameColour() : tone == 4 ? emberColour() : tone == 5 ? starColour()
    : warmStarColour();
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float fbm(vec2 p) {
  return 0.55 * noise(p) + 0.3 * noise(p * 2.03 + 7.1) + 0.15 * noise(p * 4.1 + 3.3);
}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

bool holds(ivec2 at, vec2 p) {
  return at == ivec2(floor(p.x), int(floor(p.y / uAspect)));
}

/** A line's ink at a signed distance from it, in cell widths. */
float line(float d, float width) { return 1.0 - smoothstep(width * 0.5, width * 0.5 + 0.18, abs(d)); }

float capsule(vec2 p, vec4 l, float r) {
  vec2 ab = l.zw - l.xy;
  float u = clamp(dot(p - l.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - l.xy - u * ab) - r;
}

float ellipse(vec2 p, vec4 e) {
  vec2 q = (p - e.xy) / e.zw;
  return (length(q) - 1.0) * min(e.z, e.w);
}

/** Whether p is sky: above the ground and clear of the fire, Aski and the seat (\`isSky\`). */
bool isSky(vec2 p) {
  if (p.y > uGround - uU * 0.2) return false;
  vec2 d = (p - vec2(uFire.x, uGround)) / (uU * vec2(0.98, 0.6));
  return dot(d, d) > 1.0;
}

/** The fire's light reaching p, flickering with it. */
float lightAt(vec2 p) {
  vec2 d = (p - (uFire - vec2(0.0, uFlame * 0.2))) / (uU * vec2(0.8, 0.5));
  return uGlow * exp(-dot(d, d));
}

/**
 * The flame at p: 0 outside, toward 1 at its heart; and how far up it is, 0 at its foot. Four
 * tongues on a bed of embers, each rising and falling on its own pace, so the fire's outline never
 * comes round the same; heat rising through them tears their tips away.
 */
float flameAt(vec2 p, out float up) {
  // A higher burn is a taller fire more than a wider one.
  float h = uFlame * pow(uLevel, 0.8), wide = uFlame * pow(uLevel, 0.3);
  vec2 q = vec2((p.x - uFire.x) / wide, (uFire.y - p.y) / h);
  up = q.y;
  if (q.y < -0.2 || q.y > 1.4 || abs(q.x) > 0.8) return 0.0;
  float y = max(q.y, 0.0);
  // The wind leans it, most at the top.
  float x = q.x - uWind * 0.28 * y * y;
  float f = -1.0;
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float pace = 1.1 + 0.37 * k + 0.23 * fract(uSeed * (k + 1.3));
    float tall = (i == 1 || i == 2 ? 0.9 : 0.55) * (0.72 + 0.2 * sin(uTime * pace + k * 2.1 + uSeed)
      + 0.08 * sin(uTime * pace * 2.7 + k));
    float mid = (k - 1.5) * 0.14 + 0.05 * sin(uTime * (0.9 + 0.3 * k) + k * 1.7 + y * 3.0) * y;
    float w = (i == 1 || i == 2 ? 0.13 : 0.1) * pow(max(1.0 - y / tall, 0.0), 0.6);
    f = max(f, w > 0.0 ? 1.0 - abs(x - mid) / w : -1.0);
  }
  // The bed: wide and low, where the logs cross.
  f = max(f, 1.0 - abs(x) / 0.3 - 3.0 * smoothstep(0.0, 0.18, y) - 4.0 * smoothstep(-0.02, -0.16, q.y));
  f = max(f, -1.0);
  // Heat rising: shapes born at the foot that climb and tear the tongues' tips away.
  float n = fbm(vec2(x * 4.2 + uSeed, y * 2.8 - uTime * 2.4));
  float n2 = noise(vec2(x * 9.0 - 2.0, y * 6.5 - uTime * 4.2 + uSeed));
  f = f * (1.0 - 0.25 * y) + (n - 0.5) * (0.45 + 0.8 * y) + (n2 - 0.5) * 0.3;
  return clamp(f, 0.0, 1.0);
}

float askiAt(vec2 q) {
  float d = 1e9;
  for (int i = 0; i < 5; i++) d = smin(d, length(q - uLobes[i].xy) - uLobes[i].z, uGoo);
  return d;
}

void cell(ivec2 at, out int code, out vec4 colour) {
  vec2 p = vec2(float(at.x) + 0.5, (float(at.y) + 0.5) * uAspect);
  float seed = hash(vec2(at) + uSeed * 0.013);
  code = 32;
  colour = vec4(0.0);
  float light = lightAt(p);

  // The sky: stars, faint and few, each its own slow twinkle.
  if (isSky(p) && seed < 0.024) {
    float tw = 0.5 + 0.5 * sin(uTime * (0.4 + 1.8 * hash(vec2(at) + 3.1)) + seed * 400.0);
    code = seed < 0.003 ? ${ch("+")} : seed < 0.008 ? ${ch("'")} : ${ch(".")};
    colour = vec4(starColour(), inked((seed < 0.003 ? 0.3 : 0.16) + 0.3 * tw));
  }

  // Smoke over the flame, faint, going where the wind takes it.
  float rise = (uFire.y - uFlame * uLevel * 0.9 - p.y) / uU;
  if (rise > 0.0) {
    float cx = uFire.x + uWind * uU * 0.4 * pow(rise, 1.2) + sin(rise * 3.0 + uTime * 0.4) * uU * 0.03;
    float across = (p.x - cx) / (uU * (0.06 + 0.2 * rise));
    float m = exp(-across * across) * smoothstep(0.0, 0.12, rise) * (1.0 - smoothstep(0.3, 0.9, rise));
    float n = noise(vec2(p.x / (uU * 0.06), p.y / (uU * 0.045) + uTime * 1.2));
    if (m * n > 0.5) {
      code = m * n > 0.66 ? ${ch("~")} : ${ch(".")};
      colour = vec4(uInk, inked(0.05 + 0.08 * m));
    }
  }

  // The ground: a line lit near the fire that fades to nothing in the dark, a few blades just
  // under it and no farther, the ashes' glow inside the stones.
  float below = p.y - uGround;
  if (abs(below) < uAspect * 0.5) {
    float n = noise(vec2(p.x * 0.45, uSeed));
    code = n > 0.72 ? ${ch(",")} : n > 0.62 ? ${ch(".")} : ${ch("_")};
    colour = vec4(mix(uInk, flameColour(), 0.55 * min(light, 1.0)), inked(0.04 + 0.42 * light));
  } else if (below > 0.0 && below < uU * 0.07 && seed < 0.09 + 0.25 * light) {
    code = seed < 0.03 ? ${ch("'")} : seed < 0.06 ? ${ch(",")} : ${ch(".")};
    colour = vec4(mix(uInk, flameColour(), 0.6 * min(light, 1.0)), inked(0.03 + 0.3 * light));
  }

  // The seat left empty for the person, the fire's logs and its stones, all by shape, lit warm on
  // the side toward the fire.
  {
    vec3 l3 = vec3(0.0), m3 = vec3(0.0), r3 = vec3(0.0);
    float most = 0.0;
    int part = 0;
    float bark = 0.0;
    for (int k = 0; k < 9; k++) {
      vec2 q = p + sampleAt(k);
      float seat = capsule(q, vec4(uSeat.x, uSeat.y, uSeat.z, uSeat.y), uSeat.w);
      float face = ellipse(q, vec4(uSeat.z, uSeat.y, uSeat.w * 0.45, uSeat.w));
      float v = max(line(seat, 0.42), line(face, 0.4) * 0.9);
      int pk = v > 0.0 ? 1 : 0;
      for (int i = 0; i < 2; i++) {
        float lg = line(capsule(q, uLogs[i], uLogR), 0.42);
        if (lg > v) { v = lg; pk = 2; }
      }
      for (int i = 0; i < STONES; i++) {
        float st = line(ellipse(q, uStones[i]), 0.4);
        if (st > v) { v = st; pk = 3; }
      }
      gather(k, v, l3, m3, r3);
      if (v > most) { most = v; part = pk; }
      if (k == 4 && seat < -0.4) bark = noise(vec2(q.x * 0.9, q.y * 2.0));
    }
    float lit = min(light * 1.4, 1.0);
    if (most > 0.05) {
      int g = glyphOf(l3, m3, r3);
      if (g != 32) {
        code = g;
        vec3 c = part == 3 ? stoneColour() : woodColour();
        // The fire's logs burn where the flame holds them.
        if (part == 2) c = mix(c * 0.8, emberColour(), smoothstep(0.35, 0.9, light));
        colour = vec4(mix(c * 0.75, mix(c, flameColour(), 0.35), lit), inked((0.22 + 0.7 * lit) * smoothstep(0.08, 0.45, most)));
      }
    } else if (bark > 0.62) {
      code = ${ch("-")};
      colour = vec4(woodColour(), inked(0.1 + 0.3 * lit));
    }
  }

  // Aski, sitting by the fire: an outline as a pen draws it, filled with the fire's light on the
  // side that faces it and dark on the other.
  if (askiAt(p) < 2.0) {
    vec2 middle = (uLobes[0].xy + uLobes[1].xy + uLobes[2].xy + uLobes[3].xy + uLobes[4].xy) / 5.0;
    vec2 toFire = normalize(uFire - vec2(0.0, uFlame * 0.35) - middle);
    vec3 l3 = vec3(0.0), m3 = vec3(0.0), r3 = vec3(0.0);
    float most = 0.0, lit = 0.0, middleLit = 0.0;
    bool inside = false;
    for (int k = 0; k < 9; k++) {
      vec2 q = p + sampleAt(k);
      float d = askiAt(q);
      float facing = clamp(dot(normalize(q - middle + vec2(1e-4)), toFire) * 0.65 + 0.35, 0.0, 1.0);
      float warm = facing * facing * min(uGlow, 1.3);
      float rim = line(d, 0.45);
      gather(k, rim, l3, m3, r3);
      if (rim > most) { most = rim; lit = warm; }
      if (k == 4) { inside = d < -0.3; middleLit = warm; }
    }
    vec3 c = mix(goldColour() * 0.62, mix(goldColour(), flameColour(), 0.3), lit);
    int g = most > 0.03 ? glyphOf(l3, m3, r3) : 32;
    if (g != 32) {
      code = g;
      colour = vec4(c, inked(0.5 + 0.45 * lit));
    } else if (inside && seed < 0.08 + 0.5 * middleLit) {
      // Inside, the fire's light as a scatter of points, thick on the side toward it.
      code = seed < 0.06 + 0.2 * middleLit ? ${ch(".")} : ${ch(":")};
      colour = vec4(mix(goldColour() * 0.62, mix(goldColour(), flameColour(), 0.35), middleLit), inked(0.2 + 0.5 * middleLit));
    }
  }
  // Its eyes: two upright marks that turn to what it looks at, shut for a beat now and then.
  for (int e = 0; e < 2; e++) {
    vec2 d = p - (e == 0 ? uEyes.xy : uEyes.zw);
    if (abs(d.x) >= 0.75) continue;
    if (uBlink > 0.5 ? abs(d.y) < uAspect * 0.5 : abs(d.y) < max(uEyeHalf, uAspect * 0.5)) {
      code = uBlink > 0.5 ? ${ch("-")} : ${ch("#")};
      colour = vec4(mix(mix(goldColour(), vec3(1.0), 0.7), uInk * 0.9, uLight), inked(0.95));
    }
  }

  // The flame over its logs, by shape: its edges as tongues, its body by weight.
  {
    vec3 l3 = vec3(0.0), m3 = vec3(0.0), r3 = vec3(0.0);
    float most = 0.0, up = 0.0;
    for (int k = 0; k < 9; k++) {
      float yk;
      float v = flameAt(p + sampleAt(k), yk);
      gather(k, smoothstep(0.02, 0.6, v) * 0.62, l3, m3, r3);
      if (v > most) { most = v; up = yk; }
    }
    if (most > 0.03) {
      int g = glyphOf(l3, m3, r3);
      // Its body is not an even fill but heat on the move: a ramp of upright marks, thinned and
      // thickened by streaks that climb through it.
      float hi = max(most3(l3), max(most3(m3), most3(r3))), lo = min(least3(l3), min(least3(m3), least3(r3)));
      if (g != 32 && hi - lo < 0.3 * hi + 0.05) {
        float streak = noise(vec2(p.x * 0.8 + uSeed, p.y * 0.35 - uTime * 5.5));
        float w = clamp(dot(l3 + m3 + r3, vec3(1.0)) / 9.0 / 0.62 * (0.35 + 0.8 * streak), 0.0, 1.0);
        g = FIRE[clamp(int(w * float(FIRE_COUNT)), 0, FIRE_COUNT - 1)];
      }
      if (g != 32) {
        code = g;
        float heat = clamp(most * 1.2 - 0.3 * max(up, 0.0), 0.0, 1.0);
        colour = vec4(heatColour(heat), inked(0.5 + 0.5 * smoothstep(0.0, 0.5, most)));
      }
    }
  }

  // Marks placed by hand, over everything: sparks, the words sent, stars.
  for (int i = 0; i < MAX_MARKS; i++) {
    if (i >= uMarkCount) break;
    vec4 mk = uMarks[i];
    if (mk.w <= 0.01 || !holds(at, mk.xy)) continue;
    int packed = int(mk.z + 0.5);
    code = packed % 128;
    colour = vec4(toneColour(packed / 128), inked(mk.w));
  }
}
`;
