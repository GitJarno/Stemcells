// How a koi gets somewhere: it swims. It has a heading it can only turn so fast and a pace it
// gathers and loses, so when it is called it turns, darts and glides in on a curve, and its body
// lies along the water it actually swam. Pure: the same steps give the same swim.

export interface Swimmer {
  x: number;
  y: number;
  /** Which way it points, and how fast that is turning (radians, radians a second). */
  heading: number;
  turning: number;
  /** Its pace, cells a second. */
  speed: number;
  /** Its tail's beat, which quickens with its pace. */
  beat: number;
  /** Where its head has been, newest first, as x then y. */
  readonly trail: number[];
}

/** A koi's paces, in its own lengths a second, and how sharply it can turn. */
export const SWIM = {
  /** It never stops: this is its drift. */
  least: 0.1,
  cruise: 0.85,
  dart: 2.6,
  /** Radians a second it can turn at a cruise; called, it turns harder. */
  turn: 2.3,
} as const;

const TRAIL_STEP = 0.25;

/** A koi at a place, heading a way, its body straight behind it. */
export function swimmerAt(x: number, y: number, heading: number, len: number): Swimmer {
  const trail: number[] = [];
  for (let d = 0; d <= len * 1.4; d += TRAIL_STEP)
    trail.push(x - Math.cos(heading) * d, y - Math.sin(heading) * d);
  return { x, y, heading, turning: 0, speed: len * SWIM.least, beat: 0, trail };
}

const turnTo = (from: number, to: number): number => {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
};

/**
 * One step of the swim toward a place. `urgency` is how much it is called, 0 to 1: unhurried it
 * cruises after the place; called and far off it darts. It slows as it nears, and turns no faster
 * than a koi can, so it arrives on a curve.
 */
export function swims(
  s: Swimmer,
  target: readonly [number, number],
  urgency: number,
  len: number,
  dt: number,
): void {
  const dx = target[0] - s.x,
    dy = target[1] - s.y,
    far = Math.hypot(dx, dy);
  const most = len * (SWIM.cruise + (SWIM.dart - SWIM.cruise) * urgency);
  // Facing the wrong way it holds back until it has turned, as a fish does.
  const off = far > 1e-3 ? Math.abs(turnTo(s.heading, Math.atan2(dy, dx))) : 0;
  const want = Math.max(len * SWIM.least, Math.min(most, far * 1.7) * (1 - 0.55 * (off / Math.PI)));
  // Quick to gather pace, slow to lose it: a dart, then a glide.
  s.speed += (want - s.speed) * (1 - Math.exp(-dt * (want > s.speed ? 3.4 : 1.3)));
  if (far > 1e-3) {
    const hardest = SWIM.turn * (1 + 0.8 * urgency);
    const wanted = Math.max(-hardest, Math.min(hardest, turnTo(s.heading, Math.atan2(dy, dx)) * 4));
    s.turning += (wanted - s.turning) * (1 - Math.exp(-dt * 7));
  }
  s.heading += s.turning * dt;
  s.x += Math.cos(s.heading) * s.speed * dt;
  s.y += Math.sin(s.heading) * s.speed * dt;
  s.beat += dt * (2.6 + 7.5 * (s.speed / len));
  if (Math.hypot(s.x - s.trail[0]!, s.y - s.trail[1]!) >= TRAIL_STEP) {
    s.trail.unshift(s.x, s.y);
    const keep = Math.ceil((len * 1.6) / TRAIL_STEP) * 2;
    if (s.trail.length > keep) s.trail.length = keep;
  }
}

/** Something falls near it: it turns from it and darts. */
export function startles(s: Swimmer, from: readonly [number, number], len: number): void {
  const away = Math.atan2(s.y - from[1], s.x - from[0]);
  s.turning = Math.sign(turnTo(s.heading, away) || 1) * SWIM.turn * 2.2;
  s.speed = Math.max(s.speed, len * SWIM.dart * 0.8);
}

/**
 * Its spine, head first: points a fixed length apart along the water it swam, so its body bends
 * through every turn it made; its tail swings with its beat, harder the faster it goes.
 */
