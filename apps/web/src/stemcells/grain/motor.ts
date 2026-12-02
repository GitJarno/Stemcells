// The grain motor: a scene is a painting made of grains. A painter's shader runs once per cell and
// says its colour; each cell is then drawn as a round dot with a body of its own (`bodies.ts`): a
// home, an offset, a size. At rest the dots are a picture; pushed, they are matter. WebGL2 and no
// library, so it runs in the phone's web view as the ASCII motor does.

/** What a scene gives the motor. */
export interface Painter {
  /**
   * GLSL ES 3.00 after the motor's prelude (`glsl.ts`), defining `void paint(vec2 p, out vec4
   * colour, out vec4 matter)`: `p` in cells from the stage's top left (y down); `colour` straight
   * RGB and how much of the cell is there (its dot's area); `matter` the dot's glow (x), how heavy
   * it is, 0 to 1 (y), and its size over a plain dot's, halved (z: 0.5 is plain).
   */
  readonly glsl: string;
  /** Sets the painter's own uniforms for a frame at time t, in seconds. */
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
}

/** Where the grid stands in the canvas, in CSS pixels: grains may fly past it, to the canvas's edge. */
export interface Stage {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A dot of light drawn over the grains: a core, an orb, a streak's head. Places are in cells. */
export interface Sprite {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly glow: number;
  readonly rgb: readonly [number, number, number];
  readonly alpha: number;
}

const FULLSCREEN = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const PAINT_HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform ivec2 uGrid;
uniform float uTime;
layout(location = 0) out vec4 outColour;
layout(location = 1) out vec4 outMatter;
`;

// A cell's colour is the mean of four points in it, so an edge that crosses a cell shades it; its
// matter is its middle's.
const PAINT_MAIN = `
void main() {
  vec2 at = vec2(floor(gl_FragCoord.x), float(uGrid.y) - 1.0 - floor(gl_FragCoord.y));
  const vec2 POINTS[4] = vec2[](vec2(0.375, 0.125), vec2(0.875, 0.375), vec2(0.125, 0.625), vec2(0.625, 0.875));
  vec4 sum = vec4(0.0);
  float glow = 0.0;
  vec4 c, m;
  for (int i = 0; i < 4; i++) {
    paint(at + POINTS[i], c, m);
    c = clamp(c, 0.0, 1.0);
    sum += vec4(c.rgb * c.a, c.a);
    glow += clamp(m.x, 0.0, 1.0) * c.a;
  }
  paint(at + 0.5, c, m);
  float a = sum.a / 4.0;
  outColour = a > 0.004 ? vec4(sum.rgb / sum.a, a) : vec4(0.0);
  outMatter = vec4(a > 0.004 ? glow / sum.a : 0.0, clamp(m.y, 0.0, 1.0), clamp(m.z, 0.0, 1.0), 1.0);
}`;

/** How much of a cell's pitch a full dot's width takes: the rest is the gap that makes it a grid. */
const FILL = 0.84;

const DOTS_VERTEX = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uColour;
uniform sampler2D uMatter;
uniform ivec2 uGrid;
uniform vec2 uOrigin;
uniform float uPitch;
uniform vec2 uCanvas;
uniform int uPass;
uniform vec3 uGround;
layout(location = 0) in vec4 aBody;
layout(location = 1) in vec4 aLook;
out vec2 vAt;
out vec4 vColour;
out float vRadius;
out float vGlow;

vec3 heatColour(float h) {
  vec3 c = mix(vec3(0.16, 0.05, 0.04), vec3(0.9, 0.2, 0.06), smoothstep(0.0, 0.35, h));
  c = mix(c, vec3(1.0, 0.56, 0.12), smoothstep(0.3, 0.65, h));
  return mix(c, vec3(1.0, 0.93, 0.7), smoothstep(0.7, 1.0, h));
}

void main() {
  ivec2 cell = ivec2(gl_InstanceID % uGrid.x, gl_InstanceID / uGrid.x);
  ivec2 texel = ivec2(cell.x, uGrid.y - 1 - cell.y);
  vec4 colour = texelFetch(uColour, texel, 0);
  vec4 matter = texelFetch(uMatter, texel, 0);
  float glow = matter.x;
  // What an exit does to a grain's look: an ember's heat, a wave's foam, then the page's own ground.
  float heat = aLook.x, foam = aLook.y, ash = aLook.z;
  if (heat > 0.0) {
    colour.rgb = mix(colour.rgb, heatColour(heat), min(1.0, heat * 1.6));
    glow = max(glow, heat * heat);
  }
  if (foam > 0.0) {
    colour.rgb = mix(colour.rgb, vec3(0.93, 0.98, 1.0), foam);
    glow = max(glow, foam * 0.5);
  }
  colour.rgb = mix(colour.rgb, uGround, ash);
  float size = matter.z * 2.0 * aBody.z * (1.0 + aLook.w);
  float radius = 0.5 * uPitch * ${FILL} * sqrt(colour.a) * size;
  float alpha = aBody.w;
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  float reach = uPass == 0 ? radius + 1.0 : max(radius, 0.4 * uPitch) * 4.2;
  if (colour.a <= 0.004 || alpha <= 0.004 || (uPass == 1 && glow < 0.03)) reach = 0.0;
  vec2 centre = uOrigin + (vec2(cell) + 0.5 + aBody.xy) * uPitch;
  vec2 px = centre + corner * reach;
  gl_Position = vec4(px.x / uCanvas.x * 2.0 - 1.0, 1.0 - px.y / uCanvas.y * 2.0, 0.0, 1.0);
  vAt = corner * reach;
  vColour = vec4(colour.rgb, alpha);
  vRadius = radius;
  vGlow = glow;
}`;

const DOTS_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform int uPass;
uniform float uPitch;
in vec2 vAt;
in vec4 vColour;
in float vRadius;
in float vGlow;
out vec4 outColour;
void main() {
  float d = length(vAt);
  if (uPass == 0) {
    float a = clamp(vRadius - d + 0.5, 0.0, 1.0) * vColour.a;
    // A lit dot is a little brighter at its heart, as a lamp is.
    vec3 c = vColour.rgb * (1.0 + 0.5 * vGlow * (1.0 - d / max(vRadius, 1.0)));
    outColour = vec4(c * a, a);
  } else {
    float reach = max(vRadius, 0.4 * uPitch) * 4.2;
    float g = exp(-d * d / (reach * reach) * 5.5) * vGlow * vGlow * vColour.a * 0.5;
    outColour = vec4(vColour.rgb * g, g * 0.35);
  }
}`;

const SPRITE_VERTEX = `#version 300 es
precision highp float;
uniform vec2 uOrigin;
uniform float uPitch;
uniform vec2 uCanvas;
layout(location = 0) in vec4 aPlace;
layout(location = 1) in vec4 aColour;
out vec2 vAt;
out vec4 vColour;
out float vRadius;
out float vGlow;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0;
  float radius = aPlace.z * uPitch;
  float reach = radius * (1.0 + 5.0 * aPlace.w) + 1.0;
  vec2 px = uOrigin + aPlace.xy * uPitch + corner * reach;
  gl_Position = vec4(px.x / uCanvas.x * 2.0 - 1.0, 1.0 - px.y / uCanvas.y * 2.0, 0.0, 1.0);
  vAt = corner * reach;
  vColour = aColour;
  vRadius = radius;
  vGlow = aPlace.w;
}`;

const SPRITE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vAt;
in vec4 vColour;
in float vRadius;
in float vGlow;
out vec4 outColour;
void main() {
  float d = length(vAt);
  float core = clamp(vRadius - d + 0.5, 0.0, 1.0);
  float halo = exp(-d * d / (vRadius * vRadius * (1.0 + 12.0 * vGlow)) * 1.6) * vGlow;
  float a = clamp(core + halo * 0.7, 0.0, 1.0) * vColour.a;
  outColour = vec4(mix(vColour.rgb, vec3(1.0), core * 0.35) * a, a * (core + (1.0 - core) * 0.5));
}`;

