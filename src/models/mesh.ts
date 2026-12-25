// 3D models are meshes of small triangles. Pure maths, so it can be tested in Node. The inner loops use plain numbers
// instead of arrays and closures, which take many times longer on a phone.

/** Numbers per corner: x, y, z, part, then which way it faces and how much light reaches it, then `edge`, `u`, its finish and `v`. */
export const STRIDE = 12;
export type Vec = readonly [x: number, y: number, z: number];

/** What a surface is made of, which decides how light plays on it. */
export const finishes = { skin: 0, /** `edge` is the distance to the next muscle and `u` counts its fibres. */ muscle: 1, metal: 2, /** Metal with a raised diamond grip, laid out by `u` and `v`. */ grip: 3, rubber: 4, paint: 5 } as const;

export type Model = {
  /** Two models with the same key are the same. */
  key: string;
  corners: Float32Array;
  /** Three corners for every triangle. */
  faces: Uint16Array;
  /** Tips the model over a little, for things that look flat when upright. */
  lean?: boolean;
};

/** A corner of an outline: how far along the axis, how far from it, how round the corner is, and how much light gets there. */
export type Bend = [along: number, radius: number, round?: number, open?: number];
/** A cross-section, step by step: where each step is, which way it faces, how far that side lies from the middle, and the angle. */
type Section = { x: number; y: number; nx: number; ny: number; far: number; around: number }[];

const TURN = Math.PI * 2;
export const circle = (steps: number): Section => Array.from({ length: steps + 1 }, (_, i) => {
  const around = (i / steps) * TURN;
  const x = Math.cos(around);
  const y = Math.sin(around);
  return { x, y, nx: x, ny: y, far: 1, around };
});

/** Six flat sides, one of them at the bottom, with rounded corners. Its corners are 1 from the middle. */
export const hexagon = (round = 0.16): Section => {
  const steps: Section = [];
  const inner = 1 - round / Math.cos(Math.PI / 6);
  for (let corner = 0; corner <= 6; corner++) {
    const middle = (corner * Math.PI) / 3;
    // The last corner only closes the loop.
    for (let k = 0; k <= (corner === 6 ? 0 : 3); k++) {
      const a = middle + ((k / 3 - 0.5) * Math.PI) / 3;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      const x = Math.cos(middle) * inner + nx * round;
      const y = Math.sin(middle) * inner + ny * round;
      steps.push({ x, y, nx, ny, far: x * nx + y * ny, around: Math.atan2(y, x) + (corner === 6 ? TURN : 0) });
    }
  }
  return steps;
};

/** A ring of an outline, with which way it faces along the axis (`a`) and away from it (`n`). */
type Ring = { along: number; radius: number; a: number; n: number; open: number };

const EIGHTHS = circle(8);

