// The ASCII motor: a scene is a shader run once per cell that says its character and colour; the
// motor draws them from a glyph atlas. WebGL2 and no library, so it runs in the phone's web view.
// `glyphOf` picks a character by the shape that covers a cell, from shapes measured in the font, so
// a scene's edges fall where they are at any angle.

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

// The glyph pass. While one scene gives way to another, each cell decodes from its old character
// to its new one: past a sweep out from the middle (with a cell's own scatter), it flickers through
// a few random characters, then lands.
const DECODE = "+*=~^!?/<>:;";
const GLYPHS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uColour;
uniform sampler2D uGlyph;
uniform sampler2D uColourFrom;
uniform sampler2D uGlyphFrom;
uniform sampler2D uAtlas;
uniform vec2 uCell;
uniform ivec2 uGrid;
uniform vec2 uOrigin;
uniform float uHeight;
uniform float uMix;
uniform float uTick;
out vec4 outColour;
const int DECODE[${DECODE.length}] = int[](${[...DECODE].map((c) => c.charCodeAt(0)).join(",")});
float scatter(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 p = vec2(gl_FragCoord.x - uOrigin.x, uHeight - gl_FragCoord.y - uOrigin.y);
  ivec2 cell = ivec2(floor(p / uCell));
  if (p.x < 0.0 || p.y < 0.0 || cell.x >= uGrid.x || cell.y >= uGrid.y) discard;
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
  if (code <= 32 || colour.a <= 0.0) discard;
  int k = code - 32;
  vec2 uv = (vec2(float(k % 16), float(k / 16)) + fract(p / uCell)) / vec2(16.0, 6.0);
  float a = texture(uAtlas, uv).a * colour.a;
  outColour = vec4(colour.rgb * a, a);
}`;

function compile(gl: WebGL2RenderingContext, fragment: string): WebGLProgram {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
      throw new Error(`A shader didn't compile: ${gl.getShaderInfoLog(s) ?? ""}`);
    return s;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, shader(gl.VERTEX_SHADER, FULLSCREEN));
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
  return { texture: t, cellW, cellH };
}

/** A scene's cells drawn into a pair of textures: its colours and its characters. */
interface Layer {
  readonly colour: WebGLTexture;
  readonly glyph: WebGLTexture;
  readonly target: WebGLFramebuffer;
}

export class Motor {
  readonly #gl: WebGL2RenderingContext;
  readonly #canvas: HTMLCanvasElement;
  readonly #font: Font;
  readonly #prelude: string;
  readonly #glyphs: WebGLProgram;
  readonly #vao: WebGLVertexArrayObject;
  readonly #layers: readonly [Layer, Layer];
  readonly #programs = new Map<Scene, WebGLProgram>();
  #atlas: ReturnType<typeof atlas> | null = null;
  #dpr = 0;
  #scene: Scene | null = null;
  /** The scene giving way, from when and for how long. */
  #leaving: { readonly scene: Scene; readonly at: number; readonly over: number } | null = null;
  #grid: Grid = { cols: 0, rows: 0, aspect: 2 };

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
    this.#glyphs = compile(gl, GLYPHS);
    this.#vao = gl.createVertexArray()!;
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

  /** Fits the canvas to its box at the screen's density; a new size makes a new grid. */
  fit(): void {
    const gl = this.#gl,
      dpr = Math.min(3, window.devicePixelRatio || 1),
      w = Math.round(this.#canvas.clientWidth * dpr),
      h = Math.round(this.#canvas.clientHeight * dpr);
    if (dpr !== this.#dpr || !this.#atlas) {
      this.#atlas = atlas(gl, this.#font, dpr);
      this.#dpr = dpr;
    }
    if (this.#canvas.width === w && this.#canvas.height === h && this.#grid.cols > 0) return;
    this.#canvas.width = w;
    this.#canvas.height = h;
    const { cellW, cellH } = this.#atlas;
    const cols = Math.max(1, Math.floor(w / cellW)),
      rows = Math.max(1, Math.floor(h / cellH));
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

  /** Draws the scene at time t, decoding from the last one while that plays. */
  draw(t: number): void {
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
    gl.uniform2f(
      gl.getUniformLocation(p, "uOrigin"),
      Math.floor((this.#canvas.width - cols * at.cellW) / 2),
      Math.floor((this.#canvas.height - rows * at.cellH) / 2),
    );
    gl.uniform1f(gl.getUniformLocation(p, "uHeight"), this.#canvas.height);
    gl.uniform1f(gl.getUniformLocation(p, "uMix"), mix);
    // The flicker changes about 20 times a second, whatever the frame rate.
    gl.uniform1f(gl.getUniformLocation(p, "uTick"), Math.floor(t * 20) * 0.137);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
