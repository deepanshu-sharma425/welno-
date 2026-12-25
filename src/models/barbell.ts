import { circle, dotted, Shape, type Bend, type Model } from './mesh.ts';

const LB = 2.20462;
type Plate = { /** In its own unit. */ weight: number; radius: number; thick: number; color: string };
type Rack = { bar: number; plates: Plate[] };
/** The colours competition plates come in, so a loaded bar reads at a glance. */
const [red, blue, yellow, green, white, grey] = ['#F0322B', '#4C93FF', '#F5C518', '#35C26B', '#F4F4F4', '#A8A8A8'];
export const racks: Record<'kg' | 'lb', Rack> = {
  kg: {
    bar: 20,
    plates: [
      { weight: 25, radius: 0.58, thick: 0.095, color: red }, { weight: 20, radius: 0.58, thick: 0.085, color: blue }, { weight: 15, radius: 0.53, thick: 0.075, color: yellow },
      { weight: 10, radius: 0.46, thick: 0.065, color: green }, { weight: 5, radius: 0.36, thick: 0.055, color: white },
      { weight: 2.5, radius: 0.28, thick: 0.045, color: red }, { weight: 1.25, radius: 0.22, thick: 0.035, color: grey },
    ],
  },
  lb: {
    bar: 45,
    plates: [
      { weight: 45, radius: 0.58, thick: 0.095, color: blue }, { weight: 35, radius: 0.53, thick: 0.08, color: yellow }, { weight: 25, radius: 0.48, thick: 0.07, color: green },
      { weight: 10, radius: 0.36, thick: 0.055, color: white }, { weight: 5, radius: 0.28, thick: 0.045, color: red }, { weight: 2.5, radius: 0.22, thick: 0.035, color: grey },
    ],
  },
};

export type Loading = { /** Weights on each side, heaviest first. */ side: number[]; /** What the bar comes to with them on. */ total: number };
/** The plates that get closest to a weight without going over it. */
export function loadBar(kg: number, unit: 'kg' | 'lb'): Loading {
  const { bar, plates } = racks[unit];
  // Weights are stored in kg, so 135 lb arrives as 134.99.
  let left = ((unit === 'kg' ? kg : kg * LB) - bar) / 2 + 0.02;
  const side: number[] = [];
  for (const { weight } of plates) {
    while (left >= weight) {
      side.push(weight);
      left -= weight;
    }
  }
  return { side, total: bar + side.reduce((a, b) => a + b, 0) * 2 };
}

/** Parts after the plates: numbers printed in white, and in black on white plates. */
const [WHITE, BLACK] = [8, 9];
export const barbellPaint = (unit: 'kg' | 'lb') => {
  const paint = Array.from({ length: 10 }, () => ({ color: '#DCDFE2' }));
  racks[unit].plates.forEach((p, i) => (paint[i + 1] = { color: p.color }));
  paint[WHITE] = { color: '#FFFFFF' };
  paint[BLACK] = { color: '#101010' };
  return paint;
};

