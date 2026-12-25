import { Cloud, COUNT, lathe, repeatable, type Model } from './cloud.ts';

/** The trophy fills in this many levels, from the foot up. Part n is the nth level. */
export const LEVELS = 15;
const [BOTTOM, TOP] = [-1.1, 1.1];
const levelAt = (y: number) => Math.min(Math.max(Math.floor(((y - BOTTOM) / (TOP - BOTTOM)) * LEVELS), 0), LEVELS - 1);

function build(): Model {
  const cloud = new Cloud();
  const random = repeatable();
  const cup = lathe([
    [BOTTOM, 0], [BOTTOM, 0.55], [-0.86, 0.55], [-0.84, 0.44], [-0.68, 0.42], [-0.62, 0.2], [-0.4, 0.1], [-0.26, 0.09], [-0.2, 0.16], [-0.14, 0.09],
    [-0.04, 0.14], [0.08, 0.36], [0.3, 0.55], [0.6, 0.66], [0.96, 0.7], [1.04, 0.75], [TOP, 0.74], [TOP, 0.66], [0.9, 0.62],
  ], random);
  const rims: [number, number][] = [[BOTTOM + 0.02, 0.55], [-0.86, 0.55], [-0.69, 0.42], [-0.2, 0.16], [1.04, 0.75], [TOP, 0.72]];
  const HANDLES = 1700;
  while (cloud.size < COUNT - HANDLES) {
    const angle = random() * Math.PI * 2;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    if (random() < 0.2) {
      const [y, r] = rims[Math.floor(random() * rims.length)];
      cloud.add(r * c, y, r * s, 0.75 + random() * 0.25, c, 0, s, levelAt(y));
      continue;
    }
    const { along, radius, out, up } = cup.pick();
    cloud.add(radius * c, along, radius * s, 0.3 + random() ** 2 * 0.55, out * c, up, out * s, levelAt(along));
  }
  // Two handles: bent tubes from the rim down to the bowl.
  while (!cloud.full) {
    const side = random() < 0.5 ? -1 : 1;
    const t = -2 + random() * 3.5;
    const around = random() * Math.PI * 2;
    const [ox, oy] = [Math.cos(t), Math.sin(t)];
    const tube = 0.055;
    const out = Math.cos(around);
    const x = 0.62 + ox * (0.36 + tube * out);
    const y = 0.5 + oy * (0.36 + tube * out);
    cloud.add(x * side, y, tube * Math.sin(around), 0.45 + random() * 0.5, ox * out * side, oy * out, Math.sin(around), levelAt(y));
  }
  return { key: 'trophy', points: cloud.points, solid: true };
}

let made: Model | undefined;
export const trophy = () => (made ??= build());

/** Tonnes to lift in total for each trophy. */
const goals = [1, 2.5, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000];
/** The trophy being filled now. Each one starts from the last, so it always begins empty. */
export function nextTrophy(liftedKg: number) {
  const won = goals.filter((t) => liftedKg >= t * 1000).length;
  const from = won ? goals[won - 1] * 1000 : 0;
  const to = goals[won] === undefined ? null : goals[won] * 1000;
  return { won, from, to, progress: to === null ? 1 : (liftedKg - from) / (to - from) };
}
