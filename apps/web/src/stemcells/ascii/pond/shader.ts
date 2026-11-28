// The koi pond's cell pass: how each cell looks, where `motion.ts` says what moves. Drifting water,
// thin ripples, pads, a lotus, Aski as a gold koi marked red, the Cell in its agent's colour. Fish,
// rings and pads are drawn by shape (the motor's `glyphOf`), as a pen draws, so a fish reads at any
// angle; colours deepen on a light ground.

import { MAX_MARKS, MAX_RINGS, RING_SPEED, SPINE } from "./motion.ts";

const ch = (c: string) => c.charCodeAt(0);
const ints = (s: string) => [...s].map(ch).join(", ");

const SOLID = " .,:;-~=+*#%@";

export const POND_CELL = /* glsl */ `
#define MAX_RINGS ${MAX_RINGS}
#define MAX_MARKS ${MAX_MARKS}
#define SPINE ${SPINE}
#define RING_SPEED ${RING_SPEED.toFixed(3)}
const float PI = 3.14159265;
const int SOLID[${SOLID.length}] = int[](${ints(SOLID)});
const vec3 LIGHT = normalize(vec3(-0.45, -0.6, 0.66));

uniform vec3 uInk;
uniform float uLight;
uniform vec3 uLiving;
uniform vec3 uTone;
uniform vec4 uPond;
uniform float uScale;
uniform vec4 uRings[MAX_RINGS];
uniform int uRingCount;
uniform vec4 uPads[4];
uniform int uPadCount;
uniform int uLotus;
uniform float uNight;
uniform vec2 uMoon;
uniform vec2 uMarkings;

uniform vec2 uSpine[SPINE];
/** Fins and tail lobes as lines, from .xy to .zw: Aski's four, then the Cell's. */
uniform vec4 uStrokes[8];
uniform float uHalf;
uniform float uDepth;
uniform vec4 uEyes;
uniform float uBlink;

uniform vec2 uCellSpine[SPINE];
uniform float uCellHalf;
uniform float uCellDepth;
uniform float uCellFormed;
uniform int uCellWord[8];
uniform int uCellWordLength;

uniform vec4 uMarks[MAX_MARKS];
uniform vec2 uMarkLook[MAX_MARKS];
uniform int uMarkCount;

// The palette, for a dark ground and a light one.
vec3 waterColour() { return mix(mix(vec3(0.62, 0.8, 0.9), vec3(0.24, 0.43, 0.56), uLight), mix(vec3(0.58, 0.64, 0.92), vec3(0.3, 0.34, 0.6), uLight), uNight); }
vec3 leafColour() { return mix(vec3(0.5, 0.74, 0.54), vec3(0.2, 0.48, 0.3), uLight); }
vec3 petalColour() { return mix(vec3(1.0, 0.66, 0.78), vec3(0.9, 0.34, 0.52), uLight); }
vec3 heartColour() { return mix(vec3(1.0, 0.86, 0.45), vec3(0.93, 0.6, 0.1), uLight); }
vec3 redColour() { return mix(vec3(0.98, 0.42, 0.26), vec3(0.85, 0.22, 0.12), uLight); }
vec3 glowColour() { return mix(vec3(1.0, 0.88, 0.45), vec3(0.85, 0.6, 0.08), uLight); }
/** Aski's gold, which on a light ground deepens to amber so it holds. */
vec3 goldColour() { return mix(uLiving, uLiving * vec3(0.95, 0.72, 0.42), uLight); }
/** Thin strokes on a light ground need more ink to read as the same weight. */
float inked(float a) { return min(1.0, a * mix(1.3, 1.45, uLight)); }

/** A mark's colour by its tone (\`motion.ts\`, TONE). */
vec3 toneColour(int tone) {
  return tone == 0 ? uInk : tone == 1 ? goldColour() : tone == 2 ? uTone
    : tone == 3 ? leafColour() : tone == 4 ? petalColour()
    : tone == 5 ? waterColour() : glowColour();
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

int solid(float l) { return SOLID[clamp(int(l * float(${SOLID.length})), 0, ${SOLID.length - 1})]; }

/** The surface's height at p and its slope, from every ring on it. */
vec3 waves(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < MAX_RINGS; i++) {
    if (i >= uRingCount) break;
    vec4 r = uRings[i];
    float age = uTime - r.z;
    if (age < 0.0) continue;
    vec2 d = (p - r.xy) * vec2(1.0, 1.6);
    float dist = length(d) + 1e-4;
    float u = (dist - age * RING_SPEED * uScale) / uScale;
    float env = exp(-u * u / 2.4);
    if (env < 0.003) continue;
    float a = r.w * exp(-age / 1.1) / (1.0 + 0.07 * dist / uScale);
    float k = 2.2;
    float h = a * cos(u * k) * env;
    float dh = a * env * (-k * sin(u * k) - u / 1.2 * cos(u * k)) / uScale;
    sum += vec3(h, dh * d / dist * vec2(1.0, 1.6));
  }
  return sum;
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

/** A stroke's character for a direction on screen (y down). */
int ray(float a) {
  a = mod(a, PI);
  return a < 0.39 || a > 2.75 ? ${ch("-")} : a < 1.18 ? ${ch("\\")} : a < 1.96 ? ${ch("|")} : ${ch("/")};
}

/** A fish at p: how far from its spine in its own width, where along it, which side, its heading. */
struct Fish { float r; float along; float side; float heading; int part; vec2 off; float edge; };

Fish fishAt(vec2 p, vec2 spine[SPINE], float halfW) {
  float best = 1e9, along = 0.0, side = 1.0, heading = 0.0;
  vec2 off = vec2(0.0);
  for (int k = 0; k < SPINE - 1; k++) {
    vec2 a = spine[k], b = spine[k + 1], ab = b - a;
    float l2 = max(dot(ab, ab), 1e-6);
    float u = clamp(dot(p - a, ab) / l2, 0.0, 1.0);
    vec2 q = a + u * ab;
    float d = length(p - q);
    if (d < best) {
      best = d;
      along = (float(k) + u) / float(SPINE - 1);
      side = (p.x - q.x) * ab.y - (p.y - q.y) * ab.x < 0.0 ? -1.0 : 1.0;
      heading = atan(-ab.y, -ab.x);
      off = (p - q) / max(d, 1e-4);
    }
  }
  float s = along;
  // A round head, full shoulders, a long taper to a narrow stem where the tail begins.
  float w = halfW * (s < 0.12 ? sqrt(s / 0.12) * 0.78 + 0.16
    : s < 0.36 ? mix(0.94, 1.0, (s - 0.12) / 0.24)
    : s < 0.88 ? mix(1.0, 0.16, pow((s - 0.36) / 0.52, 1.1))
    : 0.16 * max(0.0, 1.0 - (s - 0.88) / 0.12));
  Fish f = Fish(best / max(w, 1e-3), s, side, heading, best <= w ? 1 : 0, off, best - w);
  return f;
}

/** How far p is from a line, in cell widths. */
float segment(vec2 p, vec4 l) {
  vec2 ab = l.zw - l.xy;
  float u = clamp(dot(p - l.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  return length(p - l.xy - u * ab);
}

/** Where a cell holds one of a pair of points (eyes), in cell widths: the cell's own test. */
bool holds(ivec2 at, vec2 p) {
  return at == ivec2(floor(p.x), int(floor(p.y / uAspect)));
}

/** A line's ink at a signed distance from it, in cell widths. */
float line(float d, float width) { return 1.0 - smoothstep(width * 0.5, width * 0.5 + 0.18, abs(d)); }

/**
 * How much of a ripple's line is at p: each ring a thin lead line and a fainter one behind it,
 * fading as it spreads. The strongest ring's, weighted by its strength.
 */
float crestIn(vec2 p) {
  float best = 0.0;
  for (int i = 0; i < MAX_RINGS; i++) {
    if (i >= uRingCount) break;
    vec4 r = uRings[i];
    float age = uTime - r.z;
    if (age < 0.0) continue;
    float dist = length((p - r.xy) * vec2(1.0, 1.6));
    float radius = age * RING_SPEED * uScale;
    float a = r.w * exp(-age / 1.15) / (1.0 + 0.05 * dist / uScale);
    if (a < 0.2 || dist > radius + 1.0) continue;
    float lead = line(dist - radius, 0.36);
    float behind = radius > 2.4 * uScale ? line(dist - radius + 2.4 * uScale, 0.3) * 0.5 : 0.0;
    best = max(best, max(lead, behind) * a);
  }
  return best;
}

/** One of the two fish at p: Aski (0) or the Cell (1). */
Fish fishOf(int which, vec2 p) {
  if (which == 0) return fishAt(p, uSpine, uHalf);
  return fishAt(p, uCellSpine, uCellHalf);
}

/**
 * How much of a fish is at a point, 0–1, drawn as a pen would: its body's outline, its markings
 * (\`spots\`, 0–1) filled in, and its fins and tail (\`strokes\`, the distance to the nearest) as lines.
 */
float fishInk(Fish f, float spots, float strokes) {
  float ink = max(line(f.edge, 0.42), line(strokes, 0.4) * 0.9);
  if (f.part == 1) ink = max(ink, max(spots * 0.5, 0.14));
  return ink;
}

/** How far p is from a fish's nearest fin or tail lobe. */
float strokesAt(int which, vec2 p) {
  int o = which * 4;
  return min(min(segment(p, uStrokes[o]), segment(p, uStrokes[o + 1])), min(segment(p, uStrokes[o + 2]), segment(p, uStrokes[o + 3])));
}

/**
 * How much of a lily pad (and its flower) is at a point, drawn as a pen would: the leaf's outline
 * with its notch, and the flower; which part, by \`part\`: 2 rim, 3 petal, 4 heart.
 */
float padInk(vec2 p, vec2 slope, out int part) {
  part = 0;
  for (int i = 0; i < 4; i++) {
    if (i >= uPadCount) break;
    vec4 pad = uPads[i];
    vec2 d = (p - pad.xy - slope * 0.4 * uScale) * vec2(1.0, 1.6);
    float r = length(d);
    if (r > pad.z + 0.8) continue;
    if (i < uLotus) {
      // A small flower off the middle: a gold heart, a petal either side.
      vec2 fd = (p - pad.xy - slope * 0.4 * uScale - vec2(-pad.z * 0.25, -pad.z * 0.12)) * vec2(1.0, 3.0);
      float fr = length(fd);
      if (fr < 1.7) {
        part = fr < 0.55 ? 4 : 3;
        return 1.0;
      }
    }
    float a = atan(d.y, d.x) - pad.w;
    a = atan(sin(a), cos(a));
    float notch = r * sin(abs(a) - 0.3);
    float edge = max(r - pad.z, r > pad.z * 0.15 ? -notch : -1e3);
    if (edge > 0.6) continue;
    part = 2;
    return line(edge, 0.42);
  }
  return 0.0;
}

void cell(ivec2 at, out int code, out vec4 colour) {
  vec2 p = vec2(float(at.x) + 0.5, (float(at.y) + 0.5) * uAspect);
  float seed = hash(vec2(at));
  code = 32;
  colour = vec4(0.0);

  // The pond: an oval whose shore wanders a little and fades to nothing.
  vec2 o = (p - uPond.xy) / uPond.zw;
  float ang = atan(o.y, o.x);
  float shore = length(o) + 0.045 * sin(3.0 * ang + 0.7) + 0.03 * sin(7.0 * ang + 2.0);
  float m = 1.0 - smoothstep(0.6, 1.0, shore);
  if (m <= 0.0) return;

  vec3 w = waves(p);
  vec2 slope = w.yz;
  vec3 water = waterColour();
  float floorLight = caustic(p / uScale * 0.11 + slope * 0.6, uTime * 0.4) * (1.0 - 0.6 * uNight);

  // The surface: short strokes drifting in lanes, each row its own pace and way, thickest where the
  // floor's light shows through; between them a few points of light.
  float lane = hash(vec2(float(at.y), 3.7));
  float drift = uTime * (0.22 + 0.3 * lane) * (lane < 0.5 ? 1.0 : -0.7) * uScale;
  float bentX = p.x + slope.x * 2.5 * uScale + drift;
  float n = noise(vec2(bentX / (2.4 * uScale), float(at.y) * 1.7 + lane * 9.0));
  float th = 0.7 - 0.16 * floorLight;
  if (n > th) {
    code = n > th + 0.16 ? ${ch("~")} : ${ch("-")};
    colour = vec4(water, inked(0.13 + 0.6 * (n - th) + 0.14 * floorLight) * m);
  } else if (seed < 0.035) {
    code = ${ch(".")};
    colour = vec4(water, inked(0.08 + 0.3 * floorLight * (0.6 + 0.4 * sin(uTime * 1.3 + seed * 80.0))) * m);
  }

  // At night, the moon on the water: a column of light the ripples break into strokes.
  if (uNight > 0.02) {
    vec2 q = (p + slope * 3.0 * uScale - uMoon) / vec2(4.2 * uScale, 2.6 * uScale * uAspect);
    float disc = 1.0 - length(q);
    float broken = sin(p.y / uAspect * 2.1 + uTime * 0.8 + sin(p.x * 0.7 + uTime * 0.6)) * 0.5 + 0.5;
    if (disc > 0.0 && broken > 0.35 - disc * 0.5) {
      code = disc > 0.55 ? ${ch("=")} : disc > 0.3 ? ${ch("~")} : ${ch("-")};
      colour = vec4(mix(vec3(1.0, 0.95, 0.78), vec3(0.55, 0.5, 0.3), uLight), inked(0.25 + 0.65 * disc) * uNight * m);
    }
  }

  // Ripples: crisp rings, each cell the character its stretch of ring makes.
  vec3 cl = vec3(0.0), cm = vec3(0.0), cr = vec3(0.0);
  for (int k = 0; k < 9; k++) gather(k, crestIn(p + sampleAt(k)), cl, cm, cr);
  float crest = max(most3(cl), max(most3(cm), most3(cr)));
  if (crest > 0.2) {
    code = glyphOf(cl, cm, cr);
    colour = vec4(mix(water, mix(vec3(1.0), vec3(0.1, 0.25, 0.36), uLight), 0.4), inked(clamp(0.2 + 0.75 * crest, 0.0, 0.95)) * m);
  }

  // The fish: Aski, then the Cell, which forms from the words. Each cell samples its nine points and
  // takes the character of what it finds; its colour is the body's at the point most covered.
  for (int which = 0; which < 2; which++) {
    bool aski = which == 0;
    float depth = aski ? uDepth : uCellDepth;
    float shown = aski ? 1.0 : uCellFormed;
    if (shown <= 0.01 || depth >= 0.98) continue;
    vec2 bent = p + slope * (0.4 + 2.6 * depth) * uScale;
    // Too far from this fish for any of it to reach the cell.
    Fish near = fishOf(which, bent);
    if (near.edge > 2.0 && strokesAt(which, bent) > 2.0) continue;
    vec3 fl = vec3(0.0), fm = vec3(0.0), fr = vec3(0.0);
    float most = 0.0;
    Fish f;
    float spotted = 0.0, finned = 0.0;
    for (int k = 0; k < 9; k++) {
      vec2 q = bent + sampleAt(k);
      Fish s = fishOf(which, q);
      float spots = aski && s.part == 1 ? smoothstep(0.55, 0.61, noise(vec2(s.along * 6.0, s.side * s.r * 1.3) + uMarkings)) : 0.0;
      float strokes = strokesAt(which, q);
      float v = fishInk(s, spots, strokes);
      gather(k, v, fl, fm, fr);
      if (v > most) {
        most = v;
        f = s;
        float outline = line(s.edge, 0.42), fin = line(strokes, 0.4) * 0.9;
        spotted = spots * 0.5 > max(outline, fin) ? 1.0 : 0.0;
        finned = fin > outline && spotted < 0.5 ? 1.0 : 0.0;
      }
    }
    if (most <= 0.05) continue;
    float deep = smoothstep(0.25, 0.75, depth);
    float under = (1.0 - depth * 0.85) * shown * mix(0.5, 1.0, m);
    vec3 skin = aski ? goldColour() : uTone;
    vec3 c = skin;
    if (spotted > 0.5) c = redColour();
    else if (finned > 0.5) c = mix(skin, mix(vec3(1.0, 0.97, 0.9), skin * 0.8, uLight), 0.3);
    // Deep, it is a shadow the water colours: lighter strokes, its own colour mostly gone.
    float ink = mix(1.0, 0.45, deep);
    code = glyphOf(fl * ink, fm * ink, fr * ink);
    if (code == 32) continue;
    colour = vec4(mix(c, water, deep * 0.6), inked(under * mix(0.95, 0.5, deep) * smoothstep(0.08, 0.45, most)));
    // The Cell's word along its back, in its own letters.
    if (!aski && f.part == 1 && f.r < 0.32 && f.along > 0.15 && f.along < 0.74 && deep < 0.5) {
      int len = max(uCellWordLength, 1);
      int k = int(mod(float(at.x) - floor(uCellSpine[0].x), float(len)));
      int letter = uCellWord[k];
      code = letter >= 97 && letter <= 122 ? letter - 32 : letter;
    }
  }
  // Aski's eyes: two dark points, shut for a beat now and then.
  if (uDepth <= 0.42 && (holds(at, uEyes.xy) || holds(at, uEyes.zw))) {
    code = uBlink < 0.5 ? ${ch("o")} : ${ch("-")};
    // Dark on a light ground; on a dark one, a light glint, or they'd be lost in it.
    colour = vec4(mix(mix(goldColour(), uInk, 0.6), mix(goldColour() * 0.35, uInk, 0.5), uLight), inked(0.95 * (1.0 - uDepth)));
  }

  // Lily pads float over all of it: a firm rim, a leaf of fine veins, the notch open water; a lotus
  // on the largest.
  vec3 pl = vec3(0.0), pm = vec3(0.0), pr = vec3(0.0);
  float most = 0.0;
  int part = 0;
  for (int k = 0; k < 9; k++) {
    int pk;
    float v = padInk(p + sampleAt(k), slope, pk);
    gather(k, v, pl, pm, pr);
    if (v > most) { most = v; part = pk; }
  }
  if (part >= 3) {
    // The lotus: a gold heart in a ring of petals.
    code = part == 4 ? ${ch("@")} : ${ch("*")};
    colour = vec4(part == 4 ? heartColour() : petalColour(), inked(0.95) * m);
  } else if (most > 0.05) {
    int g = glyphOf(pl, pm, pr);
    if (g != 32) {
      code = g;
      vec3 c = part >= 3 ? (part == 4 ? heartColour() : petalColour()) : leafColour();
      colour = vec4(c, inked(part == 2 ? 0.85 : part == 1 ? 0.55 : 0.95) * smoothstep(0.08, 0.45, most) * m);
    }
  }

  // Marks placed by hand, over everything: the words falling in and sinking toward the Cell they
  // become, petals, a frog, fireflies.
  for (int i = 0; i < MAX_MARKS; i++) {
    if (i >= uMarkCount) break;
    vec4 mk = uMarks[i];
    if (!holds(at, mk.xy) || mk.w <= 0.01) continue;
    float under = uMarkLook[i].y;
    code = int(mk.z);
    colour = vec4(mix(toneColour(int(uMarkLook[i].x + 0.5)), water, under), inked(mk.w * (1.0 - 0.45 * under)) * max(m, 0.3));
  }
}
`;
