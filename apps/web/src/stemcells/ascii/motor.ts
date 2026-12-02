// The ASCII motor: a scene is a shader run once per cell that says its character and colour, by
// the shape that covers the cell (`glyphOf`, from shapes measured in the font). Each character is
// drawn as a grain with a body (`grains.ts`): at home a picture's cell; pushed or let go, matter.
// WebGL2 and no library, so it runs in the phone's web view.

/** What a scene gives the motor. */
export interface Scene {
  /**
   * The cell pass's body: GLSL ES 3.00 after the motor's prelude, defining `void cell(ivec2 at,
   * out int code, out vec4 colour)`, with `at` the cell (column, row from the top), `code` its
   * printable ASCII character (32 for none), `colour` straight RGB and its ink.
   */
  readonly cell: string;
  /** Sets the scene's own uniforms for a frame at time t, in seconds. */
  readonly uniforms: (
    gl: WebGL2RenderingContext,
    program: WebGLProgram,
    t: number,
    grid: Grid,
  ) => void;
}

export interface Grid {
  readonly cols: number;
  readonly rows: number;
  /** A cell's height over its width, as it shows. */
  readonly aspect: number;
}

/** Where the scene stands in the canvas, in CSS pixels: grains may fly past it, to the canvas's edge. */
export interface Stage {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * What the grains' bodies measure in, CSS pixels: an offset is in points, so a touch or a way out
 * moves the same in type of any size.
 */
export const POINT = 3;

export interface Font {
  /** CSS font families, first that the page has. */
  readonly family: string;
  /** CSS pixels: the size, and a line's height. */
  readonly size: number;
  readonly line: number;
}

const FULLSCREEN = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** The characters for a cell's edge: marks and strokes, and no letters, which read as words. */
const SHAPES = " .,'`-_/\\()|";
/** The characters for a cell evenly filled, light to dense. */
const RAMP = " .:-=+*#%@";

/**
 * Each character's ink at nine points, a cell's three columns by its three rows (each column top to
 * bottom, left to right), each point the mean of a disc round it; every point scaled by its most
 * across the set, so they compare as coverage. The last number is the character's whole ink.
 */
function shapesOf(font: Font, chars: string): number[][] {
  const px = 48;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.font = `${px}px ${font.family}`;
  const w = Math.max(1, Math.round(ctx.measureText("M").width)),
    h = Math.max(1, Math.round((font.line / font.size) * px));
  canvas.width = w;
  canvas.height = h;
  const points = [1 / 6, 1 / 2, 5 / 6].flatMap((x) =>
    [1 / 6, 1 / 2, 5 / 6].map((y) => [x * w, y * h] as const),
  );
  const radius = Math.min(w, h) / 6;
  const raw = [...chars].map((c) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = `${px}px ${font.family}`;
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(c, w / 2, h * 0.52);
    const ink = ctx.getImageData(0, 0, w, h).data;
    let whole = 0;
    for (let k = 3; k < ink.length; k += 4) whole += ink[k]! / 255;
    return [
      ...points.map(([cx, cy]) => {
        let sum = 0,
          n = 0;
        for (
          let y = Math.max(0, Math.floor(cy - radius));
          y < Math.min(h, Math.ceil(cy + radius));
          y++
        )
          for (
            let x = Math.max(0, Math.floor(cx - radius));
            x < Math.min(w, Math.ceil(cx + radius));
            x++
          )
            if ((x - cx) ** 2 + (y - cy) ** 2 <= radius * radius) {
              sum += ink[(y * w + x) * 4 + 3]! / 255;
              n++;
            }
        return n > 0 ? sum / n : 0;
      }),
      whole / (w * h),
    ];
  });
  const most = raw[0]!.map((_, k) => Math.max(1e-3, ...raw.map((v) => v[k]!)));
  return raw.map((v) => v.map((x, k) => x / most[k]!));
}

const vec3s = (vs: number[][], from: number) =>
  `vec3[](${vs
    .map(
      (v) =>
        `vec3(${v
          .slice(from, from + 3)
          .map((x) => x.toFixed(4))
          .join(",")})`,
    )
    .join(",")})`;