/** Collects triangles. `part` and `finish` apply to whatever is added next. */
export class Shape {
  part = 0;
  finish: keyof typeof finishes = 'metal';
  /** Swaps left and right, to build a pair of things once. */
  mirror = false;
  private corners = new Float32Array(4096 * STRIDE);
  private size = 0;
  private readonly faces: number[] = [];

  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, open: number, u = 0, v = 0) {
    let at = this.size * STRIDE;
    if (at === this.corners.length) {
      const bigger = new Float32Array(at * 2);
      bigger.set(this.corners);
      this.corners = bigger;
    }
    const c = this.corners;
    const s = this.mirror ? -1 : 1;
    c[at++] = x * s; c[at++] = y; c[at++] = z; c[at++] = this.part;
    c[at++] = nx * s; c[at++] = ny; c[at++] = nz; c[at++] = open;
    c[at++] = 9; c[at++] = u; c[at++] = finishes[this.finish]; c[at] = v;
    this.size++;
  }

  /** Joins the corners added last, which came row by row, into a sheet. */
  private weave(rows: number, columns: number) {
    let at = this.size - rows * columns;
    const { faces } = this;
    for (let r = 1; r < rows; r++, at++) {
      for (let c = 1; c < columns; c++, at++) faces.push(at, at + 1, at + columns, at + 1, at + columns + 1, at + columns);
    }
  }

  /** Runs an outline around an axis, as on a lathe. The cross-section doesn't have to be round. `cuts` are places along the axis where the part changes. */
  turn(outline: Bend[], section: Section, { axis = 'x', cuts = [], partAt }: { axis?: 'x' | 'y'; cuts?: number[]; partAt?: (along: number) => number } = {}) {
    // Which way each straight piece faces.
    const facing = outline.slice(1).map(([a, r], i) => {
      const [da, dr] = [a - outline[i][0], r - outline[i][1]];
      const l = Math.hypot(da, dr) || 1;
      return { a: -dr / l, n: da / l };
    });
    const strips: Ring[][] = [[]];
    outline.forEach(([along, radius, round = 0, open = 1], i) => {
      const [before, after] = [facing[i - 1], facing[i]];
      const strip = strips[strips.length - 1];
      if (!before || !after) return void strip.push({ along, radius, ...(before ?? after), open });
      if (!round) {
        // A sharp corner: each side keeps its own shading.
        strip.push({ along, radius, ...before, open });
        return void strips.push([{ along, radius, ...after, open }]);
      }
      const reach = ([a, r]: Bend) => {
        const l = Math.hypot(a - along, r - radius) || 1;
        const t = Math.min(round, l * 0.49) / l;
        return [along + (a - along) * t, radius + (r - radius) * t];
      };
      const [from, to] = [reach(outline[i - 1]), reach(outline[i + 1])];
      const steps = Math.max(2, Math.round(Math.acos(Math.max(-1, Math.min(1, before.a * after.a + before.n * after.n))) / 0.45));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        const bend = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c;
        const [a, n] = [before.a * (1 - t) + after.a * t, before.n * (1 - t) + after.n * t];
        const l = Math.hypot(a, n) || 1;
        strip.push({ along: bend(from[0], along, to[0]), radius: bend(from[1], radius, to[1]), a: a / l, n: n / l, open });
      }
    });
    for (const strip of strips) {
      let piece = [strip[0]];
      for (let i = 1; i < strip.length; i++) {
        const [from, to] = [strip[i - 1], strip[i]];
        const between = cuts.map((c) => (c - from.along) / (to.along - from.along)).filter((t) => t > 0.001 && t < 0.999).sort((x, y) => x - y);
        for (const t of between) {
          const mix = (key: keyof Ring) => from[key] + (to[key] - from[key]) * t;
          const cut = { along: mix('along'), radius: mix('radius'), a: mix('a'), n: mix('n'), open: mix('open') };
          this.spin([...piece, cut], section, axis, partAt);
          piece = [cut];
        }
        piece.push(to);
      }
      this.spin(piece, section, axis, partAt);
    }
  }

  private spin(rings: Ring[], section: Section, axis: 'x' | 'y', partAt?: (along: number) => number) {
    if (partAt) this.part = partAt((rings[0].along + rings[1].along) / 2);
    for (const { along, radius, a, n, open } of rings) {
      for (let i = 0; i < section.length; i++) {
        const s = section[i];
        const over = a * s.far;
        const l = Math.sqrt(over * over + n * n) || 1;
        if (axis === 'x') this.corner(along, s.y * radius, s.x * radius, over / l, (s.ny * n) / l, (s.nx * n) / l, open, s.around * radius, along);
        else this.corner(s.y * radius, along, s.x * radius, (s.ny * n) / l, over / l, (s.nx * n) / l, open);
      }
    }
    this.weave(rings.length, section.length);
  }

  /** Any smooth sheet, given where each of its corners is. It works out for itself which way it faces. */
  sheet(rows: number, columns: number, at: (row: number, column: number) => Vec, open: (row: number, column: number) => number, partAt: (y: number) => number) {
    const step = 0.01;
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= columns; c++) {
        const here = at(r, c);
        const [e, w, n, s] = [at(r, c + step), at(r, c - step), at(r + step, c), at(r - step, c)];
        const [ax, ay, az] = [e[0] - w[0], e[1] - w[1], e[2] - w[2]];
        const [bx, by, bz] = [n[0] - s[0], n[1] - s[1], n[2] - s[2]];
        const [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
        const l = Math.hypot(nx, ny, nz);
        this.part = partAt(here[1]);
        this.corner(here[0], here[1], here[2], nx / l, ny / l, nz / l, open(r, c));
      }
    }
    this.weave(rows + 1, columns + 1);
  }

  /** A bent rod in the plane that faces us, through places given with their thickness. */
  rod(places: [x: number, y: number, thick: number][], section: Section, partAt: (y: number) => number) {
    places.forEach(([x, y, thick], i) => {
      const [before, after] = [places[Math.max(i - 1, 0)], places[Math.min(i + 1, places.length - 1)]];
      const l = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      const nx = (after[1] - before[1]) / l;
      const ny = -(after[0] - before[0]) / l;
      this.part = partAt(y);
      for (const s of section) this.corner(x + nx * s.x * thick, y + ny * s.x * thick, s.y * thick, nx * s.x, ny * s.x, s.y, 1);
    });
    this.weave(places.length, section.length);
  }

  ball(x: number, y: number, radius: number, section: Section, partAt: (y: number) => number) {
    const rows = 9;
    for (let r = 0; r <= rows; r++) {
      const up = Math.cos((r / rows) * Math.PI);
      const out = Math.sin((r / rows) * Math.PI);
      this.part = partAt(y + up * radius);
      for (const s of section) this.corner(x + s.x * out * radius, y + up * radius, s.y * out * radius, s.x * out, up, s.y * out, 1);
    }
    this.weave(rows + 1, section.length);
  }

  /** A small raised dot at a place, facing `(ox, oy, oz)`, which must be 1 long. */
  dot(x: number, y: number, z: number, ox: number, oy: number, oz: number, radius: number, height: number) {
    // Two directions along the surface.
    const l = Math.hypot(ox, oz) || 1;
    const sx = oz / l;
    const sz = -ox / l;
    const [ux, uy, uz] = [oy * sz, oz * sx - ox * sz, -oy * sx];
    for (let ring = 0; ring < 3; ring++) {
      const r = ring === 0 ? radius : ring === 1 ? radius * 0.78 : 0;
      const h = ring === 0 ? 0 : ring === 1 ? height : height * 1.1;
      const flat = ring === 0 ? 0.24 : ring === 1 ? 0.98 : 1;
      const slope = Math.sqrt(1 - flat * flat);
      for (let i = 0; i <= 8; i++) {
        const cos = EIGHTHS[i].x;
        const sin = EIGHTHS[i].y;
        const dx = sx * cos + ux * sin;
        const dy = uy * sin;
        const dz = sz * cos + uz * sin;
        this.corner(x + dx * r + ox * h, y + dy * r + oy * h, z + dz * r + oz * h, dx * slope + ox * flat, dy * slope + oy * flat, dz * slope + oz * flat, 1);
      }
    }
    this.weave(3, 9);
  }

  /** Raised lettering. `place` says where on the model a spot of the text goes, and `lift` how far it stands out. */
  print(strokes: (readonly [x: number, y: number])[][], half: number, lift: number, place: (x: number, y: number, up: number) => Vec) {
    // Across a stroke: how far out, how high, and how much it faces up. The edges slope.
    const profile = [[-1, 0, 0.3], [-0.8, 1, 1], [0.8, 1, 1], [1, 0, 0.3]];
    const step = 1e-4;
    const towards = (from: Vec, to: Vec): Vec => {
      const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
      const l = Math.hypot(d[0], d[1], d[2]);
      return [d[0] / l, d[1] / l, d[2] / l];
    };
    for (const points of strokes) {
      const last = points.length - 1;
      const loop = Math.hypot(points[0][0] - points[last][0], points[0][1] - points[last][1]) < 1e-6;
      // `end` is -1 or 1 where a stroke slopes down to its start or its end.
      const row = (x: number, y: number, tx: number, ty: number, end: number) => {
        const here = place(x, y, 0);
        const up = towards(here, place(x, y, step));
        const side = towards(here, place(x - ty * step, y + tx * step, 0));
        const along = towards(here, place(x + tx * step, y + ty * step, 0));
        for (const [out, high, flat] of profile) {
          const [x1, y1, z1] = place(x - ty * out * half, y + tx * out * half, end ? 0 : high * lift);
          const [facing, other, sign] = end ? [0.3, along, end] : [flat, side, Math.sign(out)];
          const slope = Math.sqrt(1 - facing * facing) * sign;
          this.corner(x1, y1, z1, up[0] * facing + other[0] * slope, up[1] * facing + other[1] * slope, up[2] * facing + other[2] * slope, 1);
        }
      };
      let rows = 0;
      points.forEach(([x, y], i) => {
        const before = points[i ? i - 1 : loop ? last - 1 : 0];
        const after = points[i < last ? i + 1 : loop ? 1 : last];
        const l = Math.hypot(after[0] - before[0], after[1] - before[1]);
        const [tx, ty] = [(after[0] - before[0]) / l, (after[1] - before[1]) / l];
        const end = loop ? 0 : i === 0 ? -1 : i === last ? 1 : 0;
        const inside = half * 0.2 * end;
        if (end < 0) row(x, y, tx, ty, end);
        row(x - tx * inside, y - ty * inside, tx, ty, 0);
        if (end > 0) row(x, y, tx, ty, end);
        rows += end ? 2 : 1;
      });
      this.weave(rows, profile.length);
    }
  }

  /** One flat triangle. */
  facet(a: Vec, b: Vec, c: Vec) {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(nx, ny, nz);
    this.faces.push(this.size, this.size + 1, this.size + 2);
    for (const [x, y, z] of [a, b, c]) this.corner(x, y, z, nx / l, ny / l, nz / l, 1);
  }

  done(key: string, lean = false): Model {
    return { key, corners: this.corners.slice(0, this.size * STRIDE), faces: new Uint16Array(this.faces), lean };
  }
}