export function spineOf(s: Swimmer, len: number, half: number, points: number): [number, number][] {
  const n = points - 1,
    seg = len / n;
  const pts: [number, number][] = [[s.x, s.y]];
  let px = s.x,
    py = s.y,
    walked = 0;
  for (let k = 0; k < s.trail.length && pts.length <= n; k += 2) {
    let qx = s.trail[k]!,
      qy = s.trail[k + 1]!,
      d = Math.hypot(qx - px, qy - py);
    while (walked + d >= seg && d > 0 && pts.length <= n) {
      const f = (seg - walked) / d;
      px += (qx - px) * f;
      py += (qy - py) * f;
      pts.push([px, py]);
      d = Math.hypot(qx - px, qy - py);
      walked = 0;
    }
    walked += d;
    px = qx;
    py = qy;
  }
  while (pts.length <= n) {
    const a = pts[pts.length - 1]!,
      b = pts[pts.length - 2] ?? [a[0] + Math.cos(s.heading), a[1] + Math.sin(s.heading)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    pts.push([a[0] - ((b[0] - a[0]) / l) * seg, a[1] - ((b[1] - a[1]) / l) * seg]);
  }
  const swing = half * (0.26 + 0.22 * Math.min(1, s.speed / (len * SWIM.cruise)));
  return pts.map((p, k) => {
    if (k === 0) return p;
    const a = pts[k - 1]!,
      dx = a[0] - p[0],
      dy = a[1] - p[1],
      l = Math.hypot(dx, dy) || 1;
    const w = Math.sin(s.beat - k * 0.42) * swing * (k / n) ** 1.6;
    return [p[0] - (dy / l) * w, p[1] + (dx / l) * w];
  });
}

/** A line from (ax, ay) to (bx, by): a fin or a lobe of the tail. */
export type Stroke = [number, number, number, number];

/**
 * Its fins and tail off its spine: a paddle either side behind the head, sculling out of step and
 * swept back as it speeds, and a forked tail the body's swing carries.
 */
export function finsOf(
  S: readonly [number, number][],
  s: Swimmer,
  len: number,
  half: number,
): Stroke[] {
  const unit = (x: number, y: number): [number, number] => {
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const [a, b] = [S[4]!, S[5]!];
  const [fx, fy] = unit(a[0] - b[0], a[1] - b[1]);
  const root: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const fast = Math.min(1, s.speed / (len * SWIM.dart));
  const fins = [1, -1].map((side): Stroke => {
    const [nx, ny] = [-fy * side, fx * side];
    const sweep = 0.75 + 0.55 * fast + 0.3 * Math.sin(s.beat * 0.8 + side * 1.3) * (1 - fast);
    const [dx, dy] = unit(
      nx * Math.cos(sweep) - fx * Math.sin(sweep),
      ny * Math.cos(sweep) - fy * Math.sin(sweep),
    );
    const [ax, ay] = [root[0] + nx * half * 0.8, root[1] + ny * half * 0.8];
    return [ax, ay, ax + dx * half * 0.85, ay + dy * half * 0.85];
  });
  const end = S.length - 1;
  const base = S[end - 2]!;
  const [bx, by] = unit(S[end]![0] - S[end - 3]![0], S[end]![1] - S[end - 3]![1]);
  const lobes = [0.42, -0.42].map((turn): Stroke => {
    const [dx, dy] = [
      bx * Math.cos(turn) - by * Math.sin(turn),
      bx * Math.sin(turn) + by * Math.cos(turn),
    ];
    return [base[0], base[1], base[0] + dx * len * 0.22, base[1] + dy * len * 0.22];
  });
  return [...fins, ...lobes];
}

/** Eyes either side of a head, a little back from its tip. */
export function eyesOf(
  S: readonly [number, number][],
  len: number,
  half: number,
): [number, number][] {
  const [hx, hy] = S[0]!,
    [nx, ny] = S[2]!,
    l = Math.hypot(hx - nx, hy - ny) || 1,
    ux = (hx - nx) / l,
    uy = (hy - ny) / l;
  const bx = hx - ux * len * 0.08,
    by = hy - uy * len * 0.08,
    w = half * 0.58;
  return [
    [bx - uy * w, by + ux * w],
    [bx + uy * w, by - ux * w],
  ];
}