function cellPrelude(font: Font): string {
  const shapes = shapesOf(font, SHAPES);
  const ramp = shapesOf(font, RAMP).map((v) => v[9]!);
  return `#version 300 es
precision highp float;
precision highp int;
uniform ivec2 uGrid;
uniform float uAspect;
uniform float uTime;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outGlyph;

const int SHAPE_COUNT = ${SHAPES.length};
const vec3 SHAPE_LEFT[SHAPE_COUNT] = ${vec3s(shapes, 0)};
const vec3 SHAPE_MIDDLE[SHAPE_COUNT] = ${vec3s(shapes, 3)};
const vec3 SHAPE_RIGHT[SHAPE_COUNT] = ${vec3s(shapes, 6)};
const int SHAPE_CODE[SHAPE_COUNT] = int[](${[...SHAPES].map((c) => c.charCodeAt(0)).join(",")});
const int RAMP_COUNT = ${RAMP.length};
const float RAMP_INK[RAMP_COUNT] = float[](${ramp.map((x) => x.toFixed(4)).join(",")});
const int RAMP_CODE[RAMP_COUNT] = int[](${[...RAMP].map((c) => c.charCodeAt(0)).join(",")});

/** A cell's nine sample points, in cell widths from its middle: k 0–2 the left column top to bottom, 3–5 the middle, 6–8 the right. */
vec2 sampleAt(int k) {
  return vec2(float(k / 3 - 1) / 3.0, float(k % 3 - 1) / 3.0 * uAspect);
}

/** The ramp's character nearest an even fill, 0–1. */
int densityOf(float fill) {
  int best = 32;
  float nearest = 1e9;
  for (int i = 0; i < RAMP_COUNT; i++) {
    float d = abs(fill - RAMP_INK[i]);
    if (d < nearest) { nearest = d; best = RAMP_CODE[i]; }
  }
  return best;
}

float most3(vec3 v) { return max(v.x, max(v.y, v.z)); }
float least3(vec3 v) { return min(v.x, min(v.y, v.z)); }

/**
 * The character for what covers a cell, 0–1 at its nine points (left, middle and right columns, top
 * to bottom): an even fill takes the ramp's character for its weight; an edge, the stroke whose
 * shape is nearest, whatever the edge's strength.
 */
int glyphOf(vec3 left, vec3 middle, vec3 right) {
  float hi = max(most3(left), max(most3(middle), most3(right)));
  float lo = min(least3(left), min(least3(middle), least3(right)));
  if (hi <= 0.02) return 32;
  if (hi - lo < 0.3 * hi + 0.05) return densityOf(dot(left + middle + right, vec3(1.0)) / 9.0);
  left /= hi;
  middle /= hi;
  right /= hi;
  int best = 32;
  float nearest = 1e9;
  for (int i = 1; i < SHAPE_COUNT; i++) {
    vec3 a = left - SHAPE_LEFT[i], b = middle - SHAPE_MIDDLE[i], c = right - SHAPE_RIGHT[i];
    float d = dot(a, a) + dot(b, b) + dot(c, c);
    if (d < nearest) { nearest = d; best = SHAPE_CODE[i]; }
  }
  return best;
}

/** Puts a cell's k-th sample of nine into its column. */
void gather(int k, float v, inout vec3 left, inout vec3 middle, inout vec3 right) {
  if (k < 3) left[k] = v; else if (k < 6) middle[k - 3] = v; else right[k - 6] = v;
}
`;
}

const CELL_MAIN = `
void main() {
  ivec2 at = ivec2(int(gl_FragCoord.x), uGrid.y - 1 - int(gl_FragCoord.y));
  int code = 32;
  vec4 colour = vec4(0.0);
  cell(at, code, colour);
  if (code <= 32 || code > 126 || colour.a <= 0.003) { code = 32; colour = vec4(0.0); }
  outColour = vec4(clamp(colour.rgb, 0.0, 1.0), clamp(colour.a, 0.0, 1.0));
  outGlyph = vec4(float(code) / 255.0, 0.0, 0.0, 1.0);
}`;