/** The app's logo: a W made of dots, 1 apart, with its middle at 0. */
export const logo: [x: number, y: number][] = ['#...#', '#...#', '#.#.#', '#.#.#', '.#.#.']
  .flatMap((row, r) => [...row].flatMap((c, i): [number, number][] => (c === '#' ? [[i - 2, 2 - r]] : [])));

/** Numbers per speck: x, y, z, part, then which way it faces and how much light reaches it. */
export const SPECK = 8;
/** Every model turns into the same number of specks, so one can flow into another. */
export const SPECKS = 6000;
/** Specks spread evenly over a model, from which it gathers itself. */
export function specks({ corners, faces }: Model): Float32Array {
  const out = new Float32Array(SPECKS * SPECK);
  // The same numbers every time, so a model never looks different between visits.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const count = faces.length / 3;
  const totals = new Float32Array(count);
  let total = 0;
  for (let f = 0; f < count; f++) {
    const a = faces[f * 3] * STRIDE;
    const b = faces[f * 3 + 1] * STRIDE;
    const c = faces[f * 3 + 2] * STRIDE;
    const ax = corners[a];
    const ay = corners[a + 1];
    const az = corners[a + 2];
    const ux = corners[b] - ax;
    const uy = corners[b + 1] - ay;
    const uz = corners[b + 2] - az;
    const vx = corners[c] - ax;
    const vy = corners[c + 1] - ay;
    const vz = corners[c + 2] - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    total += Math.sqrt(nx * nx + ny * ny + nz * nz);
    totals[f] = total;
  }
  let f = 0;
  for (let i = 0; i < SPECKS; i++) {
    const wanted = ((i + random()) / SPECKS) * total;
    while (f < count - 1 && totals[f] < wanted) f++;
    const s = Math.sqrt(random());
    const t = random();
    const kb = s * (1 - t);
    const kc = s * t;
    const ka = 1 - s;
    const a = faces[f * 3] * STRIDE;
    const b = faces[f * 3 + 1] * STRIDE;
    const c = faces[f * 3 + 2] * STRIDE;
    const at = i * SPECK;
    for (let k = 0; k < SPECK; k++) out[at + k] = corners[a + k] * ka + corners[b + k] * kb + corners[c + k] * kc;
    out[at + 3] = corners[a + 3];
  }
  return out;
}