const SLEEVE = 0.6;
const END = 1.34;
/** A bar along x with real plates on both ends. Part 0 is steel, and part n is the rack's nth plate. */
export function barbell({ side }: Loading, unit: 'kg' | 'lb'): Model {
  const { plates } = racks[unit];
  const stack: { x: number; plate: Plate; part: number }[] = [];
  let x = SLEEVE + 0.05;
  for (const weight of side) {
    const part = plates.findIndex((p) => p.weight === weight);
    const plate = plates[part];
    // Anything that wouldn't fit on the sleeve is left off the drawing.
    if (x + plate.thick > END) break;
    stack.push({ x, plate, part: part + 1 });
    x += plate.thick + 0.006;
  }

  const shape = new Shape();
  const [thin, round, wide] = [circle(16), circle(28), circle(52)];
  const BAR = 0.036;
  for (const mirror of [false, true]) {
    shape.mirror = mirror;
    shape.part = 0;
    // The bar, with grip where hands go and smooth rings that mark the spots.
    shape.finish = 'grip';
    shape.turn([[0, BAR], [0.1, BAR]], thin);
    shape.turn([[0.18, BAR], [0.36, BAR]], thin);
    shape.turn([[0.375, BAR], [0.54, BAR]], thin);
    shape.finish = 'metal';
    shape.turn([[0.1, BAR], [0.18, BAR]], thin);
    shape.turn([[0.36, BAR, 0, 0.8], [0.3625, BAR * 0.9], [0.3725, BAR * 0.9], [0.375, BAR]], thin);
    shape.turn([[0.54, BAR], [SLEEVE - 0.03, BAR, 0, 0.5]], thin);
    // The collar that plates rest against, then the sleeve they slide on.
    shape.turn([[SLEEVE - 0.035, BAR, 0, 0.5], [SLEEVE - 0.035, 0.066, 0.006], [SLEEVE - 0.012, 0.07, 0.004], [SLEEVE - 0.012, 0.098, 0.008], [SLEEVE + 0.028, 0.098, 0.008], [SLEEVE + 0.028, 0.062, 0.004, 0.6],
      [END - 0.05, 0.062, 0.004], [END - 0.046, 0.057, 0.002, 0.7], [END - 0.036, 0.057, 0.002, 0.7], [END - 0.032, 0.062, 0.004], [END, 0.062, 0.012], [END, 0.034, 0.004], [END - 0.01, 0.03, 0.004, 0.6], [END - 0.01, 0]], round);

    stack.forEach(({ x: from, plate: { weight, radius: r, thick, color }, part }, i) => {
      const [inner, outer] = [from, from + thick];
      const dip = thick * 0.2;
      const small = r < 0.3;
      // The plates beside it hide what they cover, so only the rim is drawn there.
      const hides = (next?: { plate: Plate }) => !!next && next.plate.radius > r * 0.8;
      const [hidden, covered] = [hides(stack[i - 1]), hides(stack[i + 1])];
      // One face, from the hole to the rim: the hub, a dip, and the raised edge.
      const face = (out: boolean): Bend[] => (out ? [[0, r * 0.7]] : small ? [[0, 0.062, 0, 0.5], [0, r * 0.7, 0.01], [-dip * 0.5, r * 0.76, 0.008, 0.85]]
        : [[0, 0.11], [0, r * 0.34, 0.012], [dip, r * 0.38, 0.012, 0.75], [dip, r * 0.76, 0.012, 0.75], [0, r * 0.8, 0.012]]);
      const edge = thick * 0.28;
      shape.part = part;
      shape.finish = 'rubber';
      shape.turn([...face(hidden).map(([a, ...rest]): Bend => [inner + a, ...rest]), [inner, r - edge * 0.5, edge * 0.7], [inner + edge, r, edge * 0.7], [outer - edge, r, edge * 0.7], [outer, r - edge * 0.5, edge * 0.7],
        ...face(covered).map(([a, ...rest]): Bend => [outer - a, ...rest]).reverse()], small ? round : wide);
      if (small) return;
      // A steel ring around the hole.
      shape.part = 0;
      shape.finish = 'metal';
      if (!hidden) shape.turn([[inner, 0.062, 0, 0.5], [inner - 0.006, 0.074, 0.003], [inner - 0.006, 0.112, 0.003], [inner, 0.118, 0, 0.7]], round);
      if (!covered) shape.turn([[outer, 0.118, 0, 0.7], [outer + 0.006, 0.112, 0.003], [outer + 0.006, 0.074, 0.003], [outer, 0.062, 0, 0.5]], round);
      // Its weight in dots, above and below the middle, wherever another plate doesn't hide it.
      const text = String(weight);
      const size = Math.min((r * 0.3) / 5, (r * 0.86) / (dotted(text).reduce((n, [a]) => Math.max(n, a), 0) * 2 + 1));
      shape.part = color === white ? BLACK : WHITE;
      shape.finish = 'paint';
      for (const way of [-1, 1]) {
        if (way > 0 ? (stack[i + 1]?.plate.radius ?? 0) > r * 0.42 : hidden) continue;
        const at = way > 0 ? outer - dip : inner + dip;
        // Read from outside, right and left swap from one end to the other.
        const flip = way * (mirror ? 1 : -1);
        for (const turned of [1, -1]) {
          for (const [a, b] of dotted(text)) shape.dot(at, (b * size + r * 0.57) * turned, a * size * flip * turned, way, 0, 0, size * 0.42, 0.004);
        }
      }
    });

    // A clamp keeps them on.
    if (stack.length && x + 0.07 < END - 0.05) {
      shape.part = 0;
      shape.finish = 'metal';
      shape.turn([[x, 0.062, 0, 0.5], [x, 0.092, 0.006], [x + 0.012, 0.1, 0.006], [x + 0.044, 0.1, 0.006], [x + 0.056, 0.092, 0.006], [x + 0.056, 0.062, 0, 0.5]], round);
      shape.finish = 'grip';
      shape.turn([[x + 0.014, 0.1005], [x + 0.042, 0.1005]], round);
    }
  }
  return shape.done(`barbell ${unit} ${side.join('+')}`, true);
}