// The glyph pass: a quad a cell, each where its grain's body is. While one scene gives way to
// another, each cell decodes from its old character to its new one: past a sweep out from the
// middle (with a cell's own scatter), it flickers through a few random characters, then lands.
const DECODE = "+*=~^!?/<>:;";
/** What an ember looks like as it cools, and a drop of foam as it falls. */
const EMBER = ".':;!|*";
const GLYPHS_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uColour;
uniform sampler2D uGlyph;
uniform sampler2D uColourFrom;
uniform sampler2D uGlyphFrom;
uniform vec2 uCell;
uniform ivec2 uGrid;
uniform vec2 uOrigin;
uniform vec2 uCanvas;
uniform float uPoint;
uniform float uMix;
uniform float uTick;
/** A grain's body: its offset in points, its size, how much shows. Its look: heat, foam, ash, swell. */
layout(location = 0) in vec4 aBody;
layout(location = 1) in vec4 aLook;
flat out vec2 vGlyph;
out vec2 vIn;
out vec4 vColour;
const int DECODE[${DECODE.length}] = int[](${[...DECODE].map((c) => c.charCodeAt(0)).join(",")});
const int EMBER[${EMBER.length}] = int[](${[...EMBER].map((c) => c.charCodeAt(0)).join(",")});
float scatter(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 heatColour(float h) {
  vec3 c = mix(vec3(0.5, 0.12, 0.08), vec3(0.9, 0.22, 0.12), smoothstep(0.0, 0.3, h));
  c = mix(c, vec3(1.0, 0.5, 0.16), smoothstep(0.25, 0.6, h));
  return mix(c, vec3(1.0, 0.86, 0.5), smoothstep(0.65, 1.0, h));
}
void main() {
  ivec2 cell = ivec2(gl_InstanceID % uGrid.x, gl_InstanceID / uGrid.x);
  ivec2 at = ivec2(cell.x, uGrid.y - 1 - cell.y);
  vec4 colour = texelFetch(uColour, at, 0);
  int code = int(texelFetch(uGlyph, at, 0).r * 255.0 + 0.5);
  if (uMix < 1.0) {
    vec2 c = (vec2(cell) + 0.5) / vec2(uGrid) - 0.5;
    float reach = length(c * vec2(1.0, 0.6)) * 1.25 * 0.75 + scatter(vec2(cell)) * 0.25;
    float u = (uMix * 1.22 - reach) / 0.22;
    vec4 before = texelFetch(uColourFrom, at, 0);
    int was = int(texelFetch(uGlyphFrom, at, 0).r * 255.0 + 0.5);
    if (u <= 0.0) { colour = before; code = was; }
    else if (u < 1.0) {
      bool any = code > 32 || was > 32;
      code = any ? DECODE[int(scatter(vec2(cell) + uTick) * ${DECODE.length}.0) % ${DECODE.length}] : 32;
      colour = vec4(mix(before.rgb, colour.rgb, u), max(before.a, colour.a) * (0.55 + 0.45 * u));
    }
  }
  // What a way out does to a grain: an ember's heat, a wave's foam, then ash.
  float heat = aLook.x, foam = aLook.y;
  if (code > 32 && heat > 0.0) {
    colour = vec4(mix(colour.rgb, heatColour(heat), min(1.0, heat * 1.7)), max(colour.a, min(0.95, heat)));
    if (heat > 0.25) code = EMBER[clamp(int(heat * ${EMBER.length}.0), 0, ${EMBER.length - 1})];
  }
  if (code > 32 && foam > 0.0) {
    colour = vec4(mix(colour.rgb, vec3(0.9, 0.96, 1.0), foam * 0.7), mix(colour.a, 1.0, foam * 0.45));
    if (foam > 0.3) code = foam > 0.72 ? ${"o".charCodeAt(0)} : foam > 0.5 ? ${"'".charCodeAt(0)} : ${".".charCodeAt(0)};
  }
  colour.rgb = mix(colour.rgb, vec3(0.45, 0.42, 0.4), aLook.z);
  float shown = colour.a * aBody.w;
  float size = code <= 32 || shown <= 0.003 ? 0.0 : aBody.z * (1.0 + aLook.w);
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  // A grain far from its home tumbles as it goes.
  float turn = (aBody.x * 0.21 - aBody.y * 0.13) * smoothstep(2.0, 9.0, length(aBody.xy));
  vec2 off = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * ((corner - 0.5) * uCell * size);
  vec2 px = uOrigin + (vec2(cell) + 0.5) * uCell + aBody.xy * uPoint + off;
  gl_Position = vec4(px.x / uCanvas.x * 2.0 - 1.0, 1.0 - px.y / uCanvas.y * 2.0, 0.0, 1.0);
  int k = code - 32;
  vGlyph = vec2(float(k % 16), float(k / 16));
  vIn = corner;
  vColour = vec4(colour.rgb, shown);
}`;

// A grain off its home is drawn between the atlas's pixels: it keeps to its own character's box,
// so no neighbour's ink shows at its edge.
const GLYPHS_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform vec2 uCell;
flat in vec2 vGlyph;
in vec2 vIn;
in vec4 vColour;
out vec4 outColour;
void main() {
  vec2 edge = 0.5 / uCell;
  float a = texture(uAtlas, (vGlyph + clamp(vIn, edge, 1.0 - edge)) / vec2(16.0, 6.0)).a * vColour.a;
  outColour = vec4(vColour.rgb * a, a);
}`;

function compile(gl: WebGL2RenderingContext, fragment: string, vertex = FULLSCREEN): WebGLProgram {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(`A shader didn't compile: ${gl.getShaderInfoLog(s) ?? ""}`);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(`A program didn't link: ${gl.getProgramInfoLog(program) ?? ""}`);
  return program;
}

function texture(gl: WebGL2RenderingContext): WebGLTexture {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/** The printable characters, 32 to 126, drawn white on clear, 16 to a row, one cell each. */
function atlas(gl: WebGL2RenderingContext, font: Font, dpr: number) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const px = font.size * dpr;
  ctx.font = `${px}px ${font.family}`;
  const cellW = Math.max(1, Math.round(ctx.measureText("M").width)),
    cellH = Math.max(1, Math.round(font.line * dpr));
  canvas.width = cellW * 16;
  canvas.height = cellH * 6;
  ctx.font = `${px}px ${font.family}`;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let code = 32; code < 127; code++) {
    const k = code - 32;
    ctx.fillText(
      String.fromCharCode(code),
      ((k % 16) + 0.5) * cellW,
      (Math.floor(k / 16) + 0.52) * cellH,
    );
  }
  const t = texture(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  // A grain at home falls on the atlas's own pixels; one on the move is drawn between them.
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return { texture: t, cellW, cellH };
}

/** A scene's cells drawn into a pair of textures: its colours and its characters. */
interface Layer {
  readonly colour: WebGLTexture;
  readonly glyph: WebGLTexture;
  readonly target: WebGLFramebuffer;
}

/** The grains' bodies for a frame, four numbers a cell each (`grains.ts`). */
export interface Grains {
  readonly body: Float32Array;
  readonly look: Float32Array;
}

export class Motor {
  readonly #gl: WebGL2RenderingContext;
  readonly #canvas: HTMLCanvasElement;
  readonly #font: Font;
  readonly #prelude: string;
  readonly #glyphs: WebGLProgram;
  readonly #vao: WebGLVertexArrayObject;
  readonly #grainVao: WebGLVertexArrayObject;
  readonly #bodyBuffer: WebGLBuffer;
  readonly #lookBuffer: WebGLBuffer;
  readonly #layers: readonly [Layer, Layer];
  readonly #programs = new Map<Scene, WebGLProgram>();
  #atlas: ReturnType<typeof atlas> | null = null;
  #dpr = 0;
  #scene: Scene | null = null;
  /** The scene giving way, from when and for how long. */
  #leaving: { readonly scene: Scene; readonly at: number; readonly over: number } | null = null;
  #grid: Grid = { cols: 0, rows: 0, aspect: 2 };
  /** The stage's box in the canvas, in its pixels, and the grid's own corner in it. */
  #box = { x: 0, y: 0, width: 0, height: 0 };
  #origin: readonly [number, number] = [0, 0];
  /** Every grain at home, whole and plain; and whether that is what the buffers hold. */
  #home: Grains = { body: new Float32Array(0), look: new Float32Array(0) };
  #atHome = false;

  /** Throws where WebGL2 isn't to be had: the caller shows nothing instead. */
  constructor(canvas: HTMLCanvasElement, font: Font) {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("No WebGL2 here");
    this.#gl = gl;
    this.#canvas = canvas;
    this.#font = font;
    this.#prelude = cellPrelude(font);
    this.#glyphs = compile(gl, GLYPHS_FRAGMENT, GLYPHS_VERTEX);
    this.#vao = gl.createVertexArray()!;
    this.#grainVao = gl.createVertexArray()!;
    this.#bodyBuffer = gl.createBuffer()!;
    this.#lookBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.#grainVao);
    for (const [location, buffer] of [
      [0, this.#bodyBuffer],
      [1, this.#lookBuffer],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);
    const layer = (): Layer => ({
      colour: texture(gl),
      glyph: texture(gl),
      target: gl.createFramebuffer()!,
    });
    this.#layers = [layer(), layer()];
  }

  get grid(): Grid {
    return this.#grid;
  }

  /** A cell's width and height, in CSS pixels. */
  get cell(): readonly [number, number] {
    const at = this.#atlas;
    return at ? [at.cellW / this.#dpr, at.cellH / this.#dpr] : [1, 1];
  }

  /** The grid's own corner in the canvas, in CSS pixels. */
  get origin(): readonly [number, number] {
    return [this.#origin[0] / this.#dpr, this.#origin[1] / this.#dpr];
  }

  /** Lets the GPU context go, so a page that plays scenes again and again holds one at a time. */
  release(): void {
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  #program(scene: Scene): WebGLProgram {
    let program = this.#programs.get(scene);
    if (!program) {
      program = compile(this.#gl, this.#prelude + scene.cell + CELL_MAIN);
      this.#programs.set(scene, program);
    }
    return program;
  }

  /**
   * Shows a scene. The first shows at once; after that the one showing decodes into it from
   * time `at` over `over` seconds (none: at once).
   */
  show(scene: Scene, at = 0, over = 0): void {
    this.#program(scene);
    if (this.#scene && this.#scene !== scene && over > 0)
      this.#leaving = { scene: this.#scene, at, over };
    else this.#leaving = null;
    this.#scene = scene;
  }

  /** Whether a change of scene is still playing at time t. */
  changing(t: number): boolean {
    return (
      this.#leaving !== null && t >= this.#leaving.at && t - this.#leaving.at < this.#leaving.over
    );
  }

  /**
   * Fits the canvas to its box at the screen's density, and the grid to its stage (the whole
   * canvas, with none given); true when the grid is a new one.
   */
  fit(stage?: Stage): boolean {
    const gl = this.#gl,
      dpr = Math.min(3, window.devicePixelRatio || 1),
      w = Math.round(this.#canvas.clientWidth * dpr),
      h = Math.round(this.#canvas.clientHeight * dpr);
    if (dpr !== this.#dpr || !this.#atlas) {
      this.#atlas = atlas(gl, this.#font, dpr);
      this.#dpr = dpr;
      this.#grid = { cols: 0, rows: 0, aspect: 2 };
    }
    const box = stage
      ? {
          x: Math.round(stage.x * dpr),
          y: Math.round(stage.y * dpr),
          width: Math.round(stage.width * dpr),
          height: Math.round(stage.height * dpr),
        }
      : { x: 0, y: 0, width: w, height: h };
    const same =
      box.x === this.#box.x &&
      box.y === this.#box.y &&
      box.width === this.#box.width &&
      box.height === this.#box.height;
    if (this.#canvas.width === w && this.#canvas.height === h && same && this.#grid.cols > 0)
      return false;
    if (this.#canvas.width !== w || this.#canvas.height !== h) {
      this.#canvas.width = w;
      this.#canvas.height = h;
    }
    this.#box = box;
    const { cellW, cellH } = this.#atlas;
    const cols = Math.max(1, Math.floor(box.width / cellW)),
      rows = Math.max(1, Math.floor(box.height / cellH));
    this.#origin = [
      box.x + Math.floor((box.width - cols * cellW) / 2),
      box.y + Math.floor((box.height - rows * cellH) / 2),
    ];
    if (cols === this.#grid.cols && rows === this.#grid.rows) return false;
    this.#grid = { cols, rows, aspect: cellH / cellW };
    for (const layer of this.#layers) {
      for (const t of [layer.colour, layer.glyph]) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer.target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer.colour, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, layer.glyph, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const n = cols * rows;
    const body = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      body[i * 4 + 2] = 1;
      body[i * 4 + 3] = 1;
    }
    this.#home = { body, look: new Float32Array(n * 4) };
    for (const buffer of [this.#bodyBuffer, this.#lookBuffer]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, n * 16, gl.DYNAMIC_DRAW);
    }
    this.#atHome = false;
    return true;
  }

  /** One scene's cells at time t, into a layer. */
  #cells(scene: Scene, layer: Layer, t: number): void {
    const gl = this.#gl,
      program = this.#program(scene),
      { cols, rows, aspect } = this.#grid;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.target);
    gl.viewport(0, 0, cols, rows);
    gl.useProgram(program);
    gl.uniform2i(gl.getUniformLocation(program, "uGrid"), cols, rows);
    gl.uniform1f(gl.getUniformLocation(program, "uAspect"), aspect);
    gl.uniform1f(gl.getUniformLocation(program, "uTime"), t);
    scene.uniforms(gl, program, t, this.#grid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** How much ink each cell of the last frame drawn has, 0 to 255, rows from the top. */
  inks(): Uint8Array {
    const gl = this.#gl,
      { cols, rows } = this.#grid;
    const raw = new Uint8Array(cols * rows * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#layers[0].target);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const out = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) out[y * cols + x] = raw[((rows - 1 - y) * cols + x) * 4 + 3]!;
    return out;
  }

  /**
   * Draws the scene at time t, decoding from the last one while that plays; each character where
   * its grain's body is, or all at home with none given.
   */
  draw(t: number, grains: Grains | null = null): void {
    const gl = this.#gl,
      scene = this.#scene,
      at = this.#atlas;
    if (!scene || !at) return;
    const { cols, rows } = this.#grid;
    const [now, before] = this.#layers;
    const leaving = this.changing(t) ? this.#leaving : null;
    const mix = leaving ? Math.max(0, (t - leaving.at) / leaving.over) : 1;
    gl.bindVertexArray(this.#vao);
    gl.disable(gl.BLEND);
    this.#cells(scene, now, t);
    if (leaving) this.#cells(leaving.scene, before, t);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.#grainVao);
    if (grains !== null || !this.#atHome) {
      const held = grains ?? this.#home;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#bodyBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, held.body);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#lookBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, held.look);
      this.#atHome = grains === null;
    }
    const p = this.#glyphs;
    gl.useProgram(p);
    const bind = (unit: number, t: WebGLTexture, name: string) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(gl.getUniformLocation(p, name), unit);
    };
    bind(0, now.colour, "uColour");
    bind(1, now.glyph, "uGlyph");
    bind(2, before.colour, "uColourFrom");
    bind(3, before.glyph, "uGlyphFrom");
    bind(4, at.texture, "uAtlas");
    gl.uniform2f(gl.getUniformLocation(p, "uCell"), at.cellW, at.cellH);
    gl.uniform2i(gl.getUniformLocation(p, "uGrid"), cols, rows);
    gl.uniform2f(gl.getUniformLocation(p, "uOrigin"), this.#origin[0], this.#origin[1]);
    gl.uniform2f(gl.getUniformLocation(p, "uCanvas"), this.#canvas.width, this.#canvas.height);
    gl.uniform1f(gl.getUniformLocation(p, "uPoint"), POINT * this.#dpr);
    gl.uniform1f(gl.getUniformLocation(p, "uMix"), mix);
    // The flicker changes about 20 times a second, whatever the frame rate.
    gl.uniform1f(gl.getUniformLocation(p, "uTick"), Math.floor(t * 20) * 0.137);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cols * rows);
    gl.bindVertexArray(null);
  }
}
