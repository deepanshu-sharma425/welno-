// 3D models are clouds of points on a surface. Pure maths, so it can be tested in Node.

/** Numbers per point: x, y, z, brightness, then which way the surface faces, then which part it belongs to. */
export const STRIDE = 8;
/** Every model has the same number of points, so one can turn into another. */
export const COUNT = 9000;
export type Vec = readonly [x: number, y: number, z: number];

export type Model = {
  /** Two models with the same key are the same. */
  key: string;
  points: Float32Array;
  /** Tips the model over a little, for things that look flat when upright. */
  lean?: boolean;
  /** Hides the far side, for solid things. Without it the model is see-through. */
  solid?: boolean;
};

/** The same numbers every time, so a model never flickers between visits. */
export function repeatable(seed = 7) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** Collects points until there are enough. */
export class Cloud {
  readonly points = new Float32Array(COUNT * STRIDE);
  size = 0;
  get full() {
    return this.size >= COUNT;
  }
  add(x: number, y: number, z: number, bright: number, nx = 0, ny = 0, nz = 0, part = 0) {
    if (this.full) return;
    const at = this.size++ * STRIDE;
    const p = this.points;
    p[at] = x; p[at + 1] = y; p[at + 2] = z; p[at + 3] = bright;
    p[at + 4] = nx; p[at + 5] = ny; p[at + 6] = nz; p[at + 7] = part;
  }
}

type Outline = [along: number, radius: number][];
/** Picks spots on an outline spun around an axis, spread evenly over its surface. Gives the place along, the radius and the slope. */
export function lathe(outline: Outline, random: () => number) {
  const areas = outline.slice(1).map(([a, r], i) => Math.hypot(a - outline[i][0], r - outline[i][1]) * ((r + outline[i][1]) / 2 + 0.01));
  const total = areas.reduce((a, b) => a + b, 0);
  return {
    total,
    pick() {
      let left = random() * total;
      let k = 0;
      while (k < areas.length - 1 && left > areas[k]) left -= areas[k++];
      const t = random();
      const [[a0, r0], [a1, r1]] = [outline[k], outline[k + 1]];
      const length = Math.hypot(a1 - a0, r1 - r0) || 1;
      // Outwards is at right angles to the outline.
      return { along: a0 + (a1 - a0) * t, radius: r0 + (r1 - r0) * t, out: (a1 - a0) / length, up: -(r1 - r0) / length };
    },
  };
}