function compile(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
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

const MAX_SPRITES = 64;

export class GrainMotor {
  readonly #gl: WebGL2RenderingContext;
  readonly #canvas: HTMLCanvasElement;
  readonly #prelude: string;
  /** A cell's pitch in CSS pixels. */
  readonly #pitch: number;
  readonly #dots: WebGLProgram;
  readonly #sprites: WebGLProgram;
  readonly #painted: { colour: WebGLTexture; matter: WebGLTexture; target: WebGLFramebuffer };
  readonly #paintVao: WebGLVertexArrayObject;
  readonly #dotVao: WebGLVertexArrayObject;
  readonly #spriteVao: WebGLVertexArrayObject;
  readonly #bodyBuffer: WebGLBuffer;
  readonly #lookBuffer: WebGLBuffer;
  readonly #spriteBuffer: WebGLBuffer;
  readonly #programs = new Map<Painter, WebGLProgram>();
  #grid: Grid = { cols: 0, rows: 0 };
  #stage: Stage = { x: 0, y: 0, width: 0, height: 0 };
  #dpr = 1;
  #rest: Float32Array = new Float32Array(0);

  /** Throws where WebGL2 isn't to be had: the caller shows nothing instead. */
  constructor(canvas: HTMLCanvasElement, prelude: string, pitch: number) {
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
    this.#prelude = prelude;
    this.#pitch = pitch;
    this.#dots = compile(gl, DOTS_VERTEX, DOTS_FRAGMENT);
    this.#sprites = compile(gl, SPRITE_VERTEX, SPRITE_FRAGMENT);
    this.#painted = { colour: texture(gl), matter: texture(gl), target: gl.createFramebuffer()! };
    this.#paintVao = gl.createVertexArray()!;
    this.#dotVao = gl.createVertexArray()!;
    this.#spriteVao = gl.createVertexArray()!;
    this.#bodyBuffer = gl.createBuffer()!;
    this.#lookBuffer = gl.createBuffer()!;
    this.#spriteBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.#dotVao);
    for (const [location, buffer] of [
      [0, this.#bodyBuffer],
      [1, this.#lookBuffer],
    ] as const) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(this.#spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#spriteBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_SPRITES * 32, gl.DYNAMIC_DRAW);
    for (const location of [0, 1]) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 4, gl.FLOAT, false, 32, location * 16);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindVertexArray(null);
  }

  get grid(): Grid {
    return this.#grid;
  }

  get pitch(): number {
    return this.#pitch;
  }

  /** Lets the GPU context go. */
  release(): void {
    this.#gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  #program(painter: Painter): WebGLProgram {
    let program = this.#programs.get(painter);
    if (!program) {
      program = compile(
        this.#gl,
        FULLSCREEN,
        PAINT_HEAD + this.#prelude + painter.glsl + PAINT_MAIN,
      );
      this.#programs.set(painter, program);
    }
    return program;
  }

  /** Fits the canvas to its box and the grid to its stage; true when the grid is a new one. */
  fit(stage: Stage): boolean {
    const gl = this.#gl,
      dpr = Math.min(3, window.devicePixelRatio || 1),
      w = Math.round(this.#canvas.clientWidth * dpr),
      h = Math.round(this.#canvas.clientHeight * dpr);
    this.#dpr = dpr;
    this.#stage = stage;
    if (this.#canvas.width !== w || this.#canvas.height !== h) {
      this.#canvas.width = w;
      this.#canvas.height = h;
    }
    const cols = Math.max(1, Math.ceil(stage.width / this.#pitch)),
      rows = Math.max(1, Math.ceil(stage.height / this.#pitch));
    if (cols === this.#grid.cols && rows === this.#grid.rows) return false;
    this.#grid = { cols, rows };
    for (const t of [this.#painted.colour, this.#painted.matter]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#painted.target);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      this.#painted.colour,
      0,
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT1,
      gl.TEXTURE_2D,
      this.#painted.matter,
      0,
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Every grain at home, whole and plain, for a frame with no bodies given.
    const n = cols * rows;
    this.#rest = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      this.#rest[i * 4 + 2] = 1;
      this.#rest[i * 4 + 3] = 1;
    }
    for (const buffer of [this.#bodyBuffer, this.#lookBuffer]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, n * 16, gl.DYNAMIC_DRAW);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#bodyBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.#rest);
    return true;
  }

  /** Paints the scene's cells at time t. */
  paint(painter: Painter, t: number): void {
    const gl = this.#gl,
      program = this.#program(painter),
      { cols, rows } = this.#grid;
    gl.bindVertexArray(this.#paintVao);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#painted.target);
    gl.viewport(0, 0, cols, rows);
    gl.useProgram(program);
    gl.uniform2i(gl.getUniformLocation(program, "uGrid"), cols, rows);
    gl.uniform1f(gl.getUniformLocation(program, "uTime"), t);
    painter.uniforms(gl, program, t, this.#grid);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * The painted cells as they are now, rows from the top, four numbers a cell: its colour and how
   * much is there, or its matter (glow, weight, size).
   */
  read(what: "colour" | "matter"): Uint8Array {
    const gl = this.#gl,
      { cols, rows } = this.#grid;
    const raw = new Uint8Array(cols * rows * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#painted.target);
    gl.readBuffer(what === "colour" ? gl.COLOR_ATTACHMENT0 : gl.COLOR_ATTACHMENT1);
    gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const out = new Uint8Array(raw.length);
    for (let y = 0; y < rows; y++)
      out.set(raw.subarray((rows - 1 - y) * cols * 4, (rows - y) * cols * 4), y * cols * 4);
    return out;
  }

  /**
   * Draws the grains: each cell's dot where its body is (`body`: offset in cells, size, how much
   * shows; `look`: heat, foam, ash, swell), or all at home with none given. `ground` is the page's
   * own colour, which ash turns to.
   */
  present(
    bodies: { readonly body: Float32Array; readonly look: Float32Array } | null,
    sprites: readonly Sprite[],
    ground: readonly [number, number, number],
  ): void {
    const gl = this.#gl,
      { cols, rows } = this.#grid,
      n = cols * rows,
      dpr = this.#dpr;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.#dotVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#bodyBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, bodies?.body ?? this.#rest);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#lookBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, bodies?.look ?? new Float32Array(n * 4));
    const p = this.#dots;
    gl.useProgram(p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.#painted.colour);
    gl.uniform1i(gl.getUniformLocation(p, "uColour"), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.#painted.matter);
    gl.uniform1i(gl.getUniformLocation(p, "uMatter"), 1);
    gl.uniform2i(gl.getUniformLocation(p, "uGrid"), cols, rows);
    const pitch = this.#pitch * dpr;
    // The grid stands in the stage's middle across, from its top.
    const ox = (this.#stage.x + (this.#stage.width - cols * this.#pitch) / 2) * dpr,
      oy = this.#stage.y * dpr;
    gl.uniform2f(gl.getUniformLocation(p, "uOrigin"), ox, oy);
    gl.uniform1f(gl.getUniformLocation(p, "uPitch"), pitch);
    gl.uniform2f(gl.getUniformLocation(p, "uCanvas"), this.#canvas.width, this.#canvas.height);
    gl.uniform3f(gl.getUniformLocation(p, "uGround"), ground[0], ground[1], ground[2]);
    for (const pass of [0, 1]) {
      gl.uniform1i(gl.getUniformLocation(p, "uPass"), pass);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    }
    const shown = sprites.slice(0, MAX_SPRITES);
    if (shown.length > 0) {
      const s = this.#sprites;
      gl.useProgram(s);
      gl.bindVertexArray(this.#spriteVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.#spriteBuffer);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        0,
        new Float32Array(
          shown.flatMap((k) => [k.x, k.y, k.radius, k.glow, k.rgb[0], k.rgb[1], k.rgb[2], k.alpha]),
        ),
      );
      gl.uniform2f(gl.getUniformLocation(s, "uOrigin"), ox, oy);
      gl.uniform1f(gl.getUniformLocation(s, "uPitch"), pitch);
      gl.uniform2f(gl.getUniformLocation(s, "uCanvas"), this.#canvas.width, this.#canvas.height);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shown.length);
    }
    gl.bindVertexArray(null);
  }
}
