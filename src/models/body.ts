import { muscleNames, type Muscle } from '../lib/training.ts';
import { Cloud, repeatable, type Model, type Vec } from './cloud.ts';

/** Part 0 is skin that isn't a muscle on the map. The muscles follow in this order. */
export const bodyParts = Object.keys(muscleNames) as Muscle[];
/** Muscles seen from behind. Everything else is on the front. */
export const behind = new Set<Muscle>(['upper-back', 'lower-back', 'trapezius', 'triceps', 'gluteal', 'hamstring', 'calves']);

/** An egg shape. Measured in cm on someone 180 cm tall who faces +z, with the left half mirrored from the right. */
type Egg = { part: number; at: Vec; size: Vec; /** Which way its long side points, when that isn't up. */ axis?: Vec };

const skin = (at: Vec, size: Vec, axis?: Vec): Egg => ({ part: 0, at, size, axis });
const muscle = (name: Muscle, at: Vec, size: Vec, axis?: Vec): Egg => ({ part: bodyParts.indexOf(name) + 1, at, size, axis });
/** Arms hang a little away from the body, legs stand slightly apart. */
const [upperArm, foreArm]: Vec[] = [[-0.24, 1, 0.02], [-0.2, 1, -0.16]];

const eggs: Egg[] = [
  // Head, hands, joints and feet.
  skin([0, 167, 1], [7.6, 11.5, 9.2]), skin([0, 158.5, 3.5], [5.2, 5, 5.6]),
  skin([0, 126, 0], [15.5, 20, 9]), skin([0, 105, 0], [12.6, 15, 8]), skin([0, 93, 0], [14.6, 9, 9]),
  skin([26.6, 113, -0.4], [4, 4.6, 4.2]), skin([34, 84, 4.6], [2.5, 4.2, 2.9]), skin([35, 77.5, 5.6], [2.3, 6.2, 4]),
  skin([10, 49, 1.4], [5.2, 6, 5.6]), skin([10.8, 28, 0], [3.7, 20, 4.2]), skin([11, 10, -0.6], [3.4, 5, 4.2]), skin([12.2, 4, 5], [4.1, 3.6, 11.5]),
  muscle('neck', [2.4, 153, 0.8], [3.6, 9, 4.8], [-0.12, 1, 0.1]),
  // Shoulders and back.
  muscle('trapezius', [9, 148.5, -3], [3.6, 10.5, 4.2], [-1, 0.42, 0]), muscle('trapezius', [3.6, 138, -8], [4.6, 14, 3.4], [0.16, 1, 0.1]),
  muscle('deltoids', [20.6, 140.5, 0.2], [6.6, 9, 7.2], [-0.42, 1, 0]),
  muscle('upper-back', [9.6, 124, -5.6], [7.4, 16, 5.2], [0.3, 1, 0]), muscle('upper-back', [10.8, 137, -7], [5.6, 6, 3.6]),
  muscle('lower-back', [3.5, 107, -6.6], [3.5, 12.5, 3.4]),
  // Front of the torso.
  muscle('chest', [8, 133, 5.6], [9, 6.6, 5], [0.12, 1, 0]), muscle('chest', [9.6, 137.5, 5], [8.2, 4.6, 4.2], [-0.35, 1, 0]),
  ...[122, 115, 108].map((y) => muscle('abs', [3.4, y, 7.4], [3.3, 3.7, 2.7])), muscle('abs', [3, 97.5, 7], [3.2, 7.6, 2.8], [0.12, 1, 0]),
  muscle('abs', [11, 109, 2.6], [3.8, 12, 5.8], [0.12, 1, 0]),
  // Arms.
  muscle('biceps', [23.6, 125.5, 2.8], [3.9, 9.6, 3.7], upperArm), muscle('triceps', [24.6, 126.5, -2.6], [4.3, 11.5, 4.1], upperArm),
  muscle('forearm', [30, 101, 1.8], [3.9, 11.5, 3.7], foreArm), muscle('forearm', [28.4, 104.5, 1.6], [3.4, 8.5, 3.6], foreArm),
  // Legs.
  muscle('gluteal', [7.4, 92, -6.2], [7.6, 9.4, 6.4]),
  muscle('quadriceps', [9.2, 72, 4.2], [5.2, 20, 4.8], [-0.02, 1, 0.05]), muscle('quadriceps', [13.6, 71, 1.4], [4.2, 19, 5.4], [0.06, 1, 0.04]),
  muscle('quadriceps', [6.9, 60, 3.6], [3.9, 9.4, 4.2], [-0.1, 1, 0]),
  muscle('adductors', [4.7, 77, -0.4], [4.2, 14, 5.6], [-0.1, 1, 0]),
  muscle('hamstring', [7, 68, -4.4], [4, 18.5, 4.6]), muscle('hamstring', [11.9, 68, -4], [4, 18.5, 4.8]),
  muscle('calves', [8.2, 36, -3.4], [3.8, 11.8, 4.4], [0.03, 1, 0]), muscle('calves', [12.8, 37, -3], [3.6, 11, 4.2], [-0.03, 1, 0]),
];

const HEIGHT = 180;
const SCALE = 2.62 / HEIGHT;

const unit = ([x, y, z]: Vec): Vec => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};
const cross = ([a, b, c]: Vec, [x, y, z]: Vec): Vec => [b * z - c * y, c * x - a * z, a * y - b * x];

function build(): Model {
  const shapes = eggs.map(({ part, at, size, axis = [0, 1, 0] }) => {
    const up = unit(axis);
    const right = unit(cross(up, [0, 0, 1]));
    const front = cross(right, up);
    const [a, b, c] = size;
    // Knud Thomsen's formula for the area of an ellipsoid.
    const area = (((a * b) ** 1.6 + (a * c) ** 1.6 + (b * c) ** 1.6) / 3) ** (1 / 1.6);
    return { part, at, size, axes: [right, up, front] as const, area, reach: Math.max(a, b, c) };
  });
  type Shape = (typeof shapes)[number];
  /** How far a point is from the middle, where 1 is the surface. */
  const depthIn = ({ at, size, axes }: Shape, x: number, y: number, z: number) => {
    const [dx, dy, dz] = [x - at[0], y - at[1], z - at[2]];
    let sum = 0;
    for (let i = 0; i < 3; i++) {
      const [ax, ay, az] = axes[i];
      sum += ((dx * ax + dy * ay + dz * az) / size[i]) ** 2;
    }
    return Math.sqrt(sum);
  };
  // Only shapes close enough to touch can cover each other.
  const near = shapes.map((a) => shapes.filter((b) => a !== b && Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) < a.reach + b.reach));

  const cloud = new Cloud();
  const random = repeatable(11);
  const total = shapes.reduce((n, s) => n + s.area, 0);
  while (!cloud.full) {
    let left = random() * total;
    let k = 0;
    while (k < shapes.length - 1 && left > shapes[k].area) left -= shapes[k++].area;
    const { part, at, size, axes } = shapes[k];
    // An even spread over a ball, thinned out where stretching it into an egg would crowd the points.
    const h = random() * 2 - 1;
    const turn = random() * Math.PI * 2;
    const flat = Math.sqrt(1 - h * h);
    const u = [flat * Math.cos(turn), h, flat * Math.sin(turn)];
    const slope = Math.hypot(u[0] / size[0], u[1] / size[1], u[2] / size[2]);
    if (random() > slope * Math.min(...size)) continue;
    const place = [0, 1, 2].map((i) => at[i] + axes.reduce((n, axis, j) => n + axis[i] * u[j] * size[j], 0));
    let x = place[0];
    const [, y, z] = place;
    if (x < 0) {
      if (at[0] > 0) continue; // Past the middle, where the other half begins.
      x = -x;
    }
    let gap = 1;
    for (const other of near[k]) {
      gap = Math.min(gap, depthIn(other, x, y, z) - 1);
      if (gap < 0) break;
    }
    if (gap < 0) continue;
    const normal = [0, 1, 2].map((i) => axes.reduce((n, axis, j) => n + (axis[i] * u[j]) / size[j], 0) / slope);
    if (place[0] < 0) normal[0] = -normal[0];
    // Muscles darken towards their edges, which draws the lines between them.
    const edge = Math.min(gap / 0.22, 1);
    const bright = (0.5 + random() * 0.5) * (part ? 0.35 + 0.65 * edge : 0.6);
    const [px, py, pz] = [x * SCALE, (y - HEIGHT / 2) * SCALE, z * SCALE];
    cloud.add(px, py, pz, bright, normal[0], normal[1], normal[2], part);
    cloud.add(-px, py, pz, bright, -normal[0], normal[1], normal[2], part);
  }
  return { key: 'body', points: cloud.points, solid: true };
}

let made: Model | undefined;
export const body = () => (made ??= build());
